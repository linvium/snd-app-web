/**
 * Public names are "Ime P." — first name plus last-name initial. The
 * public_owner_profiles view builds them without the dot ("Office M"), while
 * the inbox already writes "Office M.", so the same person looked different on
 * the listing page and in messages. Add the dot to a trailing single initial.
 */
export function withInitialDot(name: string): string {
  const trimmed = name.trim()
  return /\s\p{L}$/u.test(trimmed) ? `${trimmed}.` : trimmed
}
