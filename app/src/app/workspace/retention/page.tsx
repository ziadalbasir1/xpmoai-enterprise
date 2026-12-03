import EnterpriseDomainWorkspace from '@/components/workspace/EnterpriseDomainWorkspace'
import { requireWorkspacePage } from '@/lib/page-access/server'
export default async function RetentionPage(){await requireWorkspacePage('retention');return <EnterpriseDomainWorkspace domain="retention"/>}
