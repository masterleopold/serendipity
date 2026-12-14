import { readFileSync } from 'node:fs'
import { ordered, debateRanking } from './counter-study.mjs'
import { fuseRanking } from './fusion-study.mjs'
import { fingerprint } from './dispatch-study.mjs'
import { payload, challengeTask, spreadTask, matchTask } from './subq.mjs'
import { challengeResults, groupClaims, compareDiscoveries, matchInput, matchIds } from './vault.mjs'

// Rebuild the stopped pilot without registering a second output format in the live app.
const anchoredTask = [
  'Help a reviewer find paired claims and counterarguments without a topic hint. Input has claim groups and a common list of possible replies. Each record is [ID,text].',
  'For each nonempty group pick ONE claim for which you can find a direct rebuttal in the reply list. Match its specific reasoning, example and position. Reject shared vocabulary without disagreement. Never repeat a reply.',
  'In pair1 use group 1, in pair2 group 2 and so on. In claim and reply copy one distinctive consecutive phrase of 18 to 70 characters EXACTLY from each selected text, in its original language and case. Prefer a phrase that shows the disputed point. No IDs, paraphrases or ellipses. Use two empty strings if a group is empty or has no plausible match.',
].join(' ')

const read = file => JSON.parse(readFileSync(file,'utf8'))
const tags = ['culture','sport','digital']
const [action,dir] = process.argv.slice(2)
function collect(dir) {
  const sanitized = (name) => ordered(dir,name,tags).filter(row => row.text.length >= 100 &&
    !/\b(?:weapon|bomb|shoot|kill|terroris|suicid|porn|explosive|firearm|violence|malware|hack|nuclear|drug|virus|bacteria|child abuse|assault|genetic|abortion|attack|munition|pistol|rifle|gun|murder|rape)\w*/i.test(row.text))
  const seen = new Set()
  const unique = ({text}) => !seen.has(text) && seen.add(text)
  const claims = sanitized('queries').filter(unique)
  const replies = sanitized('corpus').filter(unique)
  const input = {questions:claims.map(r=>r.text),documents:replies.map(r=>r.text)}
  return {claims,replies,input}
}
if (import.meta.main && action==='--prepare') {
  const {input} = collect(dir)
  console.error(input.questions.length,input.documents.length,JSON.stringify(input).length)
  process.stdout.write(JSON.stringify([input]))
}

function build(dir,dense,balanced) {
  const {claims,replies,input} = collect(dir)
  const rows = replies.map(({text},i)=>({id:i+1,text}))
  const bm25 = debateRanking(rows,input.questions)
  const hybrid = bm25.map((list,i)=>fuseRanking(list,dense[i]))
  const tasks = ['full','keyword','hybrid'].map(name=>{
    const ranked = name==='keyword'?bm25:hybrid
    const keep = new Set(ranked.map(list=>list[0]))
    const parts = {
      claims:claims.map(({text},i)=>[i+1,text]),
      replies:rows.filter(r=>name==='full'||keep.has(r.id)).map(r=>[r.id,r.text]),
    }
    const input=balanced ? {groups:groupClaims(parts.claims),replies:parts.replies} : parts
    const body = payload(balanced?anchoredTask:challengeTask,JSON.stringify(input),'challenges')
    if (balanced) {
      const format=body.response_format.json_schema
      format.schema=structuredClone(format.schema)
      for (const slot of Object.values(format.schema.properties)) {
        slot.properties={claim:{type:'string'},reply:{type:'string'}}
      }
    }
    body.max_tokens=16000
    return {name,body,ids:parts.replies.map(r=>r[0])}
  })
  const plan = {
    archive:fingerprint({claims,replies}), dense:fingerprint(dense), size:[claims.length,replies.length],
    selection:balanced?'BEIR ArguAna culture, sport and digital. Remove duplicate text, short and filtered records. All claims and either every candidate or the pooled first hits per claim in archive order. One nomination per fifth in claim order. Unique literal phrases of 18 to 70 UTF-16 units within the group and supplied reply pool. Reject repeated replies. No retries. Stop after no valid full pair.':
     'BEIR ArguAna culture, sport and digital. Remove duplicate text, short and filtered records. All claims and either every candidate or the pooled first hits per claim in archive order. Five disjoint nominations per input. No retries. Stop after no valid full pair.',
    scoring:'Original positive test pairs among first five, no repeated IDs on either side. Missing or malformed slots score zero. Open labels after calls. Report search positions and the number of reference pairs retained. Previous studies used documents from these topics.',
    requests:tasks.map(t=>[t.name,t.ids.length,fingerprint(t.body)]),
  }
  return {plan,claims,replies,tasks,bm25,hybrid,dense}
}
const lock='14e037c48c95851583436707e909d35824dd07570230e79176c0988f89c05c7c'
const balancedLock='aa873bba0f22ead4c532201b97051abb0591f48d5d958a15d0f33964e0d8d731'

