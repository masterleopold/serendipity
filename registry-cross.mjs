import {readFileSync} from 'node:fs'
import {fingerprint} from './dispatch-study.mjs'
import {paperSearch} from './similarity.mjs'
import {maskedPapers} from './targets.mjs'
import {indexedPapers,registryPlan,registryScores} from './registry-study.mjs'
import {commonText,registryInput,trialShortlists} from './trial-groups.mjs'
import {payload} from './subq.mjs'

const read=file=>JSON.parse(readFileSync(file,'utf8'))
const archive=name=>read(new URL('./docs/'+name+'.json',import.meta.url))
export function priorKeys(previous){
  if(fingerprint(previous)!==archive('registry-review').plan.input)throw Error('Different prior PubMed sample')
  const papers=[...archive('periods').lock.plan.index,...archive('trial-replication').plan.index]
  return {
    papers:[...new Set([...papers,...previous].map(p=>p.pmid))].sort(),
    codes:[...new Set([...papers.map(p=>p.code),...previous.flatMap(p=>p.accessions)])].sort(),
  }
}

export function crossPlan(input,prior,quota){
  const papers=new Set(prior.papers),codes=new Set(prior.codes)
  if(new Set(input.map(p=>p.pmid)).size!==input.length)throw Error('Duplicate PMID')
  const clean=input.filter(r=>!papers.has(r.pmid)&&!r.accessions.some(c=>codes.has(c)))
  const {plan,requests,rankings,questions,records}=registryPlan(clean,quota)
  const candidates=records.map((r,i)=>({...r,work:plan.donors[i].pmid,code:plan.donors[i].code}))
  const paired=trialShortlists(questions,candidates,rankings)
  if(paired.some(list=>list.length!==8))throw Error('Not enough distinct pairs')
  const union=new Set(paired.flat())
  const selected=records.filter(r=>union.has(r.id))
  const {task,corpus}=registryInput({questions,records:selected})
  const body=payload(task,corpus,'reviewSources')
  const third={digest:fingerprint(body),size:selected.length}
  requests.push({body,...third})
  const study={...plan,prior:fingerprint(prior),source:fingerprint(input),excluded:input.length-clean.length,
    paired,arms:[...plan.arms,third],
    stop:'One request per condition, same 15 questions. Full, closest eight, and four pairs in parallel. Keep all results. No retries or changes.'}
  return {study,requests,rankings}
}

const planHash='4d272ed258c868bd826d6bf3307137d136103b4bee89907458cc17f924cecd47'
const resultHash='479f07ce7c52901f4280cb4e4ef2c1e149ca2e601d5a90a2ed807250f2c175ff'
const names=['all','near','paired','local2','firstPair']

export function crossScores(study,runs){
  if(runs.length!==3)throw Error('Missing arm')
  const arms=runs.map((run,i)=>{
    if(run.digest!==study.arms[i].digest)throw Error('Wrong comparison request')
    if(run.status==='unavailable'&&i!==1&&!run.answer){
      return study.targets.map((t,j)=>({eligible:study.donors.filter(p=>p.code===t.code).length>=2,
        id:'Q'+(j+1),refs:[],hint:null,outcome:'unavailable'}))
    }
    if(run.status!=='answered'||!run.answer||
      !(run.usage.input>0&&run.usage.output>0&&run.ms>0))throw Error('Wrong comparison request')
    const scope=i===2?{...study,near:study.paired}:study
    const scores=registryScores(scope,run.answer,i>0)
    if(scores.some(s=>s.outcome==='invalid'))throw Error('Invalid ID in comparison response')
    return scores
  })
  return [...arms,registryScores(study,null),registryScores({...study,near:study.paired},null)]
}

export function crossDetails(input,study,runs,rankings){
  const titles=new Map(input.map(p=>[p.pmid,p.title]))
  const scores=crossScores(study,runs)
  return study.targets.map(({pmid,code},i)=>{
    const used=new Set(scores.flatMap(arm=>arm[i].refs.map(r=>r.pmid)))
    const matching=[]
    const sources=[]
    for(const [j,n] of rankings[i].entries()){
      const paper=study.donors[n-1]
      if(paper.code===code)matching.push(j+1)
      if(used.has(paper.pmid))sources.push({pmid:paper.pmid,rank:j+1,title:titles.get(paper.pmid)})
    }
    return {title:titles.get(pmid),sources,matching}
  })
}

