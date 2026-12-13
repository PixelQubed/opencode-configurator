export const text = (s: string) => Bun.stripANSI(s).replace(/[\p{Cc}\p{Bidi_Control}]/gu, " ")
export function fit(label: string, width: number) {
  if (width < 1) return ""
  const clean = text(label)
  if (Bun.stringWidth(clean) <= width) return clean
  let result = ""
  for (const part of new Intl.Segmenter().segment(clean)) {
    if (Bun.stringWidth(result + part.segment) >= width) break
    result += part.segment
  }
  return result + "…"
}

// A horizontal tab strip keeps its current tab on screen and cuts only an oversize title.
// Each tab includes a space on either side and a gap. Reserve two cells per scroll arrow.
export function tabWindow(labels: string[], index: number, room: number) {
  const widths = labels.map(label => Bun.stringWidth(text(label)) + 3)
  if (index < 0 || index >= labels.length || room < 1) return []
  let first = index
  let last = index
  let used = widths[index]!
  const total = (a: number, b: number) => (a > 0 ? 2 : 0) + (b < labels.length - 1 ? 2 : 0)
  while (first > 0 && used + widths[first - 1]! + total(first - 1, last) <= room) used += widths[--first]!
  while (last + 1 < labels.length && used + widths[last + 1]! + total(first, last + 1) <= room) used += widths[++last]!
  const available = room - total(first, last)
  return labels.slice(first, last + 1).map((label, n) => ({
    index: first + n,
    title: fit(label, Math.max(1, available - 3)),
  }))
}