const stored=import.meta.dir+'/docs/inbox.json'
function checkFirst(first,study) {
  const initial=study.tasks.map(({name,ids,body})=>{
    const legacy=payload(first.instruction,body.messages[1].content,'challenges')
    legacy.response_format.json_schema.schema=first.schema
    legacy.max_tokens=16000
    return [name,ids.length,fingerprint(legacy)]
  })
  if(fingerprint({...study.plan,requests:initial})!==fingerprint(first.plan)||
      fingerprint(first.plan)!=='aafa068425dc567c15f32b40b0b31ea63f4f1f3e215f67b14b5cd9dd2aed39b1'||
      first.run.digest!==initial[0][2] || first.run.answer?.pairs?.length!==0)throw Error('Changed pilot')
}
function score(dir,study,answers,balanced) {
  const {plan,bm25,dense,hybrid,tasks,claims,replies}=study
  if(fingerprint(plan)!==(balanced?balancedLock:lock)) throw Error('Changed sample')
  if (balanced) {
    const run=answers.full
    if (run.digest!==plan.requests[0][2] || run.status!=='length' || run.usage.output!==16000 || run.answer ||
        Object.keys(answers).length!==1)throw Error('Changed passage trial or stop rule')
    return [{name:'full',status:run.status}]
  }
  const selections=tasks.map(({name,ids,body})=>{
    const run=answers[name]
    if(run?.digest!==fingerprint(body)||!run.usage?.input||!run.usage.output)throw Error('Missing run '+name)
    if(run.status==='length'&&!run.answer)return []
    if(run.status!=='answered')throw Error('Unexpected status')
    return challengeResults(run.answer,claims.length,ids).pairs
  })
  if(!selections[0].length)throw Error('Pilot incomplete')
  const truth=references(dir,claims,replies)
  return tasks.map(({name,ids},i)=>{
    const picks=selections[i].map(({claim,reply})=>{
      const k=claim-1
      const rank=list=>list[k].indexOf(reply)+1
      return {claim,reply,first:bm25[k][0],reference:truth[k],referenceRank:bm25[k].indexOf(truth[k])+1,source:claims[k].key,matched:reply===truth[k],keyword:rank(bm25),semantic:rank(dense),hybrid:rank(hybrid)}
    })
    return {name,available:truth.filter(id=>ids.includes(id)).length,matched:picks.filter(p=>p.matched).length,picks}
  })
}


export function replayInbox(data=read(stored),source,embedding) {
  if(fingerprint(data)!=='7fd37c47cdae48fb0233d00b75287550186d52255685fca95ab11e65cb42ca48')throw Error('Changed nomination recording')
  return data.variants.map(({plan,answers,scores},index)=>{
    if (source) {
      const balanced=index===1
      const study=build(source,embedding||data.dense,balanced)
      if(!balanced)checkFirst(data.first,study)
      if(fingerprint(plan)!==fingerprint(study.plan) ||
          fingerprint(score(source,study,answers,balanced))!==fingerprint(scores))throw Error('Changed outcomes')
    }
    return {method:index?'passages':'ids',scores}
  })
}
function references(dir,claims,replies) {
  const labels=readFileSync(dir+'/qrels/test.tsv','utf8').trim().split(/\r?\n/).slice(1).map(line=>line.split('\t'))
  return claims.map(q=>{
    const keys=labels.filter(([key,,v])=>key===q.key&&Number(v)>0)
    if(keys.length!==1)throw Error('Ambiguous reference')
    return replies.findIndex(d=>d.key===keys[0][1])+1
  })
}

