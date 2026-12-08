import type { SupabaseClient } from '@supabase/supabase-js'

import { apiError, ERROR_CODES } from '@/lib/api/response'
import { rateLimitResponse } from '@/lib/api/rate-limit'
import { validateCreateRequestInput, validateProposedDates, validateReviewInput } from '@/lib/bookings/bookings.validation'
import type {
  Booking,
  BookingResponseAction,
  BookingStatus,
  CreateBookingRequestInput,
  CreateBookingRequestResponse,
  RespondToBookingInput,
  RespondToBookingResponse,
  SubmitBookingReviewInput,
  SubmitBookingReviewResponse,
  RenterRental,
} from '@/types/booking'
import { validateDeclineReason } from '@/lib/messages/request-review.helpers'
import { expireStaleRequests } from '@/lib/bookings/bookings.expiry'

const BOOKING_COLUMNS =
  'id, reference, listing_id, renter_id, owner_id, pickup_location_id, start_date, end_date, days_count, status, rental_price_minor, cancellation_policy, item_value_minor, requested_at, created_at'

type RpcError = { message?: string; code?: string }

/**
 * Nudge the outbox after a lifecycle change.
 *
 * The mail is already queued by the transaction, so this only decides whether
 * it goes out now or on the next scheduled drain - which is why the failure is
 * logged and swallowed rather than failing the request the user made.
 */
function dispatchQueuedEmails(supabase: SupabaseClient): void {
  void supabase.functions
    .invoke('send-email', { body: {} })
    .catch((error: unknown) => console.error('[bookings] email dispatch failed', error))
}

function mapRpcError(error: RpcError) {
  const message = error.message ?? ''
  const limited = rateLimitResponse(error)
  if (limited) return { response: limited }
  if (message.includes('UNAUTHENTICATED')) {
    return { response: apiError(401, ERROR_CODES.UNAUTHENTICATED, 'Prijavi se da nastaviš.') }
  }
  if (message.includes('FORBIDDEN')) {
    return { response: apiError(403, ERROR_CODES.FORBIDDEN, 'Ne možeš da pošalješ zahtev za sopstveni oglas.') }
  }
  if (message.includes('NOT_FOUND')) {
    return { response: apiError(404, ERROR_CODES.NOT_FOUND, 'Oglas nije pronađen.') }
  }
  if (message.includes('ACTIVE_BOOKING_EXISTS')) {
    return {
      response: apiError(
        409,
        ERROR_CODES.CONFLICT,
        'Već imaš otvoren zahtev ili rezervaciju za ovaj predmet. Nastavi u razgovoru sa vlasnikom.'
      ),
    }
  }
  if (message.includes('DATES_TAKEN')) {
    return {
      response: apiError(409, ERROR_CODES.CONFLICT, 'Neki od izabranih dana su već zauzeti. Izaberi druge datume.'),
    }
  }
  if (message.includes('VALIDATION_FAILED')) {
    return { response: apiError(422, ERROR_CODES.VALIDATION_FAILED, 'Proveri poruku i datume.') }
  }
  console.error('[bookings] rpc failed', error)
  return { response: apiError(500, ERROR_CODES.INTERNAL, 'Nešto je krenulo naopako.') }
}

export async function createRentalRequest(
  supabase: SupabaseClient,
  input: CreateBookingRequestInput
): Promise<CreateBookingRequestResponse | { response: ReturnType<typeof apiError> }> {
  const fields = validateCreateRequestInput(input)
  if (Object.keys(fields).length > 0) {
    return { response: apiError(422, ERROR_CODES.VALIDATION_FAILED, 'Popravi polja.', fields) }
  }

  await expireStaleRequests(supabase)
  const { data, error } = await supabase.rpc('snd_create_rental_request', {
    p_listing_id: input.listingId,
    p_body: input.body.trim(),
    p_start_date: input.startDate || null,
    p_end_date: input.endDate || null,
  })

  if (error) return mapRpcError(error)

  const payload = data as { booking_id: string; conversation_id: string }
  const { data: booking, error: loadError } = await supabase
    .from('bookings')
    .select(BOOKING_COLUMNS)
    .eq('id', payload.booking_id)
    .maybeSingle()

  if (loadError || !booking) {
    console.error('[bookings] load after create failed', loadError)
    return { response: apiError(500, ERROR_CODES.INTERNAL, 'Nešto je krenulo naopako.') }
  }

  dispatchQueuedEmails(supabase)

  return {
    booking: booking as Booking,
    conversationId: payload.conversation_id,
  }
}

