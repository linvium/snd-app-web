/**
 * Suggests a category from a listing title while the owner types it.
 *
 * The old route looked for the whole title inside a category name, so a real
 * title ("IMT 539 sa kabinom", "Bušilica Bosch GSB") never matched and nearly
 * every listing was offered "Ostalo". This matches word by word on a shared
 * stem (traktor ~ traktori, bušilica ~ bušilice) and adds the everyday words
 * people use for each category (bager, golf, šator...).
 */

export interface SuggestableCategory {
  id: string
  slug: string
  name: string
  full_path: string | null
}

/** Lowercase latinica without diacritics; Cyrillic is not expected in titles. */
export function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/š/g, 's')
    .replace(/đ/g, 'dj')
    .replace(/č/g, 'c')
    .replace(/ć/g, 'c')
    .replace(/ž/g, 'z')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const STOP_WORDS = new Set([
  'sa', 'za', 'od', 'do', 'na', 'iz', 'ili', 'bez', 'novo', 'nov', 'nova', 'novi',
  'iznajmljivanje', 'izdajem', 'iznajmljujem', 'najam', 'dan', 'dana', 'komplet',
  'set', 'oprema', 'opremom', 'masina', 'masine', 'aparat',
])

function tokens(value: string): string[] {
  return normalizeForMatch(value)
    .split(' ')
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word) && !/^\d+$/.test(word))
}

/**
 * Everyday words per category slug. Kept to words a person would put in a
 * title; brand names only where the brand is the product (Golf, Vespa...).
 */
export const CATEGORY_KEYWORDS: Record<string, string[]> = {
  busilice: ['busilica', 'odvijac', 'akumulatorska', 'hilti', 'udarna', 'stemarica', 'bosch', 'makita', 'dewalt'],
  brusilice: ['brusilica', 'flex', 'testera', 'cirkular', 'ubodna', 'lancana', 'motorna', 'rende'],
  'merni-alat': ['laser', 'libela', 'nivelir', 'metar', 'daljinomer'],
  'skele-i-merdevine': ['skela', 'merdevine', 'lestve', 'ljestve'],
  'rucni-alat': ['kljuc', 'kleste', 'cekic', 'gedora', 'garnitura'],
  kosacice: ['kosacica', 'trimer', 'trimeri', 'flaks', 'motorni'],
  motokultivatori: ['motokultivator', 'freza', 'kultivator'],
  rostilji: ['rostilj', 'gril', 'rostiljska', 'raznja'],
  bazeni: ['bazen', 'dzakuzi'],
  kolica: ['kolica', 'nosiljka', 'kisobran'],
  'auto-sedista': ['autosediste', 'sediste', 'jaje', 'isofix'],
  igracke: ['igracka', 'krevetac', 'hranilica', 'ogradica', 'ljuljaska'],
  'satre-stolovi-stolice': ['satra', 'sto', 'stolovi', 'stolica', 'stolice', 'tenda', 'pivski'],
  rasveta: ['rasveta', 'reflektor', 'dimna', 'svetla', 'lampa'],
  dekoracija: ['dekoracija', 'balon', 'luk', 'cvece'],
  dron: ['dron', 'dji', 'mavic'],
  'foto-i-video': ['kamera', 'fotoaparat', 'objektiv', 'canon', 'nikon', 'sony', 'gopro', 'stativ', 'gimbal'],
  projektori: ['projektor', 'platno', 'beamer'],
  zvuk: ['zvucnik', 'razglas', 'ozvucenje', 'mikrofon', 'mikseta', 'jbl'],
  racunari: ['laptop', 'racunar', 'tablet', 'monitor', 'ipad', 'macbook'],
  'gradevinske-masine': ['bager', 'utovarivac', 'rovokopac', 'minibager', 'kiper', 'valjak', 'dizalica', 'viljuskar', 'caterpillar', 'bobcat', 'jcb'],
  mesalice: ['mesalica', 'betonjerka', 'beton'],
  'vibro-ploce': ['vibro', 'nabijac', 'zabijac'],
  agregati: ['agregat', 'kompresor', 'generator', 'karcher', 'perac'],
  satori: ['sator'],
  'vrece-za-spavanje': ['vreca', 'podloga', 'dusek'],
  'oprema-za-kuvanje': ['resou', 'kuvalo', 'plinska', 'kamping'],
  ranci: ['ranac', 'ruksak'],
  usisivaci: ['usisivac', 'parni', 'cistac', 'perac'],
  'masine-za-sivenje': ['sivenje', 'singer', 'overlok'],
  'kuhinjski-aparati': ['mikser', 'blender', 'friteza', 'aparat', 'kafe', 'pekac', 'ringla'],
  gitare: ['gitara', 'pojacalo', 'bas', 'fender', 'gibson', 'ukulele'],
  klavijature: ['klavijatura', 'klavir', 'sintisajzer', 'yamaha'],
  bubnjevi: ['bubanj', 'bubnjevi', 'cinele', 'kahon'],
  'studijska-oprema': ['studijski', 'interfejs', 'slusalice', 'monitori', 'mikrofon', 'kartica', 'focusrite', 'scarlett', 'rode'],
  'svecana-odeca': ['odelo', 'haljina', 'smoking', 'vencanica'],
  kostimi: ['kostim', 'maska', 'karneval'],
  'skijaska-odeca': ['skijaska', 'jakna', 'pantalone', 'kaciga'],
  bicikli: ['bicikl', 'bajs', 'mtb', 'ebike'],
  'skije-i-snoubord': ['skije', 'snoubord', 'pancerice', 'snowboard'],
  'vodeni-sportovi': ['kajak', 'sup', 'daska', 'kanu', 'camac', 'ronjenje', 'neopren'],
  fitnes: ['traka', 'tegovi', 'bucice', 'sobni', 'orbitrek', 'klupa'],
  automobili: ['auto', 'automobil', 'golf', 'passat', 'skoda', 'fiat', 'opel', 'audi', 'bmw', 'mercedes', 'toyota', 'renault', 'peugeot', 'limuzina', 'karavan'],
  'kombi-i-dostavna-vozila': ['kombi', 'dostavno', 'dostavni', 'furgon', 'trafic', 'transit', 'sprinter', 'ducato', 'kamion', 'kamionet'],
  'motocikli-i-skuteri': ['motor', 'motocikl', 'skuter', 'vespa', 'moped'],
  kamperi: ['kamper', 'kamp', 'karavan', 'autodom'],
  prikolice: ['prikolica', 'ceradom', 'platforma'],
  'krovni-nosaci': ['krovni', 'nosac', 'kutija', 'thule'],
  'auto-prikljucci': ['kuka', 'kuku', 'nosac', 'lanci', 'punjac', 'starter'],
  'elektricni-trotineti': ['trotinet', 'xiaomi', 'segway'],
  'traktori-i-poljoprivredne-masine': ['traktor', 'imt', 'tomo', 'vinkovic', 'kombajn', 'prskalica', 'plug', 'tanjirace', 'sejalica', 'malcer', 'kosilica'],
}

