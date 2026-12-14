import {readFileSync} from 'node:fs'
import {holdout,compareMethods,minimumPool,unionDepth,firstPosition} from './discovery-check.mjs'
import {queryReplay,wordReplay} from './word-audit.mjs'
import {score,makePlan} from './group-study.mjs'
import {replicate} from './replication.mjs'
import {followupReplay} from './next-paper.mjs'
import {fingerprint} from './dispatch-study.mjs'
import {maskedPapers,trialInput,trialOrder} from './targets.mjs'
import {traceOutcome,pairVotes,referencePairs,registrationHint,tripleLists,commonText,localGroups,expandGroups} from './trial-groups.mjs'
import {paperSearch} from './similarity.mjs'

const read=name=>JSON.parse(readFileSync(new URL('./docs/'+name+'.json',import.meta.url),'utf8'))

// Each known paper gets a turn. Registration numbers choose the evaluation
// cases but never enter the scoring function or the vocabulary.
function build(study,{papers},lock){
  const words=commonText(maskedPapers(papers))
  if(fingerprint(words)!==lock.words||fingerprint(papers.map(p=>[p.pmid,p.period,p.code]))!==lock.sources)
    throw Error('Sample differs from the original run')
  return evaluate(study,papers,words)
}

function evaluate(study,papers,words){
  const search=paperSearch(words)
  const pos=new Map(papers.map((p,i)=>[p.pmid,i]))
  const ids=members=>members.map(p=>pos.get(p.pmid))
  const best=result=>papers[result.results[0]?.i]?.pmid
  const proposals=[...study.methods,study.local].flatMap(m=>m.picks.map(p=>{
    const result=search(ids(p.members))
    if(best(result)!==p.followup.pmid||Math.abs(result.results[0].score-p.followup.score)>1e-10)throw Error('Candidate changed')
    return [m.method,p.slot,result.flagged]
  }))
  const families=study.census.map(({code,members})=>{
    const group=ids(members)
    const rows=group.map(i=>{
      const others=group.filter(n=>n!==i)
      const solo=search([i])
      const hidden=search(others)
      const ranks=others.map(n=>solo.results.find(r=>r.i===n)?.rank??null)
      return {pmid:papers[i].pmid,ranks,first:best(hidden),rank:hidden.results.find(r=>r.i===i)?.rank??null,flag:hidden.flagged}
    })
    return {code,rows,flag:search(group).flagged}
  })
  return {families,proposals}
}

function referenceData(){
  const pairs=read('reference-pairs')
  if(fingerprint(pairs)!=='66c979c388320da53c83cc2966ed0f751e2a65d64e8e17ec07a9f6ae6adaffad')throw Error('Reference pairs changed')
  return {pairs,indices:[read('periods').lock.plan.index,read('trial-replication').plan.index]}
}

// Use the actual selection, even for planned inputs that were never sent.
// Membership in an eligible family comes exclusively from the held-out key.
export function traceFamily(family,methods){
  return methods.map((m,i)=>{
    const missed=family.members.filter(p=>m.pool?!m.pool.includes(p.pmid):p.present?.[i]===false)
    const relevant=m.picks.filter(p=>p.members.some(r=>r.code===family.code))
    const exact=relevant.find(p=>p.status==='exact')
    const state=traceOutcome(m.notRun,exact,missed.length,relevant.map(p=>p.status))
    return {method:m.method,missed:missed.map(p=>p.pmid),slots:relevant.map(p=>p.slot),state}
  })
}

