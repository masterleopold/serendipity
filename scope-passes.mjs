import {localGroups,splitPapers} from './trial-groups.mjs'
import {shortlist,hash} from './scope-study.mjs'

export function passes(raw,ranks){
  if(hash(raw)!==ranks.digest)throw Error('Different input for the local passes')
  const rows=JSON.parse(raw)
  const split=splitPapers(rows)
  const seeds=shortlist(ranks.bm25,rows.map(r=>r.period)).selection.slice(0,32)
  const pool=new Set(seeds)
  let frontier=seeds
  for(const graph of [ranks.dense,ranks.bm25]){
    const added=[]
    for(const i of frontier){
      const id=graph[i].find(j=>!pool.has(j))
      if(id!==undefined){pool.add(id);added.push(id)}
    }
    frontier=added
  }
  return [split,[...pool]].map((ids,i)=>{
    ids.sort((a,b)=>a-b)
    const {picks}=localGroups(ids.map(id=>rows[id]))
    return {method:i?'hops':'split',ids,groups:picks.map(p=>({ids:p.ids.map(id=>id+1),reason:'TF-IDF'}))}
  })
}
