/**
 * XPMO AI — P6 calendar parser + working-day cost spread engine (TypeScript)
 * Mirror of bridge/scurveSpread.js. Replicates how Primavera P6 time-phases
 * cost: each activity's cost is distributed across the months it spans,
 * weighted by the WORKING days (per the activity's calendar) in each month.
 */

export interface P6Calendar {
  work: boolean[];          // index 1..7 -> P6 weekday (1=Sun .. 7=Sat)
  holidays: Set<string>;    // 'YYYY-MM-DD' non-working exceptions
  extra: Set<string>;       // 'YYYY-MM-DD' working-override exceptions
  ok: boolean;
  isFallback?: boolean;
}

function ymd(d: Date): string {
  return d.getUTCFullYear() + '-' +
    String(d.getUTCMonth() + 1).padStart(2, '0') + '-' +
    String(d.getUTCDate()).padStart(2, '0');
}
function monthKey(d: Date): string {
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}
export function toUTC(dateLike: string | Date | null | undefined): Date | null {
  if (!dateLike) return null;
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
  if (isNaN(d.getTime())) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
function serialToDate(serial: string): Date | null {
  const n = parseInt(serial, 10);
  if (!Number.isFinite(n)) return null;
  return new Date(Date.UTC(1899, 11, 30) + n * 86400000);
}

// XER clndr_data string format
export function parseCalendar(clndrData: string | null | undefined): P6Calendar {
  const cal: P6Calendar = {
    work: [false, false, false, false, false, false, false, false],
    holidays: new Set<string>(), extra: new Set<string>(), ok: false,
  };
  if (!clndrData || typeof clndrData !== 'string') return cal;

  const dowMatch = clndrData.match(/DaysOfWeek\(\)([\s\S]*?)(?:Exceptions\(\)|$)/);
  const dowStr = dowMatch ? dowMatch[1] : clndrData;

  const dayRe = /\(0\|\|([1-7])\(\)\(([\s\S]*?)\)\)(?=\s*\(0\|\|[1-7]\(\)|\s*\)?\s*\(0\|\|Exceptions|\s*$)/g;
  let m: RegExpExecArray | null;
  let foundAny = false;
  while ((m = dayRe.exec(dowStr)) !== null) {
    const idx = parseInt(m[1], 10);
    cal.work[idx] = /\(s\|/.test(m[2] || '');
    foundAny = true;
  }
  if (!foundAny) {
    for (let i = 1; i <= 7; i++) {
      const re = new RegExp('\\(0\\|\\|' + i + '\\(\\)\\(([\\s\\S]*?)\\)\\)');
      const mm = dowStr.match(re);
      if (mm) { cal.work[i] = /\(s\|/.test(mm[1]); foundAny = true; }
    }
  }

  const exMatch = clndrData.match(/Exceptions\(\)([\s\S]*)$/);
  if (exMatch) {
    const exRe = /\(0\|\|\d+\(d\|(\d+)\)\(?([\s\S]*?)\)?\)/g;
    let e: RegExpExecArray | null;
    while ((e = exRe.exec(exMatch[1])) !== null) {
      const dt = serialToDate(e[1]);
      if (!dt) continue;
      const key = ymd(dt);
      if (/\(s\|/.test(e[2] || '')) cal.extra.add(key);
      else cal.holidays.add(key);
    }
  }

  cal.ok = foundAny;
  return cal;
}

// P6 XML StandardWorkWeek format (day names + WorkTime blocks)
const XML_DOW: Record<string, number> = {
  Sunday: 1, Monday: 2, Tuesday: 3, Wednesday: 4, Thursday: 5, Friday: 6, Saturday: 7,
};
export function parseXmlCalendars(content: string): Map<string, P6Calendar> {
  const map = new Map<string, P6Calendar>();
  if (!content) return map;
  const calRe = /<Calendar\b[\s\S]*?<\/Calendar>/g;
  let cm: RegExpExecArray | null;
  while ((cm = calRe.exec(content)) !== null) {
    const block = cm[0];
    const idMatch = block.match(/<ObjectId>(\d+)<\/ObjectId>/);
    if (!idMatch) continue;
    const cal: P6Calendar = {
      work: [false, false, false, false, false, false, false, false],
      holidays: new Set<string>(), extra: new Set<string>(), ok: false,
    };
    let found = false;
    const dayRe = /<StandardWorkHours>([\s\S]*?)<\/StandardWorkHours>/g;
    let dm: RegExpExecArray | null;
    while ((dm = dayRe.exec(block)) !== null) {
      const body = dm[1];
      const dow = body.match(/<DayOfWeek>(\w+)<\/DayOfWeek>/);
      if (!dow) continue;
      const idx = XML_DOW[dow[1]];
      if (!idx) continue;
      cal.work[idx] = /<WorkTime\b/.test(body);
      found = true;
    }
    const exRe = /<HolidayOrException\b([\s\S]*?)<\/HolidayOrException>/g;
    let ex: RegExpExecArray | null;
    while ((ex = exRe.exec(block)) !== null) {
      const body = ex[1];
      const dm2 = body.match(/<Date>([\dT:\-.]+)/);
      if (!dm2) continue;
      const dt = new Date(dm2[1]);
      if (isNaN(dt.getTime())) continue;
      const key = ymd(new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate())));
      if (/<WorkTime\b/.test(body)) cal.extra.add(key);
      else cal.holidays.add(key);
    }
    cal.ok = found && cal.work.some(Boolean);
    map.set(idMatch[1], cal);
  }
  return map;
}

export function isWorkingDay(cal: P6Calendar, d: Date): boolean {
  const key = ymd(d);
  if (cal.extra.has(key)) return true;
  if (cal.holidays.has(key)) return false;
  return cal.work[d.getUTCDay() + 1];
}

export function fallbackCalendar(): P6Calendar {
  return {
    work: [false, true, true, true, true, true, false, false], // Sun-Thu
    holidays: new Set<string>(), extra: new Set<string>(), ok: false, isFallback: true,
  };
}

// Spread one activity's cost across calendar months by working days into acc.
export function spreadActivityCost(
  cost: number,
  start: string | Date | null | undefined,
  finish: string | Date | null | undefined,
  cal: P6Calendar,
  acc: Map<string, number>,
): void {
  if (!cost) return;
  let s = toUTC(start);
  let f = toUTC(finish);
  if (!s && !f) return;
  if (!s) s = f!;
  if (!f) f = s!;
  if (f < s) { const t = s; s = f; f = t; }

  const perMonth = new Map<string, number>();
  let total = 0;
  const cur = new Date(s.getTime());
  let guard = 0;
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
    const k = monthKey(s);
    acc.set(k, (acc.get(k) || 0) + cost);
    return;
  }
  for (const [k, wd] of perMonth) {
    acc.set(k, (acc.get(k) || 0) + cost * (wd / total));
  }
}
