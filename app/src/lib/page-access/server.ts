import {redirect} from 'next/navigation'
import type {SessionUser} from '@/lib/sessionUser'
import {workspacePage} from './registry'
import {serverV13User} from '@/lib/v13Store'

function isLocalDemoMode(){return process.env.APP_ENV==='development'}

export async function requireWorkspaceUser():Promise<SessionUser>{
 const user=await serverV13User()
 if(!user)redirect('/login')
 // Local development keeps demo review away from the account database. The
 // signed NextAuth token still identifies the already-authorized user.
 if(isLocalDemoMode())return{id:Number(user.id)||0,role:user.role,email:user.email}
 const {query}=await import('@/lib/db')
 const rows=await query<{id:number;role:string}>('SELECT id,role FROM users WHERE email=? AND is_active=1 LIMIT 1',[user.email])
 if(!rows.length)redirect('/login')
 return{id:rows[0].id,role:rows[0].role,email:user.email}
}

export async function requireWorkspacePage(key:string){
 const user=await requireWorkspaceUser()
 if(isLocalDemoMode()){
  const page=workspacePage(key)
  if(!page?.defaultEnabled||!page.defaultRoles.includes(user.role as 'admin'|'reviewer'|'viewer'))redirect('/workspace/unavailable')
  return user
 }
 const {canAccessPage}=await import('./authorization')
 if(!(await canAccessPage(user,key)))redirect('/workspace/unavailable')
 return user
}
