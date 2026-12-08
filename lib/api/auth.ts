import { createClient } from '@/lib/supabase/server'
import { apiError, ERROR_CODES } from '@/lib/api/response'

export async function requireUser(options: { emailVerified?: boolean } = { emailVerified: true }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      ok: false as const,
      response: apiError(401, ERROR_CODES.UNAUTHENTICATED, 'Prijavi se da nastaviš.'),
    }
  }

  const { data: row } = await supabase
    .from('users')
    .select('email, email_verified_at, phone_verified_at, status')
    .eq('id', user.id)
    .maybeSingle()

  // A deleted (or suspended) account keeps a valid access token for up to an
  // hour after the ban; it must not be able to do anything with it.
  if (row?.status && row.status !== 'active') {
    return {
      ok: false as const,
      response: apiError(401, ERROR_CODES.UNAUTHENTICATED, 'Ovaj nalog više ne postoji.'),
    }
  }

  // A phone-only account has no email at all - its verified phone counts the
  // same as a verified email for anything gated on "the account is confirmed".
  const emailVerified = Boolean(row?.email_verified_at || row?.phone_verified_at)
  if (options.emailVerified !== false && !emailVerified) {
    return {
      ok: false as const,
      response: apiError(403, ERROR_CODES.FORBIDDEN, 'Moraš potvrditi nalog pre objave.'),
    }
  }

  return {
    ok: true as const,
    supabase,
    userId: user.id,
    email: row?.email ?? user.email ?? '',
    emailVerified,
  }
}
