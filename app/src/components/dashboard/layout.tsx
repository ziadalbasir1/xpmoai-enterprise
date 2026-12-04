'use client'
import { useSession, signOut } from 'next-auth/react'
import { useRouter, usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useTheme } from '@/lib/theme-context'

const NAV = [
  { href: '/dashboard',           icon: '◈', label: 'Portfolio Overview',  module: '01' },
  { href: '/dashboard/projects',  icon: '▦', label: 'Projects',            module: '02' },
  { href: '/dashboard/scurves',   icon: '◉', label: 'S-Curves',            module: '03' },
  { href: '/dashboard/risk',      icon: '⬡', label: 'Risk Intelligence',   module: '04' },
  { href: '/dashboard/advisor',   icon: '✦', label: 'AI Advisor',          module: '06' },
]

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession()
  const router   = useRouter()
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const [dataSource, setDataSource] = useState<'upload' | 'live'>('upload')
  const [bridgeStatus, setBridgeStatus] = useState<'checking' | 'connected' | 'disconnected'>('disconnected')
  const { theme, toggleTheme } = useTheme()

  useEffect(() => {
    // Allow access in development without auth for UI preview
    if (process.env.NODE_ENV === 'production' && status === 'unauthenticated') {
      router.push('/login')
    }
  }, [status, router])

  useEffect(() => {
    if (dataSource !== 'live') return

    const controller = new AbortController()

    fetch('/api/live/health', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) return false
        const body: unknown = await response.json()
        return !!body && typeof body === 'object' && (body as { ok?: unknown }).ok === true
      })
      .then(connected => setBridgeStatus(connected ? 'connected' : 'disconnected'))
      .catch(() => {
        if (!controller.signal.aborted) setBridgeStatus('disconnected')
      })

    return () => controller.abort()
  }, [dataSource])

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface-0)' }}>
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xl text-white"
            style={{ background: 'linear-gradient(135deg, #2d5a27, #1e3d1a)' }}>X</div>
          <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--surface-0)' }}>

      {/* Sidebar */}
      <aside className={`flex flex-col transition-all duration-300 border-r ${collapsed ? 'w-16' : 'w-64'}`}
        style={{ borderColor: 'var(--border)', background: 'var(--surface-1)', minHeight: '100vh' }}>

        {/* Logo */}
        <div className="p-4 border-b flex items-center gap-3" style={{ borderColor: 'var(--border)' }}>
          {collapsed ? (
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-sm flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, #4a7c3f, #2d5a27)' }}>X</div>
          ) : (
            <Image
              src="/xpmoai-brand-2027.png"
              alt="XPMO AI"
              width={130}
              height={47}
              style={{ objectFit: 'contain', objectPosition: 'left' }}
              priority
            />
          )}
          <button onClick={() => setCollapsed(!collapsed)}
            className="ml-auto text-xs p-1 rounded hover:bg-white/5 transition-colors flex-shrink-0"
            style={{ color: 'var(--text-muted)' }}>
            {collapsed ? '›' : '‹'}
          </button>
        </div>

        {/* Data source toggle */}
        {!collapsed && (
          <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
            <div className="text-xs mb-2" style={{ color: 'var(--text-muted)' }}>Data Source</div>
            <div className="flex rounded-lg overflow-hidden" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              {(['upload', 'live'] as const).map(src => (
                <button key={src} onClick={() => {
                  setDataSource(src)
                  setBridgeStatus(src === 'live' ? 'checking' : 'disconnected')
                }}
                  className="flex-1 py-1.5 text-xs font-medium transition-all duration-200 capitalize"
                  style={{
                    background: dataSource === src ? 'var(--brand-primary)' : 'transparent',
                    color: dataSource === src ? 'white' : 'var(--text-muted)',
                  }}>
                  {src === 'live' ? '⚡ Live' : '↑ Upload'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1">
          {!collapsed && (
            <div className="section-title px-2 mb-3">Platform Modules</div>
          )}
          {NAV.map(item => {
            const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
            return (
              <Link key={item.href} href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group relative ${
                  active ? 'text-white' : 'hover:text-white'
                }`}
                style={{
                  background: active ? 'rgba(45,90,39,0.12)' : 'transparent',
                  color: active ? 'var(--brand-primary)' : 'var(--text-secondary)',
                  borderLeft: active ? '2px solid var(--brand-primary)' : '2px solid transparent',
                }}>
                <span className="text-base flex-shrink-0">{item.icon}</span>
                {!collapsed && (
                  <>
                    <span className="text-sm font-medium flex-1">{item.label}</span>
                    <span className="text-xs opacity-40 font-mono">{item.module}</span>
                  </>
                )}
              </Link>
            )
          })}
        </nav>

        {/* User footer */}
        <div className="p-3 border-t" style={{ borderColor: 'var(--border)' }}>
          {!collapsed ? (
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
                style={{ background: 'linear-gradient(135deg, #79d4c5, #e09020)' }}>
                {session?.user?.name?.[0] || 'Z'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-white truncate">{session?.user?.name}</div>
                <div className="text-xs truncate capitalize" style={{ color: 'var(--text-muted)' }}>
                  {(session?.user as { role?: string } | undefined)?.role}
                </div>
              </div>
              <button onClick={() => signOut({ callbackUrl: '/login' })}
                className="text-xs p-1.5 rounded hover:bg-white/5 transition-colors"
                style={{ color: 'var(--text-muted)' }} title="Sign out">
                ⎋
              </button>
            </div>
          ) : (
            <button onClick={() => signOut({ callbackUrl: '/login' })}
              className="w-full flex justify-center p-1.5 rounded hover:bg-white/5"
              style={{ color: 'var(--text-muted)' }}>⎋</button>
          )}
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        {/* Top bar */}
        <div className="sticky top-0 z-10 px-6 py-4 flex items-center justify-between border-b"
          style={{ background: 'var(--surface-0)', borderColor: 'var(--border)', backdropFilter: 'blur(12px)' }}>
          <div>
            <div className="text-xs mb-0.5" style={{ color: 'var(--text-muted)' }}>
              {dataSource === 'live' ? '⚡ Live P6 Connection' : '↑ Uploaded Data'}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full ${
              dataSource === 'live' && bridgeStatus === 'connected' ? 'badge-green' : 'badge-blue'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${dataSource === 'live' && bridgeStatus === 'checking' ? 'animate-pulse' : ''}`}
                style={{ background: dataSource === 'live' && bridgeStatus === 'connected' ? 'var(--brand-primary)' : '#1e64c8' }} />
              {dataSource === 'live'
                ? bridgeStatus === 'checking' ? 'Checking…' : bridgeStatus === 'connected' ? 'Connected' : 'Disconnected'
                : 'Offline Mode'}
            </div>
            {/* Theme Toggle */}
            <button onClick={toggleTheme} className="theme-toggle" title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>
              {theme === 'light' ? '🌙' : '☀️'}
            </button>
          </div>
        </div>

        {/* Page content */}
        <div className="page-enter">
          {children}
        </div>
      </main>
    </div>
  )
}
