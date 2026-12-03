import ReportingWorkspace from '@/components/v13/ReportingWorkspace'
import {requireWorkspacePage} from '@/lib/page-access/server'
export default async function NewDecisionPage(){await requireWorkspacePage('decisions');return <ReportingWorkspace view="decisions"/>}
