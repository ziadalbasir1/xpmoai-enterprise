/** Isolated supply-chain demo model aligned with Supply_Chain_Integrated_Pilot_V2. */
export type SCProject={id:string;name:string;customerId:string};
export type SCMaterial={id:string;category:string;description:string;unit:string};
export type SCOrg={id:string;type:'Customer'|'Supplier'|'Manufacturer';name:string};
export type SCDemand={id:string;projectId:string;activityId:string;materialId:string;requiredQty:number;requiredDay:number;usableOpening:number;orderedQty:number;arrivalDay:number;shortage:number;priority:number};
export type SCOrder={id:string;projectId:string;materialId:string;supplierId:string;upstreamId:string;quantity:number;unitPrice:number;arrivalDay:number;received:number;status:string};
export type SCMfg={id:string;manufacturerId:string;materialId:string;quantity:number;finishDay:number;hours:number;capacityHours:number};
export type SCStock={id:string;materialId:string;warehouseId:string;day:number;type:string;quantity:number;usableMovement:number;reference:string};
export type SCDecision={id:string;trigger:string;owner:string;status:string;action:string};
export type SCSnapshot={projects:SCProject[];materials:SCMaterial[];organizations:SCOrg[];demand:SCDemand[];orders:SCOrder[];manufacturing:SCMfg[];stock:SCStock[];decisions:SCDecision[];asOfDay:number;delayDays:number;allocationPriority:'need-date'|'project-priority'|'first-in-first-out'};
const categories=['Piping','Cables','Steel','Valves','Switchgear','Pumps','HVAC','Concrete','Controls','Lighting','Fasteners','Insulation'];
export function buildSupplyChainDemo():SCSnapshot{
 const projects=Array.from({length:10},(_,i)=>({id:`P${String(i+1).padStart(2,'0')}`,name:`Demo project ${String(i+1).padStart(2,'0')}`,customerId:`C${String(i%8+1).padStart(2,'0')}`}));
 const materials=Array.from({length:300},(_,i)=>({id:`MAT${String(i+1).padStart(3,'0')}`,category:categories[i%12],description:`Demo material ${String(i+1).padStart(3,'0')}`,unit:'unit'}));
 const organizations:SCOrg[]=[...Array.from({length:8},(_,i)=>({id:`C${String(i+1).padStart(2,'0')}`,type:'Customer' as const,name:`Demo Customer ${i+1}`})),...Array.from({length:15},(_,i)=>({id:`S${String(i+1).padStart(2,'0')}`,type:'Supplier' as const,name:`Demo Supplier ${i+1}`})),...Array.from({length:5},(_,i)=>({id:`M0${i+1}`,type:'Manufacturer' as const,name:`Demo Manufacturer ${i+1}`}))];
 const manufacturing=Array.from({length:50},(_,i)=>({id:`U${String(i+1).padStart(3,'0')}`,manufacturerId:`M0${i%5+1}`,materialId:materials[i].id,quantity:80+(i*37%170),finishDay:50+i*5+15,hours:85+i*17%100,capacityHours:1000}));
 const orders=Array.from({length:100},(_,i)=>{const m=i%50,p=i%10,qty=70+(i*19%100),arrivalDay=manufacturing[m].finishDay+12+(i%3)*14;return{id:`PO${String(i+1).padStart(3,'0')}`,projectId:projects[p].id,materialId:materials[m].id,supplierId:`S${String(i%15+1).padStart(2,'0')}`,upstreamId:manufacturing[m].id,quantity:qty,unitPrice:110+i*13%190,arrivalDay,received:i%4===0?Math.floor(qty*.6):0,status:i%4===0?'Partial':arrivalDay<45?'Late':'Open'};});
 const demand=orders.map((o,i)=>{const requiredDay=45+i*5;const usableOpening=i%3===0?15:0;const available=usableOpening+(o.arrivalDay<=requiredDay?o.quantity:0);return{id:`D${String(i+1).padStart(3,'0')}`,projectId:o.projectId,activityId:`ACT-${String(i+1).padStart(4,'0')}`,materialId:o.materialId,requiredQty:o.quantity+15,requiredDay,usableOpening,orderedQty:o.quantity,arrivalDay:o.arrivalDay,shortage:Math.max(0,o.quantity+15-available),priority:i%5+1}});
 const stock:SCStock[]=[];for(let i=0;i<50;i++){for(let w=1;w<=3;w++)stock.push({id:`T${String(i*7+w).padStart(4,'0')}`,materialId:materials[i].id,warehouseId:`WH0${w}`,day:1,type:'Opening',quantity:w===1?60:15,usableMovement:w===1?60:15,reference:'Demo opening'});stock.push({id:`T${String(i*7+4).padStart(4,'0')}`,materialId:materials[i].id,warehouseId:'WH01',day:25,type:'Quarantine',quantity:5,usableMovement:-5,reference:'QC hold'});}
 return{projects,materials,organizations,demand,orders,manufacturing,stock,decisions:[{id:'DEC01',trigger:'Late material',owner:'Project director',status:'Open',action:'Evaluate partial delivery'},{id:'DEC02',trigger:'Capacity overload',owner:'Factory manager',status:'Open',action:'Evaluate extra shifts'},{id:'DEC03',trigger:'Cash deficit',owner:'CFO',status:'Open',action:'Review payment terms'}],asOfDay:45,delayDays:15,allocationPriority:'need-date'};
}
export function computeSupplyChain(s:SCSnapshot){
 const demand=s.demand.map(d=>{const po=s.orders.find(o=>o.projectId===d.projectId&&o.materialId===d.materialId);const arrival=(po?.arrivalDay??d.arrivalDay)+s.delayDays-15;const stock=d.usableOpening;const available=stock+(arrival<=d.requiredDay?(po?.quantity??d.orderedQty):0);return{...d,arrivalDay:arrival,shortage:Math.max(0,d.requiredQty-available),late:arrival>d.requiredDay,exposureDays:Math.max(0,arrival-d.requiredDay)}});
 // Global stock is reserved once only, demand-by-demand according to configured priority.
 const stockByMaterial=new Map<string,number>();for(const t of s.stock)stockByMaterial.set(t.materialId,(stockByMaterial.get(t.materialId)||0)+t.usableMovement);
 const sorted=[...demand].sort((a,b)=>s.allocationPriority==='project-priority'?a.priority-b.priority:s.allocationPriority==='first-in-first-out'?a.id.localeCompare(b.id):a.requiredDay-b.requiredDay);
 const availableByDemand=new Map<string,number>();for(const d of sorted){const left=Math.max(0,stockByMaterial.get(d.materialId)||0);const reserve=Math.min(left,d.requiredQty);availableByDemand.set(d.id,reserve);stockByMaterial.set(d.materialId,left-reserve)}
 const allocatedDemand=demand.map(d=>({...d,allocatedFromSharedStock:availableByDemand.get(d.id)||0,allocationShortfall:Math.max(0,d.requiredQty-(availableByDemand.get(d.id)||0))}));
 const manufacturing=s.manufacturing.map(m=>({...m,finishDay:m.finishDay+s.delayDays-15}));
 const orders=s.orders.map(o=>{const m=manufacturing.find(x=>x.id===o.upstreamId);const arrivalDay=(m?.finishDay??o.arrivalDay)+12+(o.arrivalDay-(s.manufacturing.find(x=>x.id===o.upstreamId)?.finishDay??o.arrivalDay));return{...o,arrivalDay,status:o.received?'Partial':arrivalDay<s.asOfDay?'Late':'Open'}});
 const revenue=orders.reduce((a,o)=>a+o.quantity*o.unitPrice,0),cost=orders.reduce((a,o)=>a+o.quantity*(100+o.materialId.length*11),0),landed=cost+orders.reduce((a,o)=>a+o.quantity*35,0);
 const cash=Math.min(0,landed*.3-revenue*.1);
 return{demand:allocatedDemand,orders,manufacturing,revenue,cost,landed,forecastMargin:revenue? (revenue-landed)/revenue:0,workingCapital:Math.max(0,-cash),shortageCount:demand.filter(d=>d.shortage>0).length,lateCount:demand.filter(d=>d.late).length,capacityOverload:manufacturing.reduce((a,m)=>a+Math.max(0,m.hours-m.capacityHours),0)};
}