function mapRespondRpcError(error: RpcError, action: BookingResponseAction) {
  const message = error.message ?? ''
  if (message.includes('UNAUTHENTICATED')) {
    return { response: apiError(401, ERROR_CODES.UNAUTHENTICATED, 'Prijavi se da nastaviš.') }
  }
  const isProposalAnswer = action === 'accept_proposal' || action === 'decline_proposal'
  if (message.includes('FORBIDDEN')) {
    return {
      response: apiError(
        403,
        ERROR_CODES.FORBIDDEN,
        isProposalAnswer
          ? 'Samo zakupac može da odgovori na predlog.'
          : 'Samo vlasnik može da odgovori na zahtev.'
      ),
    }
  }
  if (message.includes('DATES_TAKEN')) {
    return {
      response: apiError(
        409,
        ERROR_CODES.CONFLICT,
        'Ti datumi su u međuvremenu zauzeti. Dogovorite druge datume.'
      ),
    }
  }
  if (message.includes('NOT_FOUND')) {
    return { response: apiError(404, ERROR_CODES.NOT_FOUND, 'Zahtev nije pronađen.') }
  }
  if (message.includes('TOO_EARLY')) {
    return {
      response: apiError(
        409,
        ERROR_CODES.CONFLICT,
        'Termin još nije počeo - preuzimanje možeš označiti najranije dan pre početka.'
      ),
    }
  }
  if (message.includes('CONFLICT')) {
    return {
      response: apiError(
        409,
        ERROR_CODES.CONFLICT,
        isProposalAnswer
          ? 'Predlog datuma više nije aktuelan.'
          : action === 'accept' || action === 'decline' || action === 'propose'
            ? 'Na ovaj zahtev je već odgovoreno.'
            : 'Rezervacija je već u drugom stanju.'
      ),
    }
  }
  if (message.includes('VALIDATION_FAILED')) {
    return {
      response: apiError(
        422,
        ERROR_CODES.VALIDATION_FAILED,
        // Accepting is the only action the database rejects for a missing term,
        // and the generic "action is invalid" would leave the owner guessing.
        action === 'accept'
          ? 'Dogovorite datume pre prihvatanja - predloži termin.'
          : 'Akcija nije ispravna.'
      ),
    }
  }
  console.error('[bookings] respond rpc failed', error)
  return { response: apiError(500, ERROR_CODES.INTERNAL, 'Nešto je krenulo naopako.') }
}

const STAGE_RPC: Record<'mark_picked_up' | 'mark_returned', string> = {
  mark_picked_up: 'snd_mark_booking_picked_up',
  mark_returned: 'snd_mark_booking_returned',
}

