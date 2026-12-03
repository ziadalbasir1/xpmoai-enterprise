import type { AuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { query } from '@/lib/db'

interface DBUser {
  id: number
  email: string
  password_hash: string
  name: string
  role: string
  is_active: number
}

export const authOptions: AuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error('EMAIL_PASSWORD_REQUIRED')
        }

        let users: DBUser[]
        try {
          users = await query<DBUser>(
            'SELECT id, email, password_hash, name, role, is_active FROM users WHERE email = ? LIMIT 1',
            [credentials.email]
          )
        } catch (err) {
          console.error('DB connection error:', err)
          throw new Error('DATABASE_CONNECTION_FAILED')
        }

        if (!users || users.length === 0) throw new Error('EMAIL_NOT_FOUND')

        const user = users[0]

        if (!user.is_active) {
          try {
            const statusRows = await query<{ registration_status: string }>(
              'SELECT registration_status FROM users WHERE id = ? LIMIT 1',
              [user.id]
            )
            if (statusRows[0]?.registration_status === 'pending') {
              throw new Error('ACCOUNT_PENDING')
            }
          } catch (err) {
            if ((err as { message?: string }).message === 'ACCOUNT_PENDING') throw err
          }
          throw new Error('ACCOUNT_DISABLED')
        }

        // 24h evaluation window — applies to everyone except admins.
        // The clock starts at FIRST LOGIN (first_access_at), not at registration/approval.
        if (user.role !== 'admin') {
          try {
            const expRows = await query<{ access_expires_at: string | null }>(
              'SELECT access_expires_at FROM users WHERE id = ? LIMIT 1',
              [user.id]
            )
            const expiresAt = expRows[0]?.access_expires_at
            if (expiresAt && new Date(expiresAt) < new Date()) {
              await query('UPDATE users SET is_active = 0 WHERE id = ?', [user.id])
              throw new Error('ACCESS_EXPIRED')
            }
          } catch (err) {
            if ((err as { message?: string }).message === 'ACCESS_EXPIRED') throw err
            console.warn('Expiry check skipped:', (err as Error).message)
          }
        }

        let passwordMatch = false
        try {
          passwordMatch = await bcrypt.compare(credentials.password, user.password_hash)
        } catch (err) {
          console.error('bcrypt error:', err)
          throw new Error('PASSWORD_CHECK_FAILED')
        }

        if (!passwordMatch) throw new Error('WRONG_PASSWORD')

        // Successful login — start the 24h clock if this is the first access.
        if (user.role !== 'admin') {
          try {
            await query(
              `UPDATE users
                 SET first_access_at = NOW(),
                     access_expires_at = DATE_ADD(NOW(), INTERVAL 24 HOUR)
               WHERE id = ? AND first_access_at IS NULL`,
              [user.id]
            )
          } catch (err) {
            // Column may not exist before migration — never block login for this
            console.warn('First-access stamp skipped:', (err as Error).message)
          }
        }

        // Record this login for the admin access log (never block login on failure)
        try {
          await query('INSERT INTO user_sessions (user_id, login_at) VALUES (?, NOW())', [user.id])
        } catch (err) {
          console.warn('Session login stamp skipped:', (err as Error).message)
        }

        return {
          id: String(user.id),
          email: user.email,
          name: user.name,
          role: user.role,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.role = (user as { role?: string }).role
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string; role?: string }).id = token.id as string
        (session.user as { id?: string; role?: string }).role = token.role as string
      }
      return session
    },
  },
  events: {
    // Stamp logout time on the most recent open session for this user
    async signOut(message: any) {
      try {
        const uid = message?.token?.id
        if (uid) {
          await query(
            'UPDATE user_sessions SET logout_at = NOW() WHERE user_id = ? AND logout_at IS NULL ORDER BY login_at DESC LIMIT 1',
            [Number(uid)]
          )
        }
      } catch (err) {
        console.warn('Session logout stamp skipped:', (err as Error).message)
      }
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 60 * 60 * 8, // 8 hours
  },
  secret: process.env.NEXTAUTH_SECRET,
  debug: process.env.NODE_ENV === 'development',
}
