import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { publicInputs } from './public-coverage.mjs'
import { compareInput, estimateTokens } from './vault.mjs'
import { instruction, scoreLiterature } from './literature-study.mjs'
import { complete, payload } from './subq.mjs'
import { loadKey } from './serendipity.mjs'

const dir = import.meta.dir
const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const milestones = [/new utility/i, /image to text/i, /advanced ai/i, /transcoding/i]

export function checkMatches(notes, targets, matches, releases) {
  return targets.map((path, element) => {
    const id = notes.findIndex(n => n.path === path)
    if (id === -1) return 'outside'
    const candidates = matches.filter(m => m.document === id && (releases || m.element === element))
    if (!candidates.length) return 'missing'
    const exact = candidates.filter(({quote}) => typeof quote === 'string' &&
      quote.trim().length >= 12 && quote.length <= 500 && notes[id].text.includes(quote))
    if (!exact.length) return 'unverified'
    if (releases && !exact.some(m => /advanced paste/i.test(m.quote) && milestones[element].test(m.quote)))
      return 'different'
    return 'matched'
  })
}

export function numberedPassages(text, trials) {
  const width = trials ? 350 : 500
  const parts = text.split(trials ? /(?<=[.!?])\s+/ : /\r?\n/)
  const passages = []
  for (const part of parts) {
    if (!part.trim()) continue
    // Overlap keeps estimates and confidence intervals together across long sentences.
    for (let start = 0; ; start += width - 130) {
      passages.push(part.slice(start, start + width))
      if (start + width >= part.length) break
    }
  }
  return passages
}

export function restoreLocations(documents, data, trials) {
  if (!Array.isArray(data?.locations)) throw Error('Invalid location response')
  const entries = []
  const seen = new Set()
  for (const loc of data.locations) {
    const { document, passage, direction } = loc ?? {}
    if (!Number.isInteger(document) || !Number.isInteger(passage) ||
        (trials && !['lower','null','higher'].includes(direction))) continue
    const quote = documents[document]?.passages[passage]
    const key = JSON.stringify([document,passage,direction])
    if (!quote || seen.has(key)) continue
    seen.add(key)
    entries.push(trials ? {id:document, quote, direction} : {document, quote})
  }
  return { entries, rejected: data.locations.length - entries.length }
}

function compactRequest(input, trials, query) {
  const indexed = input.map(({text}) => ({passages:numberedPassages(text, trials)}))
  const corpus = indexed.map(({passages},id) =>
    'DOCUMENT ' + id + '\n' + passages.map((p,i) => i + '|'+p).join('\n')).join('\n\n')
  const prompt = (trials
    ? 'Find up to 12 randomized human trials of vitamin D supplementation reporting total or first fracture risk versus control. Include both significant and null results. Exclude reviews and secondary analyses. Select a passage containing the main risk or hazard ratio and its confidence limits. Direction is lower or higher only if significant, otherwise null. Do not provide advice.'
    : 'Find up to 12 releases introducing new capabilities of Advanced Paste, including its original launch. Ignore fixes and maintenance. Select the line that names Advanced Paste and describes the new capability.') +
    ' Topic: ' + query + '. Return only locations. Copy the integer after DOCUMENT and the integer before | for each selected passage. Passage numbers restart at zero per document. Do not invent IDs. Use an empty array if none qualify.'
  const body = payload(prompt, corpus, trials ? 'trialLocations' : 'releaseLocations')
  body.max_tokens = 8000
  return { body, decode: data => restoreLocations(indexed, data, trials) }
}

export function planBatches(notes, trials, query, budget = 28000) {
  const groups = []
  let start = 0
  while (start < notes.length) {
    let lo = start, hi = notes.length
    while (lo < hi) {
      const end = Math.ceil((lo + hi) / 2)
      const {body} = compactRequest(notes.slice(start,end), trials, query)
      if (estimateTokens(JSON.stringify(body)) <= budget) lo = end
      else hi = end - 1
    }
    if (lo === start) throw Error('Single document exceeds budget: ' + start)
    const offset = start
    const request = compactRequest(notes.slice(start,lo), trials, query)
    groups.push({offset, count:lo-start, body:request.body, decode(data) {
      const {entries,rejected} = request.decode(data)
      const field = trials ? 'id' : 'document'
      return {rejected, entries:entries.map(e => ({...e,[field]:e[field]+offset}))}
    }})
    start = lo
  }
  return groups
}

