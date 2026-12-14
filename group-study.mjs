import {readFileSync} from 'node:fs'
import {periodPlan} from './period-study.mjs'
import {fingerprint} from './dispatch-study.mjs'
import {maskedPapers,trialOrder,trialInput} from './targets.mjs'
import {groupContributions,periodGroupInput,decodePeriodGroups,localGroups,expandGroups,groupInput,commonText,checkGroups} from './trial-groups.mjs'
import {payload} from './subq.mjs'

export function makePlan(dir) {
  return prepareGroups(periodPlan(dir).papers)
}

export function prepareGroups(papers,byPeriod=false){
  const words=commonText(maskedPapers(papers))
  const order=trialOrder(words.map(r=>({period:r.period,sentences:[r.text]})))
  const expanded=expandGroups(words,order)
  if(expanded.size!==128||order.length!==papers.length)throw Error('Unexpected selection')
  const selections={all:new Set(order),top:new Set(order.slice(0,128)),expanded}
  const requests=Object.entries(selections).map(([method,set])=>{
    const sorted=trialInput(words.flatMap((r,i)=>set.has(i)?[{...r,i}]:[]))
    const {task,corpus}=byPeriod?periodGroupInput(sorted):groupInput(sorted)
    const body=payload(task,corpus,byPeriod?'trialByPeriod':'trialGroups')
    if(/heartsleep|actrn|\bkct\b|\bnct\b|\d{5}/i.test(corpus))throw Error('Check identifiers')
    return {method,ids:sorted.map(r=>r.i),digest:fingerprint(body),body}
  })
  const plan={metric:'Five slots. Exact membership against the full sample. Report pure but incomplete groups separately. Invalid, mixed, reused and empty slots earn zero. Stop on truncation or no valid pure group on the first call.',
    sources:fingerprint(papers.map(({pmid,period,code})=>[pmid,period,code])),
    words:fingerprint(words),arms:requests.map(({body,...a})=>a)}
  return {plan,requests,papers,order,words}
}

export function score(answer,ids,papers) {
  const rows=ids.map(i=>papers[i])
  const {groups,excluded,empty}=checkGroups(answer,rows)
  const picks=groups.map(g=>{
    const members=g.ids.map(id=>rows[id-1])
    const codes=new Set(members.map(r=>r.code))
    const family=codes.size===1?papers.filter(p=>codes.has(p.code)):[]
    const status=!family.length?'mixed':family.length===members.length?'exact':'partial'
    return {slot:g.slot,reason:g.reason,status,members,missing:family.filter(p=>!members.includes(p))}
  })
  const count=status=>picks.filter(p=>p.status===status).length
  return {exact:count('exact'),partial:count('partial'),mixed:count('mixed'),excluded,empty,picks}
}

export function groupReplay(dir){
  const read=name=>JSON.parse(readFileSync(import.meta.dir+'/docs/'+name+'.json','utf8'))
  const record=read('trial-groups')
  if(fingerprint(record)!=='037370c3bdf51cb2d0941cc6ebd9bf70e44e5a0a7f01df70255aec9fcfd14266')throw Error('Changed group recording')
  const {plan,titles,runs,time}=record
  const {index,cutoff}=read('periods').lock.plan
  const control=read('trial-local')
  if(fingerprint(control)!=='56d91819d92b24db181b8e65b784140025720e65d4338b7bde3d9fc53b44251d')throw Error('Different local baseline')
  const {rank}=control
  if(rank.length!==index.length||new Set(rank).size!==index.length||
     rank.some((n,i)=>!Number.isInteger(n)||n<1||n>index.length||(n<=128)!==plan.arms[1].ids.includes(i)))
    throw Error('Ranks do not match the frozen shortlist')
  const papers=index.map(({pmid,period,code,date},i)=>({pmid,period,code,date,rank:rank[i],title:titles[pmid]||control.titles[i],
    present:plan.arms.map(a=>a.ids.includes(i))}))
  if(fingerprint(papers.map(p=>[p.pmid,p.period,p.code]))!==plan.sources||
     fingerprint(index.map(p=>p.date))!=='f9fbc72e1983d70daca4b3987c31b0dc6be8c5587eaa9a6db80ed618114f1997')throw Error('Different trial sample')
  if(dir){
    const original=makePlan(dir)
    const local=localGroups(original.words)
    if(original.order.some((i,j)=>rank[i]!==j+1)||local.count!==control.count||
       fingerprint(local.picks)!==fingerprint(control.picks)||
       Object.entries(control.titles).some(([i,title])=>original.papers[i].sentences[0]!==title))throw Error('Local comparison changed')
    if(fingerprint(original.plan)!==fingerprint(plan)||original.papers.some((p,i)=>
      p.date!==papers[i].date||titles[p.pmid]&&titles[p.pmid]!==p.sentences[0]))throw Error('Different texts or requests')
  }
  if(runs.length!==plan.arms.length)throw Error('Incomplete archive')
  const result=gradeGroups({plan,runs,time},papers,control,cutoff)
  // The expanded input is not a rank cutoff. Preserve membership from each recorded request.
  const rankInputs=plan.arms.map(a=>a.ids.map(i=>rank[i]).sort((a,b)=>a-b))
  return {...result,rankInputs}
}

