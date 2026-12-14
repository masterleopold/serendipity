import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { collect, bodyFor, grade, hash } from './scope-study.mjs'
import { recordedCall } from './chain-study.mjs'
import { trialOrder } from './targets.mjs'
import { payload } from './subq.mjs'
import { fingerprint } from './dispatch-study.mjs'

const read = path => JSON.parse(readFileSync(path, 'utf8'))

// Keep query generation blind to the registry and the rest of the collection.
function queryBody(words, seeds) {
  const task = 'Suggest five distinct searches for additional papers reporting the same study as one or more of these reports. Use 3 to 8 distinctive study design or cohort words per query, copied from the supplied papers. No identifiers. Return only the queries.'
  const body = payload(task, JSON.stringify(seeds.map(i => words[i])), 'selectRecords')
  const properties = Object.fromEntries(Array.from({length:5}, (_, i) => ['q'+i, { type:'string' }]))
  body.response_format.json_schema.schema = { type:'object', required:Object.keys(properties), additionalProperties:false, properties }
  body.max_tokens = 4096
  return body
}

export function expandByClues(words, seeds, queries) {
  const docs = words.map(row => row.text.split(' '))
  const mean = docs.reduce((sum, terms) => sum + terms.length, 0) / docs.length
  const vocabulary = new Set(seeds.flatMap(i => docs[i]))
  const lists = queries.map(query => {
    const terms = [...new Set(query.toLowerCase().match(/[a-z]+/g))].filter(term => vocabulary.has(term))
    if (!terms.length) throw Error('No search terms grounded in the seed papers')
    const scores = new Float64Array(docs.length)
    for (const term of terms) {
      const tf = docs.map(doc => doc.reduce((n, word) => n + Number(term === word), 0))
      const df = tf.filter(Boolean).length
      const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5))
      tf.forEach((n, i) => scores[i] += idf * n * 2.2 / (n + 1.2 * (0.25 + 0.75 * docs[i].length / mean)))
    }
    return docs.map((_, i) => i).sort((a,b) => scores[b] - scores[a] || a - b)
  })
  const selected = new Set(seeds)
  for (let rank = 0; rank < docs.length; rank++) {
    for (const list of lists) {
      selected.add(list[rank])
      if (selected.size === 128) return [...selected].sort((a,b) => a-b)
    }
  }
  throw Error('Incomplete shortlist')
}

export async function runComparison(dir) {
  const plan = read(dir+'/plan.json')
  const docs = import.meta.dir+'/docs/'
  const prior = new Set()
  for (const file of readdirSync(docs).filter(f => f.endsWith('.json') && f !== 'horizon.json')) {
    for (const id of readFileSync(docs+file,'utf8').match(/\bNCT\d{8}\b|"\d{7,8}"/g) || []) prior.add(id.replaceAll('"',''))
  }
  const {index, words, eligible, sources} = collect(dir+'/fresh',plan,[...prior])
  const ids = words.map((_,i) => i)
  const order = trialOrder(words.map(r => ({period:r.period,sentences:[r.text]})))
  const seeds = order.slice(0,64)
  const top = order.slice(0,128).sort((a,b)=>a-b)
  const full = bodyFor(words,ids), fixed = bodyFor(words,top), query = queryBody(words,seeds)
  const lock = {plan,sources,eligible,index,words:fingerprint(words),seeds,top,
    code:hash(readFileSync(import.meta.path)),requests:[full,fixed,query].map(b=>fingerprint(b))}
  const save = (name,data) => writeFileSync(dir+'/'+name+'.json',JSON.stringify(data),{flag:'wx'})
  if (!existsSync(dir+'/lock.json')) save('lock',{time:new Date().toISOString(),lock})
  const before = read(dir+'/lock.json')
  // The first run stopped on grading search terms as groups. No inputs or requests changed.
  const resumed = before.lock.code === '67371a3950ff9d823e8727cc6aac705371aa9cf81eebe6d6f9e404408a96554b'
  const comparable = resumed ? {...lock, code:before.lock.code} : lock
  if (fingerprint(comparable)!==fingerprint(before.lock)) throw Error('Input changed')
  console.log('Locked',fingerprint(lock),index.length,eligible)
  const runs = []
  async function send(name, body, selection) {
    const path = dir+'/'+name
    if (existsSync(path+'.sent') && !existsSync(path+'.json')) throw Error('Unresolved submission')
    const result = await recordedCall(path,body)
    if (result.status !== 'answered') throw Error(result.status)
    const scores = name !== 'query' ? grade(result.answer,selection,index) : null
    runs.push({name,selection,...result,scores})
    console.log(name,result.usage,scores?.exact,scores?.mixed)
  }
  await send('full',full,ids)
  await send('fixed',fixed,top)
  await send('query',query,seeds)
  const selected = expandByClues(words,seeds,Object.values(runs[2].answer))
  await send('adaptive',bodyFor(words,selected),selected)
  save('horizon',{...before,runner:lock.code,runs})
}
if (import.meta.main && process.argv[2] === '--run') await runComparison(process.argv[3])
