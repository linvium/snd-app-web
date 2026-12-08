import type { Page, Request } from '@playwright/test'

/**
 * A request thread served from mocks, so booking-flow specs can put the
 * conversation in any state without seeding the shared database.
 */
export const MOCK_THREAD_ID = '44444444-4444-4444-8444-444444444444'

type Role = 'owner' | 'renter'

export function mockConversation(role: Role, booking: Record<string, unknown> = {}) {
  return {
    conversation: {
      id: MOCK_THREAD_ID,
      listing: {
        id: 'listing-1',
        title: 'Caterpillar',
        slug: 'caterpillar',
        thumbnail_url: null,
        price_1_day_minor: 120000,
        item_value_minor: null,
      },
      other_party: {
        id: 'other',
        display_name: 'Druga strana',
        avatar_url: null,
        is_verified: false,
        rating_avg: null,
        rating_count: 0,
        avg_response_minutes: null,
        response_rate: null,
        conversation_count: 0,
      },
      viewer_role: role,
      booking: {
        id: 'b1',
        reference: 'SNDMOCK01',
        start_date: '2099-12-27',
        end_date: '2099-12-28',
        days_count: 2,
        status: 'requested',
        rental_price_minor: 240000,
        requested_at: new Date().toISOString(),
        accepted_at: null,
        booked_at: null,
        picked_up_at: null,
        returned_at: null,
        rated_at: null,
        viewer_has_reviewed: false,
        reviews_published: false,
        proposed_start_date: null,
        proposed_end_date: null,
        ...booking,
      },
      last_message_at: '2026-12-07T10:05:00Z',
      last_message_preview: 'Zahtev',
      unread_count: 0,
    },
    messages: [
      {
        id: 'm1',
        conversation_id: MOCK_THREAD_ID,
        sender_id: null,
        type: 'system_booking_requested',
        body: null,
        metadata: { booking_id: 'b1', start_date: '2099-12-27', end_date: '2099-12-28' },
        created_at: '2026-12-07T10:00:00Z',
        edited_at: null,
        deleted_at: null,
      },
    ],
  }
}

/** Serves the thread and records every PATCH /api/v1/bookings/:id body. */
export async function mockThread(page: Page, data: ReturnType<typeof mockConversation>) {
  const patches: Array<Record<string, unknown>> = []
  await page.route(`**/api/v1/conversations/${MOCK_THREAD_ID}`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
  )
  await page.route(`**/api/v1/conversations/${MOCK_THREAD_ID}/read`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"data":{}}' })
  )
  await page.route('**/api/v1/conversations', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [data.conversation], meta: { total: 1 } }),
    })
  )
  await page.route('**/api/v1/bookings/b1', async (route, request: Request) => {
    patches.push(JSON.parse(request.postData() ?? '{}'))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: { bookingId: 'b1', status: 'declined', conversationId: MOCK_THREAD_ID },
      }),
    })
  })
  return patches
}
