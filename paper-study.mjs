import {demoTemplate} from './replay.mjs'
import {comparisonStudy,contextStudy} from './context-study.mjs'
import {visualizationSamples} from './visualizations.mjs'
import {familyCount,grade} from './scope-study.mjs'
import {restoreArchive,prepareLibrary} from './archive-discovery.mjs'
import {thirdReplay} from './registry-third.mjs'
import {blindReplay} from './registration-blind.mjs'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {compareInput,comparisonCsv} from './vault.mjs'
import {combineTrialRuns, trialOrder, publicationFlags} from './targets.mjs'
import {normalizeAbstracts,scoreReassessment} from './literature-study.mjs'

const read=file=>JSON.parse(readFileSync(file,'utf8'))
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const example=import.meta.dir+'/docs/paper-comparison.json'

// Only the two trial IDs were chosen in advance. The three other papers
// describe what the full run cited and must never become a recall benchmark.
export function scorePaperRun(row,arm){
  const {ids,focus}=row
  const input=arm.query?arm.order.slice(0,8):ids
  const known=new Set(ids)
  if (new Set(arm.order).size!==arm.order.length || arm.order.some(id=>!known.has(id)) ||
      (arm.query?input.length!==8:arm.order.length!==0)) throw Error('Invalid paper order')
  const expected=arm.key==='trial-split'?13:arm.key==='topic'?1:2
  if (arm.calls.length!==expected || arm.calls.some(c=>![c.input,c.output,c.ms].every(n=>Number.isSafeInteger(n)&&n>0)))
    throw Error('Incomplete run')
  for (const hit of arm.checked) {
    if (!input.includes(hit.pmid) || !/^[a-f0-9]{64}$/.test(hit.quoteHash) ||
        (hit.estimate && (row.study!=='trials'|| !focus.includes(hit.pmid)))) throw Error('Invalid citation')
  }
  const papers=focus.map(id=>{
    const hits=arm.checked.filter(h=>h.pmid===id)
    return {id,rank:arm.query?arm.order.indexOf(id)+1:null,available:input.includes(id),
      roles:[...new Set(hits.flatMap(h=>[...h.role]))],cited:!!hits.length,estimate:hits.some(h=>h.estimate),flags:[...new Set(hits.map(h=>h.flag).filter(Boolean))]}
  })
  const count=k=>papers.filter(r=>r[k]).length
  const sum=k=>arm.calls.reduce((total,c)=>total+c[k],0)
  return {papers,available:count('available'),cited:count('cited'),estimates:count('estimate'),
    input:sum('input'),output:sum('output'),ms:sum('ms')}
}

export function replayPapers(){
  const data=read(example)
  if(hash(data)!=='5e781a384eb43c12c2edf9a431fef2ce8595f5e0d1ba54d6f1ec68b4b37eea78')throw Error('Changed comparison record')
  for(const row of data.rows)for(const arm of row.arms)arm.score=scorePaperRun(row,arm)
  const small=read(import.meta.dir+'/docs/literature-results.json')
  if(hash(small)!=='06f89432df27e264ce493c8a08ca075ec70c038efa4ea406522e38b413fb11b0')throw Error('Changed trial control')
  const pairs=method=>small.rows.filter(row=>row.method===method&&row.status.every(s=>s==='matched')).length
  data.control={full:pairs('full'),tfidf:pairs('tfidf'),queries:small.rows.length/2}
  return data
}

// The optional audit never fetches new abstracts or sends data to a model.
export function verifyPassage(text,hit,refs) {
  const {offset,length,pmid,quoteHash}=hit
  const quote=text.slice(offset,offset+length)
  if (offset<0 || length<=0 || quote.length!==length || hash(quote)!==quoteHash)
    throw Error('Changed quotation')
  const index=refs.findIndex(r=>r[0]===pmid)
  if (index>=0 && scoreReassessment({studyKeys:[pmid+':1  “'+quote+'”']},refs).estimates[index]!==hit.estimate)
    throw Error('Changed estimate')
}

export function verifyPaperInputs(search,supplement){
  const data=replayPapers()
  const raw=search.resultList.result
  if (search.request.queryString!==data.source||raw.length!==500)throw Error('Wrong search snapshot')
  const trials=new Map()
  for (const r of raw) if (r.source==='MED' && r.abstractText?.trim())
    trials.set(r.id,r.abstractText.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim())
  for (const n of normalizeAbstracts(supplement)) if(data.rows[0].focus.includes(n.path))trials.set(n.path,n.text)
  const screen=raw.filter(r=>r.pmid && r.abstractText?.trim() && /^\d{4}-/.test(r.firstPublicationDate) &&
    r.firstPublicationDate<'2026' && !publicationFlags(r.pubTypeList?.pubType||[]).length)
    .map(r=>({path:'paper-'+r.pmid+'.txt',text:[r.title,r.firstPublicationDate,r.abstractText.replace(/<[^>]*>/g,' ')].join('\n')}))
  const id=n=>n.path.replace(/^paper-(\d+)\.txt$/,'$1')
  for (const row of data.rows){
    const notes=row.study==='trials'?[...trials].map(([path,text])=>({path,text})):screen
    if(hash(notes)!==row.hash || hash(notes.map(id))!==hash(row.ids))throw Error('Changed paper input')
    const texts=new Map(notes.map(n=>[id(n),n.text]))
    for(const arm of row.arms){
      for(const hit of arm.checked)verifyPassage(texts.get(hit.pmid),hit,row.study==='trials'?data.refs:[])
      if(!arm.query)continue
      const order=compareInput(notes,arm.query,row.method,Infinity).map(id)
      if(hash(order)!==hash(arm.order))throw Error('Changed search order')
    }
  }
}

import {trialSet,trialPlan,scoreLinks,topics} from './trial-links.mjs'

import {neighbors,rankNeighbors} from './open-lineage.mjs'

// Keep hidden identifiers out of selection. This comparison was added after the model runs.
export function directPairs(docs, includeNumbers = false) {
  const ranked = rankNeighbors(docs, includeNumbers)
  const picked = [], used = new Set()
  for (const [k,{i,j,score}] of ranked.entries()) {
    const a = docs[j].id, b = docs[i].id
    if (used.has(a) || used.has(b)) continue
    picked.push({a,b,rank:k+1,cosine:Number(score.toFixed(6))})
    used.add(a)
    used.add(b)
    if (picked.length === 5) break
  }
  return picked
}

// These cutoffs are diagnostics after the run, never model responses.
export function trialRanks(papers,plan){
  const docs=papers.map(p=>({id:p.id,path:String(p.id),text:p.sentences.join(' ')}))
  const topic=compareInput(docs,plan.query,'bm25',Infinity).map(r=>r.id??Number(r.path))
  const near=[...neighbors(docs,Infinity)]
  return {topic,near}
}

// Only the evidence message changes between the full and wider retrieval calls.
export function widerRequest(fullBody, order, limit = 32) {
  if (![32,128].includes(limit)) throw Error('Invalid retrieval depth')
  const keep = new Set(order.slice(0,limit))
  const body = structuredClone(fullBody)
  const rows = JSON.parse(body.messages[1].content).filter(p=>keep.has(p.id))
  if (keep.size !== limit || rows.length !== limit || new Set(rows.map(p=>p.id)).size !== limit || rows.some(p=>!Array.isArray(p.sentences))) throw Error('Invalid retrieval window')
  body.messages[1].content = JSON.stringify(rows)
  return {ids:rows.map(p=>p.id),digest:hash(body),body}
}

// Look for two recognizable non-NCT formats. Other identifiers may still be present.
export function secondaryMarkers(papers) {
  const grouped = new Map()
  for(const {sentences,id} of papers) {
    const codes=sentences.join(' ').toUpperCase().match(/\bISRCTN\d{8}\b|\b\d{4}-\d{6}-\d{2}\b/g)||[]
    for(const code of new Set(codes)){
      if(!grouped.has(code)) grouped.set(code,[])
      grouped.get(code).push(id)
    }
  }
  return [...grouped.values()].filter(ids=>ids.length>1)
}

// Replay the same merge used in the workspace, keeping the archived runs independent.
export function trialSequence(methods){
  const steps=[3,4,0].map(i=>{
    const m=methods[i]
    return {scope:i?String(m.ids.length):'all',works:m.ids,pairs:m.results.map(p=>({
      ...p,sources:p.sources.map(s=>({...s,work:s.id}))
    })),tokens:m.usage.input}
  })
  const {pairs,steps:merged}=combineTrialRuns(steps)
  return steps.map(({scope,tokens},i)=>{
    const first=pairs.filter(p=>p.scope===scope)
    const matches=first.filter(p=>p.match)
    return {scope,tokens,added:first.length,repeated:merged[i].repeated,matched:matches.length,
      missingBefore:i?matches.filter(p=>!p.availableBefore).length:0}
  })
}

// A document may enter a shortlist because of a different neighbor. Find
// the position of this exact unordered pair before discarding reused papers.
export function directTrialRanks(docs,index) {
  const rank={}
  for(const [k,{i,j}] of rankNeighbors(docs).entries()){
    if(index[i].code===index[j].code)rank[index[j].id+'-'+index[i].id]=k+1
  }
  return rank
}

// Include pairs that no model suggested. A shared registration is only a label.
export function trialCoverage(index,ranks,methods,split,pairRanks) {
  const groups=new Map()
  const positions=[ranks.topic,ranks.near].map(order=>new Map(order.map((id,i)=>[id,i+1])))
  const links=[]
  for(const b of index){
    const group=groups.get(b.code)??[]
    for(const a of group){
      const [bm25,similar]=positions.map(p=>Math.max(p.get(a.id),p.get(b.id)))
      const picks=methods.flatMap((m,i)=>m.results.some(r=>
        (r.a===a.id&&r.b===b.id)||(r.b===a.id&&r.a===b.id))?[i]:[])
      const key=a.id+'-'+b.id
      const order=split.order.findIndex(({block,rank})=>{
        const p=split.blocks[block].results[rank]
        return (p.a===a.id&&p.b===b.id)||(p.a===b.id&&p.b===a.id)
      })
      const blocks=[a,b].map(p=>Math.floor((positions[1].get(p.id)-1)/32))
      const grouped=similar>128?'outside':blocks[0]===blocks[1]?'together':'apart'
      if(order>=0&&grouped!=='together')throw Error('Impossible block match')
      const first=Math.min(positions[1].get(a.id),positions[1].get(b.id))
      links.push({pmids:[a.pmid,b.pmid],code:b.code,bm25,first,similar,picks,grouped,order:order+1,direct:pairRanks[key]??null})
    }
    group.push(b)
    groups.set(b.code,group)
  }
  const counts=methods.map((m,i)=>{
    const available=links.filter(p=>(i===1?p.bm25:p.similar)<=m.ids.length)
    const selected=available.filter(p=>p.picks.includes(i)).length
    const ceiling=Math.min(m.possible,5)
    if(selected!==m.matched||selected>ceiling)throw Error('Inconsistent coverage')
    return {available:available.length,ceiling,selected}
  })
  return {links,counts}
}

// Interleave suggestions before looking at registration agreement. Empty
// windows contribute no picks and a reversed pair counts as the same link.
export function compareTrialBlocks(methods,blocks) {
  const key=p=>[p.a,p.b].sort((a,b)=>a-b).join('/')
  const selected=new Map()
  const order=[]
  for(let rank=0;rank<5;rank++){
    for(const [block,run] of blocks.entries()){
      const p=run.results[rank]
      if(!p)continue
      if(selected.has(key(p)))throw Error('Repeated pair across blocks')
      order.push({block,rank})
      selected.set(key(p),order.length)
    }
  }
  const lookup=new Map(blocks.flatMap((run,i)=>run.ids.map(id=>[id,i])))
  if(lookup.size!==128||methods[4].ids.some(id=>!lookup.has(id)))throw Error('Different paper set')
  const previous=new Set(methods.slice(1).flatMap(m=>m.results.map(key)))
  const together=new Set(methods[4].results.map(key))
  const compare=p=>{
    const windows=[lookup.get(p.a),lookup.get(p.b)]
    const inInput=windows.every(n=>n!==undefined)
    const position=selected.get(key(p))??null
    return {windows,position,state:!inInput?'outside':windows[0]!==windows[1]?'apart':position?'picked':'omitted'}
  }
  const deep=methods[4].results.map(compare)
  const unique=methods[0].results.flatMap((p,pair)=>p.match&&!previous.has(key(p))?[{pair,...compare(p)}]:[])
  const list=order.map(({block,rank})=>blocks[block].results[rank])
  return {blocks,order,deep,unique,
    matched:list.filter(p=>p.match).length,
    firstFive:list.slice(0,5).filter(p=>p.match).length,
    shared:list.filter(p=>p.match&&together.has(key(p))).length,
    input:blocks.reduce((n,r)=>n+r.usage.input,0),
    output:blocks.reduce((n,r)=>n+r.usage.output,0)}
}

