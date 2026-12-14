import {rankNeighbors} from './similarity.mjs'
import {comparisonCsv,lexicalSearch} from './vault.mjs'

import {scanSimilarity,trialOrder} from './targets.mjs'

// Keep the closest candidates per paper. Identifiers, dates and the answer key cannot
// affect edge weights. Both periods must occur in the finished component.
function nearestPapers(rows,limit) {
  const nearest=rows.map(()=>[])
  function insert(i,id,score){
    const list=nearest[i]
    if(list.length===limit&&score<=list[limit-1].score)return
    list.push({id,score})
    list.sort((a,b)=>b.score-a.score)
    if(list.length>limit)list.pop()
  }
  const input=rows.map(r=>({sentences:[r.text]}))
  scanSimilarity(input,(i,j,score)=>{
    if(score>0){
      insert(i,j,score)
      insert(j,i,score)
    }
  })
  return nearest
}

// Allow non-reciprocal links so this tests a different strategy from localGroups.
export function tripleLists(rows){
  const nearest=nearestPapers(rows,8)
  return [2,3,8].map(k=>({k,ranked:rankTriples(rows,nearest,k)}))
}

function rankTriples(rows,nearest,k){
  const choices=[]
  for(const [i,list] of nearest.entries()){
    const limit=Math.min(list.length,k)
    for(let a=0;a<limit;a++)for(let b=a+1;b<limit;b++){
      const left=list[a],right=list[b]
      if(rows[left.id].period===rows[i].period&&rows[right.id].period===rows[i].period)continue
      choices.push({ids:[i,left.id,right.id],score:(left.score+right.score)/2})
    }
  }
  choices.sort((a,b)=>b.score-a.score||a.ids[0]-b.ids[0])
  const seen=new Set(),used=new Set()
  const triples=[]
  for(const {ids,score} of choices){
    const key=[...ids].sort((a,b)=>a-b).join(',')
    if(seen.has(key))continue
    seen.add(key)
    const picked=used.size<15&&!ids.some(i=>used.has(i))
    if(picked)for(const i of ids)used.add(i)
    triples.push({ids,score,picked})
  }
  return triples
}

export function splitPapers(rows){
  const parts=[[],[],[],[]]
  rows.forEach(({text,period},i)=>parts[i%4].push({sentences:[text],period,i}))
  return parts.flatMap(part=>trialOrder(part).slice(0,32).map(n=>part[n].i)).sort((a,b)=>a-b)
}

export function localGroups(rows) {
  const nearest=nearestPapers(rows,2)
  const seen=new Set(),components=[]
  for(let i=0;i<rows.length;i++){
    if(seen.has(i))continue
    const queue=new Set([i])
    let min=1
    for(const j of queue){
      seen.add(j)
      for(const {id,score} of nearest[j]){
        if(!nearest[id].some(q=>q.id===j))continue
        queue.add(id)
        min=Math.min(min,score)
      }
    }
    const ids=[...queue]
    if(ids.length>=3&&new Set(ids.map(k=>rows[k].period)).size===2)components.push({ids,min})
  }
  components.sort((a,b)=>b.min-a.min)
  return {picks:components.slice(0,5),count:components.length}
}

// Keep the initial seeds fixed. Each gets at most one unused neighbor,
// including matches in its own period.
export function expandGroups(words,order){
  const seeds=new Set(order.slice(0,64))
  const nearest=words.map(()=>[])
  for(const {i,j} of rankNeighbors(words,false,seeds)){
    nearest[i].push(j)
    nearest[j].push(i)
  }
  const expanded=new Set(seeds)
  for(const i of seeds){
    const next=nearest[i].find(j=>!expanded.has(j))
    if(next!==undefined)expanded.add(next)
  }
  return expanded
}

// Compute the vocabulary once before selecting a subset. Recomputing on a
// shortlist would discard different words and confound the comparison.
export function commonText(rows,minimum=10) {
  const freq=new Map()
  const words=rows.map(row=>{
    const list=row.sentences.flatMap(s=>s.replace(/^[0-9]+ /,'').replace(/\[[^\]]+\]/g,' ')
      .replace(/\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/ig,' ')
      .match(/(?<![\p{L}\d])[a-z]{2,}(?![\p{L}\d])/gu)||[])
    for(const word of new Set(list))freq.set(word,(freq.get(word)||0)+1)
    return list
  })
  return words.map((list,i)=>({period:rows[i].period,text:list.filter(w=>freq.get(w)>=minimum).join(' ')}))
}

export function registryInput({questions,records}){
  const masked=r=>typeof r?.text==='string'&&/^(?:[a-z]{2,} )*[a-z]{2,}$/.test(r.text)&&!/:|\b(?:nct|pmid)\b/.test(r.text)
  if(!Array.isArray(questions)||!questions.length||questions.length>15||
     !questions.every((q,i)=>q?.id==='Q'+(i+1)&&masked(q)))throw Error('Invalid question')
  if(!Array.isArray(records)||records.length<2||records.length+questions.length>2000||
     !records.every(r=>Number.isSafeInteger(r?.id)&&r.id>=1&&r.id<=2000&&masked(r))||
     new Set(records.map(r=>r.id)).size!==records.length)throw Error('Invalid references')
  // Rebuild the wire objects here so extra bibliographic fields never leave the server.
  const fields=({id,text})=>({id,text})
  const corpus=JSON.stringify({questions:questions.map(fields),records:records.map(fields)})
  if(corpus.length>8000000)throw Error('Too many characters')
  const task='For each Q paper, find TWO distinct records D that most likely report the very same registered trial. Compare distinctive details of design, study arms, population, follow-up and outcomes. A shared topic alone is insufficient. These are common words from masked titles and abstracts. Include secondary reports. Return the two integer D IDs in a and b, or both zero if uncertain or fewer than two credible matches. Answer every Q. A brief reason should name one clue and one limitation. Do not guess registration numbers, give medical advice or infer participant overlap as fact.'
  return {task,corpus}
}

