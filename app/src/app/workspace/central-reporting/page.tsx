import ReportingWorkspace from '@/components/v13/ReportingWorkspace'
import {requireWorkspacePage} from '@/lib/page-access/server'
export default async function CentralReportingPage(){await requireWorkspacePage('central-reporting');return <ReportingWorkspace view="excel"/>}
