/**
 * Business email validation utility
 * Blocks free/personal email providers
 */

const FREE_EMAIL_DOMAINS = new Set([
  // Google
  'gmail.com', 'googlemail.com',
  // Microsoft
  'outlook.com', 'hotmail.com', 'hotmail.co.uk', 'hotmail.fr', 'hotmail.de',
  'hotmail.it', 'hotmail.es', 'live.com', 'live.co.uk', 'live.fr', 'live.de',
  'live.nl', 'msn.com', 'windowslive.com',
  // Yahoo
  'yahoo.com', 'yahoo.co.uk', 'yahoo.co.in', 'yahoo.fr', 'yahoo.de',
  'yahoo.it', 'yahoo.es', 'yahoo.com.au', 'ymail.com',
  // Apple
  'icloud.com', 'me.com', 'mac.com',
  // Other common free providers
  'aol.com', 'aim.com',
  'protonmail.com', 'proton.me',
  'tutanota.com', 'tutamail.com',
  'zoho.com',
  'mail.com', 'email.com', 'usa.com', 'myself.com', 'consultant.com',
  'inbox.com',
  'gmx.com', 'gmx.net', 'gmx.de', 'gmx.us',
  'yandex.com', 'yandex.ru',
  'qq.com', '163.com', '126.com',
  'rediffmail.com',
  'web.de', 'freenet.de', 'arcor.de',
  'laposte.net', 'free.fr', 'orange.fr', 'sfr.fr', 'wanadoo.fr',
  'libero.it', 'virgilio.it', 'tiscali.it',
  'seznam.cz',
  'wp.pl', 'onet.pl',
  'mail.ru', 'bk.ru', 'inbox.ru', 'list.ru',
  'rambler.ru',
  'fastmail.com', 'fastmail.fm',
  'hushmail.com',
  'lycos.com',
  'excite.com',
  'rocketmail.com',
])

/** Domain-based role assignment for trusted internal domains */
export type DomainRole = { role: 'admin' | 'reviewer'; autoApprove: true; noExpiry: true } | null

export function getDomainRole(email: string): DomainRole {
  const domain = email.split('@')[1]?.toLowerCase()
  if (domain === 'zalbasireppm.com') return { role: 'admin',    autoApprove: true, noExpiry: true }
  if (domain === 'xpmoai.com')       return { role: 'reviewer', autoApprove: true, noExpiry: true }
  return null
}

export function isBusinessEmail(email: string): boolean {
  if (!email || !email.includes('@')) return false
  const domain = email.split('@')[1]?.toLowerCase()
  if (!domain) return false
  return !FREE_EMAIL_DOMAINS.has(domain)
}

export function getEmailError(email: string): string | null {
  if (!email) return 'Email is required'
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) return 'Please enter a valid email address'
  if (!isBusinessEmail(email)) {
    return 'Please use your business or organisation email address. Personal email addresses (Gmail, Outlook, Yahoo, etc.) are not accepted.'
  }
  return null
}
