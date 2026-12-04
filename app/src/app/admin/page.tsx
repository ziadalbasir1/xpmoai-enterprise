'use client'
import { useEffect, useState } from 'react'
import Image from 'next/image'

interface WhitelistEntry { id: number; email: string; notes: string; added_at: string }
interface PendingUser   { id: number; name: string; email: string; created_at: string }
interface ActiveUser    { id: number; name: string; email: string; role: string; access_expires_at: string | null; is_active: number }
interface EpsGroup      { epsId: string; label: string; path: string; depth: number; projectCount: number; projects: string[] }
interface SessionEntry  { id: number; user_id: number; name: string; email: string; role: string; login_at: string; logout_at: string | null }
interface FeedbackEntry {
  id: number; user_id: number; name: string | null; email: string | null; role: string | null
  overall_rating: number | null; usability_rating: number | null; performance_rating: number | null
  comments: string | null; feature_requests: string | null; issues_found: string | null
  would_recommend: number | null; updated_at: string
}

function fmtDate(s: string | null) { return s ? new Date(s).toLocaleDateString() : '\u2014' }
function fmtTime(s: string | null) { return s ? new Date(s).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '\u2014' }
function fmtDuration(inS: string | null, outS: string | null) {
  if (!inS || !outS) return '\u2014'
  const ms = new Date(outS).getTime() - new Date(inS).getTime()
  if (ms <= 0) return '\u2014'
  const mins = Math.floor(ms / 60000)
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`
}

function ExpiryBadge({ expiresAt, role }: { expiresAt: string | null; role: string }) {
  if (role === 'admin')
    return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background:'rgba(15,158,213,0.1)', color:'#1F4E79' }}>Permanent</span>
  if (!expiresAt) return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background:'rgba(118,147,60,0.1)', color:'#2D5A27' }}>Awaiting first login</span>
  const mins = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 60000)
  if (mins <= 0) return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background:'rgba(192,0,0,0.1)', color:'#8B1A1A' }}>Expired</span>
  const label = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m left` : `${mins}m left`
  if (mins < 120) return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background:'rgba(212,160,23,0.15)', color:'#258B88' }}>{label}</span>
  return <span className="px-2 py-0.5 rounded text-xs font-semibold" style={{ background:'rgba(25,107,36,0.1)', color:'#196B24' }}>{label}</span>
}

function RoleBadge({ role }: { role: string }) {
  const map: Record<string,{bg:string;color:string}> = {
    admin:    { bg:'rgba(192,0,0,0.1)',    color:'#8B1A1A' },
    reviewer: { bg:'rgba(15,158,213,0.1)', color:'#1F4E79' },
    viewer:   { bg:'rgba(118,147,60,0.1)', color:'#2D5A27' },
  }
  const s = map[role] ?? map.viewer
  return <span className="px-2 py-0.5 rounded text-xs font-semibold capitalize" style={{ background:s.bg, color:s.color }}>{role}</span>
}