export function registryAnswer(answer,{questions,records}){
  const ids=new Set(records.map(r=>r.id))
  return questions.map(({id})=>{
    const {a,b,reason}=answer?.[id]||{}
    if(typeof reason!=='string'||!reason.trim()||reason.length>4000)return {id,invalid:true}
    if(a===0&&b===0)return {id,refs:[],reason}
    if(a===b||!ids.has(a)||!ids.has(b))return {id,invalid:true}
    return {id,refs:[a,b],reason}
  })
}

export function groupInput(rows) {
  if(!Array.isArray(rows)||rows.length<3||rows.length>20000)throw Error('Invalid group input')
  const early=rows.findIndex(r=>r?.period==='later')
  if(early<1)throw Error('Missing period')
  const corpus=JSON.stringify(rows.map((row,i)=>{
    const period=i<early?'earlier':'later'
    if(row?.period!==period||typeof row.text!=='string'||! /^(?:[a-z]{2,} )*[a-z]{2,}$/.test(row.text))
      throw Error('Invalid masked text or order')
    return {id:i+1,period,text:row.text}
  }))
  if(corpus.length>21000000)throw Error('Too many characters')
  const task='A reviewer wants to find sets of papers reporting the same registered trial. You see only common lowercase words in original order. Numbers and many words were removed. Identify up to five disjoint groups of three or more paper IDs each. Include ALL likely papers from that trial within this collection. Each group must include at least one earlier ID (1 to '+early+') and at least one later ID ('+(early+1)+' to '+rows.length+'). Require distinctive shared study features beyond topic alone. Include one short reason per group explaining the link and an uncertainty. Never guess identifiers, claim proven participant overlap or give medical advice. Use each ID at most once. Abstain if unsure. Return an empty groups array if none.'
  return {task,corpus}
}

// Period-specific fields keep a highly similar, single-period set from
// taking a cross-period slot. The original task remains frozen for replay.
export function periodGroupInput(rows){
  const {corpus}=groupInput(rows)
  const end=rows.findIndex(r=>r.period==='later')
  const task='Find groups of at least three papers reporting one registered trial across BOTH time periods. The papers have only common words, in order. Start with a later report and find its earlier counterpart. Then add every other matching paper, including secondary reports. Require distinctive matching design details beyond the topic. Do not infer participant overlap as fact, guess trial numbers or give medical advice. Return group1 through group5 in descending confidence. Each proposed group MUST have at least one earlier ID (1 to '+end+') in earlier, AND at least one later ID ('+(end+1)+' to '+rows.length+') in later. Count at least three different IDs per group. Never reuse any ID. Give a short reason with one matching clue and one uncertainty. For each unused slot return both arrays empty and an empty reason. Check both ID ranges before returning.'
  return {task,corpus}
}

export function decodePeriodGroups(answer,rows){
  const groups=[]
  for(let i=1;i<=5;i++){
    const item=answer?.['group'+i]
    if(!Array.isArray(item?.earlier)||!Array.isArray(item.later)||typeof item.reason!=='string')
      throw Error('Missing period group')
    const {earlier,later,reason}=item
    if(!earlier.length&&!later.length&&!reason.trim()){
      groups.push(null)
      continue
    }
    const valid=earlier.every(id=>rows[id-1]?.period==='earlier')&&later.every(id=>rows[id-1]?.period==='later')
    groups.push({ids:[...earlier,...later],reason:valid?reason:''})
  }
  return {groups,byPeriod:true}
}

export function checkGroups(answer,rows) {
  if(!Array.isArray(answer?.groups)||answer.groups.length>5)throw Error('Invalid groups')
  const seen=new Set(), groups=[],rejected=[]
  let empty=5-answer.groups.length
  for(const [i,g] of answer.groups.entries()){
    if(g===null&&answer.byPeriod===true){empty++;continue}
    if(!Array.isArray(g?.ids)||g.ids.length<3||g.ids.length>rows.length||
       new Set(g.ids).size!==g.ids.length||
       g.ids.some(id=>!Number.isSafeInteger(id)||id<1||id>rows.length||seen.has(id))){
      rejected.push({slot:i+1,issue:'invalid'})
      continue
    }
    if(new Set(g.ids.map(id=>rows[id-1].period)).size!==2){
      rejected.push({slot:i+1,issue:'single',ids:g.ids})
      continue
    }
    if(typeof g.reason!=='string'||!g.reason.trim()||g.reason.length>4000){
      rejected.push({slot:i+1,issue:'format'})
      continue
    }
    for(const id of g.ids)seen.add(id)
    groups.push({slot:i+1,ids:g.ids,reason:g.reason.trim()})
  }
  return {groups,excluded:rejected.length,empty,rejected}
}

// A paper can mention another trial, so report identifier overlap without
// silently merging participants or treating an absent number as a negative.
export function groupEvidence(groups,selected,eligible) {
  const source=({work,title,date,url,codes,period})=>({work,title,date,url,codes,period})
  const sent=new Set(selected.map(p=>p.work))
  return groups.map(({slot,ids,reason})=>{
    const members=ids.map(id=>({...source(selected[id-1]),id}))
    const codes=new Set(members.flatMap(p=>p.codes))
    const status=members.some(p=>p.codes.length!==1)?'unknown':codes.size===1?'shared':'different'
    const included=new Set(members.map(p=>p.work))
    const others=status==='shared'?eligible.filter(p=>!included.has(p.work)&&p.codes.some(code=>codes.has(code)))
      .map(p=>({...source(p),sent:sent.has(p.work)})):[]
    return {slot,reason,members,status,others}
  })
}

// Keep hypotheses out of source codes so repeated reviews cannot turn a
// guess into a witness. Omit abstracts from exported references.
export function missingRegistrationChecks(members,eligible,pairs){
  const checks=[]
  const positions=new Map(eligible.map((p,i)=>[p.work,i]))
  for(const p of members){
    if(p.codes.length)continue
    const others=members.filter(q=>q.work!==p.work)
    const neighbors=pairs[positions.get(p.work)].map(i=>eligible[i])
    const group=registrationHint(p.work,others)
    const near=registrationHint(p.work,neighbors)
    checks.push({work:p.work,group,near,neighborWorks:neighbors.map(q=>q.work),
      conflict:!!(group&&near&&group!==near),decision:'pending'})
  }
  return checks
}

