/**
 * Where to go after signing in. `?next=` comes from the address bar, so it is
 * untrusted: only same-site paths are followed. Anything else - an absolute
 * URL, a protocol-relative "//evil.com", a backslash trick, "javascript:" -
 * falls back to the home page instead of sending a fresh session elsewhere.
 */
export function safeNextPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback
  const value = raw.trim()
  if (!value.startsWith('/')) return fallback
  if (value.startsWith('//') || value.startsWith('/\\')) return fallback
  if (/[\u0000-\u001f\\]/.test(value)) return fallback
  try {
    const resolved = new URL(value, 'https://snd.invalid')
    if (resolved.origin !== 'https://snd.invalid') return fallback
    return resolved.pathname + resolved.search + resolved.hash
  } catch {
    return fallback
  }
}

/**
 * A guest who tapped "Sačuvaj" or "Pošalji zahtev" and then chose to register
 * goes through register -> verify -> welcome. The page they came from is kept
 * here for that trip and used once, at the end of onboarding.
 */
const AUTH_NEXT_KEY = 'snd.auth-next'

export function registerHrefWithNext(next: string): string {
  return next && next !== '/' ? `/auth/register?next=${encodeURIComponent(next)}` : '/auth/register'
}

export function rememberAuthNext(raw: string | null | undefined, storage?: Pick<Storage, 'setItem' | 'removeItem'>) {
  const target = safeNextPath(raw, '')
  const store = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined)
  if (!store) return
  try {
    if (target && target !== '/') store.setItem(AUTH_NEXT_KEY, target)
    else store.removeItem(AUTH_NEXT_KEY)
  } catch {
    // Private mode or blocked storage only costs the return trip.
  }
}

export function takeAuthNext(
  fallback: string,
  storage?: Pick<Storage, 'getItem' | 'removeItem'>
): string {
  const store = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined)
  if (!store) return fallback
  try {
    const value = store.getItem(AUTH_NEXT_KEY)
    store.removeItem(AUTH_NEXT_KEY)
    return safeNextPath(value, fallback)
  } catch {
    return fallback
  }
}
