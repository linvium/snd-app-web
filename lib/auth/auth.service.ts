import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { clearBrowserAuthCookies, isDeadSessionError } from '@/lib/supabase/auth-cookies'
import { createClient } from '@/lib/supabase/client'
import type {
  SignUpInput,
  SignInInput,
  VerifyOtpInput,
  ResetPasswordInput,
  UpdatePasswordInput,
  ResendOtpInput,
} from '@/types'

const getClient = () => createClient()

/**
 * Phone accounts reset with a one-time SMS code: the code signs the owner in,
 * and /auth/new-password then sets the new password on that session.
 * `shouldCreateUser: false` keeps an unknown number from becoming an account;
 * the "no such user" answer is swallowed like the email path does, so the
 * form never tells anyone which numbers are registered.
 */
async function sendPhoneResetCode(supabase: ReturnType<typeof createClient>, phone: string) {
  const { error } = await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } })
  if (error && !isUnknownAccountError(error)) throw error
}

export function isUnknownAccountError(error: { message?: string; code?: string }): boolean {
  const message = (error.message ?? '').toLowerCase()
  return (
    error.code === 'otp_disabled' ||
    error.code === 'user_not_found' ||
    message.includes('not found') ||
    message.includes('signups not allowed')
  )
}

export const authService = {
  signUp: async (input: SignUpInput) => {
    const supabase = getClient()
    const { data, error } =
      input.method === 'phone'
        ? await supabase.auth.signUp({ phone: input.phone, password: input.password })
        : await supabase.auth.signUp({
            email: input.email.trim().toLowerCase(),
            password: input.password,
          })
    if (error) throw error
    // With Confirm email/phone ON: data.user exists, data.session is null → OTP required
    return data
  },

  signIn: async (input: SignInInput) => {
    const supabase = getClient()
    const { data, error } =
      input.method === 'phone'
        ? await supabase.auth.signInWithPassword({ phone: input.phone, password: input.password })
        : await supabase.auth.signInWithPassword({
            email: input.email.trim().toLowerCase(),
            password: input.password,
          })
    if (error) throw error
    return data
  },

  signOut: async () => {
    const supabase = getClient()
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },

  verifyOtp: async ({ email, phone, token, type }: VerifyOtpInput) => {
    const supabase = getClient()
    const { data, error } =
      type === 'sms'
        ? await supabase.auth.verifyOtp({ phone: phone!, token, type: 'sms' })
        : await supabase.auth.verifyOtp({ email: email!, token, type })
    if (error) throw error
    return data
  },

  resetPassword: async (input: ResetPasswordInput) => {
    const supabase = getClient()
    if (input.phone) {
      await sendPhoneResetCode(supabase, input.phone)
      return
    }
    const { error } = await supabase.auth.resetPasswordForEmail((input.email ?? '').trim().toLowerCase())
    // Avoid user enumeration — ignore "not found" style errors
    if (error && !error.message.toLowerCase().includes('not found')) throw error
  },

  updatePassword: async ({ password }: UpdatePasswordInput) => {
    const supabase = getClient()
    const { data, error } = await supabase.auth.updateUser({ password })
    if (error) throw error
    return data
  },

  resendOtp: async ({ email, phone, flowType }: ResendOtpInput) => {
    const supabase = getClient()

    if (flowType === 'reset' && phone) {
      await sendPhoneResetCode(supabase, phone)
      return
    }

    if (flowType === 'reset') {
      const normalizedEmail = (email ?? '').trim().toLowerCase()
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail)
      if (error && !error.message.toLowerCase().includes('not found')) throw error
      return
    }

    const { error } = phone
      ? await supabase.auth.resend({ type: 'sms', phone })
      : await supabase.auth.resend({ type: 'signup', email: (email ?? '').trim().toLowerCase() })
    if (error) throw error
  },

  /** Sends a 6-digit code to `email` (template "Change email address"). */
  requestEmailChange: async (email: string) => {
    const supabase = getClient()
    const { error } = await supabase.auth.updateUser({ email: email.trim().toLowerCase() })
    if (error) throw error
  },

  /** Confirms the code; the auth trigger then copies the address to public.users. */
  verifyEmailChange: async (email: string, token: string) => {
    const supabase = getClient()
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: token.trim(),
      type: 'email_change',
    })
    if (error) throw error
    return data
  },

  /**
   * Checks a stored session against the auth server. A revoked session (for
   * example after the account was deleted) is cleared and `false` returned;
   * network problems keep the session (`true`).
   */
  validateSession: async (): Promise<boolean> => {
    const supabase = getClient()
    const { error } = await supabase.auth.getUser()
    if (!error || !isDeadSessionError(error)) return true
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
    clearBrowserAuthCookies()
    return false
  },

  getSession: async () => {
    const supabase = getClient()
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    return data.session
  },

  onAuthStateChange: (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
    const supabase = getClient()
    return supabase.auth.onAuthStateChange(callback)
  },
}
