import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fingerprint} from './dispatch-study.mjs'
import {trialPeriods,trialInput,maskedPapers,trialOrder} from './targets.mjs'
import {commonText,periodGroupInput,decodePeriodGroups} from './trial-groups.mjs'
import {score,makePlan} from './group-study.mjs'
import {replicate} from './replication.mjs'
import {payload} from './subq.mjs'

export const hash=text=>createHash('sha256').update(text).digest('hex')
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const doc=name=>read(import.meta.dir+'/docs/'+name+'.json')
export function collect(dir,protocol,exclude){
  const seen=new Set(exclude)
  const records=new Map(),sources=[]
  for(const [i,topic] of protocol.topics.entries()){
    const path=dir+'/'+i+'.json'
    if(!existsSync(path))continue
    const data=read(path)
    const query='TITLE_ABS:"'+topic+'" AND ABSTRACT:"clinicaltrials.gov" AND SRC:MED AND FIRST_PDATE:[2015-01-01 TO 2025-12-31]'
    const list=data.resultList.result
    if(data.request.queryString!==query||list.length!==Math.min(500,data.hitCount))throw Error('Unexpected sample')
    sources.push({topic,query,count:list.length,digest:fingerprint(data)})
    for(const {pmid,abstractText,title,firstPublicationDate:date} of list){
      const codes=[...new Set(abstractText?.toUpperCase().match(/\bNCT\d{8}\b/g)||[])]
      if(codes.length!==1||!/^\d+$/.test(pmid)||seen.has(pmid)||seen.has(codes[0]))continue
      const sentences=[title,abstractText].filter(Boolean).map(s=>s.replace(/<[^>]*>/g,' ').replace(/https?:\/\/\S+|www\.\S+/gi,' ').replace(/\bNCT[\s:#-]*\d{8}\b|\b\d{8}\b/gi,'[masked]').replace(/\s+/g,' ').trim())
      const paper={pmid,code:codes[0],date,sentences,key:fingerprint(pmid)}
      if(records.has(pmid)&&fingerprint(records.get(pmid))!==fingerprint(paper))throw Error('Source disagreement')
      records.set(pmid,paper)
    }
  }
  const papers=trialInput(trialPeriods([...records.values()].sort((a,b)=>a.key.localeCompare(b.key)),protocol.split,'2025-12-31'))
  const words=commonText(maskedPapers(papers))
  const index=papers.map(({pmid,code,date,period})=>({pmid,code,date,period}))
  const {corpus}=periodGroupInput(words)
  const eligible=familyCount(index)
  if(sources.length<2||index.length<300||eligible<3)throw Error('Insufficient sample '+[sources.length,index.length,eligible])
  return {sources,index,words,corpus,eligible}
}

export function familyCount(index){
  return Object.values(Object.groupBy(index,p=>p.code)).filter(list=>list.length>=3&&new Set(list.map(p=>p.period)).size===2).length
}

// The eight-neighbor graph is blind to codes and titles. A group starts
// with a mutually close pair and grows only through other mutual links.
export function shortlist(graph,periods){
  if(graph.length!==periods.length||graph.some((list,i)=>list.length!==8||
      new Set(list).size!==8||list.some(j=>!Number.isInteger(j)||j<0||j>=graph.length||i===j)))throw Error('Bad neighbor list')
  const cost=(a,b)=>graph[a].indexOf(b)+graph[b].indexOf(a)
  const edges=[]
  graph.forEach((row,i)=>{
    for(const j of row)if(j>i&&graph[j].includes(i))edges.push({i,j,d:cost(i,j)})
  })
  edges.sort((a,b)=>a.d-b.d||a.i-b.i||a.j-b.j)
  const order=new Set(),used=new Set(),groups=[]
  for(const {i,j} of edges){
    order.add(i);order.add(j)
    if(used.has(i)||used.has(j)||groups.length===5)continue
    const ids=[i,j]
    const dist=k=>cost(k,i)+cost(k,j)
    const peers=graph[i].filter(k=>!used.has(k)&&graph[k].includes(i)&&graph[k].includes(j)&&graph[j].includes(k))
    for(const k of peers.sort((a,b)=>dist(a)-dist(b)||a-b)){
      if(ids.every(n=>graph[n].includes(k)&&graph[k].includes(n)))ids.push(k)
    }
    if(ids.length<3||new Set(ids.map(id=>periods[id])).size<2)continue
    groups.push({ids:ids.map(id=>id+1),reason:'Reciprocal neighbors'})
    ids.forEach(id=>used.add(id))
  }
  for(const list of graph)for(const id of list)order.add(id)
  return {groups,selection:[...order].slice(0,128)}
}

export function bodyFor(rows,ids){
  const {task,corpus}=periodGroupInput(ids.map(id=>rows[id]))
  if(/\b(?:nct|actrn|kct)\b|\d{5}/i.test(corpus)||corpus.length>2300000)throw Error('Check masking and size')
  return payload(task,corpus,'trialByPeriod')
}
export function planFor(rows,ranks){
  if(hash(JSON.stringify(rows))!==ranks.digest)throw Error('Different ranking input')
  const lexical=trialOrder(rows.map(r=>({period:r.period,sentences:[r.text]})))
  const hybrid=shortlist(ranks.hybrid,rows.map(p=>p.period)).selection
  return [rows.map((_,i)=>i),hybrid,lexical.slice(0,128)].map((selection,k)=>{
    if(k&&selection.length!==128)throw Error('Incomplete shortlist')
    const ids=selection.toSorted((a,b)=>a-b)
    const body=bodyFor(rows,ids)
    return {method:['all','hybrid','lexical'][k],ids,digest:fingerprint(body)}
  })
}
export function grade(raw,ids,index){
  return score(decodePeriodGroups(raw,ids.map(n=>index[n])),ids,index)
}
