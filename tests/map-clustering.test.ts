import { describe, expect, it } from 'vitest'

import {
  boundsOf,
  buildMapEntries,
  clusterByCity,
  clusterModeForZoom,
  clusterSize,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  SEARCH_MAP_TILE_ATTRIBUTION,
  SEARCH_MAP_TILE_URL,
} from '@/lib/search/map.clustering'
import type { MapPin } from '@/types/search'

let counter = 0
function pin(lat: number, lng: number, city: string): MapPin {
  counter += 1
  return {
    id: `pin-${counter}`,
    slug: `oglas-${counter}`,
    title: `Oglas ${counter}`,
    price_1_day_minor: 80000,
    approx_latitude: lat,
    approx_longitude: lng,
    city,
  }
}

// Fifteen scattered around Belgrade and two around Novi Sad — the fixture from
// the doc 03 §9.5 acceptance criteria.
const belgrade = Array.from({ length: 15 }, (_, index) =>
  pin(44.8 + index * 0.004, 20.45 + index * 0.004, 'Beograd')
)
const noviSad = Array.from({ length: 2 }, (_, index) =>
  pin(45.26 + index * 0.004, 19.83 + index * 0.004, 'Novi Sad')
)

describe('clusterModeForZoom', () => {
  // doc 03 §9.2
  it('groups by city while zoomed out', () => {
    expect(clusterModeForZoom(6)).toBe('city')
    expect(clusterModeForZoom(11)).toBe('city')
  })

  it('groups by proximity in the middle band', () => {
    expect(clusterModeForZoom(12)).toBe('proximity')
    expect(clusterModeForZoom(14)).toBe('proximity')
  })

  it('stops clustering once individual pins are meaningful', () => {
    expect(clusterModeForZoom(15)).toBe('none')
    expect(clusterModeForZoom(MAP_MAX_ZOOM)).toBe('none')
  })
})

describe('clusterSize', () => {
  // doc 03 §9.2 — 1–9 → 32, 10–49 → 40, 50+ → 48.
  it('grows the circle with the count', () => {
    expect(clusterSize(1)).toBe(32)
    expect(clusterSize(9)).toBe(32)
    expect(clusterSize(10)).toBe(40)
    expect(clusterSize(49)).toBe(40)
    expect(clusterSize(50)).toBe(48)
    expect(clusterSize(500)).toBe(48)
  })
})

describe('clusterByCity', () => {
  it('shows one circle per city with its count', () => {
    const clusters = clusterByCity([...belgrade, ...noviSad])
    expect(clusters).toHaveLength(2)

    const counts = clusters
      .filter((entry) => entry.kind === 'cluster')
      .map((entry) => ({ label: entry.label, count: entry.count }))

    expect(counts).toContainEqual({ label: 'Beograd', count: 15 })
    expect(counts).toContainEqual({ label: 'Novi Sad', count: 2 })
  })

  it('groups Cyrillic and latinica names of the same city', () => {
    const mixed = [pin(44.8, 20.45, 'Београд'), pin(44.81, 20.46, 'Beograd')]
    const [cluster] = clusterByCity(mixed)
    if (cluster.kind !== 'cluster') throw new Error('expected a cluster')
    expect(cluster.label).toBe('Beograd')
    expect(cluster.count).toBe(2)
  })

  it('places the circle at the centre of its members', () => {
    const [cluster] = clusterByCity(noviSad)
    if (cluster.kind !== 'cluster') throw new Error('expected a cluster')
    expect(cluster.lat).toBeCloseTo(45.262, 2)
  })

  it('flags a cluster whose members share one point, since zooming cannot split it', () => {
    const sameFlat = [pin(44.8, 20.45, 'Beograd'), pin(44.8, 20.45, 'Beograd')]
    const [cluster] = clusterByCity(sameFlat)
    if (cluster.kind !== 'cluster') throw new Error('expected a cluster')
    expect(cluster.isSinglePoint).toBe(true)
  })
})

