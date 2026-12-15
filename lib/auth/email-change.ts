/**
 * Adding a notification email to an account that has none (people who signed up
 * with a phone). Supabase sends a 6-digit code with the "Change email address"
 * template; once it is confirmed, the auth trigger copies the address to
 * public.users.email and every notification goes there automatically.
 */

export const EMAIL_CODE_LENGTH = 6

/** The account has no address to send notifications to. */
export function needsNotificationEmail(user: { email?: string | null } | null | undefined): boolean {
  if (!user) return false
  return !user.email || !user.email.trim()
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

export function validateEmailCode(value: string): string {
  const code = value.trim()
  if (!code) return 'Unesi kod iz mejla.'
  if (!new RegExp(`^\\d{${EMAIL_CODE_LENGTH}}$`).test(code)) return `Kod ima ${EMAIL_CODE_LENGTH} cifara.`
  return ''
}

/** Supabase errors from updateUser({ email }) / verifyOtp(email_change), in Serbian. */
export function emailChangeErrorMessage(error: unknown): string {
  const e = (error ?? {}) as { message?: string; code?: string; status?: number }
  const message = (e.message ?? '').toLowerCase()
  const code = e.code ?? ''

  if (code === 'email_exists' || message.includes('already been registered') || message.includes('already registered')) {
    return 'Ovaj mejl već koristi drugi nalog.'
  }
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || e.status === 429 || message.includes('rate limit')) {
    return 'Previše pokušaja. Sačekaj minut pa pokušaj ponovo.'
  }
  if (code === 'email_address_invalid' || message.includes('invalid format') || message.includes('unable to validate email') || message.includes('email address is invalid')) {
    return 'Unesi ispravnu email adresu.'
  }
  if (code === 'otp_expired' || code === 'otp_invalid' || message.includes('expired') || message.includes('token')) {
    return 'Kod nije ispravan ili je istekao. Zatraži novi kod.'
  }
  return 'Nešto nije u redu. Pokušaj ponovo.'
}
