import EnterpriseDomainWorkspace from '@/components/workspace/EnterpriseDomainWorkspace'
import { requireWorkspacePage } from '@/lib/page-access/server'
export default async function CashflowPage(){await requireWorkspacePage('cashflow');return <EnterpriseDomainWorkspace domain="cashflow"/>}
