import {NextRequest,NextResponse} from 'next/server'
import {apiV13User} from '@/lib/v13Store'
import {WORKSPACE_PAGES} from '@/lib/page-access/registry'
export const dynamic='force-dynamic'
export async function GET(req:NextRequest){
 if(process.env.APP_ENV==='development'){
  const user=await apiV13User(req);if(!user)return NextResponse.json({error:'Not authenticated'},{status:401})
  return NextResponse.json({pages:WORKSPACE_PAGES.filter(page=>page.defaultEnabled&&page.defaultRoles.includes(user.role as 'admin'|'reviewer'|'viewer')).map(page=>({...page,allowed:true,enabled:true,preview:false})),role:user.role,email:user.email})
 }
 const {getSessionUser}=await import('@/lib/sessionUser');const {authorizedPages}=await import('@/lib/page-access/authorization')
 const user=await getSessionUser(req);if(!user)return NextResponse.json({error:'Not authenticated'},{status:401})
 try{const pages=await authorizedPages(user);return NextResponse.json({pages:pages.filter(page=>page.allowed&&page.enabled),role:user.role,email:user.email})}catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Unable to load pages'},{status:500})}
}
