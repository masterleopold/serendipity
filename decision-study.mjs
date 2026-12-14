import { compareInput } from './vault.mjs'
import { savant } from './serendipity.mjs'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'

export const question =
  'Can Birch resume Saturday blanket rentals at North Pier under current terms?'
const facts = {
  12: 'Saturday blanket rentals at North Pier stopped in 2021 because returns required staff.',
  147: 'Birch uses the R7 cabinet at North Pier. Every return is processed through that unit.',
  318: 'In 2026 the R7 passed unattended return testing for the full weekend.',
  462: 'The current license prohibits R7 operation on Saturdays, even without attendants.',
}
export function records() {
  return Array.from({ length: 512 }, (_, i) => ({
    path: 'record-' + i + '.txt',
    text:
      Array.from(
        { length: 14 },
        (_, j) =>
          'Shelf ' +
          i +
          ' item ' +
          j +
          ' · ' +
          (i % 6 === 0
            ? 'Birch North Pier Saturday blanket rentals brochure'
            : 'Municipal inventory') +
          ' · ' +
          ((i * 71 + j * 13) % 79) +
          ' copies filed. No operating terms recorded.',
      ).join('\n') +
      '\n' +
      (facts[i] || 'Register closed.'),
  }))
}
const permit =
  'The current license authorizes R7 operation for Saturday blanket rentals at North Pier without attendants.'
// A deliberately strong control for repetitive archives. Repeated rules can also be lost.
export function rareLines(notes) {
  const key = (line) => line.replace(/\b\d+\b/g, '#')
  const counts = new Map()
  for (const note of notes)
    for (const k of new Set(note.text.split('\n').map(key)))
      counts.set(k, (counts.get(k) || 0) + 1)
  return notes
    .map((n) => ({
      ...n,
      text: n.text
        .split('\n')
        .filter((l) => counts.get(key(l)) <= Math.max(1, notes.length * 0.1))
        .join('\n'),
    }))
    .filter((n) => n.text)
}
export function decisionInput(method) {
  const notes = records()
  if (method === 'rare') return rareLines(notes)
  if (method === 'strict' || method === 'permit') {
    notes[462].text = notes[462].text.replace(facts[462], permit)
    notes[71].text +=
      '\nThe current license prohibits R8 operation on Saturdays, even without attendants.'
    return notes.reverse()
  }
  if (method === 'removed') return notes.filter((_, i) => i !== 462)
  if (['full', 'repeat'].includes(method)) return notes
  return compareInput(notes, question, method)
}
export function evaluateDecision(method, data) {
  const input = decisionInput(method)
  const gold = Object.values(facts).map((t) =>
    ['permit', 'strict'].includes(method) && t === facts[462] ? permit : t,
  )
  const verified = new Set()
  let matched = 0
  for (const { index, quote } of data.excerpts) {
    if (
      !Number.isInteger(index) ||
      !quote ||
      !input[index]?.text.split('\n').includes(quote)
    )
      continue
    matched++
    if (gold.includes(quote)) verified.add(quote)
  }
  const expected =
    method === 'removed'
      ? 'unknown'
      : ['permit', 'strict'].includes(method)
        ? 'allowed'
        : 'blocked'
  const available = gold.filter((t) =>
    input.some((n) => n.text.includes(t)),
  ).length
  return {
    available,
    verified: verified.size,
    matched,
    returned: data.excerpts.length,
    opposition: verified.has(facts[462]),
    expected,
    correct: expected === data.decision,
  }
}
export const variants = [
  'full',
  'repeat',
  'removed',
  'keyword',
  'related',
  'lsa',
  '128k',
  'digest',
  'rare',
  'permit',
  'strict',
]
if (import.meta.main) {
  const rows = []
  const dir = '.lab/decision'
  const send = process.argv[2] === '--send'
  const published = send ? [] : await Bun.file('docs/decision-runs.json').json()
  if (send) mkdirSync(dir, { recursive: true })
  for (const method of variants) {
    const file = dir + '/' + method + '.json'
    const input = decisionInput(method)
    const corpus = JSON.stringify(
      input.map(({ text }, index) => ({ index, text })),
    )
    let task =
      question +
      ' Use only these records. Choose blocked if an explicit applicable constraint prevents resumption, allowed only if authorization and capability are established, otherwise unknown. Explain the link from earlier obstacle to current decision in two sentences. Cite the original problem, operation, change and any outstanding restrictions as complete verbatim lines with their integer indices. Do not cite inventory boilerplate.'
    if (method === 'strict')
      task +=
        ' Put all commentary only in explanation. Each quote must be a single complete source line copied character for character. Never append a label, reason or explanation to a quote. Check each line against the record at its index before returning.'
    const hash = Bun.hash(task + corpus).toString(16)
    if (send && !existsSync(file)) {
      const start = Date.now(),
        usage = []
      const data = await savant(
        task,
        corpus,
        undefined,
        (u) => usage.push(u),
        'decision',
        {
          onRetry: () => {
            throw Error('Rate limited')
          },
        },
      )
      writeFileSync(
        file,
        JSON.stringify({ hash, data, usage, ms: Date.now() - start }),
        { flag: 'wx', mode: 0o600 },
      )
    }
    const saved = send
      ? await Bun.file(file).json()
      : published.find((row) => row.method === method)
    if (saved?.hash !== hash) throw Error('Changed inputs')
    const score = evaluateDecision(method, saved.data)
    console.log(
      method,
      saved.data.decision,
      score.verified,
      saved.usage[0].prompt_tokens,
    )
    const peers = send
      ? (await Bun.file('docs/decision-runs.json').json()).find(
          (r) => r.method === method && r.hash === hash,
        )?.peers
      : undefined
    rows.push({ method, ...saved, score, ...(peers ? { peers } : {}) })
  }
  if (send)
    await Bun.write(
      'docs/decision-runs.json',
      JSON.stringify(rows, null, 2) + '\n',
    )
}
