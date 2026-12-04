'use client'
import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { LANGUAGES, useTranslation } from '@/lib/i18n'

export default function LoginPage() {
  const router = useRouter()
  const { lang, setLang, t, isRtl } = useTranslation()
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const result = await signIn('credentials', { email, password, redirect: false })
    if (result?.error) {
      const code = result.error
      if (code === 'EMAIL_NOT_FOUND')           setError(t('login.errors.emailNotFound'))
      else if (code === 'WRONG_PASSWORD')       setError(t('login.errors.wrongPassword'))
      else if (code === 'DATABASE_CONNECTION_FAILED') setError(t('login.errors.databaseConnection'))
      else if (code === 'ACCOUNT_DISABLED')     setError(t('login.errors.accountDisabled'))
      else if (code === 'ACCOUNT_PENDING')      setError(t('login.errors.accountPending'))
      else if (code === 'ACCESS_EXPIRED')       setError(t('login.errors.accessExpired'))
      else                                      setError(`${t('login.errors.failed')}: ${code}`)
      setLoading(false)
    } else {
      router.push('/workspace/executive')
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row" style={{ background: 'var(--surface-0)' }}>

      {/* Brand Panel — full panel on desktop (left) and mobile (top) */}
      <div
        className="flex w-full lg:w-1/2 flex-col justify-between gap-8 p-6 sm:p-8 lg:p-12 relative overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #0f2a0a 0%, #1a3a14 52%, #0f2a0a 100%)' }}
      >
        {/* Background grid */}
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full blur-3xl opacity-10"
          style={{ background: 'radial-gradient(circle, #3a7232, transparent)' }} />
        <div className="absolute bottom-1/4 right-1/4 w-64 h-64 rounded-full blur-3xl opacity-10"
          style={{ background: 'radial-gradient(circle, #237B8B, transparent)' }} />

        {/* Upper — Logo */}
        <div className="relative z-10 flex flex-col items-start justify-center lg:min-h-[33vh]">
          <Image
            src="/xpmoai-brand-2027.png"
            alt="XPMO AI"
            width={420}
            height={150}
            style={{ objectFit: 'contain', objectPosition: 'left', maxWidth: '90%' }}
            priority
          />
          <div className="text-sm mt-3 font-medium" style={{ color: 'rgba(255,255,255,0.45)' }}>
            by ZALBASIREPPM PTY LTD
          </div>
        </div>

        {/* Middle — Headline + Description */}
        <div className="relative z-10">
          <div className="text-xs font-semibold uppercase tracking-widest mb-5" style={{ color: '#237B8B' }}>
            {t('login.brand.eyebrow')}
          </div>
          <h1 className="font-display font-bold leading-tight text-white mb-6" style={{ fontSize: 'clamp(2rem, 7vw, 3.25rem)' }}>
            {t('login.brand.headline1')}<br />
            {t('login.brand.headline2')}<br />
            <span style={{ color: '#237B8B' }}>{t('login.brand.headline3')}</span>
          </h1>
          <p className="leading-relaxed max-w-sm" style={{ fontSize: '1.05rem', color: 'rgba(255,255,255,0.75)' }}>
            {t('login.brand.description')}
          </p>

          {/* Languages */}
          <div className="mt-8 flex items-center gap-3 flex-wrap">
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.35)' }}>
              {t('login.availableIn')}
            </span>
            {LANGUAGES.map(language => (
              <button key={language.code} type="button" onClick={() => setLang(language.code)}
                aria-pressed={lang === language.code}
                className="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors"
                style={{ background: lang === language.code ? 'rgba(121,212,197,0.28)' : 'rgba(255,255,255,0.08)', color: lang === language.code ? '#fff' : 'rgba(255,255,255,0.65)', border: `1px solid ${lang === language.code ? 'rgba(121,212,197,0.75)' : 'rgba(255,255,255,0.12)'}` }}>
                <span aria-hidden="true">{language.flag}</span> {language.nativeName}
              </button>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
          © 2027 ZALBASIREPPM PTY LTD · Australia · UAE · KSA
        </div>
      </div>

      {/* Login Form — right on desktop, below brand panel on mobile */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-8 py-10" style={{ background: 'var(--surface-0)' }}>
        <div className="w-full max-w-md" dir={isRtl ? 'rtl' : 'ltr'}>

          <div className="mb-10">
            <h2 className="font-display font-bold text-3xl mb-2" style={{ color: 'var(--text-primary)' }}>{t('login.welcome')}</h2>
            <p style={{ color: 'var(--text-secondary)' }}>{t('login.subtitle')}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
                {t('login.email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="input"
                placeholder="you@company.com"
                required
                autoComplete="email"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>{t('login.password')}</label>
                <a href="/forgot-password" className="text-xs transition-colors" style={{ color: 'var(--brand-primary)' }}>
                  {t('login.forgotPassword')}
                </a>
              </div>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="input"
                placeholder="••••••••"
                required
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="rounded-lg px-4 py-3 text-sm flex items-center gap-2"
                style={{ background: 'rgba(139,26,26,0.10)', border: '1px solid rgba(139,26,26,0.25)', color: 'var(--accent-red)' }}>
                <span>⚠</span> {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2 mt-2">
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  {t('login.signingIn')}
                </>
              ) : t('login.signIn')}
            </button>
          </form>

          <div className="mt-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
            {t('login.noAccount')}{' '}
            <a href="/register" className="font-semibold hover:underline" style={{ color: '#2D5A27' }}>
              {t('login.requestAccess')}
            </a>
          </div>

          <p className="mt-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            🔒 {t('login.secured')}
          </p>
          <p className="mt-3 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            {t('login.poweredBy')}{' '}
            <a href="https://zalbasireppm.com" target="_blank" className="transition-colors hover:underline"
              style={{ color: 'var(--text-secondary)' }}>
              ZALBASIREPPM PTY LTD
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}