export function gradeGroups({plan,runs,time},papers,control,cutoff){
  const families=new Map()
  for(const p of papers){
    if(!families.has(p.code))families.set(p.code,[])
    families.get(p.code).push(p)
  }
  const eligible=[...families.values()].filter(f=>f.length>=3&&new Set(f.map(p=>p.period)).size===2)
  const methods=plan.arms.map(({method,ids,digest},k)=>{
    const available=eligible.filter(f=>f.every(p=>p.present[k])).length
    if(!runs[k])return {method,size:ids.length,available,picks:[],rejected:[],notRun:true}
    const {answer:raw,usage,started,ms,status,digest:sent}=runs[k]
    const answer=plan.byPeriod?decodePeriodGroups(raw,ids.map(id=>papers[id])):raw
    if(status!=='answered'||digest!==sent||!(Date.parse(started)>=Date.parse(time))||
       !usage.input||!usage.output||!(ms>0))throw Error('Incomplete run')
    const result=score(answer,ids,papers)
    for(const p of result.picks)if([...p.members,...p.missing].some(m=>!m.title))throw Error('Missing source')
    const rejected=answer.groups.flatMap((g,i)=>{
      if(!g||result.picks.some(p=>p.slot===i+1))return []
      const periods=g.ids.map(n=>papers[ids[n-1]]?.period)
      const rejected={slot:i+1,ids:g.ids,single:new Set(periods).size===1}
      if(plan.byPeriod){
        const item=raw['group'+(i+1)]
        const paper=n=>papers[ids[n-1]]
        const misplaced=['earlier','later'].flatMap(label=>item[label].filter(n=>paper(n)?.period!==label))
        if(misplaced.length&&g.ids.every(n=>Number.isInteger(n)&&paper(n))){
          rejected.misplaced=misplaced
          rejected.review=g.ids.map(id=>{
            const {pmid,date,code}=paper(id)
            return {id,pmid,date,code}
          })
        }
      }
      return [rejected]
    })
    return {method,usage,ms,size:ids.length,available,
      ...result,rejected}
  })
  const proposals=control.picks.map(({ids})=>({ids:ids.map(id=>id+1),reason:'TF-IDF'}))
  const result=score({groups:proposals},papers.map((_,i)=>i),papers)
  if(result.excluded||result.picks.some(p=>p.members.some(m=>!m.title)))throw Error('Invalid local comparison')
  const local={...result,method:'local',size:papers.length,count:control.count,available:eligible.length,rejected:[]}
  const census=eligible.map(f=>{
    const members=f.map(({rank,pmid,period,present})=>({rank,pmid,period,present})).sort((a,b)=>a.rank-b.rank)
    const code=f[0].code
    const slots=[...methods,local].map(m=>m.picks.find(p=>p.status==='exact'&&p.members[0].code===code)?.slot||0)
    return {code,members,slots,depth:members.at(-1).rank}
  }).sort((a,b)=>a.depth-b.depth)
  const asWork=p=>({work:p.pmid,codes:[p.code],period:p.period})
  const runsForComparison=[...methods,local].flatMap((m,i)=>m.notRun?[]:[{
    scope:m.method,
    works:papers.filter(p=>m===local||p.present[i]).map(p=>p.pmid),
    groups:m.picks.map(p=>({slot:p.slot,members:p.members.map(asWork)})),
  }])
  const contributions=groupContributions(papers.map(asWork),runsForComparison)
  return {cutoff,total:eligible.length,methods,local,census,contributions}
}

export function groupAudit({census}){
  const header='NCT,PMID,period,rank,complete_at,full_slot,top128_slot,expanded_slot,local_slot'
  const rows=census.flatMap(f=>f.members.map(p=>[f.code,p.pmid,p.period,p.rank,f.depth,...f.slots.map(n=>n||'')].join(',')))
  return [header,...rows].join('\n')+'\n'
}

if(import.meta.main&&process.argv[2]==='--audit'){
  process.stdout.write(groupAudit(groupReplay()))
}else if(import.meta.main){
  const {methods,total,local,census}=groupReplay(process.argv[2])
  console.log('Local TF-IDF',local.count,'eligible components',local.exact,'exact',local.partial,'partial',local.mixed,'mixed')
  for(const family of census)console.log(family.code,family.members.map(p=>p.rank).join(','),family.slots.join('/'))
  for(const {method,size,usage,available,picks,rejected,empty} of methods)
    console.log(method,size,usage,available+'/'+total,picks.map(p=>p.status),rejected.map(p=>p.slot),empty)
}