// Compare stable source IDs before looking up registrations or judgments.
// A subset can expose an omission, even if neither run adds a replacement.
export function proposalDifferences(proposals) {
  const sets = proposals.map(({scope, slot, ids}) => ({scope, slot, ids: new Set(ids)}))
  const differences = []
  for (const [i, a] of sets.entries()) {
    for (const b of sets.slice(i + 1)) {
      if (a.scope === b.scope) continue
      const shared = [...a.ids].filter(id => b.ids.has(id))
      if (shared.length < 2 || (shared.length === a.ids.size && shared.length === b.ids.size)) continue
      const side = ({scope, slot, ids}, other) => ({
        scope, slot, only: [...ids].filter(id => !other.ids.has(id)),
      })
      differences.push({shared, left: side(a,b), right: side(b,a)})
    }
  }
  return differences.sort((a,b) => b.shared.length - a.shared.length ||
    (a.left.only.length + a.right.only.length) - (b.left.only.length + b.right.only.length))
}

// Compare stable work IDs. The same numbered slot can refer to different papers.
export function compareGroups(group,runs){
  const ids=group.members.map(p=>p.work)
  return runs.map(({scope,works,groups})=>{
    const input=new Set(works)
    const selected=groups.some(g=>g.members.length===ids.length&&g.members.every(p=>ids.includes(p.work)))
    return {scope,selected,count:ids.filter(id=>input.has(id)).length}
  })
}

// Use identifiers only after ranking. Papers with several registration
// numbers cannot tell us which trial this report belongs to.
export function registrationCoverage(eligible,selected){
  const sent=new Set(selected.map(p=>p.work))
  const byCode=new Map()
  for(const p of eligible){
    if(p.codes.length!==1)continue
    const code=p.codes[0]
    if(!byCode.has(code))byCode.set(code,new Map())
    byCode.get(code).set(p.work,p)
  }
  const groups=[]
  for(const [code,works] of byCode){
    const papers=[...works.values()]
    if(papers.length<3||!papers.some(p=>p.period==='earlier')||!papers.some(p=>p.period==='later'))continue
    const missing=papers.filter(p=>!sent.has(p.work))
    groups.push({code,count:papers.length,missing})
  }
  return groups.sort((a,b)=>b.missing.length-a.missing.length)
}

// Never use the target's own metadata to propose a registration. A tied
// cutoff must not let input order choose which registration is suggested.
export function referencePairs(rows){
  return nearestPapers(rows,3).map(list=>list.length<2||(list.length>2&&list[1].score-list[2].score<=1e-10)?[]:list.slice(0,2).map(n=>n.id))
}

export function firstRepeatedPair(references){
  const seen=new Map()
  for(const r of references.slice(0,8)){
    if(!/^NCT\d{8}$/.test(r.code)||!r.work)continue
    const first=seen.get(r.code)
    if(first&&first.work!==r.work)return [first,r]
    seen.set(r.code,r)
  }
  return []
}

export function registrationHint(work,others){
  const witnesses=new Set()
  let candidate
  for(const p of others){
    if(!p.work||work===p.work||p.codes.length!==1)return null
    const code=p.codes[0]
    if(!/^NCT\d{8}$/.test(code)||(candidate&&candidate!==code))return null
    witnesses.add(p.work)
    candidate=code
  }
  return witnesses.size>=2?candidate:null
}

// Use known reference numbers locally, never the number of the question paper.
// A pair must be supported by distinct works. Break score ties by stable input ID.
export function trialShortlists(questions,records,orders){
  const notes=records.map(({id,text})=>({path:id,text}))
  const bm=lexicalSearch(notes,questions.map(q=>q.text),'bm25',Infinity)
  return orders.map((cosine,i)=>{
    const scores=new Map()
    for(const list of [cosine,bm[i].map(r=>r.path)]){
      list.forEach((id,n)=>scores.set(id,(scores.get(id)||0)+1/(61+n)))
    }
    const groups=new Map()
    for(const r of records){
      if(!scores.has(r.id)||!r.work||!/^NCT\d{8}$/.test(r.code))continue
      if(!groups.has(r.code))groups.set(r.code,[])
      groups.get(r.code).push(r)
    }
    const pairs=[]
    for(const group of groups.values()){
      const [a,...rest]=group.sort((x,y)=>scores.get(y.id)-scores.get(x.id)||x.id-y.id)
      const b=rest.find(r=>r.work!==a.work)
      if(b)pairs.push({ids:[a.id,b.id],score:scores.get(a.id)+scores.get(b.id)})
    }
    return pairs.sort((a,b)=>b.score-a.score||a.ids[0]-b.ids[0]).slice(0,4).flatMap(p=>p.ids)
  })
}

// Compare exact membership, independent of the order of calls and display slots.
// Exclude ambiguous records from the reference set before evaluating any run.
export function traceOutcome(skipped,complete,missing,statuses){
  if(complete&&missing)throw Error('Recovered a paper outside the input')
  if(skipped)return 'skipped'
  if(complete)return 'exact'
  if(missing)return 'absent'
  if(statuses.includes('partial'))return 'partial'
  if(statuses.includes('mixed'))return 'mixed'
  return statuses.length?'unknown':'unselected'
}

// Only unambiguous records define the reference set. Analyst suggestions stay separate.
export function registrationDepths(eligible,order){
  const rank=new Map(order.map((i,j)=>[eligible[i].work,j+1]))
  return registrationCoverage(eligible,[]).map(({code,missing})=>{
    const positions=missing.map(p=>rank.get(p.work)??null)
    return {code,positions,complete:positions.includes(null)?null:Math.max(...positions)}
  })
}

export function registrationTraces(eligible,runs){
  const inputs=runs.map(run=>new Set(run.works))
  return registrationCoverage(eligible,[]).map(({code,missing:papers})=>{
    const works=papers.map(p=>p.work)
    const ids=new Set(works)
    const trace=runs.map(({scope,groups},index)=>{
      const missed=works.filter(id=>!inputs[index].has(id))
      const picks=groups.filter(g=>g.members.some(p=>ids.has(p.work)))
      const states=picks.map(({members})=>{
        if(members.some(p=>p.codes.length!==1))return 'unknown'
        if(members.some(p=>p.codes[0]!==code||!ids.has(p.work)))return 'mixed'
        return new Set(members.map(p=>p.work)).size===ids.size&&members.length===ids.size?'exact':'partial'
      })
      const state=traceOutcome(false,states.includes('exact'),missed.length,states)
      return {scope,state,missed,slots:picks.map(p=>p.slot)}
    })
    return {code,works,trace}
  })
}

