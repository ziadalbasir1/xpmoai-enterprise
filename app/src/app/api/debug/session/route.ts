import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { decode } from 'next-auth/jwt'
import { query } from '@/lib/db'
import { type NextRequest } from 'next/server'

export async function GET(req: NextRequest) {
  try {
    // Read from both sources — raw header AND cookies() API
    const rawCookieHeader = req.headers.get('cookie') || ''
    const cookiePairs = rawCookieHeader.split(';').map(c => c.trim().split('=')[0].trim()).filter(Boolean)

    const cookieStore = await cookies()
    const apiCookies = cookieStore.getAll().map(c => c.name)

    // Try to find session token from raw header
    const cookieMap: Record<string, string> = {}
    rawCookieHeader.split(';').forEach(c => {
      const idx = c.indexOf('=')
      if (idx > 0) cookieMap[c.slice(0, idx).trim()] = c.slice(idx + 1).trim()
    })

    const rawHost   = cookieMap['__Host-next-auth.session-token']
    const rawSecure = cookieMap['__Secure-next-auth.session-token']
    const rawDev    = cookieMap['next-auth.session-token']
    const rawToken  = rawHost || rawSecure || rawDev

    let decoded = null
    let decodeError = null
    if (rawToken) {
      try {
        decoded = await decode({ token: rawToken, secret: process.env.NEXTAUTH_SECRET! })
      } catch (e) { decodeError = String(e) }
    }

    let dbUser = null
    const email = (decoded as { email?: string } | null)?.email
    if (email) {
      const rows = await query<{ id: number; role: string; is_active: number }>(
        'SELECT id, role, is_active FROM users WHERE email = ? LIMIT 1', [email])
      dbUser = rows[0] ?? null
    }

    return NextResponse.json({
      rawHeaderCookies: cookiePairs,
      apiCookies,
      hasHostToken: !!rawHost,
      hasSecureToken: !!rawSecure,
      hasDevToken: !!rawDev,
      decoded: decoded ? { email: (decoded as {email?:string}).email, role: (decoded as {role?:string}).role } : null,
      decodeError,
      dbUser,
      env: {
        hasSecret: !!process.env.NEXTAUTH_SECRET,
        nextauthUrl: process.env.NEXTAUTH_URL || '(not set)',
        nodeEnv: process.env.NODE_ENV,
      },
    })
  } catch (err) {
    return NextResponse.json({ fatalError: String(err) }, { status: 500 })
  }
}
