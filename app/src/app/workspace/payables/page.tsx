import EnterpriseDomainWorkspace from '@/components/workspace/EnterpriseDomainWorkspace'
import { requireWorkspacePage } from '@/lib/page-access/server'
export default async function PayablesPage(){await requireWorkspacePage('payables');return <EnterpriseDomainWorkspace domain="payables"/>}
