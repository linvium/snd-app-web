/**
 * The reservation lifecycle, mirroring the `booking_status` enum.
 *
 * The first five are the steps the interface draws, in order; the rest are the
 * ways a reservation ends before it gets there. There is no payment step in
 * between: renting is not charged through the platform, so the owner accepting
 * a request is what books it.
 */
export const BOOKING_STATUSES = [
  'requested',
  'booked',
  'picked_up',
  'returned',
  'rated',
  'declined',
  'expired',
  'cancelled_by_renter',
  'cancelled_by_owner',
] as const

export type BookingStatus = (typeof BOOKING_STATUSES)[number]

/** The happy path, in the order the stepper shows it. */
export const BOOKING_LIFECYCLE: readonly BookingStatus[] = [
  'requested',
  'booked',
  'picked_up',
  'returned',
  'rated',
] as const

export const MESSAGE_MIN = 1
export const MESSAGE_MAX = 2000

export const REVIEW_COMMENT_MAX = 1000

export interface Booking {
  id: string
  reference: string
  listing_id: string
  renter_id: string
  owner_id: string
  pickup_location_id: string
  start_date: string | null
  end_date: string | null
  days_count: number | null
  status: BookingStatus
  /** What the renter pays the owner directly. Nothing is added on top of it. */
  rental_price_minor: number
  cancellation_policy: string
  item_value_minor: number
  requested_at: string
  created_at: string
}

export interface CreateBookingRequestInput {
  listingId: string
  body: string
  startDate?: string | null
  endDate?: string | null
}

export interface CreateBookingRequestResponse {
  booking: Booking
  conversationId: string
}

/**
 * Everything the owner can do to a booking from the thread. The first three
 * answer a request; the last two move a booked reservation along.
 */
export type BookingResponseAction =
  | 'accept'
  | 'decline'
  | 'propose'
  | 'mark_picked_up'
  | 'mark_returned'
  /** The renter's answer to the owner's proposed dates. */
  | 'accept_proposal'
  | 'decline_proposal'

export const PROPOSAL_ACTIONS = ['accept_proposal', 'decline_proposal'] as const
export const REQUEST_RESPONSE_ACTIONS = ['accept', 'decline', 'propose'] as const
export const STAGE_ACTIONS = ['mark_picked_up', 'mark_returned'] as const

export interface RespondToBookingInput {
  bookingId: string
  action: BookingResponseAction
  startDate?: string | null
  endDate?: string | null
  /** Optional note to the renter when declining; sent as the owner's message. */
  reason?: string | null
}

export interface RespondToBookingResponse {
  bookingId: string
  status: BookingStatus
  conversationId: string
}

export interface SubmitBookingReviewInput {
  bookingId: string
  rating: number
  comment?: string | null
}

export interface SubmitBookingReviewResponse {
  bookingId: string
  reviewId: string
  status: BookingStatus
  /** True once both sides have written - that is when the texts appear. */
  published: boolean
  conversationId: string | null
}

/** One row of "Moji najmovi": a booking seen from the renter's side. */
export interface RenterRental {
  id: string
  reference: string
  status: BookingStatus
  start_date: string | null
  end_date: string | null
  days_count: number | null
  rental_price_minor: number
  requested_at: string
  listing: {
    id: string
    slug: string | null
    title: string
    thumbnail_url: string | null
    /** False once the owner unpublished or deleted it - no link, no "again". */
    is_available: boolean
  }
  owner: { id: string; display_name: string }
  conversation_id: string | null
  /** The renter's own review exists / both reviews are public. */
  viewer_has_reviewed?: boolean
  reviews_published?: boolean
}

export type RentalGroup = 'active' | 'upcoming' | 'past' | 'cancelled'
