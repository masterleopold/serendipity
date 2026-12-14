import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {ordered,request,debateRanking} from './counter-study.mjs'
import {recordedCall} from './chain-study.mjs'
import {fingerprint} from './dispatch-study.mjs'

const root='.lab/fusion/fresh/'
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const save=(file,data)=>writeFileSync(root+file+'.json',JSON.stringify(data,null,2)+'\n',{flag:'wx'})
const domains=[
  [['education','economy','culture','sport','digital'],['education','economy']],
  [['environment','free','philosophy','science','society']],
  [['law','politics']],
  [['international']]
]

function samples(dir){
  const past=new Set()
  return domains.map(([fields,topics=fields],i)=>{
    const claims=ordered(dir,'queries',topics).filter(r=>i!==3||!past.has(r.text)).slice(0,16)
    const texts=claims.map(r=>r.text)
    const pool=ordered(dir,'corpus',fields)
    const docs=i===0?pool:pool.filter(r=>!texts.includes(r.text)&&(i!==3||!past.has(r.text)))
    if(i<3){
      for(const row of [...claims,...docs])past.add(row.text)
    }else if(docs.length!==1899||claims.length!==16||new Set([...texts,...docs.map(r=>r.text)]).size!==1915){
      throw Error("Unexpected holdout")
    }
    const rows=docs.map(({text},j)=>({id:j+1,text}))
    const ranks=debateRanking(rows,texts).map((ids,j)=>ids.filter(id=>rows[id-1].text!==texts[j]))
    return {claims,docs,rows,ranks}
  })
}

function inputs(groups){
  return groups.map(({claims,rows})=>({questions:claims.map(r=>r.text),documents:rows.map(r=>r.text)}))
}

const [action,dir,file]=process.argv.slice(2)
if(import.meta.main && action==='--prepare')process.stdout.write(JSON.stringify(inputs(samples(dir))))

export function fuseRanking(lexical,dense){
  const positions=new Map(dense.map((id,i)=>[id,i+1]))
  if(positions.size!==lexical.length||dense.length!==lexical.length||new Set(lexical).size!==lexical.length||
     lexical.some(id=>!positions.has(id)))throw Error('Ranking mismatch')
  return lexical.map((id,i)=>({id,score:1/(61+i)+1/(60+positions.get(id))}))
    .sort((a,b)=>b.score-a.score||a.id-b.id).map(r=>r.id)
}

function build(groups,dense){
  const fused=groups.map(({ranks},n)=>ranks.map((list,i)=>fuseRanking(list,dense[n][i])))
  const {claims,rows}=groups[3]
  const tasks=[]
  for(let start=0;start<16;start+=4){
    const parts=claims.slice(start,start+4).map(({text},j)=>{
      const i=start+j
      const ids=fused[3][i].slice(0,32).sort((a,b)=>a-b)
      return {key:'claim'+(i+1),claim:text,candidates:ids.map(id=>rows[id-1])}
    })
    const qs=Object.fromEntries(parts.map(p=>[p.key,p.claim]))
    const full=request(qs,rows)
    const short=request(qs,[])
    short.messages[1].content=JSON.stringify(parts)
    short.messages[2].content+=' Each claim has its own list of candidates. Choose only among those candidates for that claim.'
    const semantic=structuredClone(short)
    semantic.messages[1].content=JSON.stringify(parts.map((p,j)=>({
      ...p,candidates:dense[3][start+j].slice(0,32).sort((a,b)=>a-b).map(id=>rows[id-1])
    })))
    for(const [arm,body] of Object.entries({full,short,semantic})){
      tasks.push({name:arm+start/4,keys:Object.keys(qs),body})
    }
  }
  const plan={
    source:'BEIR ArguAna',sample:claims.map(r=>r.key),size:rows.length,
    inputs:fingerprint(inputs(groups)),dense:fingerprint(dense),fused:fingerprint(fused),
    selection:'Remove cleaned questions and documents seen in the previous three samples. First 16 remaining international claims by counter-v1 hash. Exclude exact copies. Same four per call and same archive order. Compare full with MiniLM top 32 and top 32 by equal reciprocal rank fusion of BM25 and MiniLM (k=60), then Savant selection.',
    score:'Exact paired ID per claim. Zero for invalid, missing, abstention or output limit. Open labels after all calls. One group of three calls first. Stop on transport failure, unexpected format or any pilot arm without any in-list choice. Never resend.',
    requests:tasks.map(t=>[t.name,fingerprint(t.body)])
  }
  return {plan,tasks,fused,dense}
}

function validRecord(t,row){
  if(!row||row.digest!==fingerprint(t.body)||!row.usage||!(row.usage.input>0)||!(row.usage.output>0))throw Error('Invalid record '+t.name)
  if(row.status==='length'&&!row.answer)return
  if(row.status!=='answered'||!row.answer||Object.keys(row.answer).length!==4||
      !t.keys.every(k=>Number.isSafeInteger(row.answer[k])))throw Error('Invalid answer '+t.name)
}

function checkPilot(study,runs){
  for(const t of study.tasks.slice(0,3)){
    const row=runs[t.name]
    validRecord(t,row)
    if(!t.keys.some((k,i)=>{
      const id=row.answer?.[k]
      return t.name==='full0'?id>=1&&id<=study.plan.size:(t.name==='short0'?study.fused:study.dense)[3][i].slice(0,32).includes(id)
    }))throw Error('Pilot incomplete '+t.name)
  }
}

