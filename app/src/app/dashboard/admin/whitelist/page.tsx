'use client'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'

interface WhitelistEntry { id: number; email: string; notes: string; added_at: string }
interface PendingUser { id: number; name: string; email: string; organization: string; created_at: string }
interface ActiveUser { id: number; name: string; email: string; organization: string; role: string; access_expires_at: string | null; is_active: number }

function ExpiryBadge({ expiresAt, isActive, role }: { expiresAt: string | null; isActive: number; role: string }) {
  if (role === 'admin') {
    return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background: 'rgba(15,158,213,0.1)', color: '#1F4E79' }}>Permanent</span>
  }
  if (!isActive) return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background: 'rgba(192,0,0,0.1)', color: '#8B1A1A' }}>Expired</span>
  if (!expiresAt) return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background: 'rgba(118,147,60,0.1)', color: '#2D5A27' }}>Awaiting first login</span>
  const mins = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 60000)
  if (mins <= 0) return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background: 'rgba(192,0,0,0.1)', color: '#8B1A1A' }}>Expired</span>
  const label = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m left` : `${mins}m left`
  if (mins < 120) return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background: 'rgba(212,160,23,0.15)', color: '#258B88' }}>{label}</span>
  return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background: 'rgba(25,107,36,0.1)', color: '#196B24' }}>{label}</span>
}

function RoleBadge({ role }: { role: string }) {
  const colors: Record<string, { bg: string; color: string }> = {
    admin:    { bg: 'rgba(192,0,0,0.1)',    color: '#8B1A1A' },
    reviewer: { bg: 'rgba(15,158,213,0.1)', color: '#1F4E79' },
    viewer:   { bg: 'rgba(118,147,60,0.1)', color: '#2D5A27' },
  }
  const s = colors[role] ?? colors.viewer
  return <span className="px-2 py-0.5 rounded text-xs font-semibold capitalize" style={{ background: s.bg, color: s.color }}>{role}</span>
}

export default function WhitelistPage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([])
  const [pending, setPending] = useState<PendingUser[]>([])
  const [active, setActive] = useState<ActiveUser[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [addEmail, setAddEmail] = useState('')
  const [addNotes, setAddNotes] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  const [msg, setMsg] = useState('')

  const userRole = (session?.user as { role?: string })?.role

  useEffect(() => {
    if (status === 'authenticated' && userRole !== undefined && userRole !== 'admin') router.push('/dashboard')
  }, [status, userRole, router])

  async function loadData() {
    setLoadError('')
    try {
      const res = await fetch('/api/admin/whitelist', { cache: 'no-store' })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setLoadError(d.error || 'Access denied. Make sure your account has admin role.')
        setLoading(false)
        return
      }
      const data = await res.json()
      setWhitelist(data.whitelist ?? [])
      setPending(data.pending ?? [])
      setActive(data.active ?? [])
    } catch {
      setLoadError('Network error loading data.')
    }
    setLoading(false)
  }

  useEffect(() => {
    if (status === 'authenticated' && userRole === 'admin') loadData()
    if (status === 'unauthenticated') setLoading(false)
  }, [status, userRole])

  function flash(m: string) { setMsg(m); setTimeout(() => setMsg(''), 3500) }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setAddError('')
    if (!addEmail.trim()) { setAddError('Email is required.'); return }
    setAdding(true)
    const res = await fetch('/api/admin/whitelist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: addEmail.trim(), notes: addNotes.trim() }),
    })
    const data = await res.json()
    if (!res.ok) { setAddError(data.error || 'Failed.'); setAdding(false); return }
    setAddEmail(''); setAddNotes('')
    flash('Email added to whitelist.')
    await loadData()
    setAdding(false)
  }

  async function handleDelete(id: number) {
    await fetch('/api/admin/whitelist', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    flash('Entry removed.')
    await loadData()
  }

  async function handleAction(userId: number, action: 'approve' | 'reject' | 'renew', email?: string) {
    await fetch('/api/admin/whitelist', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, action, email }),
    })
    if (action === 'renew') flash('Access renewed.')
    else if (action === 'approve') flash('User approved.')
    else flash('User rejected.')
    await loadData()
  }

  if (status === 'loading' || loading) {
    return <div className="flex items-center justify-center min-h-[60vh]" style={{ color: 'var(--text-secondary)' }}>Loading...</div>
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="p-4 rounded-xl text-sm max-w-md text-center" style={{ background: 'rgba(192,0,0,0.08)', border: '1px solid rgba(192,0,0,0.2)', color: '#8B1A1A' }}>
          {loadError}
        </div>
        <button onClick={loadData} className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ background: '#2D5A27' }}>Retry</button>
      </div>
    )
  }

  const inputStyle: React.CSSProperties = {
    padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)',
    background: 'var(--surface-0)', color: 'var(--text-primary)', fontSize: '14px', outline: 'none',
  }
  const thStyle: React.CSSProperties = {
    textAlign: 'left', paddingBottom: '8px', paddingRight: '16px',
    fontSize: '11px', fontWeight: 600, textTransform: 'uppercase',
    letterSpacing: '0.05em', color: 'var(--text-muted)',
  }
  const tdStyle: React.CSSProperties = {
    paddingTop: '10px', paddingBottom: '10px', paddingRight: '16px',
    borderBottom: '1px solid var(--border)',
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="font-display font-bold text-2xl" style={{ color: 'var(--text-primary)' }}>Beta Access Control</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            Reviewers get 24 hours of access starting from their first login.
            <strong> @xpmoai.com</strong> = Reviewer (permanent) ·
            <strong> @zalbasireppm.com</strong> = Admin (permanent)
          </p>
        </div>
        <span className="px-3 py-1 rounded-lg text-xs font-semibold uppercase tracking-wider"
          style={{ background: 'rgba(192,0,0,0.1)', color: '#8B1A1A', border: '1px solid rgba(192,0,0,0.2)' }}>
          Admin Only
        </span>
      </div>

      {msg && (
        <div className="mb-6 p-3 rounded-xl text-sm" style={{ background: 'rgba(118,147,60,0.1)', border: '1px solid rgba(118,147,60,0.25)', color: '#2D5A27' }}>
          {msg}
        </div>
      )}

      {/* Add to whitelist */}
      <div className="rounded-xl p-6 mb-6" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
        <h2 className="font-semibold mb-4" style={{ color: '#1E3D1A' }}>Add Email to Whitelist</h2>
        <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-3">
          <input value={addEmail} onChange={e => setAddEmail(e.target.value)}
            placeholder="tester@company.com" type="email" style={{ ...inputStyle, flex: 2 }} />
          <input value={addNotes} onChange={e => setAddNotes(e.target.value)}
            placeholder="Notes (optional)" style={{ ...inputStyle, flex: 2 }} />
          <button type="submit" disabled={adding}
            className="px-6 py-2.5 rounded-lg font-semibold text-white text-sm hover:opacity-90 flex-shrink-0"
            style={{ background: adding ? '#a0a0a0' : '#2D5A27', cursor: adding ? 'not-allowed' : 'pointer' }}>
            {adding ? 'Adding...' : '+ Add'}
          </button>
        </form>
        {addError && <p className="mt-2 text-xs" style={{ color: '#8B1A1A' }}>{addError}</p>}
      </div>

      {/* Active users */}
      <div className="rounded-xl p-6 mb-6" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold" style={{ color: '#1E3D1A' }}>Active Beta Users</h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold" style={{ background: 'rgba(118,147,60,0.12)', color: '#2D5A27' }}>{active.length}</span>
        </div>
        {active.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No approved beta users yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr style={{ borderBottom: '1px solid var(--border)' }}>
                <th style={thStyle}>Name</th><th style={thStyle}>Email</th>
                <th style={thStyle}>Org</th><th style={thStyle}>Role</th>
                <th style={thStyle}>Access</th><th style={thStyle}></th>
              </tr></thead>
              <tbody>
                {active.map(u => (
                  <tr key={u.id}>
                    <td style={{ ...tdStyle, fontWeight: 500, color: 'var(--text-primary)' }}>{u.name}</td>
                    <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>{u.email}</td>
                    <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>{u.organization || '—'}</td>
                    <td style={tdStyle}><RoleBadge role={u.role} /></td>
                    <td style={tdStyle}><ExpiryBadge expiresAt={u.access_expires_at} isActive={u.is_active} role={u.role} /></td>
                    <td style={tdStyle}>
                      {u.role !== 'admin' && (
                        <button onClick={() => handleAction(u.id, 'renew', u.email)}
                          className="px-3 py-1 rounded-lg text-xs font-semibold hover:opacity-90 text-white"
                          style={{ background: '#1F4E79' }}>Renew</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pending */}
      <div className="rounded-xl p-6 mb-6" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold" style={{ color: '#1E3D1A' }}>Pending Registrations</h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold"
            style={{ background: pending.length > 0 ? 'rgba(212,160,23,0.15)' : 'var(--surface-0)', color: pending.length > 0 ? '#258B88' : 'var(--text-muted)' }}>
            {pending.length}
          </span>
        </div>
        {pending.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No pending requests.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr style={{ borderBottom: '1px solid var(--border)' }}>
                <th style={thStyle}>Name</th><th style={thStyle}>Org</th>
                <th style={thStyle}>Email</th><th style={thStyle}>Date</th><th style={thStyle}>Actions</th>
              </tr></thead>
              <tbody>
                {pending.map(u => (
                  <tr key={u.id}>
                    <td style={{ ...tdStyle, fontWeight: 500, color: 'var(--text-primary)' }}>{u.name}</td>
                    <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>{u.organization || '—'}</td>
                    <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>{u.email}</td>
                    <td style={{ ...tdStyle, fontSize: '12px', color: 'var(--text-muted)' }}>{new Date(u.created_at).toLocaleDateString()}</td>
                    <td style={tdStyle}>
                      <div className="flex gap-2">
                        <button onClick={() => handleAction(u.id, 'approve', u.email)}
                          className="px-3 py-1 rounded-lg text-xs font-semibold text-white hover:opacity-90"
                          style={{ background: '#196B24' }}>Approve</button>
                        <button onClick={() => handleAction(u.id, 'reject', u.email)}
                          className="px-3 py-1 rounded-lg text-xs font-semibold text-white hover:opacity-90"
                          style={{ background: '#8B1A1A' }}>Reject</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Whitelist */}
      <div className="rounded-xl p-6" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold" style={{ color: '#1E3D1A' }}>Email Whitelist</h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold" style={{ background: 'rgba(118,147,60,0.12)', color: '#2D5A27' }}>{whitelist.length}</span>
        </div>
        {whitelist.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Whitelist is empty.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr style={{ borderBottom: '1px solid var(--border)' }}>
                <th style={thStyle}>Email</th><th style={thStyle}>Notes</th>
                <th style={thStyle}>Added</th><th style={thStyle}></th>
              </tr></thead>
              <tbody>
                {whitelist.map(w => (
                  <tr key={w.id}>
                    <td style={{ ...tdStyle, fontWeight: 500, color: 'var(--text-primary)' }}>{w.email}</td>
                    <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>{w.notes || '—'}</td>
                    <td style={{ ...tdStyle, fontSize: '12px', color: 'var(--text-muted)' }}>{new Date(w.added_at).toLocaleDateString()}</td>
                    <td style={tdStyle}>
                      <button onClick={() => handleDelete(w.id)}
                        className="px-3 py-1 rounded-lg text-xs font-semibold hover:opacity-80"
                        style={{ background: 'rgba(192,0,0,0.08)', color: '#8B1A1A', border: '1px solid rgba(192,0,0,0.2)' }}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
