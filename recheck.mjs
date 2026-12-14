import {readFileSync,writeFileSync} from 'node:fs'
import {fingerprint} from './dispatch-study.mjs'
import {bodyFor,collect,planFor,hash} from './scope-study.mjs'
import {passes} from './scope-passes.mjs'
import {pairVotes,localGroups,decodePeriodGroups,checkGroups} from './trial-groups.mjs'
import {score} from './group-study.mjs'

export function localPicks(raw,ranks){
  const rows=JSON.parse(raw),ids=rows.map((_,i)=>i)
  const words=pairVotes(rows)
  let result=words.next()
  while(!result.done)result=words.next()
  const groups=result.value.picks.map(({ids,votes})=>({ids,reason:'AND',votes}))
  const reciprocal=localGroups(rows).picks.map(p=>({ids:p.ids.map(i=>i+1),reason:'TF-IDF'}))
  return [...passes(raw,ranks),{method:'words',ids,groups},{method:'local',ids,groups:reciprocal}]
}

function censusFor(index){
  return Object.entries(Object.groupBy(index,p=>p.code))
    .filter(([,rows])=>rows.length>=3&&new Set(rows.map(p=>p.period)).size===2)
    .map(([code,members])=>({code,members}))
}

function evaluate(record,plan,index){
  const {run,sent}=record
  if(run.status!=='answered'||run.digest!==plan.digest||sent.digest!==plan.digest)throw Error('Unmatched response')
  const decoded=decodePeriodGroups(run.answer,plan.ids.map(id=>index[id]))
  const {rejected}=checkGroups(decoded,plan.ids.map(id=>index[id]))
  return {...score(decoded,plan.ids,index),rejected,usage:run.usage,ms:run.ms}
}

export function recheck(data,lockId){
  const {lock:{time,...plan},index,ranks,matched,records,pubmed}=data
  if(fingerprint(plan)!==lockId||fingerprint(index)!==plan.index||fingerprint(ranks)!==plan.ranks||
    hash(readFileSync(import.meta.dir+'/scope-study.mjs'))!==plan.algorithm||
    index.some(p=>matched.includes(p.pmid)||matched.includes(p.code))||
    new Set(index.map(p=>p.pmid)).size!==index.length)throw Error('Changed test inputs')
  const census=censusFor(index)
  const entries=census.flatMap(f=>f.members)
  const checks=pubmed.flatMap(batch=>batch.checks)
  if(entries.length!==checks.length||checks.some(({pmid,codes,same},i)=>
    pmid!==entries[i].pmid||same!==(codes.length===1&&codes[0]===entries[i].code)))throw Error('Registration check mismatch')
  const checked=checks.filter(r=>r.same).length
  const chapters=checks.filter(r=>r.tag==='PubmedBookArticle').map(r=>r.pmid)
  const methods=[]
  let since=Date.parse(time)
  for(const [i,arm] of plan.plans.entries()){
    const keep=new Set(arm.ids)
    const method=['all','fusion128','top'][i]
    const run=records[arm.method]
    const base={method,size:arm.ids.length,available:census.filter(f=>f.members.every(p=>keep.has(index.indexOf(p)))).length}
    const required=!i||!!(methods[0].exact||methods[0].partial)
    if(!!run!==required)throw Error('Unexpected call count')
    if(run){
      if(!(Date.parse(run.sent.started)>since))throw Error('Invalid order')
      since=Date.parse(run.sent.started)
      methods.push({...base,...evaluate(run,arm,index)})
    }else methods.push({...base,picks:[],notRun:true})
  }
  for(const f of census)for(const p of f.members)p.present=plan.plans.map(a=>a.ids.includes(index.indexOf(p)))
  // The earlier lock alone specified a fourth call with a record removed.
  const first=plan.protocol.methods?.length===4 && methods[0].picks.find(p=>p.status==='exact')
  let removal=null
  if(!!first!==!!records.removed)throw Error('Unexpected removal')
  if(first){
    const omitted=first.members.at(-1)
    const ids=plan.plans[0].ids.filter(id=>index[id]!==omitted)
    const attempt=records.removed
    if(!(Date.parse(attempt.sent.started)>since)||attempt.status!=='submission-unknown'||attempt.run||
      attempt.sent.digest!=='00064a6dab111330e2e6277f0c3166fdf52cfc84c6bf5266c053f3eada5a1285')
      throw Error('Changed interrupted request')
    removal={code:omitted.code,omitted:omitted.pmid,status:attempt.status,
      total:censusFor(ids.map(i=>index[i])).length,remaining:first.members.length-1}
  }
  return {methods,census,total:census.length,sources:plan.sources,removal,tokens:methods[0].usage.input,
    crosscheck:{checked,chapters,total:entries.length}}
}

export function verifyRebuild(dir,data,out){
  const rebuilt=collect(dir,data.lock.protocol,data.matched)
  const {corpus}=rebuilt,rows=JSON.parse(corpus)
  if(fingerprint(rebuilt.index)!==data.lock.index||fingerprint(rebuilt.sources)!==fingerprint(data.lock.sources)||
     fingerprint(planFor(rows,data.ranks))!==fingerprint(data.lock.plans)||
     fingerprint(localPicks(corpus,data.ranks))!==fingerprint(data.extra))throw Error('Rebuild mismatch')
  if(data.records.removed){
    const all=data.lock.plans[0]
    const match=evaluate(data.records.all,all,rebuilt.index).picks.find(p=>p.status==='exact')
    const ids=all.ids.filter(i=>rebuilt.index[i]!==match.members.at(-1))
    if(fingerprint(bodyFor(rows,ids))!==data.records.removed.sent.digest)throw Error('Wrong source removed')
  }
  if(out)writeFileSync(out,corpus,{flag:'wx'})
}
// PubMed also returns indexed book chapters in the same efetch stream.
export function registrationChecks(xml,sample){
  const entries=new Map()
  for(const [,tag,body] of xml.matchAll(/<(Pubmed(?:Book)?Article)>([\s\S]*?)<\/\1>/g)){
    const id=body.match(/<PMID[^>]*>(\d+)<\/PMID>/)?.[1]
    if(!id||entries.has(id))throw Error('Unidentified or duplicate PubMed entry')
    const text=body.match(/<Abstract>([\s\S]*?)<\/Abstract>/)?.[1]||''
    const codes=[...new Set(text.toUpperCase().match(/\bNCT\d{8}\b/g)||[])]
    entries.set(id,{tag,codes})
  }
  if(entries.size!==sample.length)throw Error('Incomplete response')
  return sample.map(({pmid,code})=>{
    if(!entries.has(pmid))throw Error('Missing PubMed record')
    const {tag,codes}=entries.get(pmid)
    return {pmid,tag,codes,same:codes.length===1&&codes[0]===code}
  })
}

export async function confirmSources(data,dir){
  const refs=censusFor(data.index).flatMap(f=>f.members)
  const reports=[]
  for(let i=0;i<refs.length;i+=20){
    const sample=refs.slice(i,i+20)
    const url='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id='+sample.map(r=>r.pmid).join(',')
    let raw
    if(dir)raw=readFileSync(dir+'/pm-'+i+'.xml','utf8')
    else {
      await Bun.sleep(600)
      const response=await fetch(url,{signal:AbortSignal.timeout(65000)})
      if(!response.ok)throw Error('PubMed '+response.status)
      raw=await response.text()
    }
    reports.push({url,digest:hash(raw),checks:registrationChecks(raw,sample)})
  }
  return reports
}
