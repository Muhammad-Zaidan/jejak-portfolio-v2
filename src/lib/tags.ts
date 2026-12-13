// Tag helpers shared by the site and the editor (no server imports: the editor runs in the browser).

/** A tag's address and identity: ESP32 → esp32, "Power supply" → power-supply. Tags with the same one are the same tag. */
export const tagSlug = (tag: string) =>
  tag.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/**
 * Tags worth suggesting for a text: tags already in use that the text mentions, then technical-looking words it
 * repeats (ESP32, KiCad, MQTT), so the first posts get suggestions too.
 */
export function suggestTags(text: string, known: string[], chosen: string[]) {
  const have = new Set(chosen.map(tagSlug))
  const hay = `-${tagSlug(text)}-`
  const out = new Map<string, string>()
  for (const t of known) if (!have.has(tagSlug(t)) && hay.includes(`-${tagSlug(t)}-`)) out.set(tagSlug(t), t)
  const words = text.replace(/<[^>]+>/g, ' ').match(/\b[A-Za-z][A-Za-z0-9]*[A-Z0-9][A-Za-z0-9]*\b/g) ?? []
  const seen = new Map<string, number>()
  for (const w of words) {
    // a digit with letters (STM32), an inner capital (LoRa, KiCad), or a short all-caps word (PCB, MQTT)
    if (!(/\d/.test(w) && /[a-z]/i.test(w)) && !/^[A-Z]?[a-z]+[A-Z]/.test(w) && !/^[A-Z]{2,6}$/.test(w)) continue
    seen.set(w, (seen.get(w) ?? 0) + 1)
  }
  for (const [w, n] of [...seen].sort((a, b) => b[1] - a[1]))
    if (n >= 2 && !have.has(tagSlug(w)) && !out.has(tagSlug(w))) out.set(tagSlug(w), w)
  return [...out.values()].slice(0, 8)
}
