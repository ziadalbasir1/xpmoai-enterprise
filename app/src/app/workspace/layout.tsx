import WorkspaceShell from '@/components/workspace/WorkspaceShell'
import {requireWorkspaceUser} from '@/lib/page-access/server'
export default async function WorkspaceLayout({children}:{children:React.ReactNode}){await requireWorkspaceUser();return <WorkspaceShell>{children}</WorkspaceShell>}
