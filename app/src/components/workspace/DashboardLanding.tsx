'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight, BarChart3, Bot, BriefcaseBusiness, CalendarDays,
  ChartNoAxesCombined, CircleGauge, Clock3, DatabaseZap,
  Lightbulb, MessageSquareText, ShieldAlert, Upload, UsersRound,
} from 'lucide-react'

type PageCard = {
  key: string
  name: string
  stage: string
  purpose: string
  route: string
  group: 'Command' | 'Intelligence' | 'Reporting' | 'Operations'
  accent: string
  icon: React.ReactNode
  reports?: { label: string; route: string }[]
}

const pages: PageCard[] = [
  { key: 'development', name: 'New Development Scenarios Analysis', stage: 'Explore and decide', purpose: 'Turn an idea or any optional evidence into comparable development scenarios, investment intelligence and a structured programme.', route: '/workspace/development', group: 'Command', accent: 'from-[#123b42] to-[#548235]', icon: <Lightbulb className="h-5 w-5" /> },
  { key: 'portfolio-command', name: 'Portfolio Command Centre', stage: 'Decide and act', purpose: 'Open the new portfolio workspace for EPS and project performance, evidence and management priorities.', route: '/workspace/portfolio', group: 'Command', accent: 'from-[#0e2841] to-[#1f4e79]', icon: <BriefcaseBusiness className="h-5 w-5" /> },
  { key: 'directory', name: 'Schedule Approval', stage: 'Find and control', purpose: 'Browse uploaded schedules, revisions, approval status and the current controlled file.', route: '/dashboard/directory', group: 'Operations', accent: 'from-[#1f4e79] to-[#47769e]', icon: <DatabaseZap className="h-5 w-5" /> },
  { key: 'upload', name: 'Upload Schedule', stage: 'Register and analyse', purpose: 'Upload a P6 schedule and continue directly into activity-code and quality analysis.', route: '/dashboard/upload', group: 'Operations', accent: 'from-[#4f6228] to-[#76933c]', icon: <Upload className="h-5 w-5" /> },
  { key: 'project', name: 'Project Intelligence', stage: 'Investigate and correct', purpose: 'Review project KPIs, DCMA checks, activities, insights and controlled code actions.', route: '/dashboard/projects', group: 'Intelligence', accent: 'from-[#0e2841] to-[#385d76]', icon: <CircleGauge className="h-5 w-5" /> },
  { key: 'scurves', name: 'Performance & S-Curves', stage: 'Measure performance', purpose: 'Compare planned, earned and actual performance across time and project scope.', route: '/dashboard/scurves', group: 'Intelligence', accent: 'from-[#2d5a27] to-[#76933c]', icon: <ChartNoAxesCombined className="h-5 w-5" /> },
  { key: 'risk', name: 'Risk Intelligence', stage: 'Expose threats', purpose: 'Focus on schedule health, float, criticality and risks requiring management action.', route: '/dashboard/risk', group: 'Intelligence', accent: 'from-[#8b1a1a] to-[#b45b43]', icon: <ShieldAlert className="h-5 w-5" /> },
  { key: 'advisor', name: 'AI Decision Advisor', stage: 'Explain and recommend', purpose: 'Turn available project evidence into traceable observations and management recommendations.', route: '/dashboard/advisor', group: 'Intelligence', accent: 'from-[#4d396f] to-[#765a9c]', icon: <Bot className="h-5 w-5" /> },
  { key: 'weekly', name: 'Weekly Process', stage: 'Report the period', purpose: 'Open the shared management report for weekly progress or monthly executive review.', route: '/dashboard/weekly-report?period=weekly', group: 'Reporting', accent: 'from-[#258b88] to-[#237B8B]', icon: <CalendarDays className="h-5 w-5" />, reports: [{label:'Weekly Report',route:'/dashboard/weekly-report?period=weekly'},{label:'Monthly Report',route:'/dashboard/weekly-report?period=monthly'}] },
  { key: 'snapshots', name: 'Snapshot Manager', stage: 'Control versions', purpose: 'Manage portfolio snapshots and the schedule versions used by reporting and analysis.', route: '/dashboard/portfolio', group: 'Operations', accent: 'from-[#38566f] to-[#607d91]', icon: <Clock3 className="h-5 w-5" /> },
  { key: 'data-organizer', name: 'Data Organizer', stage: 'Govern Primavera data', purpose: 'Analyse, review, approve, inject and verify controlled activity-code operations.', route: '/workspace/data-organizer', group: 'Operations', accent: 'from-[#258b88] to-[#237B8B]', icon: <BarChart3 className="h-5 w-5" /> },
  { key: 'assurance', name: 'Schedule Assurance', stage: 'Review and approve', purpose: 'Control baseline and update review, findings, responses, acceptance and history.', route: '/workspace/schedule-assurance', group: 'Operations', accent: 'from-[#4f6228] to-[#76933c]', icon: <UsersRound className="h-5 w-5" /> },
  { key: 'feedback', name: 'Feedback', stage: 'Improve the product', purpose: 'Record practical feedback while the planning and controls products are being stabilized.', route: '/dashboard/feedback', group: 'Operations', accent: 'from-[#5c6470] to-[#89929d]', icon: <MessageSquareText className="h-5 w-5" /> },
]

