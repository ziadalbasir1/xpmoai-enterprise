/**
 * XPMO AI — XML Parser (P6 API Business Objects format)
 * File: src/lib/xmlParser.ts
 * Self-contained — no external helper dependencies
 */

import { ParsedXER, ProjectMeta, WBSNode, Activity, EVMSummary, WBSEVMRow, SCurvePoint } from './xerParser';
import { parseXmlCalendars, fallbackCalendar, spreadActivityCost, P6Calendar } from './scurveSpread';

export type ParsedXML = ParsedXER & { risks: RiskEntry[] };

export interface RiskEntry {
  riskId:           string;
  name:             string;
  type:             string;
  status:           string;
  probability:      number;
  impactCost:       number;
  impactSchedule:   number;
  cause:            string;
  effect:           string;
  linkedActivities: string[];
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function pd(val: string): string {
  if (!val) return '';
  const d = new Date(val);
  return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function pf(val: string | undefined): number {
  if (!val) return 0;
  const n = parseFloat(val);
  return isNaN(n) ? 0 : n;
}

function daysBetween(a: string, b: string): number {
  if (!a || !b) return 0;
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}

function pct(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
}

function extractElements(content: string, tagName: string): Record<string, string>[] {
  const results: Record<string, string>[] = [];
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'g');
  let match;
  while ((match = regex.exec(content)) !== null) {
    const inner = match[1];
    const obj: Record<string, string> = {};
    const childRegex = /<(\w+)>([^<]*)<\/\1>/g;
    let child;
    while ((child = childRegex.exec(inner)) !== null) {
      obj[child[1]] = child[2].trim();
    }
    results.push(obj);
  }
  return results;
}

// ─── Main Parser ─────────────────────────────────────────────────────────────

export function parseXML(content: string): ParsedXML {
  const warnings: string[] = [];

  const projects = extractElements(content, 'Project');
  if (projects.length === 0) throw new Error('XML file has no Project element.');

  const hasBaseline = content.includes('BaselineProject');
  if (hasBaseline) warnings.push('XML contains baseline data. Filtered to current project only.');

  const proj          = projects[0];
  const dataDate      = pd(proj['DataDate'] || proj['LastRecalcDate'] || '');
  const plannedStart  = pd(proj['PlannedStartDate'] || proj['StartDate'] || '');
  const scheduledFinish = pd(proj['ScheduledFinishDate'] || proj['FinishDate'] || '');
  const mustFinishDate  = pd(proj['MustFinishByDate'] || '');
  const delayDays       = mustFinishDate && scheduledFinish ? daysBetween(mustFinishDate, scheduledFinish) : 0;
  const projId          = proj['Id'] || proj['ObjectId'] || '';
  const projectName     = proj['Name'] || projId || 'Unknown Project';

  // WBS
  const wbsElements = extractElements(content, 'WBS');
  const wbsMap = new Map<string, WBSNode>();
  for (const w of wbsElements) {
    const wbsId = w['ObjectId'] || w['Id'] || '';
    if (!wbsId) continue;
    wbsMap.set(wbsId, {
      wbsId, code: w['Code'] || '', name: w['Name'] || '',
      parentId: w['ParentObjectId'] || w['ParentWBSObjectId'] || null, level: 0,
    });
  }
  function getLevel(id: string): number {
    let level = 0, current = wbsMap.get(id);
    const visited = new Set<string>();
    while (current && current.parentId && !visited.has(current.wbsId)) {
      visited.add(current.wbsId); level++; current = wbsMap.get(current.parentId);
    }
    return level;
  }
  wbsMap.forEach((node, id) => { node.level = getLevel(id); });
  const wbsTree = Array.from(wbsMap.values());

  // Resource assignments
  const raElements = extractElements(content, 'ResourceAssignment');
  const taskBac = new Map<string, number>();
  const taskAC  = new Map<string, number>();
  const taskRC  = new Map<string, number>();
  let hasResourceCosts = false;
  let rateSum = 0, rateCount = 0;
  for (const ra of raElements) {
    if (hasBaseline && ra['ProjectObjectId'] !== proj['ObjectId']) continue;
    const actId = ra['ActivityObjectId'] || ra['TaskObjectId'] || '';
    if (!actId) continue;
    const bac = pf(ra['PlannedCost'] || ra['BudgetedCost']);
    const ac  = pf(ra['ActualCost']);
    const rc  = pf(ra['RemainingCost']);
    taskBac.set(actId, (taskBac.get(actId) ?? 0) + bac);
    taskAC.set(actId,  (taskAC.get(actId)  ?? 0) + ac);
    taskRC.set(actId,  (taskRC.get(actId)  ?? 0) + rc);
    if (bac > 0) hasResourceCosts = true;
    const rate = pf(ra['PricePerUnit'] || ra['CostPerQty']);
    if (rate > 0) { rateSum += rate; rateCount++; }
  }
  const avgRate = rateCount > 0 ? rateSum / rateCount : 0;
  const isPlaceholder = rateCount > 0 && Math.abs(avgRate - 1.0) < 0.01;

  // Relationships
  const relElements = extractElements(content, 'Relationship');
  const hasPred = new Set<string>();
  const hasSucc = new Set<string>();
  for (const r of relElements) {
    const succ = r['SuccessorActivityObjectId'] || '';
    const pred = r['PredecessorActivityObjectId'] || '';
    if (succ) hasPred.add(succ);
    if (pred) hasSucc.add(pred);
  }

  // Activities
  const actElements = extractElements(content, 'Activity');
  const activities: Activity[] = [];
  let anyActuals = false, anyProgress = false;

  for (const a of actElements) {
    if (hasBaseline && a['ProjectObjectId'] !== proj['ObjectId']) continue;
    const actId   = a['ObjectId'] || '';
    const bac     = (taskBac.get(actId) ?? 0) + pf(a['PlannedExpenseCost']);
    const ac      = (taskAC.get(actId)  ?? 0) + pf(a['ActualExpenseCost']);
    const rc      = (taskRC.get(actId)  ?? 0) + pf(a['RemainingExpenseCost']);
    const physPctRaw = pf(a['PhysicalPercentComplete']);
    const physPct = physPctRaw > 1 ? physPctRaw : physPctRaw * 100;
    const status  = a['Status'] || 'Not Started';
    const actualStart  = pd(a['ActualStartDate'] || '');
    const actualFinish = pd(a['ActualFinishDate'] || '');
    if (actualStart || actualFinish) anyActuals = true;
    if (physPct > 0 || actualStart) anyProgress = true;
    const statusCode = status === 'Completed' ? 'TK_Complete' : status === 'In Progress' ? 'TK_Active' : 'TK_NotStart';
    const pd_dur = pf(a['PlannedDuration']);
    const ad_dur = pf(a['ActualDuration']);
    let bcwp = (physPct / 100) * bac;
    let bcws = 0;
    if (statusCode === 'TK_Complete') bcws = bac;
    else if (statusCode === 'TK_Active' && pd_dur > 0) bcws = Math.min(ad_dur / pd_dur, 1.0) * bac;
    const typeRaw = a['Type'] || '';
    const type = typeRaw === 'Start Milestone' ? 'TT_Mile' : typeRaw === 'Finish Milestone' ? 'TT_FinMile' :
                 typeRaw === 'Level of Effort' ? 'TT_LOE'  : typeRaw === 'WBS Summary' ? 'TT_WBS' : 'TT_Task';
    activities.push({
      taskId: actId, taskCode: a['Id'] || '', taskName: a['Name'] || '',
      clndrId: a['CalendarObjectId'] || '',
      wbsId: a['WBSObjectId'] || a['WBSId'] || '', status: statusCode, type, physPct,
      plannedStart: pd(a['PlannedStartDate'] || ''), plannedFinish: pd(a['PlannedFinishDate'] || ''),
      actualStart, actualFinish,
      earlyStart: pd(a['EarlyStartDate'] || ''), earlyFinish: pd(a['EarlyFinishDate'] || ''),
      lateStart:  pd(a['LateStartDate']  || ''), lateFinish:  pd(a['LateFinishDate']  || ''),
      totalFloat: pf(a['TotalFloat']), plannedDuration: pd_dur, actualDuration: ad_dur,
      remainDuration: pf(a['RemainingDuration']),
      constraintType: a['PrimaryConstraintType'] || '',
      constraintDate: pd(a['PrimaryConstraintDate'] || ''),
      hasPredecessor: hasPred.has(actId), hasSuccessor: hasSucc.has(actId),
      bac, ac, rc, bcwp, bcws,
    });
  }

  // Risks
  const riskElements    = extractElements(content, 'Risk');
  const actRiskElements = extractElements(content, 'ActivityRisk');
  const riskActivityMap = new Map<string, string[]>();
  for (const ar of actRiskElements) {
    const rId = ar['RiskObjectId'] || '';
    const aId = ar['ActivityObjectId'] || '';
    if (rId && aId) {
      if (!riskActivityMap.has(rId)) riskActivityMap.set(rId, []);
      riskActivityMap.get(rId)!.push(aId);
    }
  }
  const risks: RiskEntry[] = riskElements.map(r => ({
    riskId: r['ObjectId'] || '', name: r['Name'] || '',
    type: r['RiskType'] || 'Threat', status: r['Status'] || 'Proposed',
    probability: pf(r['Probability']), impactCost: pf(r['ResponseTotalCost'] || r['ImpactCost']),
    impactSchedule: pf(r['ImpactSchedule']), cause: r['Cause'] || r['Description'] || '',
    effect: r['Effect'] || '', linkedActivities: riskActivityMap.get(r['ObjectId'] || '') || [],
  }));
  if (risks.length > 0) warnings.push(`Risk register: ${risks.length} risks loaded.`);

  // Cost source & baseline
  const hasCosts     = hasResourceCosts;
  const hasResources = raElements.length > 0;
  const hasActuals   = anyActuals;
  const costPattern: EVMSummary['costPattern'] = !hasCosts ? 'none' : isPlaceholder ? 'placeholder' : 'real';
  const isBaseline   = !hasActuals && !anyProgress;
  let costSource: EVMSummary['costSource'] = hasResourceCosts ? 'TASKRSRC' : 'NONE';
  if (isBaseline) warnings.push('No actuals — pure baseline.');
  if (isPlaceholder && hasCosts) warnings.push('Placeholder cost rates ($1/unit).');

  // EVM
  const evmActs     = activities.filter(a => a.type !== 'TT_LOE' && a.type !== 'TT_WBS');
  const milestones  = activities.filter(a => a.type === 'TT_Mile' || a.type === 'TT_FinMile');
  const criticalActs = evmActs.filter(a => a.totalFloat === 0 && a.status !== 'TK_Complete');
  let totalBAC=0,totalBCWP=0,totalBCWS=0,totalAC=0,totalRC=0;
  let completeCount=0,activeCount=0,notStartedCount=0;
  for (const a of evmActs) {
    totalBAC+=a.bac; totalBCWP+=a.bcwp; totalBCWS+=a.bcws; totalAC+=a.ac; totalRC+=a.rc;
    if (a.status==='TK_Complete') completeCount++;
    else if (a.status==='TK_Active') activeCount++;
    else notStartedCount++;
  }
  const totalEAC = totalAC + totalRC;
  const spi = totalBCWS > 0 ? totalBCWP / totalBCWS : 0;
  const cpi = totalAC   > 0 ? totalBCWP / totalAC   : 0;

  const evm: EVMSummary = {
    bac:totalBAC, bcwp:totalBCWP, bcws:totalBCWS, ac:totalAC, eac:totalEAC,
    spi:Math.round(spi*1000)/1000, cpi:Math.round(cpi*1000)/1000,
    sv:totalBCWP-totalBCWS, cv:totalBCWP-totalAC, vac:totalBAC-totalEAC,
    projectCount:projects.length, activityCount:evmActs.length,
    completeCount, activeCount, notStartedCount,
    milestoneCount:milestones.length, criticalCount:criticalActs.length,
    costSource, costPattern, hasActuals, hasCosts, hasResources, isBaseline,
  };

  // WBS Level 2 rollup
  function getL2WBS(wbsId: string): WBSNode | null {
    let node = wbsMap.get(wbsId);
    if (!node) return null;
    while (node && node.level > 2 && node.parentId) node = wbsMap.get(node.parentId);
    return node ?? null;
  }
  const wbsEVMMap = new Map<string, any>();
  for (const a of evmActs) {
    const l2 = getL2WBS(a.wbsId);
    if (!l2) continue;
    if (!wbsEVMMap.has(l2.wbsId)) wbsEVMMap.set(l2.wbsId, {node:l2,bac:0,bcwp:0,bcws:0,ac:0,rc:0,count:0});
    const row = wbsEVMMap.get(l2.wbsId);
    row.bac+=a.bac; row.bcwp+=a.bcwp; row.bcws+=a.bcws; row.ac+=a.ac; row.rc+=a.rc; row.count+=1;
  }
  const wbsEVM: WBSEVMRow[] = Array.from(wbsEVMMap.values())
    .sort((a:any,b:any)=>b.bac-a.bac)
    .map((r:any)=>({
      wbsCode:r.node.code, wbsName:r.node.name, level:r.node.level,
      activityCount:r.count, bac:r.bac, bcwp:r.bcwp, bcws:r.bcws, ac:r.ac, eac:r.ac+r.rc,
      spi:r.bcws>0?Math.round((r.bcwp/r.bcws)*1000)/1000:0,
      cpi:r.ac>0?Math.round((r.bcwp/r.ac)*1000)/1000:0,
    }));

  // S-curve — working-day cost spread (replicates P6 time-phasing).
  // Planned spreads over the planned window; earned/actual over the actual
  // window (→ data date for in-progress). Calendars come from XML StandardWorkWeek.
  const calMap = parseXmlCalendars(content);
  const fbCal: P6Calendar = fallbackCalendar();
  const plannedAcc = new Map<string, number>();
  const earnedAcc  = new Map<string, number>();
  const actualAcc  = new Map<string, number>();
  for (const a of evmActs) {
    const cal = calMap.get(a.clndrId) ?? fbCal;
    if (a.bac > 0) {
      spreadActivityCost(a.bac, a.plannedStart, a.plannedFinish || a.plannedStart, cal, plannedAcc);
    }
    const eStart  = a.actualStart  || a.plannedStart;
    const eFinish = a.actualFinish || dataDate || a.plannedFinish || a.plannedStart || a.actualStart;
    if (a.bcwp > 0) spreadActivityCost(a.bcwp, eStart, eFinish, cal, earnedAcc);
    if (a.ac   > 0) spreadActivityCost(a.ac,   eStart, eFinish, cal, actualAcc);
  }
  const sortedMonths = Array.from(new Set<string>([
    ...plannedAcc.keys(), ...earnedAcc.keys(), ...actualAcc.keys(),
  ])).sort();
  let cp = 0, ce = 0, ca = 0;
  const scurveData: SCurvePoint[] = sortedMonths.map(m => {
    cp += plannedAcc.get(m) || 0;
    ce += earnedAcc.get(m)  || 0;
    ca += actualAcc.get(m)  || 0;
    return { date: `${m}-01`, plannedCum: Math.round(cp*100)/100, earnedCum: Math.round(ce*100)/100, actualCum: Math.round(ca*100)/100 };
  });

  // DCMA (inline — no external helpers)
  const dcma = computeDCMA(activities, relElements, dataDate, plannedStart, scheduledFinish, mustFinishDate);
  const insights = computeInsights(evm, dcma, activities, wbsEVM, dataDate, plannedStart, scheduledFinish, mustFinishDate, delayDays);

  const project: ProjectMeta = {
    id:projId, name:projectName, dataDate, plannedStart, scheduledFinish, mustFinishDate, delayDays,
    p6Version: content.match(/V(\d+\.\d+)/)?.[1] || 'unknown',
    exportDate: new Date().toISOString().slice(0,10), currency:'USD',
  };

  return { project, wbsTree, activities, evm, wbsEVM, scurveData, dcma, insights, warnings, risks };
}

// ─── DCMA ───────────────────────────────────────────────────────────────────

function computeDCMA(activities: Activity[], relElements: Record<string,string>[], dataDate:string, plannedStart:string, scheduledFinish:string, mustFinishDate:string) {
  const workActs = activities.filter(a=>a.type!=='TT_Mile'&&a.type!=='TT_FinMile'&&a.type!=='TT_WBS'&&a.type!=='TT_LOE');
  const total=workActs.length, totalRel=relElements.length;
  const missingLogic=workActs.filter(a=>a.status!=='TK_Complete'&&(!a.hasPredecessor||!a.hasSuccessor)).length;
  const leads=relElements.filter(r=>pf(r['Lag']||r['LagHours'])<0).length;
  const lags=relElements.filter(r=>pf(r['Lag']||r['LagHours'])>0).length;
  const nonFS=relElements.filter(r=>r['Type']&&r['Type']!=='Finish to Start').length;
  const hardConstraints=workActs.filter(a=>a.constraintType&&a.constraintType!==''&&a.constraintType!=='As Late As Possible'&&a.constraintType!=='As Soon As Possible').length;
  const highFloat=workActs.filter(a=>a.status!=='TK_Complete'&&a.totalFloat>44).length;
  const negativeFloat=workActs.filter(a=>a.status!=='TK_Complete'&&a.totalFloat<0).length;
  const highDuration=workActs.filter(a=>a.plannedDuration>44).length;
  const invalidDates=activities.filter(a=>a.actualStart&&a.actualFinish&&a.actualFinish<a.actualStart).length;
  const noResources=workActs.filter(a=>a.bac===0&&a.ac===0).length;
  const missedTasks=workActs.filter(a=>a.status==='TK_Active'&&!a.actualStart).length;
  const criticalCount=workActs.filter(a=>a.totalFloat===0&&a.status!=='TK_Complete').length;
  const criticalPct=pct(criticalCount,total);
  const criticalPass=criticalPct>=5&&criticalPct<=25;
  let cpli=1.0;
  if(mustFinishDate&&scheduledFinish&&dataDate){const bl=daysBetween(dataDate,mustFinishDate),ef=daysBetween(dataDate,scheduledFinish);cpli=ef>0?Math.round((bl/ef)*1000)/1000:1.0;}
  const hasBaseline=!!mustFinishDate;
  const checks=[
    {id:1,name:'Missing Logic',count:missingLogic,total,pct:pct(missingLogic,total),threshold:5,pass:pct(missingLogic,total)<5,description:'Activities with no predecessor or successor'},
    {id:2,name:'Leads',count:leads,total:totalRel,pct:pct(leads,totalRel),threshold:5,pass:pct(leads,totalRel)<5,description:'Relationships with negative lag'},
    {id:3,name:'Lags',count:lags,total:totalRel,pct:pct(lags,totalRel),threshold:5,pass:pct(lags,totalRel)<5,description:'Relationships with positive lag'},
    {id:4,name:'Non-FS Relationships',count:nonFS,total:totalRel,pct:pct(nonFS,totalRel),threshold:5,pass:pct(nonFS,totalRel)<5,description:'Non Finish-to-Start relationships'},
    {id:5,name:'Hard Constraints',count:hardConstraints,total,pct:pct(hardConstraints,total),threshold:5,pass:pct(hardConstraints,total)<5,description:'Activities with hard date constraints'},
    {id:6,name:'High Float',count:highFloat,total,pct:pct(highFloat,total),threshold:5,pass:pct(highFloat,total)<5,description:'Activities with float > 44 days'},
    {id:7,name:'Negative Float',count:negativeFloat,total,pct:pct(negativeFloat,total),threshold:0,pass:negativeFloat===0,description:'Activities with negative float'},
    {id:8,name:'High Duration',count:highDuration,total,pct:pct(highDuration,total),threshold:5,pass:pct(highDuration,total)<5,description:'Activities with duration > 44 days'},
    {id:9,name:'Invalid Dates',count:invalidDates,total,pct:pct(invalidDates,total),threshold:0,pass:invalidDates===0,description:'Actual finish before actual start'},
    {id:10,name:'No Resources',count:noResources,total,pct:pct(noResources,total),threshold:10,pass:pct(noResources,total)<10,description:'Work activities with no cost loading'},
    {id:11,name:'Missed Tasks',count:missedTasks,total,pct:pct(missedTasks,total),threshold:0,pass:missedTasks===0,description:'In-progress with no actual start'},
    {id:12,name:'Critical Path',count:criticalCount,total,pct:criticalPct,threshold:15,pass:criticalPass,description:'Critical activities should be 10–15% of total'},
    {id:13,name:'CPLI',count:Math.round(cpli*100),total:100,pct:Math.round(cpli*100),threshold:95,pass:cpli>=0.95,description:'Critical Path Length Index ≥ 0.95'},
    {id:14,name:'Baseline',count:hasBaseline?1:0,total:1,pct:hasBaseline?100:0,threshold:100,pass:hasBaseline,description:'Must Finish Date is defined'},
  ];
  const passes=checks.filter(c=>c.pass).length;
  return{checks,score:Math.round((passes/checks.length)*100),passes,fails:checks.length-passes,cpli,totalActivities:total};
}

// ─── Insights ────────────────────────────────────────────────────────────────

function computeInsights(evm:EVMSummary, dcma:any, activities:Activity[], wbsEVM:WBSEVMRow[], dataDate:string, plannedStart:string, scheduledFinish:string, mustFinishDate:string, delayDays:number) {
  const riskFlags:string[]=[],qualityFlags:string[]=[];
const fileType = (evm.isBaseline ? 'baseline' : dataDate && plannedStart && dataDate < plannedStart ? 'early' : 'live') as 'baseline' | 'live' | 'early';  let delayStatus:'on-time'|'at-risk'|'delayed'|'unknown'='unknown';
  if(mustFinishDate&&scheduledFinish){if(delayDays<=0)delayStatus='on-time';else if(delayDays<=30)delayStatus='at-risk';else delayStatus='delayed';}
  if(delayDays>0)riskFlags.push(`Schedule is ${delayDays} days beyond Must Finish Date.`);
  if(evm.criticalCount>0)riskFlags.push(`${evm.criticalCount} critical activities — any slip cascades to finish.`);
  if(evm.spi<0.75&&!evm.isBaseline)riskFlags.push(`SPI ${evm.spi.toFixed(3)} — serious underperformance.`);
  if(evm.cpi<0.9&&!evm.isBaseline&&evm.hasCosts)riskFlags.push(`CPI ${evm.cpi.toFixed(3)} — cost overrun detected.`);
  if(dcma.checks[0].pct>5)qualityFlags.push(`${dcma.checks[0].count} activities have missing logic.`);
  if(dcma.checks[4].pct>5)qualityFlags.push(`${dcma.checks[4].count} hard constraints applied.`);
  if(evm.costPattern==='placeholder')qualityFlags.push(`Cost rates are $1/unit — BAC = labour hours not USD.`);
  if(!evm.hasResources)qualityFlags.push(`No resources loaded — schedule-only file.`);
  let evmNarrative='';
  if(evm.isBaseline){evmNarrative=`Baseline schedule. BAC: ${evm.hasCosts?`USD ${(evm.bac/1e6).toFixed(2)}M`:'not loaded'}. ${evm.activityCount} activities. DCMA: ${dcma.score}/100.`;}
  else if(!evm.hasCosts){evmNarrative=`Schedule-only. ${evm.completeCount}/${evm.activityCount} complete. ${evm.activeCount} in progress.`;}
  else{evmNarrative=`SPI ${evm.spi.toFixed(3)}, CPI ${evm.cpi.toFixed(3)}. BCWP USD ${(evm.bcwp/1e6).toFixed(2)}M of USD ${(evm.bac/1e6).toFixed(2)}M. EAC USD ${(evm.eac/1e6).toFixed(2)}M.`;}
  const nearCritical=activities.filter(a=>a.status!=='TK_Complete'&&a.totalFloat>=0&&a.totalFloat<=80).sort((a,b)=>a.totalFloat-b.totalFloat).slice(0,3);
  const criticalChain=nearCritical.length>0?nearCritical.map(a=>`${a.taskCode} (TF=${(a.totalFloat/8).toFixed(1)}d)`).join(' → '):'No near-critical activities.';
  const recommendation=evm.isBaseline?`Baseline ready. ${dcma.score<70?`Fix ${dcma.fails} DCMA issues before use as control baseline.`:'DCMA quality acceptable.'}`
    :riskFlags.length===0?`Performing within thresholds. Continue monitoring.`:`Action required on ${riskFlags.length} risk flag(s).`;
  return{fileType,hasActuals:evm.hasActuals,hasCosts:evm.hasCosts,hasResources:evm.hasResources,costPattern:evm.costPattern,delayDays,delayStatus,evmNarrative,criticalChain,riskFlags,qualityFlags,recommendation};
}
