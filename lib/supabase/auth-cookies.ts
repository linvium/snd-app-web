/**
 * Supabase (@supabase/ssr) keeps the session in `sb-<ref>-auth-token` cookies,
 * split into `.0`, `.1`… chunks when large. After an account is deleted those
 * cookies must go even if the sign-out call itself fails (the session is
 * already revoked server-side, so GoTrue may refuse to "log it out" again).
 */
export function isSupabaseAuthCookie(name: string): boolean {
  return /^sb-[^.]+-auth-token(?:-code-verifier)?(?:\.\d+)?$/.test(name)
}

/** An auth error that means the stored session can never work again. */
export function isDeadSessionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const { status, code } = error as { status?: number; code?: string }
  if (code && ['session_not_found', 'user_not_found', 'user_banned', 'bad_jwt'].includes(code)) {
    return true
  }
  // Network failures have no HTTP status (or 0) and must not sign anyone out.
  return status === 401 || status === 403 || status === 404
}

/** Browser only: expire every Supabase auth cookie for this site. */
export function clearBrowserAuthCookies(): void {
  if (typeof document === 'undefined') return
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0]?.trim()
    if (name && isSupabaseAuthCookie(name)) {
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`
    }
  }
}