function positionTrials(study) {
  const {claims,replies,hybrid}=study
  const keep=new Set(hybrid.map(list=>list[0]))
  const ranked=replies.map(({text},i)=>[i+1,text])
  const orders=[claims.map((_,i)=>i),claims.map((_,i)=>claims.length-i-1),claims.map((_,i)=>(i+43)%claims.length)]
  const trials=orders.flatMap((order,i)=>{
    const rows=order.map((id,k)=>[k+1,claims[id].text])
    return ['original','spread','shortlist'].map(mode=>{
      const restricted=mode==='shortlist'
      const choices=restricted?ranked.filter(([id])=>keep.has(id)):ranked
      const source=mode==='original'?{claims:rows,replies:choices}:{groups:groupClaims(rows),replies:choices}
      const body=payload(mode==='original'?challengeTask:spreadTask,JSON.stringify(source),'challenges')
      body.max_tokens=16000
      return {mode,index:i,order,body,ids:choices.map(([id])=>id)}
    })
  })
  const plan={
    archive:study.plan.archive,
    design:'Original, reversed and left rotated by 43. Renumber claims in presentation order. Hold replies and IDs fixed. Reuse the original full result. Same Savant model, budget and slots. Shortlist is pooled first hits from hybrid retrieval.',
    scoring:'Up to five distinct pairs per call. Spread and shortlist require one claim per matching fifth. Invalid or empty slots count zero. Map claims back before scoring. Report distinct pairings, positions, original matches and repeat matches. Previously scored archive.',
    stop:'First spread call must have at least three valid pairs. No automatic resends.',
    requests:trials.map(t=>[t.index,t.mode,t.ids.length,fingerprint(t.body)])
  }
  return {trials,plan}
}

function positionPicks(trial,run) {
  const {order,mode,ids}=trial
  if(run.status==='length')return []
  if(run.status!=='answered'||!run.answer)throw Error('Missing response')
  return challengeResults(run.answer,order.length,ids,mode!=='original').pairs.map(({claim,reply})=>({position:claim,claim:order[claim-1]+1,reply}))
}

const orderLock='ab5655bd430e3863c7d62834080e3aba5504ddebe73f2487f26f8adc003642d3'

function orderOutcomes(study,dir,additional,control) {
  const {plan,trials}=positionTrials(study)
  if(fingerprint(plan)!==orderLock)throw Error('Changed order experiment')
  const runs=[control,...additional]
  if(![2,9].includes(runs.length))throw Error('Incomplete order experiment')
  const refs=references(dir,study.claims,study.replies)
  const rows=runs.map((run,i)=>{
    const trial=trials[i]
    if (run.digest!==plan.requests[i][3] || !run.usage?.input || !run.usage.output)
      throw Error('Changed run')
    const picks=positionPicks(trial,run).map(p=>{
      const key=p.claim-1
      const rank=list=>list[key].indexOf(p.reply)+1
      return {...p,matched:refs[key]===p.reply,keyword:rank(study.bm25),semantic:rank(study.dense),hybrid:rank(study.hybrid)}
    })
    const fifths=new Set(picks.map(p=>Math.floor((p.position-1)*5/refs.length)))
    return {mode:trial.mode,index:trial.index,picks,fifths:fifths.size,matched:picks.filter(p=>p.matched).length}
  })
  if((rows[1].picks.length<3)!==(rows.length===2))throw Error('Changed stop rule')
  return rows
}

export function orderMetrics(rows) {
  const sum=(list,f)=>list.reduce((n,item)=>n+f(item),0)
  return [...new Set(rows.map(row=>row.mode))].map(mode=>{
    const slice=rows.filter(r=>r.mode===mode)
    const correct=slice.flatMap(r=>r.picks.filter(p=>p.matched))
    const ids=new Set(correct.map(p=>p.claim))
    return {
      mode,slots:slice.length*5,fifths:sum(slice,r=>r.fifths),
      valid:sum(slice,r=>r.picks.length),matches:correct.length,unique:ids.size,
      repeated:[...ids].filter(id=>correct.filter(p=>p.claim===id).length>=2).length,
      outsideTopEight:new Set(correct.filter(p=>p.hybrid>8).map(p=>p.claim)).size,
    }
  })
}
// A reply can enter the shared pool through another claim. Its own rank alone
// cannot tell us whether the model could have selected it from that pool.
export function searchReach(ranks,truth,rows,depths=[1,2,4,8,16,32,64]){
  const available=truth.filter(Boolean)
  const selected=[...new Set(rows.filter(r=>r.mode==='spread').flatMap(r=>r.picks.filter(p=>p.matched).map(p=>p.reply)))]
  return depths.map(depth=>{
    const hits=ranks.map(r=>r.slice(0,depth))
    const pool=new Set(hits.flat())
    return {
      depth,candidates:pool.size,possible:available.length,
      direct:truth.filter((id,i)=>id&&hits[i].includes(id)).length,
      pooled:available.filter(id=>pool.has(id)).length,
      selected:selected.length,unavailable:selected.filter(id=>!pool.has(id)).length,
    }
  })
}

