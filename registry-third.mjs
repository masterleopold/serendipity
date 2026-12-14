import {readFileSync} from 'node:fs'
import {crossPlan} from './registry-cross.mjs'
import {registryScores,advance} from './registry-study.mjs'
import {fingerprint} from './dispatch-study.mjs'

const read=file=>JSON.parse(readFileSync(file,'utf8'))
const archive=name=>read(new URL('./docs/'+name+'.json',import.meta.url))

export function exclusionKeys(previous){
  const {prior,study}=archive('registry-cross')
  if(fingerprint(previous)!==study.source||fingerprint(prior)!==study.prior)throw Error('Wrong previous records')
  return {
    papers:[...new Set([...prior.papers,...previous.map(p=>p.pmid)])].sort(),
    codes:[...new Set([...prior.codes,...previous.flatMap(p=>p.accessions)])].sort(),
  }
}

export function thirdPlan(input,prior){
  const {study,requests,rankings}=crossPlan(input,prior,{cases:6,controls:3})
  for(const [i,r] of requests.entries()){
    r.body.stream=true
    r.digest=fingerprint(r.body)
    study.arms[i].digest=r.digest
  }
  study.stop='Full first. Continue only after all nine fields are usable and at least one correct match beyond the two nearest. Then compare pooled eight nearest and four pairs once each. No retries. Retain errors and missing answers.'
  study.primary='Per question count correct two-source matches, wrong suggestions and withheld results. Check if any correct full match lacked a possible pair in either or both pooled inputs. Distinguish the same two papers from any qualifying pair.'
  return {study,requests,rankings}
}

import {registrationAccess} from './trial-groups.mjs'

const planHash='75f2f3c94292d3ae3998a7e09a26be9e24189d4cdd48602df03f43fb340e4a4b'
const resultHash='735417499f71af4500589bb71127dbdd4faabc5becb5f874e2d34eb4093248a7'

export function thirdDetails(input,{study,requests,rankings}){
  const titles=new Map(input.map(p=>[p.pmid,p.title]))
  const {questions,records}=JSON.parse(requests[0].body.messages[1].content)
  return {
    rankings,
    questions:study.targets.map((p,i)=>({title:titles.get(p.pmid),nearest:rankings[i].slice(0,2).map(id=>records[id-1].text.split(' ').slice(0,28).join(' ')),
      opening:questions[i].text.split(/\s+/).slice(0,35).join(' ')})),
  }
}

export function thirdReplay(data=archive('registry-third'),input,previous){
  const {study,prior,runs,details,time}=data
  if(fingerprint(study)!==planHash||fingerprint(prior)!==study.prior)throw Error('Changed registration plan')
  if(previous&&fingerprint(exclusionKeys(previous))!==study.prior)throw Error('Changed exclusions')
  if(input){
    const rebuilt=thirdPlan(input,prior)
    if(fingerprint(rebuilt.study)!==planHash||fingerprint(thirdDetails(input,rebuilt))!==fingerprint(details))
      throw Error('Could not reproduce rankings')
  }
  const priorIds=new Set(prior.papers),priorCodes=new Set(prior.codes)
  if([...study.targets,...study.donors].some(p=>priorIds.has(p.pmid)||priorCodes.has(p.code)))throw Error('Overlapping records')
  const proceed=runs[0].status==='answered'&&advance(study,runs[0].answer)
  const paired={...study,near:study.paired}
  const scores=runs.map((run,i)=>{
    if(run.digest!==study.arms[i].digest||((i===0||proceed)!==(run.status!=='not-run')))throw Error('Invalid stop or request')
    if(run.status==='not-run'&&!run.started&&!run.answer)return null
    if(!(Date.parse(run.started)>=Date.parse(time)))throw Error('Invalid sequence')
    if(run.status==='unavailable'&&!run.answer)return null
    if(!(run.ms>0&&run.usage.input>0&&run.usage.output>0))throw Error('Missing usage')
    if(run.status==='length'&&!run.answer)return null
    if(run.status!=='answered'||!run.answer)throw Error('Missing answer')
    return registryScores(i===2?paired:study,run.answer,i>0)
  })
  if(fingerprint(data)!==resultHash)throw Error('Changed registration archive')
  scores.push(registryScores(study,null),registryScores(paired,null))
  const donors=study.donors.map((r,j)=>({...r,id:j+1,work:r.pmid}))
  const byPmid=new Map(donors.map(r=>[r.pmid,r.id]))
  const pools=[donors.map(r=>r.id),...[study.near,study.paired].map(l=>[...new Set(l.flat())])]
  const rows=study.targets.map(({code,pmid},i)=>{
    const order=details.rankings[i]
    const chosen=scores[0]?.[i].refs.map(r=>byPmid.get(r.pmid))??[]
    const {available,secondRank,inputs}=registrationAccess(code,donors,order,chosen,
      [...pools,study.near[i].slice(0,2),study.paired[i].slice(0,2)])
    const origins=(lists,id)=>lists.flatMap((list,n)=>list.includes(id)?['Q'+(n+1)]:[])
    const matching=donors.filter(p=>p.code===code).map(p=>({
      pmid:p.pmid,rank:order.indexOf(p.id)+1||null,near:origins(study.near,p.id),paired:origins(study.paired,p.id),
    }))
    const methods=scores.map((arm,j)=>({
      ...inputs[j],own:j===1||j===2?matching.filter(p=>p[j===1?'near':'paired'].includes('Q'+(i+1))).length:null,
      outcome:arm?.[i].outcome??null,
      refs:(arm?.[i].refs??[]).map(r=>({...r,rank:order.indexOf(byPmid.get(r.pmid))+1||null})),
    }))
    return {...details.questions[i],id:'Q'+(i+1),pmid,code,available,secondRank,matching,methods}
  })
  const methods=['full','near','paired','twoNearest','firstPair'].map((key,i)=>{
    const matches=rows.map(r=>r.methods[i])
    const count=result=>scores[i]?matches.filter(m=>m.outcome===result).length:null
    return {key,size:pools[i]?.length??2,status:runs[i]?.status??'local',possible:matches.filter(m=>m.count>=2).length,
      hit:count('hit'),wrong:count('wrong'),invalid:count('invalid'),withheld:scores[i]?count('split')+count('skip'):null}
  })
  return {rows,methods}
}

export function thirdAudit({rows,methods}){
  return ['question,pmid,registration,available,second_rank,method,status,input_size,matching_in_input,matching_before_pooling,full_correct_pair_retained,outcome,ref_a,ref_b',
    ...rows.flatMap(row=>row.methods.map((m,j)=>[row.id,row.pmid,row.code,row.available,row.secondRank,
      methods[j].key,methods[j].status,methods[j].size,m.count,m.own,m.exactPair,m.outcome,m.refs[0]?.pmid,m.refs[1]?.pmid].join(',')))].join('\n')
}

if(import.meta.main){
  const [source,previous]=process.argv.slice(2)
  console.log(thirdAudit(thirdReplay(undefined,source&&read(source),previous&&read(previous))))
}