export function seedReplay(){
  const studies=followupReplay()
  const {pairs,indices}=referenceData()
  const triples=read('triple-search')
  if(fingerprint(triples)!=='6a67445e30b054fdc9c009f567d485fabfbcb124d1b823000cfcaaa093ed2cde')throw Error('Triple comparison changed')
  const archive=read('seed-ranks')
  if(fingerprint(archive)!=='52ebd8cb8f347fcb8fbcc6a60e59673489289eb1606a1091de2f2d1ce4220f98')throw Error('Seed audit changed')
  Object.values(studies).forEach((study,s)=>{
    reviewNumbers(study,indices[s],pairs[s])
    study.triplets=triples[s]
    const {families,proposals}=archive[s]
    if(families.length!==study.census.length)throw Error('Incomplete census')
    study.census.forEach((family,i)=>{
      const {code,rows,flag}=families[i]
      if(code!==family.code||rows.length!==family.members.length)throw Error('Different registration')
      family.flag=flag
      family.seeds=rows.map((r,j)=>{
        if(r.pmid!==family.members[j].pmid||r.ranks.length!==rows.length-1)throw Error('Wrong seed')
        return {...r,depth:r.ranks.includes(null)?null:Math.max(...r.ranks)}
      })
    })
    for(const m of [...study.methods,study.local])for(const p of m.picks){
      const entry=proposals.find(([method,slot])=>m.method===method&&p.slot===slot)
      if(!entry)throw Error('Proposal missing')
      p.followup.flag=entry[2]
    }
  })
  const votes=read('five-choices')
  if(fingerprint(votes)!=='f5081083a6b2ddb17da611fa06f5c7f6e40f3a89b0890606dd043814de04ff06')throw Error('Changed five-slot comparison')
  studies.groups.wordVotes=votes[0]
  studies.replication.wordVotes=votes[1]
  studies.groups.words=wordReplay()
  const scope=compareMethods()
  for(const [i,s] of [studies.groups,studies.replication,scope.fresh,scope.followup].entries()){
    const methods=[...s.methods,...(s.local?[{...s.wordVotes,method:'words'},s.local]:[]),...scope.local[i]]
    const ranked=[...scope.positions[i].values()]
    s.unionSize=unionDepth(ranked)
    s.rankedCounts=Object.fromEntries(Object.keys(ranked[0]).map(id=>[id,ranked.filter(p=>p[id]!==null).length]))
    for(const f of s.census){
      f.trace=traceFamily(f,methods)
      for(const p of f.members){
        p.positions=scope.positions[i].get(p.pmid)
        p.firstPosition=firstPosition(p.positions)
        if((p.positions.tfidf<=128)!==p.present[s.methods.findIndex(m=>m.method==='top')]||
          (p.rank&&p.rank!==p.positions.tfidf))throw Error('Wrong paper order')
        if(i>=2&&((p.positions.hybrid??Infinity)<=128)!==p.present[1])throw Error('Hybrid mismatch')
      }
    }
    const exact=s.census.filter(f=>f.trace[0].state==='exact').sort((a,b)=>a.trace[0].slots[0]-b.trace[0].slots[0])
    const sets=exact.map(f=>[f])
    if(exact.length>1)sets.push(exact)
    s.minimumPools=sets.map(set=>{
      const members=set.flatMap(f=>f.members)
      return {codes:set.map(f=>f.code),pmids:members.map(p=>p.pmid),
        ...minimumPool(ranked,members.map(p=>p.positions))}
    })
    for(const m of scope.local[i])delete m.pool
  }
  scope.followup.queries=queryReplay()
  // Indices keep the dots in the full request's order as the cutoff changes.
  const ranks=scope.followup.queries.pmids.map(id=>scope.positions[3].get(id))
  const order=key=>ranks.map((row,i)=>({i,rank:row[key]})).filter(r=>r.rank!=null)
    .sort((a,b)=>a.rank-b.rank).map(r=>r.i)
  scope.followup.orders={top:order('tfidf'),fusion128:order('hybrid')}
  scope.followup.prefixCoverage=read('prefix-coverage')
  for(const pick of scope.followup.methods[0].picks){
    for(const p of pick.members)p.positions=scope.positions[3].get(p.pmid)
  }
  delete scope.positions
  scope.holdout=holdout()
  studies.groups.scope=scope
  return studies
}

export function seedAudit(){
  const out=['papers,nct,seed_pmid,unseeded_rank,neighbors_required,hidden_rank,first_pmid,returned_first,flag_if_hidden,flag_when_complete']
  for(const study of Object.values(seedReplay()))for(const f of study.census)for(const [i,r] of f.seeds.entries())
    out.push([study.methods[0].size,f.code,r.pmid,f.members[i].rank,r.depth,r.rank,r.first,r.pmid===r.first,r.flag,f.flag].join(','))
  return out.join('\n')+'\n'
}

// Keep only frequency counts. Independent column numbers in each sample
// preserve cosine similarity without shipping sentences or a dictionary.
function counts({papers}){
  const words=commonText(maskedPapers(papers))
  const columns=[...new Set(words.flatMap(p=>p.text.split(' ')))].sort()
  const ids=new Map(columns.map((w,i)=>[w,i]))
  return words.map(({text})=>{
    const entries=new Map()
    for(const word of text.split(' ')){
      const id=ids.get(word)
      entries.set(id,(entries.get(id)||0)+1)
    }
    return [...entries].sort(([a],[b])=>a-b).flat()
  })
}