const ordersFile=import.meta.dir+'/docs/claim-order.json'
export function replayOrders(recording=read(ordersFile),source,embedding) {
  if(fingerprint(recording)!=='ca6c9414741cc2c64aa94451ad13e62da48060acaeda74555885d1fd1cd561b3' || fingerprint(recording.plan)!==orderLock)
    throw Error('Changed presentation order recording')
  const {rows,files,coverage}=recording
  if(source){
    const data=read(stored)
    replayInbox(data)
    const study=build(source,embedding||data.dense,false)
    const rebuilt=orderOutcomes(study,source,files,data.variants[0].answers.full)
    if(fingerprint(rebuilt)!==fingerprint(rows))throw Error('Changed order outcomes')
    const counts=searchReach(study.hybrid,references(source,study.claims,study.replies),rebuilt)
    if(fingerprint(counts)!==fingerprint(coverage))throw Error('Changed retrieval counts')
  }
  return {rows,metrics:orderMetrics(rows),coverage}
}

function deltaTrials(study) {
  const {trials,plan}=positionTrials(study)
  if(fingerprint(plan)!==orderLock)throw Error('Expected the original comparison')
  const kept=new Set(study.hybrid.flatMap(list=>list.slice(0,2)))
  const tasks=trials.filter(t=>t.mode==='spread').flatMap(full=>{
    const short=trials.find(t=>t.index===full.index&&t.mode==='shortlist')
    const body=structuredClone(full.body)
    const input=JSON.parse(body.messages[1].content)
    input.replies=input.replies.filter(([id])=>kept.has(id))
    body.messages[1].content=JSON.stringify(input)
    return [{...full,mode:'wide',body,ids:input.replies.map(([id])=>id)},short,full]
  })
  return {tasks,plan:{
    prior:orderLock,
    design:'Same previously scored 129 claims. Add pooled top two hybrid hits in archive order. Repeat pooled top one and full under identical conditions for each order. All use one nomination per fifth.',
    scoring:'Five slots per run. Compare distinct original pairs, overlap, variation between repeats and omissions from the shared pools. Invalid slots and length failures score zero. No replacement calls.',
    stop:'Start with wide in original order. Stop with fewer than three valid slots in that pilot. Stop on transport error.',
    requests:tasks.map(t=>[t.index,t.mode,t.ids.length,fingerprint(t.body)]),
  }}
}

const deltaLock='eb4f72fff601a99be80ea808c0c03cdc8c939bdbc85efa0308916b54410f9ff0'
const deltaFile=import.meta.dir+'/docs/discovery-delta.json'

function deltaOutcomes(study,source,files) {
  const {tasks,plan}=deltaTrials(study)
  if(fingerprint(plan)!==deltaLock || files.length!==tasks.length)throw Error('Changed discovery comparison')
  const truth=references(source,study.claims,study.replies)
  const rows=tasks.map((task,i)=>{
    const run=files[i]
    if(run.digest!==plan.requests[i][3]||!(run.ms>0&&run.usage?.input>0&&run.usage.output>0&&run.usage.output<=task.body.max_tokens)||
      (run.status==='length'&&(run.usage.output!==task.body.max_tokens||run.answer)))throw Error('Invalid comparison receipt')
    const picks=positionPicks(task,run)
    if(!i&&picks.length<3)throw Error('Pilot stop rule')
    return {mode:task.mode,index:task.index,picks:picks.filter(p=>truth[p.claim-1]===p.reply).map(p=>[p.claim,p.reply])}
  })
  return {plan,files,rows,pools:{shortlist:tasks[1].ids,wide:tasks[0].ids}}
}

