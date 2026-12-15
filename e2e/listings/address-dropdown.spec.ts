import { expect, test } from '@playwright/test'

/**
 * The address suggestions in "Dodaj lokaciju" spilled far outside the dialog:
 * the width used --radix-popover-anchor-width, which Radix never sets, so the
 * list grew to the longest Nominatim label (945px on a 470px field).
 */

const LONG_LABEL =
  'Kneza Mihaila, Skadarlija, Dorćol, Beograd (Stari grad), Beograd, Gradska opština Stari grad, Grad Beograd, Centralna Srbija, 11000, Srbija'

test('address suggestions are exactly as wide as the address field', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'verified', 'Publishing needs a verified account')

  await page.route('**/api/v1/geo/geocode**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [0, 1, 2].map((index) => ({
          label: `${LONG_LABEL} ${index}`,
          street: 'Kneza Mihaila',
          city: 'Beograd',
          postal_code: '11000',
          latitude: 44.8176 + index * 0.001,
          longitude: 20.4569,
        })),
        meta: { total: 3 },
      }),
    })
  )

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/profile/listings/new')
  await page.getByRole('button', { name: 'Dodaj lokaciju', exact: true }).click()

  const dialog = page.getByRole('dialog')
  const address = dialog.getByPlaceholder('Ulica i broj')
  await address.fill('Kneza Mihaila')

  const results = page.getByTestId('geocode-results')
  await expect(results.getByTestId('geocode-result')).toHaveCount(3)

  const field = await address.boundingBox()
  const popover = await page.locator('[data-slot="popover-content"]').boundingBox()
  const dialogBox = await dialog.boundingBox()
  expect(field && popover && dialogBox).toBeTruthy()
  expect(Math.abs(popover!.width - field!.width)).toBeLessThan(2)
  expect(popover!.x + popover!.width).toBeLessThanOrEqual(dialogBox!.x + dialogBox!.width + 1)
})

test('a fresh publish form shows no price error before publishing', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'verified', 'Publishing needs a verified account')
  await page.goto('/profile/listings/new')
  await page.getByRole('button', { name: 'Dodaj lokaciju', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Otkaži' }).click()
  await expect(page.getByText('Unesi cenu za 1 dan.')).toHaveCount(0)
})
