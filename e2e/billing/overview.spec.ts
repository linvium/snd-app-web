import { expect, test } from '@playwright/test'

test.describe('billing overview', () => {
  test('shows the credits and the packs to buy, and no subscription', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/profile/billing')

    await expect(page.getByTestId('billing-overview')).toBeVisible()
    await expect(page.getByTestId('billing-credit-balance')).toBeVisible()
    await expect(page.getByTestId('credit-pack-card')).toHaveCount(4)
    await expect(page.getByTestId('billing-subscription')).toHaveCount(0)
    await expect(page.getByTestId('plan-card')).toHaveCount(0)

    await expect(
      page.getByRole('navigation', { name: 'Profil meni' }).getByRole('link', { name: 'Krediti' })
    ).toHaveAttribute('aria-current', 'page')
  })
})

test.describe('credit history', () => {
  test('sits below the packs and shows at most five movements', async ({ page }) => {
    await page.goto('/profile/billing')
    const history = page.getByTestId('billing-history')
    if ((await history.count()) === 0) {
      test.skip(true, 'No credit movements yet: npm run test:e2e:seed')
    }

    const packsBox = await page.getByTestId('pricing-packs').boundingBox()
    const historyBox = await history.boundingBox()
    expect(historyBox!.y).toBeGreaterThan(packsBox!.y)
    expect(await page.getByTestId('billing-history-row').count()).toBeLessThanOrEqual(5)
  })
})
