import { readdirSync, readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { revision } from './archive-coverage.mjs'
import { compareInput } from './vault.mjs'
import { fingerprint } from './dispatch-study.mjs'
import { loadKey } from './serendipity.mjs'
import { complete, payload } from './subq.mjs'

const task = 'For each query, identify the earlier proposal it most likely directly replaces by comparing design intent. Return the integer candidate ID for each query key. IDs are arbitrary. Use 0 if no credible predecessor is present. Use only the supplied candidates.'
const methods = ['all', 'top8', 'top32']
const file = import.meta.dir + '/docs/lineage.json'

export function excerpt(raw, limit = 1000) {
  const [header, ...body] = raw.replaceAll('\r\n', '\n').split('\n\n')
  const match = /^Replaces:[ \t]*(\d+)[ \t]*$/m.exec(header)
  const text = body.join('\n\n').replace(/^.*@.*$/gm, '').replace(/https?:\S+/g, '')
    .replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().slice(0, limit)
  return { text, predecessor: match ? Number(match[1]) : null,
    line: match ? header.slice(0, match.index).split('\n').length : null }
}

function prepare(dir) {
  const docs = readdirSync(dir).sort().filter(f => /^pep-\d{4}\.rst$/.test(f))
    .map(f => ({ id: Number(f.slice(4, 8)), ...excerpt(readFileSync(dir + '/' + f, 'utf8')) }))
    .filter(d => d.id < 4000)
  const queries = docs.filter(d => d.id >= 600 && d.id < 1000 && d.predecessor)
  const pool = docs.filter(d => !queries.includes(d)).sort((a,b) => fingerprint(a.id).localeCompare(fingerprint(b.id)))
  if (docs.length !== 729 || queries.length !== 10 || docs.some(d => !d.text || /@|^Replaces:/im.test(d.text)))
    throw Error('Unexpected corpus')
  const notes = pool.map(({text}, i) => ({path: String(i + 1), text}))
  const cases = queries.map(({id, text, predecessor, line}, i) => ({
    slot: 'q' + (i + 1), id, predecessor, line,
    ranking: compareInput(notes, text, 'bm25', 32).map(d => Number(d.path)),
  }))
  const inputs = methods.map(method => {
    const k = method === 'all' ? 0 : Number(method.slice(3))
    const keep = new Set(cases.flatMap(c => c.ranking.slice(0, k)))
    const candidates = notes.map(n => ({id: Number(n.path), text: n.text})).filter(n => !k || keep.has(n.id))
    const entries = cases.map((c,i) => [c.slot, queries[i].text])
    const body = payload(task, JSON.stringify({queries: Object.fromEntries(entries), candidates}), 'selectRecords')
    body.response_format.json_schema.schema = {
      type: 'object', properties: Object.fromEntries(cases.map(c => [c.slot, {type: 'integer'}])),
      required: cases.map(c => c.slot), additionalProperties: false,
    }
    body.max_tokens = 8000
    return {method, body, digest: fingerprint(body)}
  })
  const lock = {revision, task, pool: pool.map(d => d.id), cases, requests: inputs.map(({method,digest}) => ({method,digest}))}
  return {inputs, lock}
}

export function scoreLineage({lock, results}) {
  const {pool, cases} = lock
  if (results.length !== methods.length || lock.requests.length !== methods.length) throw Error('Missing or mismatched result')
  if (lock.revision !== revision || lock.task !== task || pool.length !== 719 || new Set(pool).size !== 719 ||
      cases.length !== 10 || new Set(cases.map(c => c.id)).size !== 10 ||
      cases.some(c => !pool.includes(c.predecessor) || c.ranking.length !== 32 || new Set(c.ranking).size !== 32 ||
        c.ranking.some(i => !Number.isInteger(i) || i < 1 || i > pool.length))) throw Error('Invalid cohort')
  return methods.map((method,i) => {
    const row = results[i]
    if (row?.method !== method || row.digest !== lock.requests[i].digest || lock.requests[i].method !== method ||
        Object.keys(row.answer).length !== cases.length) throw Error('Missing or mismatched result')
    const k = method === 'all' ? 0 : Number(method.slice(3))
    const keep = new Set(k ? cases.flatMap(c => c.ranking.slice(0,k)) : pool.map((_,j) => j+1))
    const details = cases.map(c => {
      const id = row.answer[c.slot]
      if (id !== 0 && !keep.has(id)) throw Error('Unknown candidate')
      return {id: c.id, expected: c.predecessor, predicted: pool[id-1] ?? null,
        rank: c.ranking.indexOf(pool.indexOf(c.predecessor)+1)+1 || null}
    })
    return {method, candidates: keep.size, retained: cases.filter(c => keep.has(pool.indexOf(c.predecessor)+1)).length,
      hits: details.filter(d => d.predicted === d.expected).length, details}
  })
}

if (import.meta.main) {
  const [mode, dir = '.lab/peps'] = process.argv.slice(2)
  const read = f => JSON.parse(readFileSync(f, 'utf8'))
  const save = (f, data) => writeFileSync(f, JSON.stringify(data, null, 2)+'\n', {flag: 'wx'})
  if (mode === '--send' || mode === '--freeze') {
    const {inputs, lock} = prepare(dir)
    const base = '.lab/lineage/'
    mkdirSync(base, {recursive:true})
    if (mode === '--freeze') {
      save(base+'lock.json', lock)
      console.log(inputs.map(r => [r.method,r.body.messages[1].content.length,r.digest]))
    } else {
      if (fingerprint(read(base+'lock.json')) !== fingerprint(lock)) throw Error('Input drift')
      const results = []
      for (const {method,body,digest} of inputs) {
        const path = base+method
        if (!existsSync(path+'.json')) {
          const key = loadKey()
          save(path+'.sent', {digest, time: new Date().toISOString()})
          const answer = await complete({key, body, signal: new AbortController().signal,
            onUsage: u => save(path+'.usage', {input:u.prompt_tokens, output:u.completion_tokens}),
            onRetry: () => {throw Error('No retries')}, retryTransient:false})
          save(path+'.json', {method,digest,answer,usage:read(path+'.usage')})
        }
        const result = read(path+'.json')
        const ids = new Set(JSON.parse(body.messages[1].content).candidates.map(c => c.id))
        if (result.digest !== digest || lock.cases.some(c => result.answer[c.slot] !== 0 && !ids.has(result.answer[c.slot])))
          throw Error('Incomplete result')
        results.push(result)
        console.log(result)
      }
      save(base+'results.json', {lock, results})
      console.table(scoreLineage({lock, results}).map(({details, ...summary}) => summary))
    }
  } else {
    if (mode && mode !== '--verify') throw Error('Use --verify, --freeze or --send')
    const data = read(file)
    if (mode === '--verify' && fingerprint(prepare(dir).lock) !== fingerprint(data.lock)) throw Error('Input drift')
    const scores = scoreLineage(data)
    console.table(scores.map(({details, ...summary}, i) => ({...summary, ...data.results[i].usage})))
    console.table(scores[0].details.map((d,i) => ({id: d.id, expected: d.expected, rank: d.rank, all: d.predicted, top8:scores[1].details[i].predicted, top32:scores[2].details[i].predicted})))
  }
}
