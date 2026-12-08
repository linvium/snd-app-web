import { expect, test, type Page } from '@playwright/test'

/**
 * Renting the same item twice reuses one thread. Every request card used to
 * draw the *current* booking, so the old 9–11 Dec request showed the new dates
 * and its own accept/decline buttons. The owner's ticket also read
 * "800 RSD × 3 dana … 2.080 RSD" for a cheaper 3-day package.
 */

const ID = '33333333-3333-4333-8333-333333333333'

function thread(role: 'owner' | 'renter') {
  const message = (id: string, type: string, extra: Record<string, unknown> = {}) => ({
    id,
    conversation_id: ID,
    sender_id: type === 'text' ? 'renter-id' : null,
    type,
    body: type === 'text' ? `Poruka ${id}` : null,
    metadata: null,
    created_at: '2026-12-07T10:00:00Z',
    edited_at: null,
    deleted_at: null,
    ...extra,
  })
  return {
    conversation: {
      id: ID,
      listing: {
        id: 'listing-1',
        title: 'IMT 539 sa kabinom',
        slug: 'imt-539-sa-kabinom',
        thumbnail_url: null,
        price_1_day_minor: 80000,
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
        id: 'b2',
        reference: 'SNDNEW',
        start_date: '2099-12-14',
        end_date: '2099-12-16',
        days_count: 3,
        status: 'requested',
        rental_price_minor: 208000,
        requested_at: new Date().toISOString(),
        accepted_at: null,
        booked_at: null,
        picked_up_at: null,
        returned_at: null,
        rated_at: null,
        viewer_has_reviewed: false,
      },
      last_message_at: '2026-12-07T10:05:00Z',
      last_message_preview: 'Poruka m5',
      unread_count: 0,
    },
    messages: [
      message('m1', 'system_booking_requested', {
        metadata: { booking_id: 'b1', start_date: '2099-12-09', end_date: '2099-12-11' },
      }),
      message('m2', 'text'),
      message('m3', 'booking_returned', { body: 'Predmet je vraćen.' }),
      message('m4', 'system_booking_requested', {
        metadata: { booking_id: 'b2', start_date: '2099-12-14', end_date: '2099-12-16' },
      }),
      message('m5', 'text'),
    ],
  }
}

async function mockThread(page: Page, role: 'owner' | 'renter') {
  const data = thread(role)
  await page.route(`**/api/v1/conversations/${ID}`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
  )
  await page.route(`**/api/v1/conversations/${ID}/read`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"data":{}}' })
  )
  await page.route('**/api/v1/conversations', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [data.conversation], meta: { total: 1 } }),
    })
  )
}

test('only the newest request is a live ticket; older ones are one line', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'verified', 'Signed-in account')
  await mockThread(page, 'owner')
  await page.goto(`/profile/requests/${ID}`)

  await expect(page.getByTestId('past-request')).toHaveCount(1)
  await expect(page.getByTestId('past-request')).toHaveText('Raniji zahtev za 9–11. dec')
  await expect(page.getByText('ZAHTEV ZA IZNAJMLJIVANJE', { exact: false })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Prihvati zahtev' })).toHaveCount(1)
})

test('a package price is not shown as days × daily price', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'verified', 'Signed-in account')
  await mockThread(page, 'owner')
  await page.goto(`/profile/requests/${ID}`)

  await expect(page.getByText('Paketna cena za 3 dana')).toBeVisible()
  await expect(page.getByText('800 RSD × 3 dana')).toHaveCount(0)
})

function isoDaysFromToday(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

async function mockBookedThread(page: Page, startInDays: number) {
  const data = thread('owner')
  data.conversation.booking = {
    ...data.conversation.booking,
    status: 'booked',
    start_date: isoDaysFromToday(startInDays),
    end_date: isoDaysFromToday(startInDays + 2),
  }
  await page.route(`**/api/v1/conversations/${ID}`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
  )
  await page.route(`**/api/v1/conversations/${ID}/read`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"data":{}}' })
  )
}

test('pickup cannot be marked a week before the term', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'verified', 'Signed-in account')
  await mockBookedThread(page, 7)
  await page.goto(`/profile/requests/${ID}`)
  await expect(page.getByTestId('stage-picked-up')).toBeDisabled()
  await expect(page.getByText(/Preuzimanje možeš označiti od/)).toBeVisible()
})

test('pickup can be marked from the day before the term', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'verified', 'Signed-in account')
  await mockBookedThread(page, 1)
  await page.goto(`/profile/requests/${ID}`)
  await expect(page.getByTestId('stage-picked-up')).toBeEnabled()
})
