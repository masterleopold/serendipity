import {readFileSync, writeFileSync, readdirSync, mkdirSync, linkSync, unlinkSync} from 'node:fs'
import {createHash, randomUUID} from 'node:crypto'
import {fingerprint} from './dispatch-study.mjs'
import {prepareGroups, score} from './group-study.mjs'
import {localGroups, tripleLists, splitPapers, periodGroupInput, decodePeriodGroups} from './trial-groups.mjs'
import {trialInput} from './targets.mjs'
import {payload, complete} from './subq.mjs'
import {estimateTokens} from './vault.mjs'

const docs = import.meta.dir + '/docs/'
const lab = import.meta.dir + '/.lab/'
const read = path => JSON.parse(readFileSync(path, 'utf8'))
function save(file, data) {
  // Publish complete records only. Never overwrite an existing paid attempt.
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temp, JSON.stringify(data) + '\n', {flag:'wx', mode:0o600})
    linkSync(temp,file)
  } finally {
    try { unlinkSync(temp) } catch (error) { if (error.code !== 'ENOENT') throw error }
  }
}
const protocol = '0a4fdfecb7903906662b36547fb330c6b7d7c6c2b3508d34ccd576c7cc6fca7a'
const lock = '170cdb8dc0e601fc0c096638ff8223e813d38287c5e7884764067a5a28a35ad9'
const archive = '6518a7d79156949d90b9916b24cdd633feb26de942c31ddbafa92032340dd5fd'
const periods = ['2017 TO 2021', '2022 TO 2025']
const query = years => 'SRC:MED AND HAS_ABSTRACT:Y AND ABSTRACT:NCT* AND TITLE_ABS:"heart failure" AND PUB_YEAR:[' + years + ']'
const file = years => lab + years.slice(0,4) + '.json'
const codes = text => [...text.matchAll(/\bNCT[\s:#-]*(\d{8})\b/gi)].map(m => 'NCT' + m[1])

function prior() {
  const excluded = new Set()
  for (const name of readdirSync(docs)) {
    if (!/\.(json|csv)$/.test(name) || name.startsWith('holdout-')) continue
    const text = readFileSync(docs + name, 'utf8')
    for (const id of text.match(/(?<!\d)\d{8}(?!\d)/g) || []) excluded.add(id)
    for (const code of codes(text)) excluded.add(code)
  }
  return excluded
}

export function sample(pages, excluded) {
  const seen = new Set(), counts = []
  const blocks = pages.map(({hitCount, request, resultList}, i) => {
    if (request.queryString !== query(periods[i]) || resultList.result.length !== 750)
      throw Error('Unexpected Europe PMC page')
    const countsHere = {hitCount, duplicate:0, unsuitable:0, prior:0}
    const rows = []
    for (const {pmid, pubYear, title, abstractText} of resultList.result) {
      if (!/^\d{8}$/.test(pmid) || !(pubYear >= (i ? 2022 : 2017) && pubYear <= (i ? 2025 : 2021)))
        throw Error('Unexpected PMID or year')
      if (seen.has(pmid)) { countsHere.duplicate++; continue }
      seen.add(pmid)
      const sentences = [title, abstractText].map(s => (s || '').replace(/<[^>]+>/g, ' ').trim())
      const ids = new Set(codes(sentences.join(' ')))
      if (ids.size !== 1 || !sentences.every(Boolean)) { countsHere.unsuitable++; continue }
      const [code] = ids
      if (excluded.has(pmid) || excluded.has(code)) { countsHere.prior++; continue }
      rows.push({pmid, code, period:i ? 'later' : 'earlier', sentences})
    }
    counts.push({...countsHere, survivors:rows.length})
    return rows.sort((a,b) => fingerprint(a.pmid).localeCompare(fingerprint(b.pmid))).slice(0,500)
  })
  const papers = []
  for (let i = 0; i < 500; i += 4)
    for (const block of blocks) papers.push(...block.slice(i,i+4))
  return {papers, counts}
}

function prepare() {
  const {papers, counts} = sample(periods.map(years => read(file(years))), prior())
  const {words, requests, order} = prepareGroups(papers, true)
  const split = new Set(splitPapers(words))
  if (split.size !== 128) throw Error('Incomplete split')
  const rows = trialInput(words.flatMap((r,i) => split.has(i) ? [{...r,i}] : []))
  const {task, corpus} = periodGroupInput(rows)
  requests.push({method:'split', ids:rows.map(r => r.i), body:payload(task, corpus, 'trialByPeriod')})
  const arms = requests.map(({method, ids, body}) => {
    body.stream = true
    return {method, ids, digest:fingerprint(body), input:estimateTokens(JSON.stringify(body)) + 1000, output:body.max_tokens}
  })
  const index = papers.map(({pmid, code, period}, i) => ({pmid, code, period, rank:order.indexOf(i)+1}))
  const plan = {protocol, counts, source:fingerprint(papers), masked:fingerprint(words), index, arms}
  return {plan, requests, words}
}

async function download() {
  mkdirSync(lab, {recursive:true})
  for (const years of periods) {
    const params = new URLSearchParams({query:query(years), format:'json', pageSize:'750', resultType:'core'})
    const response = await fetch('https://www.ebi.ac.uk/europepmc/webservices/rest/search?' + params)
    if (!response.ok) throw Error('Europe PMC ' + response.status)
    save(file(years), await response.json())
  }
}

function checkProtocol() {
  if (createHash('sha256').update(readFileSync(docs + 'holdout-protocol.md')).digest('hex') !== protocol)
    throw Error('Changed protocol')
}

if (import.meta.main && process.argv[2] === '--freeze') {
  checkProtocol()
  const {plan} = prepare()
  save(docs + 'holdout-plan.json', plan)
  console.log(fingerprint(plan), plan.counts, plan.arms.map(({method,input,output}) => ({method,input,output})))
}

function verify(plan) {
  checkProtocol()
  if (fingerprint(plan) !== lock) throw Error('Changed holdout plan')
  const excluded = prior()
  if (plan.index.some(({pmid, code}) => excluded.has(pmid) || excluded.has(code)))
    throw Error('Prior collection overlap')
}

function predictions({plan, words}) {
  return plan.arms.map(({method, ids}) => {
    const selected = [...ids].sort((a,b) => a-b)
    const rows = selected.map(i => words[i])
    const map = picks => picks.map(p => p.ids.map(i => ids.indexOf(selected[i]) + 1))
    return {method, reciprocal:map(localGroups(rows).picks),
      triples:map(tripleLists(rows)[0].ranked.filter(p => p.picked))}
  })
}

export function evaluate(plan, local) {
  const {index, arms} = plan
  const eligible = [...new Set(index.map(p => p.code))].flatMap(code => {
    const ids = index.flatMap((p,i) => p.code === code ? [i] : [])
    if (ids.length < 3 || new Set(ids.map(i => index[i].period)).size < 2) return []
    const depth = Math.max(...ids.map(i => index[i].rank))
    const retained = arms.filter(a => ids.every(i => a.ids.includes(i))).map(a => a.method)
    return [{code, depth, retained, pmids:ids.map(i => index[i].pmid)}]
  })
  const depth = [32,64,128,256,512].map(k => ({k:Math.min(k,index.length), covered:eligible.filter(f => f.depth <= k).length}))
  const results = arms.map(({method,ids},i) => {
    if (local[i].method !== method) throw Error('Mismatched predictions')
    const grade = picks => {
      const answer = {groups:picks.map(ids => ({ids, reason:'local'}))}
      return summary(score(answer, ids, index))
    }
    return {method, size:ids.length, covered:eligible.filter(f => f.retained.includes(method)).length,
      reciprocal:grade(local[i].reciprocal), triples:grade(local[i].triples)}
  })
  return {eligible, depth, results}
}

function summary({exact, partial, mixed, excluded, empty, picks}) {
  return {exact, partial, mixed, excluded, empty,
    slots:picks.map(({slot,status,members,missing}) => ({
      slot,status,pmids:members.map(p => p.pmid),missing:missing.map(p => p.pmid),
    }))}
}

export function replay(plan = read(docs + 'holdout-plan.json'), local = read(docs + 'holdout-local.json')) {
  verify(plan)
  if (fingerprint(local) !== archive) throw Error('Changed local predictions')
  return evaluate(plan, local)
}

if (import.meta.main && process.argv[2] === '--local') {
  const prepared = prepare()
  verify(prepared.plan)
  const local = predictions(prepared)
  save(docs + 'holdout-local.json', local)
  console.log(fingerprint(local))
  console.log(JSON.stringify(evaluate(prepared.plan, local), (key,value) => key === 'slots' ? undefined : value))
}

export function quote(arms, count, inputRate, outputRate, budget) {
  if (![2,4].includes(count) || ![inputRate, outputRate, budget].every(n => Number.isFinite(n) && n > 0))
    throw Error('Expected 2 or 4 calls, positive input and output USD per million and a positive total budget')
  const costs = arms.slice(0,count).map(({input,output}) => (input * inputRate + output * outputRate) / 1e6)
  const total = costs.reduce((s,n) => s+n, 0)
  if (!Number.isFinite(total) || total > budget) throw Error('Estimated total exceeds budget')
  return {costs,total}
}

export function gradeSavant(plan, i, answer) {
  const {ids} = plan.arms[i]
  const decoded = decodePeriodGroups(answer, ids.map(j => plan.index[j]))
  return summary(score(decoded, ids, plan.index))
}

export function replaySavant(attempts = read(docs + 'holdout-savant.json')) {
  const plan = read(docs + 'holdout-plan.json')
  verify(plan)
  if (fingerprint(attempts) !== 'f30866454c6209a79c14e1f256ce53c73f829ed5ba980752f113f872f385650a') throw Error('Changed Savant recording')
  return plan.arms.map(({method,digest},i) => {
    const r = attempts[i]
    if (!r) return {method,status:'unrun'}
    if (r.method !== method || r.digest !== digest) throw Error('Different request')
    const {status,usage,ms} = r
    return {method,status,usage,ms,...(status === 'answered' ? gradeSavant(plan,i,r.answer) : {})}
  })
}

export async function replayNeighbors(graph = read(docs + 'holdout-neighbors.json')) {
  const {evaluateGraph} = await import('./discovery-check.mjs')
  const plan = read(docs + 'holdout-plan.json')
  verify(plan)
  if (fingerprint(graph) !== 'a5ee56a9ba8b64140a0cef6cc408ac0af7153cb54050ddd978bc8226b1c5a201') throw Error('Changed neighbors')
  return ['bm25','dense','hybrid','forward','reverse'].map(method => {
    const result = evaluateGraph(graph[method],plan.index,method)
    return {method,available:result.available,depth:result.depth,...summary(result)}
  })
}

async function sendStudy([count, inputRate, outputRate, budget]) {
  const {plan,requests} = prepare()
  verify(plan)
  const {costs} = quote(plan.arms, count, inputRate, outputRate, budget)
  const key = process.env.SUBQ_API_KEY
  if (!key?.trim()) throw Error('Missing SUBQ_API_KEY')
  let spent = 0
  for (let i = 0; i < count; i++) {
    const {method,digest} = plan.arms[i]
    const stem = lab + 'holdout-' + method
    if (spent + costs[i] > budget) throw Error('Insufficient remaining budget')
    const start = Date.now()
    const attempt = {method,digest,started:new Date(start).toISOString()}
    save(stem + '.sent', attempt)
    try {
      const answer = await complete({key,body:requests[i].body,signal:new AbortController().signal,
        onRetry() { throw Error('No retries') },
        onUsage({prompt_tokens:input,completion_tokens:output}) { attempt.usage = {input,output} },
      })
      const graded = gradeSavant(plan,i,answer)
      // Keep slot structure and validity without publishing model prose.
      const clean = {}
      for (let n = 1; n <= 5; n++) {
        const {earlier,later,reason} = answer['group'+n]
        if (![...earlier,...later].every(Number.isSafeInteger)) throw Error('Invalid IDs')
        clean['group'+n] = {earlier,later,reason:reason.length > 4000 ? 'x'.repeat(4001) : reason.trim() ? 'x' : ''}
      }
      if (fingerprint(graded) !== fingerprint(gradeSavant(plan,i,clean))) throw Error('Changed score')
      attempt.answer = clean
      const {input,output} = attempt.usage || {}
      if (![input,output].every(n => Number.isSafeInteger(n) && n > 0)) throw Error('Missing usage')
      spent += (input * inputRate + output * outputRate) / 1e6
      attempt.status = 'answered'
    } catch (error) {
      attempt.status = error.code === 'generation_length' ? 'length' : 'failed'
    }
    attempt.ms = Date.now() - start
    save(stem + '.json', attempt)
    console.log(method,attempt.status,attempt.usage,spent)
    if (attempt.status !== 'answered') throw Error('Stopped after failed call')
    console.log(gradeSavant(plan,i,attempt.answer))
  }
}

if (import.meta.main) {
  const [, , action, ...args] = process.argv
  if (!action) console.log(JSON.stringify(replay(),null,2))
  else if (action === '--savant') console.log(JSON.stringify(replaySavant(),null,2))
  else if (action === '--neighbors') console.log(JSON.stringify(await replayNeighbors(),null,2))
  else if (action === '--download') await download()
  else if (action === '--verify' || action === '--masked') {
    const prepared = prepare()
    verify(prepared.plan)
    replay(prepared.plan,predictions(prepared))
    if (action === '--masked') save(lab + 'holdout-masked.json', prepared.words.map(({text,period}) => ({text,period})))
    console.log('Verified source, masking, rankings, request bodies and predictions')
  } else if (action === '--send' && args.length === 4) await sendStudy(args.map(Number))
  else if (!['--freeze','--local'].includes(action)) throw Error('Unknown command or missing arguments')
}
