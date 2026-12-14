import {readFileSync} from 'node:fs'
import {fingerprint} from './dispatch-study.mjs'
import {commonText,registryInput,firstRepeatedPair} from './trial-groups.mjs'
import {maskedPapers} from './targets.mjs'
import {paperSearch} from './similarity.mjs'
import {payload} from './subq.mjs'

export function indexedPapers(data){
  const result=[]
  for(const {pmid,year,accessions,title,abstract} of data){
    if(!/^\d{4}$/.test(year)||year<2015||year>2025||!abstract.trim()||accessions.length!==1)continue
    const text=title+' '+abstract
    const code=accessions[0]
    const found=new Set([...text.matchAll(/\bNCT[\s:#-]*(\d{8})\b/gi)].map(m=>'NCT'+m[1]))
    const visible=found.size===1&&found.has(code)
    if(!visible&&(found.size||/\bnct/i.test(text)||text.replace(/[^0-9]/g,'').includes(code.slice(3))))continue
    result.push({pmid,code,visible,sentences:[title,abstract]})
  }
  return result.sort((a,b)=>fingerprint(a.pmid).localeCompare(fingerprint(b.pmid)))
}

export function registryPlan(input,{cases=10,controls=5}={}){
  const papers=indexedPapers(input)
  const donors=papers.filter(p=>p.visible)
  const pool=papers.filter(p=>!p.visible)
  const seen=new Set(),targets=[]
  let positive=0,control=0
  for(const p of pool){
    if(seen.has(p.code))continue
    const n=donors.filter(d=>d.code===p.code).length
    if(n>=2?positive>=cases:control>=controls)continue
    seen.add(p.code)
    if(n>=2)positive++
    else control++
    targets.push(p)
  }
  if(targets.length!==cases+controls)throw Error('Incomplete sample')
  const texts=commonText(maskedPapers([...targets,...donors]))
  if(texts.some(r=>!r.text||/\bnct\b|[^a-z ]/.test(r.text)))throw Error('Invalid masking')
  const questions=targets.map((_,i)=>({id:'Q'+(i+1),text:texts[i].text}))
  const records=donors.map((_,j)=>({id:j+1,text:texts[j+targets.length].text}))
  const search=paperSearch(texts)
  const rankings=targets.map((_,i)=>search([i]).results.filter(r=>r.i>=targets.length).map(r=>r.i-targets.length+1))
  const near=rankings.map(list=>list.slice(0,8))
  const union=new Set(near.flat())
  const requests=[records,records.filter(r=>union.has(r.id))].map(rows=>{
    const {task,corpus}=registryInput({questions,records:rows})
    const body=payload(task,corpus,'reviewSources')
    return {body,digest:fingerprint(body),size:rows.length}
  })
  const item=({pmid,code})=>({pmid,code})
  const plan={input:fingerprint(input),unique:input.length,missing:pool.length,donors:donors.map(item),
    targets:targets.map(item),near,arms:requests.map(({body,...a})=>a),
    stop:'Full first. Stop on failure, incomplete fields or no correct mention missed by top two. Otherwise run the union of the first eight neighbors for each query once. No retries. No retuning.'}
  return {plan,requests,rankings,questions,records}
}

export function registryScores(plan,answer,short=false){
  const allowed=short?new Set(plan.near.flat()):null
  return plan.targets.map(({pmid,code},i)=>{
    const id='Q'+(i+1)
    const entry=answer?.[id]
    const [a,b]=entry?[entry.a,entry.b]:plan.near[i]
    const abstain=a===0&&b===0
    const invalid=(!entry&&answer!==null)||(!abstain&&(a===b||![a,b].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=plan.donors.length&&(!allowed||allowed.has(n)))))||
      (entry&&(typeof entry.reason!=='string'||!entry.reason.trim()))
    const refs=invalid||abstain?[]:[plan.donors[a-1],plan.donors[b-1]]
    const hint=refs.length&&refs[0].code===refs[1].code?refs[0].code:null
    return {id,pmid,code,eligible:plan.donors.filter(p=>p.code===code).length>=2,
      refs,hint,outcome:invalid?'invalid':abstain?'skip':!hint?'split':hint===code?'hit':'wrong'}
  })
}

export function advance(plan,answer){
  const scores=registryScores(plan,answer)
  const local=registryScores(plan,null)
  return !scores.some(s=>s.outcome==='invalid')&&scores.some((s,i)=>s.outcome==='hit'&&local[i].outcome!=='hit')
}

const read=file=>JSON.parse(readFileSync(file,'utf8'))
const planHash='c1a10584dbcc30aad8b77b3df92400f5c10295758c720b1d756623ae3787c23c'
const archiveHash='6ba03454d51c2593bdf7fa6417714464f5f13c7ea58f1443b83e8d732ad90030'
export function replayRegistry(data=read(new URL('./docs/registry-review.json',import.meta.url)),input){
  const {plan,runs}=data
  if(fingerprint(plan)!==planHash||runs.length!==2||!advance(plan,runs[0].answer))throw Error('Invalid registration study')
  if(input&&fingerprint(registryPlan(input).plan)!==planHash)throw Error('PubMed records or masking changed')
  const arms=[registryScores(plan,null)]
  for(const [i,r] of runs.entries()){
    if(r.status!=='answered'||r.digest!==plan.arms[i].digest||!(r.ms>0&&r.usage.input>0&&r.usage.output>0))
      throw Error('Missing or mismatched response')
    const scores=registryScores(plan,r.answer,i===1)
    if(scores.some(s=>s.outcome==='invalid'))throw Error('Invalid response')
    arms.push(scores)
  }
  if(fingerprint(data)!==archiveHash)throw Error('Changed registration archive')
  const union=[...new Set(plan.near.flat())]
  return plan.targets.map(({pmid,code},i)=>{
    const available=ids=>ids.filter(j=>plan.donors[j-1].code===code).length
    const methods=arms.map(rows=>{
      const {outcome,hint,refs}=rows[i]
      return {outcome,hint,refs}
    })
    return {id:'Q'+(i+1),pmid,code,title:data.titles[i],eligible:arms[0][i].eligible,top:available(plan.near[i]),union:available(union),methods}
  })
}

export function registryAudit(rows){
  const lines=['question,pmid,eligible,in_top8,in_union,method,ref1_pmid,ref2_pmid,proposed,metadata,outcome']
  for(const {id,pmid,code,eligible,top,union,methods} of rows){
    methods.forEach(({outcome,hint,refs},i)=>lines.push([id,pmid,Number(eligible),top,union,
      ['nearest2','savant980','savant111'][i],refs[0]?.pmid,refs[1]?.pmid,hint,code,outcome].join(',')))
  }
  return lines.join('\n')
}

// Only the union of scored sources and indexed matches needs display metadata.
export function registryDetails(input,runs){
  const {plan,rankings}=registryPlan(input)
  if(fingerprint(plan)!==planHash)throw Error('Registry input changed')
  const titles=new Map(input.map(r=>[r.pmid,r.title]))
  return plan.targets.map(({code},i)=>{
    const ranks=rankings[i]
    const matching=ranks.flatMap((n,j)=>plan.donors[n-1].code===code?[j+1]:[])
    const used=new Set(plan.near[i])
    for(const run of runs){
      const {a,b}=run.answer['Q'+(i+1)]
      if(a&&b){used.add(a);used.add(b)}
    }
    const sources=[...used].map(n=>{
      const {pmid}=plan.donors[n-1]
      return {pmid,title:titles.get(pmid),rank:ranks.indexOf(n)+1}
    })
    return {matching,sources}
  })
}

// This additional local comparator may assign the wrong number even on a control.
export function repeatedNumber(plan,i){
  const refs=firstRepeatedPair(plan.near[i].map(n=>{
    const paper=plan.donors[n-1]
    return {...paper,work:paper.pmid}
  })).map(({pmid,code})=>({pmid,code}))
  const hint=refs[0]?.code||null
  return {refs,hint,outcome:!hint?'skip':hint===plan.targets[i].code?'hit':'wrong'}
}

const repeatHash='f05f11009e9e8b49d0a3267c342888777065699072c8a44cf58a2529efc01268'
export function registryReview(repeat=read(new URL('./docs/registry-repeat.json',import.meta.url)),input){
  const data=read(new URL('./docs/registry-review.json',import.meta.url))
  const original=replayRegistry(data)
  const {plan}=data
  if(repeat.runs.length!==2||fingerprint(repeat.arms)!==fingerprint(plan.arms))throw Error('Missing repeated conditions')
  const next=repeat.runs.map((r,i)=>{
    if(r.status!=='answered'||r.digest!==plan.arms[i].digest||r.started<=data.runs[i].started||
       !(r.ms>0&&r.usage.input>0&&r.usage.output>0))throw Error('Repeat request changed')
    const scores=registryScores(plan,r.answer,i===1)
    if(scores.some(s=>s.outcome==='invalid'))throw Error('Invalid repeated answer')
    return scores
  })
  if(fingerprint(repeat)!==repeatHash)throw Error('Changed repeat archive')
  if(input&&fingerprint(registryDetails(input,[...data.runs,...repeat.runs]))!==fingerprint(repeat.details))
    throw Error('Changed search positions')
  return original.map((row,i)=>{
    const {matching,sources}=repeat.details[i]
    const annotate=({refs,hint,outcome})=>({hint,outcome,refs:refs.map(({pmid})=>{
      const source=sources.find(p=>p.pmid===pmid)
      if(!source)throw Error('Missing reference')
      return source
    })})
    return {...row,matching,methods:row.methods.map(annotate),
      second:next.map(scores=>annotate(scores[i])),local:annotate(repeatedNumber(plan,i))}
  })
}

export function repeatAudit(rows){
  const lines=['question,pmid,method,attempt,rank1,rank2,pmid1,pmid2,hint,indexed,outcome,second_matching_rank']
  for(const row of rows){
    const labels=['nearest2','savant980','savant111','savant980','savant111','firstRepeat8']
    const all=[...row.methods,...row.second,row.local]
    all.forEach(({refs,hint,outcome},i)=>lines.push([row.id,row.pmid,labels[i],[0,1,1,2,2,0][i],
      refs[0]?.rank,refs[1]?.rank,refs[0]?.pmid,refs[1]?.pmid,hint,row.code,outcome,row.matching[1]].join(',')))
  }
  return lines.join('\n')
}

if(import.meta.main){
  const arg=process.argv[2]
  if(arg==='--repeat'){
    const records=registryReview(undefined,process.argv[3]?read(process.argv[3]):undefined)
    console.log(repeatAudit(records))
    process.exit(0)
  }
  const rows=replayRegistry(undefined,arg&&arg!=='--audit'?read(arg):undefined)
  if(arg==='--audit')console.log(registryAudit(rows))
  else for(const [i,name] of ['Nearest two','Savant 980','Savant 111'].entries()){
    const count=type=>rows.filter(r=>r.methods[i].outcome===type).length
    console.log(name,{hit:count('hit'),wrong:count('wrong'),split:count('split'),skip:count('skip')})
  }
}

