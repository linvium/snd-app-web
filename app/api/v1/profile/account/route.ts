import { cookies } from 'next/headers'

import { requireUser } from '@/lib/api/auth'
import { apiError, apiOk, ERROR_CODES } from '@/lib/api/response'
import type { AccountDeletionPreview } from '@/lib/profiles/account-deletion'
import { isSupabaseAuthCookie } from '@/lib/supabase/auth-cookies'

/** GET /api/v1/profile/account - what deleting the account would do (and whether it is allowed). */
export async function GET() {
  const auth = await requireUser({ emailVerified: false })
  if (!auth.ok) return auth.response

  const { data, error } = await auth.supabase.rpc('snd_account_deletion_preview')
  if (error) {
    console.error('[profile] deletion preview failed', error)
    return apiError(500, ERROR_CODES.INTERNAL, 'Nešto je krenulo naopako.')
  }
  return apiOk(data as AccountDeletionPreview)
}

/**
 * DELETE /api/v1/profile/account - soft-deletes the caller's account through the
 * account-delete edge function (it needs the service role and Stripe), then
 * clears this browser's session.
 */
export async function DELETE() {
  const auth = await requireUser({ emailVerified: false })
  if (!auth.ok) return auth.response

  const { data, error } = await auth.supabase.functions.invoke('account-delete', { body: {} })

  if (error) {
    const context = (error as { context?: Response }).context
    const status = context?.status ?? 500
    const body = context
      ? ((await context.json().catch(() => null)) as { error?: string } | null)
      : null
    const code = body?.error

    if (code === 'ACTIVE_BOOKINGS') {
      return apiError(409, ERROR_CODES.CONFLICT, 'Imaš aktivnu rezervaciju. Nalog možeš da obrišeš kada se ona završi.')
    }
    if (code === 'PAYMENTS_UNAVAILABLE') {
      return apiError(503, ERROR_CODES.INTERNAL, 'Nalog trenutno ne može da se obriše. Pokušaj ponovo za nekoliko minuta.')
    }
    if (status === 401) {
      return apiError(401, ERROR_CODES.UNAUTHENTICATED, 'Prijavi se ponovo pa pokušaj još jednom.')
    }
    console.error('[profile] account delete failed', status, body)
    return apiError(500, ERROR_CODES.INTERNAL, 'Nalog nije obrisan. Pokušaj ponovo.')
  }

  // The account is gone: drop this browser's cookies too.
  // signOut() can fail here because the session is already revoked, so the
  // cookies are removed explicitly as well.
  await auth.supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
  const cookieStore = await cookies()
  for (const { name } of cookieStore.getAll()) {
    if (isSupabaseAuthCookie(name)) cookieStore.delete(name)
  }

  return apiOk((data as { data?: unknown } | null)?.data ?? { status: 'deleted' })
}
