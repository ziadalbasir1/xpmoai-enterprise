import EnterpriseDomainWorkspace from '@/components/workspace/EnterpriseDomainWorkspace'
import { requireWorkspacePage } from '@/lib/page-access/server'
export default async function BudgetsPage(){await requireWorkspacePage('budgets');return <EnterpriseDomainWorkspace domain="budgets"/>}
