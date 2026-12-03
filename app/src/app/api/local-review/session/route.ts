import { encode } from 'next-auth/jwt'
import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function isLoopback(hostname: string) { return hostname === '127.0.0.1' || hostname === 'localhost' }
export async function GET(request: NextRequest) {
  const url = new URL(request.url)
  if (process.env.NODE_ENV !== 'development' || process.env.APP_ENV !== 'development' || process.env.XPMOAI_LOCAL_REVIEW !== '1' || !isLoopback(url.hostname)) return new NextResponse('Not found', { status: 404 })
  const secret = process.env.NEXTAUTH_SECRET
  if (!secret) return new NextResponse('Not found', { status: 404 })

  const token = await encode({ token: { id: 'local-reviewer', sub: 'local-reviewer', email: 'local-reviewer@xpmoai.test', role: 'reviewer' }, secret, maxAge: 60 * 60 * 4 })
  const response = NextResponse.redirect(new URL('/workspace/contracts', url))
  response.cookies.set('next-auth.session-token', token, { httpOnly: true, sameSite: 'lax', secure: false, path: '/', maxAge: 60 * 60 * 4 })
  return response
}
