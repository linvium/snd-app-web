import { describe, expect, it } from 'vitest'

import {
  CATEGORY_KEYWORDS,
  categorySearchMatches,
  visibleCategorySuggestions,
  normalizeForMatch,
  suggestCategories,
  type SuggestableCategory,
} from '@/lib/categories/categories.suggest'

const LEAVES: Array<[string, string]> = [
  ['busilice', 'Bušilice i odvijači'], ['brusilice', 'Brusilice i testere'], ['merni-alat', 'Merni alat'],
  ['skele-i-merdevine', 'Skele i merdevine'], ['rucni-alat', 'Ručni alat'], ['kosacice', 'Kosačice i trimeri'],
  ['motokultivatori', 'Motokultivatori'], ['rostilji', 'Roštilji'], ['bazeni', 'Bazeni i oprema'],
  ['kolica', 'Kolica i nosiljke'], ['auto-sedista', 'Auto sedišta'], ['igracke', 'Igračke i mobilijar'],
  ['satre-stolovi-stolice', 'Šatre, stolovi i stolice'], ['rasveta', 'Rasveta i efekti'], ['dekoracija', 'Dekoracija'],
  ['dron', 'Dronovi'], ['foto-i-video', 'Foto i video oprema'], ['projektori', 'Projektori i platna'],
  ['zvuk', 'Zvučnici i ozvučenje'], ['racunari', 'Računari i tableti'],
  ['gradevinske-masine', 'Građevinske mašine (bageri, utovarivači)'], ['mesalice', 'Mešalice za beton'],
  ['vibro-ploce', 'Vibro ploče i nabijači'], ['agregati', 'Agregati i kompresori'], ['satori', 'Šatori'],
  ['vrece-za-spavanje', 'Vreće za spavanje'], ['oprema-za-kuvanje', 'Rešoi i oprema za kuvanje'], ['ranci', 'Rančevi'],
  ['usisivaci', 'Usisivači i parni čistači'], ['masine-za-sivenje', 'Mašine za šivenje'],
  ['kuhinjski-aparati', 'Kuhinjski aparati'], ['gitare', 'Gitare i pojačala'], ['klavijature', 'Klavijature'],
  ['bubnjevi', 'Bubnjevi i perkusije'], ['studijska-oprema', 'Studijska oprema'], ['svecana-odeca', 'Svečana odeća'],
  ['kostimi', 'Kostimi'], ['skijaska-odeca', 'Skijaška odeća'], ['bicikli', 'Bicikli'],
  ['skije-i-snoubord', 'Skije i snoubord'], ['vodeni-sportovi', 'Oprema za vodene sportove'], ['fitnes', 'Fitnes oprema'],
  ['automobili', 'Automobili'], ['kombi-i-dostavna-vozila', 'Kombi i dostavna vozila'],
  ['motocikli-i-skuteri', 'Motocikli i skuteri'], ['kamperi', 'Kamperi i kamp prikolice'], ['prikolice', 'Prikolice'],
  ['krovni-nosaci', 'Krovni nosači i kutije'], ['auto-prikljucci', 'Auto priključci'],
  ['elektricni-trotineti', 'Električni trotineti'], ['traktori-i-poljoprivredne-masine', 'Traktori i poljoprivredne mašine'],
  ['ostalo', 'Ostalo'],
]

const categories: SuggestableCategory[] = LEAVES.map(([slug, name]) => ({ id: slug, slug, name, full_path: null }))

