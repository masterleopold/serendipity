import {readFileSync} from 'node:fs'
import {breadthRequest,scoreBreadth} from './breadth-study.mjs'
import {chainInputs} from './chain-study.mjs'
import {fingerprint} from './dispatch-study.mjs'

import {neighbors} from './open-lineage.mjs'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
const doc=import.meta.dir+'/docs/'
const {pool,revision}=read(doc+'open-lineage.json').lock
const orders=read(doc+'breadth.json').plan.trials.filter(t=>t.method==='full')
const methods=['mean','hybridMean']
const lock='6b41643aa8447d2b3c079ec07e4d920739aa5fc5df3480e5908e2e1d26f0aa72'

function prepare(dir,ranking) {
  const docs=chainInputs(dir)[0].input
  const lookup=new Map(docs.map(d=>[d.id,d.text]))
  const tasks=[]
  for(const method of methods) {
    const rank=ranking[method]
    if(rank.length!==729 || new Set(rank).size!==729 || !rank.every(pep=>pool.includes(pep)))throw Error('Invalid ranking')
    const keep=new Set(rank.slice(0,96))
    for(const {seed,ids,digest} of orders){
      const full=ids.map(id=>({id,text:lookup.get(id)}))
      if(fingerprint(breadthRequest(full))!==digest)throw Error('Changed archive')
      const input=full.filter(d=>keep.has(pool[d.id-1])).map(({id,text})=>({id,text:text.slice(0,3200)}))
      const body=breadthRequest(input)
      tasks.push({method,seed,ids:input.map(d=>d.id),digest:fingerprint(body),body})
    }
  }
  const plan={revision,ranking,rule:'Retrospective. First 96 distinct documents by descending pair cosine of mean MiniLM chunk embeddings or reciprocal rank fusion with body TF-IDF (60). First 3200 characters of each masked body. Same three orders and five slots. Stop each arm on zero matches or length in seed 17. No retries.',trials:tasks.map(({body,...trial})=>trial)}
  return {tasks,plan}
}

function scored(trial,call){
  if(!call||call.digest!==trial.digest||!(call.ms>0)||!(call.usage.input>0)||!(call.usage.output>0&&call.usage.output<=16000))throw Error('Mismatched call')
  return {method:trial.method,seed:trial.seed,input:call.usage.input,output:call.usage.output,...scoreBreadth(trial.ids,call)}
}

const digest='751a8387b4ff8c243af81eea1d893b87cb8d2720d8dca4580fe546ef4195d31e'

export function replaySemantic(data=read(doc+'semantic.json')) {
  if(fingerprint(data.plan)!==lock || fingerprint(data)!==digest)throw Error('Changed semantic study')
  const rows=[]
  for(const method of methods) {
    for(const trial of data.plan.trials.filter(t=>t.method===method)) {
      const row=scored(trial,data.calls[method+'-'+trial.seed])
      rows.push(row)
      if(trial.seed===17 && !row.matches)break
    }
  }
  if(rows.length!==Object.keys(data.calls).length)throw Error('Unexpected call count')
  return rows
}

if(import.meta.main) {
  const [mode,dir,file]=process.argv.slice(2)
  const data=read(doc+'semantic.json')
  const rows=replaySemantic(data)
  if(!mode)console.log(JSON.stringify(rows))
  else if(mode==='--prepare' && dir) {
    const {input}=chainInputs(dir)[0]
    console.log(JSON.stringify({input:input.map(r=>[pool[r.id-1],r.text]),order:[...neighbors(input,input.length)].map(i=>pool[i-1])}))
  } else if((mode==='--verify'||mode==='--rank-check' && file) && dir) {
    const ranking=mode==='--verify'?data.plan.ranking:read(file)
    if(fingerprint(prepare(dir,ranking).plan)!==lock)throw Error('Changed ranks or request bodies')
    console.log('Verified all semantic selections and request hashes.')
  } else throw Error('Usage: bun semantic-study.mjs [--prepare DIR | --verify DIR | --rank-check DIR FILE]')
}
