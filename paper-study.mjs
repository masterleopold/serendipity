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

export function trialHTML({site=false, fonts='', workspacePort}={}) {
  const page = readFileSync(import.meta.dir+'/index.html','utf8')
  function between(start,end) {
    const i=page.indexOf(start), j=page.indexOf(end,i+start.length)
    if(i<0 || j<0) throw Error('Missing trial viewer section '+start)
    return page.slice(i,j)
  }
  const {css:style,navigation}=demoTemplate(page)
  // The three-file site and downloaded viewer cannot assume app routes exist.
  const routes={demo:'#challenge',samples:'#samples'}
  if(site && workspacePort){
    const base=new URL('http://127.0.0.1:'+Number(workspacePort)+'/').href
    Object.assign(routes,{workspace:base,demo:base+'demo',study:base+'study',benchmark:base+'benchmark'})
  }
  const script=between('      function compareTrialPairs(', '      async function paperExample(')
  const periods=JSON.stringify(trialStudies()).replaceAll('<','\\u003c')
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
<meta name="description" content="Explore 1,201 records with SubQ Savant. Try a search, compare saved answers and check the hidden trial IDs. No API key needed.">
<style>
${fonts}${style}

.viewerTools {display:flex;align-items:center;gap:var(--sm);flex-wrap:wrap;justify-content:flex-end}
.viewerTools .choice {flex:0 1 auto;min-width:0;max-width:100%}
.viewerTools .choice select {font:var(--meta);min-height:var(--touch);padding-inline-end:var(--xl);width:100%;text-overflow:ellipsis}
.viewerTools #watch {font:var(--meta);min-height:var(--touch);white-space:nowrap}
.guided.viewer {display:flex;align-items:center;flex-wrap:wrap;column-gap:var(--gap)}
.guided.viewer > :is(h1,#decisionExample) {width:100%;min-width:0}
.guided.viewer > #intro {flex:1 1 var(--col);margin:0}
.guided.viewer .viewerTools {margin-inline-start:auto}
@media(max-width:48rem){
  .guided.viewer > #intro {flex-basis:100%;margin-bottom:var(--sm)}
  .viewerTools {width:100%;gap:var(--tiny)}
  .viewerTools .choice {flex:1 1 0}
  .viewerTools #watch {padding-inline:var(--sm)}
}
.reviewSources section {background:var(--panel);border:var(--rule)}
summary {font:var(--font)}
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
#film a {color:var(--brand)}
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
<h1></h1>
<p id="intro"></p>
<div class="viewerTools">
<span class="choice"><select id="chapter"></select></span>
<button id="watch" type="button" class="primary" aria-haspopup="dialog"></button>
</div>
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
  const route=location.hash.startsWith('#visual-')?'visuals':location.hash.slice(1)||'challenge'
  chapter.replaceChildren(...chapters.map(([id,en,ja])=>new Option(localReview(en,ja),id)))
  if(!chapters.some(([id])=>id===route))chapter.add(new Option(localReview('Trial studies','試験の検証'),route))
  chapter.value=route
  document.title='Serendipity · '+chapter.selectedOptions[0].text
  document.documentElement.lang=$('language').value
}
language.addEventListener('change',toolbar)
window.addEventListener('hashchange',toolbar)
toolbar()
const openScene=drawTrials(JSON.parse($('records').textContent),true,JSON.parse($('periods').textContent))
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

