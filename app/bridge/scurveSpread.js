/**
 * XPMO AI — P6 calendar parser + working-day cost spread engine
 * Plain CommonJS so it can be required from bridge.js (Node) AND mirrored in TS.
 *
 * Replicates how Primavera P6 time-phases cost: each activity's cost is
 * distributed across the months it spans, weighted by the number of WORKING
 * days (per the activity's own calendar) that fall in each month.
 */

// ── Date helpers (work in UTC to avoid TZ drift) ──────────────────────────────
function ymd(d) {
  return d.getUTCFullYear() + '-' +
    String(d.getUTCMonth() + 1).padStart(2, '0') + '-' +
    String(d.getUTCDate()).padStart(2, '0');
}
function monthKey(d) {
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}
function toUTC(dateLike) {
  if (!dateLike) return null;
  const d = (dateLike instanceof Date) ? dateLike : new Date(dateLike);
  if (isNaN(d.getTime())) return null;
  // normalise to midnight UTC of that calendar day (mssql returns dates as UTC;
  // date strings 'YYYY-MM-DD' also parse as UTC — so use UTC getters everywhere)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
// P6/Excel serial → Date (epoch 1899-12-30, ignoring the 1900 leap bug for modern dates)
function serialToDate(serial) {
  const n = parseInt(serial, 10);
  if (!Number.isFinite(n)) return null;
  return new Date(Date.UTC(1899, 11, 30) + n * 86400000);
}

// ── Parse P6 clndr_data into a usable calendar ────────────────────────────────
// Returns: { work: [false,d1..d7], holidays:Set<'YYYY-MM-DD'>, extra:Set<...>, ok:bool }
// P6 weekday index: 1=Sunday … 7=Saturday.
function parseCalendar(clndrData) {
  const cal = { work: [false, false, false, false, false, false, false, false],
                holidays: new Set(), extra: new Set(), ok: false };
  if (!clndrData || typeof clndrData !== 'string') return cal;

  // Isolate the DaysOfWeek section
  const dowMatch = clndrData.match(/DaysOfWeek\(\)([\s\S]*?)(?:Exceptions\(\)|$)/);
  const dowStr = dowMatch ? dowMatch[1] : clndrData;

  // Each day looks like: (0||N()( ...work blocks... ))  — working if it has (s|
  const dayRe = /\(0\|\|([1-7])\(\)\(([\s\S]*?)\)\)(?=\s*\(0\|\|[1-7]\(\)|\s*\)?\s*\(0\|\|Exceptions|\s*$)/g;
  let m, foundAny = false;
  while ((m = dayRe.exec(dowStr)) !== null) {
    const idx = parseInt(m[1], 10);
    const body = m[2] || '';
    cal.work[idx] = /\(s\|/.test(body);   // has at least one shift = working day
    foundAny = true;
  }

  // Fallback: simpler per-day scan if structured regex missed (format variants)
  if (!foundAny) {
    for (let i = 1; i <= 7; i++) {
      const re = new RegExp('\\(0\\|\\|' + i + '\\(\\)\\(([\\s\\S]*?)\\)\\)');
      const mm = dowStr.match(re);
      if (mm) { cal.work[i] = /\(s\|/.test(mm[1]); foundAny = true; }
    }
  }

  // Exceptions: (0||idx(d|SERIAL)( optional work blocks ))
  const exMatch = clndrData.match(/Exceptions\(\)([\s\S]*)$/);
  if (exMatch) {
    const exRe = /\(0\|\|\d+\(d\|(\d+)\)\(?([\s\S]*?)\)?\)/g;
    let e;
    while ((e = exRe.exec(exMatch[1])) !== null) {
      const dt = serialToDate(e[1]);
      if (!dt) continue;
      const key = ymd(dt);
      if (/\(s\|/.test(e[2] || '')) cal.extra.add(key);   // working override
      else cal.holidays.add(key);                          // holiday / non-working
    }
  }

  cal.ok = foundAny;
  return cal;
}

// Is a given UTC date a working day under this calendar?
function isWorkingDay(cal, d) {
  const key = ymd(d);
  if (cal.extra.has(key)) return true;
  if (cal.holidays.has(key)) return false;
  // JS getUTCDay: 0=Sun..6=Sat  →  P6 index 1=Sun..7=Sat
  const p6 = d.getUTCDay() + 1;
  return cal.work[p6];
}

// Default fallback calendar when none parsed: 5-day Sun–Thu (GCC default), no holidays.
function fallbackCalendar() {
  // P6 idx: 1=Sun,2=Mon,3=Tue,4=Wed,5=Thu,6=Fri,7=Sat
  return { work: [false, true, true, true, true, true, false, false],
           holidays: new Set(), extra: new Set(), ok: false, isFallback: true };
}

/**
 * Spread one activity's cost across calendar months by working days.
 * @param cost   number
 * @param start  Date|string  window start
 * @param finish Date|string  window finish (inclusive)
 * @param cal    parsed calendar
 * @param acc    Map<'YYYY-MM', number>  accumulator to add into
 */
function spreadActivityCost(cost, start, finish, cal, acc) {
  if (!cost) return;
  let s = toUTC(start);
  let f = toUTC(finish);
  if (!s && !f) return;
  if (!s) s = f;
  if (!f) f = s;
  if (f < s) { const t = s; s = f; f = t; }

  // 1st pass: count working days per month + total
  const perMonth = new Map();
  let total = 0;
  const cur = new Date(s.getTime());
  let guard = 0;   // guard against pathological multi-decade windows
  while (cur <= f && guard < 200000) {
    if (isWorkingDay(cal, cur)) {
      const k = monthKey(cur);
      perMonth.set(k, (perMonth.get(k) || 0) + 1);
      total++;
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }

  if (total === 0) {
    // No working days (e.g. all-holiday window) → dump in start month
    const k = monthKey(s);
    acc.set(k, (acc.get(k) || 0) + cost);
    return;
  }
  for (const [k, wd] of perMonth) {
    acc.set(k, (acc.get(k) || 0) + cost * (wd / total));
  }
}

/** Fraction of an activity's working days completed at an inclusive cutoff. */
function workingDayFraction(start, finish, cutoff, cal) {
  let s = toUTC(start);
  let f = toUTC(finish);
  const c = toUTC(cutoff);
  if (!c || (!s && !f)) return 0;
  if (!s) s = f;
  if (!f) f = s;
  if (f < s) { const t = s; s = f; f = t; }
  if (c < s) return 0;
  if (c >= f) return 1;

  let total = 0;
  let elapsed = 0;
  const cur = new Date(s.getTime());
  let guard = 0;
  while (cur <= f && guard < 200000) {
    if (isWorkingDay(cal, cur)) {
      total++;
      if (cur <= c) elapsed++;
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }
  if (total === 0) return c >= s ? 1 : 0;
  return elapsed / total;
}

function costThroughDate(cost, start, finish, cutoff, cal) {
  return (Number(cost) || 0) * workingDayFraction(start, finish, cutoff, cal);
}

module.exports = {
  parseCalendar, isWorkingDay, fallbackCalendar, spreadActivityCost,
  workingDayFraction, costThroughDate,
  ymd, monthKey, toUTC, serialToDate,
};
