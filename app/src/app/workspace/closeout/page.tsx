import EnterpriseDomainWorkspace from '@/components/workspace/EnterpriseDomainWorkspace'
import { requireWorkspacePage } from '@/lib/page-access/server'
export default async function CloseoutPage(){await requireWorkspacePage('closeout');return <EnterpriseDomainWorkspace domain="closeout"/>}