export function contributionUnion(comparisons){
  if(!comparisons.length)return []
  return comparisons[0].rows.map(({code,full},i)=>{
    const matches=[full,...comparisons.map(c=>c.rows[i].other)].filter(r=>r.slot)
    return {code,matches:matches.map(({scope,slot})=>({scope,slot}))}
  })
}

export function groupContributions(eligible,runs){
  const full=runs.find(r=>r.scope==='all')
  if(!full||runs.length<2)return []
  const families=registrationCoverage(eligible,[]).map(({code,missing})=>({
    code,works:missing.map(p=>p.work),
  }))
  const measure=({scope,works,groups})=>{
    const input=new Set(works)
    return families.map(({code,works:ids})=>{
      const count=ids.filter(id=>input.has(id)).length
      const match=count===ids.length&&groups.find(g=>
        g.members.length===ids.length&&g.members.every(p=>p.codes.length===1&&p.codes[0]===code)&&
        ids.every(id=>g.members.some(p=>p.work===id)))
      return {scope,count,slot:match?.slot||null}
    })
  }
  const all=measure(full)
  return runs.filter(r=>r!==full).map(run=>{
    const comparison=measure(run)
    const counts={fullOnly:0,both:0,otherOnly:0,neither:0}
    const rows=families.map(({code,works},i)=>{
      const a=all[i],b=comparison[i]
      const outcome=a.slot?(b.slot?'both':'fullOnly'):(b.slot?'otherOnly':'neither')
      counts[outcome]++
      return {code,size:works.length,outcome,full:a,other:b}
    })
    return {scope:run.scope,counts,rows}
  })
}

// Count distinct publications. Retaining a substitute pair is different from retaining the same citations.
export function registrationAccess(code,references,order,chosen,inputs){
  const eligible=new Map(references.filter(r=>code&&r.code===code&&r.work).map(r=>[r.id,r.work]))
  const distinct=ids=>new Set(ids.map(id=>eligible.get(id)).filter(Boolean)).size
  const seen=new Set()
  const second=order.findIndex(id=>{
    if(eligible.has(id))seen.add(eligible.get(id))
    return seen.size===2
  })
  return {
    available:new Set(eligible.values()).size,secondRank:second<0?null:second+1,
    inputs:inputs.map(ids=>({
      count:distinct(ids),
      exactPair:chosen.length===2&&distinct(chosen)===2?chosen.every(id=>ids.includes(id)):null,
    })),
  }
}

// A model cannot propose a shared number if no two distinct works in its input share one.
export function possibleRegistrations(records){
  const groups=new Map()
  for(const {code,work} of records){
    if(!work||!/^NCT\d{8}$/.test(code))continue
    if(!groups.has(code))groups.set(code,new Set())
    groups.get(code).add(work)
  }
  return [...groups.values()].filter(works=>works.size>=2).length
}

// Work IDs survive filtering and renumbering. Use registration metadata only
// after the user has fixed the query against the masked collection.
export function comparePaperSearch(eligible,seeds,hits,runs){
  const byWork=new Map(eligible.map(p=>[p.work,p]))
  const found=new Set(hits)
  if(seeds.length!==2||seeds[0]===seeds[1]||seeds.some(id=>!found.has(id))||
    found.size!==hits.length||hits.some(id=>!byWork.has(id)))throw Error('Invalid paper search')
  const [a,b]=seeds.map(id=>byWork.get(id).codes)
  const status=a.length!==1||b.length!==1?'unknown':a[0]===b[0]?'shared':'different'
  const code=status==='shared'?a[0]:null
  const reference=code?eligible.filter(p=>p.codes.length===1&&p.codes[0]===code).map(p=>p.work):[]
  const missing=reference.filter(id=>!found.has(id))
  const unclear=hits.filter(id=>byWork.get(id).codes.length!==1)
  const other=code?hits.filter(id=>{
    const codes=byWork.get(id).codes
    return codes.length===1&&codes[0]!==code
  }):[]
  const comparisons=runs.map(run=>{
    const input=new Set(run.works)
    const missingSeeds=seeds.filter(id=>!input.has(id))
    const proposal=run.groups.find(g=>seeds.every(id=>g.members.some(m=>m.work===id)))
    const group=new Set(proposal?.members.map(m=>m.work))
    return {
      scope:run.scope,slot:proposal?.slot??null,missingSeeds,
      outsideInput:hits.filter(id=>!input.has(id)),
      additional:[...group].filter(id=>!found.has(id)),
      outsideGroup:proposal?hits.filter(id=>!group.has(id)):null,
    }
  })
  return {status,code,reference,missing,unclear,other,comparisons}
}

// A paper may recur across proposals. Within one proposal, preserve both the
// registration check and any follow-up decision without duplicating the row.
export function paperReviewCsv(runs) {
  const amended=runs.some(r=>r.groups.some(g=>g.edits?.length))
  const rows = [[
    'run', 'method', 'input_size', 'proposal', 'group_status', 'group_decision', 'review_note',
    'role', 'in_input', 'work', 'source_url', 'registrations', 'registry_urls', 'followup_decision',
  ]]
  const checked=runs.some(r=>r.groups.some(g=>g.check))
  if(amended)rows[0].push('reviewed_membership','membership_changes')
  if(checked)rows[0].push('registration_check')
  for (const [i, run] of runs.entries()) {
    const input = new Set(run.works)
    for (const group of run.groups) {
      const seen = new Set()
      const append = (paper, role) => {
        if (seen.has(paper.work)) return
        seen.add(paper.work)
        rows.push([
          String(i + 1), run.scope, String(input.size), String(group.slot), group.status, group.decision, group.note,
          role, input.has(paper.work) ? 'yes' : 'no', paper.work, paper.url || '', paper.codes.join(' '),
          paper.codes.map(code => 'https://clinicaltrials.gov/study/' + code).join(' '),
          group.followup?.work === paper.work ? group.followup.decision : '',
          ...(amended?[group.edits?.length?(group.edits.at(-1).includes(paper.work)?'included':'separate'):'unchanged',String(group.edits?.length||0)]:[]),
          ...(checked?[group.check||'not_checked']:[]),
        ])
      }
      for (const paper of group.members) append(paper, 'proposed')
      for (const paper of group.others) append(paper, 'same_registration')
      if (group.followup) append(group.followup, 'followup')
    }
  }
  return comparisonCsv(rows)
}

