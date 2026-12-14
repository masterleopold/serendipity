import {publicInputs} from './public-coverage.mjs'
import {compareInput,omissionStudy} from './vault.mjs'
import {jointTask,payload as jointPayload} from './subq.mjs'
import {hashPacket} from './integrity-study.mjs'

export const methods=['keyword','tfidf','bm25','rerank','lsa','hybrid','related','iterative','map-reduce']
export async function measureDiscovery(){
  const {sets,corpora}=await publicInputs()
  const results=[]
  for(const [i,set] of sets.entries()){
    for(const {query} of set.runs){
      const rows=methods.map(method=>{
        const paths=[...new Set(compareInput(corpora[i],query,method).map(n=>n.path))].slice(0,8)
        return {method,paths,hits:set.targets.filter(t=>paths.includes(t)).length}
      })
      results.push({archive:['PowerToys','Patents','Papers'][i],size:set.size,digest:set.digest,targets:set.targets,query,rows})
    }
  }
  return results
}
if(import.meta.main && !process.argv.includes('--rank-releases')){
  const results=await measureDiscovery()
  await Bun.write(import.meta.dir+'/docs/discovery-comparison.json',JSON.stringify(results,null,2)+'\n')
  for(const method of methods)console.log(method,results.reduce((sum,r)=>sum+r.rows.find(x=>x.method===method).hits,0),results.reduce((sum,r)=>sum+r.targets.length,0))
}

export async function atlasData(){
  const {verifyRows,fixture,groups,matchedReplay}=await import('./linkage-study.mjs')
  const saved=await Bun.file(import.meta.dir+'/docs/linkage-runs.json').json()
  verifyRows(saved)
  const run=saved.rows.find(r=>r.size===17550 && r.condition==='full')
  const notes=fixture(run.size).map(r=>({...r,path:String(r.index)}))
  const queries=['返却箱 結露 バーコード','地下展示 音声案内','劇場 手荷物 受け渡し']
  const stories=run.data.ideas.map((idea,i)=>{
    if (!idea.excerpts.every(e=>notes[e.index].text.includes(e.quote))) throw Error('Citation mismatch')
    const group=groups.find(g=>g.every(quote=>idea.excerpts.some(e=>e.quote===quote)))
    if (!group || group.some((quote,j)=>quote!==idea.excerpts[j].quote)) throw Error('Unexpected source order')
    const query=queries[i]
    const retained={}
    for(const method of methods){
      const input=compareInput(notes,query,method).slice(0,8)
      retained[method]=idea.excerpts.map(e=>input.some(n=>n.path===String(e.index)&&n.text.includes(e.quote)))
    }
    return {...idea,query,retained}
  })
  const blind=Object.fromEntries(methods.map(method=>{
    const selected=compareInput(notes,'異分野をつなぐ意外で検証可能な改善仮説',method).slice(0,8)
    return [method,stories.map(story=>story.excerpts.map(e=>selected.some(n=>n.path===String(e.index)&&n.text.includes(e.quote))))]
  }))
  const {rareLines}=await import('./decision-study.mjs')
  const audit=[notes,distractors(notes)].map(input=>retrievalAudit(input,stories,rareLines))
  const noisy=await noisyReplay(await Bun.file(import.meta.dir+'/docs/discovery-noise.json').json())
  const shortlist=await balancedReplay(await Bun.file(import.meta.dir+"/docs/discovery-shortlist.json").json(),true)
  const placements=await balancedReplay(await Bun.file(import.meta.dir+'/docs/discovery-balanced.json').json())
  const matched=await matchedReplay(await Bun.file(import.meta.dir+'/docs/discovery-matched.json').json())
  return {shortlist,matched,placements,balanced:balancedStudy(groups),noisy,audit,blind,runs:saved.rows,decisions:await decisionReplay(),stories,tokens:run.tokens,size:run.size,ms:run.ms,calls:run.calls}
}

export async function decisionReplay() {
  const {evaluateDecision,variants} = await import('./decision-study.mjs')
  const saved=await Bun.file(import.meta.dir+'/docs/decision-runs.json').json()
  return variants.map(method=>{
    const row=saved.find(r=>r.method===method)
    if (!row) throw Error('Missing decision: '+method)
    const models=[{model:'Savant 1.4',...row},...(row.peers||[])].map(r=>{
      if (r.hash!==row.hash) throw Error('Input mismatch: '+method)
      const score=evaluateDecision(method,r.data)
      if (score.verified!==r.score.verified || score.correct!==r.score.correct) throw Error('Decision mismatch: '+method)
      return {model:r.model,score,...r.data}
    })
    return {method,models,hash:row.hash}
  })
}

