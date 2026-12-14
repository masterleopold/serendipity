import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { ordered, request, debateRanking } from './counter-study.mjs'
import { recordedCall } from './chain-study.mjs'
import { fingerprint } from './dispatch-study.mjs'

const work = '.lab/resolve/'
const read = name => JSON.parse(readFileSync(name, 'utf8'))
const save = (name, data) => writeFileSync(work + name + '.json', JSON.stringify(data, null, 2) + '\n', {flag:'wx'})
const fields = ['law', 'politics']
const views = ['full', 'top32', 'top96']
const keys = Array.from({length:16}, (_,i) => 'claim'+(i+1))
const instruction = ' Each claim has its own list of candidates. Choose only among those candidates for that claim.'
const pinned = '4f3e24f59ab839eec4603e603677234b953a565d32a11729c4ce6727dd831404'
const group = i => keys.slice(i*4, i*4+4)

function subset(parts) {
  const body = request(Object.fromEntries(parts.map(p => [p.key, p.claim])), [])
  body.messages[1].content = JSON.stringify(parts)
  body.messages[2].content += instruction
  return body
}

// The third arm is a comparator only. It never supplies an answer to the combined method.
export function resolveChoice(full, short, tie) {
  if (full === null && short === null) return {path:'none', id:null}
  if (full === null) return {path:'short only', id:short}
  if (short === null) return {path:'full only', id:full}
  if (short === full) return {path:'agree', id:full}
  if (tie === undefined) return {path:'review', id:null}
  return tie === short || tie === full ? {path:'reviewed', id:tie} : {path:'unresolved', id:null}
}

function prepare(dir) {
  const pool = ordered(dir,'corpus',fields)
  const sample = ordered(dir,'queries',fields).slice(0,16)
  const claims = sample.map(r=>r.text)
  const documents = pool.filter(r=>!claims.includes(r.text))
  const rows = documents.map(({text},i)=>({id:i+1,text}))
  if (pool.length !== 1898 || sample.length !== 16 || new Set(claims).size !== 16) throw Error('Unexpected archive')
  const ranks = debateRanking(rows,claims)
  const select = (key, ids) => ({
    key, claim:claims[keys.indexOf(key)], candidates:ids.map(n=>rows[n-1]),
  })
  const tasks = []
  for (let i=0; i<4; i++) {
    const names = group(i)
    tasks.push({name:'full'+i, names, body:request(Object.fromEntries(names.map(key=>[key,claims[keys.indexOf(key)]])),rows)})
    for (const n of [32,96]) {
      const parts = names.map(key=>select(key,ranks[keys.indexOf(key)].slice(0,n).sort((a,b)=>a-b)))
      tasks.push({name:'top'+n+i, names, body:subset(parts)})
    }
  }
  const plan = {
    dataset:'BEIR ArguAna', fields, pool:fingerprint(pool), original:pool.length, size:rows.length,
    sample:sample.map(r=>r.key), claims:fingerprint(claims), ranks:fingerprint(ranks),
    selection:'First 16 queries by counter-v1 hash order. Remove exact cleaned copies of any claim globally. Same four claims and archive order in every arm. Full, BM25 top 32, BM25 top 96.',
    delivery:'Start with one group of three calls. Stop if none returns usable IDs or if a request errors. One attempt each. Count length failures as missing. No repair of incomplete batches.',
    routing:'Combine full and top 32 only. If only one has an in-list ID use it. Keep agreement. Send disagreements in one call, only original claims with the two original documents in numeric ID order. No method labels, no scores. Abstain on invalid decision. Never use top 96 to choose.',
    score:'Exact paired ID per claim, including failures, abstentions and absent positives as zero. Compare with full, 32, 96 and full with fallback alone. Open labels after all calls. No oracle selection.',
    arbitration:[fingerprint(subset.toString()), fingerprint(resolveChoice.toString()), fingerprint(reviewTask.toString())],
    requests:tasks.map(t=>[t.name,fingerprint(t.body)]),
  }
  return {plan, tasks, documents, ranks, select, dir, claims}
}

function validate(task, record) {
  const {body,names} = task
  if (!record || record.digest !== fingerprint(body) || !(record.ms>0) || !(record.usage?.input>0) ||
      !(record.usage.output>0 && record.usage.output<=body.max_tokens)) throw Error('Receipt mismatch '+task.name)
  if (record.status === 'length' && !record.answer && record.usage.output===body.max_tokens) return
  if (record.status !== 'answered' || !record.answer || Object.keys(record.answer).length!==names.length ||
      !names.every(k=>Number.isSafeInteger(record.answer[k]))) throw Error('Incomplete response '+task.name)
}

function picks(study, runs) {
  return keys.map((key,i)=>Object.fromEntries(views.map(view=>{
    const id = runs[view+Math.floor(i/4)]?.answer?.[key]
    const rank = study.ranks[i].indexOf(id)
    return [view, rank>=0 && (view==='full' || rank<Number(view.slice(3))) ? id : null]
  })))
}

function reviewTask(study, runs) {
  const parts = []
  picks(study,runs).forEach(({full,top32},i)=>{
    if (resolveChoice(full,top32).path==='review')
      parts.push(study.select(keys[i],[full,top32].sort((a,b)=>a-b)))
  })
  if (!parts.length) return null
  return {name:'review', names:parts.map(p=>p.key), body:subset(parts)}
}