// Include only revealed proposals. Preserve a wrong suggestion even if the
// withheld ID check identifies another paper that belongs with the starting pair.
export function replayReviewCsv({methods, queries}, notes) {
  const {pmids, proposals} = queries
  const paper = (work, code) => ({work, codes: [code], url: 'https://pubmed.ncbi.nlm.nih.gov/' + work + '/'})
  const groups = []
  for (const pick of methods[0].picks) {
    const state = notes.get(pick.slot)
    if (!state?.revealed) continue
    const {seeds, reference} = proposals.find(p => p.slot === pick.slot).pair
    const code = pick.members.find(p => p.pmid === pmids[seeds[0]]).code
    const current=new Set(state.edits?.at(-1) || pick.members.map(p=>p.pmid))
    const matches=current.size===reference.length && reference.every(i=>current.has(pmids[i]))
    groups.push({
      check:matches?'reference_set_matched':'reference_set_differs',
      slot: pick.slot, status: pick.status, edits: state.edits, decision: state.decision, note: state.note,
      members: pick.members.map(p => paper(p.pmid, p.code)),
      others: reference.map(i => paper(pmids[i], code)),
    })
  }
  return paperReviewCsv([{scope: 'all', works: pmids, groups}])
}

export function reviewReceipt(study, pick, state) {
  const query=study.queries.proposals.find(q=>q.slot===pick.slot)
  const terms=query.terms.filter(r=>state.words.has(r.word))
  const hits=terms[0]?.ids.filter(id=>terms.every(r=>r.ids.includes(id)))||[]
  return {
    slot:pick.slot,reason:pick.reason,
    members:pick.members.map(m=>({pmid:m.pmid,registration:m.code,tfidf:m.positions.tfidf,hybrid:m.positions.hybrid,date:m.date})),
    ...(state.edits?.length?{edits:state.edits}:{}),reference:pick.status,decision:state.decision,note:state.note,
    search:{postHoc:true,terms:terms.map(r=>r.word),hits,exactQueriesByLength:query.exact},
  }
}

export function replayReviewFile(study, notes, pairs, activeSlot) {
  const {size,picks}=study.methods[0]
  const reviewed=picks.filter(p=>notes.get(p.slot)?.revealed).map(p=>reviewReceipt(study,p,notes.get(p.slot)))
  return {
    schema:'serendipity.review.v1',maskedInput:study.queries.digest,records:size,inputTokens:study.tokens,
    searches:picks.filter(p=>pairs.get(p.slot)?.first).map(p=>pairSearchReceipt(study,p,pairs.get(p.slot))),
    scope:'Registration check only. Participant overlap is unknown.',reviewed,
    activeSlot:notes.get(activeSlot)?.revealed?activeSlot:undefined,
  }
}

// Only the reviewer's inputs are portable. Rebuild the evidence from this replay
// before offering to replace the open review, including both searches for each pair.
export function restoreReplayReview(study, file) {
  const {picks}=study.methods[0]
  const notes=new Map(),pairs=new Map()
  function requireValid(ok) {
    if(!ok)throw Error('This review does not match the saved replay')
  }
  function checkWords(words, allowed, min, max) {
    requireValid(Array.isArray(words)&&words.length>=min&&words.length<=max&&
      new Set(words).size===words.length&&words.every(word=>allowed.includes(word)))
  }
  requireValid(file?.schema==='serendipity.review.v1'&&file.maskedInput===study.queries.digest&&
    Array.isArray(file.reviewed)&&file.reviewed.length>0&&file.reviewed.length<=picks.length&&
    Array.isArray(file.searches)&&file.searches.length<=file.reviewed.length)
  for(const row of file.reviewed) {
    const query=study.queries.proposals.find(q=>q.slot===row?.slot)
    requireValid(query&&!notes.has(row.slot)&&typeof row.note==='string'&&!/[\r\n]/.test(row.note)&&
      ['pending','check','separate','discuss'].includes(row.decision))
    checkWords(row.search?.terms,query.terms.map(r=>r.word),1,query.terms.length)
    if(row.edits!==undefined){
      const allowed=new Set([...picks.find(p=>p.slot===row.slot).members.map(p=>p.pmid),
        ...query.pair.reference.map(i=>study.queries.pmids[i])])
      requireValid(Array.isArray(row.edits)&&row.edits.length>0)
      for(const ids of row.edits)checkWords(ids,[...allowed],0,allowed.size)
    }
    notes.set(row.slot,{...(row.edits?{edits:row.edits}:{}),revealed:true,decision:row.decision,note:row.note,words:new Set(row.search.terms)})
  }
  for(const row of file.searches) {
    requireValid(notes.has(row?.slot)&&!pairs.has(row.slot))
    const {terms}=study.queries.proposals.find(q=>q.slot===row.slot).pair
    checkWords(row.first,terms,1,3)
    checkWords(row.current,terms,0,3)
    pairs.set(row.slot,{first:row.first,words:row.current,expanded:row.current.some(word=>terms.indexOf(word)>=12)})
  }
  // Earlier v1 files did not record the active proposal.
  requireValid(file.activeSlot===undefined||notes.has(file.activeSlot))
  const expected=replayReviewFile(study,notes,pairs,file.activeSlot)
  function matches(a,b) {
    if(a===b)return true
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
    return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&matches(a[k],b[k]))
  }
  requireValid(matches(JSON.parse(JSON.stringify(expected)),file))
  return {notes,pairs,slot:file.activeSlot??file.reviewed[0].slot}
}

export function pairSearchHits(postings, words) {
  if (!words.length) return []
  return postings[words[0]].filter(id=>words.slice(1).every(word=>postings[word].includes(id)))
}