// A repeated ledger is unusually easy to compress. Keep the same facts and
// positions while giving every unrelated record a distinct, plausible detail.
export function distractors(notes) {
  const topics=['貸出履歴','音声案内','展示の照明','劇場の受付','倉庫の検品','返却箱の清掃','観光列車の座席','手荷物の管理']
  const actions=['申請を保留した','担当者を変更した','記録を照合した','案内を修正した','次回の確認を予定した']
  return notes.map((n,i)=>{
    const code=i.toString(26).padStart(5,'0').split('').map(d=>String.fromCharCode(65+parseInt(d,26))).join('')
    const line=topics[i%topics.length]+'について、支店'+code+'で'+actions[Math.floor(i/topics.length)%actions.length]+'。'
    return {...n,text:n.text+'\n'+line}
  })
}

export function retrievalAudit(notes,stories,rareLines) {
  const measure=input=>{
    const rows=new Map()
    for(const n of input) {
      if(!rows.has(n.path))rows.set(n.path,new Set())
      for(const line of n.text.split('\n'))rows.get(n.path).add(line)
    }
    const counts=stories.map(s=>s.excerpts.filter(e=>rows.get(String(e.index))?.has(e.quote)).length)
    return {documents:rows.size,characters:input.reduce((n,r)=>n+r.text.length,0),
      hits:counts.reduce((a,b)=>a+b,0),complete:counts.filter(n=>n===3).length}
  }
  const rare=rareLines(notes)
  return {all:measure(notes),rare:measure(rare),limited:measure(rare.slice(0,9))}
}

export async function noisyReplay(rows) {
  const {fixture,score,task,restoreRecords,selectTask}=await import('./linkage-study.mjs')
  const {createHash}=await import('node:crypto')
  const notes=distractors(fixture(5400))
  if(![1,5].includes(rows.length)) throw Error('Unexpected trial size')
  function check(i,name,input,instruction=task,stage='linkage'){
    const r=rows[i]
    const digest=createHash('sha256').update(instruction+JSON.stringify(input)+stage).digest('hex')
    if(r.name!==name || r.digest!==digest || ![r.input,r.cached,r.output,r.ms].every(n=>Number.isSafeInteger(n)&&n>=0) || r.cached>r.input)
      throw Error('Trial mismatch: '+name)
    return r.answer
  }
  function result(name,input,data,calls){
    const sum=key=>calls.reduce((n,r)=>n+r[key],0)
    return {name,documents:input.length,calls:calls.length,ms:sum('ms'),input:sum('input'),cached:sum('cached'),output:sum('output'),
      score:score(input,data),data}
  }
  const full=result('One request',notes,check(0,'full',notes),rows.slice(0,1))
  if(rows.length===1)return [full]
  const parts=[0,1,2].map(i=>{
    const part=notes.slice(i*1800,(i+1)*1800)
    const answer=check(i+1,'selection-'+i,part,selectTask,'selectRecords')
    if(!Array.isArray(answer.indices)||new Set(answer.indices).size!==answer.indices.length||answer.indices.length>3 || answer.indices.some(id=>!part.some(n=>n.index===id)))throw Error('Invalid partition IDs')
    return answer
  })
  const kept=restoreRecords(notes,parts)
  const merged=result('Restore selected records',kept,check(4,'merge',kept),rows.slice(1))
  merged.partitions=parts.map(({indices})=>indices.map(index=>({index,lines:notes[index].text.split('\n')})))
  return [full,merged]
}

export function replayBudget(partitions,stories,limit){
  if(!Number.isInteger(limit)||limit<1||limit>3)throw Error('Invalid retention limit')
  return stories.map(({excerpts})=>excerpts.map(({quote})=>{
    for(const [part,records] of partitions.entries()){
      const rank=records.findIndex(r=>r.lines.includes(quote))
      if(rank>=0)return {part:part+1,rank:rank+1,index:records[rank].index,kept:rank<limit}
    }
    return {kept:false}
  }))
}

