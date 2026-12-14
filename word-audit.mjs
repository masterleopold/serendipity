import {trialOrder} from './targets.mjs'
import {compareMethods,holdoutStudy} from './discovery-check.mjs'
import {readFileSync} from 'node:fs'
import {fingerprint} from './dispatch-study.mjs'
import {makePlan,groupReplay} from './group-study.mjs'
import {replicate,replayReplication} from './replication.mjs'
import {sharedWordSearch,reasonWords,pairSearchHits} from './trial-groups.mjs'

// Enumerate unordered pairs without any starting paper or access to the answer key.
// A fourth match rules out the exact three-record set, so we can stop that intersection early.
export function triplesByWords(rows){
  const postings=new Map()
  rows.forEach(({text},i)=>{
    for(const word of new Set(text.split(' '))){
      if(!word)continue
      if(!postings.has(word))postings.set(word,new Set())
      postings.get(word).add(i)
    }
  })
  const lists=[...postings.values()].sort((a,b)=>a.size-b.size)
  const groups=new Map()
  let queries=0
  for(let i=0;i<lists.length;i++){
    const left=[...lists[i]]
    for(let j=i+1;j<lists.length;j++){
      const right=lists[j]
      const match=[]
      for(const id of left)if(right.has(id)){
        match.push(id)
        if(match.length===4)break
      }
      if(match.length!==3||match.every(n=>rows[n].period===rows[match[0]].period))continue
      queries++
      const key=match.join(',')
      groups.set(key,(groups.get(key)||0)+1)
    }
  }
  const size=lists.length
  return {size,pairs:size*(size-1)/2,queries,distinct:groups.size,groups}
}

export function calculate(snapshot,second=false){
  const result=second?replayReplication(snapshot):groupReplay(snapshot)
  const {papers,requests}=second?replicate(snapshot):makePlan(snapshot)
  const {ids,body,digest}=requests[0]
  const rows=JSON.parse(body.messages[1].content)
  const {groups,...counts}=triplesByWords(rows)
  const distribution=new Map()
  for(const count of groups.values())distribution.set(count,(distribution.get(count)||0)+1)
  const triples=result.census.filter(r=>r.members.length===3).map(f=>{
    const indices=f.members.map(m=>ids.findIndex(i=>papers[i].pmid===m.pmid)).sort((a,b)=>a-b)
    const pairs=groups.get(indices.join(','))||0
    let above=0
    for(const [n,count] of distribution)if(n>pairs)above+=count
    return {code:f.code,queries:pairs,fullSlot:f.slots[0]||null,
      first:pairs?above+1:null,last:pairs?above+distribution.get(pairs):null}
  })
  return {rows,papers,ids,digest,summary:{papers:rows.length,...counts,triples}}
}

export function buildWordAudit(original,replication){
  const {rows,papers,ids,digest,summary}=calculate(original)
  const lead=groupReplay().methods[0].picks.find(p=>p.slot===5)
  const indices=lead.members.map(p=>ids.findIndex(i=>papers[i].pmid===p.pmid))
  const {terms,search}=sharedWordSearch(rows,indices)
  const options=['acupressure','point','older','adults','pain','non']
  if(!options.every(t=>terms.includes(t)))throw Error('Missing common word')
  const hits=options.map(term=>({term,ids:search(term).map(i=>rows[i].id)}))
  const examples=indices.map(i=>{
    const {id,period,text}=rows[i]
    const words=text.split(' ')
    const n=words.indexOf(options[0])
    return {id,period,pmid:papers[ids[i]].pmid,start:Math.max(0,n-4),length:words.length,
      excerpt:words.slice(Math.max(0,n-4),n+5).join(' '),digest:fingerprint(rows[i])}
  })
  return {digest,hits,examples,samples:[summary,calculate(replication,true).summary]}
}

export function wordReplay(data=JSON.parse(readFileSync(new URL('docs/word-audit.json',import.meta.url),'utf8'))){
  if(fingerprint(data)!=='dbac772350898af7b66696ec243eea9a9d739673035f60daef36fc090e2ffff5')throw Error('Changed word audit')
  return data
}