export async function prepare(compact = false) {
  const { sets, corpora } = await publicInputs()
  if (hash(sets) !== hash(await Bun.file(dir + '/docs/public-coverage.json').json()))
    throw Error('Changed sources or queries')
  const refs = (await Bun.file(dir + '/docs/literature-results.json').json()).studies[0].refs
  const elements = (await Bun.file(dir + '/docs/patent-study-results.json').json()).runs[1].queries[1]
  const jobs = []
  for (const [domain, notes] of corpora.entries()) {
    const { targets, runs } = sets[domain]
    const query = runs[0].query
    const top = compareInput(notes, query, 'tfidf').map(n => notes.find(x => x.path === n.path))
    for (const method of ['tfidf','full']) {
      const input = method === 'full' ? notes : top
      const documents = input.map(({text}, id) => ({id,text}))
      const prompt = domain === 0
        ? 'Identify releases introducing new capabilities of ' + query + '. Include the original launch. Ignore bug fixes, cosmetic changes and maintenance. For each release return element 0, document id, a verbatim contiguous quote of 12 to 500 characters including the feature name and new capability, and a short rationale. Return at most 20 matches.'
        : 'For each supplied technical element find documents clearly describing it, including paraphrases in other languages. Give zero-based element index, document id, an exact contiguous quote of 12 to 500 characters in the original language including reference numbers, and a short rationale. Omit uncertain matches. No legal conclusions.'
      const body = domain === 2
        ? payload(instruction + query, JSON.stringify(documents), 'literature')
        : payload(prompt, JSON.stringify({elements: domain ? elements : [query], documents}), 'claimMap')
      body.max_tokens = 6000
      const score = data => domain === 2 ? scoreLiterature(input, refs, data.findings)
        : checkMatches(input, targets, data.matches, domain === 0)
      if (compact && domain !== 1) {
        const {body: request, decode} = compactRequest(input, domain === 2, query)
        jobs.push({domain, method, body:request, digest:hash(request), size:input.length,
          score:data => {
            const {entries} = decode(data)
            return score(domain === 2 ? {findings:entries} : {matches:entries})
          }, decode})
      } else jobs.push({ domain, method, body, score, digest: hash(body), size: input.length })
    }
  }
  return jobs
}

export function metrics(record) {
  const { usage, ms } = record
  return {
    ms, tokens:usage?.prompt_tokens, output:usage?.completion_tokens,
    cached:usage?.prompt_tokens_details?.cached_tokens,
    reasoning:usage?.completion_tokens_details?.reasoning_tokens,
  }
}

