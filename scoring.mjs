// Keep paragraph boundaries intact. Only the archive study permits soft line wraps.
export function spacingMatch(text, quote, wrap = false) {
  const spaces = wrap ? /[ \t\r\n]+/g : /[ \t]+/g
  const fold = (value) =>
    value.replace(spaces, (run) =>
      run.includes('\n') && (!wrap || /\n[ \t\r]*\n/.test(run)) ? run : ' ',
    )
  const needle = fold(quote)
  const compact = fold(text)
  const at = compact.indexOf(needle)
  if (at < 0) return null
  if (compact.indexOf(needle, at + 1) >= 0) return { ambiguous: true }
  let begin = at,
    end = at + needle.length
  for (const m of text.matchAll(spaces)) {
    if (m.index >= end) break
    const extra = m[0].length - fold(m[0]).length
    if (m.index < begin) begin += extra
    end += extra
  }
  const original = text.slice(begin, end)
  if (fold(original) !== needle) return null
  return { original, begin }
}

export function checkExcerpt(e, corpus, input) {
  const id = Number(e.id)
  const doc = corpus.find((d) => d.id === id)
  const quote = String(e.quote).trim()
  const inScope = input.some((d) => d.id === id && d.text.includes(quote))
  const offset =
    doc && inScope && quote.length >= 25 && quote.length <= 110
      ? doc.text.indexOf(quote)
      : -1
  if (doc && offset < 0 && quote.length >= 25 && quote.length <= 110) {
    const match = spacingMatch(doc.text, quote, true)
    if (
      match?.original &&
      input.some((d) => d.id === id && d.text.includes(match.original))
    ) {
      return {
        id,
        quote,
        line: 0,
        recovered: match.original,
        recoveredLine: doc.text.slice(0, match.begin).split('\n').length,
      }
    }
  }
  return {
    id,
    quote,
    line: offset < 0 ? 0 : doc.text.slice(0, offset).split('\n').length,
  }
}