export function replayLinks(archive) {
  const record=read(import.meta.dir+'/docs/trial-blocks.json')
  if(hash(record)!=='fa1a850e50e1f0abdad798d67cb429447a2284b4c9fd996980f1c41a0b3141e4'||record.lock.plan.requests.length!==9||record.extra.length!==3)
    throw Error('Changed block comparison')
  const data=read(import.meta.dir+'/docs/trial-links.json')
  if (hash(data)!=='9327cfe43bf7fb1a1c6511adf23d9c8b3fc6d1203368a7ebe0a06cc34f88ba29')throw Error('Changed trial comparison')
  const program=hash(readFileSync(import.meta.dir+'/trial-links.mjs','utf8'))
  return data.map(({lock,index,runs,titles,ranks,truncated,direct,wide,deep,secondary},i)=>{
    const {topic,query,search,records,arms}=lock.plan
    const extra=record.extra[i]
    const requestsForTopic=record.lock.plan.requests.filter(r=>r.topic===topic)
    if(extra.topic!==topic||extra.calls.length!==3||requestsForTopic.length!==3)throw Error('Missing comparison blocks')
    const names={...extra.titles,...titles}
    if(lock.code!==program||topic!==Object.keys(topics)[i]||runs.length!==3||
      new Set(index.map(r=>r.pmid)).size!==index.length||
      index.some((p,n)=>p.id!==n+1||!/^\d+$/.test(p.pmid)||!/^NCT\d{8}$/.test(p.code)))throw Error('Invalid trial archive')
    if(archive){
      const raw=read(archive+'/'+topic+'.json')
      const papers=trialSet(raw,topic)
      if(hash(trialOrder(papers).map(i=>papers[i].id))!==hash(ranks.near))throw Error('Different local shortlist')
      const requests=trialPlan(papers,topic).arms
      const again=requests.map(({body,...a})=>a)
      const docs=papers.map(({id,sentences})=>({id,text:sentences.join(' ')}))
      for(const [limit,record] of [[32,wide],[128,deep]]){
        const {body,...window}=widerRequest(requests[0].body,ranks.near,limit)
        if(hash(window)!==hash({ids:record.ids,digest:record.digest}))throw Error('Different retrieval input')
      }
      for(const {start,ids,digest} of requestsForTopic){
        const request=widerRequest(requests[0].body,ranks.near.slice(start),32)
        if(request.digest!==digest||hash(request.ids)!==hash(ids))throw Error('Different block input')
      }
      if(hash(directTrialRanks(docs,index))!==hash(extra.pairRanks))throw Error('Different direct pair ranks')
      if (hash(secondaryMarkers(papers))!==hash(secondary) || hash([directPairs(docs),directPairs(docs,true)])!==hash(direct) ||
        Object.entries(names).some(([id,title])=>papers[id-1].sentences[0]!==title))
        throw Error('Different direct ranking, title or wider input')
      if(hash(papers)!==lock.plan.hash||hash(again)!==hash(arms)||hash(trialRanks(papers,lock.plan))!==hash(ranks)||
        hash(papers.map(({id,pmid,code,sentences})=>({id,pmid,code,count:sentences.length})))!==hash(index))
        throw Error('Different abstracts or model inputs')
    }
    const controls=arms.slice(1).map(arm=>new Set(arm.ids))
    if ((topic==='joint')!==!!truncated||truncated&&(truncated.status!=='length'||
      truncated.digest!==arms[2].digest||truncated.usage.output!==10000||truncated.answer))
      throw Error('Missing truncation record')
    const orders=[ranks.topic,ranks.near]
    for(const [i,list] of orders.entries()){
      if(list.length!==index.length||list.some(id=>index[id-1]?.id!==id)||new Set(list).size!==list.length||!arms[i+1].ids.every(id=>list.slice(0,controls[i].size).includes(id)))
        throw Error('Search prefix changed')
    }
    const settings=[...arms]
    for(const [method,limit,record] of [['wider',32,wide],['deep',128,deep]]){
      const ids=ranks.near.slice(0,limit).sort((a,b)=>a-b)
      if(ids.length!==limit||hash(ids)!==hash(record.ids))throw Error('Invalid retrieval window')
      settings.push({method,ids,digest:record.digest})
    }
    const sources=(a,b)=>[a,b].map(id=>{
      if(!index[id-1] || !names[id]) throw Error('Missing trial source')
      return {...index[id-1],title:names[id],ranks:orders.map(list=>list.indexOf(id)+1)}
    })
    const sharedMarker=(a,b)=>secondary.some(ids=>ids.includes(a)&&ids.includes(b))
    const methods=[...runs,wide.run,deep.run].map((r,j)=>{
      const {method,ids,digest}=settings[j]
      if(r.status!=='answered'||digest!==r.digest||!r.usage?.input||!r.usage.output||
        (j===0&&ids.length!==index.length))throw Error('Missing or changed trial response')
      const score=scoreLinks(index,ids,r.answer.pairs)
      const results=score.results.map(p=>{
        const pair=sources(p.a,p.b)
        const depth=orders.map((_,i)=>Math.max(pair[0].ranks[i],pair[1].ranks[i]))
        return {...p,sharedMarker:sharedMarker(p.a,p.b),sources:pair,depth,retained:controls.map(c=>c.has(p.a)&&c.has(p.b))}
      })
      const missed=results.filter(p=>p.match&&!p.retained.some(Boolean)).length
      const previous=j===2?truncated:undefined
      return {...score,results,missed,method,ids,usage:r.usage,ms:r.ms,digest,previous}
    })
    const later=extra.calls.map((r,k)=>{
      const {start,ids,digest}=requestsForTopic[k]
      const expected=ranks.near.slice(start,start+32).sort((a,b)=>a-b)
      if(start!==(k+1)*32||hash(ids)!==hash(expected)||r.status!=='answered'||r.digest!==digest||
        !r.usage?.input||!r.usage.output||!(Date.parse(r.started)>=Date.parse(record.lock.time)))
        throw Error('Missing or changed block response')
      const score=scoreLinks(index,ids,r.answer.pairs)
      return {ids,usage:r.usage,digest,ms:r.ms,matched:score.matched,results:score.results.map(p=>({
        ...p,sources:sources(p.a,p.b),sharedMarker:sharedMarker(p.a,p.b)
      }))}
    })
    const split=compareTrialBlocks(methods,[methods[3],...later])
    const local=direct.map((predictions,i)=>{
      const seen=new Set()
      const results=predictions.map(({a,b,rank,cosine})=>{
        if (a===b || seen.has(a) || seen.has(b)) throw Error('Repeated trial pair')
        seen.add(a)
        seen.add(b)
        const pair=sources(a,b)
        return {a,b,rank,cosine,sharedMarker:sharedMarker(a,b),sources:pair,match:pair[0].code===pair[1].code}
      })
      const hits=results.filter(p=>p.match)
      return {method:i?'numbers':'words',results,matched:hits.length,
        distinct:new Set(hits.map(p=>p.sources[0].code)).size}
    })
    return {topic,query,search,records,methods,local,split,coverage:trialCoverage(index,ranks,methods,split,extra.pairRanks),sequence:trialSequence(methods),wideAt:wide.time,deepAt:deep.time,lockedAt:lock.time,protocol:hash(lock)}
  })
}

// Share the exact viewer with the app. Never interpolate paper text into markup.
import {endpointRanks} from './discovery-check.mjs'
import {sampleTables,expandShortlist,paperReviewCsv,replayReviewCsv,reviewReceipt,replayReviewFile,restoreReplayReview,sameRecordBudget,marginalGroups,proposalDifferences,pairSearchHits,pairSearchReceipt,rankFromPair,reasonWords} from './trial-groups.mjs'
import {rankedAlternatives,showReasonWords} from './target-workspace.mjs'
import {seedReplay} from './seed-study.mjs'
import {registryReview} from './registry-study.mjs'
import {crossReplay} from './registry-cross.mjs'
import {periodReplay} from './period-study.mjs'

export function discoveryChallenge(study) {
  const { index, ranks } = read(import.meta.dir+'/docs/second-look.json')
  const orders = { tfidf: study.orders.top }
  const neighbors = {}
  const periods = index.map(p=>p.period)
  for (const key of ['bm25','dense','hybrid']) {
    neighbors[key] = ranks[key]
    const positions = endpointRanks(ranks[key], periods)
    orders[key] = index.map((_,i)=>i).filter(i=>positions[i]!=null).sort((a,b)=>positions[a]-positions[b])
  }
  const inputs = {orders, neighbors, periods}
  const pmids = index.map(p=>p.pmid)
  const goals = study.methods[0].picks.filter(p=>p.status==='exact').map(p=>({
    slot:p.slot, ids:p.members.map(m=>pmids.indexOf(m.pmid))
  }))
  const candidates=[], targets=goals.flatMap(g=>g.ids)
  const unique = new Set()
  let attempts = 0, maximum = 0
  const counts = goals.map(()=>0)
  for (const mode of ['repeat','grow','earlier','later']) {
    const ks = mode==='earlier'||mode==='later' ? [32,64,96,112] : Array.from({length:127},(_,i)=>i+1)
    for (const order of Object.keys(orders)) for (const method of Object.keys(neighbors)) for (const k of ks) {
      const {selected} = expandShortlist(inputs,order,method,mode,k)
      if (selected.size!==128) throw Error('Shortlist size changed')
      attempts++
      const key = [...selected].sort((a,b)=>a-b).join(',')
      if (unique.has(key)) continue
      unique.add(key)
      const mask=targets.reduce((bits,id,j)=>selected.has(id)?bits|(1<<j):bits,0)
      candidates.push({start:order,expand:method,mode,k,mask})
      const total = goals.filter((g,i)=>{
        const full = g.ids.every(id=>selected.has(id))
        if (full) counts[i]++
        return full
      }).length
      maximum = Math.max(total,maximum)
    }
  }
  // Check the eleven target bits before rebuilding either 128-record set.
  const pairs=[]
  const select=p=>expandShortlist(inputs,p.start,p.expand,p.mode,p.k).selected
  for(const [i,a] of candidates.entries())for(let j=i+1;j<candidates.length;j++){
    const b=candidates[j]
    if((a.mask|b.mask)!==(1<<targets.length)-1)continue
    const size=new Set([...select(a),...select(b)]).size
    pairs.push({a,b,size})
  }
  pairs.sort((a,b)=>a.size-b.size)
  return {...inputs,pmids,goals,counts,maximum,attempts,distinct:unique.size,pairs}
}

