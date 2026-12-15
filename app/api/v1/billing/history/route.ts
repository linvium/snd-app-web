import { requireUser } from '@/lib/api/auth'
import { apiOk } from '@/lib/api/response'
import { parseHistoryPage } from '@/lib/billing/billing.helpers'
import { getCreditHistory } from '@/lib/billing/billing.server'

/** GET /api/v1/billing/history?page=N - one page of the caller's credit history, newest first. */
export async function GET(request: Request) {
  const auth = await requireUser({ emailVerified: false })
  if (!auth.ok) return auth.response

  const page = parseHistoryPage(new URL(request.url).searchParams.get('page'))
  const result = await getCreditHistory(auth.supabase, page)
  if ('response' in result) return result.response
  return apiOk(result)
}
