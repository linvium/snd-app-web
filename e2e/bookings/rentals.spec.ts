import { expect, test, type Page } from '@playwright/test'

/** "Moji najmovi" - the renter had no list of what they rented. */

function rental(id: string, status: string, start: string | null, end: string | null) {
  return {
    id,
    reference: `SND${id.toUpperCase()}`,
    status,
    start_date: start,
    end_date: end,
    days_count: start && end ? 3 : null,
    rental_price_minor: 240000,
    requested_at: '2026-01-01T10:00:00Z',
    listing: {
      id: `listing-${id}`,
      slug: `predmet-${id}`,
      title: `Predmet ${id}`,
      thumbnail_url: null,
      is_available: status !== 'declined',
    },
    owner: { id: 'owner', display_name: 'Vlasnik' },
    conversation_id: `conv-${id}`,
  }
}

const FAR_FUTURE = '2099-06-10'
const FAR_FUTURE_END = '2099-06-12'

async function mockRentals(page: Page, data: unknown[]) {
  await page.route('**/api/v1/bookings?role=renter', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data, meta: { total: data.length } }),
    })
  )
}

test.describe('Moji najmovi as a guest', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('the API refuses guests', async ({ request }, testInfo) => {
    test.skip(testInfo.project.name !== 'verified', 'Once is enough')
    const response = await request.get('/api/v1/bookings?role=renter')
    expect(response.status()).toBe(401)
  })

  test('the page sends guests to log in', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'verified', 'Once is enough')
    await page.goto('/profile/rentals')
    await expect(page).toHaveURL(/\/auth\/login\?next=%2Fprofile%2Frentals/)
  })
})

test.describe('Moji najmovi', () => {
  test('groups rentals into tabs and opens the first non-empty one', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'verified', 'Renter account')
    await mockRentals(page, [
      rental('a', 'booked', FAR_FUTURE, FAR_FUTURE_END),
      rental('b', 'requested', FAR_FUTURE, FAR_FUTURE_END),
      rental('c', 'rated', '2026-01-10', '2026-01-12'),
      rental('d', 'declined', null, null),
    ])

    await page.goto('/profile/rentals')
    await expect(page.getByTestId('rentals-tab-active')).toContainText('0')
    await expect(page.getByTestId('rentals-tab-upcoming')).toContainText('2')
    await expect(page.getByTestId('rentals-tab-past')).toContainText('1')
    await expect(page.getByTestId('rentals-tab-cancelled')).toContainText('1')

    // Nothing is active, so the page opens on "Predstojeći".
    await expect(page.getByTestId('rentals-tab-upcoming')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('rental-row')).toHaveCount(2)
    await expect(page.getByTestId('rent-again')).toHaveCount(0)

    await page.getByTestId('rentals-tab-past').click()
    const row = page.getByTestId('rental-row')
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('Predmet c')
    await expect(row).toContainText('Ocenjeno')
    await expect(row.getByTestId('rent-again')).toHaveAttribute('href', '/listings/predmet-c')
    await expect(row.getByRole('link', { name: 'Razgovor' })).toHaveAttribute(
      'href',
      '/profile/requests/conv-c'
    )

    // An unpublished item has no link and no "Iznajmi ponovo".
    await page.getByTestId('rentals-tab-cancelled').click()
    await expect(page.getByTestId('rental-row')).toContainText('Predmet d')
    await expect(page.getByTestId('rent-again')).toHaveCount(0)
  })

  test('shows an empty state with a way to search', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'verified', 'Renter account')
    await mockRentals(page, [])
    await page.goto('/profile/rentals')
    await expect(page.getByTestId('rentals-empty')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Pretraži predmete' })).toHaveAttribute('href', '/search')
  })

  test('is reachable from the manager rail', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'verified', 'Renter account')
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/profile')
    await page.getByTestId('manager-rail').getByRole('link', { name: /Najmovi/ }).click()
    await expect(page).toHaveURL(/\/profile\/rentals$/)
  })

  test('the real API answers for the signed-in renter', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'verified', 'Renter account')
    await page.goto('/profile')
    const response = await page.request.get('/api/v1/bookings?role=renter')
    expect(response.status()).toBe(200)
    const body = (await response.json()) as { data: unknown[] }
    expect(Array.isArray(body.data)).toBe(true)

    const wrongRole = await page.request.get('/api/v1/bookings?role=owner')
    expect(wrongRole.status()).toBe(422)
  })
})