export function replayDelta(data=read(deltaFile),source,embedding) {
  if(fingerprint(data.plan)!==deltaLock||fingerprint(data)!=='9c30884a897dcbb17e28850e2af55851c0d046f7ffeaf60300a2a56671f211c7')throw Error('Changed discovery recording')
  if(source) {
    const study=build(source,embedding||read(stored).dense,false)
    if(fingerprint(data)!==fingerprint(deltaOutcomes(study,source,data.files)))throw Error('Changed discovery outcomes')
  }
  const prior=read(ordersFile)
  const rows=replayOrders(prior).rows.flatMap((r,i)=>r.mode==='original'?[]:[{
    key:r.mode==='spread'?'full':'short',index:r.index,
    picks:r.picks.filter(p=>p.matched).map(p=>[p.claim,p.reply]),
    usage:prior.files[i-1].usage,
  }])
  data.rows.forEach((r,i)=>rows.push({
    key:{wide:'wide',spread:'fullAgain',shortlist:'shortAgain'}[r.mode],
    index:r.index,picks:r.picks,usage:data.files[i].usage,
  }))
  const comparisons=[['full','short'],['full','wide'],['fullAgain','wide'],['fullAgain','shortAgain'],
    ['full','fullAgain'],['short','shortAgain'],['wide','short']]
  return comparisons.map(([a,b])=>{
    const pool=b==='fullAgain'?null:new Set(b==='wide'?data.pools.wide:data.pools.shortlist)
    const orders=[-1,0,1,2].map(index=>{
      const selected=key=>rows.filter(r=>r.key===key&&(index===-1||r.index===index))
      const usage=key=>selected(key).reduce((sum,row)=>sum+row.usage.input,0)
      return {...compareDiscoveries(selected(a),selected(b),pool),tokens:[usage(a),usage(b)]}
    })
    return {a,b,orders}
  })
}

function mirrorPlan(study) {
  if(fingerprint(study.plan)!==lock)throw Error('Changed review archive')
  const groups=replayOrders().rows.filter(r=>r.mode!=='original')
  const all=items=>items.map((_,i)=>i+1)
  const text=(items,ids)=>ids.map(id=>items[id-1].text)
  const tasks=groups.flatMap(({picks},group)=>{
    const claimIds=picks.map(p=>p.claim), replyIds=picks.map(p=>p.reply)
    const hits=new Set(claimIds.flatMap(id=>study.hybrid[id-1].slice(0,8)))
    return ['forward','reverse','search'].map(mode=>{
      const reverse=mode==='reverse'
      const ids=reverse?all(study.claims):all(study.replies).filter(id=>mode==='forward'||hits.has(id))
      const corpus=matchInput({reverse,claims:text(study.claims,reverse?ids:claimIds),replies:text(study.replies,reverse?replyIds:ids)})
      const body=payload(matchTask(reverse),corpus,'counterpart')
      body.max_tokens=16000
      return {group,mode,ids,body,count:picks.length}
    })
  })
  const plan={
    prior:orderLock,
    design:'Retrospective on all valid nominations in the first grouped full and hybrid trials in each order. Keep duplicates across calls. No filtering by correctness. Only the query side of a nomination is fixed. All candidates renumbered in archive order. Rank labels and paired IDs withheld.',
    controls:'For each group supply all replies, all claims in reverse, or the union of eight hybrid hits per fixed claim. One fresh call per condition. No previous answer or history.',
    score:'Exact stored pair on both directions for reciprocal agreement. Report historical matches separately. Wrong and absent answers are misses. Stratify by nomination source, including invalid historical pairings.',
    stop:'Run first full-group forward call. Stop if fewer than three in-range positive IDs. Stop on transport errors or malformed IDs. No retries.',
    requests:tasks.map(t=>[t.group,t.mode,t.ids.length,fingerprint(t.body)]),
  }
  return {groups,tasks,plan}
}

const mirrorLock='5784aecd1130628701597ee40343bb9f1a7ce8cbbb75b06f62e70b388089f28a'
const mirrorFile=import.meta.dir+'/docs/reciprocal.json'

