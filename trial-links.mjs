import {readFileSync} from 'node:fs'
import {fingerprint} from './dispatch-study.mjs'
import {neighbors} from './open-lineage.mjs'
import {compareInput} from './vault.mjs'
import {payload} from './subq.mjs'

export const topics={joint:'knee osteoarthritis', sleep:'insomnia', pain:'low back pain'}
const prompt='A reviewer may count two papers from one trial as independent studies. Find up to five different pairs most likely to report the same registered human trial, based on distinctive shared design details. Identifiers were hidden. Do not rely on a topic or intervention alone. Use each paper at most once. For each pair return its two record IDs a and b and sentence numbers sa and sb showing one shared clue on each side. Return one short reason naming that shared clue and one difference or uncertainty. Use fewer pairs if needed. Do not give medical advice.'
const number={type:'integer'}, string={type:'string'}
const fields={a:number,sa:number,b:number,sb:number,reason:string}
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const schema=object({pairs:{type:'array',items:object(fields)}})
const registration=/\bNCT\d{8}\b/gi
const sanitize=text=>text.replace(/<[^>]*>/g,' ').replace(/https?:\/\/\S+|www\.\S+/gi,' ')
  .replace(/\bNCT[\s:#-]*\d{8}\b|\b\d{8}\b/gi,'[masked]').replace(/\s+/g,' ').trim()

export function trialSet(source,topic){
  const q='TITLE_ABS:"'+topics[topic]+'" AND ABSTRACT:"clinicaltrials.gov" AND SRC:MED AND FIRST_PDATE:[2015-01-01 TO 2025-12-31]'
  if(!topics[topic]||source.request.queryString!==q)throw Error('Wrong search')
  const papers=[]
  const seen=new Set()
  for(const r of source.resultList.result){
    const codes=[...new Set(r.abstractText?.toUpperCase().match(registration)||[])]
    if(codes.length!==1||!/^\d+$/.test(r.pmid)||seen.has(r.pmid))continue
    seen.add(r.pmid)
    const sentences=[sanitize(r.title||''),...sanitize(r.abstractText).split(/(?<=[.?!])\s+(?=[A-Z0-9])/)].filter(Boolean).map(s=>s.replaceAll(codes[0].slice(3),'[masked]'))
    if(sentences.join(' ').includes(codes[0].slice(3)))throw Error('Unmasked trial')
    papers.push({pmid:r.pmid,code:codes[0],sentences})
  }
  const keys=papers.map(p=>fingerprint(p.pmid))
  return papers.map((p,i)=>({...p,key:keys[i]})).sort((a,b)=>a.key<b.key?-1:1).map(({key,...p},i)=>({...p,id:i+1}))
}

export function trialPlan(papers,topic){
  const docs=papers.map(p=>({path:String(p.id),id:p.id,text:p.sentences.join(' ')}))
  const query=topics[topic]+' randomized clinical trial follow up secondary analysis'
  const short=new Set(compareInput(docs,query,'bm25',8).map(d=>Number(d.path)))
  const near=neighbors(docs,8)
  const arms=[]
  for(const [method,keep] of [['all',null],['topic',short],['similar',near]]){
    const input=papers.filter(p=>!keep||keep.has(p.id)).map(p=>({id:p.id,
      sentences:p.sentences.map((s,i)=>(i+1)+' '+s)}))
    const body=payload(prompt,JSON.stringify(input),'selectRecords')
    body.response_format={type:'json_schema',json_schema:{name:'pairs',strict:true,schema}}
    body.max_tokens=10000
    body.reasoning_effort='low'
    if(/NCT[\s:#-]*\d{8}/i.test(JSON.stringify(body)))throw Error('Visible identifier')
    arms.push({method,ids:input.map(s=>s.id),digest:fingerprint(body),body})
  }
  return {topic,query,arms}
}

export function scoreLinks(papers,ids,pairs) {
  const map=new Map(papers.map(p=>[p.id,p]))
  const unique=new Set(ids)
  if(unique.size!==ids.length||ids.some(id=>!map.has(id)))throw Error('Invalid input')
  if(!Array.isArray(pairs)||pairs.length>5)throw Error('Invalid predictions')
  const codes=new Map()
  for(const id of ids){
    const code=map.get(id).code
    codes.set(code,(codes.get(code)||0)+1)
  }
  const used=new Set(),found=new Set()
  const results=pairs.map(({a,b,sa,sb,reason})=>{
    if(a===b||!unique.has(a)||!unique.has(b)||used.has(a)||used.has(b)||
      typeof reason!=='string'||!reason.trim())throw Error('Invalid or reused paper')
    for(const [id,n] of [[a,sa],[b,sb]]){
      if(!Number.isSafeInteger(n)||n<1||n>map.get(id).count)throw Error('Missing sentence')
      used.add(id)
    }
    const match=map.get(a).code===map.get(b).code
    if(match)found.add(map.get(a).code)
    return {a,b,sa,sb,reason,match}
  })
  const sizes=[...codes.values()].filter(n=>n>1)
  return {available:sizes.length,possible:sizes.reduce((n,s)=>n+Math.floor(s/2),0),
    matched:results.filter(r=>r.match).length,distinct:found.size,results}
}