function restore(data,papers){
  if(data.length!==papers.length)throw Error('Wrong row count')
  // The existing tokenizer accepts lowercase letters. Base 26 provides a
  // distinct surrogate for each column, with no need to restore the word.
  const token=i=>'w'+i.toString(26).replace(/[0-9a-p]/g,c=>String.fromCharCode(97+parseInt(c,26)))
  return data.map((row,i)=>{
    const terms=[]
    for(let j=0;j<row.length;j+=2)terms.push(...Array(row[j+1]).fill(token(row[j])))
    return {text:terms.join(' '),period:papers[i].period}
  })
}

function inputs(){
  const data=read('term-counts')
  if(fingerprint(data)!=='312bb4120de7cfbb69dfebd7c0dbd52c8579eca755fec570067507bc1836cee6')throw Error('Term counts changed')
  const second=read('trial-replication').plan
  const indices=[read('periods').lock.plan.index,second.index]
  return indices.map((papers,i)=>({papers,words:restore(data[i],papers)}))
}


// Use only anonymized word counts and the time label for proposal generation.
// Map back to registration numbers only after the five slots have been allocated.
export function fiveChoices(){
  return inputs().map(({words,papers},i)=>{
    const plan=read(i?'trial-replication':'trial-groups').plan
    const ids=plan.arms[0].ids
    if(ids.length!==papers.length||new Set(ids).size!==ids.length||
      fingerprint(papers.map(p=>[p.pmid,p.period,p.code]))!==plan.sources)throw Error('Changed sample')
    const task=pairVotes(ids.map(id=>words[id]))
    let step=task.next()
    while(!step.done)step=task.next()
    const {pairs,queries,count,picks}=step.value
    const result=score({groups:picks.map(({ids})=>({ids,reason:'AND'}))},ids,papers)
    if(result.excluded)throw Error('Invalid local group')
    return {pairs,queries,count,picks:result.picks.map(({slot,status,members})=>({
      slot,status,votes:picks[slot-1].votes,members:members.map(({pmid,period,code})=>({pmid,period,code})),
    }))}
  })
}

export function tripleAudit(){
  const out=['papers,neighbors,nct,members,total_candidates,rank,selected_in_five,members_in_first_128,savant_full_slot']
  for(const study of Object.values(seedReplay()))for(const arm of study.triplets)for(const family of study.census){
    const rank=arm.hits[family.code]
    out.push([study.methods[0].size,arm.k,family.code,family.members.length,arm.count,rank,
      arm.picks.some(p=>p.rank===rank),family.members.filter(m=>arm.selection.includes(m.pmid)).length,family.slots[0]||''].join(','))
  }
  return out.join('\n')+'\n'
}

export function referenceAudit(){
  const out=['papers,method,slot,pmid,group_hint,group_result,neighbor_1,neighbor_2,neighbor_hint,neighbor_result,actual']
  const {indices,pairs}=referenceData()
  for(const [s,study] of Object.values(followupReplay()).entries()){
    const population=reviewNumbers(study,indices[s],pairs[s])
    const add=(method,slot,r)=>out.push([population.length,method,slot,r.pmid,r.hint,r.outcome,r.refs[0],r.refs[1],r.near,r.local,r.code].join(','))
    for(const row of population)add('neighbors','',row)
    for(const m of [...study.methods,study.local])for(const p of m.picks)for(const r of p.checks)add(m.method,p.slot,r)
  }
  return out.join('\n')+'\n'
}

export function verifyRanks(){
  if(fingerprint(referenceIndex())!==fingerprint(referenceData().pairs))throw Error('Nearest pairs changed')
  if(fingerprint(measureTriples())!==fingerprint(read('triple-search')))throw Error('Triple rankings changed')
  const samples=inputs()
  const original=read('trial-local')
  const second=read('trial-replication').plan
  const locks=[read('trial-groups').plan,second]
  const reference=read('seed-ranks')
  return Object.values(seedReplay()).map((study,s)=>{
    const {papers,words}=samples[s]
    const expected=s?second.local:original
    const order=trialOrder(words.map(p=>({period:p.period,sentences:[p.text]})))
    if(order.length!==papers.length||order.some((id,j)=>(s?papers[id].rank:original.rank[id])!==j+1))
      throw Error('Search order changed')
    const expanded=expandGroups(words,order)
    const sets=[new Set(order),new Set(order.slice(0,128)),expanded]
    sets.forEach((set,k)=>{
      const selected=trialInput(words.flatMap((p,i)=>set.has(i)?[{i,period:p.period}]:[]))
      if(fingerprint(selected.map(r=>r.i))!==fingerprint(locks[s].arms[k].ids))throw Error('Selection changed')
    })
    const local=localGroups(words)
    if(expected.count!==local.count||fingerprint(local.picks.map(p=>p.ids))!==fingerprint(expected.picks.map(p=>p.ids)))
      throw Error('Local proposals changed')
    const result=evaluate(study,papers,words)
    if(fingerprint(result)!==fingerprint(reference[s]))throw Error('Neighbor comparison changed')
    return {papers:order.length,groups:result.families.length,starts:result.families.reduce((n,f)=>n+f.rows.length,0),proposals:result.proposals.length}
  })
}

