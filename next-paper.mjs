import {readFileSync} from 'node:fs'
import {groupReplay,makePlan} from './group-study.mjs'
import {replicate,replayReplication} from './replication.mjs'
import {nextPaper} from './similarity.mjs'
import {fingerprint} from './dispatch-study.mjs'
import {maskedPapers} from './targets.mjs'
import {commonText} from './trial-groups.mjs'

const read=name=>JSON.parse(readFileSync(new URL('./docs/'+name+'.json',import.meta.url),'utf8'))
const samples=()=>[groupReplay(),replayReplication()]

function build(dirs){
  return samples().map((study,s)=>{
    const {papers,plan}=s?replicate(dirs[s]):makePlan(dirs[s])
    const words=commonText(maskedPapers(papers))
    const frozen=s?read('trial-replication').plan:read('trial-groups').plan
    if(fingerprint(words)!==frozen.words||plan.sources!==frozen.sources)throw Error('Different sample')
    const position=new Map(papers.map((p,i)=>[p.pmid,i]))
    const suggest=nextPaper(words)
    return [...study.methods,study.local].flatMap(m=>m.picks.map(p=>{
      const choice=suggest(p.members.map(q=>position.get(q.pmid)))
      const paper=choice&&papers[choice.i]
      return {method:m.method,slot:p.slot,pmid:paper?.pmid,title:paper?.sentences[0],score:choice?.score}
    }))
  })
}

if(import.meta.main&&process.argv[2]==='--build')
  console.log(JSON.stringify(build(process.argv.slice(3)),null,2))

// Never change the original score. Use registration numbers only to check
// what accepting a candidate would have done to exact membership.
export function followupReplay(){
  const archive=read('next-paper')
  if(fingerprint(archive)!=='7e8b042f1ce4a03fd4a806cc2dc0fc8f31fecb4643e7bc6524b752b293d10406')throw Error('Suggestion archive changed')
  const studies=samples()
  const indices=[read('periods').lock.plan.index,read('trial-replication').plan.index]
  studies.forEach((study,s)=>{
    let j=0
    for(const method of [...study.methods,study.local]){
      for(const p of method.picks){
        const row=archive[s][j++]
        const q=indices[s].find(i=>i.pmid===row.pmid)
        if(!q||row.method!==method.method||row.slot!==p.slot||p.members.some(m=>m.pmid===q.pmid)||!row.title||!(row.score>0))
          throw Error('Unmatched candidate')
        const related=p.missing.some(m=>m.pmid===row.pmid)
        const effect=p.status==='mixed'?'mixed':p.status==='exact'?'lost':
          !related?'different':p.missing.length===1?'completed':'closer'
        p.followup={...row,date:q.date,code:q.code,effect}
      }
    }
    if(j!==archive[s].length)throw Error('Extra candidates')
  })
  return {groups:studies[0],replication:studies[1]}
}

export function followupAudit(){
  const rows=['papers,method,slot,original,extra_pmid,extra_nct,if_added']
  for(const {methods,local} of Object.values(followupReplay()))
    for(const m of [...methods,local])
      for(const {slot,status,followup:f} of m.picks)
        rows.push([methods[0].size,m.method,slot,status,f.pmid,f.code,f.effect].join(','))
  return rows.join('\n')+'\n'
}

if(import.meta.main&&process.argv[2]!=='--build')process.stdout.write(followupAudit())
