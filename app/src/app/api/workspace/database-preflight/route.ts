import {NextRequest,NextResponse} from 'next/server'
import {expandAllowed,fetchEpsNodes,getAllowedProjects,getLiveAccess} from '@/lib/liveAccess'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const normalizeEps=(value:unknown)=>String(value||'').normalize('NFKC').replace(/[‐‑‒–—−]/g,'-').replace(/\s+/g,' ').trim().toLowerCase()

export async function GET(req:NextRequest){
 const access=await getLiveAccess(req)
 if(!access.ok)return NextResponse.json({error:access.error},{status:access.status})
 try{
  const source=normalizeEps(req.nextUrl.searchParams.get('source_eps'))
  const target=normalizeEps(req.nextUrl.searchParams.get('target_eps'))
  if(!source||!target)return NextResponse.json({error:'Source EPS and Approved EPS target are required.'},{status:400})
  const nodes=(await fetchEpsNodes()).filter(node=>node.type==='eps')
  const visibleIds=access.allowed===null?null:await expandAllowed(access.allowed)
  const visible=visibleIds===null?nodes:nodes.filter(node=>visibleIds.has(String(node.wbsId)))
  const matches=(needle:string)=>visible.filter(node=>String(node.wbsId)===needle||normalizeEps(node.name)===needle||normalizeEps(node.longName)===needle||normalizeEps(node.path)===needle)
  const sourceMatches=matches(source),targetMatches=matches(target)
  const suggestions=(needle:string)=>visible.filter(node=>normalizeEps(node.name).includes(needle)||needle.includes(normalizeEps(node.name))).slice(0,5).map(node=>node.path)
  if(sourceMatches.length!==1)return NextResponse.json({error:sourceMatches.length?'Source EPS is ambiguous; enter its full hierarchy path.':'Source EPS was not found in your authorized Primavera scope.',suggestions:suggestions(source)},{status:404})
  if(targetMatches.length!==1)return NextResponse.json({error:targetMatches.length?'Approved EPS target is ambiguous; enter its full hierarchy path.':'Approved EPS target was not found in your authorized Primavera scope.',suggestions:suggestions(target)},{status:404})
  const sourceNode=sourceMatches[0],targetNode=targetMatches[0]
  const {projects}=await getAllowedProjects([String(sourceNode.wbsId)])
  const hasActivityCounts=projects.some(project=>project.activityCount!=null||project.taskCount!=null||project.activity_count!=null)
  const activityCount=hasActivityCounts?projects.reduce((sum,project)=>sum+Number(project.activityCount||project.taskCount||project.activity_count||0),0):null
  return NextResponse.json({readOnly:true,source:{id:sourceNode.wbsId,name:sourceNode.name,path:sourceNode.path},target:{id:targetNode.wbsId,name:targetNode.name,path:targetNode.path},projectCount:projects.length,activityCount,estimatedBatches:activityCount==null?null:Math.ceil(activityCount/20000),projects:projects.slice(0,25).map(project=>({id:project.projectId,name:project.projectName,activityCount:project.activityCount??project.taskCount??project.activity_count??null}))})
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Unable to complete read-only preflight'},{status:503})}
}
