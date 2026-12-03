import PageVisibilityAdmin from '@/components/workspace/PageVisibilityAdmin'
import {requireWorkspaceUser} from '@/lib/page-access/server'
import {redirect} from 'next/navigation'
export default async function PageControls(){const user=await requireWorkspaceUser();if(user.role!=='admin')redirect('/workspace/unavailable');return <div className="p-5 lg:p-8"><div className="mb-6"><p className="text-xs font-black uppercase tracking-[.16em] text-[#76933c]">Administration</p><h1 className="text-3xl font-black text-[#0e2841]">Page Visibility</h1><p className="mt-2 max-w-3xl text-sm text-slate-600">Control which redesigned pages are enabled and which roles can open them. Existing dashboard pages are unaffected.</p></div><PageVisibilityAdmin/></div>}
