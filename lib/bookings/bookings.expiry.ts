import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Requests expire 24 h after they are sent (FAQ, the card's countdown), but the
 * project has no scheduler. The database function flips stale requests to
 * "expired"; the app calls it lazily before it reads or answers requests.
 * At most once a minute per server instance - the thread polls every 5 s.
 */
const MIN_INTERVAL_MS = 60_000
let lastRunAt = 0
let missingFunction = false

export function shouldRunExpiry(now: number, last: number, missing: boolean): boolean {
  if (missing) return false
  return now - last >= MIN_INTERVAL_MS
}

export async function expireStaleRequests(supabase: SupabaseClient, now = Date.now()): Promise<void> {
  if (!shouldRunExpiry(now, lastRunAt, missingFunction)) return
  lastRunAt = now
  const { error } = await supabase.rpc('snd_expire_stale_requests')
  if (!error) return
  // Before the migration is applied the function does not exist; stay quiet.
  if (error.code === 'PGRST202' || error.code === '42883') {
    missingFunction = true
    return
  }
  console.error('[bookings] expire stale requests failed', error)
}

/** Test hook: forget the throttle state. */
export function resetExpiryThrottle() {
  lastRunAt = 0
  missingFunction = false
}
