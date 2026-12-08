import { describe, expect, it } from 'vitest'

import { htmlToText, styleContent, wrapEmail } from '../supabase/functions/_shared/email-layout'

const body =
  '<p>Zdravo,</p><p>Na nalog je dodato <strong>10</strong> kredita. Vidi <a href="https://x.rs/a">uslove</a>.</p><p><a href="https://x.rs/billing">Otvori kredite</a></p>'

describe('email layout', () => {
  it('turns a lone-link paragraph into a button and keeps inline links as links', () => {
    const html = styleContent(body)
    expect(html).toContain('role="presentation"')
    expect(html).toMatch(/background:#052245[^>]*>\s*<a target="_blank" style="display:inline-block/)
    expect(html).toContain('href="https://x.rs/billing">Otvori kredite</a>')
    expect(html).toMatch(/<a style="color:#178f80[^"]*" href="https:\/\/x.rs\/a">uslove<\/a>/)
    // The button anchor must not also receive the inline-link style.
    expect(html.match(/<a /g)).toHaveLength(2)
  })

  it('styles paragraphs and strong inline, with no <style> block', () => {
    const doc = wrapEmail(styleContent(body), { subject: 'Test', appUrl: 'https://stvarnadan.rs' })
    expect(doc).not.toContain('<style')
    expect(doc).not.toMatch(/<p>/)
    expect(doc).toContain('<strong style=')
    expect(doc).toContain('STVAR')
    expect(doc).toContain('lang="sr"')
  })

  it('uses the logo image with alt text when a logo URL is given', () => {
    const doc = wrapEmail('<p>x</p>', {
      subject: 'Test',
      appUrl: 'https://stvarnadan.rs',
      logoUrl: 'https://x.supabase.co/storage/v1/object/public/email-assets/snd-logo-email.png',
    })
    expect(doc).toContain('<img src="https://x.supabase.co/storage/v1/object/public/email-assets/snd-logo-email.png"')
    expect(doc).toContain('alt="Stvar na Dan"')
    expect(doc).not.toContain('>STVAR<')
  })

  it('escapes the subject in the document head', () => {
    const doc = wrapEmail('<p>x</p>', { subject: '<b>"x"</b>', appUrl: 'https://stvarnadan.rs' })
    expect(doc).toContain('<title>&lt;b>&quot;x&quot;&lt;/b></title>')
  })

  it('builds a readable plain-text part', () => {
    expect(htmlToText(body)).toBe(
      'Zdravo,\n\nNa nalog je dodato 10 kredita. Vidi uslove: https://x.rs/a.\n\nOtvori kredite: https://x.rs/billing'
    )
  })
})
