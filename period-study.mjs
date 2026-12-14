import {readFileSync} from 'node:fs'
import {rankNeighbors} from './open-lineage.mjs'
import {fingerprint} from './dispatch-study.mjs'
import {trialSet,topics} from './trial-links.mjs'
import {trialInput,trialPeriods,maskedPapers,trialOrder,trialTask,trialCorpus,checkTrialAnswer} from './targets.mjs'
import {payload} from './subq.mjs'

// The frozen requests predate masking KCT and ACTRN. Replay must preserve their exact bytes.
const recorded={recorded:true}
const read=path=>JSON.parse(readFileSync(path,'utf8'))

export function periodPlan(dir,grouped=true) {
  const byId=new Map()
  for(const topic of Object.keys(topics)){
    const source=read(dir+'/'+topic+'.json')
    const dates=new Map(source.resultList.result.map(r=>[r.pmid,r]))
    for(const p of trialSet(source,topic)){
      const {firstPublicationDate:date,firstIndexDate}=dates.get(p.pmid)
      const prior=byId.get(p.pmid)
      if(prior&&(prior.date!==date||prior.firstIndexDate!==firstIndexDate||prior.code!==p.code))throw Error('Inconsistent metadata')
      if(!prior)byId.set(p.pmid,{...p,date,firstIndexDate,key:fingerprint(p.pmid)})
    }
  }
  const cutoff=2022
  const papers=trialPeriods([...byId.values()].sort((a,b)=>a.key<b.key?-1:1),cutoff,'2025-12-31')
  if(papers.length!==1136)throw Error('Different source set '+papers.length)
  const masked=maskedPapers(papers,recorded)
  const order=trialOrder(masked)
  const ranks=new Map(order.map((i,k)=>[i,k+1]))
  const index=papers.map(({pmid,date,period,code,sentences},i)=>({pmid,date,period,code,count:sentences.length,rank:ranks.get(i)??null}))
  const requests=[papers.length,128].map(n=>{
    const subset=index.flatMap((r,i)=>n===papers.length||r.rank&&r.rank<=n?[{period:r.period,i}]:[])
    const ids=(grouped?trialInput(subset):subset).map(r=>r.i)
    if(ids.length!==n)throw Error('Short selection')
    const rows=maskedPapers(ids.map(i=>papers[i]),recorded)
    const body=payload(trialTask(rows),trialCorpus(rows,recorded),'trialPairs')
    if(/NCT[\s:#-]*\d{8}|\b\d{8}\b/i.test(JSON.stringify(body)))throw Error('Unmasked identifier')
    return {ids,digest:fingerprint(body),body}
  })
  const stop=grouped?'truncated or empty':'truncated, invalid or empty'
  const plan={cutoff,index,masked:fingerprint(masked),arms:requests.map(({body,...arm})=>arm),
    score:'Same hidden NCT in opposite periods. Five slots per arm, count empty slots as misses. Full first, stop if '+stop+'. No retries.'}
  return {plan,requests,papers}
}

// Compare the same review budget without feeding any hidden label to the ranker.
export function periodControl(papers){
  const rows=maskedPapers(papers,recorded)
  const ranked=rankNeighbors(rows.map(r=>({text:r.sentences.join(' ')})))
  const top=[],used=new Set(),ranks={}
  let rank=0
  for(const {i,j} of ranked){
    if(rows[i].period===rows[j].period)continue
    rank++
    if(papers[i].code===papers[j].code)ranks[j+'-'+i]=rank
    if(top.length===5||used.has(i)||used.has(j))continue
    used.add(i)
    used.add(j)
    top.push({i,j,rank})
  }
  return {top,ranks}
}

export function scorePeriods(record){
  const {lock:{plan,time},runs,control,titles}=record
  const {index,arms,cutoff}=plan
  const {initial}=record
  if(initial.status!=='length'||initial.usage.output!==10000||initial.answer||
     !(Date.parse(initial.time)<=Date.parse(initial.started)&&Date.parse(initial.started)<Date.parse(time)))
    throw Error('Missing original attempt')
  if(index.length!==1136||new Set(index.map(p=>p.pmid)).size!==index.length||runs.length!==arms.length)
    throw Error('Incomplete period comparison')
  const mixed=record.mixed
  if(mixed.status!=='answered'||!(Date.parse(mixed.started)>Date.parse(initial.started)&&Date.parse(mixed.started)<Date.parse(time)))
    throw Error('Missing mixed-order response')
  const validationRows=index.map(p=>({period:p.period,sentences:Array(p.count).fill(true)}))
  const prior=checkTrialAnswer(mixed.answer,validationRows)
  // A record may already have been indexed before its journal issue appeared.
  // Keep this post-hoc check outside the locked inputs and the primary score.
  const indexedEarlier=record.firstIndexed.map(date=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Invalid index date')
    return Number(date.slice(0,4))<=cutoff
  })
  if(indexedEarlier.length!==index.length)throw Error('Missing index dates')
  const changed=index.filter((p,i)=>(p.period==='earlier')!==indexedEarlier[i]).length
  const available=[]
  for(const [i,a] of index.entries()){
    if((Number(a.date.slice(0,4))<=cutoff?'earlier':'later')!==a.period)throw Error('Wrong publication period')
    for(let j=0;j<i;j++){
      const b=index[j]
      if(a.period!==b.period&&a.code===b.code)available.push({pmids:[a.pmid,b.pmid],depth:Math.max(a.rank,b.rank),code:a.code})
    }
  }
  const firstPair=new Map()
  for(const {depth,code} of available)firstPair.set(code,Math.min(firstPair.get(code)??Infinity,depth))
  const join=(i,j,extra)=>{
    const sources=[i,j].map(n=>({...index[n],indexed:record.firstIndexed[n],title:titles[n]}))
    if(sources[0].period===sources[1].period||sources.some(p=>!p.title))throw Error('Bad cross-period pair')
    if(sources[0].period==='later')sources.reverse()
    const match=sources[0].code===sources[1].code
    const key=Math.min(i,j)+'-'+Math.max(i,j)
    const registrationDepth=match?firstPair.get(sources[0].code):null
    return {...extra,sources,match,registrationDepth,crossIndex:indexedEarlier[i]!==indexedEarlier[j],depth:Math.max(index[i].rank,index[j].rank),key,rank:extra.rank??control.ranks[key]}
  }
  const methods=runs.map((run,k)=>{
    const {ids,digest}=arms[k]
    const expected=trialInput(index.flatMap((p,i)=>k===0||p.rank<=128?[{period:p.period,i}]:[])).map(r=>r.i)
    if(fingerprint(ids)!==fingerprint(expected)||run.digest!==digest||run.status!=='answered'||
       !run.usage?.input||!run.usage.output||!(Date.parse(run.started)>=Date.parse(time)))
      throw Error('Changed request or missing usage')
    const rows=ids.map(i=>validationRows[i])
    const {pairs,excluded,samePeriod=0}=checkTrialAnswer(run.answer,rows)
    const picks=pairs.map(({a,b,sa,sb,reason})=>{
      const i=ids[a-1],j=ids[b-1]
      return join(i,j,{reason,positions:index[i].period==='earlier'?[sa,sb]:[sb,sa]})
    })
    return {papers:ids.length,usage:run.usage,excluded,samePeriod,picks}
  })
  methods.push({papers:index.length,picks:control.top.map(({i,j,rank})=>join(i,j,{rank}))})
  for(const m of methods){
    m.matched=m.picks.filter(p=>p.match).length
    m.indexMatches=m.picks.filter(p=>p.match&&p.crossIndex).length
    m.available=available.filter(p=>p.depth<=m.papers).length
  }
  const earlier=index.filter(p=>p.period==='earlier').length
  const attempts={truncated:initial.usage,mixed:mixed.usage,samePeriod:prior.samePeriod,
    matched:prior.pairs.filter(p=>index[p.a-1].code===index[p.b-1].code).length}
  return {cutoff,changed,earlier,later:index.length-earlier,methods,attempts,registrations:new Set(available.map(p=>p.code)).size,
    registrationDepths:[...firstPair.values()].sort((a,b)=>a-b),coverage:available.map(p=>p.depth).sort((a,b)=>a-b)}
}

export function periodReplay(dir){
  const record=read(import.meta.dir+'/docs/periods.json')
  if(fingerprint(record)!=='71f05ede4a9f9d410c53698b7594a259a38cf9dab1c7e62d0957ecd367b8341f')throw Error('Changed period recording')
  if(dir){
    const {plan,papers}=periodPlan(dir)
    const mixed=periodPlan(dir,false).requests[0]
    if(mixed.digest!==record.mixed.digest||fingerprint({...mixed.body,max_tokens:10000})!==record.initial.digest)throw Error('Different original input')
    if(papers.some((p,i)=>p.firstIndexDate!==record.firstIndexed[i]))throw Error('Different index dates')
    if(fingerprint(plan)!==fingerprint(record.lock.plan)||fingerprint(periodControl(papers))!==fingerprint(record.control)||
       Object.entries(record.titles).some(([i,title])=>papers[i].sentences[0]!==title))throw Error('Different sources or requests')
  }
  return scorePeriods(record)
}

if(import.meta.main){
  const {methods,registrations,coverage,changed}=periodReplay(process.argv[2])
  console.log('Period changes using first index date',changed,'matches still across cutoff',methods.map(m=>m.indexMatches))
  console.log('Shared IDs',registrations,'pairs',coverage.length)
  for(const {papers,available,matched,usage,picks} of methods){
    console.log(papers,available,matched,usage??'local')
    for(const p of picks)console.log(p.sources.map(s=>s.pmid).join(' + '),p.match,p.depth,p.rank)
  }
}
