import ReportingWorkspace from '@/components/v13/ReportingWorkspace'
import {requireWorkspacePage} from '@/lib/page-access/server'
export default async function InvoicingPage(){await requireWorkspacePage('invoicing');return <ReportingWorkspace view="invoicing"/>}
