import { createHash } from 'node:crypto'
import { claimMap } from './claim-map.mjs'
import { instruction, normalizeAbstracts, scoreLiterature } from './literature-study.mjs'
import { model, payload } from './subq.mjs'
import { checkedPatentStudy, pairedEvidence } from './replay.mjs'

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const file = path => Bun.file(import.meta.dir + '/' + path)
const lab = '.lab/claim-study/'
const check = (ok, id) => { if (!ok) throw Error('Inconsistent comparison: ' + id) }

export async function cases() {
  const patents = checkedPatentStudy(await file('docs/patent-study-results.json').json())
  const literature = await file('docs/literature-results.json').json()
  pairedEvidence(patents)
  pairedEvidence(literature)
  const all = []
  function add(id, row, request, score, saved, expected) {
    const { messages, response_format, max_tokens } = request
    const input = { messages, response_format, max_tokens }
    const digest = hash(input)
    check(JSON.stringify(saved) === JSON.stringify(expected), id)
    all.push({ id, input, digest, score, saved, tokens: row.tokens })
  }
  for (const run of patents.runs) {
    const source = run.suite === 'cycles'
      ? (await file(lab + 'cycle.json').json()).map(r => ({ path: r.id, text: r.text }))
      : await Promise.all(run.documents.map(async path => {
          check(/^US\d+B\d$/.test(path), path)
          return { path, text: await file(lab + path + '.txt').text() }
        }))
    for (const row of run.summaries) {
      if (row.skipped) continue
      const id = [run.suite, row.index, row.method].join('-')
      const notes = run.suite === 'cycles'
        ? source.map((_, i) => source[(i + row.index * 9) % source.length]) : source
      const elements = run.queries[row.index]
      const expected = run.references.map(r => r.element + '-' + notes.findIndex(n => n.path === r.id))
      check(hash({ notes, elements, expected }) === row.digest, id)
      let request
      async function score(data) {
        check(Array.isArray(data?.matches) && data.matches.every(m =>
          Number.isInteger(m?.element) && Number.isInteger(m.document) &&
          typeof m.quote === 'string' && typeof m.rationale === 'string'), id)
        const result = await claimMap({ notes, elements, method: row.method, approved: true },
          async (task, corpus) => {
            request = payload(task, corpus, 'claimMap')
            return data
          }, { originalProtocol: true })
        check(JSON.stringify(result.ids.map(i => notes[i].path)) === JSON.stringify(row.input), id)
        return expected.map(key => result.matches.some(m => m.element + '-' + m.document === key))
      }
      const saved = await score(await file(lab + row.digest + '-' + row.method + '.json').json())
      add(id, row, request, score, saved, row.evidence.map(Boolean))
    }
  }
  const notes = normalizeAbstracts(await file('.lab/literature/input.json').json())
  for (const row of literature.rows) {
    const id = ['literature', row.topic, row.index, row.method].join('-')
    const study = literature.studies[row.topic]
    const prompt = instruction + study.queries[row.index]
    const input = row.input.map(path => notes.find(n => n.path === path))
    check(hash({ model, prompt, input }) === row.digest, id)
    const request = payload(prompt, JSON.stringify(input.map(({text}, id) => ({id, text}))), 'literature')
    const score = data => {
      check(Array.isArray(data?.findings) && data.findings.every(f =>
        Number.isInteger(f?.id) && typeof f.quote === 'string' &&
        ['lower', 'null', 'higher'].includes(f.direction)), id)
      return scoreLiterature(input, study.refs, data.findings).map(s => s === 'matched')
    }
    const saved = score(await file('.lab/literature/' + row.digest + '.json').json())
    add(id, row, request, score, saved, row.status.map(s => s === 'matched'))
  }
  return all
}

export async function compare(all, replies) {
  check(Array.isArray(replies), 'response list')
  const seen = new Set()
  const results = []
  for (const reply of replies) {
    const c = all.find(r => r.id === reply.id)
    const key = reply.model + '/' + reply.id
    check(c && c.digest === reply.digest && !seen.has(key) &&
      ['gpt-6.3-astra', 'claude-opus-5-5'].includes(reply.model), key)
    seen.add(key)
    const hits = await c.score(reply.data)
    results.push({ model: reply.model, id: c.id, outcomes: hits.map((hit, i) =>
      c.saved[i] ? hit ? 'both' : 'savant' : hit ? 'other' : 'neither') })
  }
  return { summary: summarize(all, results), results }
}

export function summarize(all, results) {
  const summary = []
  for (const name of ['gpt-6.3-astra', 'claude-opus-5-5']) {
    const subset = results.filter(r => r.model === name)
    const common = subset.filter(r => results.some(x => x.model !== name && x.id === r.id))
    for (const method of ['full', 'tfidf']) {
      const selected = subset.filter(r => r.id.endsWith('-' + method))
      const matched = common.filter(r => r.id.endsWith('-' + method))
      const counts = rows => {
        const out = { both: 0, savant: 0, other: 0, neither: 0 }
        for (const row of rows) for (const key of row.outcomes) out[key]++
        return rows.length ? out : null
      }
      summary.push({ model: name, method, available: all.filter(c => c.id.endsWith('-' + method)).length,
        submitted: selected.length, paired: counts(selected), sharedCases: matched.length, threeModelSubset: counts(matched) })
    }
  }
  return summary
}

if (import.meta.main) {
  const all = await cases()
  const [mode, path] = Bun.argv.slice(2)
  if (mode === '--export') {
    await Bun.write(Bun.stdout, JSON.stringify(all.map(({id, digest, input}) => ({id, digest, input}))))
  } else if (mode === '--replay') {
    const { buildReplay } = await import('./replay.mjs')
    const { sets, controls } = await file('.lab/replay-public.json').json()
    await buildReplay(sets, controls, await Bun.file(path).json(), '.lab/comparison-replay.html', { cases: () => all, compare, summarize })
  } else if (mode === '--score') {
    console.log(JSON.stringify(await compare(all, await Bun.file(path).json()), null, 2))
  } else {
    check(!mode, mode)
    console.log(all.length, 'reconstructed requests,', all.reduce((n,c) => n+c.tokens,0), 'recorded Savant input tokens')
  }
}