if (import.meta.main && process.argv[2] === '--paired') {
  const jobs=await prepare(true)
  if (process.argv[3]) console.log(JSON.stringify(pairedPublicScores(jobs,await Bun.file(process.argv[3]).json()),null,2))
  else console.log(JSON.stringify(jobs.map(({domain,method,size,digest,body})=>({domain,method,size,digest,body}))))
} else if (import.meta.main && process.argv.includes('--plan')) {
  const {corpora, sets} = await publicInputs()
  for (const domain of [0,2]) {
    const batches = planBatches(corpora[domain],domain === 2,sets[domain].runs[0].query)
    console.log(domain, batches.length, 'batches', batches.reduce((n,b)=>n+b.count,0), 'documents',
      batches.reduce((n,b)=>n+estimateTokens(JSON.stringify(b.body)),0), 'estimated input tokens')
  }
} else if (import.meta.main) {
  const compact = process.argv.includes('--compact')
  const jobs = await prepare(compact)
  const rows = []
  for (const {domain,method,body,score,digest,size,decode} of jobs) {
    const path = dir + '/.lab/public-' + digest + '.json'
    const file = Bun.file(path)
    if (!(await file.exists())) {
      console.log(domain, method, size, estimateTokens(JSON.stringify(body)))
      const diagnostic = Bun.file(path + '.diagnostic')
      if (await diagnostic.exists()) {
        const prior = await diagnostic.json()
        if (prior.digest !== digest) throw Error('Stale diagnostic')
        rows.push({domain,method,size,digest,status:null,failure:prior.failure,...metrics(prior)})
        continue
      }
      if (!process.argv.includes('--live') || (compact && domain === 1)) {
        if (await Bun.file(path + ".sent").exists()) rows.push({domain,method,size,digest,status:null})
        continue
      }
      if (await Bun.file(path + '.sent').exists()) {
        rows.push({domain,method,size,digest,status:null})
        console.log('Skipping unresolved request', domain, method)
        continue
      }
      const key = loadKey()
      // An interrupted request may still be billed. Do not replay it silently.
      writeFileSync(path + '.sent', JSON.stringify({digest, started:Date.now()}), {flag:'wx', mode:0o600})
      const start = Date.now()
      let usage
      let data
      try {
        data = await complete({ key, body, signal: new AbortController().signal,
          onUsage: u => { usage = u }, onRetry: () => { throw Error('No automatic retry') } })
      } catch (err) {
        console.log("Unresolved request", domain, method, err.name)
        const failure = /ran out of output/.test(err.message) ? 'length' :
          /Invalid JSON/.test(err.message) ? 'json' : 'unknown'
        writeFileSync(path + '.diagnostic', JSON.stringify({digest,usage,failure,ms:Date.now()-start}), {flag:'wx',mode:0o600})
        rows.push({domain,method,size,digest,status:null,failure,...metrics({usage,ms:Date.now()-start})})
        continue
      }
      writeFileSync(path, JSON.stringify({digest, data, usage, ms: Date.now()-start}), { flag:'wx', mode:0o600 })
    }
    const saved = await Bun.file(path).json()
    if (saved.digest !== digest) throw Error('Stale result')
    const status = score(saved.data)
    console.log(domain, method, status)
    rows.push({domain,method,size,digest,status,...metrics(saved),
      returned:decode ? saved.data.locations.length : undefined, rejected:decode?.(saved.data).rejected})
  }
  if (rows.length === jobs.length && rows.some(row => row.status)) {
    await Bun.write(dir + (compact ? '/docs/public-locations.json' : '/docs/public-results.json'), JSON.stringify(rows,null,2))
    if (process.argv.includes('--replay')) {
      const { buildReplay } = await import('./replay.mjs')
      const { sets, controls } = await Bun.file(dir + '/.lab/replay-public.json').json()
      const replies = await Bun.file(dir + '/.lab/combined-cycles.json').json()
      await buildReplay(sets, controls, replies, undefined, undefined, jobs)
    }
  }
}

// Compare offline responses against the same document order and scoring function.
export function pairedPublicScores(jobs, responses) {
  const models = [...new Set(responses.map(r=>r.model))]
  if (models.length < 2 || models.some(m=>typeof m !== 'string' || !m.trim())) throw Error('Expected named models')
  const inputs = new Map(jobs.map(j=>[j.digest,j]))
  const groups = new Map()
  for (const {model,digest,data,ms,usage} of responses) {
    const job = inputs.get(digest)
    if (!job) throw Error('Unknown input digest')
    if (!groups.has(digest)) groups.set(digest,new Map())
    const group = groups.get(digest)
    if (group.has(model)) throw Error('Duplicate response')
    group.set(model,{model,status:job.score(data),ms,usage})
  }
  return [...groups].map(([digest,group])=>{
    if (group.size !== models.length) throw Error('Unpaired response')
    const {domain,method,size}=inputs.get(digest)
    return {digest,domain,method,size,rows:models.map(m=>group.get(m))}
  })
}
