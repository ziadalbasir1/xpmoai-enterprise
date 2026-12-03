import EnterpriseDomainWorkspace from '@/components/workspace/EnterpriseDomainWorkspace'
import { requireWorkspacePage } from '@/lib/page-access/server'
export default async function ClaimsPage(){await requireWorkspacePage('claims');return <EnterpriseDomainWorkspace domain="claims"/>}