// Assign facts after building the ledger so shelf numbers cannot reveal the original positions.
export function balancedArchive(groups, seed) {
  const facts = groups.flat()
  const positions = Array.from({length:5400}, (_,i)=>i)
  let state = seed
  for (let i = positions.length-1; i > 0; i--) {
    state = (Math.imul(state,1664525)+1013904223) >>> 0
    const j = Math.floor(state / 4294967296 * (i+1))
    ;[positions[i],positions[j]] = [positions[j],positions[i]]
  }
  const notes = []
  for (const [slot,index] of positions.entries()) {
    const fact = facts[slot % facts.length]
    const topic = ['返却箱','図書館','地下展示','音声案内','手荷物','劇場'][index%6]
    const digits = fact.match(/[0-9A-Z]/g)?.length || 0
    const code = index.toString(26).padStart(4,'0').split('').map(c=>String.fromCharCode(0x30a2+parseInt(c,26))).join('')
    const prefix = topic+'の管理台帳で、支店'+code+'の'
    const suffix = '記録を確認した。'
    const width = fact.length-prefix.length-suffix.length-digits
    const time = ['','','前月','先月分','前年度分','前四半期分','前年度上期分','前年度第１期分','前年度第１四半期','前年度第１四半期分']
    const subject = ['点検','棚卸し','備品管理','備品貸出簿','備品管理台帳','備品貸出の受付','備品貸出の受付簿','備品貸出申請の受付']
    const period = width===3 ? 0 : Math.min(9,width-2)
    const marker = time[period]+subject[width-period-2]
    const line = slot<9 ? fact : prefix+marker+String(index).padStart(4,'0').slice(0,digits)+suffix
    const ledger = Array.from({length:10},(_,j)=>
      'Depot '+String((index*71+j)%997).padStart(3,'0')+' ledger '+j+' shelf '+String(index).padStart(4,'0')+
      ' holds '+String((index+j)%97).padStart(2,'0')+' archived items for inventory.')
    notes[index] = {index,text:[...ledger,line].join('\n')}
  }
  return notes
}

export function balancedStudy(groups) {
  const queries = ['返却箱 結露 バーコード','劇場 手荷物 受け渡し','地下展示 音声案内']
  return [17,43,101].map(seed=>{
    const notes = balancedArchive(groups,seed).map(n=>({...n,path:String(n.index)}))
    const count = (input,group)=>group.filter(line=>input.some(n=>n.text.split('\n').includes(line))).length
    const rows = methods.map(method=>{
      const blind = compareInput(notes,'異分野をつなぐ意外で検証可能な改善仮説',method).slice(0,8)
      const open = groups.map(g=>count(blind,g))
      const hinted = groups.map((g,i)=>count(compareInput(notes,queries[i],method).slice(0,8),g))
      return {method,open,hinted}
    })
    return {seed,rows}
  })
}

export async function balancedReplay(rows, useShortlist=false) {
  const {groups,task,score,completeGroups} = await import('./linkage-study.mjs')
  const {createHash} = await import('node:crypto')
  if (!rows.length || rows.length>3) throw Error('Unexpected placement trial size')
  let proceed = true
  const runs = rows.map((row,i)=>{
    if (!proceed || row.name !== [17,43,101][i]) throw Error('Unexpected placement trial order')
    const archive = balancedArchive(groups,row.name)
    const notes = useShortlist ? unusualRecords(archive) : archive
    if (![row.input,row.cached,row.output,row.ms].every(n=>Number.isSafeInteger(n) && n>=0) || row.cached>row.input) throw Error("Invalid placement usage")
    const digest = createHash('sha256').update(task+JSON.stringify(notes)+'linkage').digest('hex')
    if (row.digest !== digest) throw Error('Placement digest mismatch')
    const result = score(notes,row.answer)
    proceed = completeGroups(result)
    return {...row,result,cost:(row.input*.1-row.cached*.09+row.output*.5)/1e6}
  })
  if (useShortlist && rows.length<3 && proceed) throw Error("Missing shortlist trials")
  return runs
}

