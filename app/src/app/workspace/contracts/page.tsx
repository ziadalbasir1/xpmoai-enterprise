import EnterpriseDomainWorkspace from '@/components/workspace/EnterpriseDomainWorkspace'
import { requireWorkspacePage } from '@/lib/page-access/server'
export default async function ContractsPage(){await requireWorkspacePage('contracts');return <EnterpriseDomainWorkspace domain="contracts"/>}
