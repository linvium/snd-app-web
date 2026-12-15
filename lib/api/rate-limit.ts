import { apiError, ERROR_CODES } from '@/lib/api/response'

/**
 * The database refuses a write past a per-user limit with
 * "RATE_LIMITED:<what>" (migration 20261208073557_rate_limits). Each limit
 * gets its own wording, so the person knows what to wait out.
 */
export const RATE_LIMIT_MESSAGES = {
  messages: 'Šalješ poruke prebrzo. Sačekaj minut pa pokušaj ponovo.',
  requests: 'Danas si poslao najviše zahteva koliko može. Pokušaj ponovo sutra.',
  reports: 'Danas si prijavio najviše recenzija koliko može. Pokušaj ponovo sutra.',
  listings: 'Danas si napravio najviše novih oglasa koliko može. Pokušaj ponovo sutra.',
} as const

export type RateLimitKind = keyof typeof RATE_LIMIT_MESSAGES

const RATE_LIMIT_RE = /RATE_LIMITED:(\w+)/

export function rateLimitKind(error: { message?: string } | null | undefined): RateLimitKind | null {
  const match = RATE_LIMIT_RE.exec(error?.message ?? '')
  if (!match) return null
  const kind = match[1] as RateLimitKind
  return kind in RATE_LIMIT_MESSAGES ? kind : null
}

/** A 429 for a rate-limited write, or null when the error is something else. */
export function rateLimitResponse(error: { message?: string } | null | undefined) {
  const kind = rateLimitKind(error)
  if (!kind) return null
  return apiError(429, ERROR_CODES.RATE_LIMITED, RATE_LIMIT_MESSAGES[kind])
}
