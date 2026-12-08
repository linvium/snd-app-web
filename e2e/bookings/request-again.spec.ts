import { expect, test, type Page } from '@playwright/test'

import { CONTACT_LISTING } from '../fixtures/users'
import { listingIdForSlug } from '../helpers/listing-id'

/**
 * Renting the same item again used to be impossible: once any thread existed
 * the card offered only "Otvori razgovor", even after the rental was over.
 */

const CONVERSATION_ID = '22222222-2222-4222-8222-222222222222'

function conversation(listingId: string, status: string | null) {
  return {
    id: CONVERSATION_ID,
    listing: {
      id: listingId,
      title: CONTACT_LISTING.title,
      slug: CONTACT_LISTING.slug,
      thumbnail_url: null,
      price_1_day_minor: 100000,
      item_value_minor: null,
    },
    other_party: {
      id: 'owner',
      display_name: 'Vlasnik',
      avatar_url: null,
      is_verified: false,
      rating_avg: null,
      rating_count: 0,
      avg_response_minutes: null,
      response_rate: null,
      conversation_count: 0,
    },
    viewer_role: 'renter',
    booking: status
      ? {
          id: 'b1',
          reference: 'SNDTEST',
          start_date: '2026-01-10',
          end_date: '2026-01-12',
          days_count: 3,
          status,
          rental_price_minor: 300000,
          requested_at: '2026-01-01T10:00:00Z',
          accepted_at: null,
          booked_at: null,
          picked_up_at: null,
          returned_at: null,
          rated_at: null,
          viewer_has_reviewed: true,
        }
      : null,
    last_message_at: '2026-01-01T10:00:00Z',
    last_message_preview: 'Zdravo',
    unread_count: 0,
  }
}

async function mockThreads(page: Page, listingId: string, status: string | null) {
  await page.route('**/api/v1/conversations', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [conversation(listingId, status)], meta: { total: 1 } }),
    })
  )
}

test.describe('renting the same item again', () => {
  let listingId: string | null = null

  test.beforeAll(async () => {
    listingId = await listingIdForSlug(CONTACT_LISTING.slug)
  })

  for (const status of ['returned', 'rated', 'declined', 'expired', 'cancelled_by_owner']) {
    test(`offers a new request after a ${status} booking`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'verified', 'Renter account')
      test.skip(!listingId, 'Needs SUPABASE_SERVICE_ROLE_KEY to resolve the listing')
      await mockThreads(page, listingId!, status)

      await page.goto(`/listings/${CONTACT_LISTING.slug}`)
      const again = page.getByTestId('request-again-button')
      await expect(again).toBeVisible()
      await expect(page.getByRole('link', { name: 'Otvori razgovor' }).first()).toHaveAttribute(
        'href',
        `/profile/requests/${CONVERSATION_ID}`
      )

      await again.click()
      await expect(page.getByRole('dialog').getByRole('heading', { name: 'Pošalji zahtev' })).toBeVisible()
    })
  }

  for (const status of ['requested', 'booked', 'picked_up']) {
    test(`keeps only "Otvori razgovor" while a booking is ${status}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'verified', 'Renter account')
      test.skip(!listingId, 'Needs SUPABASE_SERVICE_ROLE_KEY to resolve the listing')
      await mockThreads(page, listingId!, status)

      await page.goto(`/listings/${CONTACT_LISTING.slug}`)
      await expect(page.getByTestId('open-conversation-button')).toBeVisible()
      await expect(page.getByTestId('request-again-button')).toHaveCount(0)
    })
  }
})
