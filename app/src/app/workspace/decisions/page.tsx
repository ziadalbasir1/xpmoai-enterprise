import ReportingWorkspace from '@/components/v13/ReportingWorkspace'
import {requireWorkspacePage} from '@/lib/page-access/server'
export default async function DecisionRegisterPage({searchParams}:{searchParams:Promise<{status?:string;implementation?:string;decision?:string}>}){await requireWorkspacePage('decisions');const params=await searchParams,filter=params.status||params.implementation||'All';return <ReportingWorkspace key={`${filter}-${params.decision||''}`} view="decisions" initialFilter={filter} initialDecisionId={params.decision}/>}