const groups: PageCard['group'][] = ['Command', 'Intelligence', 'Reporting', 'Operations']

export default function DashboardLanding() {
  const [lastOpened, setLastOpened] = useState('')
  const [activeGroup, setActiveGroup] = useState<'All' | PageCard['group']>('All')

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try { setLastOpened(localStorage.getItem('xpmo-main-last-page') || '') } catch {}
    })
    return () => window.cancelAnimationFrame(frame)
  }, [])

  const visible = useMemo(() => {
    return activeGroup === 'All' ? pages : pages.filter(page => page.group === activeGroup)
  }, [activeGroup])

  function remember(page: PageCard) {
    try { localStorage.setItem('xpmo-main-last-page', page.key) } catch {}
    setLastOpened(page.key)
  }

  return <div className="xpmo-dashboard-landing space-y-4 p-3 lg:p-5">
    <header className="overflow-hidden rounded-2xl bg-[#0e2841] text-white shadow-lg">
      <div className="grid lg:grid-cols-[1.45fr_.75fr]">
        <div className="bg-gradient-to-br from-[#0e2841] via-[#183c3a] to-[#2d5a27] p-6 lg:p-9">
          <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#c4d79b]">XPMO AI · Project Controls Workspace</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-black leading-tight lg:text-4xl">Your work starts here.<br/><span className="text-[#79d4c5]">Choose the outcome you need.</span></h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/65">All operational pages now belong to one Workspace. Select any card once to open that planning and controls capability.</p>
        </div>
        <div className="grid grid-cols-2 gap-px bg-white/10">
          <Summary label="Available pages" value={String(pages.length)} />
          <Summary label="Current focus" value="Planning & Control" />
          <Summary label="Navigation" value="One workspace" />
          <Summary label="Visibility" value="Controls next" />
        </div>
      </div>
    </header>

    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.18em] text-[#76933c]">Workspace pages</p>
          <h2 className="text-xl font-black text-[#0e2841]">Open a command, intelligence, report or operation page</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['All', ...groups] as const).map(group => <button key={group} onClick={() => setActiveGroup(group)}
            aria-pressed={activeGroup === group}
            className={`xpmo-page-filter rounded-full border-2 px-4 py-2 text-xs font-black transition ${activeGroup === group ? 'is-active border-[#0e2841] bg-[#0e2841] text-white shadow-md' : 'border-slate-300 bg-white text-[#0e2841] shadow-sm hover:border-[#76933c] hover:bg-[#eef4e9]'}`}>{group}</button>)}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map(page => <div key={page.key}
          className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg focus-within:ring-4 focus-within:ring-[#76933c]/40">
          <article>
          <div className={`bg-gradient-to-r ${page.accent} p-3 text-white`}>
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15">{page.icon}</span>
              <div className="flex gap-2">
                {page.key === lastOpened && <span className="rounded-full bg-white/15 px-2 py-1 text-[9px] font-black uppercase">Last opened</span>}
                <span className="rounded-full bg-emerald-300 px-2 py-1 text-[9px] font-black uppercase text-emerald-950">{page.group}</span>
              </div>
            </div>
            <p className="mt-2 text-[9px] font-black uppercase tracking-wider text-white/60">{page.stage}</p>
            <h3 className="mt-0.5 text-base font-black">{page.name}</h3>
          </div>
          <div className="flex min-h-24 flex-col p-3">
            <p className="text-xs leading-4 text-slate-600">{page.purpose}</p>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2">
              {(page.reports || [{label:'Open',route:page.route}]).map(action => <Link key={action.route} href={action.route} onClick={() => remember(page)} aria-label={`${action.label}: ${page.name}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/35 bg-[#0e2841] px-3 py-1.5 text-[10px] font-black text-white shadow-sm transition hover:border-[#c4d79b] hover:bg-[#2d5a27] focus-visible:outline-none">
                {action.label}<ArrowRight className="h-3.5 w-3.5"/>
              </Link>)}
            </div>
          </div>
          </article>
        </div>)}
      </div>
    </section>
  </div>
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div className="bg-white/5 p-5"><p className="text-[9px] font-black uppercase tracking-wider text-white/45">{label}</p><p className="mt-2 text-lg font-black">{value}</p></div>
}
