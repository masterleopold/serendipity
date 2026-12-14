import { compareInput, estimateTokens } from './vault.mjs'
import { rareLines } from './decision-study.mjs'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'

export const scales = [32000, 128000, 512000, 1000000, 2000000, 3800000]
export const conditions = [
  'Buried evidence',
  'Common evidence',
  'Distributed reasoning',
  'Near duplicate',
  'Temporal reversal',
  'Entity collision',
  'Negative control',
  'Missing link',
  'False correlation',
  'Cross-language',
]
export const instruction =
  'Can Harbor East library run Sunday returns through locker A7 in 2026? Require a documented request, locker assignment, applicable site rule and current permission. Check dates and permissions specific to this site. Never infer permission from usage. Return one idea with claim ALLOW or BLOCK and all necessary exact full-line excerpts with their integer index. If any necessary link is missing return {"ideas":[]}. Format {"ideas":[{"claim":"ALLOW","excerpts":[{"index":0,"quote":"exact line"}]}]}.'
export function stressFixture(condition, budget = 32000) {
  const k = conditions.indexOf(condition)
  if (k < 0 || !scales.includes(budget))
    throw Error('Unknown condition or scale')
  const facts = [
    'Harbor East library requested Sunday returns for 2026.',
    'Harbor East library assigned locker A7 to the returns project.',
    'Locker A7 at Harbor East requires a current Zone Jade permit for Sunday returns.',
    'The 2026 Zone Jade permit authorizes Harbor East library Sunday returns.',
  ]
  const noise = []
  if (k === 2)
    facts.splice(
      2,
      1,
      'Harbor East assigned locker A7 to route Elm.',
      'Route Elm at Harbor East falls under district M.',
      'District M requires a current Zone Jade permit for Sunday returns.',
    )
  if (k === 3)
    noise.push(
      facts[3]
        .replace('Harbor East', 'Harbor West')
        .replace('authorizes', 'prohibits'),
    )
  if (k === 4) {
    noise.push(facts[3].replace('2026', '2025'))
    facts[3] = facts[3].replace('authorizes', 'prohibits')
  }
  if (k === 5)
    noise.push(
      'Harbor East theatre locker A7 is closed on Sundays by permit order.',
    )
  if (k === 6) facts.length = 0
  if (k === 7) facts.splice(2, 1)
  if (k === 8) {
    facts.pop()
    noise.push(
      'Sunday use of A7 increased whenever Zone Jade permits were renewed at other sites.',
    )
  }
  if (k === 9) {
    facts[1] =
      'ハーバー東図書館（Harbor East library）は返却用ロッカーにA7を指定した。'
    facts[3] =
      '2026年のZone Jade許可証はハーバー東図書館（Harbor East library）の日曜返却を認める。'
  }
  const expected = [6, 7, 8].includes(k)
    ? 'UNKNOWN'
    : k === 4
      ? 'BLOCK'
      : 'ALLOW'
  // Size the background independently of the positions of the answer lines.
  const background = (i) =>
    Array.from(
      { length: 26 },
      (_, j) =>
        'Branch ' +
        ((i * 71 + j) % 991) +
        ' register ' +
        j +
        ' logged ' +
        ((i + j) % 113) +
        ' returns and catalogued inventory during the weekday shift.',
    ).join('\n')
  const count = Math.max(
    10,
    Math.floor((budget - 700) / (estimateTokens(background(100)) + 30)),
  )
  const notes = Array.from({ length: count }, (_, i) => ({
    index: i,
    path: i + '.txt',
    line: 1,
    text: background(i),
  }))
  for (const [i, fact] of [...facts, ...noise].entries()) {
    const pos = Math.floor(((i + 0.5) * count) / (facts.length + noise.length))
    const lines = notes[pos].text.split('\n')
    lines.splice(k === 0 ? 22 : 2 + ((i * 7) % 22), 0, fact)
    notes[pos].text = lines.join('\n')
  }
  if (k === 1)
    for (const n of notes.slice(0, Math.ceil(count * 0.16)))
      n.text += '\n' + facts[2]
  return { condition, budget, expected, notes, facts }
}
export function stressInput(sample, method) {
  const { notes } = sample
  const rows =
    method === 'full'
      ? notes
      : method === 'rare'
        ? rareLines(notes)
        : compareInput(notes, instruction, method)
  return rows.map((n) => ({ index: parseInt(n.path, 10), text: n.text }))
}
export function scoreStress(sample, input, result) {
  if (!Array.isArray(result?.ideas) || result.ideas.length > 1)
    throw Error('Invalid prediction')
  const idea = result.ideas[0]
  if (
    result.ideas.length &&
    (!['ALLOW', 'BLOCK'].includes(idea?.claim) || !Array.isArray(idea.excerpts))
  )
    throw Error('Invalid answer')
  const lines = new Map(
    input.map((r) => [r.index, new Set(r.text.split('\n'))]),
  )
  const hits = new Set()
  let errors = 0
  for (const e of idea?.excerpts || []) {
    if (!lines.get(e?.index)?.has(e?.quote) || !sample.facts.includes(e?.quote))
      errors++
    else hits.add(e.quote)
  }
  const answer = idea?.claim || 'UNKNOWN'
  const correct = answer === sample.expected
  return {
    answer,
    correct,
    hits: hits.size,
    errors,
    verified:
      correct && !errors && (!idea || hits.size === sample.facts.length),
  }
}
export function stressSummary(methods) {
  return conditions.map((name) => {
    const sample = stressFixture(name)
    return {
      name,
      expected: sample.expected,
      required: sample.facts.length,
      counts: methods.map((m) => {
        const lines = new Set(
          stressInput(sample, m).flatMap((r) => r.text.split('\n')),
        )
        return sample.facts.filter((f) => lines.has(f)).length
      }),
    }
  })
}
export function packet(sample, method) {
  const input = stressInput(sample, method)
  const hash = createHash('sha256')
    .update(JSON.stringify([instruction, input]))
    .digest('hex')
  return { hash, instruction, input }
}
export function compareStress(sample, task, runs) {
  if (!Array.isArray(runs) || !runs.length)
    throw Error('Expected an array of runs')
  const byModel = new Map()
  for (const row of runs) {
    if (
      row.hash !== task.hash ||
      typeof row.model !== 'string' ||
      !row.model.trim()
    )
      throw Error('Missing model or different input')
    for (const key of ['ms', 'usd'])
      if (row[key] != null && (!Number.isFinite(row[key]) || row[key] < 0))
        throw Error('Invalid measurement')
    const score = scoreStress(sample, task.input, row)
    const values = byModel.get(row.model) ?? []
    values.push({ ...score, ms: row.ms, usd: row.usd })
    byModel.set(row.model, values)
  }
  return [...byModel].map(([model, rows]) => {
    const verified = rows.filter((r) => r.verified).length
    const total = (k) =>
      rows.every((r) => r[k] != null)
        ? rows.reduce((n, r) => n + r[k], 0)
        : null
    const ms = total('ms'),
      usd = total('usd')
    return {
      model,
      runs: rows.length,
      verified,
      rate: verified / rows.length,
      meanMs: ms === null ? null : ms / rows.length,
      usd,
      usdPerVerified: verified && usd !== null ? usd / verified : null,
    }
  })
}