export function wordTable({samples}){
  return ['papers,registration,word_pairs,first_tied_rank,last_tied_rank,full_exact_slot',
    ...samples.flatMap(s=>s.triples.map(t=>[s.papers,t.code,t.queries,t.first,t.last,t.fullSlot].join(',')))].join('\n')
}


// Start with two records. Only the final tally uses the registry labels.
export function pairSearch(rows,seeds,reference,postings){
  const {terms,search}=sharedWordSearch(rows,seeds)
  for(const term of terms)postings[term]??=search(term)
  const choices=new Set()
  const exact=[0,0,0]
  let tested=0
  let example
  function walk(start,words,hits){
    for(let i=start;i<terms.length;i++){
      const term=terms[i]
      const matches=hits?postings[term].filter(id=>hits.has(id)):postings[term]
      const query=[...words,term]
      tested++
      if(matches.length===reference.length){
        choices.add(matches.join(','))
        if(reference.every(id=>matches.includes(id))){
          exact[words.length]++
          if(!example||query.length<example.length)example=query
        }
      }
      if(query.length<3)walk(i+1,query,new Set(matches))
    }
  }
  walk(0,[])
  return {seeds,terms,reference,exact,tested,distinct:choices.size,example}
}

// Only distribute the inverted lists needed for the replay. Keep abstracts out of the archive.
export function queryAudit(raw){
  const original=JSON.parse(readFileSync(new URL('docs/second-look.json',import.meta.url),'utf8'))
  const rows=JSON.parse(raw)
  if(fingerprint(rows)!==original.ranks.digest||rows.length!==original.index.length||
    original.lock.plans[0].ids.some((id,i)=>id!==i))throw Error('Unexpected masked collection')
  const {followup:study,positions}=compareMethods()
  const postings=Object.create(null)
  const pmids=original.index.map(p=>p.pmid)
  const proposals=study.methods[0].picks.map(p=>{
    const members=p.members.map(m=>pmids.indexOf(m.pmid))
    if(members.includes(-1))throw Error('Missing proposed record')
    const {terms,search,narrow}=sharedWordSearch(rows,members)
    const {best,exact,tested}=narrow()
    if(tested!==terms.length||!best.length)throw Error('Incomplete query audit')
    const seeds=members.toSorted((a,b)=>positions[3].get(pmids[a]).tfidf-positions[3].get(pmids[b]).tfidf).slice(0,2)
    const reference=original.index.flatMap(({code},i)=>code===original.index[seeds[0]].code?[i]:[])
    if(!seeds.every(i=>reference.includes(i)))throw Error("Starting records have different registrations")
    const pair=pairSearch(rows,seeds,reference,postings)
    return {slot:p.slot,pair,tested,exact,terms:best.map(word=>({word,ids:search(word).map(i=>pmids[i])}))}
  })
  return {digest:original.ranks.digest,proposals,postings,pmids}
}

export function queryReplay(data=JSON.parse(readFileSync(new URL('docs/query-check.json',import.meta.url),'utf8'))){
  if(fingerprint(data)!=='2a774535eabad496980219140a9f9022072e83937cee8cbb31b1efc70827573f')throw Error('Changed query replay')
  return data
}

// The first four collections have archived TF-IDF positions in request order.
// The 321-paper archive stored only the shortlist, so rebuild its order from masked text.
function explanationInputs(){
  const doc=name=>JSON.parse(readFileSync(new URL('docs/'+name+'.json',import.meta.url),'utf8'))
  const {fresh,followup,positions}=compareMethods()
  const ranks=[...doc('discovery-check').ranks,doc('second-look').ranks]
  const last=doc('holdout')
  return [groupReplay(),replayReplication(),fresh,followup,holdoutStudy(last)].map((study,i)=>({
    study,
    digest:(ranks[i]??last.ranks).digest,
    pmids:positions[i]?[...positions[i].keys()]:last.index.map(p=>p.pmid),
    order:positions[i]?[...positions[i].values()].map(r=>r.tfidf):null,
    shortlist:positions[i]?null:last.lock.plans.find(p=>p.method==='lexical').ids,
  }))
}

function startingPair(p,pmids,order){
  const ids=p.members.map(m=>pmids.indexOf(m.pmid))
  if(ids.includes(-1))throw Error('Missing proposal member')
  return ids.sort((a,b)=>order[a]-order[b]).slice(0,2)
}

