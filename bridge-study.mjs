import { readFileSync,readdirSync } from 'node:fs'
import { fingerprint } from './dispatch-study.mjs'
import { payload } from './subq.mjs'
import { debateRanking } from './counter-study.mjs'
import { fuseRanking } from './fusion-study.mjs'

const load=file=>JSON.parse(readFileSync(file,'utf8'))
const lines=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n').split('\n')
const query='Which upgrades silently change a result without raising an error? Identify changed defaults and hidden assumptions in existing applications.'
const prompt=[
  'You are reviewing two archives for an upgrade team. '+query,
  'Discover a specific user-visible regression that emerges by connecting a change in Django with the exact behavior defined in one final Python proposal. No topic is supplied. Pick the strongest reproducible case. Prioritize subtle consequences for users where code still runs but its result changes. Exclude security issues, removed APIs and exceptions.',
  'Cite one Django release and one PEP by their supplied source names. For each copy a short distinctive literal consecutive phrase of 20 to 80 characters from the body, not a title. Use no ellipses. Ask a concrete yes/no test question and predict the old and new behavior, assuming ordinary defaults. Give a minimal input as prose, no code. Identify the mechanism linking the two. Distinguish your inference from the text. Never assert that a test actually ran.',
  'Return empty strings if there is no grounded pair. Source records are [source,body].',
].join(' ')
function archive(peps,django){
  const records=[]
  for(const [kind,dir,pattern] of [['PEP',peps,/^pep-[0-3]\d{3}\.rst$/],['Django',django+'/docs/releases',/^\d+\.\d+\.txt$/]]){
    for(const file of readdirSync(dir).filter(f=>pattern.test(f)).sort()){
      const raw=lines(dir+'/'+file)
      const python=kind==='PEP'
      const start=python?raw.indexOf(''):0
      const front=raw.slice(0,start).join('\n')
      if(python&&(!/^Status:\s*Final\s*$/m.test(front)||!/^Type:\s*Standards Track\s*$/m.test(front)))continue
      const name=kind+' '+(python?Number(file.slice(4,8)):file.slice(0,-4))
      const body=[]
      for(let i=start;i<raw.length;i++){
        const text=raw[i].trim()
        if(/^(?:acknowledg[e]?ments|copyright|references|authors|credits)$/i.test(text)&&/^[=~-]{3}/.test(raw[i+1]||''))break
        if(!text || /@|https?:|\b(?:CVE-\d|security|exploit|vulnerab|malicious|attacker|credential|password|injection)/i.test(text))continue
        body.push({line:i+1,text})
      }
      if(body.length)records.push({kind,name,file,body,text:body.map(r=>r.text).join(' ')})
    }
  }
  return records.sort((a,b)=>fingerprint(['bridge',a.name]).localeCompare(fingerprint(['bridge',b.name])))
}
const fields=['django','djangoQuote','pep','pepQuote','question','input','before','after','mechanism']
function request(rows){
  const body=payload(prompt,JSON.stringify(rows.map(r=>[r.name,r.text])),'selectRecords')
  body.max_tokens=12000
  body.response_format.json_schema.schema={
    type:'object',properties:Object.fromEntries(fields.map(key=>[key,{type:'string'}])),required:fields,additionalProperties:false,
  }
  return body
}
const [action,p,d]=process.argv.slice(2)

function prepare(rows,dense) {
  const [lexical]=debateRanking(rows.map(({text},i)=>({text,id:i+1})),[query])
  const hybrid=fuseRanking(lexical,dense)
  const top=(kind,n)=>hybrid.filter(i=>rows[i-1].kind===kind).slice(0,n)
  const shortlist=new Set([...top('PEP',12),...top('Django',8)])
  const cited=new Set(rows.filter(r=>r.kind==='Django').flatMap(r=>
    [...r.text.matchAll(/(?:PEP\s+|:pep:`(?:[^`<>]*?<)?)(\d+)/gi)].map(m=>'PEP '+Number(m[1]))))
  const tasks=['all','hybrid','linked'].map(mode=>{
    const input=rows.filter((r,i)=>mode==='all'||shortlist.has(i+1)||(mode==='linked'&&(r.kind==='Django'||cited.has(r.name))))
    return {mode,input,body:request(input)}
  })
  const plan={
    archive:fingerprint(rows),dense:fingerprint(dense),query,
    design:'One nomination without a target feature per request. All final standards-track PEPs numbered below 4000 and all Django major.minor notes, filtered. Hybrid pools 12 proposals and eight releases. Linked adds all release notes and proposals they explicitly reference.',
    outcome:'Check literal phrases, named source and input membership separately from whether the proposed test works. Stop on no named pair in the first response. Compare discoveries and whether the first pair was available to each arm. No retries.',
    calls:tasks.map(({mode,input,body})=>[mode,input.length,fingerprint(body)])
  }
  return {plan,tasks,hybrid,cited}
}

