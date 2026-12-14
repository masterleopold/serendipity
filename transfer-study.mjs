import {unusualRecords} from './discovery-study.mjs'
import {fingerprint} from './dispatch-study.mjs'
import {loadKey} from './serendipity.mjs'
import {complete,payload} from './subq.mjs'
import {existsSync,writeFileSync,mkdirSync} from 'node:fs'

const task='Recommend one museum audio pilot using a demonstrated method from another industry. Require an ongoing interruption, permission for local transfers at stops inside that same museum, and a successful trial elsewhere that would work under those conditions. Skip resolved complaints, requests awaiting approval and untested proposals. Cite exactly three complete verbatim records with index. If incomplete, return empty ideas.'
export function transfer(seed=73,count=18){
  let state=seed
  const shuffle=items=>{
    for(let i=items.length-1;i>0;i--){
      state=(Math.imul(state,1664525)+1013904223)>>>0
      const j=Math.floor((state/4294967296)*(i+1))
      ;[items[i],items[j]]=[items[j],items[i]]
    }
    return items
  }
  const names=()=>shuffle(Array.from({length:count},(_,i)=>String(i+101)))
  const museums=names(),partners=names(),rows=[]
  for(let i=0;i<count;i++){
    const museum='Museum '+museums[i]
    const partner='Rail line '+partners[i]
    rows.push([i===0,museum+(i%2===0?
      ' still loses audio between basement galleries. Visitors leave before the tour ends.':
      ' used to lose audio in basement galleries. A new cable fixed every dropout.')])
    rows.push([i===0,museum+(i%2===1||i===0?
      ' permits short-range loading at each gallery entrance. Players hold just one chapter.':
      ' has requested short-range loading at each gallery entrance. Clearance is pending.')])
    rows.push([i===0,partner+(i===0?
      ' loaded the next chapter over a local link at each station. Playback continued through tunnels during the trial.':
      i%2===0?' plans to load the next chapter over a local link at each station. Trials start next year.':
      ' loaded the whole tour at the terminal. Players needed space for every chapter during the successful trial.')])
  }
  const shuffled=shuffle(rows)
  return {notes:shuffled.map(([,text],index)=>({index,text})),key:shuffled.flatMap(([hit],index)=>hit?[index]:[])}
}
export function trial(method){
  const {notes,key}=transfer(73,method.endsWith("-large")?1800:18)
  const selected=method.startsWith("full")?notes:method==="grouped-large"?groupedShortlist(notes):unusualRecords(notes)
  const body=payload(task,JSON.stringify(selected),'linkage')
  body.max_tokens=method==="full-large"?12000:3000
  return {body,key,selected,digest:fingerprint(body)}
}
export function evaluateTransfer(method,row){
  const {key,selected,digest}=trial(method)
  if(row.digest!==digest)throw Error('Input drift')
  const kept=key.filter(i=>selected.some(n=>n.index===i)).length
  const ideas=row.answer.ideas
  const refs=ideas[0]?.excerpts||[]
  const recovered=ideas.length===1 && refs.length===3 && key.every(i=>refs.some(r=>r.index===i && selected.some(n=>n.index===i && n.text===r.quote)))
  return {kept,recovered,abstained:ideas.length===0}
}
if(import.meta.main && !process.argv.includes("--send")){
  console.log(replayTransfer(await Bun.file(import.meta.dir+"/docs/transfer.json").json()))
}else if(import.meta.main){
  for(const method of process.argv.includes("--grouped")?["grouped-large"]:process.argv.includes("--large")?["full-large","rare-large"]:["full","rare"]){
    const {body,digest}=trial(method)
    const f='.lab/transfer/'+method
    let row
    if(existsSync(f+'.json'))row=await Bun.file(f+'.json').json()
    else{
      const key=loadKey()
      mkdirSync('.lab/transfer',{recursive:true})
      writeFileSync(f+'.sent',digest,{flag:'wx'})
      const answer=await complete({body,key,signal:new AbortController().signal,onUsage:u=>writeFileSync(f+'.usage',JSON.stringify({input:u.prompt_tokens,output:u.completion_tokens}),{flag:'wx'}),onRetry:()=>{throw Error('retry')},retryTransient:false})
      row={method,digest,answer,...await Bun.file(f+'.usage').json()}
      writeFileSync(f+'.json',JSON.stringify(row),{flag:'wx'})
    }
    const result=evaluateTransfer(method,row)
    console.log(method,result,row.input,row.output)
    if(method.startsWith("full")&&!result.recovered)break
  }
}

// A stronger control for templates: rank uncommon combinations within an entity.
export function groupedShortlist(notes,limit=12){
  const entities=new Map()
  for(const n of notes){
    const prefix=n.text.match(/^(?:Museum|Rail line) \d+/)?.[0]
    if(!prefix)throw Error('Unexpected entity')
    if(!entities.has(prefix))entities.set(prefix,[])
    entities.get(prefix).push(n)
  }
  const frequency=new Map()
  const groups=Array.from(entities.values(),rows=>{
    const signature=JSON.stringify(rows.map(n=>n.text.replace(/\d+/g,'#')).sort())
    frequency.set(signature,(frequency.get(signature)||0)+1)
    return {signature,rows}
  })
  return groups.sort((a,b)=>frequency.get(a.signature)-frequency.get(b.signature))
    .flatMap(g=>g.rows).slice(0,limit).sort((a,b)=>a.index-b.index)
}
export function replayTransfer(rows){
  if(!Array.isArray(rows)||rows.length!==4)throw Error('Unexpected transfer trials')
  const methods=['full','rare','full-large','grouped-large']
  const results=[]
  for(const [i,row] of rows.entries()){
    const method=methods[i]
    if(row.method!==method)throw Error('Unexpected trial order')
    const {digest,body}=trial(method)
    if(row.digest!==digest||![row.input,row.output].every(n=>Number.isSafeInteger(n)&&n>0)||row.output>body.max_tokens)throw Error('Invalid transfer trial')
    if(row.failure){
      if(row.failure!=='length'||row.output!==body.max_tokens||row.answer)throw Error('Invalid stop')
      results.push({method,failure:row.failure,recovered:null})
    }else results.push({method,...evaluateTransfer(method,row)})
  }
  return results
}