export function horizonResults(data=read(import.meta.dir+'/docs/horizon.json')){
  const {lock,runs}=data
  if(hash(lock)!=='4a57f91dd8477dd297f01a80e53396b605e376aeabc23b2b4fcd4758dd4fcf09' ||
     runs.map(r=>r.name).join()!=='full,fixed,query,adaptive' ||
     runs.slice(0,3).some((r,i)=>r.digest!==lock.requests[i]) ||
     familyCount(lock.index)!==lock.eligible) throw Error('Changed comparison plan')
  const query=runs[2]
  const expected=[lock.index.map((_,i)=>i),lock.top,lock.seeds]
  const families=Object.values(Object.groupBy(lock.index.map((p,i)=>({...p,i})),p=>p.code))
    .filter(rows=>rows.length>=3&&new Set(rows.map(p=>p.period)).size===2)
  for(const [i,r] of runs.entries()){
    if(r.status!=='answered'||!Number.isSafeInteger(r.ms)||r.ms<=0||
       ![r.usage.input,r.usage.output].every(n=>Number.isSafeInteger(n)&&n>0)||
       (i<3&&hash(r.selection)!==hash(expected[i])))throw Error('Unexpected method input')
  }
  const ids=runs[3].selection
  if(ids.length!==128||new Set(ids).size!==128||ids.some(i=>!Number.isInteger(i)||!lock.index[i])||
     !lock.seeds.every(i=>ids.includes(i)))throw Error('Invalid adaptive selection')
  const results=runs.filter(r=>r!==query).map(r=>{
    const scored=grade(r.answer,r.selection,lock.index)
    if(hash(scored)!==hash(r.scores))throw Error('Score drift')
    const calls=r.name==='adaptive'?[query,r]:[r]
    const input=calls.reduce((n,c)=>n+c.usage.input,0)
    const output=calls.reduce((n,c)=>n+c.usage.output,0)
    const ms=calls.reduce((n,c)=>n+c.ms,0)
    const covered=families.filter(group=>group.every(p=>r.selection.includes(p.i))).length
    const codes=scored.picks.filter(g=>g.status==='exact').map(g=>g.members[0].code)
    const {exact,mixed,partial,empty,excluded}=scored
    return {name:r.name,covered,exact,mixed,partial,empty,excluded,codes,input,output,ms}
  })
  return {size:lock.index.length,eligible:lock.eligible,queries:Object.values(query.answer),results}
}

// Saved examples are immutable for the lifetime of a preview server.
let gallery,visualFiles
export function trialStudies(){
  const replay=seedReplay()
  const example=read(import.meta.dir+'/docs/library-example.json')
  const {records,library}=restoreArchive(example)
  const {papers}=prepareLibrary(records,library.cutoff)
  const proposals=library.groups.map(g=>g.ids.map(i=>{
    const p=papers[i-1]
    return {title:records[p.id-1].meta.title,year:p.year,codes:p.codes}
  }))
  const periods={
    horizon:horizonResults(),librarySample:{example,proposals},
    ...periodReplay(),...replay,comparison:comparisonStudy(),large:contextStudy(),challenge:discoveryChallenge(replay.groups.scope.followup),registry:registryReview(),cross:crossReplay(),
    workingArchive:read(import.meta.dir+'/docs/working-archive.json'),
    blind:blindReplay(),third:thirdReplay(),exampleReview:read(import.meta.dir+'/docs/review-example.json')
  }
  gallery??=visualizationSamples(periods,replayLinks())
  // Embed each public artifact once so source downloads also work from a local file.
  visualFiles??=Object.fromEntries([...new Set(gallery.flatMap(c=>c.provenance.files))].map(file=>{
    const data=readFileSync(import.meta.dir+'/docs/'+file)
    return [file,{sha256:createHash('sha256').update(data).digest('hex'),data:data.toString('base64')}]
  }))
  return {...periods,visualizations:gallery,visualFiles}
}