// Keep the withheld reference distinct from the proposal, even if their sizes match.
export function pairSearchReceipt({queries,methods}, pick, {first,words}) {
  const {pmids,postings}=queries
  const {seeds,reference,terms}=queries.proposals.find(q=>q.slot===pick.slot).pair
  const ids=indices=>indices.map(i=>pmids[i])
  const starting=ids(seeds)
  const registration=pick.members.find(m=>m.pmid===starting[0]).code
  const matching=ids(reference)
  const proposed=pick.members.map(m=>m.pmid)
  const search=word=>postings[word]
  const ranked=rankFromPair(pmids.length,seeds,terms,search)
  const check=reasonWords(pick.reason,proposed.map(id=>pmids.indexOf(id)).filter(i=>!seeds.includes(i)),terms,search,ranked)
  return {
    slot:pick.slot,first,current:words,starting,registration,matching,
    explanation:{words:check.words,hits:ids(check.hits),records:check.records.map(({id,...row})=>({pmid:pmids[id],...row}))},
    shortlists:methods.slice(1).map(({method,request})=>({
      method,size:request.pmids.length,omitted:matching.filter(id=>!request.pmids.includes(id)),
    })),
    missedBySavant:matching.filter(id=>!proposed.includes(id)),
    outsideRegistration:proposed.filter(id=>!matching.includes(id)),
    firstHits:ids(pairSearchHits(postings,first)),
    currentHits:ids(pairSearchHits(postings,words)),
  }
}

// Select clues and the comparison paper without looking up registration numbers.
export function reasonWords(reason, proposed, terms, search, ranked) {
  const vocabulary = new Set(reason.toLowerCase().match(/[a-z]+/g))
  const words = terms.filter(w => vocabulary.has(w)).slice(0, 3)
  const other = ranked.find(r => !proposed.includes(r.id))
  const ids = other ? [...proposed, other.id] : proposed
  const occurrences = new Map(words.map(w => [w, new Set(search(w))]))
  const hits = words.length ? [...occurrences.get(words[0])].filter(i => words.every(w => occurrences.get(w).has(i))) : []
  return {
    words, hits,
    records: ids.map(id => ({
      id,
      proposed: proposed.includes(id),
      present: words.filter(w => occurrences.get(w).has(id)),
    })),
  }
}

// Each shared word votes once per paper. Use only masked postings until the order is fixed.
export function rankFromPair(size, seeds, terms, search) {
  const candidates = new Map()
  for (const term of terms) {
    const ids = search(term)
    if (!ids.length || ids.length === size) continue
    const weight = Math.log(size / ids.length)
    for (const id of ids) {
      if (seeds.includes(id)) continue
      let row = candidates.get(id)
      if (!row) {
        row = {id, score:0, words:[]}
        candidates.set(id, row)
      }
      row.score += weight
      // Both replay and live search supply the rarest shared terms first.
      if (row.words.length < 3) row.words.push(term)
    }
  }
  return [...candidates.values()].sort((a,b) => b.score - a.score || a.id - b.id)
}

// Work only with the masked words. Never use titles, trial numbers or dates to select a query.
export function sharedWordSearch(rows,indices){
  const common=new Set(rows[indices[0]].text.split(' '))
  for(const i of indices.slice(1)){
    const words=new Set(rows[i].text.split(' '))
    for(const word of common)if(!words.has(word))common.delete(word)
  }
  common.delete('')
  const hits=new Map([...common].map(w=>[w,[]]))
  rows.forEach(({text},i)=>{
    for(const word of new Set(text.split(' ')))hits.get(word)?.push(i)
  })
  const terms=[...hits.keys()].sort((a,b)=>hits.get(a).length-hits.get(b).length||(a<b?-1:1))
  const sets=new Map(terms.map(w=>[w,new Set(hits.get(w))]))
  const search=(first,...rest)=>{
    const list=hits.get(first)||[]
    const filters=rest.filter(Boolean).map(w=>sets.get(w))
    return filters.length?list.filter(i=>filters.every(s=>s?.has(i))):list
  }
  // Bound work on large private collections. Search only words shared by the proposed members.
  function narrow(){
    const words=terms.slice(0,48)
    const exact=[0,0,0]
    let best=[],count=Infinity
    function consider(query,n){
      if(n===indices.length)exact[query.length-1]++
      if(n<count||n===count&&query.length<best.length){
        count=n
        best=query
      }
    }
    for(let i=0;i<words.length;i++){
      const a=words[i]
      consider([a],hits.get(a).length)
      for(let j=i+1;j<words.length;j++){
        const b=words[j],both=search(a,b)
        consider([a,b],both.length)
        for(const c of words.slice(j+1)){
          const right=sets.get(c)
          let n=0
          for(const id of both)if(right.has(id))n++
          consider([a,b,c],n)
        }
      }
    }
    return {best,exact,tested:words.length}
  }
  return {terms,search,narrow}
}

// A set gets one vote per distinct two-word query that returns precisely that set.
// Encode sorted 1-based input IDs as UTF-16 units for compact keys and numeric tie breaks.
export function* pairVotes(rows,maxUnits=Infinity){
  if(rows.length>2000)throw Error('Too many papers')
  // Each bit represents one input row, so a single AND checks 32 papers.
  const blocks=Math.ceil(rows.length/32)
  const index=new Map()
  rows.forEach(({text},i)=>{
    for(const term of new Set(text.split(' '))){
      if(!term)continue
      if(!index.has(term))index.set(term,new Uint32Array(blocks))
      index.get(term)[i>>>5]|=1<<(i&31)
    }
  })
  const lists=[...index.values()]
  const pairs=lists.length*(lists.length-1)/2
  const votes=new Map()
  let queries=0,completed=0,units=0
  for(let i=0;i<lists.length;i++){
    const left=lists[i]
    for(let j=i+1;j<lists.length;j++){
      if(completed&&completed%8192===0)yield {completed,pairs}
      completed++
      const right=lists[j]
      let earlier=false,later=false,key=''
      for(let k=0;k<blocks;k++){
        // Read the lowest set bit first to preserve input order for tied votes.
        for(let bits=left[k]&right[k];bits;bits&=bits-1){
          const id=k*32+31-Math.clz32(bits&-bits)
          if(rows[id].period==='earlier')earlier=true
          else later=true
          key+=String.fromCharCode(id+1)
        }
      }
      if(!earlier||!later||key.length<3)continue
      const n=votes.get(key)||0
      if(!n){
        // Limit distinct keys and their combined length before the browser runs out of memory.
        units+=key.length+32
        if(units>maxUnits)return {tooLarge:true}
      }
      votes.set(key,n+1)
      queries++
    }
  }
  const picks=[],used=new Set()
  for(let slot=1;slot<=5;slot++){
    let best='',score=0
    for(const [key,n] of votes){
      if(n<score||n===score&&key>=best)continue
      let overlap=false
      for(let i=0;i<key.length;i++)if(used.has(key.charCodeAt(i))){overlap=true;break}
      if(!overlap){best=key;score=n}
    }
    if(!best)break
    const ids=Array.from(best,c=>c.charCodeAt(0))
    for(const id of ids)used.add(id)
    picks.push({slot,ids,votes:score})
  }
  return {pairs,queries,count:votes.size,picks}
}