export function validateForward({sources,runs,reduced,ranking,joint},archive) {
  if (sources.length!==100 || runs.length!==2 || new Set(sources.map(n=>n.tag)).size!==100 ||
      sources.some((n,i)=>n.index!==i || !/^v[0-9.]+$/.test(n.tag) || !Number.isFinite(Date.parse(n.date)) ||
        (i && n.date<sources[i-1].date)) || sources[79].date>=sources[80].date)
    throw Error('Invalid chronological split')
  if(reduced.task!==runs[0].task || !reduced.answer.claim.trim() || reduced.answer.excerpts.length!==3 ||
    new Set(reduced.answer.excerpts.map(e=>e.index)).size!==3 ||
    reduced.answer.excerpts.some(e=>!ranking.slice(0,12).includes(e.index) || !e.quote.trim()))
    throw Error("Invalid reduced PowerToys run")
  for(const [i,{answer}] of runs.entries()){
    if(!answer.claim.trim() || (!i && new Set(answer.excerpts.map(e=>e.index)).size!==3)) throw Error('Incomplete claim')
    for(const {index,quote} of answer.excerpts){
      if(!Number.isInteger(index)||!sources[index]|| (index>=80)!==Boolean(i) || !quote.trim() ||
        (archive && !archive[index].text.includes(quote))) throw Error('Invalid evidence for period')
    }
  }
  const citations=runs[0].answer.excerpts.map(({index,quote})=>({path:sources[index].tag,quote,sign:'+'}))
  const study=omissionStudy(joint.profile,joint.claim,citations)
  if(joint.runs.length!==3)throw Error('Missing omission study')
  for(const [i,{omit,answer,digest,usage}] of joint.runs.entries()){
    if(omit!==[0,2,3][i]||!Number.isSafeInteger(usage.input)||usage.input<1||
      hashPacket(jointPayload(jointTask,JSON.stringify(study.sample(omit).pair),'joint'))!==digest)
      throw Error('PowerToys omission input mismatch')
    study.record(omit,answer)
    if(study.results.get(omit).status!==answer.status)throw Error('PowerToys omission verdict mismatch')
  }
}

