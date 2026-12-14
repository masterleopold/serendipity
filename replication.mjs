import {readFileSync} from 'node:fs'
import {fingerprint} from './dispatch-study.mjs'
import {trialPeriods} from './targets.mjs'
import {prepareGroups,gradeGroups,groupAudit} from './group-study.mjs'
import {localGroups} from './trial-groups.mjs'

export const terms={heart:'heart failure',headache:'migraine',rehab:'cardiac rehabilitation'}
const read=name=>JSON.parse(readFileSync(new URL('./docs/'+name+'.json',import.meta.url),'utf8'))
const original=read('periods').lock.plan.index
const priorIds=new Set(original.map(r=>r.pmid))
const priorCodes=new Set(original.map(r=>r.code))

// The original experiment pins the entire trial-links module by hash.
// Keep its parsing rules here so new queries cannot alter that recording.
const registration=/\bNCT\d{8}\b/gi
const sanitize=text=>text.replace(/<[^>]*>/g,' ').replace(/https?:\/\/\S+|www\.\S+/gi,' ')
  .replace(/\bNCT[\s:#-]*\d{8}\b|\b\d{8}\b/gi,'[masked]').replace(/\s+/g,' ').trim()

function trialSet(source,topic){
  const q='TITLE_ABS:"'+terms[topic]+'" AND ABSTRACT:"clinicaltrials.gov" AND SRC:MED AND FIRST_PDATE:[2015-01-01 TO 2025-12-31]'
  if(!terms[topic]||source.request.queryString!==q)throw Error('Wrong search')
  const papers=[]
  const seen=new Set()
  for(const r of source.resultList.result){
    const codes=[...new Set(r.abstractText?.toUpperCase().match(registration)||[])]
    if(codes.length!==1||!/^\d+$/.test(r.pmid)||seen.has(r.pmid))continue
    seen.add(r.pmid)
    const sentences=[sanitize(r.title||''),...sanitize(r.abstractText).split(/(?<=[.?!])\s+(?=[A-Z0-9])/)].filter(Boolean).map(s=>s.replaceAll(codes[0].slice(3),'[masked]'))
    if(sentences.join(' ').includes(codes[0].slice(3)))throw Error('Unmasked trial')
    papers.push({pmid:r.pmid,code:codes[0],sentences})
  }
  return papers
}

export function replicate(dir){
  const unique=new Map(),searches=[]
  for(const [topic,term] of Object.entries(terms)){
    const input=JSON.parse(readFileSync(dir+'/'+topic+'.json','utf8'))
    const records=input.resultList.result
    if(records.length!==Math.min(input.hitCount,500))throw Error('Expected one 500-result page or all results')
    const dates=new Map(records.map(r=>[r.pmid,r.firstPublicationDate]))
    const papers=trialSet(input,topic)
    const before=unique.size
    for(const {pmid,code,sentences} of papers){
      if(priorCodes.has(code)||priorIds.has(pmid))continue
      const row={pmid,code,sentences,date:dates.get(pmid),key:fingerprint(pmid)}
      if(unique.has(pmid)&&fingerprint(unique.get(pmid))!==fingerprint(row))throw Error('Conflicting metadata')
      unique.set(pmid,row)
    }
    searches.push({term,total:input.hitCount,loaded:records.length,oneNumber:papers.length,added:unique.size-before})
  }
  const papers=trialPeriods([...unique.values()].sort((a,b)=>a.key<b.key?-1:1),2022,'2025-12-31')
  const {order,words,requests,plan}=prepareGroups(papers)
  const local=localGroups(words)
  const rank=[]
  order.forEach((id,i)=>rank[id]=i+1)
  const index=papers.map(({pmid,code,date,period},i)=>({pmid,code,date,period,rank:rank[i]}))
  return {plan:{searches,index,local,...plan},papers,requests}
}

export function replayReplication(dir){
  const record=read('trial-replication')
  const {plan,runs,titles,initial}=record
  const {byPeriod,...first}=plan
  first.arms=initial.arms
  if(!byPeriod||fingerprint(plan)!=='06e5bb388b032a52d3c98efb00b92cc4c1ed8b8b789b48cec16c3413b808159d')throw Error('Changed revision')
  if(fingerprint(first)!=='98104bf6828d4574a0174d4931de7499cd87ea1bf0241aadb8c8a9621d182f93'||fingerprint(record)!=='6b966044d6aff5d9bdf21c71a59b5a5c932c2a9b2cbfdad686c3fcc56c58de7c')
    throw Error('Replication changed')
  const {index,local,arms}=plan
  const known=new Set()
  const papers=index.map((item,i)=>{
    const {pmid,code,date,period,rank}=item
    if(priorIds.has(pmid)||priorCodes.has(code)||known.has(pmid))throw Error('Not a disjoint set')
    known.add(pmid)
    if((Number(date.slice(0,4))<=2022?'earlier':'later')!==period||
       (rank<=128)!==arms[1].ids.includes(i))throw Error('Incorrect split')
    return {...item,title:titles[pmid],present:arms.map(a=>a.ids.includes(i))}
  })
  if(dir){
    const rebuilt=replicate(dir)
    const revised=prepareGroups(rebuilt.papers,true)
    if(fingerprint(rebuilt.plan)!==fingerprint(first)||
       fingerprint({...rebuilt.plan,...revised.plan,byPeriod:true})!==fingerprint(plan)||
       revised.requests.some((r,i)=>r.body.messages[1].content!==rebuilt.requests[i].body.messages[1].content)||
       rebuilt.papers.some(p=>titles[p.pmid]&&titles[p.pmid]!==p.sentences[0]))
      throw Error('Source or request drift')
  }
  const failed=gradeGroups({plan:first,runs:[initial.run],time:initial.time},papers,local,2022).methods[0]
  if(failed.empty!==4||!failed.rejected[0]?.single||failed.picks.length)throw Error('Different first result')
  failed.papers=failed.rejected[0].ids.map(id=>papers[first.arms[0].ids[id-1]])
  const results=gradeGroups(record,papers,local,2022)
  const exact=results.methods[0].picks.filter(p=>p.status==='exact')
  if(runs.length!==(exact.length?3:1))throw Error('Stop rule mismatch')
  const beyond=exact.filter(p=>[1,2].every(k=>p.members.some(m=>!m.present[k]))).map(p=>p.slot)
  return {...results,beyond,failed}
}

if(import.meta.main){
  const [dir,flag]=process.argv.slice(2)
  const data=replayReplication(dir==='--audit'?undefined:dir)
  if(dir==='--audit'||flag==='--audit'){
    process.stdout.write(groupAudit(data))
  }else{
    console.log('Original full call',data.failed.excluded,'invalid',data.failed.empty,'empty. No shortlist calls.')
    for(const m of [...data.methods,data.local]){
      if(m.notRun){console.log(m.method,'not run');continue}
      const {method,size,available,exact,partial,mixed,excluded,empty}=m
      console.log(method,size,available+'/'+data.total,{exact,partial,mixed,excluded,empty})
    }
    console.log('Exact full-input slots requiring papers outside both selections',data.beyond)
  }
}
