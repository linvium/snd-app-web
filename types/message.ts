export const MESSAGE_TYPES = [
  'text',
  'system',
  'system_booking_requested',
  'booking_request',
  'booking_accepted',
  'booking_declined',
  'booking_booked',
  'booking_picked_up',
  'booking_returned',
  'booking_rated',
  'booking_cancelled',
  'review_request',
] as const

export type MessageType = (typeof MESSAGE_TYPES)[number]

export type MessagePresentation = 'request_card' | 'text_bubble' | 'system'

export interface Message {
  id: string
  conversation_id: string
  sender_id: string | null
  type: MessageType
  body: string | null
  metadata: Record<string, unknown> | null
  created_at: string
  edited_at: string | null
  deleted_at: string | null
}

export interface ConversationParty {
  id: string
  display_name: string
  avatar_url: string | null
  /** Trust signals from `public_owner_profiles`; null when the row is missing. */
  is_verified: boolean
  rating_avg: number | null
  rating_count: number
  avg_response_minutes: number | null
  response_rate: number | null
  /** Conversations in the last 90 days; gates the two metrics above (doc 04 §5). */
  conversation_count: number
}

export interface ConversationListing {
  id: string
  title: string
  slug: string | null
  thumbnail_url: string | null
  price_1_day_minor: number | null
  item_value_minor: number | null
}

export interface ConversationBookingSummary {
  id: string
  reference: string | null
  start_date: string | null
  end_date: string | null
  days_count: number | null
  status: string
  /** What the renter pays the owner directly for the agreed days. */
  rental_price_minor: number | null
  requested_at: string | null
  accepted_at: string | null
  booked_at: string | null
  picked_up_at: string | null
  returned_at: string | null
  rated_at: string | null
  /** Whether the signed-in viewer has already written their review. */
  viewer_has_reviewed: boolean
  /** Both sides have reviewed, so the reviews are public. Optional for older payloads. */
  reviews_published?: boolean
  /** Dates the owner proposed instead; set until the renter answers. */
  proposed_start_date?: string | null
  proposed_end_date?: string | null
}

export type ConversationRole = 'owner' | 'renter'

export interface ConversationSummary {
  id: string
  listing: ConversationListing
  other_party: ConversationParty
  /** Which side of this conversation the signed-in user is on. */
  viewer_role: ConversationRole
  booking: ConversationBookingSummary | null
  last_message_at: string | null
  last_message_preview: string | null
  unread_count: number
}

export interface ConversationThread {
  conversation: ConversationSummary
  messages: Message[]
}

export interface SendMessageInput {
  body: string
}
