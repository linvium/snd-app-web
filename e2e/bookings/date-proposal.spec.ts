import { expect, test } from '@playwright/test'

import { MOCK_THREAD_ID, mockConversation, mockThread } from '../helpers/thread-mock'

/**
 * "Predloži druge datume" used to overwrite the request's dates silently.
 * The proposal now waits for the renter, and each side sees whose turn it is.
 */

const PROPOSAL = { proposed_start_date: '2099-12-29', proposed_end_date: '2099-12-30' }

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'verified', 'Signed-in account')
})

test('the renter can accept the owner proposal', async ({ page }) => {
  const patches = await mockThread(page, mockConversation('renter', PROPOSAL))
  await page.goto(`/profile/requests/${MOCK_THREAD_ID}`)

  await expect(page.getByText(/Vlasnik predlaže druge datume/)).toBeVisible()
  await expect(page.getByTestId('request-card-proposal')).toContainText('Predlog vlasnika')
  await page.getByTestId('proposal-accept').click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toMatchObject({ action: 'accept_proposal' })
})

test('the renter can turn the proposal down', async ({ page }) => {
  const patches = await mockThread(page, mockConversation('renter', PROPOSAL))
  await page.goto(`/profile/requests/${MOCK_THREAD_ID}`)

  await page.getByTestId('proposal-decline').click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toMatchObject({ action: 'decline_proposal' })
})

test('the owner waits: no accept button, no "waiting for you" banner', async ({ page }) => {
  await mockThread(page, mockConversation('owner', PROPOSAL))
  await page.goto(`/profile/requests/${MOCK_THREAD_ID}`)

  await expect(page.getByText(/Čeka se odgovor zakupca/)).toBeVisible()
  await expect(page.getByTestId('request-card-proposal')).toContainText('Tvoj predlog')
  await expect(page.getByTestId('request-card-accept')).toHaveCount(0)
  await expect(page.getByTestId('pending-request-banner')).toHaveCount(0)
  await expect(page.getByTestId('request-card-decline')).toBeVisible()
})

test('without a proposal the owner still sees the usual answer buttons', async ({ page }) => {
  await mockThread(page, mockConversation('owner'))
  await page.goto(`/profile/requests/${MOCK_THREAD_ID}`)

  await expect(page.getByTestId('pending-request-banner')).toBeVisible()
  await expect(page.getByTestId('request-card-accept')).toBeVisible()
})