function locate(input,name,phrase,kind) {
  const record=input.find(r=>r.name===name&&r.kind===kind)
  if(!record)return {state:'absent'}
  if(typeof phrase!=='string'||phrase.trim().length<20||phrase.length>80)return {state:'length'}
  const at=record.text.indexOf(phrase)
  if(at<0)return {state:'mismatch'}
  if(record.text.indexOf(phrase,at+1)>=0)return {state:'ambiguous'}
  let offset=0
  const hits=record.body.filter(({text})=>{
    const start=offset
    offset+=text.length+1
    return start<at+phrase.length && offset-1>at
  })
  const first=hits[0].line,last=hits.at(-1).line
  return {state:'matched',first,last,file:record.file,contiguous:hits.every((hit,i)=>hit.line===first+i)}
}
function review(trial,run){
  if(fingerprint(trial.body)!==run.digest||!run.usage?.input||!run.usage.output)throw Error('Changed request')
  if(run.status==='length'&&run.usage.output===trial.body.max_tokens)return {status:'length'}
  if(run.status!=='answered'||!fields.every(k=>typeof run.answer?.[k]==='string'))throw Error('Malformed case')
  const a=run.answer
  return {
    status:run.status,
    django:locate(trial.input,a.django,a.djangoQuote,'Django'),
    pep:locate(trial.input,a.pep,a.pepQuote,'PEP'),
  }
}
function score(rows,dense,runs,plan) {
  const rebuilt=prepare(rows,dense)
  if(fingerprint(rebuilt.plan)!==fingerprint(plan))throw Error('Changed trial plan')
  const seen=runs.map((run,i)=>{
    const t=rebuilt.tasks[i]
    const origin=runs[0].answer
    const positions=[origin?.django,origin?.pep].map(name=>t.input.findIndex(r=>r.name===name)+1)
    return {mode:t.mode,positions,...review(t,run)}
  })
  const first=seen[0]
  if(!first || ((first.status==='length'||[first.pep,first.django].some(r=>r.state==='absent'))?1:3)!==seen.length)throw Error('Wrong trial count')
  return seen
}

import {changeLeads,uncitedLines} from './vault.mjs'

// Reconstruct original line offsets without reintroducing filtered text.
function traceStorage(rows,data) {
  const {answer}=data.runs[0]
  const claim=answer.mechanism
  const leads=changeLeads({claim,scope:answer.question,refs:[]})
  const pivot=leads[0]
  const {tasks}=prepare(rows,data.dense)
  const records=rows.map(r=>{
    const lines=[]
    for(const v of r.body)lines[v.line-1]=v.text
    return {path:r.name,text:lines.join('\n')}
  })
  const search=uncitedLines(records,[],pivot)
  const found=search.rows.map(({path,num,quote})=>({
    path,num,quote,
    present:tasks.filter(t=>t.input.some(r=>r.name===path)).map(t=>t.mode)
  }))
  return {pivot,total:search.total,found}
}
import {checkBody} from './reconsider-study.mjs'
import {jointVerdict} from './vault.mjs'

function storagePairs(root){
  const quote=(version,num)=>lines(root+'/docs/releases/'+version+'.txt')[num-1]
  const claim='The Django release notes document both deprecation and removal of DEFAULT_FILE_STORAGE and STATICFILES_STORAGE.'
  const confirm='The excerpts explicitly deprecate both named settings and explicitly report removal of both. No precise version is claimed.'
  const reject='An excerpt explicitly retracts removal and says that both settings remain supported.'
  const quotes=[quote('4.2',614),quote('4.2',617)]
  return [quotes,[...quotes,quote('5.1',492)]].map(q=>checkBody({claim,confirm,reject,quotes:q}))
}

export function replayBridge(data=load(import.meta.dir+'/docs/bridge.json'),peps,django,dense=data.dense) {
  if(fingerprint(data)!=='aeecd087a771f71de1add13649e2a6571480bd740bb7d9125bf9ac579f0edc98')throw Error('Changed recording')
  if(Boolean(peps)!==Boolean(django))throw Error('Supply both archive paths')
  if(peps){
    const source=archive(peps,django)
    const checked=score(source,dense,data.runs,data.plan)
    if(fingerprint(traceStorage(source,data))!==fingerprint(data.trace))throw Error('Changed storage references')
    if(fingerprint(storagePairs(django))!==fingerprint(data.checks.map(c=>checkBody(c.pair))))throw Error('Changed release lines')
    if(fingerprint(checked)!==fingerprint(data.scores))throw Error('Changed source checks')
  }
  const checks=data.checks.map(({pair,run})=>{
    if(run.digest!==fingerprint(checkBody(pair))||run.status!=='answered')throw Error('Changed review')
    return {...jointVerdict(run.answer,pair.quotes.length),usage:run.usage}
  })
  const trials=data.scores.map((result,i)=>{
    const {usage,answer,ms}=data.runs[i]
    return {...result,usage,ms,sourceNames:answer?[answer.django,answer.pep]:[]}
  })
  return {trials,trace:data.trace,checks}
}

if(import.meta.main){
  if(action==='prepare'){
    if(!p||!d)throw Error('Supply the peps directory and Django root')
    const docs=archive(p,d)
    process.stdout.write(JSON.stringify([{questions:[query],documents:docs.map(r=>r.text)}]))
  }else if(!action||action==='--verify'){
    if(action&&(!p||!d))throw Error('Supply the peps directory and Django root')
    const file=process.argv[5]
    console.log(JSON.stringify(replayBridge(undefined,p,d,file?load(file)[0][0]:undefined),null,2))
  }else throw Error('Expected prepare or --verify')
}