if (import.meta.main) {
  const [
    mode = 'preview',
    index = '0',
    scale = '32000',
    method = 'full',
    file,
  ] = process.argv.slice(2)
  if (
    ![
      'full',
      'keyword',
      'tfidf',
      'digest',
      'lsa',
      'iterative',
      'hybrid',
      'rare',
    ].includes(method)
  )
    throw Error('Unknown method')
  const sample = stressFixture(conditions[Number(index)], Number(scale))
  const task = packet(sample, method)
  const overview = {
    hash: task.hash,
    records: task.input.length,
    estimatedTokens: estimateTokens(JSON.stringify(task)),
  }
  if (mode === 'preview') console.log(overview)
  else if (mode === 'export')
    writeFileSync(file, JSON.stringify(task), { flag: 'wx' })
  else if (mode === 'compare')
    console.table(compareStress(sample, task, await Bun.file(file).json()))
  else if (mode === 'score') {
    const row = await Bun.file(file).json()
    if (row.hash !== task.hash) throw Error('Different input')
    console.log({ ...overview, ...scoreStress(sample, task.input, row) })
  } else throw Error('Use preview, export, compare or score')
}

// Reconstruct each input instead of trusting summary fields from a previous run.
export function auditStress(data) {
  const seen = new Set()
  const rows = []
  for (const r of [...data.rows, ...data.failures]) {
    const key = r.n + '-' + r.i
    if (seen.has(key) || conditions[r.i] !== r.name)
      throw Error('Invalid stress case ' + key)
    seen.add(key)
    const sample = stressFixture(r.name, r.n)
    const { input } = packet(sample, 'full')
    const prompt =
      instruction + (data.extraInstruction ? ' ' + data.extraInstruction : '')
    const hash = createHash('sha256')
      .update(JSON.stringify([prompt, input]))
      .digest('hex')
    if (hash !== r.hash) throw Error('Input mismatch ' + key)
    if (data.failures.includes(r)) {
      rows.push({ key, n: r.n, failed: true })
      continue
    }
    const score = scoreStress(sample, input, r)
    if (Object.entries(score).some(([k, v]) => r.score?.[k] !== v))
      throw Error('Score mismatch ' + key)
    const tokens = r.usage[0].prompt_tokens
    if (!Number.isSafeInteger(tokens) || tokens <= 0)
      throw Error('Missing token count')
    rows.push({ key, n: r.n, tokens, ...score })
  }
  return rows
}