export function explanationIndex(inputs){
  if(inputs.length!==5)throw Error('Supply all five masked collections')
  return explanationInputs().map(({study,digest,pmids,order,shortlist},k)=>{
    const rows=inputs[k]
    if(fingerprint(rows)!==digest||rows.length!==pmids.length)throw Error('Changed masked collection '+k)
    if(!order){
      const ids=trialOrder(rows.map(r=>({period:r.period,sentences:[r.text]})))
      if(ids.length!==rows.length||ids.slice(0,128).some(i=>!shortlist.includes(i)))throw Error('Changed TF-IDF selection')
      order=Array(rows.length)
      ids.forEach((id,i)=>order[id]=i+1)
    }
    const postings=Object.create(null)
    for(const p of study.methods[0].picks){
      const {terms,search}=sharedWordSearch(rows,startingPair(p,pmids,order))
      // Any omitted word ranks below the cutoff for both searches on this pair.
      const clue=reasonWords(p.reason,[],terms,search,[])
      for(const word of [...terms.slice(0,3),...clue.words])postings[word]=search(word)
    }
    return {digest,order:shortlist?order:undefined,postings}
  })
}

export function explanationAudit(data=JSON.parse(readFileSync(new URL('docs/explanation-words.json',import.meta.url),'utf8'))){
  if(fingerprint(data)!=='1564c2a63cefdb30a8251607f62ad5262364bed19f1a4e3aa2381fe642ae8610')throw Error('Changed explanation index')
  return explanationInputs().flatMap(({study,digest,pmids,order},k)=>{
    const saved=data[k]
    if(saved.digest!==digest)throw Error('Wrong explanation input')
    const {picks,rejected}=study.methods[0]
    const search=word=>saved.postings[word]
    const words=Object.keys(saved.postings).sort((a,b)=>search(a).length-search(b).length||(a<b?-1:1))
    const exact=ids=>study.census.find(f=>f.members.length===ids.length&&
      f.members.every(m=>ids.includes(m.pmid)))?.code||''
    return Array.from({length:5},(_,i)=>{
      const row={size:pmids.length,slot:i+1}
      const p=picks.find(p=>p.slot===row.slot)
      if(!p)return {...row,status:rejected.some(r=>r.slot===row.slot)?'excluded':'empty'}
      const seeds=startingPair(p,pmids,order??saved.order)
      const terms=words.filter(w=>seeds.every(id=>search(w).includes(id)))
      const clue=reasonWords(p.reason,[],terms,search,[])
      const rare=terms.slice(0,3)
      const hits=pairSearchHits(saved.postings,rare)
      const proposed=p.members.map(m=>m.pmid)
      const inspect=(words,ids)=>{
        const matches=ids.map(id=>pmids[id])
        const dropped=proposed.filter(id=>!matches.includes(id))
        const added=matches.filter(id=>!proposed.includes(id))
        return {words,matches,exact:exact(matches),dropped,added}
      }
      const pair=seeds.map(id=>pmids[id])
      const codes=pair.map(id=>p.members.find(m=>m.pmid===id).code)
      return {...row,status:p.status,pair,same:codes[0]===codes[1],proposed,original:exact(proposed),
        explanation:inspect(clue.words,clue.hits),control:inspect(rare,hits)}
    })
  })
}

if(import.meta.main&&process.argv[2]==='--explanations'){
  const files=process.argv.slice(3)
  console.log(JSON.stringify(files.length?explanationIndex(files.map(f=>JSON.parse(readFileSync(f,'utf8')))):explanationAudit()))
}else if(import.meta.main&&process.argv[2]==='--queries'){
  if(process.argv.length>4)throw Error('Supply at most one masked input')
  console.log(JSON.stringify(queryReplay(process.argv[3]?queryAudit(readFileSync(process.argv[3],'utf8')):undefined)))
}else if(import.meta.main){
  const [a,b]=process.argv.slice(2)
  if(process.argv.length!==2&&process.argv.length!==4)throw Error('Supply both snapshot directories or neither')
  const data=wordReplay(a&&b?buildWordAudit(a,b):undefined)
  console.log(wordTable(data))
}