function loadGroup(study,n,runs,data) {
  for (const t of study.tasks.slice(n*3,n*3+3)) {
    const record = data ? data.runs[t.name] : read(work+t.name+'.json')
    validate(t,record)
    runs[t.name] = record
  }
  if (n===0 && !picks(study,runs).slice(0,4).some(row=>views.some(v=>row[v]!==null))) throw Error('No usable pilot')
}

async function send(t) {
  const row = await recordedCall(work+t.name,t.body)
  console.log(t.name,row.status,row.usage.input,row.usage.output,row.ms)
  validate(t,row)
}

async function measure(study, pilot) {
  if (fingerprint(read(work+'plan.json'))!==pinned) throw Error('Plan mismatch')
  const runs = {}
  if (pilot) {
    await Promise.all(study.tasks.slice(0,3).map(send))
    loadGroup(study,0,runs)
    return
  }
  loadGroup(study,0,runs)
  // Start the longer requests first. No further wave after a rejected request.
  for (const wave of [[3,6,9,4,5,8],[7,10,11]]) {
    const results = await Promise.allSettled(wave.map(i=>send(study.tasks[i])))
    const error = results.find(r=>r.status==='rejected')
    if (error) throw error.reason
  }
  for (const n of [1,2,3]) loadGroup(study,n,runs)
  const task = reviewTask(study,runs)
  if (task) await send(task)
}

const release = import.meta.dir+'/docs/resolve.json'
const digest = 'e701f135bb2ee17d9385e1f07740b6c8a09a8e1020c8c7612edd84e21aea5694'
const methods = ['top32','top96','full','fallback','combined']

function grade(study, record) {
  if (fingerprint(study.plan)!==pinned) throw Error('Study drift')
  const runs = {}
  for (let n=0; n<4; n++) loadGroup(study,n,runs,record)
  const review = reviewTask(study,runs)
  if (review) {
    runs.review = record ? record.runs.review : read(work+'review.json')
    validate(review,runs.review)
  }
  // Only read the labels once the final comparison is locked.
  const labels = readFileSync(study.dir+'/qrels/test.tsv','utf8').trim().split(/\r?\n/).slice(1).map(line=>line.split('\t'))
  const cases = picks(study,runs).map((answers,i)=>{
    const matches = labels.filter(([key,,score])=>key===study.plan.sample[i] && Number(score)>0)
    if (matches.length!==1) throw Error('Ambiguous or missing label')
    const target = study.documents.findIndex(row=>row.key===matches[0][1])+1 || null
    const rank = target===null ? null : study.ranks[i].indexOf(target)+1
    return {target,rank,...answers}
  })
  return {plan:study.plan,runs,cases}
}

export function replayResolution(data=read(release)) {
  if (fingerprint(data)!==digest || fingerprint(data.plan)!==pinned) throw Error('Unexpected resolution study')
  const {runs,cases} = data
  const rows = cases.map(({target,rank,full,top32,top96},i)=>{
    const choice = resolveChoice(full,top32,runs.review?.answer?.[keys[i]] ?? null)
    const selected = {top32,top96,full,fallback:full??top32,combined:choice.id}
    const matched = Object.fromEntries(methods.map(m=>[m,target!==null && selected[m]===target]))
    const capped = views.filter(v=>runs[v+Math.floor(i/4)].status==='length')
    return {slot:i+1,target,rank,selected,matched,path:choice.path,capped}
  })
  const total = methods.map(method=>{
    const calls = Object.entries(runs).filter(([name])=>{
      const arm = name==='review' ? 'review' : name.slice(0,-1)
      if (method==='combined') return arm!=='top96'
      if (method==='fallback') return arm==='top32' || arm==='full'
      return arm===method
    }).map(([,receipt])=>receipt)
    return {
      method,matches:rows.filter(r=>r.matched[method]).length,
      selected:rows.filter(r=>r.selected[method]!==null).length,
      calls:calls.length,input:calls.reduce((n,r)=>n+r.usage.input,0),output:calls.reduce((n,r)=>n+r.usage.output,0),
    }
  })
  return {rows,total,size:data.plan.size}
}

if (import.meta.main) {
  const [action,dir] = process.argv.slice(2)
  if (!action) {
    const {rows,total}=replayResolution()
    console.table(total)
    console.table(rows.map(r=>({slot:r.slot,expected:r.target,rank:r.rank,...r.selected,path:r.path})))
    process.exit(0)
  }
  const study = prepare(dir)
  if (action==='--freeze') {
    mkdirSync(work,{recursive:true})
    save('plan',study.plan)
    console.log(fingerprint(study.plan),study.plan.size)
  } else {
    if (fingerprint(study.plan)!==pinned) throw Error('Plan drift')
    if (action==='--pilot' || action==='--finish') await measure(study,action==='--pilot')
    else if (action==='--score') {
      const result=grade(study)
      save('scored',result)
      console.log(fingerprint(result))
    } else if (action==='--verify' || action==='--inspect') {
      const result=read(release)
      const {rows}=replayResolution(result)
      if (fingerprint(grade(study,result))!==digest) throw Error('Changed responses, rankings or labels')
      if (action==='--inspect') {
        const row = rows.find(r=>String(r.slot)===process.argv[4])
        if (!row) throw Error('Choose a claim from 1 to 16')
        const ids = new Set([row.target,...Object.values(row.selected)])
        const sources = [...ids].filter(id=>id!==null).map(id=>({id,...study.documents[id-1]}))
        console.log(JSON.stringify({claim:study.claims[row.slot-1],...row,sources},null,2))
      } else console.log('Verified '+Object.keys(result.runs).length+' requests, 16 claims and routing decisions')
    } else throw Error('Unknown command')
  }
}
