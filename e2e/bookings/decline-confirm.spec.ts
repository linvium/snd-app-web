import { expect, test } from '@playwright/test'

import { MOCK_THREAD_ID, mockConversation, mockThread } from '../helpers/thread-mock'

/**
 * "Odbij" used to decline the request on the first click, with no way back and
 * no word to the renter. It now asks first and can carry a short note.
 */

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'verified', 'Signed-in account')
})

test('declining asks for confirmation and sends the optional note', async ({ page }) => {
  const patches = await mockThread(page, mockConversation('owner'))
  await page.goto(`/profile/requests/${MOCK_THREAD_ID}`)

  await page.getByTestId('request-card-decline').click()
  await expect(page.getByTestId('request-decline-panel')).toBeVisible()
  await expect(page.getByText('Odbiti zahtev?')).toBeVisible()
  expect(patches).toHaveLength(0)

  await page.getByTestId('request-decline-reason').fill('Taj vikend je zauzet.')
  await page.getByTestId('request-decline-confirm').click()

  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toMatchObject({ action: 'decline', reason: 'Taj vikend je zauzet.' })
})

test('"Nazad" leaves the request untouched', async ({ page }) => {
  const patches = await mockThread(page, mockConversation('owner'))
  await page.goto(`/profile/requests/${MOCK_THREAD_ID}`)

  await page.getByTestId('request-card-decline').click()
  await page.getByTestId('request-review-dialog').getByRole('button', { name: 'Nazad', exact: true }).click()
  await expect(page.getByTestId('request-accept')).toBeVisible()
  expect(patches).toHaveLength(0)
})

test('the note is limited to 500 characters', async ({ page }) => {
  await mockThread(page, mockConversation('owner'))
  await page.goto(`/profile/requests/${MOCK_THREAD_ID}`)

  await page.getByTestId('request-card-decline').click()
  await page.getByTestId('request-decline-reason').fill('x'.repeat(600))
  await expect(page.getByTestId('request-decline-reason')).toHaveValue('x'.repeat(500))
  await expect(page.getByText('500/500')).toBeVisible()
})
