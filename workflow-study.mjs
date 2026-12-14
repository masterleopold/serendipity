import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { analyze, extract } from './app.mjs'
import { publicInputs } from './public-coverage.mjs'
import { acceptedCount, batches, combine, discoveryLimit, matchingLines, matchesLocation, trialEvidence } from './vault.mjs'

const root = import.meta.dir
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const signal = new AbortController().signal
const save = (file,data) => writeFileSync(file,JSON.stringify(data),{flag:'wx',mode:0o600})
const cases = ['business-auto','business-full','patent-auto','drug-auto','drug-full']

export function citationCoverage(notes, targets, report) {
  const refs = [...trialEvidence(report).values()]
  const verified = refs.filter(r=>notes.some(n=>matchesLocation(n,r.path,Number(r.number),r.quote)))
  return {citations:refs.length,verified:verified.length,
    cited:targets.filter(path=>verified.some(r=>r.path===path))}
}

export async function workflowPlans() {
  const {sets,corpora} = await publicInputs()
  if (hash(sets)!==hash(await Bun.file(root+'/docs/public-coverage.json').json())) throw Error('Changed public sources')
  const plans = []
  for (const name of cases) {
    const [lens,mode] = name.split('-')
    const domain = ['business','patent','drug'].indexOf(lens)
    const source = corpora[domain].map(n=>({...n,line:1}))
    const items = source.map(n=>({path:n.path,file:new Blob([n.text])}))
    const bytes = items.reduce((sum,n)=>sum+n.file.size,0)
    const limit = discoveryLimit(lens,'auto',bytes,items.length,mode==='auto'?'detailed':'standard')
    const groups = []
    for await (const group of batches(items,signal,limit)) groups.push(group)
    const {targets,runs} = sets[domain]
    const revisit = runs[0].query
    if (name==='business-auto') {
      const matches = matchingLines(groups[0],revisit)
      if (!matches || groups.length!==1) throw Error('Expected local filtering')
      groups[0]=matches
    }
    if (groups.length!==(name==='drug-auto'?10:1)) throw Error('Unexpected call count')
    plans.push({name,lens,revisit,groups,source,targets,limit})
  }
  // Keep the original revisit run replayable under its original request digest.
  const baseline = plans.find(p=>p.name==='patent-auto')
  plans.push({...baseline,name:'patent-topic'})
  return plans
}

async function measure(plan, live) {
  const {name,lens,source,groups,targets,revisit,limit} = plan
  const focus = name==='patent-topic' ? {patentTopic:revisit} : {revisit}
  const options = {session:crypto.randomUUID(),onRetry(){throw Error('Retry disabled')}}
  const calls = []
  async function step(label,input,execute) {
    let path = root+'/.lab/workflow-v1-'+name+'-'+label
    const digest = hash(input)
    if (name==='drug-auto' && label==='extract2' && await Bun.file(path).exists()) {
      const original = await Bun.file(path).json()
      if (original.failure==='Invalid extraction response.' && original.digest===digest &&
          (process.argv.includes('--retry-third') || await Bun.file(path+'-retry').exists())) {
        const u = original.usage
        calls.push({label,ms:original.ms,input:u.prompt_tokens,output:u.completion_tokens,
          cached:u.prompt_tokens_details?.cached_tokens??0,failure:original.failure})
        path+='-retry'
      }
    }
    if (!(await Bun.file(path).exists())) {
      if (!live) throw Error('Not measured')
      const start = Date.now()
      // An interrupted request can still be billed.
      save(path+'.sent',{digest,start})
      let usage, result, failure
      try {
        result = await execute(input,signal,u=>{usage=u},options)
        if (result.html) delete result.html
      } catch (error) {
        failure = error.message.slice(0,200)
      }
      save(path,{digest,usage,result,failure,ms:Date.now()-start})
    }
    const record = await Bun.file(path).json()
    if (record.digest!==digest) throw Error('Stale measurement')
    const {usage,ms,failure,result} = record
    calls.push({label,ms,input:usage?.prompt_tokens,output:usage?.completion_tokens,
      cached:usage?.prompt_tokens_details?.cached_tokens??0})
    console.log(name,label,ms,failure?'failed':'saved')
    if (failure || !usage) throw Error(failure||'Missing usage')
    return result
  }
  let prepared = {notes:groups[0]}
  if (groups.length>1) {
    const results = []
    for (const [i,notes] of groups.entries()) {
      const excerpts = await step('extract'+i,{notes,lens,consent:true,leads:[]},extract)
      if (!excerpts.every(q=>q.text && notes.some(n=>matchesLocation(n,q.path,q.line,q.text))))
        throw Error('Invalid source location')
      results.push(excerpts)
    }
    prepared = {...combine(results,limit),batchCount:groups.length,passes:1,fileCount:source.length}
    if (new Set(prepared.notes.map(n=>n.path)).size<2) throw Error('Insufficient evidence')
  }
  const prior = []
  for (let i=0;i<2;i++) {
    const data = await step('run'+i,{lens,...prepared,count:1,consent:true,step:true,prior,...focus},analyze)
    if (data.checkpoint) {
      prior.push(data.checkpoint)
      continue
    }
    const sum = field => calls.reduce((total,call)=>total+call[field],0)
    const totals = {ms:sum('ms'),input:sum('input'),output:sum('output'),cached:sum('cached')}
    return {name,calls,totals,accepted:acceptedCount(data),rejected:data.rejected.length,
      available:targets.filter(path=>prepared.notes.some(n=>n.path===path)),
      targets,...citationCoverage(source,targets,data.report)}
  }
  throw Error('Unexpected checkpoint')
}

if (import.meta.main) {
  const plans = await workflowPlans()
  const live = process.argv.includes('--live')
  const selected = plans.filter(p=>process.argv.includes(p.name))
  for (const plan of selected) {
    const result = await measure(plan,live)
    console.log(JSON.stringify(result))
    if (live) await Bun.write(root+'/.lab/workflow-v1-'+plan.name+'-summary.json',JSON.stringify(result,null,2))
  }
  if (!selected.length) console.log(plans.map(p=>[p.name,p.groups.length,p.groups.flat().length]))
}