// Embedded in the offline viewer alongside the same review and CSV helpers.
function guidedTour(periods,state){
  const t=localReview,fmt=n=>n.toLocaleString('en-US')
  const study=periods.groups.scope.followup
  const {picks,size}=study.methods[0]
  const proposal=slot=>picks.find(p=>p.slot===slot)
  const host=$('decisionExample'),title=document.querySelector('h1')
  const button=(text,onclick,primary=false)=>Object.assign(node('button',text),{type:'button',onclick,className:primary?'primary':''})
  const link=(href,text)=>Object.assign(node('a',text),{href})
  const box=className=>Object.assign(node('div',''),{className})
  const bar=()=>box('tourBar')
  const paper=id=>Object.assign(link('https://pubmed.ncbi.nlm.nih.gov/'+id+'/','PMID '+id+' ↗'),{target:'_blank',rel:'noopener noreferrer'})
  const jump=step=>{
    state.step=step
    guidedTour(periods,state)
    title.tabIndex=-1
    title.focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  const steps=bar(),panel=box('tourPanel'),footer=bar()
  steps.classList.add('tourSteps')
  const labels=[t('1  Find','1  発見'),t('2  Check','2  照合'),t('3  Compare','3  比較')]
  labels.forEach((label,i)=>{
    const tab=button(label,()=>jump(i))
    if(i===state.step)tab.setAttribute('aria-current','step')
    steps.append(tab)
  })
  host.replaceChildren(steps,panel,footer)
  const sample=()=>link(t('/sample.html','/sample-ja.html'),t('Open a sample report','分析結果を試す'))
  function shortlistView(){
    const db=periods.challenge
    const view=box('shortlistView')
    const presets=bar(),rows=box('groupCoverage'),summary=node('strong','')
    let selectedSlot
    summary.role='status'
    const examples={1:['tfidf','bm25','grow'],2:['bm25','bm25','later'],4:['bm25','hybrid','grow']}
    const slot=g=>String(g.slot).padStart(2,'0')
    const choose=i=>{
      selectedSlot=db.goals[i].slot
      const example=examples[selectedSlot]
      const {selected}=expandShortlist(db,...example,96)
      rows.replaceChildren()
      for(const [j,g] of db.goals.entries()){
        const line=box('groupLine')
        const marks=box('paperMarks')
        const count=g.ids.filter(id=>selected.has(id)).length
        for(const id of g.ids){
          const mark=node('span',selected.has(id)?'✓':'–')
          mark.dataset.present=selected.has(id)
          mark.title='PMID '+db.pmids[id]
          marks.append(mark)
        }
        marks.setAttribute('aria-hidden','true')
        line.append(node('b',t('Group ','候補')+slot(g)),marks,node('span',count+' / '+g.ids.length),
          node('small',fmt(db.counts[j])+' / '+fmt(db.distinct)+t(' lists kept the whole group','通りで全論文がそろう')))
        rows.append(line)
        presets.children[j].setAttribute('aria-pressed',String(i===j))
      }
      const [start,next,mode]=example
      summary.textContent=t('96 seeds · ','起点96件 · ')+start.toUpperCase()+' → '+next.toUpperCase()+
        (mode==='later'?t(' · later period first',' · 後期から拡張'):t(' · two passes',' · 2段階'))
    }
    db.goals.forEach((g,i)=>presets.append(button(t('Keep ','候補')+slot(g)+t('','を残す'),()=>choose(i))))
    view.append(node('strong',t('How many groups fit in the same shortlist?','同じ検索結果に何組そろう？')),
      node('p',t('Across '+fmt(db.distinct)+' lists of 128 records, no list kept two of the three groups that Savant matched in one full read.',
        '128件ずつ選んだ異なる'+fmt(db.distinct)+'通りを比較しました。全件入力で一致した3組のうち、同時に2組以上がそろった例はありません。')),
      presets,summary,rows,
      node('small',t('Each mark represents one paper. Counts below each example cover all tested lists. We chose these groups after seeing the full result. This checks input coverage only.',
        '記号は論文1本を表します。各行の下段は全候補集合での集計です。全件入力の結果を見て対象を選び、入力に残った本数を調べました。モデルの再実行はしていません。')),
      button(t('Explore search methods','検索方法を変えて試す'),()=>openScene('challenge',selectedSlot)))
    choose(db.goals.findIndex(g=>g.slot===4))
    return view
  }
  if(state.step===0){
    const members=proposal(4).members
    const rank=m=>m.positions.tfidf
    const last=Math.max(...members.map(rank))
    const tokens=fmt(periods.comparison.rows.find(r=>r.name==='all').input)
    title.textContent=t('Three papers. How many trials?','論文は3本。試験は何件？')
    $('intro').textContent=t('With trial IDs hidden and no starting paper, SubQ Savant linked these reports in one read of '+fmt(size)+' PubMed records. The last paper ranked '+last+'th in this TF-IDF search.',
      '登録番号を伏せ、起点を指定せず、SubQ SavantがPubMedの'+fmt(size)+'件を一度に読んで関連付けた3本です。今回のTF-IDF検索では最後の1本が'+last+'位でした。')
    const modes=bar(),boundary=box('rankView'),lists=shortlistView()
    modes.classList.add('resultModes')
    const views=[boundary,lists]
    const titles=[t('The 611th paper','611位の論文'),fmt(periods.challenge.distinct)+t(' shortlists','通りの検索')]
    titles.forEach((label,i)=>{
      const tab=button(label,()=>{
        views.forEach((view,j)=>{
          view.hidden=i!==j
          modes.children[j].setAttribute('aria-pressed',String(i===j))
        })
      })
      tab.setAttribute('aria-pressed',String(i===0))
      modes.append(tab)
    })
    lists.hidden=true
    const controls=bar(),cards=box('tourCards'),status=node('strong','')
    status.role='status'
    const range=Object.assign(node('input',''),{type:'range',min:1,max:size,value:state.limit})
    range.setAttribute('aria-label',t('TF-IDF cutoff','TF-IDFの上限'))
    const presets=[128,last-1,last]
    const ordered=[...members].sort((a,b)=>rank(a)-rank(b))
    const result=box('rankGrid'),hint=node('small','')
    const col=(label)=>result.append(node('small',label))
    col(t('Input','入力範囲'))
    for(const m of ordered)col('#'+rank(m))
    const inputCells=ordered.map(()=>node('span',''))
    result.append(node('b','TF-IDF'),...inputCells,node('b',t('Full input','全件入力')))
    for(const m of ordered)result.append(node('span',t('In','対象')))
    const fixed=node('small',t('Saved Savant proposal 04 · '+tokens+' input tokens. The slider changes only TF-IDF coverage.',
      '保存済みの候補04。入力は'+tokens+'トークン。スライダーで変わるのはTF-IDFの検索範囲だけです。'))
    const update=()=>{
      state.limit=Number(range.value)
      const count=members.filter(m=>rank(m)<=state.limit).length
      status.textContent='TF-IDF · '+fmt(state.limit)+t(' records','件')+' → '+count+' / '+members.length+t(' papers present','本が対象')
      cards.replaceChildren()
      hint.textContent=count===members.length
        ? t('All three are now in the shortlist. Would you give them the same trial ID?', '3本が検索対象に入りました。登録番号は同じでしょうか？')
        : t('Try '+(last-1)+', then '+last+'. Watch the last column.',(last-1)+'件、'+last+'件の順に選び、最後の列を確認してください。')
      for(const [i,m] of ordered.entries()){
        const missing=rank(m)>state.limit
        inputCells[i].textContent=missing?t('Out','対象外'):t('In','対象')
        inputCells[i].classList.toggle('absent',missing)
        const card=box('tourCard'),inside=rank(m)<=state.limit
        card.dataset.in=inside
        card.append(node('b','#'+rank(m)+' · '+(inside?t('In','対象'):t('Out','対象外'))),paper(m.pmid),
          node('span',state.ids?m.code:t('Trial ID hidden','登録番号は非表示')))
        cards.append(card)
      }
      presets.forEach((k,i)=>controls.children[i].setAttribute('aria-pressed',String(k===state.limit)))
    }
    for(const n of presets)controls.append(button(t('Top '+n,'上位'+n+'件'),()=>{range.value=n;refresh()}))
    range.oninput=()=>refresh()
    const reveal=button('',()=>{state.ids=!state.ids;refresh()})
    const proceed=button(t('Fix proposal 05 →','候補05を修正 →'),()=>jump(1),true)
    const receipt=node('strong','')
    receipt.role='status'
    function refresh(){
      receipt.hidden=!state.ids
      receipt.textContent=state.ids?t('All three cite ','3本とも同じ登録番号 · ')+ordered[0].code:''
      reveal.setAttribute('aria-pressed',String(state.ids))
      reveal.textContent=state.ids?t('Hide IDs','登録番号を隠す'):t('Reveal trial IDs','登録番号を表示')
      update()
      if(state.ids)hint.textContent=t('Check participant overlap before counting these reports separately.','別々に数える前に参加者の重複を確認してください。')
    }
    refresh()
    reveal.classList.toggle('primary',!state.ids)
    const actions=bar()
    actions.append(reveal,proceed)
    const sync=()=>{
      reveal.classList.toggle('primary',!state.ids)
      proceed.hidden=!state.ids
      if(state.ids) receipt.scrollIntoView({block:'nearest'})
    }
    reveal.addEventListener('click',sync)
    proceed.hidden=!state.ids
    boundary.append(result,status,range,controls,hint,receipt,actions,cards,fixed)
    panel.append(modes,...views)
    footer.hidden=true
  }else if(state.step===1){
    title.textContent=t('Which paper belongs in proposal 05?','候補05のどの論文を入れ替える？')
    $('intro').textContent=t('Savant grouped three papers. Check the withheld IDs, remove the outlier and include the paper it missed.',
      'Savantがまとめた3本を登録番号で照合します。別の試験の論文を外し、見落とした1本を加えてください。')
    const pick=proposal(5),original=pick.members.map(m=>m.pmid)
    const query=study.queries.proposals.find(q=>q.slot===5)
    const ref=query.pair.reference.map(i=>study.queries.pmids[i])
    const code=pick.members.find(m=>ref.includes(m.pmid)).code
    const ids=new Set(state.edits.at(-1)||original)
    const rows=box('tourRows'),status=node('strong',''),changes=node('small',''),download=node('small','')
    status.role='status'
    download.role='status'
    const next=node('label',t('Reviewer’s next step ','担当者の次の対応 '))
    const decision=node('select','')
    for(const [value,label] of [['pending',t('Undecided','保留')],['check',t('Check participant overlap','参加者の重複を調べる')],['separate',t('Review separately','個別に確認する')],['discuss',t('Ask a second reviewer','別の担当者に確認を依頼する')]])
      decision.add(new Option(label,value))
    decision.value=state.decision
    decision.onchange=()=>{state.decision=decision.value;download.textContent=''}
    next.append(decision)
    const save=button(t('Export review CSV','照合結果をCSVで保存'),()=>{
      const notes=new Map([[5,{revealed:true,edits:state.edits,decision:decision.value,note:''}]])
      const url=URL.createObjectURL(new Blob([replayReviewCsv(study,notes)],{type:'text/csv;charset=utf-8'}))
      Object.assign(link(url,''),{download:'serendipity-review-05.csv'}).click()
      download.textContent=t('Download requested · serendipity-review-05.csv','ダウンロードを開始しました · serendipity-review-05.csv')
      setTimeout(()=>URL.revokeObjectURL(url),30000)
    })
    function verify(){
      const wrong=[...ids].filter(id=>!ref.includes(id)),missing=ref.filter(id=>!ids.has(id))
      save.disabled=!!(wrong.length||missing.length)
      download.textContent=''
      changes.textContent=[...original.filter(id=>!ids.has(id)).map(id=>t('Removed ','外した論文 ')+id),
        ...[...ids].filter(id=>!original.includes(id)).map(id=>t('Added ','追加した論文 ')+id)].join('  /  ')
      showHint.hidden=!save.disabled
      if(!save.disabled){hint.hidden=true;showHint.setAttribute('aria-expanded','false');showHint.textContent=t('Show the correction','訂正のヒントを見る')}
      status.textContent=wrong.length?t('Which trial ID differs from the other two?','他の2本と登録番号が違う論文はどれですか？'):
        missing.length?t('Find the omitted report with ID ','同じ登録番号の論文を追加してください · ')+code:
        t('Registration check passed · ','登録番号の照合完了 · ')+code
      decision.disabled=save.disabled
    }
    for(const id of new Set([...original,...ref])){
      const row=box('tourRow'),current=node('b','')
      const toggle=button('',()=>{
        if(ids.has(id))ids.delete(id)
        else ids.add(id)
        state.edits.push([...ids])
        refresh()
        verify()
      })
      function refresh(){
        toggle.textContent=ids.has(id)?t('Remove','外す'):t('Include','加える')
        toggle.setAttribute('aria-label',toggle.textContent+' PMID '+id)
        row.dataset.in=ids.has(id)
        current.textContent=ids.has(id)?t('Included','選択中'):t('Excluded','対象外')
      }
      refresh()
      row.append(paper(id),node('span',pick.members.find(m=>m.pmid===id)?.code||code),
        node('small',original.includes(id)?t('Originally proposed','元の候補'):t('Originally missed','元の候補外')),current,toggle)
      rows.append(row)
    }
    const hint=box('correctionHint')
    const showHint=button(t('Show the correction','訂正のヒントを見る'),()=>{
      hint.hidden=!hint.hidden
      showHint.setAttribute('aria-expanded',String(!hint.hidden))
      showHint.textContent=hint.hidden?t('Show the correction','訂正のヒントを見る'):t('Hide correction','ヒントを閉じる')
    })
    hint.hidden=true
    showHint.setAttribute('aria-expanded','false')
    hint.append(
      node('p',t('Remove PMID ','外す論文 · ')+original.filter(id=>!ref.includes(id)).join(', ')+t(' · Include PMID ',' ／ 加える論文 · ')+ref.filter(id=>!original.includes(id)).join(', ')))
    verify()
    panel.append(status,rows,changes,showHint,hint,next,node('small',t('The CSV records the ID check separately from your decision. Matching IDs alone cannot establish participant overlap.',
      'CSVには登録番号の照合結果と担当者の判断を別々に記録します。番号の一致だけでは参加者の重複は確定できません。')))
    footer.append(download,save,button(t('Compare saved runs →','保存済みの結果を比較 →'),()=>jump(2),true))
  }else{
    const {rows,eligible}=periods.comparison
    const run=name=>rows.find(r=>r.name===name)
    const full=run('all'),split=run('reduce'),hops=run('hops'),pilot=run('pilot')
    const exact=r=>r.result.picks.filter(p=>p.status==='exact').map(p=>p.members[0].code)
    const union=new Set([...exact(full),...exact(hops)])
    title.textContent=t('Which groups did each method find?','各方式でどの組が見つかったか')
    const contribution=box('contribution')
    for(const [r,label] of [[full,t('Full input','全件入力')],[hops,t('Two rounds of retrieval','2段階検索')]]){
      const line=box('contributionRow')
      line.append(node('b',label))
      for(const id of exact(r))line.append(node('span',id))
      contribution.append(line)
    }
    const common=exact(full).filter(id=>exact(hops).includes(id)).length
    contribution.append(node('strong',t(union.size+' distinct matches out of '+eligible+' eligible groups · '+common+' in common',
      '対象'+eligible+'組のうち合わせて'+union.size+'組が完全一致。共通は'+common+'組です。')))
    panel.append(node('strong',t('Full input matched '+full.result.exact+' of 5 proposals · '+full.result.exact+' of '+eligible+' eligible groups',
      '全件入力で提案5枠のうち'+full.result.exact+'組が一致。対象全体では'+eligible+'組中'+full.result.exact+'組です。')),contribution)
    $('intro').textContent=t('Five slots per saved run. An exact match requires every paper for a registration in the correct period, with no extras.',
      '各方式とも提案は5枠です。同じ登録番号の論文が過不足なくそろい、年代も正しい場合に完全一致とします。')
    const cards=box('tourCards'),estimates=[]
    const cost=node('details',''),fields=bar()
    cost.append(node('summary',t('Estimate cost · USD per million tokens','料金を試算 · 100万トークンあたりの米ドル単価')),fields)
    const rates=[t('Input','入力'),t('Output','出力')].map(name=>{
      const label=node('label',name)
      const rate=Object.assign(node('input',''),{type:'number',min:0,max:1e6,step:'any',placeholder:'USD / 1M'})
      rate.oninput=()=>{
        const valid=rates.every(input=>input.value!==''&&input.validity.valid)
        for(const {r,amount} of estimates){
          const usd=(r.input*rates[0].valueAsNumber+r.output*rates[1].valueAsNumber)/1e6
          amount.hidden=!valid
          amount.textContent=valid?t('Estimate · $','概算 · $')+usd.toFixed(4):''
        }
      }
      label.append(rate)
      fields.append(label)
      return rate
    })
    for(const [r,label] of [[full,t('Full input','全件入力')],[split,t('Split + merge','分割して統合')],[hops,t('Two hops','2段階検索')]]){
      const card=box('tourCard')
      const amount=Object.assign(node('b',''),{hidden:true})
      estimates.push({r,amount})
      card.append(node('b',label+' · '+fmt(r.count)+t(' records','件')),node('strong',r.result.exact+t(' exact','組一致')+' · '+r.result.mixed+t(' mixed','組混在')),
        node('span',t('Complete groups in final input','最終入力にそろった組')+' '+r.result.available+' / '+eligible),
        node('small',t('Tokens · ','トークン · ')+fmt(r.input)+t(' in · ',' 入力 · ')+fmt(r.output)+t(' out',' 出力')+' · '+(r.ms/1000).toFixed(1)+t(' s','秒')),
        amount,node('span',exact(r).join(' · ')))
      cards.append(card)
    }
    const large=periods.large,failed=large.rows.find(r=>r.name==='full')
    const {coverage,blend}=periods.comparison
    const targets=full.result.picks.filter(p=>p.status==='exact')
    const names={all:t('Full input','全件'),lexical:'TF-IDF',bm25:'BM25',dense:'MiniLM',hybrid:t('Hybrid','ハイブリッド'),
      hops:t('Two rounds','2段階検索'),combined:'BM25 ∪ MiniLM',adaptive:t('Savant queries','Savantの検索語'),reduce:t('Final merge','分割後の統合'),pilot:t('After reveal','正解開示後')}
    const matrix=node('table','')
    matrix.className='tourMatrix'
    const head=matrix.createTHead().insertRow()
    for(const label of [t('Final input','最終入力'),...targets.map(p=>String(p.slot).padStart(2,'0'))]){
      const cell=node('th',label)
      cell.scope='col'
      head.append(cell)
    }
    const body=matrix.createTBody()
    for(const {name,counts} of coverage){
      const row=body.insertRow()
      const label=node('th',names[name])
      label.scope='row'
      row.append(label)
      counts.forEach((count,i)=>{
        const cell=row.insertCell()
        cell.textContent=count+' / '+targets[i].members.length
        if(count===targets[i].members.length)cell.className='complete'
      })
    }
    const overview=box('resultsSummary'),audit=box('resultsSummary')
    audit.append(node('strong',t('How many papers from each group reached the final input?','各候補の論文は最終入力に何本残った？')),
      node('p',t('Columns follow the three exact full-input proposals. The last row uses 214 records chosen after seeing the answers. These counts measure availability.','列は全件入力で一致した3組の候補番号です。最終行は正解を見て選んだ214件です。各セルは入力に残った件数を示します。')),matrix)
    const comparison=node('strong',t('None of the eight other final inputs kept even one of these three groups intact.','比較した8通りの最終入力では、この3組はいずれも一部または全部が欠けていました。'))
    const mix=blend[0]
    const total={input:full.input+hops.input,output:full.output+hops.output}
    const combinedCost=node('span','')
    combinedCost.hidden=true
    estimates.push({r:total,amount:combinedCost})
    const inputRatio=(full.input/hops.input).toFixed(1),timeRatio=(full.ms/hops.ms).toFixed(1)
    overview.append(node('p',t('Compared with two search rounds, full input used '+inputRatio+'× the input tokens and '+timeRatio+'× the summed call time. Each method ran once. Three search slots failed validation.',
      '全件入力は2段階検索に比べ、入力トークンが'+inputRatio+'倍、呼び出し時間の合計が'+timeRatio+'倍です。各方式は1回ずつ実行し、2段階検索の3枠は検証を通りませんでした。')),cards,comparison,node('small',t('This comparison excludes the 214 records selected after seeing the answer. Two rounds of retrieval found two different groups.','正解を見てから選んだ214件は比較から除きました。2段階検索は別の2組を発見しました。')),
      node('strong',t('Full + two hops · ','全件入力と2段階検索の合計 · ')+union.size+' / '+eligible+t(' distinct registrations in 10 slots','組が10枠で一致')),
      node('small',t('Input and output tokens and seconds sum all calls, including parallel ones. Four batches covered 1,201 records. One hit the output limit. Only '+split.count+' papers reached the merge.',
        '入出力トークン数と秒数は並列分を含む全呼び出しの合計です。1,201件を4分割し、うち1回は出力上限に達しました。統合に進んだのは'+split.count+'件です。')),
      node('strong',t('With five review slots · ','確認する候補を5組に絞ると · ')+mix.exact+t(' exact, ','組一致、')+mix.mixed+t(' mixed','組混在')),
      node('small',t('We alternated valid proposals from the two saved answers, skipping duplicate sets. Both starting orders gave the same score. This retrospective comparison uses both runs and saves no model calls.',
        '保存済みの2回答から形式が有効な候補を交互に採り、同じ集合は除外しました。どちらを先にしても同じ得点でした。両方の実行を使う事後比較で、呼び出し回数は減りません。')),
      node('small',t('Both runs · ','2回の合計 · ')+fmt(total.input)+t(' in · ',' 入力 · ')+fmt(total.output)+t(' out · ',' 出力 · ')+((full.ms+hops.ms)/1000).toFixed(1)+t(' s','秒')),combinedCost,
      cost,node('p',t('We chose the '+pilot.count+' papers after seeing the answers. They contained all three targets. Only '+pilot.result.exact+' passed the period check. Correcting the period labels locally gives '+pilot.result.byPaper.exact+' matches. In another collection, all '+fmt(large.size)+' records yielded '+failed.result.exact+' exact matches out of '+large.eligible+' eligible trials in either order. Searches were developed after seeing the first results. One run per method cannot establish a general advantage.',
        '正解を見てから選んだ'+pilot.count+'件には対象の3組がそろいました。年代まで正しかったのは'+pilot.result.exact+'組です。年代を補正すると'+pilot.result.byPaper.exact+'組が一致します。別の資料群では全'+fmt(large.size)+'件を読み、順序を変えても対象'+large.eligible+'組中'+failed.result.exact+'組の完全一致にとどまりました。最初の結果を見てから検索方法を工夫しました。各方式1回の結果から一般的な優劣は判断できません。')))
    const more=box('resultsSummary')
    const source='https://github.com/masterleopold/serendipity/blob/main/'
    more.append(node('strong',t('Did this repeat in other collections?','別の資料群でも再現した？')),
      node('p',t('On 393 new records the full read and the top 128 found the same one of five eligible groups. On 1,002 other records the full read matched one of eight and both searches matched zero.',
        '新しい393件では、全件と上位128件がともに対象5組のうち同じ1組に一致しました。別の1,002件では全件が8組中1組、検索2方式はいずれも0組でした。')),
      link(source+'docs/holdout-results.md',t('393 records · fixed protocol ↗','393件・事前計画 ↗')),
      link(source+'GUIDE.md#test-another-collection',t('1,002 records · separate test ↗','1,002件・別の検証 ↗')),
      link(source+'GUIDE.md#compare-five-collections',t('Five collections · different baselines ↗','5資料群・比較対象の違い ↗')))
    const summaryTabs=bar()
    summaryTabs.classList.add('resultModes')
    more.append(node('p',t('At 11,822 records neither input order recovered any of 81 groups. More context alone did not solve the task.', '11,822件では、順序を変えても81組中0組でした。資料を増やすだけでは正解は増えませんでした。')))
    const methods=[overview,audit,shortlistView(),more]
    summaryTabs.setAttribute('role','group')
    summaryTabs.setAttribute('aria-label',t('Comparison views','比較内容'))
    const labels=[t('Saved runs','実行結果'),t('Input coverage','入力の比較'),fmt(periods.challenge.distinct)+t(' shortlists','通りの検索'),t('Other datasets','別の資料群')]
    methods.forEach((view,i)=>{
      const tab=button(labels[i],()=>{
        methods.forEach((entry,j)=>{
          entry.hidden=i!==j
          summaryTabs.children[j].setAttribute('aria-pressed',String(i===j))
        })
      })
      tab.setAttribute('aria-pressed',String(i===0))
      view.hidden=i!==0
      summaryTabs.append(tab)
    })
    panel.append(summaryTabs,...methods)
    if(routes.home==='/'){
      panel.append(node('small',t('This tour replays saved results. Try a fictional report for free or open your own files. New analysis needs an invitation or an API key and may incur charges.',
        'このツアーは保存済み結果の再生です。架空の分析例は無料で試せます。自分の資料で新しく分析するには招待またはAPIキーが必要で、料金が発生する場合があります。')))
      footer.append(link('/app',t('Open workspace','ワークスペースへ')),sample())
    }
    footer.append(link('#lab',t('Open Comparison Lab →','比較ラボを開く →')),button(t('Replay 214 papers','214件を再現'),()=>openScene('challenge',214)),
      button(t('Start again','最初から'),()=>{Object.assign(state,{limit:128,ids:false,edits:[],decision:'pending'});jump(0)}))
  }
}

export function trialHTML({site=false, fonts='', workspacePort, workspacePath, writeSource}={}) {
  const page = readFileSync(import.meta.dir+'/index.html','utf8')
  function between(start,end) {
    const i=page.indexOf(start), j=page.indexOf(end,i+start.length)
    if(i<0 || j<0) throw Error('Missing trial viewer section '+start)
    return page.slice(i,j)
  }
  const {css:style,navigation}=demoTemplate(page)
  // The three-file site and downloaded viewer cannot assume app routes exist.
  const routes={demo:'#gallery',samples:'#samples'}
  if(site && workspacePath) Object.assign(routes,{home:'/',workspace:workspacePath})
  if(site && workspacePort){
    const base=new URL('http://127.0.0.1:'+Number(workspacePort)+'/').href
    Object.assign(routes,{home:base,workspace:base,demo:base+'demo#gallery',study:base+'study',benchmark:base+'benchmark'})
  }
  const script=between('      function compareTrialPairs(', '      async function paperExample(')
  const studies=trialStudies()
  // The full hosted build serves downloads on demand. Offline copies keep their bytes.
  if(site && writeSource){
    studies.visualFiles=Object.fromEntries(Object.entries(studies.visualFiles).map(([file,{sha256,data}])=>{
      const href='/evidence/'+file
      writeSource(href.slice(1),Buffer.from(data,'base64'))
      return [file,{sha256,href}]
    }))
  }
  const periods=JSON.stringify(studies).replaceAll('<','\\u003c')
  const movie=site?'':readFileSync(import.meta.dir+'/docs/search-replay.mp4','base64')
  const license=readFileSync(import.meta.dir+'/LICENSE','utf8')
  const data=JSON.stringify(replayLinks()).replaceAll('<','\\u003c')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<!-- Original Serendipity code only. Third-party materials retain their own terms.
${license}-->
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; media-src ${site?"'self'":"blob:"}; ${fonts?"font-src 'self'; ":''}script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Serendipity · Which papers share a trial?</title>
${routes.home==='/'?`<meta property="og:title" content="Serendipity · Three papers. How many trials?">
<meta property="og:description" content="Test the search cutoff, reveal the hidden IDs and correct a saved Savant proposal in one minute.">
<meta property="og:image" content="https://serendipity.modelina.ai/tour.jpg">
<meta property="og:image:alt" content="Three trial groups linked across 1,201 PubMed records">
<meta name="twitter:card" content="summary_large_image">`:''}
<meta name="description" content="Explore 1,201 records with SubQ Savant. Try a search, compare saved answers and check the hidden trial IDs. No API key needed.">
<style>
${fonts}${style}

body.replayPage:has(.viewer) {
  --reading-grid-opacity:.13;
  --reading-dots:linear-gradient(90deg,#000a,#0003 clamp(6%,50% - 33rem,14%),#0003 clamp(86%,50% + 33rem,94%),#000a);
}
.viewerTools {display:flex;align-items:center;gap:var(--sm);border-block:var(--rule);padding-block:var(--sm);margin-block:var(--tiny) var(--gap)}
.viewerTools #sectionName {font:var(--meta);color:var(--brand);margin-inline-end:auto;font-variant-numeric:tabular-nums}
.viewerTools .choice {flex:0 1 17rem}
.viewerTools .choice select,.viewerTools #watch {font:var(--meta);min-height:var(--touch);margin:0;white-space:nowrap}
.viewerTools .choice select {text-overflow:ellipsis;background:var(--panel);cursor:pointer;border-radius:var(--sm)}
.viewerTools #watch {padding:var(--tiny) var(--gap)}
.guided.viewer > h1 {max-width:none;font:var(--display);font-size:clamp(2rem,4vw,3.25rem);margin:0 0 var(--tiny);text-wrap:balance}
.guided.viewer > h1:lang(ja) {line-height:1.3;letter-spacing:normal}
.guided.viewer > #intro {max-width:80ch;margin:0;color:var(--muted);font-size:clamp(1rem,1.23vw,1.125rem)}
.guided.viewer #decisionExample {margin-block:var(--gap);font-variant-numeric:tabular-nums}
.viewer #decisionExample :is(button,select,input):not([type=range],[type=checkbox],[type=radio]) {border-radius:var(--sm)}
.viewer #decisionExample :is(.leadBody,.choices.groups,.methodTrace,.samplesGrid) {gap:var(--gap)}
.viewer #decisionExample #reviewLeads .leadBody {row-gap:var(--review-space)}
.viewer #decisionExample :is(.leadBar,.paperChoices,.visualTools,.wordFields) {row-gap:var(--sm)}
.viewer #decisionExample :is(.sampleNav,.paperChoices,.leadBar,.sampleBar) button {min-height:var(--touch)}
.viewer #decisionExample :is(.leadBody,.wordResults,.methodTrace,.samplesGrid) > * {min-width:0}
.viewer #decisionExample > .pairLinks,.viewer #oneTrial .caseFoot {
  display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));align-items:stretch;
  gap:var(--tiny);padding-block:var(--sm);border-block:var(--rule);font:var(--meta)
}
.viewer #decisionExample :is(.caseFoot,.pairLinks) > a {
  display:flex;align-items:center;text-decoration:none;min-height:var(--touch);padding:var(--tiny) var(--sm);
  border-radius:var(--sm);background:var(--panel);line-height:1.35
}
.viewer #decisionExample :is(.caseFoot,.pairLinks) > a:hover {background:var(--selected-surface);color:var(--ink)}
.viewer #fiveChoices .choices label:has(:checked) {background:var(--selected-surface);border-color:var(--brand)}
.viewer #fiveChoices .choices label:not(:has(:checked)) {background:var(--panel)}
.viewer #oneTrial .caseSwitch button {margin:0;align-content:space-between;padding:var(--sm) var(--gap);background:var(--panel)}
.viewer #oneTrial .caseSwitch button[aria-pressed=true] {border:var(--rule);border-color:var(--brand);background:var(--selected-surface);box-shadow:none}
.viewer #oneTrial .caseSwitch button[aria-pressed=true] b::after {content:" ✓";white-space:nowrap}
.viewer #oneTrial .caseSwitch button:hover {border-color:var(--brand)}
.viewer #oneTrial .rankField {padding:var(--gap)}
.viewer #oneTrial .fieldKey {justify-content:flex-start;align-items:center}
.viewer #oneTrial .fieldKey span:first-child {margin-inline-end:auto}
.viewer .fieldKey .sent::before,.viewer .fieldKey .excluded::before {
  content:"";display:inline-block;width:.65em;height:.65em;border-radius:50%;background:var(--brand);margin-inline-end:.4em
}
.viewer .fieldKey .excluded::before {background:var(--line)}
.viewer #oneTrial .caseOutcome {padding-block:var(--tiny)}
.viewer #oneTrial .caseOutcome h2 {margin:0;text-wrap:pretty}
.viewer #oneTrial .casePapers a {border:var(--rule);border-radius:var(--sm);padding:var(--sm);background:var(--panel)}
.viewer #oneTrial .casePapers a:hover {border-color:var(--brand)}
.viewer #decisionExample #oneTrial .casePapers .omitted {color:var(--warn)}
.viewer #decisionExample :is(a,button,summary,select):focus-visible {outline:var(--ring);outline-offset:var(--focus-gap)}
@media(max-width:48rem){
  .viewerTools {gap:var(--tiny);flex-wrap:wrap;margin-bottom:var(--sm)}
  .viewerTools #sectionName {flex-basis:100%}
  .viewerTools .choice {flex:1 1 0}
  .viewerTools .choice select {padding-inline:var(--sm) var(--lg)}
  .viewerTools .choice::after {right:var(--sm)}
  .viewerTools #watch {padding-inline:var(--sm)}
  .guided.viewer > h1 {font-size:clamp(1.65rem,6.8vw,2.25rem)}
  .guided.viewer #decisionExample {margin-block:var(--sm)}
  .viewer #decisionExample :is(.leadBody,.choices.groups,.methodTrace,.samplesGrid) {gap:var(--sm)}
  .viewer #oneTrial .rankField {padding:var(--sm)}
  .viewer #oneTrial .fieldKey {gap:var(--tiny) var(--sm)}
  .viewer #oneTrial .fieldKey span:first-child {flex-basis:100%}
  .viewer #oneTrial .caseSwitch button {padding:var(--tiny);overflow-wrap:anywhere;line-height:1.3}
  .viewer #oneTrial .casePapers {gap:var(--tiny)}
}
@media(max-width:30rem){
  .viewerTools {display:grid;grid-template-columns:1fr auto}
  .viewerTools .choice {grid-column:1/-1;grid-row:2}
  .viewerTools #watch {grid-column:2;grid-row:1}
  .viewerTools #sectionName {min-width:0}
  .viewer #oneTrial .caseSwitch button {font-size:.84rem}
  .viewer #oneTrial .caseSwitch span {font-size:.78rem}
  .viewer #oneTrial .caseSwitch button[aria-pressed=true] b::after {content:none}
  .viewer #decisionExample .paperChoices {gap:var(--tiny);margin-block:var(--sm)}
  .viewer #decisionExample :is(#trialTopic,#trialInput) button {font:var(--meta);padding:var(--tiny);min-height:var(--touch)}
  .viewer #decisionExample #trialTopic {grid-template-columns:repeat(2,minmax(0,1fr))}
  .viewer #decisionExample #trialTopic button:first-child {grid-column:1/-1}
  .viewer #decisionExample #trialPair {grid-template-columns:repeat(auto-fit,minmax(3rem,1fr))}
  .viewer #decisionExample #trialPair button {padding-inline:var(--tiny);font:var(--meta)}
}
.reviewSources section {background:var(--panel);border:var(--rule)}
summary {font:var(--font)}
.viewerTools #galleryLink {display:inline-flex;align-items:center;gap:.5rem;min-height:var(--touch);font:var(--meta);color:var(--control-ink);text-decoration:none}
#galleryLink::before {content:"";width:.4rem;height:.4rem;margin:0 .55rem .55rem 0;background:currentColor;box-shadow:.55rem 0,0 .55rem,.55rem .55rem}
.viewerTools #galleryLink:hover {color:var(--ink)}
.viewerTools:has(#galleryLink[hidden]) .choice {display:none}
#decisionExample:has(> .demoGrid) {background:none;border:0;padding:0}
.replayPage:has(.tourPanel) .dotWave,.viewer:has(.tourPanel) .viewerTools {display:none}
.replayPage:has(.tourPanel)::before {display:none}
.replayPage .viewer:has(.tourPanel) h1 {font-size:clamp(1.55rem,3.4vw,2.6rem);line-height:1.18;text-wrap:balance;margin-block:var(--gap) var(--sm)}
.viewer:has(.tourPanel) #intro {max-width:80ch;line-height:1.55;margin-bottom:var(--gap)}
.viewer #decisionExample:has(.tourPanel) {background:var(--panel);padding:var(--gap);border-radius:var(--sm);box-shadow:none}
.viewer #decisionExample:has(.tourPanel) :is(a,button[type=button]) {border-radius:.4rem;text-decoration:none;box-shadow:none}
.viewer #decisionExample .tourPanel > button {justify-self:start;margin:0}
.rankGrid {display:grid;grid-template-columns:1.2fr repeat(3,1fr);gap:5px;align-items:center;font:var(--meta)}
.rankGrid > :not(:nth-child(4n+1)) {text-align:center}
.rankGrid span {padding:.45rem .1rem;border-radius:.25rem;background:var(--accent-wash);color:var(--ink)}
.rankGrid span.absent {background:var(--paper);color:var(--warn);outline:1px dashed currentColor;outline-offset:-1px}
.resultsSummary,.contribution {display:grid;gap:var(--sm);min-width:0}
.viewer #decisionExample .contributionRow {display:flex;gap:.6rem;flex-wrap:wrap;align-items:center;font:var(--meta)}
.contributionRow b {flex:0 0 12rem}
.viewer #decisionExample .contributionRow span {width:auto;flex:0 1 auto;font:var(--meta)}
.contributionRow span {padding:.45rem .6rem;border-left:3px solid var(--brand);background:var(--accent-wash)}
.contributionRow:nth-child(2) span {border-color:var(--muted)}
.viewer #decisionExample .resultModes button[aria-pressed=true] {border-color:var(--brand);background:var(--accent-wash)}
@media(max-width:42rem){
  .viewer #decisionExample:has(.tourPanel) {padding:var(--sm)}
  .contributionRow b {flex-basis:100%}
  .viewer #decisionExample .tourBar button[type=button] {flex:auto}
  .viewer #decisionExample .tourCard[data-in] {padding:.45rem;gap:.25rem}
  .viewer #decisionExample .tourPanel {gap:.6rem;margin-block:var(--sm)}
}
.replayPage #decisionExample :is(.tourCard,.tourRow) {
  background:var(--glass-surface);
  -webkit-backdrop-filter:var(--composer-filter);
  backdrop-filter:var(--composer-filter);
}
.replayPage #decisionExample .tourSteps {
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;border-bottom:var(--rule)
}
.replayPage #decisionExample .tourSteps button[type=button] {
  background:none;box-shadow:none;border:0;border-radius:0;padding:.6rem .15rem;
  color:var(--muted);font:var(--meta);min-height:var(--touch);-webkit-backdrop-filter:none;backdrop-filter:none
}
.replayPage #decisionExample .tourSteps button[type=button]:is(:hover,[aria-current]) {
  color:var(--ink);background:var(--accent-wash);font-weight:650
}
.replayPage #decisionExample .tourCard[data-in] {display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center}
.tourCard[data-in] span {flex-basis:100%;color:var(--muted)}
.replayPage #decisionExample > .tourBar:last-child a[href] {background:transparent;color:var(--control-ink);margin-inline-start:auto}
#decisionExample > .tourBar:last-child {border-top:var(--rule);padding-top:var(--sm)}
.viewer #decisionExample .tourBar button[type=button],.viewer #decisionExample .tourRow button[type=button] {margin:0}
.tourBar,#tourLinks:not([hidden]) {display:flex;align-items:center;gap:var(--sm);flex-wrap:wrap}
#tourLinks:not([hidden]) {margin-top:var(--sm)}
#tourLinks a:first-child,.viewer #decisionExample .tourBar a {background:var(--key);color:var(--on-key);padding:.65rem 1rem;border-radius:var(--sm);text-decoration:none}
.tourBar button[aria-current],.tourBar button[aria-pressed=true] {border-color:var(--brand);color:var(--control-ink);background:var(--panel)}
.tourPanel {display:grid;gap:var(--sm);margin-block:var(--gap);font-variant-numeric:tabular-nums}
.tourPanel > * {min-width:0}
.tourPanel label select {max-width:100%;min-height:var(--touch)}
.viewer #decisionExample .tourMatrix {width:100%;table-layout:fixed;font:var(--meta);font-variant-numeric:tabular-nums}
.viewer #decisionExample .tourMatrix :is(td,th) {text-align:center;padding:.6rem .12rem;border-bottom:var(--rule);white-space:normal;overflow-wrap:anywhere}
.viewer #decisionExample .tourMatrix th:first-child {width:40%;text-align:left}
.tourMatrix .complete {font-weight:700;color:var(--brand)}
.tourPanel input[type=range] {width:100%;accent-color:var(--brand)}
.tourPanel strong {font-size:1.125rem;color:var(--ink)}
.tourCards {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--sm)}
.tourCard,.tourRow {padding:var(--gap);border:var(--rule);border-radius:var(--sm);display:grid;align-content:start;gap:var(--tiny)}
.tourRow[data-in=false] small {color:var(--muted)}
.tourCard[data-in=false] b {color:var(--warn)}
.shortlistView,.rankView,.groupCoverage {display:grid;gap:var(--sm);min-width:0}
.shortlistView p,.tourPanel p {margin:0;line-height:1.55}
.shortlistView > strong {line-height:1.4}
.groupLine {display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:.4rem .85rem;padding-block:.65rem;border-top:var(--rule)}
.groupLine small {grid-column:1/-1}
.paperMarks {display:flex;gap:.25rem}
.paperMarks span {flex:1;text-align:center;background:var(--accent-wash);border-radius:.2rem;color:var(--ink)}
.paperMarks [data-present=false] {background:transparent;outline:1px dashed var(--warn);color:var(--warn)}
.viewer #decisionExample .tourPanel .tourRow button[type=button] {padding-inline:.45rem;white-space:nowrap}
.tourPanel .tourRow b {font:var(--meta);color:var(--brand)}
.tourPanel .tourRow[data-in=false] b {color:var(--warn)}
.tourPanel [hidden],.tourBar[hidden] {display:none!important}
.tourBar > small[role=status]:empty,.tourPanel > small:empty {display:none}
.tourBar > small[role=status] {flex-basis:100%}
.tourRow {align-items:center;grid-template-columns:1.45fr 1.2fr 1.3fr 1fr 6rem;padding:var(--tiny) var(--sm)}
.tourRows {display:grid;gap:var(--tiny)}
@media(max-width:46rem){
  .tourCards {grid-template-columns:1fr}
  .tourCard {padding:var(--sm)}
  .tourRow {grid-template-columns:minmax(0,1fr) auto;font-size:.9rem}
  .tourRow small {grid-column:1}
  .tourRow b {grid-column:1}
  .tourRow button {grid-column:2;grid-row:2/4}
  .tourPanel .rankView {gap:.55rem}
  .tourPanel .paperMarks {gap:.2rem}
  .tourPanel .rankView strong {font-size:1rem}
  .tourPanel .rankView .tourBar button {min-height:2.6rem}
  .replayPage #decisionExample .tourCard[data-in] {font-size:.9rem}
  .viewer #decisionExample .tourRow a {padding:0;border:0;background:none}
  .viewer #decisionExample .tourRow button[type=button] {padding:.3rem}
  .tourRow {padding:var(--tiny)}
  .viewer #decisionExample .tourBar:not(.tourSteps) button[type=button] {font:var(--meta);padding-inline:var(--sm)}
  .tourBar {gap:var(--tiny)}
}
.demoFilters {display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:var(--gap)}
.viewer #decisionExample .demoFilters button[type=button] {font:var(--meta);min-height:var(--touch);border-radius:var(--circle);margin:0;padding:.5rem .95rem}
.demoFilters button[aria-pressed=true] {background:var(--key);color:var(--on-key);border-color:var(--key-edge)}
.demoGrid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gap)}
#decisionExample .demoGrid a:not([hidden]) {
  --tint:var(--brand);display:flex;flex-direction:column;gap:var(--tiny);padding:var(--gap);
  background:var(--glass);border:var(--rule);
  border-radius:var(--rad);color:var(--ink);text-decoration:none;overflow-wrap:anywhere
}
#decisionExample .demoGrid a[data-category="1"] {--tint:light-dark(#076387,#7cdaff)}
#decisionExample .demoGrid a[data-category="2"] {--tint:light-dark(#006755,#75e1bf)}
#decisionExample .demoGrid a[data-category="3"] {--tint:var(--warn)}
#decisionExample .demoGrid a:is(:hover,:focus-visible) {border-color:var(--tint);background:var(--panel)}
.demoGrid small {font:var(--meta);color:var(--tint)}
.demoGrid svg {width:100%;height:4.5rem;stroke:var(--tint);stroke-width:1;fill:none;margin-block:var(--tiny)}
.demoGrid strong {font-size:1.25rem;line-height:1.25;display:flex;justify-content:space-between;gap:var(--tiny)}
.demoGrid strong::after {content:"→";color:var(--tint)}
.demoGrid span {color:var(--muted);line-height:1.5}
@media(max-width:60rem){
  .demoGrid {grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--sm)}
  .viewerTools #sectionName:not(:only-child) {flex-basis:auto}
  .viewerTools #galleryLink {margin-inline-end:auto}
}
@media(max-width:48rem){
  .viewerTools:not(:has(#galleryLink[hidden])) #sectionName {display:none}
}
@media(max-width:36rem){
  .demoGrid {grid-template-columns:minmax(0,1fr)}
  .demoGrid svg {height:3rem}
  .viewer #decisionExample .demoFilters button[type=button] {padding-inline:.65rem}
}
#film {width:min(var(--dialog-width),100%);max-height:var(--dialog-height);padding:var(--sm);color:var(--ink)}
#film video {
  width:100%;max-height:max(var(--scroll),calc(var(--dialog-height) - 3 * var(--bar)));
  aspect-ratio:5/4;display:block;margin-block:var(--tiny);background:var(--canvas);border-radius:var(--sm)
}
#film .sceneBar {display:flex;align-items:center;flex-wrap:wrap;gap:var(--tiny);margin-block:var(--sm)}
#film .sceneBar :is(select,button) {font:var(--meta);border-radius:var(--circle);min-height:var(--touch);padding:var(--tiny) var(--sm)}
#film .sceneChoice {position:relative;min-width:0;flex:1 1 var(--scroll)}
#film .sceneChoice::after {
  content:"";pointer-events:none;position:absolute;top:50%;right:var(--gap);
  width:var(--chevron);height:var(--chevron);transform:translateY(-70%) rotate(45deg);
  border:solid currentColor;border-width:0 var(--icon-line) var(--icon-line) 0
}
#film .sceneBar select {
  appearance:none;display:block;width:100%;margin:0;padding-right:var(--lg);cursor:pointer;
  border:var(--rule);background:var(--panel);color:var(--ink)
}
#film .sceneBar button {flex:auto;white-space:nowrap}
#film .sceneBar button:focus-visible {outline:var(--ring);outline-offset:var(--focus-gap)}
@media(max-width:25rem) {
  #film .sceneChoice {flex-basis:100%}
}
#film .row {font:var(--meta)}
#film a {color:var(--control-ink)}
#film summary {cursor:pointer}
#film #closeFilm {padding:var(--tiny) var(--sm);min-height:var(--touch)}
body:has(#film[open]) {overflow:hidden}
</style>
</head>
<body class="replayPage">
<div class="dotWave" aria-hidden="true"></div>
<header class="demoHeader"></header>
<select hidden id="language"><option value="en">English</option><option value="ja">日本語</option></select>
<dialog id="film" aria-labelledby="filmTitle">
<div class="row"><b id="filmTitle"></b><button type="button" id="closeFilm" autofocus></button></div>
<video id="clip" playsinline controls preload="none" aria-labelledby="filmTitle"></video>
<div class="sceneBar">
<div class="sceneChoice"><select id="scene"></select></div>
<button type="button" id="tryScene" class="primary"></button>
<button type="button" id="continueReview"></button>
</div>
<p id="filmError" role="status" hidden></p>
<div class="row">${site?'<a id="fileCopy" href="trial-links.html" download="Serendipity.html"></a>':''}<a id="videoCopy" download="search-replay.mp4"></a></div>
<details><summary id="filmText"></summary><p id="filmSummary"></p></details>
</dialog>
<main class="guided viewer">
<div class="viewerTools">
<a id="galleryLink" href="#gallery"></a><span id="sectionName"></span>
<span class="choice"><select id="chapter"></select></span>
<button id="watch" type="button" class="primary" aria-haspopup="dialog"></button>
</div>
<h1></h1>
<p id="intro"></p>
<div id="tourLinks" hidden><a href="#tour"></a>${routes.home==='/'?'<a href="/film"></a>':''}</div>
<div id="decisionExample" class="decisionChanges"></div>
</main>
<script type="application/json" id="periods">${periods}</script>
<script type="application/json" id="records">${data}</script>
${site?'':'<script type="application/octet-stream" id="movie">'+movie+'</script>'}
<script>
const $=id=>document.getElementById(id)
const sampleTables=${sampleTables.toString()}
const expandShortlist=${expandShortlist.toString()}
const proposalDifferences=${proposalDifferences.toString()}
const marginalGroups=${marginalGroups.toString()}
const sameRecordBudget=${sameRecordBudget.toString()}
const comparisonCsv=${comparisonCsv.toString()}
const paperReviewCsv=${paperReviewCsv.toString()}
const replayReviewCsv=${replayReviewCsv.toString()}
const reviewReceipt=${reviewReceipt.toString()}
const replayReviewFile=${replayReviewFile.toString()}
const restoreReplayReview=${restoreReplayReview.toString()}
const pairSearchHits=${pairSearchHits.toString()}
const pairSearchReceipt=${pairSearchReceipt.toString()}
const rankFromPair=${rankFromPair.toString()}
const reasonWords=${reasonWords.toString()}
const showReasonWords=${showReasonWords.toString()}
const rankedAlternatives=${rankedAlternatives.toString()}
const localReview=(en,ja)=>$('language').value==='ja'?ja:en
const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
${script}
const chapters=[
  ['challenge','Discovery Challenge','検索に挑戦'],
  ['lab','Comparison Lab','比較ラボ'],
  ['samples','Sample results','結果サンプル'],
  ['visuals','Visualizations','可視化ギャラリー'],
  ['libraryExample','Zotero example','Zoteroの例'],
  ['searchFirst','Search 1,201 records','1,201件を検索'],
  ['addedGroups','Compare five collections','5つの資料群を比較'],
  ['prefixCoverage','Optimize four searches','4方式で検索を最適化'],
  ['compareRuns','Compare saved runs','保存結果の比較'],
  ['reviewLeads','Check five proposals','5組の照合'],
  ['secondLook','Compare methods','手法の比較'],
  ['searchDepth','Search depth','検索範囲'],
  ['equalRecords','Equal limits','同じ件数で比較'],
  ['oneTrial','Three papers','論文3本の例'],
  ['wordCheck','Two-word search','2語で検索'],
  ['fiveChoices','Five slots','5枠で比較'],
  ['match','Matching pair','一致例'],
  ['miss','False match','誤判定例']
]
const film=$('film'), clip=$('clip')
const scenes=[
  [0,'challenge',1,'Start with 1,201 papers','1,201件から始める'],
  [5,'challenge',1,'01 · Keep five papers','01 · 5件を残す'],
  [9,'challenge',2,'02 · Change the direction','02 · 検索方向を変更'],
  [12,'challenge',4,'04 · Change the neighbors','04 · 関連資料を変更'],
  [15,'challenge',1,'Test 128 records','128件で比較'],
  [19,'challenge',214,'Combine two shortlists','2つの検索を統合'],
  [25,'challenge',0,'See all three groups','3組を確認'],
  [35,'reviewLeads',5,'05 · Correct a group','05 · 組を修正'],
  [46,'libraryExample',1,'Try a Zotero example','Zoteroの例を試す']
]
const scene=$('scene')
function showScene(){
  if(!clip.error)scene.selectedIndex=scenes.findLastIndex(([start])=>start<=clip.currentTime)
}
scene.onpointerdown=()=>clip.pause()
scene.onkeydown=event=>{if(event.key!=='Tab')clip.pause()}
clip.ontimeupdate=showScene
clip.onseeked=showScene
scene.onchange=()=>{
  if(!clip.error)clip.currentTime=scenes[scene.selectedIndex][0]
}
$('tryScene').onclick=()=>{
  const [,route,slot]=scenes[scene.selectedIndex]
  film.close()
  function focusTitle(){
    const title=document.querySelector('h1')
    title.tabIndex=-1
    title.focus({preventScroll:true})
  }
  const changing=location.hash!=='#'+route
  if(changing)window.addEventListener('hashchange',focusTitle,{once:true})
  openScene(route,slot)
  if(!changing)focusTitle()
}
$('continueReview').onclick=()=>{
  film.close()
  const preview=()=>$('exampleReview').click()
  if($('exampleReview'))preview()
  else{
    window.addEventListener('hashchange',preview,{once:true})
    location.hash='searchFirst'
  }
}
$('watch').onclick=()=>{
  film.showModal()
  if(!clip.hasAttribute('src')){
    ${site?"clip.src='search-replay.mp4'":`// Decode once on demand. A local blob supports seeking without a server.
    const source=$('movie')
    const raw=atob(source.textContent)
    const bytes=new Uint8Array(raw.length)
    for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i)
    clip.src=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}))
    source.remove()`}
    $('videoCopy').href=clip.src
  }
  clip.play().catch(error=>{
    if(error.name!=='AbortError')$('filmError').hidden=false
  })
}
$('closeFilm').onclick=()=>film.close()
film.onclose=()=>clip.pause()
clip.onerror=()=>{$('filmError').hidden=false}
const chapter=$('chapter')
chapter.onchange=()=>{location.hash=chapter.value}
${navigation}
const routes=${JSON.stringify(routes)}
const language=$('language')
try { if(localStorage.getItem('serendipity-language')==='ja') language.value='ja' } catch {}
  const sections=[
    [0,5,'Get started','はじめに'],
    [5,9,'Search collections','資料を検索・比較'],
    [9,13,'Evaluate results','検索結果を検証'],
    [13,18,'Trial examples','試験の照合例']
  ]
const descriptions={
  challenge:['Can a shortlist of 128 papers keep three trials intact?','128本に絞っても、3試験の論文をすべて残せますか？'],
  lab:['Compare two searches and see which papers only one found.','検索方式を2つ選んで、片方だけが拾った論文を確認します。'],
  samples:['Inspect saved findings and follow the evidence back to its source.','保存済みの結果から、根拠となる原文をたどります。'],
  visuals:['Explore interactive charts and inspect the data behind them.','図を操作して、元の数値や資料を確かめます。'],
  libraryExample:['Practice checking trial IDs with six fictional references.','架空の文献6件を使って試験登録番号を照合します。'],
  searchFirst:['Start with two papers and build a search from shared words.','2本の論文に共通する言葉から検索を始めます。'],
  addedGroups:['See which trial groups each search method adds.','検索方式を追加すると、新たにどの組が見つかるか調べます。'],
  prefixCoverage:['Split a fixed reading budget across four search methods.','読める件数を4つの検索方式に振り分けます。'],
  compareRuns:['Check which shortlists kept all the papers in a proposal.','各候補の論文をすべて残した検索方式を確認します。'],
  reviewLeads:['Reveal hidden registrations and check each proposed match.','伏せていた登録番号を開いて、候補を1組ずつ確認します。'],
  secondLook:['Remove a method to see which matches disappear.','方式を1つ外して、どの組が見つからなくなるか比べます。'],
  searchDepth:['Move the cutoff until every paper in a trial is included.','検索上限を動かして、試験の論文がそろう順位を探します。'],
  equalRecords:['Give each search the same limit and compare coverage.','検索件数をそろえて、論文がそろった組数を比べます。'],
  oneTrial:['Follow three papers on back pain and sleep to their trial ID.','腰痛と睡眠の論文3本から、試験登録番号をたどります。'],
  wordCheck:['Try finding the same papers with just two keywords.','キーワード2語だけで同じ論文を探してみます。'],
  fiveChoices:['Compare methods when each can propose only five groups.','回答を各方式5組に制限して結果を比べます。'],
  match:['Read a pair of abstracts and verify a shared registration.','抄録2件を読み、共通の登録番号を確かめます。'],
  miss:['See why two similar papers can come from different trials.','よく似た論文が異なる試験を扱う例を確認します。']
}
let filter=-1,returnToCard
function gallery(){
  const t=localReview,grid=node('div',''),filters=node('div','')
  document.querySelector('h1').textContent=t('Demo gallery','デモギャラリー')
  $('intro').textContent=t('Explore '+chapters.length+' interactive demos with saved data. No API key required.','保存済みのデータを使った'+chapters.length+'件のデモを、APIキーなしで試せます。')
  grid.className='demoGrid'
  filters.className='demoFilters'
  filters.role='group'
  filters.setAttribute('aria-label',t('Filter demos','カテゴリーで絞り込み'))
  const categories=sections.map(([, ,en,ja])=>t(en,ja))
  for(const [i,[id,en,ja]] of chapters.entries()){
    const category=sections.findIndex(([start,end])=>i>=start&&i<end)
    const card=node('a','')
    card.href='#'+id
    card.onclick=event=>{
      if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)returnToCard={id,y:window.scrollY}
    }
    card.dataset.category=category
    const label=node('small',String(i+1).padStart(2,'0')+'  /  '+categories[category])
    const art=document.createElementNS('http://www.w3.org/2000/svg','svg')
    art.setAttribute('viewBox','0 0 288 68')
    art.setAttribute('aria-hidden','true')
    // Decorative linework echoes the discovery cards without implying measured values.
    for(let j=0;j<15;j++){
      const path=document.createElementNS(art.namespaceURI,'path')
      const y=6+j*4,z=34+28*Math.sin(i+j*.23)
      path.setAttribute('d',[
        'M0 '+y+' Q72 '+z+' 144 34 T288 '+(68-y),
        'M0 '+y+' L96 '+(68-y)+' 192 '+z+' 288 '+y,
        'M0 34 C72 '+(y*2-34)+' 216 '+(z*2-34)+' 288 34',
        'M0 '+z+' C120 '+y+' 168 '+(68-y)+' 288 '+(68-z)
      ][category])
      art.append(path)
    }
    card.append(label,art,node('strong',t(en,ja)),node('span',t(...descriptions[id])))
    grid.append(card)
  }
  function select(value){
    filter=value
    for(const [i,b] of [...filters.children].entries())b.setAttribute('aria-pressed',String(i-1===value))
    for(const card of grid.children)card.hidden=value!==-1&&Number(card.dataset.category)!==value
  }
  for(const [i,name] of [t('All','すべて'),...categories].entries()){
    const count=i?sections[i-1][1]-sections[i-1][0]:chapters.length
    const button=node('button',name+' · '+count)
    button.type='button'
    button.onclick=()=>select(i-1)
    filters.append(button)
  }
  select(filter)
  $('decisionExample').replaceChildren(filters,grid)
  if(returnToCard){
    const {id,y}=returnToCard
    returnToCard=null
    const card=grid.querySelector('a[href="#'+id+'"]')
    card.focus({preventScroll:true})
    window.scrollTo(0,y)
    card.scrollIntoView({block:'nearest'})
  }else window.scrollTo(0,0)
}
const showingGallery=()=>location.hash==='#gallery'||!location.hash
function toolbar(){
  const header=document.querySelector('header')
  const samples=location.hash==='#samples'||location.hash.startsWith('#visual')
  const watch=$('watch')
  demoHeader(header,samples?'samples':'demo',language.value==='ja',ja=>{
    language.value=ja?'ja':'en'
    language.dispatchEvent(new Event('change'))
  },routes)
  watch.textContent=localReview('▶ Watch 54s','▶ 動画 54秒')
  if(!routes.workspace)header.querySelector('nav').append(watch)
  chapter.setAttribute('aria-label',localReview('Demo','デモ'))
  scene.setAttribute('aria-label',localReview('Jump to a video chapter','動画のチャプターを選択'))
  scene.replaceChildren(...scenes.map(([start,,,en,ja])=>
    new Option('0:'+String(start).padStart(2,'0')+' · '+localReview(en,ja),start)))
  showScene()
  $('tryScene').textContent=localReview('Try this step →','この場面を試す →')
  $('continueReview').textContent=localReview('Try sample review','照合例を試す')
  $('closeFilm').textContent=localReview('Close','閉じる')
  $('filmTitle').textContent=localReview('Serendipity · 54s','Serendipity · 54秒')
  if($('fileCopy'))$('fileCopy').textContent=localReview('Save offline demo','デモを保存')
  $('videoCopy').textContent=localReview('Save video','動画を保存')
  $('filmText').textContent=localReview('Read the video summary','動画の要約を読む')
  $('filmSummary').textContent=localReview(
    'Savant proposed five groups after reading 1,201 records with registration IDs hidden. Three matched exactly. Two mixed trials. Each of 2,073 tested 128-record sets contained at most one of those three complete groups. Using the answers, we found a 214-paper union that included all three. Savant found all three sets but assigned one paper to the wrong period. In proposal 05 a reviewer separates one paper and adds another. Try the same workflow on six fictional references.',
    '登録番号を隠した1,201件からSavantが5組を提案し、3組が完全一致、2組には異なる試験が混じりました。128件ずつ選んだ2,073通りの候補に、この3組がそろったのは同時に最大1組です。正解を見て選んだ214件には3組すべてが含まれ、Savantは3組を特定し、1件の年代欄を誤りました。候補05では1件を外し、別の1件を加えます。架空文献6件でも照合を試せます。')
  $('filmError').textContent=localReview('Could not play the video. Try saving it or read the summary below.','動画を再生できません。動画を保存するか、下の要約をお読みください。')
  const route=location.hash.startsWith('#visual-')?'visuals':location.hash.slice(1)||'gallery'
  const overview=route==='gallery'
  const links=$('tourLinks')
  links.hidden=!overview&&route!=='challenge'
  links.firstElementChild.textContent=localReview('Start the 60-second tour →','60秒ツアーを始める →')
  if(links.children[1])links.children[1].textContent=localReview('Watch the film','動画を見る')
  $('galleryLink').textContent=localReview('All demos','デモ一覧')
  $('galleryLink').hidden=overview
  chapter.replaceChildren(...sections.map(([start,end,en,ja])=>{
    const group=document.createElement('optgroup')
    group.label=localReview(en,ja)
    for(const [id,title,jp] of chapters.slice(start,end))group.append(new Option(localReview(title,jp),id))
    return group
  }))
  chapter.add(new Option(localReview('60-second tour','60秒ツアー'),'tour'))
  if(!overview&&route!=='tour'&&!chapters.some(([id])=>id===route))chapter.add(new Option(localReview('Trial studies','試験の検証'),route))
  chapter.value=overview?'challenge':route
  const current=chapter.selectedOptions[0]
  $('sectionName').textContent=current.parentElement.label
    ? current.parentElement.label+' · '+String(chapter.selectedIndex+1).padStart(2,'0')+' / '+chapters.length
    : localReview('Trial studies','試験の検証')
  if(route==='tour')$('sectionName').textContent=current.text
  if(overview)$('sectionName').textContent=localReview('All demos','デモ一覧')+' · '+chapters.length
  document.title='Serendipity · '+(overview?localReview('Demo gallery','デモギャラリー'):current.text)
  document.documentElement.lang=$('language').value
}
language.addEventListener('change',toolbar)
window.addEventListener('hashchange',toolbar)
toolbar()
const guidedTour=${guidedTour.toString()}
const tourState={step:0,limit:128,ids:false,edits:[],decision:'pending'}
const savedStudies=JSON.parse($('periods').textContent)
const openScene=drawTrials(JSON.parse($('records').textContent),true,savedStudies,null,()=>{
  if(showingGallery()){gallery();return true}
  if(location.hash==='#tour'){
    guidedTour(savedStudies,tourState)
    window.scrollTo(0,0)
    return true
  }
})
</script>
</body>
</html>
`
}

// Stage only the public replay and its two downloads, never the local workspace.
export function trialSite(directory,fonts='') {
  const offline=trialHTML()
  const hosted=trialHTML({site:true,fonts})
  const movie=readFileSync(import.meta.dir+'/docs/search-replay.mp4')
  mkdirSync(directory)
  for(const [name,data] of [['index.html',hosted],['trial-links.html',offline],['search-replay.mp4',movie]]){
    writeFileSync(directory+'/'+name,data,{flag:'wx'})
  }
}

// Keep the preview on loopback and never stage the licensed binaries with the entry.
if(import.meta.main&&process.argv[2]==='--trial-preview'){
  const {localTypography}=await import('./app.mjs')
  const typography=await localTypography(import.meta.dir+'/.fonts')
  const page=trialHTML({site:true,fonts:typography.styles,workspacePort:process.env.SERENDIPITY_PORT})
  const server=Bun.serve({
    hostname:'127.0.0.1',port:Number(process.argv[3]||47170),
    fetch(request){
      const {pathname}=new URL(request.url)
      if(pathname.startsWith('/fonts/'))return typography.font(pathname)
      if(pathname==='/')return Response.redirect(new URL('/serendipity/',request.url))
      if(pathname==='/serendipity/'||pathname==='/serendipity/index.html')
        return new Response(page,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})
      if(pathname==='/serendipity/search-replay.mp4'||pathname==='/serendipity/trial-links.html')
        return new Response(Bun.file(import.meta.dir+'/docs/'+pathname.split('/').pop()))
      return new Response(null,{status:404})
    }
  })
  console.log(new URL('/serendipity/',server.url).href)
}else if(import.meta.main&&process.argv[2]==='--trial-site'){
  const withFonts=process.argv.length===5&&process.argv[4]==='--webfonts'
  if(process.argv.length!==4&&!withFonts)throw Error('Supply a new directory for the static demo')
  trialSite(process.argv[3],withFonts?(await import('./app.mjs')).webfontCss('fonts/'):'')
} else if(import.meta.main&&process.argv[2]==='--trial-html'){
  process.stdout.write(trialHTML())
} else if(import.meta.main&&process.argv[2]==='--blocks'){
  for(const {topic,methods,split} of replayLinks(process.argv[3])){
    const {order,deep,unique,matched,firstFive,shared,input,output}=split
    console.log(topic,JSON.stringify({combined:methods[4].matched,combinedUsage:methods[4].usage,
      split:{matched,proposed:order.length,firstFive,shared,input,output},
      separated:deep.filter(p=>p.state==='apart').length,fullOnly:unique.length,
      recovered:unique.filter(p=>p.position).length,recoveredInFive:unique.filter(p=>p.position&&p.position<=5).length}))
  }
} else if(import.meta.main&&process.argv[2]==='--link-audit'){
  console.log('topic,pmid_a,pmid_b,nct,bm25_depth,tfidf_depth,all,bm25_8,tfidf_8,tfidf_32,tfidf_128,block_status,block_pick_order,tfidf_pair_rank')
  for(const {topic,coverage,methods} of replayLinks(process.argv[3])){
    for(const p of coverage.links){
      const selected=methods.map((_,i)=>Number(p.picks.includes(i)))
      console.log([topic,...p.pmids,p.code,p.bm25,p.similar,...selected,p.grouped,p.order,p.direct].join(','))
    }
  }
} else if(import.meta.main&&process.argv[2]==='--links'){
  const rows=replayLinks(process.argv[3])
  for(const {topic,coverage,methods} of rows){
    for(const [i,count] of coverage.counts.entries())console.log(topic,methods[i].method,'coverage',JSON.stringify(count))
    console.log(topic,'no proposal in any Savant run',coverage.links.filter(p=>!p.picks.length).length,'of',coverage.links.length)
  }
  for(const row of rows)for(const m of [...row.methods,...row.local])
    console.log(row.topic,m.method,JSON.stringify({papers:(m.ids||row.methods[0].ids).length,available:m.available,matched:m.matched,
      proposed:m.results.length,distinct:m.distinct,sharedMarker:m.results.filter(p=>p.match&&p.sharedMarker).length,absentFromBoth:m.missed,previous:m.previous?.usage,...m.usage}))
} else if(import.meta.main){
  if(process.argv.length>2)verifyPaperInputs(read(process.argv[2]),read(process.argv[3]))
  const study=replayPapers()
  console.log('14-abstract control',study.control)
  for(const row of study.rows)for(const arm of row.arms){
    const s=arm.score
    console.log(arm.key,JSON.stringify({available:s.available,cited:s.cited,
      estimates:row.study==='trials'?s.estimates:undefined,interrupted:arm.interrupted.length,requests:arm.calls.length,input:s.input,output:s.output,ms:s.ms}))
  }
}