export async function respondToRentalRequest(
  supabase: SupabaseClient,
  input: RespondToBookingInput
): Promise<RespondToBookingResponse | { response: ReturnType<typeof apiError> }> {
  const action: BookingResponseAction = input.action

  const declineNote = action === 'decline' ? validateDeclineReason(input.reason) : null
  if (declineNote?.error) {
    return { response: apiError(422, ERROR_CODES.VALIDATION_FAILED, declineNote.error) }
  }

  if (action === 'propose') {
    const dateError = validateProposedDates(input.startDate ?? null, input.endDate ?? null)
    if (dateError) {
      return { response: apiError(422, ERROR_CODES.VALIDATION_FAILED, dateError) }
    }
  }

  await expireStaleRequests(supabase)
  const isStageMove = action === 'mark_picked_up' || action === 'mark_returned'
  const isProposalAnswer = action === 'accept_proposal' || action === 'decline_proposal'

  const { data, error } = isStageMove
    ? await supabase.rpc(STAGE_RPC[action], { p_booking_id: input.bookingId })
    : isProposalAnswer
      ? await supabase.rpc('snd_respond_to_date_proposal', {
          p_booking_id: input.bookingId,
          p_action: action === 'accept_proposal' ? 'accept' : 'decline',
        })
      : await supabase.rpc('snd_respond_to_rental_request', {
        p_booking_id: input.bookingId,
        p_action: action,
        p_start_date: action === 'propose' ? input.startDate : null,
        p_end_date: action === 'propose' ? input.endDate : null,
      })

  if (error) return mapRespondRpcError(error, action)

  const payload = data as {
    booking_id: string
    status: string
    conversation_id: string
  }

  // The decline itself already succeeded; a failed note must not turn it
  // into an error the owner would retry against a closed request.
  if (declineNote?.reason && payload.conversation_id) {
    const { error: noteError } = await supabase.rpc('snd_send_text_message', {
      p_conversation_id: payload.conversation_id,
      p_body: declineNote.reason,
    })
    if (noteError) console.error('[bookings] decline note failed', noteError)
  }

  dispatchQueuedEmails(supabase)

  return {
    bookingId: payload.booking_id,
    status: payload.status as BookingStatus,
    conversationId: payload.conversation_id,
  }
}

export async function submitBookingReview(
  supabase: SupabaseClient,
  input: SubmitBookingReviewInput
): Promise<SubmitBookingReviewResponse | { response: ReturnType<typeof apiError> }> {
  const fields = validateReviewInput(input)
  if (Object.keys(fields).length > 0) {
    return { response: apiError(422, ERROR_CODES.VALIDATION_FAILED, 'Popravi polja.', fields) }
  }

  const { data, error } = await supabase.rpc('snd_submit_booking_review', {
    p_booking_id: input.bookingId,
    p_rating: input.rating,
    p_comment: input.comment?.trim() || null,
  })

  if (error) {
    const message = error.message ?? ''
    if (message.includes('UNAUTHENTICATED')) {
      return { response: apiError(401, ERROR_CODES.UNAUTHENTICATED, 'Prijavi se da nastaviš.') }
    }
    if (message.includes('FORBIDDEN')) {
      return { response: apiError(403, ERROR_CODES.FORBIDDEN, 'Ne možeš da oceniš ovu rezervaciju.') }
    }
    if (message.includes('NOT_FOUND')) {
      return { response: apiError(404, ERROR_CODES.NOT_FOUND, 'Rezervacija nije pronađena.') }
    }
    if (message.includes('CONFLICT')) {
      return {
        response: apiError(
          409,
          ERROR_CODES.CONFLICT,
          'Ocena je već ostavljena ili rezervacija još nije završena.'
        ),
      }
    }
    if (message.includes('VALIDATION_FAILED')) {
      return { response: apiError(422, ERROR_CODES.VALIDATION_FAILED, 'Proveri ocenu i komentar.') }
    }
    console.error('[bookings] review rpc failed', error)
    return { response: apiError(500, ERROR_CODES.INTERNAL, 'Nešto je krenulo naopako.') }
  }

  const payload = data as {
    booking_id: string
    review_id: string
    status: string
    published: boolean
    conversation_id: string | null
  }

  return {
    bookingId: payload.booking_id,
    reviewId: payload.review_id,
    status: payload.status as BookingStatus,
    published: payload.published,
    conversationId: payload.conversation_id,
  }
}

/**
 * The renter's side of every booking (GET /api/v1/bookings?role=renter).
 *
 * RLS already limits `bookings` to rows the caller is a party to; the
 * renter_id filter narrows that to the ones they rented. Listing, owner and
 * thread are fetched in bulk and joined here, like the favorites list.
 */
