import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { publicInputs } from './public-coverage.mjs'
import { numberedPassages, planBatches, metrics, checkMatches } from './public-study.mjs'
import { scoreLiterature } from './literature-study.mjs'
import { loadKey } from './serendipity.mjs'
import { complete, payload } from './subq.mjs'
import { estimateTokens } from './vault.mjs'

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const root = import.meta.dir
const save = (file, data) => writeFileSync(file, JSON.stringify(data), {flag:'wx',mode:0o600})
let key
async function request(name, body, live) {
  const digest = hash(body)
  const path = root + '/.lab/batch-v1-' + name
  if (!(await Bun.file(path).exists())) {
    if (!live || await Bun.file(path+'.sent').exists()) return null
    key ??= loadKey()
    const start = Date.now()
    save(path+'.sent',{digest,start})
    let usage, data, failure
    try {
      data = await complete({ key, body, signal:new AbortController().signal,
        onUsage:u => { usage=u }, onRetry:() => { throw Error('No retry') } })
    } catch (err) {
      failure = /ran out of output/.test(err.message) ? 'length' : 'unresolved'
    }
    save(path,{digest,data,failure,usage,ms:Date.now()-start})
  }
  const record = await Bun.file(path).json()
  if (record.digest !== digest) throw Error('Changed request')
  console.log(name,record.failure ?? record.data?.locations?.length ?? 'review',JSON.stringify(metrics(record)))
  return record
}

export function selectEntries(entries, data) {
  if (!Array.isArray(data?.indices)) return null
  const ids = [...new Set(data.indices)]
  if (ids.some(i => !Number.isInteger(i) || i<0 || i>=entries.length)) return null
  return ids.map(i => entries[i])
}

async function study(domain, notes, set, refs, live) {
  const trials = domain===2
  const query = set.runs[0].query
  const batches = planBatches(notes,trials,query)
  if (batches.length!==10) throw Error('Unexpected batch count')
  const records = []
  const queue = [...batches.keys()]
  async function worker() {
    while (queue.length) {
      const i = queue.shift()
      const b = batches[i]
      const rec = await request(domain+'-'+i,b.body,live)
      const result = rec?.data ? b.decode(rec.data) : null
      records[i] = {offset:b.offset,count:b.count,...metrics(rec??{}),failure:rec?.failure,result}
    }
  }
  await Promise.all([worker(),worker()])
  const entries = records.flatMap(r=>r.result?.entries??[]).filter(e=>{
    const text = notes[e.id??e.document].text
    return text.includes(e.quote) && e.quote.length >= (trials?30:12) && e.quote.length <= (trials?350:500)
  })
  const score = list => trials ? scoreLiterature(notes,refs,list) : checkMatches(notes,set.targets,list,true)
  const completed = records.filter(r=>r.result).length
  const sources = new Set(entries.map(e=>e.id??e.document)).size
  const status = completed===10 ? score(entries) : null
  let review, selected
  if (status && sources>=2) {
    const body = payload('Review the combined extracts from all batches for this question: '+query+
      (trials ? '. Retain randomized primary trials with a fracture risk estimate and confidence interval, including null findings. Exclude reviews. Do not provide advice.'
        : '. Retain each distinct Advanced Paste launch or new capability. Exclude maintenance and fixes.')+
      ' Return indices of all qualifying extracts using the index field. Keep distinct evidence across documents. Never use document IDs as indices.',
      JSON.stringify(entries.map((entry,index)=>({index,...entry}))),'selectRecords')
    body.max_tokens = 8000
    if (estimateTokens(JSON.stringify(body))>50000) throw Error('Review exceeds budget')
    review = await request(domain+'-review',body,live)
    selected = selectEntries(entries,review?.data)
  }
  const row = {domain,completed,sources,quotes:entries.length,status,selected:selected?.length,
    reviewed:selected ? score(selected) : null,review:review && {...metrics(review),failure:review.failure},
    batches:records.map(({result,...r})=>({...r,returned:result?.entries.length,rejected:result?.rejected}))}
  console.log(JSON.stringify({...row,batches:undefined}))
  return row
}

export function productCandidates(notes, query) {
  return notes.flatMap(({text},document)=>numberedPassages(text,false)
    .filter(p=>p.length>=12 && p.toLowerCase().includes(query.toLowerCase()))
    .map(quote=>({document,quote})))
}

async function product(notes,set,live) {
  const query = set.runs[0].query
  const batches = planBatches(notes,false,query)
  const pilot = await request('0-5',batches[5].body,false)
  if (!pilot?.data || batches[5].decode(pilot.data).entries.length) throw Error('Unexpected pilot')
  const entries = batches.flatMap(b=>productCandidates(notes.slice(b.offset,b.offset+b.count),query)
    .map(e=>({...e,document:e.document+b.offset})))
  const sources = new Set(entries.map(e=>e.document)).size
  const body = payload('Select releases introducing Advanced Paste or adding new Advanced Paste capabilities. Retain distinct changes across versions. Ignore maintenance and fixes. Return the row numbers as indices. Review every passage.',
    JSON.stringify(entries.map((e,row)=>({row,...e}))),'selectRecords')
  body.max_tokens=8000
  if (sources<2 || estimateTokens(JSON.stringify(body))>50000) throw Error('Check candidate set')
  const rec = await request('0-review',body,live)
  const chosen = selectEntries(entries,rec?.data)
  return {domain:0,local:true,pilot:metrics(pilot),sources,quotes:entries.length,
    status:checkMatches(notes,set.targets,entries,true),selected:chosen?.length,
    reviewed:chosen ? checkMatches(notes,set.targets,chosen,true):null,review:metrics(rec??{})}
}

if (import.meta.main) {
  const {sets,corpora} = await publicInputs()
  if (hash(sets)!==hash(await Bun.file(root+'/docs/public-coverage.json').json())) throw Error('Changed inputs')
  const refs = (await Bun.file(root+'/docs/literature-results.json').json()).studies[0].refs
  const live = process.argv.includes('--live')
  const rows = await Promise.all([product(corpora[0],sets[0],live),study(2,corpora[2],sets[2],refs,live)])
  console.log(JSON.stringify(rows[0]))
  if (process.argv.includes('--publish')) {
    if (!rows[0].review.ms || rows[1].batches.some(b=>b.ms==null)) throw Error('Missing measurements')
    await Bun.write(root+'/docs/public-batches.json',JSON.stringify({digest:hash(sets),rows},null,2)+'\n')
  }
}