describe('buildMapEntries', () => {
  it('draws two city circles at zoom 8', () => {
    const entries = buildMapEntries([...belgrade, ...noviSad], 8)
    expect(entries.every((entry) => entry.kind === 'cluster')).toBe(true)
    expect(entries).toHaveLength(2)
  })

  it('gives every listing its own pin at zoom 16', () => {
    const entries = buildMapEntries([...belgrade, ...noviSad], 16)
    expect(entries).toHaveLength(17)
    expect(entries.every((entry) => entry.kind === 'pin')).toBe(true)
  })

  it('splits the two cities apart in the proximity band', () => {
    const entries = buildMapEntries([...belgrade, ...noviSad], 13)
    // 75 km apart is far beyond 60 px at this zoom, so they never merge.
    expect(entries.length).toBeGreaterThanOrEqual(2)
    const total = entries.reduce(
      (sum, entry) => sum + (entry.kind === 'cluster' ? entry.count : 1),
      0
    )
    expect(total).toBe(17)
  })

  it('accounts for every pin at every zoom level', () => {
    for (let zoom = MAP_MIN_ZOOM; zoom <= MAP_MAX_ZOOM; zoom += 1) {
      const entries = buildMapEntries([...belgrade, ...noviSad], zoom)
      const total = entries.reduce(
        (sum, entry) => sum + (entry.kind === 'cluster' ? entry.count : 1),
        0
      )
      expect(total, `zoom ${zoom}`).toBe(17)
    }
  })
})

describe('boundsOf', () => {
  it('frames every pin', () => {
    const bounds = boundsOf([...belgrade, ...noviSad])
    expect(bounds).not.toBeNull()
    expect(bounds!.north).toBeCloseTo(45.264, 2)
    expect(bounds!.south).toBeCloseTo(44.8, 2)
    expect(bounds!.west).toBeCloseTo(19.83, 2)
    expect(bounds!.east).toBeCloseTo(20.506, 2)
  })

  it('returns nothing when there is nothing to frame', () => {
    expect(boundsOf([])).toBeNull()
  })
})

describe('search map tiles', () => {
  // Carto's keyless basemaps started answering "API KEY REQUIRED" (Dec 2026)
  // and the search map went blank; OSM tiles need no key.
  it('uses OpenStreetMap tiles, which need no API key', () => {
    expect(SEARCH_MAP_TILE_URL).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png')
    expect(SEARCH_MAP_TILE_URL).not.toContain('cartocdn')
    expect(SEARCH_MAP_TILE_ATTRIBUTION).toContain('OpenStreetMap')
  })
})


describe('mergeOverlappingClusters', () => {
  const pin = (id: string, lat: number, lng: number, city: string) =>
    ({ id, approx_latitude: lat, approx_longitude: lng, city }) as unknown as import('@/types/search').MapPin

  it('merges neighbouring municipalities that would overlap when zoomed out', async () => {
    const { buildMapEntries } = await import('@/lib/search/map.clustering')
    const pins = [
      pin('a', 44.80, 20.47, 'Vračar'),
      pin('b', 44.81, 20.46, 'Vračar'),
      pin('c', 44.82, 20.45, 'Stari grad'),
      pin('d', 44.81, 20.40, 'Novi Beograd'),
      pin('e', 43.32, 21.90, 'Niš'),
    ]
    const entries = buildMapEntries(pins, 7)
    expect(entries).toHaveLength(2)
    const belgrade = entries.find((e) => e.kind === 'cluster' && e.count === 4)
    expect(belgrade).toBeDefined()
    expect(belgrade && belgrade.kind === 'cluster' ? belgrade.label : null).toBe('Vračar')
  })

  it('keeps clusters apart once there is room on screen', async () => {
    const { buildMapEntries } = await import('@/lib/search/map.clustering')
    const pins = [pin('a', 44.80, 20.47, 'Vračar'), pin('c', 44.82, 20.40, 'Novi Beograd')]
    expect(buildMapEntries(pins, 11)).toHaveLength(2)
  })

  it('never loses a listing when merging', async () => {
    const { mergeOverlappingClusters, clusterByCity } = await import('@/lib/search/map.clustering')
    const pins = Array.from({ length: 30 }, (_, i) => pin(String(i), 44.8 + i * 0.001, 20.4, `M${i % 7}`))
    const merged = mergeOverlappingClusters(clusterByCity(pins), 6)
    const total = merged.reduce((sum, e) => sum + (e.kind === 'cluster' ? e.count : 1), 0)
    expect(total).toBe(30)
  })
})
