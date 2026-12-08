import { expect, test } from '@playwright/test'

// Runs as the seeded verified user. To look like someone who signed up with a
// phone (no email), the real `users` row is fetched and its email blanked on the
// way to the page, so nothing in the database changes.
test.describe('notification email for phone sign-ups', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(/\/rest\/v1\/users\?/, async (route) => {
      const response = await route.fetch()
      const row = await response.json()
      await route.fulfill({
        response,
        json: { ...row, email: null, email_verified_at: null, phone: '381641234567', phone_verified_at: new Date().toISOString() },
      })
    })
  })

  test('settings remind to add an email and link to the form', async ({ page }) => {
    await page.goto('/profile/settings')
    const reminder = page.getByTestId('add-email-reminder')
    await expect(reminder).toBeVisible()
    await reminder.click()
    await expect(page).toHaveURL(/\/profile\/settings\/edit#notification-email/)
    await expect(page.getByTestId('notification-email-form')).toBeVisible()
  })

  test('invalid address is rejected before any code is sent', async ({ page }) => {
    await page.goto('/profile/settings/edit')
    const form = page.getByTestId('notification-email-form')
    await form.getByLabel('Mejl (opciono)').fill('nije-mejl')
    await form.getByRole('button', { name: 'Pošalji kod' }).click()
    await expect(form.getByText('Unesi ispravnu email adresu.')).toBeVisible()
    await expect(page.getByTestId('notification-email-code')).toHaveCount(0)
  })
})