export default function AdminPage() {
  const [authed,    setAuthed]    = useState<boolean | null>(null)  // null=checking
  const [password,  setPassword]  = useState('')
  const [loginErr,  setLoginErr]  = useState('')
  const [logging,   setLogging]   = useState(false)

  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([])
  const [pending,   setPending]   = useState<PendingUser[]>([])
  const [active,    setActive]    = useState<ActiveUser[]>([])
  const [loading,   setLoading]   = useState(true)
  const [loadErr,   setLoadErr]   = useState('')
  const [addEmail,  setAddEmail]  = useState('')
  const [addNotes,  setAddNotes]  = useState('')
  const [adding,    setAdding]    = useState(false)
  const [addErr,    setAddErr]    = useState('')
  const [msg,       setMsg]       = useState('')
  const [setPwdEmail, setSetPwdEmail] = useState('')
  const [setPwdVal,   setSetPwdVal]   = useState('')
  const [setPwdMsg,   setSetPwdMsg]   = useState('')
  const [setPwdErr,   setSetPwdErr]   = useState('')
  const [setPwding,   setSetPwding]   = useState(false)
  const [epsUserId,   setEpsUserId]   = useState<number | null>(null)
  const [epsGroups,   setEpsGroups]   = useState<EpsGroup[]>([])
  const [epsAssigned, setEpsAssigned] = useState<string[]>([])
  const [epsLoading,  setEpsLoading]  = useState(false)
  const [epsSaving,   setEpsSaving]   = useState(false)
  const [epsErr,      setEpsErr]      = useState('')
  const [feedback,    setFeedback]    = useState<FeedbackEntry[]>([])
  const [sessions,    setSessions]    = useState<SessionEntry[]>([])

  // Check if already authed
  useEffect(() => {
    fetch('/api/admin/auth', { cache: 'no-store' })
      .then(r => { setAuthed(r.ok); if (!r.ok) setLoading(false) })
      .catch(() => { setAuthed(false); setLoading(false) })
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoginErr(''); setLogging(true)
    const r = await fetch('/api/admin/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    if (r.ok) { setAuthed(true) }
    else { setLoginErr('Incorrect password.'); setLogging(false) }
  }

  async function handleLogout() {
    await fetch('/api/admin/auth', { method: 'DELETE' })
    setAuthed(false); setPassword('')
  }

  async function loadData() {
    setLoadErr('')
    try {
      const r = await fetch('/api/admin/whitelist?admin=1', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) {
        setLoadErr(`Error ${r.status}: ${d.detail || d.error || 'Failed to load data.'}`)
        setLoading(false)
        return
      }
      setWhitelist(d.whitelist ?? [])
      setPending(d.pending ?? [])
      setActive(d.active ?? [])
      setSessions(d.sessions ?? [])
      try {
        const fr = await fetch('/api/admin/feedback?admin=1', { cache: 'no-store' })
        if (fr.ok) { const fd = await fr.json(); setFeedback(fd.feedback ?? []) }
      } catch { /* feedback list is optional */ }
    } catch (e) { setLoadErr(`Network error: ${e instanceof Error ? e.message : String(e)}`) }
    setLoading(false)
  }

  useEffect(() => { if (authed) loadData() }, [authed])

  function flash(m: string) { setMsg(m); setTimeout(() => setMsg(''), 3000) }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault(); setAddErr('')
    if (!addEmail.trim()) { setAddErr('Email required.'); return }
    setAdding(true)
    const r = await fetch('/api/admin/whitelist?admin=1', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: addEmail.trim(), notes: addNotes.trim() }),
    })
    const d = await r.json()
    if (!r.ok) { setAddErr(d.error || 'Failed.'); setAdding(false); return }
    setAddEmail(''); setAddNotes(''); flash('Added to whitelist.'); await loadData(); setAdding(false)
  }

  async function handleDelete(id: number) {
    await fetch('/api/admin/whitelist?admin=1', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    flash('Removed.'); await loadData()
  }

  async function handleAction(userId: number, action: string, email?: string) {
    await fetch('/api/admin/whitelist?admin=1', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, action, email }),
    })
    flash(action === 'approve' ? 'Approved.' : action === 'renew' ? 'Renewed.' : 'Rejected.')
    await loadData()
  }

  async function handleSetPassword(e: React.FormEvent) {
    e.preventDefault(); setSetPwdErr(''); setSetPwdMsg('')
    if (setPwdVal.length < 6) { setSetPwdErr('Minimum 6 characters'); return }
    setSetPwding(true)
    const r = await fetch('/api/admin/set-password', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: setPwdEmail, password: setPwdVal }),
    })
    const d = await r.json()
    setSetPwding(false)
    if (!r.ok) { setSetPwdErr(d.error || 'Failed'); return }
    setSetPwdMsg(d.action === 'created' ? '✓ Account created' : '✓ Password updated')
    setSetPwdVal('')
    setTimeout(() => { setSetPwdEmail(''); setSetPwdMsg('') }, 3000)
  }

  async function openEpsEditor(userId: number) {
    if (epsUserId === userId) { setEpsUserId(null); return }
    setEpsUserId(userId); setEpsLoading(true); setEpsErr(''); setEpsGroups([]); setEpsAssigned([])
    try {
      const r = await fetch(`/api/admin/eps-access?userId=${userId}`, { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) { setEpsErr(d.error || 'Failed to load EPS list.'); setEpsLoading(false); return }
      setEpsGroups(d.groups ?? [])
      setEpsAssigned((d.assigned ?? []).map(String))
      if (d.bridgeOffline) setEpsErr('Bridge is offline — EPS list unavailable. Start the bridge and reopen this panel.')
    } catch { setEpsErr('Network error.') }
    setEpsLoading(false)
  }

  function toggleEps(id: string) {
    setEpsAssigned(a => a.includes(id) ? a.filter(x => x !== id) : [...a, id])
  }

  async function saveEps() {
    if (epsUserId === null) return
    setEpsSaving(true); setEpsErr('')
    const r = await fetch('/api/admin/eps-access', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: epsUserId, epsIds: epsAssigned }),
    })
    const d = await r.json().catch(() => ({}))
    setEpsSaving(false)
    if (!r.ok) { setEpsErr(d.error || 'Save failed.'); return }
    flash('EPS access saved.')
    setEpsUserId(null)
  }

  // ── Loading check ──
  if (authed === null) {
    return <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#f5f5f0', fontFamily:'sans-serif', color:'#6b7280' }}>Checking access…</div>
  }

  // ── Login form ──
  if (!authed) {
    return (
      <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'linear-gradient(135deg,#0f2a0a,#1a3a14)', fontFamily:'sans-serif', padding:'24px', boxSizing:'border-box' }}>
        <div style={{ background:'#fff', borderRadius:'16px', padding:'32px 24px', width:'100%', maxWidth:'380px', boxShadow:'0 20px 60px rgba(0,0,0,0.3)', boxSizing:'border-box' }}>
          <div style={{ marginBottom:'24px', textAlign:'center' }}>
            <Image src="/xpmoai-brand-2027.png" alt="XPMO AI" width={160} height={56} style={{ objectFit:'contain', height:'auto', margin:'0 auto 12px', maxWidth:'100%' }} />
            <div style={{ fontWeight:700, fontSize:'19px', color:'#1a1a1a' }}>Admin Access</div>
            <div style={{ fontSize:'13px', color:'#6b7280', marginTop:'4px' }}>Beta Access Control Panel</div>
          </div>
          <form onSubmit={handleLogin}>
            <div style={{ marginBottom:'14px' }}>
              <label style={{ display:'block', fontSize:'13px', fontWeight:600, color:'#374151', marginBottom:'6px' }}>Admin Password</label>
              <input
                type="password" value={password} onChange={e => setPassword(e.target.value)}
                placeholder="Enter admin password" required autoFocus
                style={{ width:'100%', padding:'12px 14px', border:'1.5px solid #cbd5e1', borderRadius:'10px', fontSize:'16px', color:'#111', background:'#fff', outline:'none', boxSizing:'border-box' }}
              />
            </div>
            {loginErr && <div style={{ marginBottom:'12px', padding:'10px 12px', background:'rgba(192,0,0,0.08)', border:'1px solid rgba(192,0,0,0.2)', borderRadius:'8px', fontSize:'13px', color:'#8B1A1A' }}>{loginErr}</div>}
            <button type="submit" disabled={logging}
              style={{ width:'100%', padding:'13px', background: logging ? '#aaa' : '#2D5A27', color:'#fff', border:'none', borderRadius:'10px', fontWeight:700, fontSize:'15px', cursor: logging ? 'not-allowed' : 'pointer' }}>
              {logging ? 'Checking…' : 'Enter Admin Panel'}
            </button>
          </form>
          <div style={{ textAlign:'center', marginTop:'18px', fontSize:'13px' }}>
            <a href="/login" style={{ color:'#2D5A27', fontWeight:600, textDecoration:'none' }}>← Back to app login</a>
          </div>
        </div>
      </div>
    )
  }

  // ── Admin UI ──
  const inputStyle: React.CSSProperties = { padding:'9px 12px', border:'1px solid var(--border)', borderRadius:'8px', fontSize:'13px', outline:'none', background:'#fff' }
  const thStyle: React.CSSProperties = { textAlign:'left', paddingBottom:'8px', paddingRight:'16px', fontSize:'11px', fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em', color:'var(--text-muted)' }
  const tdStyle: React.CSSProperties = { paddingTop:'9px', paddingBottom:'9px', paddingRight:'16px', borderBottom:'1px solid var(--border)', fontSize:'13px' }
  const cardStyle: React.CSSProperties = { background:'#fff', borderRadius:'12px', padding:'24px', marginBottom:'20px', border:'1px solid #e8e8e8', boxShadow:'0 1px 4px rgba(0,0,0,0.05)' }

  return (
    <div style={{ minHeight:'100vh', background:'#f5f5f0', fontFamily:'sans-serif', padding:'0' }}>
      <style>{`
        @media (max-width: 640px) {
          .mtable thead { display: none; }
          .mtable, .mtable tbody, .mtable tr, .mtable td { display: block; width: 100%; box-sizing: border-box; }
          .mtable tr { margin-bottom: 12px; border: 1px solid #e8e8e8; border-radius: 8px; padding: 8px 12px; }
          .mtable td { border-bottom: none !important; padding: 5px 0 !important; white-space: normal !important; word-break: break-word; }
          .mtable td:empty { display: none; }
          .mtable td::before { content: attr(data-label); display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #9ca3af; margin-bottom: 2px; }
        }
      `}</style>
      {/* Header */}
      <div style={{ background:'linear-gradient(135deg,#1E3D1A,#2D5A27)', padding:'16px 32px', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
        <div style={{ display:'flex', alignItems:'center', gap:'16px' }}>
          <Image src="/xpmoai-brand-2027.png" alt="XPMO AI" width={120} height={44} style={{ objectFit:'contain', filter:'brightness(10)' }} />
          <div style={{ color:'rgba(255,255,255,0.7)', fontSize:'13px' }}>│ Beta Access Control</div>
        </div>
        <div style={{ display:'flex', gap:'12px', alignItems:'center' }}>
          <a href="/dashboard" style={{ color:'rgba(255,255,255,0.7)', fontSize:'13px', textDecoration:'none' }}>← App Dashboard</a>
          <button onClick={handleLogout} style={{ padding:'7px 16px', background:'rgba(255,255,255,0.15)', border:'1px solid rgba(255,255,255,0.3)', borderRadius:'8px', color:'#fff', fontSize:'13px', cursor:'pointer' }}>Logout</button>
        </div>
      </div>

      <div style={{ maxWidth:'900px', margin:'0 auto', padding:'32px 24px' }}>
        {/* Description */}
        <div style={{ marginBottom:'24px' }}>
          <h1 style={{ fontSize:'22px', fontWeight:700, color:'#2d2d2d', margin:'0 0 6px' }}>Beta Access Control</h1>
          <p style={{ fontSize:'13px', color:'var(--text-muted)', margin:0 }}>
            Reviewers get <strong>24 hours of access starting from their first login</strong>. <strong>@xpmoai.com</strong> = Reviewer · <strong>@zalbasireppm.com</strong> = Admin (permanent)
          </p>
        </div>

        {msg && <div style={{ marginBottom:'16px', padding:'12px 16px', background:'rgba(118,147,60,0.1)', border:'1px solid rgba(118,147,60,0.3)', borderRadius:'8px', fontSize:'13px', color:'#1E3D1A' }}>{msg}</div>}

        {/* Add to whitelist */}
        <div style={cardStyle}>
          <div style={{ fontWeight:600, color:'#1E3D1A', marginBottom:'14px', fontSize:'14px' }}>Add Email to Whitelist</div>
          <form onSubmit={handleAdd} style={{ display:'flex', gap:'10px', flexWrap:'wrap' }}>
            <input value={addEmail} onChange={e => setAddEmail(e.target.value)} placeholder="tester@company.com" type="email" style={{ ...inputStyle, flex:'2 1 180px' }} />
            <input value={addNotes} onChange={e => setAddNotes(e.target.value)} placeholder="Notes (optional)" style={{ ...inputStyle, flex:'2 1 180px' }} />
            <button type="submit" disabled={adding} style={{ padding:'9px 20px', background: adding ? '#aaa' : '#2D5A27', color:'#fff', border:'none', borderRadius:'8px', fontWeight:600, fontSize:'13px', cursor: adding ? 'not-allowed' : 'pointer', flexShrink:0 }}>
              {adding ? 'Adding…' : '+ Add'}
            </button>
          </form>
          {addErr && <div style={{ marginTop:'8px', fontSize:'12px', color:'#8B1A1A' }}>{addErr}</div>}
        </div>

        {loading ? (
          <div style={{ textAlign:'center', padding:'48px', color:'var(--text-muted)' }}>Loading…</div>
        ) : loadErr ? (
          <div style={{ padding:'20px', background:'rgba(192,0,0,0.06)', border:'1px solid rgba(192,0,0,0.15)', borderRadius:'8px', color:'#8B1A1A', fontSize:'13px', display:'flex', alignItems:'center', gap:'12px' }}>
            <span>{loadErr}</span>
            <button onClick={() => { setLoading(true); loadData() }} style={{ padding:'5px 14px', background:'#8B1A1A', color:'#fff', border:'none', borderRadius:'6px', fontSize:'12px', fontWeight:600, cursor:'pointer', flexShrink:0 }}>Retry</button>
          </div>
        ) : (
          <>
            {/* Pending */}
            <div style={cardStyle}>
              <div style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'14px' }}>
                <span style={{ fontWeight:600, color:'#1E3D1A', fontSize:'14px' }}>Pending Registrations</span>
                {pending.length > 0 && <span style={{ padding:'2px 10px', background:'rgba(212,160,23,0.15)', color:'#258B88', borderRadius:'20px', fontSize:'12px', fontWeight:600 }}>{pending.length}</span>}
              </div>
              {pending.length === 0 ? <p style={{ color:'var(--text-muted)', fontSize:'13px', margin:0 }}>No pending requests.</p> : (
                <div style={{ overflowX:'auto' }}>
                  <table className="mtable" style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead><tr><th style={thStyle}>Name</th><th style={thStyle}>Email</th><th style={thStyle}>Date</th><th style={thStyle}>Actions</th></tr></thead>
                    <tbody>
                      {pending.map(u => (
                        <tr key={u.id}>
                          <td data-label="Name" style={{ ...tdStyle, fontWeight:500, color:'#1a1a1a' }}>{u.name}</td>
                          <td data-label="Email" style={{ ...tdStyle, color:'var(--text-muted)' }}>{u.email}</td>
                          <td data-label="Date" style={{ ...tdStyle, color:'var(--text-muted)', fontSize:'12px' }}>{new Date(u.created_at).toLocaleDateString()}</td>
                          <td data-label="Actions" style={tdStyle}>
                            <div style={{ display:'flex', gap:'6px' }}>
                              <button onClick={() => handleAction(u.id, 'approve', u.email)} style={{ padding:'5px 12px', background:'#196B24', color:'#fff', border:'none', borderRadius:'6px', fontSize:'12px', fontWeight:600, cursor:'pointer' }}>Approve</button>
                              <button onClick={() => handleAction(u.id, 'reject', u.email)} style={{ padding:'5px 12px', background:'#8B1A1A', color:'#fff', border:'none', borderRadius:'6px', fontSize:'12px', fontWeight:600, cursor:'pointer' }}>Reject</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Active users */}
            <div style={cardStyle}>
              <div style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'14px' }}>
                <span style={{ fontWeight:600, color:'#1E3D1A', fontSize:'14px' }}>Active Beta Users</span>
                <span style={{ padding:'2px 10px', background:'rgba(118,147,60,0.12)', color:'#2D5A27', borderRadius:'20px', fontSize:'12px', fontWeight:600 }}>{active.length}</span>
              </div>
              {active.length === 0 ? <p style={{ color:'var(--text-muted)', fontSize:'13px', margin:0 }}>No active users yet.</p> : (
                <div style={{ overflowX:'auto' }}>
                  <table className="mtable" style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead><tr><th style={thStyle}>Name</th><th style={thStyle}>Email</th><th style={thStyle}>Role</th><th style={thStyle}>Access</th><th style={thStyle}></th></tr></thead>
                    <tbody>
                      {active.map(u => (
                        <tr key={u.id}>
                          <td data-label="Name" style={{ ...tdStyle, fontWeight:500, color:'#1a1a1a' }}>{u.name}</td>
                          <td data-label="Email" style={{ ...tdStyle, color:'var(--text-muted)' }}>{u.email}</td>
                          <td data-label="Role" style={tdStyle}><RoleBadge role={u.role} /></td>
                          <td data-label="Access" style={tdStyle}><ExpiryBadge expiresAt={u.access_expires_at} role={u.role} /></td>
                          <td data-label="Actions" style={tdStyle}>
                            <div style={{ display:'flex', gap:'6px' }}>
                              {u.role !== 'admin' && (
                                <button onClick={() => handleAction(u.id, 'renew', u.email)} style={{ padding:'5px 12px', background:'#1F4E79', color:'#fff', border:'none', borderRadius:'6px', fontSize:'12px', fontWeight:600, cursor:'pointer' }}>Renew</button>
                              )}
                              <button onClick={() => openEpsEditor(u.id)} style={{ padding:'5px 12px', background: epsUserId === u.id ? '#1E3D1A' : '#2D5A27', color:'#fff', border:'none', borderRadius:'6px', fontSize:'12px', fontWeight:600, cursor:'pointer' }}>EPS Access</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {epsUserId !== null && (
                <div style={{ marginTop:'16px', padding:'16px', background:'#f8f9f4', border:'1px solid #dfe6cf', borderRadius:'10px' }}>
                  <div style={{ fontWeight:600, fontSize:'13px', color:'#1E3D1A', marginBottom:'10px' }}>
                    Live Data (EPS) Access — {active.find(u => u.id === epsUserId)?.email}
                  </div>
                  {epsLoading ? <div style={{ fontSize:'13px', color:'var(--text-muted)' }}>Loading EPS list…</div> : (
                    <>
                      {epsErr && <div style={{ fontSize:'12px', color:'#8B1A1A', marginBottom:'8px' }}>{epsErr}</div>}
                      {epsGroups.length === 0 && !epsErr && <div style={{ fontSize:'13px', color:'var(--text-muted)' }}>No EPS groups found.</div>}
                      <div style={{ display:'flex', flexDirection:'column', gap:'6px', maxHeight:'260px', overflowY:'auto' }}>
                        {epsGroups.map(g => (
                          <label key={g.epsId} title={g.path} style={{ display:'flex', alignItems:'flex-start', gap:'8px', fontSize:'13px', color:'var(--text-muted)', cursor:'pointer', paddingLeft:`${(Math.max(g.depth, 1) - 1) * 16}px` }}>
                            <input type="checkbox" checked={epsAssigned.includes(String(g.epsId))} onChange={() => toggleEps(String(g.epsId))} style={{ marginTop:'3px' }} />
                            <span>
                              <strong>{g.label || `EPS ${g.epsId}`}</strong> · {g.projectCount} project{g.projectCount === 1 ? '' : 's'}
                              {g.projects.length > 0 && (
                                <span style={{ color:'var(--text-muted)' }}> — {g.projects.slice(0, 6).join(', ')}{g.projects.length > 6 ? '…' : ''}</span>
                              )}
                              {g.projectCount === 0 && <span style={{ color:'var(--text-muted)', fontStyle:'italic' }}> — empty EPS</span>}
                            </span>
                          </label>
                        ))}
                      </div>
                      <div style={{ display:'flex', gap:'8px', marginTop:'12px' }}>
                        <button onClick={saveEps} disabled={epsSaving} style={{ padding:'7px 18px', background: epsSaving ? '#aaa' : '#196B24', color:'#fff', border:'none', borderRadius:'6px', fontSize:'12px', fontWeight:600, cursor:'pointer' }}>{epsSaving ? 'Saving…' : 'Save Access'}</button>
                        <button onClick={() => setEpsUserId(null)} style={{ padding:'7px 18px', background:'#fff', color:'var(--text-muted)', border:'1px solid var(--border)', borderRadius:'6px', fontSize:'12px', fontWeight:600, cursor:'pointer' }}>Cancel</button>
                      </div>
                      <div style={{ fontSize:'11px', color:'var(--text-muted)', marginTop:'8px' }}>Reviewers/viewers with no EPS selected cannot see any live P6 data. Admins with no EPS selected see everything — assign EPS to an admin to limit their live view (e.g. for demos).</div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Access Log */}
            <div style={cardStyle}>
              <div style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'4px' }}>
                <span style={{ fontWeight:600, color:'#1E3D1A', fontSize:'14px' }}>Access Log</span>
                <span style={{ padding:'2px 10px', background:'rgba(118,147,60,0.12)', color:'#2D5A27', borderRadius:'20px', fontSize:'12px', fontWeight:600 }}>{sessions.length}</span>
              </div>
              <p style={{ fontSize:'12px', color:'var(--text-muted)', margin:'0 0 14px' }}>
                Login (in) and logout (out) times per user. Time out is recorded when the user signs out; an open session shows \u2014.
              </p>
              {sessions.length === 0 ? <p style={{ color:'var(--text-muted)', fontSize:'13px', margin:0 }}>No login activity recorded yet.</p> : (
                <div style={{ overflowX:'auto' }}>
                  <table className="mtable" style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead><tr>
                      <th style={thStyle}>User</th><th style={thStyle}>Email</th><th style={thStyle}>Date</th>
                      <th style={thStyle}>Time In</th><th style={thStyle}>Time Out</th><th style={thStyle}>Duration</th>
                    </tr></thead>
                    <tbody>
                      {sessions.map(s => (
                        <tr key={s.id}>
                          <td data-label="User" style={{ ...tdStyle, fontWeight:500, color:'#1a1a1a' }}>{s.name}</td>
                          <td data-label="Email" style={{ ...tdStyle, color:'var(--text-muted)' }}>{s.email}</td>
                          <td data-label="Date" style={{ ...tdStyle, color:'var(--text-muted)', fontSize:'12px' }}>{fmtDate(s.login_at)}</td>
                          <td data-label="Time In" style={{ ...tdStyle, color:'#1E3D1A', fontSize:'12px', fontWeight:600 }}>{fmtTime(s.login_at)}</td>
                          <td data-label="Time Out" style={{ ...tdStyle, color: s.logout_at ? '#8B1A1A' : 'var(--text-muted)', fontSize:'12px', fontWeight: s.logout_at ? 600 : 400 }}>{s.logout_at ? fmtTime(s.logout_at) : '\u2014'}</td>
                          <td data-label="Duration" style={{ ...tdStyle, color:'var(--text-muted)', fontSize:'12px' }}>{fmtDuration(s.login_at, s.logout_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Set Password */}
            <div style={cardStyle}>
              <div style={{ fontWeight:600, color:'#1E3D1A', marginBottom:'14px', fontSize:'14px' }}>Set / Reset Password</div>
              <p style={{ fontSize:'12px', color:'var(--text-muted)', margin:'0 0 14px' }}>
                Create or update a login password for any whitelisted email. Share the credentials with the user — they can log in immediately.
              </p>
              <form onSubmit={handleSetPassword} style={{ display:'flex', gap:'10px', flexWrap:'wrap' }}>
                <input
                  value={setPwdEmail} onChange={e => setSetPwdEmail(e.target.value)}
                  placeholder="user@company.com" type="email" required
                  style={{ ...inputStyle, flex:'2 1 180px' }}
                />
                <input
                  value={setPwdVal} onChange={e => setSetPwdVal(e.target.value)}
                  placeholder="New password (min 6 chars)" type="text"
                  style={{ ...inputStyle, flex:'2 1 180px' }}
                />
                <button type="submit" disabled={setPwding}
                  style={{ padding:'9px 20px', background: setPwding ? '#aaa' : '#1F4E79', color:'#fff', border:'none', borderRadius:'8px', fontWeight:600, fontSize:'13px', cursor: setPwding ? 'not-allowed' : 'pointer', flexShrink:0 }}>
                  {setPwding ? 'Saving…' : 'Set Password'}
                </button>
              </form>
              {setPwdErr && <div style={{ marginTop:'8px', fontSize:'12px', color:'#8B1A1A' }}>{setPwdErr}</div>}
              {setPwdMsg && <div style={{ marginTop:'8px', fontSize:'12px', color:'#196B24', fontWeight:600 }}>{setPwdMsg}</div>}
            </div>

            {/* User Feedback */}
            <div style={cardStyle}>
              <div style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'14px' }}>
                <span style={{ fontWeight:600, color:'#1E3D1A', fontSize:'14px' }}>User Feedback</span>
                <span style={{ padding:'2px 10px', background:'rgba(118,147,60,0.12)', color:'#2D5A27', borderRadius:'20px', fontSize:'12px', fontWeight:600 }}>{feedback.length}</span>
              </div>
              {feedback.length === 0 ? <p style={{ color:'var(--text-muted)', fontSize:'13px', margin:0 }}>No feedback submitted yet.</p> : (
                <div style={{ display:'flex', flexDirection:'column', gap:'12px' }}>
                  {feedback.map(f => (
                    <div key={f.id} style={{ border:'1px solid var(--border)', borderRadius:'10px', padding:'14px' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:'10px', flexWrap:'wrap', marginBottom:'8px' }}>
                        <span style={{ fontWeight:600, fontSize:'13px', color:'#1a1a1a' }}>{f.name || f.email || `User #${f.user_id}`}</span>
                        {f.email && <span style={{ fontSize:'12px', color:'var(--text-muted)' }}>{f.email}</span>}
                        <span style={{ fontSize:'11px', color:'var(--text-muted)' }}>{new Date(f.updated_at).toLocaleString()}</span>
                        {f.would_recommend !== null && (
                          <span style={{ marginLeft:'auto', padding:'2px 10px', borderRadius:'20px', fontSize:'11px', fontWeight:600,
                            background: f.would_recommend ? 'rgba(25,107,36,0.1)' : 'rgba(192,0,0,0.1)',
                            color: f.would_recommend ? '#196B24' : '#8B1A1A' }}>
                            {f.would_recommend ? 'Would recommend' : 'Would not recommend'}
                          </span>
                        )}
                      </div>
                      <div style={{ display:'flex', gap:'16px', flexWrap:'wrap', fontSize:'12px', color:'var(--text-muted)', marginBottom: (f.comments || f.feature_requests || f.issues_found) ? '8px' : 0 }}>
                        {f.overall_rating     !== null && <span>Overall: <strong style={{ color:'#1E3D1A' }}>{f.overall_rating}/5</strong></span>}
                        {f.usability_rating   !== null && <span>Usability: <strong style={{ color:'#1E3D1A' }}>{f.usability_rating}/5</strong></span>}
                        {f.performance_rating !== null && <span>Performance: <strong style={{ color:'#1E3D1A' }}>{f.performance_rating}/5</strong></span>}
                      </div>
                      {f.comments && <div style={{ fontSize:'12px', color:'var(--text-muted)', marginBottom:'6px' }}><strong style={{ color:'var(--text-muted)' }}>Comments:</strong> {f.comments}</div>}
                      {f.feature_requests && <div style={{ fontSize:'12px', color:'var(--text-muted)', marginBottom:'6px' }}><strong style={{ color:'var(--text-muted)' }}>Feature requests:</strong> {f.feature_requests}</div>}
                      {f.issues_found && <div style={{ fontSize:'12px', color:'var(--text-muted)' }}><strong style={{ color:'var(--text-muted)' }}>Issues found:</strong> {f.issues_found}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Whitelist */}
            <div style={cardStyle}>
              <div style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'14px' }}>
                <span style={{ fontWeight:600, color:'#1E3D1A', fontSize:'14px' }}>Email Whitelist</span>
                <span style={{ padding:'2px 10px', background:'rgba(118,147,60,0.12)', color:'#2D5A27', borderRadius:'20px', fontSize:'12px', fontWeight:600 }}>{whitelist.length}</span>
              </div>
              {whitelist.length === 0 ? <p style={{ color:'var(--text-muted)', fontSize:'13px', margin:0 }}>Whitelist is empty.</p> : (
                <div style={{ overflowX:'auto' }}>
                  <table className="mtable" style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead><tr><th style={thStyle}>Email</th><th style={thStyle}>Notes</th><th style={thStyle}>Added</th><th style={thStyle}></th></tr></thead>
                    <tbody>
                      {whitelist.map(w => (
                        <tr key={w.id}>
                          <td data-label="Email" style={{ ...tdStyle, fontWeight:500, color:'#1a1a1a' }}>{w.email}</td>
                          <td data-label="Notes" style={{ ...tdStyle, color:'var(--text-muted)' }}>{w.notes || '—'}</td>
                          <td data-label="Added" style={{ ...tdStyle, color:'var(--text-muted)', fontSize:'12px' }}>{new Date(w.added_at).toLocaleDateString()}</td>
                          <td data-label="Action" style={tdStyle}>
                            <button onClick={() => handleDelete(w.id)} style={{ padding:'5px 12px', background:'rgba(192,0,0,0.08)', color:'#8B1A1A', border:'1px solid rgba(192,0,0,0.2)', borderRadius:'6px', fontSize:'12px', fontWeight:600, cursor:'pointer' }}>Remove</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
