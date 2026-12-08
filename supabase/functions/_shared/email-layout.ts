/**
 * Branded shell for every transactional email.
 *
 * Templates in `email_templates` stay plain HTML fragments (<p>, <strong>, <a>,
 * <br />) so they are easy to edit in the database. This module turns such a
 * fragment into a mail-client-safe document: one centred card, the SND wordmark,
 * inline styles only (Gmail and Outlook drop <style> blocks and classes), and a
 * paragraph that holds a single link becomes the call-to-action button.
 *
 * The header is the logo image (public `email-assets` bucket) when a logo URL is
 * given; its alt text and the text wordmark fallback keep the brand visible when
 * the client blocks images.
 */

export const EMAIL_COLORS = {
  navy: '#052245',
  teal: '#178f80',
  orange: '#f8a908',
  text: '#18181b',
  muted: '#71717a',
  border: '#e4e4e7',
  page: '#f4f4f5',
  card: '#ffffff',
} as const

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, Helvetica, Arial, sans-serif"

const P_STYLE = `margin:0 0 16px 0;font-family:${FONT};font-size:16px;line-height:1.6;color:${EMAIL_COLORS.text};`
const STRONG_STYLE = `font-weight:600;color:${EMAIL_COLORS.navy};`
const LINK_STYLE = `color:${EMAIL_COLORS.teal};text-decoration:underline;`

function ctaButton(href: string, label: string): string {
  return (
    `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 24px 0;">` +
    `<tr><td style="border-radius:8px;background:${EMAIL_COLORS.navy};">` +
    `<a target="_blank" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:15px;font-weight:600;line-height:1;color:#ffffff;text-decoration:none;border-radius:8px;" href="${href}">${label}</a>` +
    `</td></tr></table>`
  )
}

/** Inline styles on the tags a template may use; a lone-link paragraph becomes a button. */
export function styleContent(html: string): string {
  return html
    .replace(
      /<p>\s*<a href="([^"]*)">([^<]*)<\/a>\s*<\/p>/gi,
      (_m, href: string, label: string) => ctaButton(href, label)
    )
    .replace(/<p>/gi, `<p style="${P_STYLE}">`)
    .replace(/<strong>/gi, `<strong style="${STRONG_STYLE}">`)
    .replace(/<a href="/gi, `<a style="${LINK_STYLE}" href="`)
}

/** Plain-text part, for clients that do not render HTML and for spam scoring. */
export function htmlToText(html: string): string {
  return html
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/gi, '$2: $1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

export function wrapEmail(
  contentHtml: string,
  options: { subject: string; appUrl: string; logoUrl?: string | null }
): string {
  const { subject, appUrl, logoUrl } = options
  const c = EMAIL_COLORS
  const wordmark = logoUrl
    ? `<a href="${escapeAttr(appUrl)}" target="_blank" style="display:inline-block;text-decoration:none;">` +
      `<img src="${escapeAttr(logoUrl)}" width="160" height="64" alt="Stvar na Dan" style="display:block;margin:0 auto;width:160px;height:auto;border:0;outline:none;font-family:${FONT};font-size:20px;font-weight:700;color:${c.navy};" /></a>`
    : `<a href="${escapeAttr(appUrl)}" target="_blank" style="text-decoration:none;font-family:${FONT};font-size:22px;font-weight:700;letter-spacing:1.5px;">` +
      `<span style="color:${c.navy};">STVAR</span> ` +
      `<span style="color:${c.teal};">NA</span> ` +
      `<span style="color:${c.orange};">DAN</span></a>`

  return `<!DOCTYPE html>
<html lang="sr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light" />
<title>${escapeAttr(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${c.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeAttr(subject)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${c.page};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
<tr><td align="center" style="padding:0 4px 20px 4px;text-align:center;">${wordmark}</td></tr>
<tr><td style="background:${c.card};border:1px solid ${c.border};border-radius:12px;padding:32px 32px 16px 32px;">
${contentHtml}
</td></tr>
<tr><td style="padding:20px 4px 0 4px;font-family:${FONT};font-size:12px;line-height:1.6;color:${c.muted};">
Ovu poruku si dobio/la jer imaš nalog na Stvar na Dan. Na ovu adresu se ne odgovara - poruke drugim korisnicima šalješ kroz aplikaciju.<br />
<a href="${escapeAttr(appUrl)}" target="_blank" style="color:${c.muted};text-decoration:underline;">stvarnadan.rs</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}