/** Two words share a stem when their first 4-5 letters agree. */
function sameStem(a: string, b: string): boolean {
  const length = Math.min(5, a.length, b.length)
  if (length < 4) return a === b
  return a.slice(0, length) === b.slice(0, length)
}

export function scoreCategory(title: string, category: SuggestableCategory): number {
  const titleWords = tokens(title)
  if (titleWords.length === 0) return 0

  const nameWords = tokens(category.name)
  const keywords = (CATEGORY_KEYWORDS[category.slug] ?? []).map(normalizeForMatch)

  let score = 0
  for (const word of titleWords) {
    if (keywords.some((keyword) => sameStem(word, keyword))) score += 2
    else if (nameWords.some((nameWord) => sameStem(word, nameWord))) score += 2
  }
  return score
}

/** Best one or two leaves for a title, best first; empty when nothing fits. */
export function suggestCategories<T extends SuggestableCategory>(
  title: string,
  leaves: T[],
  limit = 2
): T[] {
  return leaves
    .filter((leaf) => leaf.slug !== 'ostalo')
    .map((leaf, index) => ({ leaf, index, score: scoreCategory(title, leaf) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((item) => item.leaf)
}

/**
 * The "Predlažemo" chips: never the "Ostalo" fallback (it helps nobody), and
 * gone once the owner picked a different category by hand.
 */
export function visibleCategorySuggestions<T extends { id: string; slug: string }>(
  suggestions: T[],
  selectedId: string | null
): T[] {
  const useful = suggestions.filter((row) => row.slug !== 'ostalo').slice(0, 2)
  if (selectedId && !useful.some((row) => row.id === selectedId)) return []
  return useful
}

/**
 * Typing in the category picker: matches names without diacritics
 * ("busilica" finds "Bušilice") and the everyday words ("bager").
 */
export function categorySearchMatches<T extends SuggestableCategory>(query: string, leaves: T[]): T[] {
  const needle = normalizeForMatch(query)
  if (needle.length < 2) return []
  const byName = leaves.filter((leaf) =>
    normalizeForMatch(`${leaf.full_path ?? ''} ${leaf.name}`).includes(needle)
  )
  const byWords = suggestCategories(query, leaves, 5)
  const seen = new Set(byName.map((leaf) => leaf.id))
  return [...byName, ...byWords.filter((leaf) => !seen.has(leaf.id))]
}