// The union defines the allowance. Each single ordering can spend that many
// distinct records, without filling its unranked tail with arbitrary papers.
export function sameRecordBudget(study,k){
  const cap=study.unionSize[k]
  const exact=study.census.filter(f=>f.trace[0].state==='exact').map(f=>f.code)
  const rows=[]
  for(const method of ['union',...Object.keys(study.rankedCounts)]){
    const used=method==='union'?cap:Math.min(cap,study.rankedCounts[method])
    const complete=[]
    const retained=study.census.map(f=>{
      const count=f.members.filter(p=>{
        const rank=method==='union'?p.firstPosition:p.positions[method]
        return rank!=null&&rank<=(method==='union'?k:used)
      }).length
      if(count===f.members.length)complete.push(f.code)
      return count
    })
    const pool=rows[0]?.complete??complete
    rows.push({method,used,retained,complete,overlap:exact.filter(id=>complete.includes(id)),
      gained:complete.filter(id=>!pool.includes(id)),lost:pool.filter(id=>!complete.includes(id))})
  }
  return {cap,exact,rows}
}

// Count a registration once per collection, even when several methods recover it.
// Only the three saved local rankings extend beyond the original five slots.
export function marginalGroups({groups, replication}, method = 'all', limit = 5) {
  const {fresh, followup, holdout, local} = groups.scope
  let extra = 0, max = 5
  const samples = [groups, replication, fresh, followup, holdout].map((sample, index) => {
    const last = sample === holdout
    const graphs = (last ? holdout.depth : local[index]).filter(row => row.depth)
    const methods = last ? sample.rows : sample.census[0].trace.filter(r => r.state !== 'skipped')
    const size = last ? sample.rows[0].size : sample.methods[0].size
    for (const {depth} of graphs) {
      max = Math.max(max, depth.count)
      extra += Math.min(limit, depth.count) - 5
    }
    const rows = (last ? sample.families : sample.census).map(family => {
      const {code} = family
      const pmids = last ? family.pmids : family.members.map(p => p.pmid)
      const hits = new Set(last ? family.recovered :
        family.trace.filter(r => r.state === 'exact').map(r => r.method))
      const ranks = {}
      for (const graph of graphs) {
        const match = graph.depth.exact.find(r => r.code === code)
        if (!match) continue
        ranks[graph.method] = match.slot
        if (match.slot <= limit) hits.add(graph.method)
      }
      const state = hits.has(method) ? (hits.size === 1 ? 'added' : 'shared') :
        (hits.size ? 'other' : 'missed')
      return {code, pmids, hits: [...hits], ranks, state}
    })
    const combined = rows.filter(r => r.hits.length).length
    const without = combined - rows.filter(r => r.state === 'added').length
    return {size, methods: methods.map(m => m.method), rows, without, combined}
  })
  const rows = samples.flatMap(s => s.rows)
  const count = state => rows.filter(r => r.state === state).length
  return {samples, extra, max, total: rows.length, added: count('added'),
    shared: count('shared'), other: count('other'), missed: count('missed')}
}

// Selection sees ranks and time periods only. Never use the known trial groups to fill slots.
export function expandShortlist({orders, neighbors, periods}, start, expand, mode, k, limit = 128) {
  const order = orders[start]
  const directed = mode === 'earlier' || mode === 'later'
  const seeds = order.slice(0, Math.min(k,limit))
  const selected = new Set(seeds)
  for (let pass = 0; pass < (mode === 'grow' ? 2 : 8) && selected.size < limit; pass++) {
    for (const seed of mode === 'grow' ? [...selected] : seeds) {
      if (directed && periods[seed] !== mode) continue
      const next = neighbors[expand][seed].find(i =>
        !selected.has(i) && (!directed || periods[i] !== mode))
      if (next !== undefined) selected.add(next)
      if (selected.size === limit) break
    }
  }
  const fallback = limit - selected.size
  for (const i of order) {
    if (selected.size === limit) break
    selected.add(i)
  }
  return {selected, fallback}
}

