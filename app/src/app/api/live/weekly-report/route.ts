import { NextRequest, NextResponse } from 'next/server'
import { fetchBridgeProjects, getAllowedProjects, getLiveAccess } from '@/lib/liveAccess'
import { normalizeWeeklyReport } from '@/lib/weeklyReportNormalize'
import { getBridgeConfig } from '@/lib/liveBridgeConfig'

export async function GET(req: NextRequest) {
  try {
    const access = await getLiveAccess(req)
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status })
    }

    const { searchParams } = new URL(req.url)
    const eps_ids = searchParams.get('eps_ids') || 'all'
    const requestedProjectIds = searchParams.get('project_ids') || 'all'
    const requestedDisciplines = (searchParams.get('disciplines') || searchParams.get('discipline') || '')
      .split(',').map(value => value.trim()).filter(Boolean)
    if (!requestedDisciplines.length || requestedDisciplines.length > 2 || (requestedDisciplines.includes('all') && requestedDisciplines.length > 1)) {
      return NextResponse.json({ error: 'Select All Disciplines or one or two assigned disciplines.' }, { status: 400 })
    }
    const requestedPhases=(searchParams.get('phases')||searchParams.get('phase')||'all').split(',').map(v=>v.trim()).filter(Boolean)
    if(!requestedPhases.length||(requestedPhases.includes('all')&&requestedPhases.length>1))return NextResponse.json({error:'Select All Phases or one or more assigned phases.'},{status:400})
    const requestedYears=(searchParams.get('years')||searchParams.get('year')||'').split(',').map(value=>value.trim()).filter(Boolean)
    if(requestedYears.some(year=>!/^20\d{2}$/.test(year)))return NextResponse.json({error:'years must contain comma-separated four-digit calendar years.'},{status:400})
    const years=Array.from(new Set(requestedYears)).sort()

    let projectIds: string[]
    if (requestedProjectIds === 'all') {
      const projects = access.allowed === null
        ? await fetchBridgeProjects()
        : (await getAllowedProjects(access.allowed)).projects
      projectIds = projects.map(project => String(project.projectId))
    } else {
      projectIds = requestedProjectIds.split(',').map(id => id.trim()).filter(Boolean)
      if (!projectIds.length || projectIds.some(id => !/^\d+$/.test(id))) {
        return NextResponse.json({ error: 'project_ids must be a comma-separated list of numeric P6 project IDs' }, { status: 400 })
      }

      if (access.allowed !== null) {
        const { ids: allowedIds } = await getAllowedProjects(access.allowed)
        if (projectIds.some(id => !allowedIds.has(id))) {
          return NextResponse.json({ error: 'You do not have access to one or more requested projects.' }, { status: 403 })
        }
      }
    }

    if (!projectIds.length) {
      return NextResponse.json({ error: 'No authorized projects are available.' }, { status: 403 })
    }

    const project_ids = projectIds.join(',')
    const bridge = getBridgeConfig()

    const disciplineResponse = await fetch(
      `${bridge.url}/api/disciplines?project_ids=${encodeURIComponent(project_ids)}`,
      { headers: bridge.headers, cache: 'no-store', signal: AbortSignal.timeout(15_000) },
    )
    const disciplineData = await disciplineResponse.json().catch(() => ({}))
    if (!disciplineResponse.ok) {
      return NextResponse.json({ error: 'Unable to validate the selected discipline.' }, { status: 503 })
    }
    const validDisciplines = Array.isArray(disciplineData.disciplines) ? disciplineData.disciplines : []
    const selectedDisciplines = requestedDisciplines.filter(value => value !== 'all')
    if (selectedDisciplines.some(discipline => !validDisciplines.some((item: { code?: unknown }) => item.code === discipline))) {
      return NextResponse.json({ error: 'The selected discipline is not assigned to the authorized projects.' }, { status: 400 })
    }
    const phaseResponse=await fetch(`${bridge.url}/api/phases?project_ids=${encodeURIComponent(project_ids)}`,{headers:bridge.headers,cache:'no-store',signal:AbortSignal.timeout(15000)})
    const phaseData=await phaseResponse.json().catch(()=>({})),validPhases=Array.isArray(phaseData.phases)?phaseData.phases:[],selectedPhases=requestedPhases.filter(value=>value!=='all')
    if(!phaseResponse.ok)return NextResponse.json({error:'Unable to validate the selected phase.'},{status:503})
    if(selectedPhases.some(phase=>!validPhases.some((item:{code?:unknown})=>item.code===phase)))return NextResponse.json({error:'The selected phase is not assigned to the authorized projects.'},{status:400})
    const disciplines = selectedDisciplines.length ? selectedDisciplines : ['']
    const selectedPhaseScope=selectedPhases.join(',')
    const reports = await Promise.all(disciplines.map(async discipline => {
      const url = `${bridge.url}/api/weekly-report?eps_ids=${encodeURIComponent(eps_ids)}&project_ids=${encodeURIComponent(project_ids)}${discipline ? `&discipline=${encodeURIComponent(discipline)}` : ''}${selectedPhaseScope?`&phases=${encodeURIComponent(selectedPhaseScope)}`:''}${years.length?`&years=${encodeURIComponent(years.join(','))}`:''}`
      const response = await fetch(url, { method:'GET',headers:{...bridge.headers},cache:'no-store',signal:AbortSignal.timeout(60_000) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(`Bridge weekly-report returned HTTP ${response.status}`)
      return normalizeWeeklyReport(data, projectIds, discipline || 'All Disciplines')
    }))
    const primary = reports[0]
    primary.meta.disciplines = requestedDisciplines.includes('all') ? ['All Disciplines'] : selectedDisciplines
    primary.meta.phases=requestedPhases.includes('all')?['All Phases']:selectedPhases
    primary.meta.year=years.length===1?years[0]:undefined
    primary.meta.years=years.length?years:undefined
    if (reports.length === 2) primary.comparisons = reports.map((report,index) => ({ discipline:selectedDisciplines[index],evm:report.evm,scurve:report.scurve }))
    return NextResponse.json(primary)
  } catch (e: unknown) {
    return NextResponse.json(
      { error: 'weekly-report proxy failed', detail: e instanceof Error ? e.message : 'fetch failed' },
      { status: 500 }
    )
  }
}