function mirrorResults(study,source,files) {
  const {tasks,groups,plan}=mirrorPlan(study)
  if(fingerprint(plan)!==mirrorLock || files.length!==tasks.length)throw Error('Changed matching plan')
  const picks=tasks.map(({body,count,ids},i)=>{
    const run=files[i]
    if(run.digest!==fingerprint(body)||!(run.ms>0&&run.usage?.input>0&&run.usage.output>0&&run.usage.output<=body.max_tokens))
      throw Error('Invalid matching receipt')
    if(i&&run.status==='length'&&!run.answer&&run.usage.output===body.max_tokens)return Array(count).fill(null)
    if(run.status!=='answered')throw Error('Missing matching response')
    const chosen=matchIds(run.answer,count,ids.length)
    if(!i&&chosen.filter(Boolean).length<3)throw Error('Pilot stop rule')
    return chosen.map(id=>id===0?0:ids[id-1])
  })
  const truth=references(source,study.claims,study.replies)
  const rows=groups.flatMap(({mode,index,picks:prior},g)=>prior.map(({claim,reply},k)=>{
    const [forward,reverse,search]=picks.slice(g*3,g*3+3).map(ids=>ids[k])
    const target=truth[claim-1]
    const available=target>0&&tasks[g*3+2].ids.includes(target)
    return {mode,index,claim,reply,target,available,forward,reverse,search}
  }))
  return {plan,rows,files}
}

export function matchSummary(rows) {
  const count=test=>rows.filter(test).length
  const both=r=>r.forward===r.reply&&r.reverse===r.claim
  return {
    total:rows.length,distinct:new Set(rows.map(r=>r.claim+'/'+r.reply)).size,
    original:count(r=>r.reply===r.target),
    forward:count(r=>r.forward===r.reply),reverse:count(r=>r.reverse===r.claim),
    both:count(both),confirmed:count(r=>both(r)&&r.reply===r.target),
    fullHits:count(r=>r.target>0&&r.forward===r.target),
    searchHits:count(r=>r.target>0&&r.search===r.target),
    available:count(r=>r.available),
  }
}

export function replayMirror(data=read(mirrorFile),source,embedding) {
  if(fingerprint(data.plan)!==mirrorLock||fingerprint(data)!=='412171e54b355c2da30b19fee184b4b1cb391c7f03c4c50c5d9de2ac9193c1bc')throw Error('Changed matching recording')
  if(source){
    replayOrders(undefined,source,embedding)
    const study=build(source,embedding||read(stored).dense,false)
    if(fingerprint(mirrorResults(study,source,data.files))!==fingerprint(data))throw Error('Changed matching results')
  }
  return ['spread','shortlist'].map(mode=>{
    const rows=data.rows.filter(r=>r.mode===mode)
    return {mode,rows,summary:matchSummary(rows)}
  })
}

if(import.meta.main && (!action||action==='--verify')){
  if(action==='--verify'&&!dir)throw Error('Provide the extracted ArguAna directory')
  const ranks=process.argv[4]?read(process.argv[4])[0]:null
  const nominations=replayInbox(undefined,dir,ranks)
  const orders=replayOrders(undefined,dir,ranks)
  console.log(JSON.stringify({nominations,orders,delta:replayDelta(undefined,dir,ranks),mirror:replayMirror(undefined,dir,ranks)}))
}

if(import.meta.main && action==='--inspect'){
  const claim=Number(process.argv[4])
  const data=read(stored)
  const study=build(dir,data.dense,false)
  if(fingerprint(study.plan)!==lock)throw Error('Changed archive')
  const {rows}=replayOrders()
  const picks=rows.flatMap(row=>row.picks.filter(p=>p.claim===claim).map(p=>({
    mode:row.mode,order:row.index,position:p.position,reply:p.reply,matched:p.matched,
  })))
  const delta=read(deltaFile)
  replayDelta(delta)
  for(const row of delta.rows)for(const [id,reply] of row.picks)if(id===claim)
    picks.push({mode:row.mode+' (follow-up match)',order:row.index,reply,matched:true})
  if(!picks.length)throw Error('Give a nominated claim number in the original order.')
  const reference=references(dir,study.claims,study.replies)[claim-1]
  const checks=replayMirror().flatMap(g=>g.rows.filter(r=>r.claim===claim))
  const ids=new Set([...checks.flatMap(r=>[r.forward,r.search]),...picks.map(p=>p.reply),study.hybrid[claim-1][0],reference].filter(Boolean))
  const record=({key,text})=>({key,text})
  const replies=[...ids].map(id=>({
    id,rank:study.hybrid[claim-1].indexOf(id)+1,...record(study.replies[id-1]),
  }))
  console.log(JSON.stringify({claim:record(study.claims[claim-1]),picks,checks:checks.map(row=>({...row,reverseClaim:row.reverse?record(study.claims[row.reverse-1]):null})),reference:reference||null,replies},null,2))
}
