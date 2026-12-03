import ReportingWorkspace from '@/components/v13/ReportingWorkspace'
import {requireWorkspacePage} from '@/lib/page-access/server'
export default async function ProjectExecutiveDashboardPage(){await requireWorkspacePage('executive');return <ReportingWorkspace view="project"/>}
