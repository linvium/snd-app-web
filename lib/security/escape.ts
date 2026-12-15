/**
 * Escaping for the two places user text is written as raw markup instead of
 * through React: Leaflet divIcon HTML (map pins) and the JSON-LD <script>.
 */

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
}

/** Safe for both element text and quoted attribute values. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"'`]/g, (char) => HTML_ESCAPES[char])
}

/**
 * JSON for an inline <script type="application/ld+json">. JSON.stringify
 * leaves "<" alone, so a listing titled "</script><script>…" closed the tag
 * and ran in every visitor's browser. Escaping <, > and & (plus the two line
 * separators JS treats as newlines) keeps the JSON identical once parsed.
 */
export function jsonForScriptTag(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