export function crossReplay(data=archive('registry-cross'),input,previous){
  const {study,prior,runs,details,supplement}=data
  if(fingerprint(study)!==planHash||fingerprint(prior)!==study.prior)throw Error('Changed plan or exclusions')
  const priorIds=new Set(prior.papers),priorCodes=new Set(prior.codes)
  if([...study.targets,...study.donors].some(r=>priorIds.has(r.pmid)||priorCodes.has(r.code)))throw Error('Prior record reused')
  if(supplement.failed.length!==2||[0,2].some((i,k)=>{
    const lost=supplement.failed[k]
    return lost.digest!==study.arms[i].digest||!(lost.started<supplement.time&&supplement.time<=runs[i].started)
  }))throw Error('Supplement does not match initial attempts')
  const arms=crossScores(study,runs)
  if(fingerprint(data)!==resultHash)throw Error('Changed results')
  if(previous&&fingerprint(priorKeys(previous))!==study.prior)throw Error('Changed prior keys')
  if(input){
    const fresh=crossPlan(input,prior)
    if(fingerprint(fresh.study)!==planHash||fingerprint(crossDetails(input,study,runs,fresh.rankings))!==fingerprint(details))
      throw Error('Different records, requests or sources')
  }
  const sets=[study.near,study.paired].map(rows=>[...new Set(rows.flat())])
  return study.targets.map(({pmid,code},i)=>{
    const {title,sources,matching}=details[i]
    const count=ids=>ids.filter(id=>study.donors[id-1].code===code).length
    const methods=arms.map(arm=>{
      const {outcome,refs,hint}=arm[i]
      return {outcome,hint,refs:refs.map(ref=>{
        const source=sources.find(s=>s.pmid===ref.pmid)
        if(!source)throw Error('Unknown paper')
        return source
      })}
    })
    return {id:'Q'+(i+1),pmid,code,title,matching,eligible:arms[0][i].eligible,
      counts:sets.map(count),own:[count(study.near[i]),count(study.paired[i])],methods}
  })
}

export function crossCSV(rows){
  const lines=['question,pmid,eligible,nearest8,trialPairs8,nearUnion,pairUnion,method,ref1,ref2,rank1,rank2,proposed,indexed,outcome']
  for(const row of rows){
    row.methods.forEach(({refs,hint,outcome},i)=>lines.push([row.id,row.pmid,Number(row.eligible),...row.own,...row.counts,
      names[i],refs[0]?.pmid,refs[1]?.pmid,refs[0]?.rank,refs[1]?.rank,hint,row.code,outcome].join(',')))
  }
  return lines.join('\n')
}

// Keep every question with a different registration, even if no pair exists.
export function remainingQuestions(input,{study,prior}){
  const ids=new Set(prior.papers),codes=new Set(prior.codes)
  const all=indexedPapers(input.filter(p=>!ids.has(p.pmid)&&!p.accessions.some(c=>codes.has(c))))
  const targets=all.filter(p=>!p.visible&&!study.targets.some(q=>q.code===p.code))
  const donors=all.filter(p=>p.visible)
  const texts=commonText(maskedPapers([...targets,...donors]))
  const q=texts.slice(0,targets.length),search=paperSearch(texts)
  const records=donors.map((p,i)=>({id:i+1,work:p.pmid,code:p.code,text:texts[i+targets.length].text}))
  const ranks=q.map((_,i)=>search([i]).results.filter(r=>r.i>=targets.length).map(r=>r.i-targets.length+1))
  const paired=trialShortlists(q,records,ranks)
  const lines=['pmid,indexed,available,nearest8,pair8,firstPair']
  targets.forEach((t,i)=>{
    const count=a=>a.filter(id=>donors[id-1].code===t.code).length
    lines.push([t.pmid,t.code,donors.filter(r=>r.code===t.code).length,count(ranks[i].slice(0,8)),count(paired[i]),donors[paired[i][0]-1]?.code].join(','))
  })
  return lines.join('\n')
}

if(import.meta.main){
  const [, ,current,previous]=process.argv
  const remaining=current==='--remaining'
  const input=remaining?previous:current
  const data=archive('registry-cross')
  const corpus=input?read(input):undefined
  const rows=crossReplay(data,corpus,!remaining&&previous?read(previous):undefined)
  if(remaining&&!corpus)throw Error('Supply the cross-check corpus')
  console.log(remaining?remainingQuestions(corpus,data):crossCSV(rows))
}
