import type { MetadataRoute } from 'next'

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')

/**
 * Crawlers get the public catalogue - home, search, listings, help, legal -
 * and stay out of account screens, the API and the auth and KYC flows, which
 * are either private or only redirect to the login page.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/auth/',
          '/kyc/',
          '/profile',
          '/messages',
          '/bookings',
          '/omiljeni',
          '/listings/new',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  }
}
