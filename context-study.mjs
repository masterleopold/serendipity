import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {maskedPapers, trialInput} from './targets.mjs'
import {commonText, periodGroupInput, checkGroups, decodePeriodGroups} from './trial-groups.mjs'
import {searchPairs} from './archive-discovery.mjs'
import {familyCount,grade} from './scope-study.mjs'
import {estimateTrialInput} from './vault.mjs'
import {payload} from './subq.mjs'

const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
export function buildCollection(pages,excluded){
  const seen=new Set(excluded)
  const records=[]
  for(const {rows} of pages){
    for(const {pmid,abstractText,title,date} of rows){
      const codes=[...new Set(abstractText?.toUpperCase().match(/\bNCT\d{8}\b/g)||[])]
      if(codes.length!==1||!/^\d+$/.test(pmid)||!/^20\d\d-/.test(date)||seen.has(pmid)||seen.has(codes[0]))continue
      seen.add(pmid)
      const sentences=[title,abstractText].filter(Boolean).map(s=>s.replace(/<[^>]+>/g,' ').replace(/\bNCT[\s:#-]*\d{8}\b/gi,'[masked]'))
      records.push({pmid,code:codes[0],date,period:date.slice(0,4)<='2020'?'earlier':'later',sentences,key:hash(pmid)})
    }
  }
  records.sort((a,b)=>a.key.localeCompare(b.key))
  const masked=commonText(maskedPapers(records))
  const selected=[]
  let estimate=0,characters=0
  for(const [i,record] of records.entries()){
    const text=masked[i].text.replace(/\b(?:nct|actrn|pmid|kct|isrctn|eudract)\b/g,'').replace(/ +/g,' ').trim()
    if(!text)continue
    estimate+=text.split(' ').length*1.25+22
    characters+=text.length+46
    if(estimate>3850000||characters>20700000)break
    selected.push({...record,text})
  }
  const ordered=trialInput(selected)
  const index=ordered.map(({pmid,code,date,period})=>({pmid,code,date,period}))
  const words=ordered.map(({text,period})=>({text,period}))
  const all=index.map((_,i)=>i)
  const pairs=searchPairs(words.map(({text},id)=>({text,id})))
  const top=[...new Set(pairs.flatMap(r=>r.ids))]
  const ranked=[...new Set([...top,...all])]
  const plans={full:all,rare:ranked.slice(0,128).sort((a,b)=>a-b),reverse:[...all.filter(i=>index[i].period==='earlier').reverse(),...all.filter(i=>index[i].period==='later').reverse()]}
  return {index,words,plans,eligible:familyCount(index)}
}

export function largeBody(words,ids){
  const {task,corpus}=periodGroupInput(ids.map(i=>words[i]))
  if(estimateTrialInput(corpus)>3900000)throw Error('Collection too large')
  return payload(task,corpus,'trialByPeriod')
}

export function groupScore(index,ids,answer){
  if(!ids.length||new Set(ids).size!==ids.length||ids.some(i=>!Number.isInteger(i)||!index[i]))throw Error('Invalid source selection')
  const chosen=new Set(ids.map(i=>index[i]))
  const present=Object.values(Object.groupBy(index,r=>r.code)).filter(rows=>
    rows.length>=3&&new Set(rows.map(r=>r.period)).size===2&&rows.every(r=>chosen.has(r)))
  const score=grade(answer,ids,index)
  const rows=ids.map(i=>index[i])
  const {rejected}=checkGroups(decodePeriodGroups(answer,rows),rows)
  // This secondary score only corrects the period fields. Preserve invalid IDs,
  // duplicates and unfilled slots so a correction cannot invent evidence.
  const corrected=structuredClone(answer)
  const errors=[]
  for(let slot=1;slot<=5;slot++){
    const g=corrected['group'+slot]
    const all=[...g.earlier,...g.later]
    if(!all.every(id=>Number.isSafeInteger(id)&&rows[id-1]))continue
    for(const period of ['earlier','later']){
      for(const id of g[period]){
        const paper=rows[id-1]
        if(paper.period!==period)errors.push({slot,id,assigned:period,paper})
      }
      g[period]=all.filter(id=>rows[id-1].period===period)
    }
  }
  const byPaper=grade(corrected,ids,index)
  return {available:present.length,...score,byPaper,errors,rejected:rejected.map(({slot,issue,ids=[]})=>({
    slot,issue,members:ids.map(id=>rows[id-1])
  }))}
}

export function contextStudy(){
  const data=JSON.parse(readFileSync(import.meta.dir+'/docs/context-study.json','utf8'))
  if(hash(data)!=='a0a7b0459f22b0c377765aa2e7477d0a78f635759775c4ee34749006effb056e')throw Error('Changed large recording')
  const {index,plans,runs}=data
  if(hash({index,plans})!==data.digest||new Set(index.map(p=>p.pmid)).size!==index.length)throw Error('Collection drift')
  return {size:index.length,eligible:familyCount(index),digest:data.digest,rows:runs.map(run=>{
    const plan=plans[run.name]
    if(!plan||run.digest!==plan.digest||!run.usage?.input)throw Error('Recorded input mismatch')
    const result=run.status==='answered'?groupScore(index,plan.ids,run.answer):null
    return {name:run.name,count:plan.ids.length,input:run.usage.input,output:run.usage.output,ms:run.ms,started:run.started,result}
  })}
}

export function comparisonStudy(){
  const read=name=>JSON.parse(readFileSync(import.meta.dir+'/docs/'+name+'.json','utf8'))
  const {index,lock,records}=read('second-look')
  const data=read('comparison-runs')
  if(hash(data)!=='bc43d7644e77c4986f71bcebe1e0014c8f0ac26ba09c545fa4e8bd48e6d73148')throw Error('Changed comparison recording')
  const plans={...data.lock.plans}
  const runs={...data.runs}
  for(const {method,ids,digest} of lock.plans){
    const {sent,run}=records[method]
    if(run.digest!==digest)throw Error('Original request changed')
    plans[method]=ids
    runs[method]={...run,started:sent.started}
  }
  const stages={adaptive:['query'],reduce:['part0','part1','part2','part3']}
  const names=['all','lexical','bm25','dense','hybrid','hops','combined','adaptive','reduce','pilot']
  const rows=names.filter(name=>runs[name]).map(name=>{
    const run=runs[name],ids=plans[name]
    const steps=[...(stages[name]||[]),name].map(key=>{
      const {usage,ms,status,digest,interrupted,started}=runs[key]
      return {key,count:plans[key].length,...usage,ms,status,digest,interrupted,started}
    })
    const total=key=>steps.reduce((s,r)=>s+r[key],0)
    const result=run.status==='answered'?groupScore(index,ids,run.answer):null
    return {name,count:ids.length,input:total('input'),output:total('output'),ms:total('ms'),steps,result}
  })
  const full=rows.find(r=>r.name==='all'), hops=rows.find(r=>r.name==='hops')
  const targets=full.result.picks.filter(p=>p.status==='exact')
  const coverage=rows.map(({name})=>{
    const selected=new Set(plans[name].map(i=>index[i].pmid))
    return {name,counts:targets.map(p=>p.members.filter(m=>selected.has(m.pmid)).length)}
  })
  const queues=[full,hops].map(r=>r.result.picks)
  const blend=[queues,queues.slice().reverse()].map(mixFive)
  return {size:index.length,eligible:familyCount(index),rows,weights:data.weights,coverage,blend}
}

// Alternate structurally valid proposals before scoring. Membership is the only deduplication key.
export function mixFive(queues) {
  const seen=new Set(), picks=[]
  for(let i=0;i<5;i++)for(const queue of queues){
    const pick=queue[i]
    if(!pick||picks.length===5)continue
    const key=pick.members.map(m=>m.pmid).sort().join(',')
    if(seen.has(key))continue
    seen.add(key)
    picks.push(pick)
  }
  return {slots:picks.length,exact:picks.filter(p=>p.status==='exact').length,
    mixed:picks.filter(p=>p.status==='mixed').length}
}
