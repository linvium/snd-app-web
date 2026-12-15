import { expect, test } from '@playwright/test'

/**
 * Supabase answered every /recover with a 500 (SMTP "535 Authentication
 * Failed") and the page still sent people on to type a code that never came.
 */
test.describe('forgot password', () => {
  test('stays on the form and says so when the email cannot be sent', async ({ page }) => {
    await page.route('**/auth/v1/recover*', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 500, error_code: 'unexpected_failure', msg: 'Error sending recovery email' }),
      })
    )

    await page.goto('/auth/forgot-password')
    await page.getByLabel('Email').fill('neko@primer.rs')
    await page.getByRole('button', { name: 'Pošalji kod' }).click()

    await expect(page.getByRole('alert')).toContainText('Trenutno ne možemo da pošaljemo email')
    await expect(page).toHaveURL(/\/auth\/forgot-password/)
  })

  test('explains a rate limit separately', async ({ page }) => {
    await page.route('**/auth/v1/recover*', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ code: 429, error_code: 'over_email_send_rate_limit', msg: 'For security purposes, you can only request this after 60 seconds.' }),
      })
    )

    await page.goto('/auth/forgot-password')
    await page.getByLabel('Email').fill('neko@primer.rs')
    await page.getByRole('button', { name: 'Pošalji kod' }).click()

    await expect(page.getByRole('alert')).toContainText('Previše pokušaja')
  })

  test('moves on to the code screen when the email went out', async ({ page }) => {
    await page.route('**/auth/v1/recover*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    )

    await page.goto('/auth/forgot-password')
    await page.getByLabel('Email').fill('Neko@Primer.rs')
    await page.getByRole('button', { name: 'Pošalji kod' }).click()

    await expect(page).toHaveURL(/\/auth\/verify\?identifier=neko%40primer\.rs&channel=email&type=reset/)
  })
})
