'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

import {
  parseSearchParamsFromUrl,
  sameSearchIgnoringPage,
  searchUrlQuery,
  withFilters,
} from '@/lib/search'
import type { SearchParams } from '@/types/search'

/**
 * The URL is the state (doc 03 §2). This hook is the only place that writes to
 * it, so the history rule lives in exactly one function:
 *
 *   filters → replaceState, paging → replaceState
 *
 * Infinite scroll must not push a history entry per page, or "back" would
 * walk through every chunk of ten. Filter typing still uses replaceState so
 * it does not step through every slider tick.
 */
export function useSearchUrlState() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // Reading straight from useSearchParams would miss our own replaceState
  // writes, since Next does not re-render for them. Local state is the source
  // of truth between navigations; the effect below re-syncs on real ones.
  // Paging is never read from the URL: infinite scroll keeps earlier pages in
  // memory only, so a refresh on `?page=6` used to show the last 8 results of
  // 58 and nothing above them. Every load starts at page 1.
  const fromUrl = useMemo(() => parseSearchParamsFromUrl(searchParams), [searchParams])
  const [params, setParams] = useState<SearchParams>(fromUrl)

  useEffect(() => {
    // Our own writes (e.g. opening the phone map) come back through here too;
    // if nothing but the in-memory page differs, keep the page we are on.
    setParams((current) => (sameSearchIgnoringPage(current, fromUrl) ? current : fromUrl))
  }, [fromUrl])

  // Old links and bookmarks may still carry `?page=N`; drop it from the bar.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('page')) return
    url.searchParams.delete('page')
    window.history.replaceState(window.history.state, '', url.pathname + url.search)
  }, [])

  const write = useCallback(
    (next: SearchParams, mode: 'replace' | 'push') => {
      setParams(next)

      // `page` stays out of the address for the same reason (see above).
      const query = searchUrlQuery(next)
      const url = query ? `${pathname}?${query}` : pathname

      if (mode === 'push') {
        window.history.pushState(null, '', url)
      } else {
        window.history.replaceState(null, '', url)
      }
    },
    [pathname]
  )

  /** Any filter change: rewrites the current history entry. */
  const updateFilters = useCallback(
    (changes: Partial<SearchParams>) => {
      write(withFilters(params, changes), 'replace')
    },
    [params, write]
  )

  /**
   * Page changes stay in memory and never touch the address: the URL would not
   * change anyway (page is left out of it), and a history write could make
   * Next re-sync the params and snap paging back to 1.
   */
  const goToPage = useCallback((page: number) => {
    setParams((current) => ({ ...current, page }))
  }, [])

  /** Replaces the whole search — what the mobile modal commits on "Pretraži". */
  const replaceAll = useCallback(
    (next: SearchParams) => {
      write({ ...next, page: 1 }, 'push')
    },
    [write]
  )

  // The browser's own back/forward must still be heard, since our
  // replaceState writes bypass Next's router.
  useEffect(() => {
    const onPopState = () => {
      setParams(parseSearchParamsFromUrl(new URLSearchParams(window.location.search)))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  return { params, updateFilters, goToPage, replaceAll }
}

/** Debounce for the price fields — 400 ms for typing, 0 for buttons (§12). */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    if (delayMs <= 0) {
      setDebounced(value)
      return
    }
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}
