import { writeFileSync } from 'node:fs'
import { hashPacket } from './integrity-study.mjs'
import { loadKey } from './serendipity.mjs'
import { payload, complete } from './subq.mjs'

const rule='For EACH release, does its body contain a literal GitHub pull request URL for this repository ending in /pull/ followed by digits? Match case sensitively, ignore shorthand #numbers and other repositories. Return the first matching line key or an empty string when absent. Do not infer any product behavior.'
const repos=['cli/cli','astral-sh/uv']
const path='.lab/locked-release-'
const save=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2)+'\n',{flag:'wx'})
export function gradeRelease(notes,repo,answer){
  const pattern=new RegExp('https://github.com/'+repo+'/pull/[0-9]+')
  return notes.map(({tag,lines},i)=>{
    const expected=Object.keys(lines).find(k=>pattern.test(lines[k]))||''
    const actual=answer['release'+i]
    return {tag,expected,actual,correct:actual===expected,quote:expected ? lines[expected].match(pattern)[0] : ''}
  })
}
async function prepare(repo){
  const response=await fetch('https://api.github.com/repos/'+repo+'/releases?per_page=10')
  if(!response.ok)throw Error('GitHub '+response.status)
  const notes=(await response.json()).map(({tag_name:tag,body},i)=>({tag,lines:Object.fromEntries(body.split(/\r?\n/).map((s,j)=>['R'+i+'L'+(j+1),s]))}))
  if(notes.length!==10||new Set(notes.map(n=>n.tag)).size!==10)throw Error('Archive size')
  const body=payload(rule,JSON.stringify({repo,notes}),'linkage')
  const keys=notes.map((_,i)=>'release'+i)
  body.response_format.json_schema.schema={type:'object',properties:Object.fromEntries(keys.map(k=>[k,{type:'string'}])),required:keys,additionalProperties:false}
  body.max_tokens=3000
  if(JSON.stringify(body).length>100000)throw Error('Oversize')
  return {repo,notes,body,expected:gradeRelease(notes,repo,{}).map(r=>r.expected)}
}
if(import.meta.main && process.argv.includes('--freeze')){
  const sets=[]
  for(const repo of repos) sets.push(await prepare(repo))
  save(path+'inputs.json',sets)
  save('docs/release-lock.json',{time:new Date().toISOString(),rule,repos,digest:hashPacket(sets)})
}
if(import.meta.main && process.argv.includes('--send')){
  const sets=await Bun.file(path+'inputs.json').json()
  const lock=await Bun.file('docs/release-lock.json').json()
  if(hashPacket(sets)!==lock.digest||lock.rule!==rule)throw Error('Lock mismatch')
  const results=[]
  for(const [i,{repo,notes,body,expected}] of sets.entries()){
    const key=loadKey()
    save(path+i+'.sent',{time:new Date().toISOString(),digest:lock.digest})
    let usage
    const answer=await complete({key,body,signal:new AbortController().signal,onUsage:u=>usage=u,onRetry:()=>{throw Error('retry')},retryTransient:false})
    save(path+i+'.json',{usage,answer})
    const rows=gradeRelease(notes,repo,answer)
    if(rows.some((r,j)=>r.expected!==expected[j]))throw Error('Grading drift')
    const cost=(usage.prompt_tokens*.1+usage.completion_tokens*.5)/1e6
    results.push({repo,rows,cost})
    console.log(repo,cost,rows.filter(r=>r.correct).length)
    if(!(cost<=.005)||rows.some(r=>r.actual===undefined))break
  }
  save('docs/release-scores.json',{digest:lock.digest,results})
}

export function verifyScores(lock,report,sets){
  if(lock.digest!==report.digest || lock.rule!==rule || report.results.length!==repos.length ||
    (sets && hashPacket(sets)!==lock.digest))throw Error('Invalid release benchmark')
  return report.results.map(({repo,rows,cost},i)=>{
    if(repo!==repos[i]||rows.length!==10||new Set(rows.map(r=>r.tag)).size!==10)throw Error('Missing release')
    if(sets){
      const answer=Object.fromEntries(rows.map((r,j)=>['release'+j,r.actual]))
      if(hashPacket(gradeRelease(sets[i].notes,repo,answer))!==hashPacket(rows))throw Error('Score drift')
    }
    for(const [j,r] of rows.entries()){
      if(r.correct!==(r.expected===r.actual) || typeof r.actual!=='string' ||
        (r.expected && (!r.expected.startsWith('R'+j+'L')||!r.quote.includes('https://github.com/'+repo+'/pull/'))))
        throw Error('Invalid release score')
    }
    return {repo,rows,cost,hits:rows.filter(r=>r.correct).length,absent:rows.filter(r=>!r.expected).length}
  })
}