async function measure(study,pilot){
  if(fingerprint(study.plan)!==lock||fingerprint(read(root+'plan.json'))!==lock)throw Error('Plan changed')
  const runs={}
  const send=async t=>{
    const row=await recordedCall(root+t.name,t.body)
    validRecord(t,row)
    runs[t.name]=row
    console.log(t.name,row.status,row.usage.input,row.usage.output,row.ms)
  }
  if(pilot)await Promise.all(study.tasks.slice(0,3).map(send))
  else for(const t of study.tasks.slice(0,3))runs[t.name]=read(root+t.name+'.json')
  checkPilot(study,runs)
  if(!pilot){
    for(const wave of [study.tasks.slice(3,6),study.tasks.slice(6,9),study.tasks.slice(9)]){
      const results=await Promise.allSettled(wave.map(send))
      for(const r of results)if(r.status==='rejected')throw r.reason
    }
  }
}

const lock='48ec283ba0d705afd2a499801d8798dfb5b21fe41db820cadbc211012849473c'
if(import.meta.main&&['--plan','--pilot','--finish'].includes(action)){
  const study=build(samples(dir),read(file||import.meta.dir+'/docs/fusion-ranks.json'))
  if(action==='--plan'){
    if(fingerprint(study.plan)!==lock)throw Error('Plan drift')
    mkdirSync(root,{recursive:true})
    save('plan',study.plan)
    console.log(fingerprint(study.plan),study.plan.size,study.tasks.map(t=>t.body.messages[1].content.length))
  }else await measure(study,action==='--pilot')
}

function score(dir,groups,dense,study,saved){
  const {plan,tasks,fused}=study
  if(fingerprint(plan)!==lock)throw Error('Plan drift')
  const runs={}
  for(const t of tasks){
    runs[t.name]=saved?saved.runs[t.name]:read(root+t.name+'.json')
    validRecord(t,runs[t.name])
  }
  checkPilot(study,runs)
  const labels=readFileSync(dir+'/qrels/test.tsv','utf8').trim().split(/\r?\n/).slice(1).map(line=>line.split('\t'))
  const ranks=groups.map(({docs,claims,ranks},g)=>claims.map(({key},i)=>{
    const relevant=labels.filter(([q,,s])=>q===key&&Number(s)>0)
    if(relevant.length!==1)throw Error('Missing or ambiguous key')
    const target=docs.findIndex(doc=>doc.key===relevant[0][1])+1||null
    const rank=list=>target===null?null:list.indexOf(target)+1
    return {target,bm25:rank(ranks[i]),semantic:rank(dense[g][i]),hybrid:rank(fused[g][i])}
  }))
  const lists=fused[3].map(ids=>ids.slice(0,32))
  const semanticLists=dense[3].map(ids=>ids.slice(0,32))
  return {plan,runs,ranks,lists,semanticLists}
}

const release=import.meta.dir+'/docs/fusion.json'
const seal='2b26c1c5a2e0adb9c16c3ee9cf0e0df02f9f72f3aed9ea614ef5785e057e1fa0'

export function replayFusion(data=read(release)){
  if(fingerprint(data.plan)!==lock||fingerprint(data)!==seal)throw Error('Changed comparison')
  const {plan,runs,ranks,lists,semanticLists}=data
  const rows=ranks[3].map((row,i)=>{
    const key='claim'+(i+1)
    const pick=arm=>runs[arm+Math.floor(i/4)].answer?.[key]??null
    const full=pick('full'),short=pick('short')
    const inList=lists[i].includes(row.target)
    if(inList!==(row.hybrid!==null&&row.hybrid<=32))throw Error('Inconsistent ranks')
    const meaning=pick('semantic')
    const retained=semanticLists[i].includes(row.target)
    if(retained!==(row.semantic!==null&&row.semantic<=32))throw Error('Inconsistent semantic ranks')
    return {...row,slot:i+1,full,short,inList,meaning,retained,semanticHit:retained&&meaning===row.target,
      fullHit:!!row.target&&full===row.target,
      shortHit:inList&&short===row.target}
  })
  const totals=['full','short','semantic'].map(arm=>{
    const calls=Object.entries(runs).filter(([name])=>name.startsWith(arm)).map(([,r])=>r)
    const sum=k=>calls.reduce((a,b)=>a+b.usage[k],0)
    return {arm,hits:rows.filter(r=>r[arm+'Hit']).length,calls:calls.length,
      input:sum('input'),output:sum('output'),limited:calls.filter(c=>c.status==='length').length}
  })
  return {rows,totals,size:plan.size,prior:ranks.slice(0,3)}
}

if(import.meta.main){
  if(action==='--score'||action==='--verify'){
    const groups=samples(dir)
    const dense=read(file||import.meta.dir+'/docs/fusion-ranks.json')
    const study=build(groups,dense)
    if(action==='--score'){
      const data=score(dir,groups,dense,study)
      save('scored',data)
      console.log(fingerprint(data))
    }else{
      const data=read(release)
      replayFusion(data)
      if(fingerprint(score(dir,groups,dense,study,data))!==seal)throw Error('Cannot reproduce')
      console.log('Verified four samples, rankings, twelve requests and all paired IDs')
    }
  }else if(action==='--inspect'){
    const i=Number(file)-1
    if(!Number.isSafeInteger(i)||i<0||i>=16)throw Error('Choose a claim from 1 to 16')
    const groups=samples(dir)
    const {claims,docs}=groups[3]
    if(fingerprint(inputs(groups))!==read(release).plan.inputs)throw Error('Different text')
    const row=replayFusion().rows[i]
    const ids=[...new Set([row.target,row.full,row.short,row.meaning])].filter(id=>id>0&&docs[id-1])
    console.log(JSON.stringify({claim:claims[i],row,sources:ids.map(id=>({id,...docs[id-1]}))},null,2))
  }else if(!action){
    const {rows,totals}=replayFusion()
    console.table(totals)
    console.table(rows)
  }else if(!['--prepare','--plan','--pilot','--finish'].includes(action))throw Error('Unknown action')
}
