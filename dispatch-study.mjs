import {compareInput} from './vault.mjs'
import {loadKey} from './serendipity.mjs'
import {complete,payload} from './subq.mjs'
import {createHash} from 'node:crypto'
import {writeFileSync,mkdirSync,existsSync} from 'node:fs'

const task='Which delivery exceeds its vehicle capacity? Join delivery manifests to route assignments to vehicle certificates. Compare crate counts with limits. Return only proven overloads, one idea per overloaded delivery. For each, cite all three records with their original index and complete verbatim text. If no overload can be established, return an empty ideas array.'
export function dispatch(seed=4391,size=64){
  let state=seed
  const random=()=> (state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296
  function shuffle(a){
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1))
      ;[a[i],a[j]]=[a[j],a[i]]
    }
    return a
  }
  const ids=()=>shuffle(Array.from({length:size},(_,i)=>1000+i))
  const routes=ids(),vehicles=ids(),loads=ids().map(n=>20+n%8)
  const blocked=Math.floor(random()*size)
  const records=loads.flatMap((load,i)=>[
    'Delivery D'+(1000+i)+' carries '+load+' crates on route R'+routes[i]+'.',
    'Route R'+routes[i]+' uses vehicle V'+vehicles[i]+'.',
    'Vehicle V'+vehicles[i]+' has a capacity of '+(i===blocked?load-1:load+Math.floor(random()*3))+' crates.'
  ])
  return shuffle(records).map((text,index)=>({index,text}))
}

// Exact joins give an independent baseline for these structured templates.
export function overloads(notes){
  const routes=new Map(),limits=new Map(),loads=[]
  for(const {index,text} of notes){
    const [a,b,c]=text.match(/\d+/g).map(Number)
    if(text.startsWith('Route'))routes.set(a,[b,index])
    if(text.startsWith('Vehicle'))limits.set(a,[b,index])
    if(text.startsWith('Delivery'))loads.push([index,b,c])
  }
  return loads.flatMap(([index,load,route])=>{
    const [vehicle,assignment]=routes.get(route)||[]
    const [limit,certificate]=limits.get(vehicle)||[]
    return load>limit?[[index,assignment,certificate]]:[]
  })
}
export function gradeDispatch(notes,answer){
  const expected=overloads(notes)
  const exact=answer.ideas.every(({claim,excerpts})=>claim.trim() && excerpts.length===3 &&
    excerpts.every(e=>notes.some(n=>n.index===e.index && n.text===e.quote)))
  const keys=groups=>groups.map(g=>[...g].sort((a,b)=>a-b).join(',')).sort().join('|')
  return {expected,exact,correct:exact && keys(expected)===keys(answer.ideas.map(a=>a.excerpts.map(e=>e.index)))}
}
export function dispatchInput(method,size=64){
  const all=dispatch(4391,size)
  if(method==='full')return all
  if(method!=='bm25')throw Error('Unknown method')
  const selected=compareInput(all.map(n=>({...n,path:String(n.index)})),task,'bm25')
  return selected.map(n=>all[Number(n.path)])
}
export function dispatchBody(notes,budget=3000){
  const body=payload(task,JSON.stringify(notes),'linkage')
  body.max_tokens=budget
  return body
}
export const fingerprint=body=>createHash('sha256').update(JSON.stringify(body)).digest('hex')

// Only the synthetic dispatch grammar is supported here.
export function dispatchProof(notes){
  const records=new Map(notes.map(n=>[n.index,n]))
  return overloads(notes).map(indices=>{
    const sources=indices.map(i=>records.get(i))
    const [manifest,,certificate]=sources
    const load=Number(manifest.text.match(/carries (\d+) crates/)[1])
    const limit=Number(certificate.text.match(/capacity of (\d+) crates/)[1])
    const withoutEach=indices.map(id=>overloads(notes.filter(n=>n.index!==id))
      .some(([delivery])=>delivery===manifest.index))
    return {sources,excess:load-limit,withoutEach}
  })
}
export function replayDispatch(rows){
  if(!Array.isArray(rows)||rows.length!==4)throw Error('Unexpected comparison size')
  return rows.map((row,i)=>{
    const [method,size]=[['full',64],['bm25',64],['full',1024],['full',1024]][i]
    const notes=dispatchInput(method,size)
    const budget=i===3?12000:3000
    if(row.method!==method||row.digest!==fingerprint(dispatchBody(notes,budget)))throw Error('Dispatch request mismatch')
    if(i>=2){
      if(i===3 && (!Number.isSafeInteger(row.input)||row.input<1||row.output!==budget))throw Error('Invalid failed run')
      if(row.failure!=="length" || row.answer)throw Error("Invalid incomplete trial")
      return {method,records:notes.length,budget,input:row.input,output:row.output,failure:row.failure,recovered:null}
    }
    if(![row.input,row.output].every(x=>Number.isSafeInteger(x)&&x>0)||row.output>budget)throw Error('Invalid usage')
    const grade=gradeDispatch(notes,row.answer)
    const all=dispatchInput('full',size)
    const required=overloads(all)[0]
    const kept=required.filter(index=>notes.some(n=>n.index===index))
    return {method,records:notes.length,budget,input:row.input,output:row.output,kept:kept.length,
      recovered:grade.correct && grade.expected.length===1,answer:row.answer}
  })
}
if(import.meta.main && !process.argv.includes("--send")){
  console.log(replayDispatch(await Bun.file(import.meta.dir+"/docs/dispatch.json").json()))
  console.log("Local template join only. Removing a row makes the chain incomplete.")
  console.log(JSON.stringify(dispatchProof(dispatchInput("full",1024)),null,2))
}else if(import.meta.main){
  const extended=process.argv.includes("--extended")
  const size=extended || process.argv.includes('--large')?1024:64
  for(const method of (size===64?['full','bm25']:['full'])){
    const notes=dispatchInput(method,size),body=dispatchBody(notes,extended?12000:3000),digest=fingerprint(body)
    const file='.lab/dispatch/'+method+(size===64?'':'-large')+(extended?"-12k":"")
    let row
    if(existsSync(file+'.json'))row=await Bun.file(file+'.json').json()
    else{
      const key=loadKey()
      mkdirSync('.lab/dispatch',{recursive:true})
      writeFileSync(file+'.sent',digest,{flag:'wx'})
      let usage
      const answer=await complete({key,body,signal:new AbortController().signal,onUsage:v=>{usage=v;writeFileSync(file+".usage",JSON.stringify({input:v.prompt_tokens,output:v.completion_tokens}),{flag:"wx"})},onRetry:()=>{throw Error('retry')},retryTransient:false})
      row={method,digest,answer,input:usage.prompt_tokens,output:usage.completion_tokens}
      writeFileSync(file+'.json',JSON.stringify(row,null,2),{flag:'wx'})
    }
    if(row.digest!==digest)throw Error('Request changed')
    const grade=gradeDispatch(notes,row.answer)
    console.log(method,grade,row.input,row.output)
    if(!grade.correct)break
  }
}