// Build both the preview and download from the same saved records. This function
// is also embedded in the offline viewer, which has no server or file access.
export function sampleTables(periods, t) {
  const db = periods.challenge
  const study = periods.groups.scope.followup
  const full = study.methods[0]
  const format = n => n.toLocaleString('en-US')
  const slot = n => String(n).padStart(2,'0')
  const methods = {all:t('Full','全件'), fusion128:t('Hybrid','複合検索'), top:'TF-IDF',
    full:t('Full','全件'), fixed:'TF-IDF', adaptive:t('Two-stage','2段階検索')}
  const step = {
    discover:t('Discovery','発見'), contradict:t('Counterevidence','反証'), omit:t('Omission','資料の除外'),
    alternative:t('Alternative','別解'), conditions:t('Conditions','判断条件'), refresh:t('New evidence','資料の追加')
  }
  const decision = {
    supported:t('Supported','支持あり'), weakened:t('Weakened','根拠が弱まった'), contradicted:t('Contradicted','矛盾あり'),
    uncertain:t('Uncertain','未確定'), exact:t('Exact','完全一致'), mixed:t('Mixed','混同')
  }
  const fresh = periods.horizon
  const history = periods.workingArchive.history
  const library = periods.librarySample.proposals
  const runs = (name, items, total) => ({
    name, total,
    headers:t(['Input','Papers','Available','Exact','Partial','Mixed','Invalid','Empty','Input tokens','Output tokens'],
      ['方式','文献数','全資料がそろう組','完全一致','部分一致','混同','無効','空欄','入力トークン','出力トークン']),
    rows:items.map(r=>[methods[r.method],r.size,r.available,r.exact,r.partial,r.mixed,r.excluded,r.empty,r.usage.input,r.usage.output]),
    bars:items.map(r=>[methods[r.method],r.exact,total])
  })
  return [
    {
      name:'shortlists', title:t('Discovery Challenge','検索チャレンジ'), source:'local',
      text:t('How often did a shortlist of 128 papers keep an entire group?','128件に絞っても、同じ試験の論文がすべて残った回数です。'),
      note:t('The three groups come from Savant’s exact matches. Each count uses the same '+format(db.distinct)+' distinct shortlists. No tested shortlist kept two of these groups intact. This measures input coverage only.',
        'Savantが完全一致で見つけた3組を対象に、同じ'+format(db.distinct)+'通りの候補を調べました。2組以上が同時にそろう例はありませんでした。検索で残った資料だけを集計しています。'),
      headers:t(['Group','PMIDs','Papers','Complete sets','Distinct sets'],['組','PMID','論文数','全論文が残った回数','候補の総数']),
      rows:db.goals.map((g,i)=>[slot(g.slot),g.ids.map(id=>db.pmids[id]).join(' '),g.ids.length,db.counts[i],db.distinct]),
      bars:db.goals.map((g,i)=>[t('Group ','候補 ')+slot(g.slot),db.counts[i],db.distinct]),
      route:'challenge'
    },
    {
      name:'proposals', title:t('Trial matches','試験の照合'), source:'saved',
      text:t('Savant proposed five groups. Which ones matched the hidden registration IDs?','Savantが提案した5組を、伏せていた試験登録番号と照合します。'),
      note:t('The original proposals are preserved. In 05, PMID 39225258 belongs to another trial. PMID 35697255 shares the starting pair’s registration. A shared ID does not establish participant overlap.',
        '記録は修正前の提案です。候補05のPMID 39225258は別の試験で、PMID 35697255が起点の2本と同じ登録番号です。登録番号だけでは参加者の重複は判断できません。'),
      headers:t(['Group','Match','PMID','Registration','Date','TF-IDF rank'],['組','判定','PMID','登録番号','公開日','TF-IDF順位']),
      rows:full.picks.flatMap(p=>p.members.map(m=>[slot(p.slot),decision[p.status],m.pmid,m.code,m.date,m.positions.tfidf])),
      steps:full.picks.map(p=>[slot(p.slot),decision[p.status],p.status==='exact']),
      route:'reviewLeads'
    },
    {
      ...runs('inputs',study.methods,study.total),source:'saved',
      title:t('Full vs. shortlisted','全件入力と検索の比較'),
      text:t('One collection of '+format(full.size)+' papers. How many groups did each method match exactly?',format(full.size)+'件を対象に、入力方法ごとの完全一致数を比較します。'),
      note:t('Available counts trials for which every paper reached Savant. Exact counts proposals with all and only the papers sharing one registration. Each input allowed five proposals.',
        '「全資料がそろう組」は試験の全論文が入力に含まれた組数です。「完全一致」は同じ登録番号の論文だけを過不足なく提案した組数です。各方式で最大5組を提案できます。'),
      route:'compareRuns'
    },
    {
      ...runs('new-collection',fresh.results.map(r=>({...r,method:r.name,size:r.name==='full'?fresh.size:128,available:r.covered,usage:r})),fresh.eligible),source:'saved',
      title:t('Two-stage search','2段階検索の検証'),
      text:t('We tried a second collection of '+format(fresh.size)+' papers and let Savant suggest search terms.','別の'+format(fresh.size)+'件で、Savantが検索語を選ぶ方法も試しました。'),
      note:t('Savant suggested five searches from 64 papers. BM25 added another 64 before grouping. Tokens include both calls. One run per method cannot establish a general advantage.',
        'Savantが64件から検索語を選び、BM25で64件を追加して照合しました。トークン数は2回分の合計です。各方式1回の結果から一般的な優劣は判断できません。'),
      route:'challenge',target:'newCollection'
    },
    {
      name:'museum',title:t('Living Archive','資料追加による再評価'),source:'synthetic',
      text:t('A museum planned to preload its audio guides. A field test changed the decision.','音声案内を事前保存する案を、博物館の実地テスト後に再検討しました。'),
      note:t('The middle four checks revisit the initial claim independently. The final report showed that handsets deleted cached audio when reception dropped. The original assessments are in English.',
        '途中の4回はそれぞれ当初の仮説を検証しました。最後に圏外では端末が音声を消去すると判明しました。評価の原文は英語です。'),
      headers:t(['Check','Assessment','Sources cited','Saved explanation'],['検証','評価','引用資料','説明の原文']),
      rows:history.map(r=>{const f=r.findings[0];return [step[r.mode],decision[f.status],f.evidence.map(e=>e.id).join(', '),f.assessment]}),
      steps:[history[0],history.at(-1)].map(r=>[step[r.mode],decision[r.findings[0].status],r.findings[0].status==='supported']),
      route:'searchFirst',target:'museumReview'
    },
    {
      name:'library',title:t('Zotero library','Zoteroの文献'),source:'synthetic',
      text:t('Check which reports belong together in a fictional reference library.','架空の文献で、同じ調査について書かれた報告を照合します。'),
      note:t('Titles and registration numbers are fictional. Open the example to save a copy you can review in the local workspace.',
        '文献名と登録番号は架空です。例を開くと、作業画面で編集できるファイルを保存できます。'),
      headers:t(['Group','Title','Year','Example ID'],['組','文献名','年','架空の登録番号']),
      rows:library.flatMap((group,i)=>group.map(p=>[slot(i+1),p.title,p.year,p.codes.join(' ')])),
      steps:library.map((group,i)=>[t('Group ','候補 ')+slot(i+1),group.length+t(' papers','件'),true]),route:'libraryExample'
    }
  ]
}