export async function listRenterRentals(
  supabase: SupabaseClient,
  userId: string
): Promise<RenterRental[] | { response: ReturnType<typeof apiError> }> {
  const { data: rows, error } = await supabase
    .from('bookings')
    .select('id, reference, listing_id, owner_id, status, start_date, end_date, days_count, rental_price_minor, requested_at')
    .eq('renter_id', userId)
    .order('requested_at', { ascending: false })
    .limit(200)

  if (error) {
    console.error('[bookings] list rentals failed', error)
    return { response: apiError(500, ERROR_CODES.INTERNAL, 'Nešto je krenulo naopako.') }
  }

  const bookings = rows ?? []
  if (bookings.length === 0) return []

  const listingIds = [...new Set(bookings.map((row) => row.listing_id as string))]
  const ownerIds = [...new Set(bookings.map((row) => row.owner_id as string))]

  const bookingIds = bookings.map((row) => row.id as string)
  const [
    { data: listings },
    { data: images },
    { data: owners },
    { data: conversations },
    { data: myReviews },
  ] =
    await Promise.all([
      supabase
        .from('listings')
        .select('id, slug, title, status, deleted_at')
        .in('id', listingIds),
      supabase
        .from('listing_images')
        .select('listing_id, thumbnail_url, sort_order')
        .in('listing_id', listingIds)
        .order('sort_order', { ascending: true }),
      supabase.from('public_owner_profiles').select('user_id, display_name').in('user_id', ownerIds),
      supabase
        .from('conversations')
        .select('id, listing_id')
        .eq('renter_id', userId)
        .in('listing_id', listingIds),
      supabase
        .from('reviews')
        .select('booking_id, is_published')
        .eq('author_id', userId)
        .in('booking_id', bookingIds),
    ])

  const myReviewByBooking = new Map(
    ((myReviews ?? []) as Array<{ booking_id: string; is_published: boolean | null }>).map((row) => [
      row.booking_id,
      row.is_published === true,
    ])
  )

  const listingById = new Map((listings ?? []).map((row) => [row.id as string, row]))
  const thumbByListing = new Map<string, string>()
  for (const image of images ?? []) {
    const listingId = image.listing_id as string
    if (!thumbByListing.has(listingId) && image.thumbnail_url) {
      thumbByListing.set(listingId, image.thumbnail_url as string)
    }
  }
  const ownerNameById = new Map(
    (owners ?? []).map((row) => [row.user_id as string, (row.display_name as string | null) ?? 'Vlasnik'])
  )
  // One thread per (listing, renter): every booking of the same item shares it.
  const threadByListing = new Map(
    (conversations ?? []).map((row) => [row.listing_id as string, row.id as string])
  )

  return bookings.map((row) => {
    const listingId = row.listing_id as string
    const listing = listingById.get(listingId)
    return {
      id: row.id as string,
      viewer_has_reviewed: myReviewByBooking.has(row.id as string),
      reviews_published: myReviewByBooking.get(row.id as string) === true,
      reference: row.reference as string,
      status: row.status as BookingStatus,
      start_date: (row.start_date as string | null) ?? null,
      end_date: (row.end_date as string | null) ?? null,
      days_count: (row.days_count as number | null) ?? null,
      rental_price_minor: (row.rental_price_minor as number | null) ?? 0,
      requested_at: row.requested_at as string,
      listing: {
        id: listingId,
        slug: (listing?.slug as string | null) ?? null,
        title: (listing?.title as string | null) ?? 'Oglas',
        thumbnail_url: thumbByListing.get(listingId) ?? null,
        is_available: Boolean(listing && listing.status === 'published' && !listing.deleted_at),
      },
      owner: {
        id: row.owner_id as string,
        display_name: ownerNameById.get(row.owner_id as string) ?? 'Vlasnik',
      },
      conversation_id: threadByListing.get(listingId) ?? null,
    } satisfies RenterRental
  })
}
