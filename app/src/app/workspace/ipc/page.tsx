import EnterpriseDomainWorkspace from '@/components/workspace/EnterpriseDomainWorkspace'
import { requireWorkspacePage } from '@/lib/page-access/server'
export default async function IPCPage(){await requireWorkspacePage('ipc');return <EnterpriseDomainWorkspace domain="ipc"/>}