/** Real titles from the database, with the category they belong in. */
const REAL_TITLES: Array<[string, string]> = [
  ['Agregat 3 kW sa produžnim kablom', 'agregati'],
  ['Akumulatorski odvijač Makita DDF484', 'busilice'],
  ['Akustična gitara Yamaha F310', 'gitare'],
  ['Aluminijumske merdevine 3 m', 'skele-i-merdevine'],
  ['Auto prikolica 750 kg sa ceradom', 'prikolice'],
  ['Auto sedište Britax 9-36 kg', 'auto-sedista'],
  ['Brdski bicikl Scott Aspect 950', 'bicikli'],
  ['Busilica Bosh R200', 'busilice'],
  ['Canon EOS R6 sa 24-105 objektivom', 'foto-i-video'],
  ['Caterpillar', 'gradevinske-masine'],
  ['Dečija kolica Cybex Balios S', 'kolica'],
  ['Dekoracija za venčanje sa lučnim ramom', 'dekoracija'],
  ['Dron DJI Mini 4 Pro', 'dron'],
  ['Električna gitara Fender sa pojačalom', 'gitare'],
  ['Električni bubnjevi Roland TD-1', 'bubnjevi'],
  ['IMT 539 sa kabinom', 'traktori-i-poljoprivredne-masine'],
  ['Klavijatura Yamaha P-125 sa stalkom', 'klavijature'],
  ['Kosačica Husqvarna, samohodna', 'kosacice'],
  ['Kostim Deda Mraza sa dodacima', 'kostimi'],
  ['Krovna kutija Thule 420 l', 'krovni-nosaci'],
  ['Kuhinjski robot KitchenAid', 'kuhinjski-aparati'],
  ['Lagani šator za dvoje MSR', 'satori'],
  ['Laserski nivelir Bosch sa stativom', 'merni-alat'],
  ['MacBook Pro 14 M3 za montažu', 'racunari'],
  ['Mešalica za beton 140 l', 'mesalice'],
  ['Mikrofon Rode NT1-A sa stalkom', 'studijska-oprema'],
  ['Montažni bazen 3 m sa pumpom', 'bazeni'],
  ['Motokultivator Honda sa freze', 'motokultivatori'],
  ['Muško svečano odelo, veličina 50', 'svecana-odeca'],
  ['Nikon Z6 III (sa 24-200mm kitom)', 'foto-i-video'],
  ['Nosač za tri bicikla na kuku', 'auto-prikljucci'],
  ['Ograđeni prostor za igru sa loptama', 'igracke'],
  ['Ozvučenje za proslavu, dva zvučnika i mikser', 'zvuk'],
  ['Parni čistač Kärcher SC3', 'usisivaci'],
  ['Projektor Epson Full HD sa platnom', 'projektori'],
  ['Ranac Deuter 65+10 l', 'ranci'],
  ['Rešo na gas sa setom posuđa', 'oprema-za-kuvanje'],
  ['Roštilj na ugalj sa poklopcem', 'rostilji'],
  ['Ručna kružna testera Makita', 'brusilice'],
  ['Šator za četiri osobe Coleman', 'satori'],
  ['Šatra 3x6 m sa stolovima i stolicama', 'satre-stolovi-stolice'],
  ['Set ključeva i nasadnog alata, 108 delova', 'rucni-alat'],
  ['Set scenske rasvete sa stativima', 'rasveta'],
  ['Set skela za unutrašnje radove', 'skele-i-merdevine'],
  ['Šivaća mašina Singer Tradition', 'masine-za-sivenje'],
  ['Skijaško odelo, muško L', 'skijaska-odeca'],
  ['Skije Atomic 170 cm sa štapovima', 'skije-i-snoubord'],
  ['Sony A7 III sa 35 mm objektivom', 'foto-i-video'],
  ['Stativ Manfrotto sa fluid glavom', 'foto-i-video'],
  ['Trimer za travu Stihl FS 55', 'kosacice'],
  ['Udarna bušilica Bosch GSB 13 RE', 'busilice'],
  ['Ugaona brusilica Bosch 125 mm', 'brusilice'],
  ['Vibro ploča 90 kg', 'vibro-ploce'],
  ['Vreća za spavanje do -10 °C', 'vrece-za-spavanje'],
  ['Zvučna kartica Focusrite Scarlett 2i2', 'studijska-oprema'],
  ['Zvučnik JBL PartyBox 310', 'zvuk'],
  // New vehicle categories
  ['Kombi Renault Trafic 9 sedišta', 'kombi-i-dostavna-vozila'],
  ['VW Golf 7 dizel', 'automobili'],
  ['Skuter Vespa 125', 'motocikli-i-skuteri'],
  ['Mini bager 1.8 t', 'gradevinske-masine'],
  ['Traktor Tomo Vinković', 'traktori-i-poljoprivredne-masine'],
  ['Električni trotinet Xiaomi Pro 2', 'elektricni-trotineti'],
]

