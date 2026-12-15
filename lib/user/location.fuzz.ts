const METERS_PER_DEGREE_LAT = 111_320

export const FUZZ_MIN_METERS = 200
export const FUZZ_MAX_METERS = 500

/**
 * The public point of a location: 200–500 m from the real address in a random
 * direction, computed once on save.
 *
 * A degree of longitude shrinks with cos(latitude) - about 78.7 km at 45° N
 * against 111.3 km for latitude. Applying the same degree offset to both
 * axes (as before) put some points only ~140 m from the house in Serbia.
 */
export function fuzzCoordinates(
  lat: number,
  lng: number,
  random: () => number = Math.random
): { approxLat: number; approxLng: number } {
  const angle = random() * 2 * Math.PI
  const meters = FUZZ_MIN_METERS + random() * (FUZZ_MAX_METERS - FUZZ_MIN_METERS)
  const metersPerDegreeLng = METERS_PER_DEGREE_LAT * Math.cos((lat * Math.PI) / 180)
  return {
    approxLat: lat + (meters * Math.cos(angle)) / METERS_PER_DEGREE_LAT,
    approxLng: lng + (meters * Math.sin(angle)) / metersPerDegreeLng,
  }
}

/** Why a location cannot be deleted while listings still hand over from it. */
export function locationInUseMessage(titles: string[]): string {
  const unique = [...new Set(titles)]
  const shown = unique.slice(0, 2).map((title) => `„${title}"`).join(', ')
  const more = unique.length > 2 ? ` i još ${unique.length - 2}` : ''
  return unique.length === 1
    ? `Ovu lokaciju koristi oglas ${shown}. Prvo mu promeni mesto preuzimanja.`
    : `Ovu lokaciju koriste oglasi ${shown}${more}. Prvo im promeni mesto preuzimanja.`
}
