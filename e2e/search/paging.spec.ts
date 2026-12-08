import { expect, test, type Page } from '@playwright/test'

/**
 * Regressions from 7 Dec 2026:
 * - a refresh on /search?page=6 showed only that page (8 of 58) and no more;
 * - the search map was blank ("API KEY REQUIRED" from Carto);
 * - wide screens had no way to hide the map.
 */

const TOTAL = 18
const PAGE_SIZE = 10

function listingFixture(index: number) {
  return {
    id: `paging-listing-${index}`,
    slug: `paging-${index}`,
    title: `Paging predmet ${index}`,
    thumbnail_url: null,
    price_1_day_minor: 50000 + index * 1000,
    rating_avg: null,
    rating_count: 0,
    distance_m: null,
    municipality: 'Beograd',
    approx_latitude: 44.8 + index * 0.003,
    approx_longitude: 20.45 + index * 0.003,
    is_favorite: false,
    is_own: false,
    owner: { id: 'owner-1', display_name: 'Ana', is_verified: true },
  }
}

const ALL = Array.from({ length: TOTAL }, (_, index) => listingFixture(index + 1))

async function mockSearch(page: Page) {
  const requestedPages: number[] = []

  await page.route('**/api/v1/listings/search/pins**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: ALL.map((item) => ({
          id: item.id,
          slug: item.slug,
          title: item.title,
          price_1_day_minor: item.price_1_day_minor,
          approx_latitude: item.approx_latitude,
          approx_longitude: item.approx_longitude,
          city: item.municipality,
        })),
        meta: { total: TOTAL, truncated: false },
      }),
    })
  )

  await page.route('**/api/v1/listings/search?**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/pins')) return route.fallback()
    const pageNumber = Number(url.searchParams.get('page') ?? '1')
    requestedPages.push(pageNumber)
    const start = (pageNumber - 1) * PAGE_SIZE
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: ALL.slice(start, start + PAGE_SIZE),
        meta: {
          page: pageNumber,
          limit: PAGE_SIZE,
          total: TOTAL,
          total_pages: Math.ceil(TOTAL / PAGE_SIZE),
          search_center: { lat: null, lng: null, source: 'none' },
          applied_filters: {},
        },
      }),
    })
  })

  return requestedPages
}

test.describe('search paging', () => {
  test('a stale ?page= starts from the first page and drops the parameter', async ({ page }) => {
    const requestedPages = await mockSearch(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/search?page=2')

    const results = page.getByTestId('search-results')
    await expect(results.getByText('Paging predmet 1', { exact: true })).toBeVisible()
    await expect(page).not.toHaveURL(/page=/)
    expect(requestedPages[0]).toBe(1)
  })

  test('infinite scroll loads every result without writing page to the URL', async ({ page }) => {
    await mockSearch(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/search')

    const cards = page.getByTestId('search-results').locator('article')
    await expect(cards).toHaveCount(PAGE_SIZE)

    await expect(async () => {
      await page.mouse.wheel(0, 4000)
      await expect(cards).toHaveCount(TOTAL, { timeout: 1000 })
    }).toPass({ timeout: 15_000 })

    await expect(page.getByTestId('search-load-more')).toHaveCount(0)
    await expect(page).not.toHaveURL(/page=/)

    // A refresh shows the start of the list again, not the tail.
    await page.reload()
    await expect(cards.first()).toContainText('Paging predmet 1')
  })
})

test.describe('search map', () => {
  test('draws tiles from a provider that needs no API key', async ({ page }) => {
    const tileHosts = new Set<string>()
    page.on('request', (request) => {
      if (request.resourceType() === 'image' && /\/\d+\/\d+\/\d+.*\.png/.test(request.url())) {
        tileHosts.add(new URL(request.url()).host)
      }
    })

    await mockSearch(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/search')

    await expect(page.getByTestId('search-map-aside')).toBeVisible()
    await expect(page.locator('.leaflet-tile-loaded').first()).toBeVisible()
    expect([...tileHosts].some((host) => host.includes('cartocdn'))).toBe(false)
    expect([...tileHosts].some((host) => host.includes('openstreetmap'))).toBe(true)
  })

  test('wide screens can switch to the list alone and back', async ({ page }) => {
    await mockSearch(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/search')

    await expect(page.getByTestId('search-map-aside')).toBeVisible()
    await page.getByRole('button', { name: 'Lista', exact: true }).first().click()
    await expect(page.getByTestId('search-map-aside')).toHaveCount(0)

    const panel = await page.getByTestId('search-list-panel').boundingBox()
    expect(panel!.width).toBeGreaterThan(1200)

    await page.getByRole('button', { name: 'Lista i mapa' }).click()
    await expect(page.getByTestId('search-map-aside')).toBeVisible()
  })

  test('the phone map frames the pins when it opens', async ({ page }) => {
    await mockSearch(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/search?map=true')

    const markers = page.locator('.snd-marker')
    await expect(markers.first()).toBeVisible()
    const box = await markers.first().boundingBox()
    expect(box).toBeTruthy()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x).toBeLessThan(390)
    expect(box!.y).toBeGreaterThanOrEqual(0)
    expect(box!.y).toBeLessThan(844)
  })
})