export function checkLater(excerpts, later) {
  return excerpts.map(({index,quote})=>{
    const hits=later.filter(n=>quote.trim() && n.text.includes(quote))
    if(hits.some(n=>n.index===index)) return {index,quote,status:'Exact'}
    if(hits.length===1) return {index:hits[0].index,quote,status:'Source corrected',originalIndex:index}
    const pr=quote.match(/\[#(\d+)\]/)?.[1]
    if(pr){
      const anchor='[#'+pr+'](https://github.com/microsoft/PowerToys/pull/'+pr+')'
      const lines=later.flatMap(n=>n.text.split(/\r?\n/).filter(l=>l.includes(anchor)).map(line=>({index:n.index,quote:line})))
      if(lines.length===1) return {...lines[0],status:'Original PR line · check wording'}
    }
    return {status:'Unverified'}
  })
}

// Exhaust the recorded shortlist only. These choices cannot recover anything outside it.
export function shortlistAlternatives(groups){
  const clues=groups.flat()
  const slots=clues.map(({part,rank})=>part+':'+rank)
  if(groups.length!==3||groups.some(g=>g.length!==3)||
    new Set(slots).size!==9||new Set(clues.map(c=>c.index)).size!==9||
    clues.some(c=>![1,2,3].includes(c.part)||![1,2,3].includes(c.rank)||!Number.isInteger(c.index)))
    throw Error('Expected nine distinct shortlisted records')
  const choices=[]
  for(const a of [3,2,1])for(const b of [3,2,1])for(const c of [3,2,1]){
    const omit=[a,b,c]
    const kept=groups.map(group=>group.map(({part,rank})=>rank!==omit[part-1]))
    choices.push({omit,kept,complete:kept.filter(row=>row.every(Boolean)).length})
  }
  return choices
}

// Rank the most atypical line in each record, without consulting a query or reference labels.
export function unusualRecords(notes,limit=12){
  const frequency=new Map()
  const features=notes.map(({text})=>{
    const lines=text.split('\n').map(line=>{
      const chars=Array.from(line.normalize('NFKC').toLowerCase().replace(/\d+/g,'#'))
      return [...new Set(chars.slice(2).map((_,i)=>chars.slice(i,i+3).join('')))]
    })
    for(const gram of new Set(lines.flat()))frequency.set(gram,(frequency.get(gram)||0)+1)
    return lines
  })
  return notes.map((note,i)=>{
    const score=features[i].reduce((best,grams)=>{
      const rare=grams.filter(g=>frequency.get(g)<=Math.max(1,notes.length*.001)).length
      return Math.max(best,rare/Math.max(12,grams.length))
    },0)
    return {note,score}
  }).sort((a,b)=>b.score-a.score).slice(0,limit).map(r=>r.note)
}

export async function releaseRanking(forward, releases) {
  const {createHash}=await import('node:crypto')
  const hash=text=>createHash('sha256').update(text).digest('hex')
  const byTag=new Map(releases.map(r=>[r.tag_name,r]))
  const archive=forward.sources.map(({index,tag,date,hash:digest})=>{
    const r=byTag.get(tag)
    if(!r || r.published_at!==date || hash(r.body)!==digest) throw Error('Release snapshot mismatch: '+tag)
    return {index,text:r.body}
  })
  validateForward(forward,archive)
  const tagged=archive.map(n=>({...n,tag:forward.sources[n.index].tag}))
  const checks=[tagged.slice(0,80),tagged.slice(80)].map(recurrenceChecks)
  if(JSON.stringify(checks)!==JSON.stringify(forward.recurrence))throw Error("Release recurrence mismatch")
  const {payload}=await import('./subq.mjs')
  const original=forward.runs[0]
  const selected=new Set(forward.ranking.slice(0,12))
  const later=forward.runs[1]
  if(!later.task.endsWith(original.answer.claim))throw Error("Later review used a different claim")
  for(const run of [original,forward.reduced,later]){
    const notes=archive.filter(n=>run===later ? n.index>=80 : n.index<80 && (run===original || selected.has(n.index)))
      .map(({index,text})=>({index,tag:forward.sources[index].tag,date:forward.sources[index].date,text}))
    const body=payload(run.task,JSON.stringify(notes),'linkage')
    body.max_tokens=6000
    if(hash(JSON.stringify(body))!==run.digest || (run!==later && run.task!==original.task)) throw Error('PowerToys input mismatch')
    if(!run.answer.excerpts.every(e=>notes.some(n=>n.index===e.index && e.quote.trim() && n.text.includes(e.quote))))
      throw Error('PowerToys quotation mismatch')
  }
  // Later releases must not affect rarity scores in the discovery period.
  return unusualRecords(archive.slice(0,80),80).map(n=>n.index)
}

export async function publicReleases(sources,request=fetch){
  const missing=new Set(sources.map(s=>s.tag))
  const records=[]
  for(let page=1;page<=10 && missing.size;page++){
    const url='https://api.github.com/repos/microsoft/PowerToys/releases?per_page=100&page='+page
    const response=await request(url,{signal:AbortSignal.timeout(20000)})
    if(!response.ok)throw Error('GitHub releases unavailable (HTTP '+response.status+'). Use --rank-releases releases.json with a saved snapshot.')
    const batch=await response.json()
    if(!Array.isArray(batch))throw Error('Unexpected GitHub release response')
    for(const record of batch)if(missing.delete(record.tag_name))records.push(record)
    if(batch.length<100)break
  }
  if(missing.size)throw Error('Missing archived releases: '+[...missing].join(', '))
  return records
}

if(import.meta.main && process.argv.includes("--rank-releases")){
  const forward=await Bun.file(import.meta.dir+'/docs/public-forward.json').json()
  const path=process.argv[process.argv.indexOf("--rank-releases")+1]
  if(!path)throw Error("Specify --public or a GitHub release JSON file")
  const releases=path==="--public"?await publicReleases(forward.sources):await Bun.file(path).json()
  const ranking=await releaseRanking(forward,releases)
  if(JSON.stringify(ranking)!==JSON.stringify(forward.ranking)) throw Error('Ranking mismatch')
  console.log('100 source hashes verified. Citation ranks:',forward.runs[0].answer.excerpts.map(e=>ranking.indexOf(e.index)+1))
}

// Retrospective proxies for the two saved claims. Count a release once per rule.
export function recurrenceChecks(notes){
  // Preserve a contiguous excerpt without copying contributor profiles into the demo.
  const excerpt=line=>line.split(/\s+(?:Thanks|by)\s+\[@/i,1)[0].trimEnd()
  const results={registration:[],hotfix:[],menuMentions:[],singleFix:[]}
  for(const {tag,index,text} of notes){
    const [,major,minor]=/^v(\d+)\.(\d+)\./.exec(tag) || []
    if(!major)throw Error('Expected a versioned release')
    const lines=text.split(/\r?\n/)
    const registration=lines.findIndex(line=>/\bcontext[ -]menus?\b/i.test(line) && /\bregist(?:er\w*|ration\w*)\b/i.test(line))
    const menu=lines.findIndex(line=>/\bcontext[ -]menus?\b/i.test(line))
    if(menu>=0 && registration<0)results.menuMentions.push({index,line:menu+1,quote:excerpt(lines[menu])})
    if(registration>=0)results.registration.push({index,line:registration+1,quote:excerpt(lines[registration])})
    const fixes=new Map()
    lines.forEach((line,i)=>{
      const match=/\(this was a hotfix for (\d+)\.(\d+)\)/i.exec(line)
      if(match && match[1]===major && Number(match[2])+1===Number(minor))
        fixes.set(line.trim(),{line:i+1,quote:excerpt(line)})
    })
    if(fixes.size===1)results.singleFix.push({index,...fixes.values().next().value})
    if(fixes.size>=2)results.hotfix.push({index,examples:[...fixes.values()].slice(0,2)})
  }
  return results
}
