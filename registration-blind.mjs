import {readFileSync} from 'node:fs'
import {fingerprint} from './dispatch-study.mjs'
import {indexedPapers} from './registry-study.mjs'
import {decodePeriodGroups} from './trial-groups.mjs'
import {prepareGroups,gradeGroups} from './group-study.mjs'
import {localGroups} from './trial-groups.mjs'

const read=name=>JSON.parse(readFileSync(name,'utf8'))
const archive=name=>read(new URL('./docs/'+name+'.json',import.meta.url))

export function blindPlan(input){
  const reference=archive('registry-cross').study
  if(fingerprint(input)!==reference.source)throw Error('Changed PubMed input')
  const members=new Set(reference.donors.map(p=>p.pmid))
  const papers=indexedPapers(input).filter(p=>members.has(p.pmid)).map(({pmid,code,sentences})=>({
    pmid,code,sentences,period:input.find(p=>p.pmid===pmid).year<='2022'?'earlier':'later',
  }))
  if(fingerprint(papers.map(({pmid,code})=>({pmid,code})))!==fingerprint(reference.donors))
    throw Error('Changed selection')
  const {plan,order,words,requests}=prepareGroups(papers,true)
  for(const request of requests){
    request.body.stream=true
    request.digest=fingerprint(request.body)
  }
  const arms=requests.map(({body,...arm})=>arm)
  const index=papers.map(({pmid,period,code},i)=>({pmid,period,code,rank:order.indexOf(i)+1}))
  const {count,picks}=localGroups(words)
  const study={...plan,byPeriod:true,arms,index,control:{count,picks},
    metric:'All 990 reference records through 2022 and from 2023. No seed. Same five-slot task for all, top 128 and 64 plus neighbors. Score complete registrations across periods. Run full once, stop on interruption, invalid output or zero exact groups. Otherwise one call per shortlist. Do not retry.'}
  return {study,requests,papers,words}
}

export function maskedExamples({study,attempts},{words}){
  const ids=new Set(study.control.picks.flatMap(p=>p.ids))
  for(const [i,attempt] of attempts.entries()){
    if(attempt.status!=='answered')continue
    const order=study.arms[i].ids
    const decoded=decodePeriodGroups(attempt.answer,order.map(id=>study.index[id]))
    for(const group of decoded.groups){
      for(const id of group?.ids||[])if(Number.isSafeInteger(id)&&id>0&&id<=order.length)ids.add(order[id-1])
    }
  }
  return Object.fromEntries([...ids].map(i=>[study.index[i].pmid,words[i].text.split(' ').slice(0,36).join(' ')]))
}

const frozenPlan='d9ff83db48771f81478da1a9cb6d2d69db76eb2913409688a6c51c0f31ab0745'
const frozenResult='14800cd0b4ff42cc8d648a5a0e59a75c3dd96f28e5be25e0e425e54fef8dfd2f'

export function blindReplay(data=archive('registration-blind'),input){
  const {study,time,attempts}=data
  if(fingerprint(study)!==frozenPlan)throw Error('Changed plan')
  if(input){
    const fresh=blindPlan(input)
    if(fingerprint(fresh.study)!==frozenPlan||fingerprint(maskedExamples(data,fresh))!==fingerprint(data.excerpts))
      throw Error('Changed masked requests')
  }
  if(fingerprint(data)!==frozenResult)throw Error('Changed run archive')
  const {index,arms,control}=study
  const rows=index.map((p,i)=>({...p,title:'PMID '+p.pmid,present:arms.map(a=>a.ids.includes(i))}))
  if(!attempts.length||attempts.length>arms.length)throw Error('Invalid attempt count')
  const runs=attempts.map((entry,i)=>{
    if(entry.digest!==arms[i].digest||!(Date.parse(entry.started)>=Date.parse(time)))throw Error('Unmatched request')
    if(entry.status==='answered')return entry
    if(i!==attempts.length-1||!['unavailable','length'].includes(entry.status))throw Error('Invalid stopping point')
    return null
  })
  const result=gradeGroups({plan:study,runs,time},rows,control,2022)
  if(!result.methods[0].exact&&attempts.length!==1)throw Error('Stop rule violated')
  if(result.methods[0].exact&&attempts.length<3&&runs.at(-1))throw Error('Missing attempt')
  return {...result,excerpts:data.excerpts,status:arms.map((_,i)=>attempts[i]?.status||'not-run')}
}

export function blindAudit({census,status}){
  const rows=['registration,pmid,period,rank,all_slot,top128_slot,expanded_slot,local_slot']
  for(const {code,members,slots} of census){
    const cells=slots.map((n,i)=>i===3||status[i]==='answered'?n||'miss':status[i])
    for(const p of members)rows.push([code,p.pmid,p.period,p.rank,...cells].join(','))
  }
  return rows.join('\n')+'\n'
}

if(import.meta.main){
  const result=blindReplay(undefined,process.argv[2]?read(process.argv[2]):undefined)
  process.stdout.write(blindAudit(result))
}