describe('suggestCategories', () => {
  it.each(REAL_TITLES)('"%s" -> %s within the first two suggestions', (title, slug) => {
    const suggested = suggestCategories(title, categories).map((c) => c.slug)
    expect(suggested).toContain(slug)
  })

  it('puts the right category first for most real titles', () => {
    const first = REAL_TITLES.filter(
      ([title, slug]) => suggestCategories(title, categories)[0]?.slug === slug
    ).length
    expect(first / REAL_TITLES.length).toBeGreaterThanOrEqual(0.9)
  })

  it('never suggests "Ostalo" itself and returns nothing for gibberish', () => {
    expect(suggestCategories('asdf qwer', categories)).toEqual([])
    expect(suggestCategories('Ostalo razno', categories).map((c) => c.slug)).not.toContain('ostalo')
  })

  it('ignores filler words, numbers and short words', () => {
    expect(suggestCategories('Izdajem na dan 3 4 5', categories)).toEqual([])
  })

  it('returns at most the requested number of suggestions', () => {
    expect(suggestCategories('Bosch bušilica brusilica testera', categories, 1)).toHaveLength(1)
  })

  it('normalizes diacritics and punctuation', () => {
    expect(normalizeForMatch('Šivaća mašina, Đorđe!')).toBe('sivaca masina djordje')
  })

  it('only has keywords for real category slugs', () => {
    const slugs = new Set(LEAVES.map(([slug]) => slug))
    for (const slug of Object.keys(CATEGORY_KEYWORDS)) expect(slugs.has(slug)).toBe(true)
  })
})

describe('visibleCategorySuggestions', () => {
  const tools = { id: '1', slug: 'busilice' }
  const saws = { id: '2', slug: 'brusilice' }
  const other = { id: '9', slug: 'ostalo' }

  it('hides the Ostalo fallback', () => {
    expect(visibleCategorySuggestions([other], null)).toEqual([])
    expect(visibleCategorySuggestions([tools, other], null)).toEqual([tools])
  })

  it('keeps the chips while the selection is one of them, hides them otherwise', () => {
    expect(visibleCategorySuggestions([tools, saws], '2')).toEqual([tools, saws])
    expect(visibleCategorySuggestions([tools, saws], '7')).toEqual([])
    expect(visibleCategorySuggestions([tools, saws], null)).toEqual([tools, saws])
  })

  it('shows at most two', () => {
    expect(visibleCategorySuggestions([tools, saws, { id: '3', slug: 'x' }], null)).toHaveLength(2)
  })
})

describe('categorySearchMatches', () => {
  it('finds categories without typing diacritics', () => {
    expect(categorySearchMatches('busil', categories).map((c) => c.slug)).toContain('busilice')
    expect(categorySearchMatches('satori', categories).map((c) => c.slug)).toContain('satori')
  })

  it('finds categories by everyday words', () => {
    expect(categorySearchMatches('bager', categories).map((c) => c.slug)).toContain('gradevinske-masine')
    expect(categorySearchMatches('traktor', categories).map((c) => c.slug)).toContain(
      'traktori-i-poljoprivredne-masine'
    )
  })

  it('lists each category once and needs two letters', () => {
    const slugs = categorySearchMatches('kombi', categories).map((c) => c.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    expect(categorySearchMatches('k', categories)).toEqual([])
  })
})