export function referenceIndex(){
  return inputs().map(({words})=>referencePairs(words))
}

function reviewNumbers(study,papers,pairs){
  const records=papers.map(({pmid,code})=>({work:pmid,codes:[code]}))
  const lookup=new Map(records.map(p=>[p.work,p]))
  const result=(actual,guess)=>!guess?'skip':guess===actual?'hit':'wrong'
  const summary=rows=>Object.fromEntries(['hit','wrong','skip'].map(k=>[k,rows.filter(v=>v===k).length]))
  const all=papers.map(({pmid,code},i)=>{
    const refs=pairs[i].map(j=>records[j])
    const near=registrationHint(pmid,refs)
    return {pmid,code,refs:refs.map(p=>p.work),near,local:result(code,near)}
  })
  const byId=new Map(all.map(row=>[row.pmid,row]))
  const eligible=new Set(study.census.flatMap(f=>f.members.map(p=>p.pmid)))
  const coverage=(rows,k)=>rows.filter(r=>eligible.has(r.pmid)&&r[k]==='hit').length
  study.reference={...summary(all.map(r=>r.local)),eligible:eligible.size,covered:coverage(all,'local')}
  for(const m of [...study.methods,study.local]){
    if(m.notRun)continue
    const rows=[]
    for(const p of m.picks){
      p.checks=p.members.map(({pmid,code})=>{
        const others=p.members.filter(q=>q.pmid!==pmid).map(q=>lookup.get(q.pmid))
        const hint=registrationHint(pmid,others)
        return {...byId.get(pmid),hint,outcome:result(code,hint)}
      })
      rows.push(...p.checks)
    }
    if(new Set(rows.map(r=>r.pmid)).size!==rows.length)throw Error('Reused paper')
    m.review={group:summary(rows.map(r=>r.outcome)),near:summary(rows.map(r=>r.local)),
      covered:coverage(rows,'outcome'),onlyGroup:rows.filter(r=>r.outcome==='hit'&&r.local!=='hit').length,
      onlyNear:rows.filter(r=>r.local==='hit'&&r.outcome!=='hit').length}
  }
  return all
}

export function measureTriples(){
  return inputs().map(({papers,words})=>{
    const sizes=new Map()
    for(const p of papers)sizes.set(p.code,(sizes.get(p.code)||0)+1)
    return tripleLists(words).map(({k,ranked})=>{
      const order=new Set(),picks=[],hits={}
      const counts={exact:0,partial:0,mixed:0}
      for(const [i,{ids,picked}] of ranked.entries()){
        const members=ids.map(id=>papers[id])
        for(const p of members)order.add(p.pmid)
        const code=members[0].code
        const status=members.some(p=>p.code!==code)?'mixed':sizes.get(code)===3?'exact':'partial'
        counts[status]++
        if(status==='exact')hits[code]=i+1
        if(picked)picks.push({rank:i+1,ids:members.map(p=>p.pmid),status})
      }
      return {k,count:ranked.length,...counts,picks,hits,selection:[...order].slice(0,128)}
    })
  })
}

if(import.meta.main){
  if(process.argv[2]==='--counts'){
    console.log(JSON.stringify([counts(makePlan(process.argv[3])),counts(replicate(process.argv[4]))]))
  }else if(process.argv[2]==='--verify'){
    for(const row of verifyRanks())console.log('Verified',row)
  }else if(process.argv[2]==='--build'){
    const {groups,replication}=followupReplay()
    console.log(JSON.stringify([build(groups,makePlan(process.argv[3]),read('trial-groups').plan),
      build(replication,replicate(process.argv[4]),read('trial-replication').plan)],null,2))
  }else if(process.argv[2]==='--five')console.log(JSON.stringify(fiveChoices()))
  else if(process.argv[2]==='--triples')process.stdout.write(tripleAudit())
  else if(process.argv[2]==='--references')process.stdout.write(referenceAudit())
  else process.stdout.write(seedAudit())
}
