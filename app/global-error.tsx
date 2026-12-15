'use client'

import { useEffect } from 'react'

import './globals.css'

/**
 * Last resort, when the root layout itself fails. It replaces the whole
 * document, so it brings its own <html> and keeps to plain markup: none of the
 * providers the rest of the app relies on are running here.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[app] root layout error', error)
  }, [error])

  return (
    <html lang="sr-Latn-RS">
      <body className="font-sans antialiased">
        <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-6 text-center">
          <div className="w-full max-w-[440px] rounded-xl bg-card px-8 py-10 shadow-md">
            <h1 className="mb-3 text-[28px] leading-tight font-normal text-foreground">
              Nešto je krenulo naopako
            </h1>
            <p className="mb-7 text-[15px] leading-[1.55] text-muted-foreground">
              Aplikacija trenutno ne može da se učita. Pokušaj ponovo za nekoliko trenutaka.
            </p>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => reset()}
                className="h-12 rounded-lg bg-brand-500 px-4 text-[15px] font-semibold text-white"
              >
                Pokušaj ponovo
              </button>
              {/* A plain link on purpose: a full reload is what clears a broken root. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="h-12 rounded-lg border border-border px-4 leading-[48px] text-[15px] font-semibold text-foreground">
                Idi na početnu
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  )
}
