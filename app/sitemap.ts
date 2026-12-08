import type { MetadataRoute } from 'next'

import { listingCanonicalUrl } from '@/lib/listings/listings.seo'
import { pagePath } from '@/lib/pages/pages.paths'
import { loadAllPageSlugs } from '@/lib/pages/pages.server'
import { createPublicClient } from '@/lib/supabase/public'

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')

/** Google reads at most 50,000 URLs per sitemap file. */
const MAX_LISTINGS = 45000

interface SitemapListingRow {
  slug: string | null
  updated_at: string | null
  published_at: string | null
}

/**
 * Every bookable listing. The anon client sees exactly the published,
 * not-deleted rows a logged-out visitor sees, so nothing private can leak in.
 * A failed read drops the listings, never the whole sitemap.
 */
async function loadListingEntries(): Promise<MetadataRoute.Sitemap> {
  const { data, error } = await createPublicClient()
    .from('listings')
    .select('slug, updated_at, published_at')
    .eq('status', 'published')
    .is('deleted_at', null)
    .not('slug', 'is', null)
    .order('published_at', { ascending: false })
    .limit(MAX_LISTINGS)

  if (error) {
    console.error('[sitemap] listings failed', error)
    return []
  }

  return ((data ?? []) as SitemapListingRow[])
    .filter((row): row is SitemapListingRow & { slug: string } => Boolean(row.slug))
    .map((row) => ({
      url: listingCanonicalUrl(row.slug, siteUrl),
      lastModified: new Date(row.updated_at ?? row.published_at ?? Date.now()),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))
}

export const revalidate = 3600

/**
 * Listings, help and legal pages, listed for crawlers.
 *
 * They are reached through a sheet almost everywhere in the app, which leaves
 * no URL for a crawler to follow — the sitemap is what keeps them findable.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [pages, listings] = await Promise.all([
    loadAllPageSlugs(createPublicClient()),
    loadListingEntries(),
  ])

  return [
    { url: `${siteUrl}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${siteUrl}/search`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${siteUrl}/categories`, changeFrequency: 'weekly', priority: 0.7 },
    ...listings,
    { url: `${siteUrl}/support`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${siteUrl}/pricing`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${siteUrl}/legal`, changeFrequency: 'yearly', priority: 0.3 },
    ...pages.map((page) => ({
      url: `${siteUrl}${pagePath(page.category, page.slug)}`,
      lastModified: new Date(page.published_at),
      changeFrequency: 'monthly' as const,
      priority: page.category === 'support' ? 0.6 : 0.3,
    })),
  ]
}
