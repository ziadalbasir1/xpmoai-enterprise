import { NextRequest, NextResponse } from 'next/server'
import { fetchBridgeProjects, getAllowedProjects, getLiveAccess } from '@/lib/liveAccess'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

export async function GET(req:NextRequest){
  const access=await getLiveAccess(req)
  if(!access.ok)return NextResponse.json({error:access.error},{status:access.status})
  const requested=(new URL(req.url).searchParams.get('project_ids')||'').trim()
  let ids=requested==='all'?(access.allowed===null?(await fetchBridgeProjects()).map(p=>String(p.projectId)):(await getAllowedProjects(access.allowed)).projects.map(p=>String(p.projectId))):[...new Set(requested.split(',').map(x=>x.trim()).filter(Boolean))]
  if(!ids.length||ids.some(id=>!/^\d+$/.test(id)))return NextResponse.json({error:'project_ids must be numeric P6 project IDs'},{status:400})
  try{
    if(access.allowed!==null){const {ids:allowed}=await getAllowedProjects(access.allowed);if(ids.some(id=>!allowed.has(id)))return NextResponse.json({error:'You do not have access to one or more requested projects.'},{status:403})}
    const bridge=getBridgeConfig(),response=await fetch(`${bridge.url}/api/phases?project_ids=${encodeURIComponent(ids.join(','))}`,{headers:bridge.headers,cache:'no-store',signal:AbortSignal.timeout(30000)}),data=await response.json().catch(()=>({}))
    if(!response.ok)return NextResponse.json({error:'The live phase service is unavailable.'},{status:response.status})
    const phases=Array.isArray(data.phases)?Array.from(new Map(data.phases.map((item:{code?:unknown})=>[String(item.code),item])).values()):[]
    return NextResponse.json({phases,empty:phases.length===0})
  }catch{return NextResponse.json({error:'The live phase service is unavailable.'},{status:503})}
}
