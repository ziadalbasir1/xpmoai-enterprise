import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'

export const dynamic = 'force-dynamic'

const COOKIE = 'xpmoai-admin'

function expectedToken() {
  return createHash('sha256')
    .update((process.env.ADMIN_SECRET ?? 'xpmoai-admin-2025') + ':admin-panel')
    .digest('hex')
}

export async function GET(req: NextRequest) {
  const cookie = req.cookies.get(COOKIE)?.value
  if (!cookie || cookie !== expectedToken()) {
    return NextResponse.json({ ok: false }, { status: 401 })
  }
  return NextResponse.json({ ok: true })
}

export async function POST(req: NextRequest) {
  const { password } = await req.json()
  const secret = (process.env.ADMIN_SECRET ?? 'xpmoai-admin-2025').trim()
  if (!password || password.trim() !== secret) {
    return NextResponse.json({ error: 'Incorrect password', hint: !process.env.ADMIN_SECRET ? 'ADMIN_SECRET env var not set — using default' : 'Check your ADMIN_SECRET in hPanel' }, { status: 401 })
  }
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE, expectedToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8, // 8 hours
  })
  return res
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE, '', { maxAge: 0, path: '/' })
  return res
}
