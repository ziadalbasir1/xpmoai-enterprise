import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { query } from '@/lib/db'
import { getEmailError, getDomainRole } from '@/lib/emailUtils'

export async function POST(req: NextRequest) {
  try {
    const { name, organization, email, password } = await req.json()

    if (!name?.trim()) return NextResponse.json({ error: 'Full name is required.' }, { status: 400 })
    if (!organization?.trim()) return NextResponse.json({ error: 'Organisation name is required.' }, { status: 400 })
    if (!password || password.length < 8) return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 })

    const emailError = getEmailError(email?.trim())
    if (emailError) return NextResponse.json({ error: emailError }, { status: 400 })

    const cleanEmail = email.trim().toLowerCase()

    const existing = await query<{ id: number }>(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [cleanEmail]
    )
    if (existing.length > 0) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 })
    }

    // Determine role and approval from domain first, then whitelist
    const domainRole = getDomainRole(cleanEmail)
    let role = 'viewer'
    let isApproved = false
    let noExpiry = false

    if (domainRole) {
      // Trusted domain — auto-approve with assigned role, no expiry
      role = domainRole.role
      isApproved = true
      noExpiry = true
    } else {
      // Check beta whitelist
      const whitelisted = await query<{ id: number }>(
        'SELECT id FROM beta_whitelist WHERE email = ? LIMIT 1',
        [cleanEmail]
      )
      isApproved = whitelisted.length > 0
    }

    const passwordHash = await bcrypt.hash(password, 12)

    await query(
      `INSERT INTO users (name, organization, email, password_hash, role, is_active, registration_status, access_expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        organization.trim(),
        cleanEmail,
        passwordHash,
        role,
        isApproved ? 1 : 0,
        isApproved ? 'approved' : 'pending',
        isApproved && !noExpiry ? new Date(Date.now() + 60 * 60 * 1000) : null,
      ]
    )

    return NextResponse.json({
      success: true,
      approved: isApproved,
      message: isApproved
        ? noExpiry
          ? 'Account created successfully. You can now log in.'
          : 'Account created. You have 1 hour of access starting now. Log in to begin.'
        : 'Registration received. Your request is under review — we will notify you once approved.',
    })
  } catch (err) {
    console.error('Register error:', err)
    return NextResponse.json({ error: 'Registration failed. Please try again.' }, { status: 500 })
  }
}
