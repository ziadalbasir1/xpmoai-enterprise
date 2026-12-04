'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { getEmailError } from '@/lib/emailUtils'

export default function RegisterPage() {
  const router = useRouter()
  const [form, setForm] = useState({ name: '', organization: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState<{ approved: boolean; message: string } | null>(null)

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target
    setForm(f => ({ ...f, [name]: value }))
    if (fieldErrors[name]) setFieldErrors(fe => ({ ...fe, [name]: '' }))
    if (error) setError('')
  }

  function validateAll() {
    const errs: Record<string, string> = {}
    if (!form.name.trim()) errs.name = 'Full name is required.'
    if (!form.organization.trim()) errs.organization = 'Organisation name is required.'
    const emailErr = getEmailError(form.email.trim())
    if (emailErr) errs.email = emailErr
    if (!form.password || form.password.length < 8) errs.password = 'Password must be at least 8 characters.'
    if (form.password !== form.confirm) errs.confirm = 'Passwords do not match.'
    return errs
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const errs = validateAll()
    if (Object.keys(errs).length > 0) { setFieldErrors(errs); return }

    setLoading(true)
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          organization: form.organization.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Registration failed.'); setLoading(false); return }
      setSuccess({ approved: data.approved, message: data.message })
    } catch {
      setError('Network error. Please try again.')
    }
    setLoading(false)
  }

  // Success state
  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8" style={{ background: 'var(--surface-0)' }}>
        <div className="w-full max-w-md text-center">
          <Image src="/xpmoai-brand-2027.png" alt="XPMO AI" width={200} height={72} style={{ objectFit: 'contain', margin: '0 auto 2rem' }} priority />
          <div className="rounded-2xl p-10" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
            {success.approved ? (
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 text-3xl"
                style={{ background: 'rgba(118,147,60,0.15)' }}>✓</div>
            ) : (
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 text-3xl"
                style={{ background: 'rgba(212,160,23,0.15)' }}>⧗</div>
            )}
            <h2 className="font-display font-bold text-2xl mb-3" style={{ color: 'var(--text-primary)' }}>
              {success.approved ? 'Welcome to XPMO AI' : 'Request Received'}
            </h2>
            <p className="mb-8 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{success.message}</p>
            {success.approved ? (
              <button onClick={() => router.push('/login')}
                className="w-full py-3 rounded-xl font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: '#2D5A27' }}>
                Go to Login
              </button>
            ) : (
              <button onClick={() => router.push('/login')}
                className="w-full py-3 rounded-xl font-semibold transition-opacity hover:opacity-90"
                style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                Back to Login
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const inputStyle = (field: string) => ({
    width: '100%',
    padding: '12px 14px',
    borderRadius: '10px',
    border: `1px solid ${fieldErrors[field] ? '#8B1A1A' : 'var(--border)'}`,
    background: 'var(--surface-1)',
    color: 'var(--text-primary)',
    fontSize: '15px',
    outline: 'none',
  } as React.CSSProperties)

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--surface-0)' }}>

      {/* Left — Brand Panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-16 relative overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #0f2a0a 0%, #1a3a14 50%, #0f2a0a 100%)' }}>
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full blur-3xl opacity-10"
          style={{ background: 'radial-gradient(circle, #3a7232, transparent)' }} />

        <div className="relative z-10">
          <Image src="/xpmoai-brand-2027.png" alt="XPMO AI" width={280} height={100} style={{ objectFit: 'contain', objectPosition: 'left' }} priority />
          <div className="text-xs mt-2" style={{ color: 'rgba(255,255,255,0.45)' }}>by ZALBASIREPPM PTY LTD</div>
        </div>

        <div className="relative z-10">
          <div className="text-xs font-semibold uppercase tracking-widest mb-6" style={{ color: '#237B8B' }}>
            Beta Access Programme
          </div>
          <h1 className="font-display font-bold text-5xl leading-tight text-white mb-6">
            Join the<br />
            PMO<br />
            <span style={{ color: '#237B8B' }}>Revolution.</span>
          </h1>
          <p className="text-base leading-relaxed max-w-sm" style={{ color: 'rgba(255,255,255,0.65)' }}>
            Request access to XPMO AI — the AI-powered portfolio intelligence platform built
            for PMO executives managing mega-projects across GCC.
          </p>
          <div className="mt-8 p-5 rounded-xl" style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'rgba(255,255,255,0.45)' }}>
              Beta testers get
            </div>
            {['Full platform access at no cost', 'Direct input on feature roadmap', 'Priority support from the team', 'Permanent access when platform launches'].map(b => (
              <div key={b} className="flex items-center gap-2 mt-2">
                <span style={{ color: '#2D5A27' }}>✓</span>
                <span className="text-sm" style={{ color: 'rgba(255,255,255,0.75)' }}>{b}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
          © 2027 ZALBASIREPPM PTY LTD · Australia · UAE · KSA
        </div>
      </div>

      {/* Right — Registration Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 overflow-y-auto" style={{ background: 'var(--surface-0)' }}>
        <div className="w-full max-w-md py-8">

          <div className="lg:hidden mb-10">
            <Image src="/xpmoai-brand-2027.png" alt="XPMO AI" width={200} height={72} style={{ objectFit: 'contain', objectPosition: 'left' }} priority />
          </div>

          <div className="mb-8">
            <h2 className="font-display font-bold text-3xl mb-2" style={{ color: 'var(--text-primary)' }}>Request Access</h2>
            <p style={{ color: 'var(--text-secondary)' }}>Register for the XPMO AI beta programme</p>
          </div>

          {error && (
            <div className="mb-6 p-4 rounded-xl text-sm" style={{ background: 'rgba(192,0,0,0.08)', border: '1px solid rgba(192,0,0,0.25)', color: '#8B1A1A' }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Full Name */}
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Full Name</label>
              <input name="name" type="text" placeholder="e.g. Ahmed Al-Rashid" autoComplete="name"
                value={form.name} onChange={handleChange} style={inputStyle('name')} />
              {fieldErrors.name && <p className="mt-1 text-xs" style={{ color: '#8B1A1A' }}>{fieldErrors.name}</p>}
            </div>

            {/* Organisation */}
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Organisation</label>
              <input name="organization" type="text" placeholder="e.g. Saudi Aramco" autoComplete="organization"
                value={form.organization} onChange={handleChange} style={inputStyle('organization')} />
              {fieldErrors.organization && <p className="mt-1 text-xs" style={{ color: '#8B1A1A' }}>{fieldErrors.organization}</p>}
            </div>

            {/* Business Email */}
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Business Email
                <span className="ml-2 text-xs font-normal" style={{ color: 'var(--text-muted)' }}>(personal emails not accepted)</span>
              </label>
              <input name="email" type="email" placeholder="you@yourcompany.com" autoComplete="email"
                value={form.email} onChange={handleChange} style={inputStyle('email')} />
              {fieldErrors.email && <p className="mt-1 text-xs" style={{ color: '#8B1A1A' }}>{fieldErrors.email}</p>}
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Password</label>
              <input name="password" type="password" placeholder="Minimum 8 characters" autoComplete="new-password"
                value={form.password} onChange={handleChange} style={inputStyle('password')} />
              {fieldErrors.password && <p className="mt-1 text-xs" style={{ color: '#8B1A1A' }}>{fieldErrors.password}</p>}
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Confirm Password</label>
              <input name="confirm" type="password" placeholder="Re-enter your password" autoComplete="new-password"
                value={form.confirm} onChange={handleChange} style={inputStyle('confirm')} />
              {fieldErrors.confirm && <p className="mt-1 text-xs" style={{ color: '#8B1A1A' }}>{fieldErrors.confirm}</p>}
            </div>

            <button type="submit" disabled={loading}
              className="w-full py-3 rounded-xl font-semibold text-white transition-opacity hover:opacity-90 mt-2"
              style={{ background: loading ? '#a0a0a0' : '#2D5A27', cursor: loading ? 'not-allowed' : 'pointer' }}>
              {loading ? 'Submitting…' : 'Request Access'}
            </button>
          </form>

          <div className="mt-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
            Already have an account?{' '}
            <a href="/login" className="font-semibold hover:underline" style={{ color: '#2D5A27' }}>Sign in</a>
          </div>

          <div className="mt-6 p-4 rounded-xl text-xs leading-relaxed" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
            <strong>Beta Access:</strong> Your request will be reviewed. Approved accounts receive immediate access.
            If your email is on our approved list, access is granted instantly.
          </div>
        </div>
      </div>
    </div>
  )
}
