import EnterpriseDomainWorkspace from '@/components/workspace/EnterpriseDomainWorkspace'
import { requireWorkspacePage } from '@/lib/page-access/server'
export default async function TreasuryPage(){await requireWorkspacePage('treasury');return <EnterpriseDomainWorkspace domain="treasury"/>}
