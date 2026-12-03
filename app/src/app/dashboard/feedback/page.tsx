'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

const STAR_LABELS = ['', 'Poor', 'Fair', 'Good', 'Very Good', 'Excellent']

function StarRating({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const [hover, setHover] = useState(0)
  return (
    <div>
      <div className="text-sm font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>{label}</div>
      <div className="flex items-center gap-1">
        {[1,2,3,4,5].map(n => (
          <button key={n} type="button"
            onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)}
            onClick={() => onChange(n)}
            style={{ fontSize: '28px', color: (hover || value) >= n ? '#237B8B' : 'var(--border)', lineHeight: 1, background: 'none', border: 'none', cursor: 'pointer', padding: '2px' }}>
            ★
          </button>
        ))}
        {(hover || value) > 0 && (
          <span className="ml-2 text-sm font-medium" style={{ color: '#237B8B' }}>
            {STAR_LABELS[hover || value]}
          </span>
        )}
      </div>
    </div>
  )
}

export default function FeedbackPage() {
  const router = useRouter()
  const [form, setForm] = useState({
    overall_rating: 0,
    usability_rating: 0,
    performance_rating: 0,
    comments: '',
    feature_requests: '',
    issues_found: '',
    would_recommend: null as boolean | null,
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (form.overall_rating === 0) { setError('Please give an overall rating before submitting.'); return }
    setLoading(true)
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Failed to submit.'); setLoading(false); return }
      setSubmitted(true)
    } catch {
      setError('Network error. Please try again.')
    }
    setLoading(false)
  }

  if (submitted) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-8">
        <div className="w-20 h-20 rounded-full flex items-center justify-center mb-6 text-4xl"
          style={{ background: 'rgba(118,147,60,0.15)' }}>✓</div>
        <h2 className="font-display font-bold text-2xl mb-3" style={{ color: 'var(--text-primary)' }}>
          Thank You!
        </h2>
        <p className="text-center max-w-md mb-8" style={{ color: 'var(--text-secondary)' }}>
          Your feedback has been submitted. It helps us improve XPMO AI for everyone in the beta programme.
        </p>
        <button onClick={() => router.push('/dashboard')}
          className="px-8 py-3 rounded-xl font-semibold text-white hover:opacity-90"
          style={{ background: '#2D5A27' }}>
          Back to Dashboard
        </button>
      </div>
    )
  }

  const textareaStyle: React.CSSProperties = {
    width: '100%', padding: '12px 14px', borderRadius: '10px',
    border: '1px solid var(--border)', background: 'var(--surface-1)',
    color: 'var(--text-primary)', fontSize: '14px', outline: 'none',
    resize: 'vertical', minHeight: '90px',
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-lg"
            style={{ background: '#2D5A27' }}>✦</div>
          <div>
            <h1 className="font-display font-bold text-2xl" style={{ color: 'var(--text-primary)' }}>Beta Feedback</h1>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Help us improve XPMO AI — your input directly shapes the product</p>
          </div>
        </div>
      </div>

      {/* Info banner */}
      <div className="rounded-xl p-4 mb-8 flex gap-3" style={{ background: 'rgba(118,147,60,0.08)', border: '1px solid rgba(118,147,60,0.2)' }}>
        <span style={{ color: '#2D5A27', fontSize: '18px' }}>ℹ</span>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          You are part of the XPMO AI beta programme. Your feedback is confidential and used only to improve the platform.
          All fields except overall rating are optional.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl text-sm" style={{ background: 'rgba(192,0,0,0.08)', border: '1px solid rgba(192,0,0,0.2)', color: '#8B1A1A' }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">

        {/* Ratings */}
        <div className="rounded-xl p-6" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
          <h3 className="font-semibold mb-5" style={{ color: '#1E3D1A' }}>Platform Ratings</h3>
          <div className="space-y-6">
            <StarRating value={form.overall_rating} onChange={v => setForm(f => ({ ...f, overall_rating: v }))}
              label="Overall Experience *" />
            <StarRating value={form.usability_rating} onChange={v => setForm(f => ({ ...f, usability_rating: v }))}
              label="Ease of Use" />
            <StarRating value={form.performance_rating} onChange={v => setForm(f => ({ ...f, performance_rating: v }))}
              label="Performance & Speed" />
          </div>
        </div>

        {/* Comments */}
        <div className="rounded-xl p-6" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
          <h3 className="font-semibold mb-5" style={{ color: '#1E3D1A' }}>Your Comments</h3>
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                General Feedback
              </label>
              <textarea placeholder="What do you think of XPMO AI overall? What works well?"
                value={form.comments} onChange={e => setForm(f => ({ ...f, comments: e.target.value }))}
                style={textareaStyle} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Feature Requests
              </label>
              <textarea placeholder="What features or improvements would make this more useful for you?"
                value={form.feature_requests} onChange={e => setForm(f => ({ ...f, feature_requests: e.target.value }))}
                style={textareaStyle} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Issues or Bugs
              </label>
              <textarea placeholder="Did you encounter any problems, errors, or confusing parts?"
                value={form.issues_found} onChange={e => setForm(f => ({ ...f, issues_found: e.target.value }))}
                style={textareaStyle} />
            </div>
          </div>
        </div>

        {/* Would Recommend */}
        <div className="rounded-xl p-6" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
          <h3 className="font-semibold mb-4" style={{ color: '#1E3D1A' }}>Would you recommend XPMO AI to a colleague?</h3>
          <div className="flex gap-3">
            {[{ val: true, label: 'Yes' }, { val: false, label: 'Not yet' }].map(opt => (
              <button key={String(opt.val)} type="button"
                onClick={() => setForm(f => ({ ...f, would_recommend: opt.val }))}
                className="flex-1 py-3 rounded-xl font-medium transition-all"
                style={{
                  border: `2px solid ${form.would_recommend === opt.val ? '#2D5A27' : 'var(--border)'}`,
                  background: form.would_recommend === opt.val ? 'rgba(118,147,60,0.1)' : 'var(--surface-0)',
                  color: form.would_recommend === opt.val ? '#2D5A27' : 'var(--text-secondary)',
                }}>
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Submit */}
        <div className="flex gap-3">
          <button type="button" onClick={() => router.push('/dashboard')}
            className="flex-1 py-3 rounded-xl font-semibold transition-opacity hover:opacity-80"
            style={{ background: 'var(--surface-1)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
            Skip for Now
          </button>
          <button type="submit" disabled={loading}
            className="flex-1 py-3 rounded-xl font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: loading ? '#a0a0a0' : '#2D5A27', cursor: loading ? 'not-allowed' : 'pointer' }}>
            {loading ? 'Submitting…' : 'Submit Feedback'}
          </button>
        </div>
      </form>
    </div>
  )
}
