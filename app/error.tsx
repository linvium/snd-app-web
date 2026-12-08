'use client'

import { useEffect } from 'react'
import Link from 'next/link'

import Logo from '@/components/ui/Logo'
import { Button } from '@/components/ui/button'

/**
 * Any page that throws while rendering lands here instead of Next's English
 * "Application error" screen. The reader gets a retry and a way home; the
 * error itself goes to the console (and to whatever collects it there).
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[app] unhandled error', error)
  }, [error])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-6 text-center">
      <Link href="/" className="mb-8" aria-label="SND početna">
        <Logo size="md" />
      </Link>

      <div className="w-full max-w-[440px] rounded-xl bg-card px-8 py-10 shadow-md">
        <p className="mb-2 text-sm font-semibold tracking-[0.06em] text-brand-500 uppercase">
          Greška
        </p>

        <h1 className="mb-3 text-[28px] leading-tight font-normal tracking-[-0.02em] text-foreground">
          Nešto je krenulo naopako
        </h1>

        <p className="mb-7 text-[15px] leading-[1.55] text-muted-foreground">
          Stranica nije mogla da se učita. Pokušaj ponovo, a ako se ponovi, vrati se na početnu.
        </p>

        <div className="flex flex-col gap-3">
          <Button fullWidth size="lg" onClick={() => reset()}>
            Pokušaj ponovo
          </Button>
          <Link href="/">
            <Button fullWidth variant="secondary">
              Idi na početnu
            </Button>
          </Link>
        </div>

        {error.digest ? (
          <p className="mt-6 text-xs text-muted-foreground">Kod greške: {error.digest}</p>
        ) : null}
      </div>
    </div>
  )
}
