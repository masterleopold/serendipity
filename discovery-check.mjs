import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fingerprint} from './dispatch-study.mjs'
import {trialOrder} from './targets.mjs'
import {passes} from './scope-passes.mjs'
import {recheck,verifyRebuild,confirmSources} from './recheck.mjs'
import {score,makePlan} from './group-study.mjs'
import {replicate} from './replication.mjs'
import {decodePeriodGroups,checkGroups,sameRecordBudget,marginalGroups} from './trial-groups.mjs'
import {collect,planFor,hash,shortlist} from './scope-study.mjs'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
const doc=name=>read(import.meta.dir+'/docs/'+name+'.json')
function archive(){
  const data=doc('discovery-check')
  if(fingerprint(data)!=='79e2cae959ebe3c54026309277a5350edb943036a4e20ccf13cbdeff7d6037ee')throw Error('Different archive')
  const {lock:{time,...plan},index,sent,run,matched}=data.fresh
  if(fingerprint(plan)!=='1365c441569eceae4ab01b289a49ff52d9961be15a295a40095d218e104e608e'||
    hash(readFileSync(import.meta.dir+'/scope-study.mjs'))!==plan.algorithm||
    fingerprint(data.ranks[2])!==plan.ranks||fingerprint(index)!==plan.index||
    index.some(r=>matched.includes(r.pmid)||matched.includes(r.code))||
    !(Date.parse(sent.started)>Date.parse(time))||run.status!=='answered'||
    sent.digest!==plan.plans[0].digest||run.digest!==sent.digest)throw Error('Unmatched run')
  return data
}

function inputs(fresh){
  const first=doc('trial-groups').plan,second=doc('trial-replication').plan
  const order=(p,index)=>p.arms[0].ids.map(i=>index[i])
  return [order(first,doc('periods').lock.plan.index),order(second,second.index),fresh.index]
}

function reciprocalEdges(graph){
  const edges=[]
  graph.forEach((list,i)=>list.forEach((j,d)=>{
    const back=graph[j].indexOf(i)
    if(j>i&&back>=0)edges.push({i,j,cost:d+back})
  }))
  edges.sort((a,b)=>a.cost-b.cost||a.i-b.i||a.j-b.j)
  return edges
}

// Replay the frozen greedy rule past slot five. No registration labels enter the ranking.
function uncappedGroups(graph,periods,groups){
  const neighbors=graph.map((list,i)=>list.filter(j=>graph[j].includes(i)))
  const cost=(i,j)=>graph[i].indexOf(j)+graph[j].indexOf(i)
  const used=new Set(),proposals=[]
  for(const {i,j} of reciprocalEdges(graph)){
    if(used.has(i)||used.has(j))continue
    const ids=[i,j]
    const distance=k=>cost(i,k)+cost(j,k)
    const peers=neighbors[i].filter(k=>!used.has(k)&&neighbors[j].includes(k))
    peers.sort((a,b)=>distance(a)-distance(b)||a-b)
    for(const k of peers)if(ids.every(n=>neighbors[n].includes(k)))ids.push(k)
    if(ids.length<3||ids.every(id=>periods[id]===periods[i]))continue
    proposals.push(ids)
    for(const id of ids)used.add(id)
  }
  if(fingerprint(proposals.slice(0,5))!==fingerprint(groups.map(g=>g.ids.map(id=>id-1))))throw Error('Graph prefix changed')
  return proposals
}

export function evaluateGraph(graph,index,method){
  const periods=index.map(r=>r.period)
  const {groups,selection}=shortlist(graph,periods)
  const proposals=uncappedGroups(graph,periods,groups)
  const result=score({groups},index.map((_,i)=>i),index)
  const selected=new Set(selection.map(i=>index[i]))
  const byCode=Object.groupBy(index,r=>r.code)
  const exact=[]
  for(const [i,ids] of proposals.entries()){
    const code=index[ids[0]].code
    if(byCode[code].length===ids.length&&ids.every(id=>index[id].code===code)){
      exact.push({slot:i+1,code,pmids:ids.map(id=>index[id].pmid)})
    }
  }
  const depth={count:proposals.length,exact}
  const families=Object.values(byCode).filter(rows=>rows.length>=3&&new Set(rows.map(r=>r.period)).size===2)
  return {method,depth,size:index.length,...result,available:families.filter(f=>f.every(r=>selected.has(r))).length}
}

function another(){
  const data=doc('second-look')
  if(fingerprint(data)!=='0e1f99471a1b24b6cf79d29289bb1d39502ce195364f05c68cae4d06211ea76f')throw Error('Changed replication')
  return data
}

function maskedRanks(){
  const ranks=doc('masked-order')
  if(fingerprint(ranks)!=='ce534645df370c31630a5bc9d9efa5bb84f3091885a7ee134570d6600f4e3871')throw Error('Changed TF-IDF ranks')
  return ranks
}

function verifyOrder(raw,saved){
  const rows=JSON.parse(raw)
  const order=trialOrder(rows.map(r=>({period:r.period,sentences:[r.text]})))
  const ranks=Array(rows.length).fill(null)
  order.forEach((id,i)=>ranks[id]=i+1)
  if(fingerprint(ranks)!==fingerprint(saved))throw Error('Changed rank positions')
}

// Extend the frozen endpoint rule beyond 128. Nodes without incoming edges
// can remain unranked. Do not pad with papers selected by registration.
export function endpointRanks(graph,periods){
  const {selection}=shortlist(graph,periods)
  const edges=reciprocalEdges(graph)
  const order=new Set()
  for(const {i,j} of edges){order.add(i);order.add(j)}
  for(const list of graph)for(const j of list)order.add(j)
  const ids=[...order]
  if(fingerprint(ids.slice(0,128))!==fingerprint(selection))throw Error('Shortlist order changed')
  const ranks=Array(graph.length).fill(null)
  ids.forEach((id,k)=>ranks[id]=k+1)
  return ranks
}

// Apply the same cutoff to every list, then count distinct records across all four.
export function firstPosition(r){
  const first=Math.min(...Object.values(r).map(n=>n??Infinity))
  return Number.isFinite(first)?first:null
}

export function unionDepth(rows){
  const hits=Array(rows.length+1).fill(0)
  for(const r of rows){
    const first=firstPosition(r)
    if(first!==null)hits[first]++
  }
  for(let i=1;i<hits.length;i++)hits[i]+=hits[i-1]
  return hits
}

// After scoring, grant the searcher the exact target papers. Any useful
// prefix can end at its last target without losing coverage or adding cost.
export function minimumPool(ranked,targets){
  const methods=Object.keys(ranked[0])
  const choices=methods.map(m=>[0,...new Set(targets.map(r=>r[m]).filter(n=>n!=null))])
  const cuts={}
  let best=null
  const included=r=>methods.some(m=>r[m]!=null&&r[m]<=cuts[m])
  function visit(i,total){
    if(i<methods.length){
      for(const n of choices[i]){
        if(best&&n>best.used)continue
        cuts[methods[i]]=n
        visit(i+1,total+n)
      }
      return
    }
    if(!targets.every(included))return
    let used=0
    for(const row of ranked)if(included(row))used++
    // Prefer fewer duplicate hits when several cutoffs reach the same minimum.
    if(!best||used<best.used||used===best.used&&total<best.total)
      best={used,total,cuts:{...cuts}}
  }
  visit(0,0)
  return best
}

// A prefix ending in a non-target, or a target already in an earlier list,
// can be shortened without changing coverage. Count each PMID only once.
export function prefixCoverage(positions,{census,methods}){
  const rows=[...positions.values()]
  const names=Object.keys(rows[0])
  const groups=new Map(census.flatMap((g,i)=>g.members.map(p=>[p.pmid,i])))
  const tags=Int32Array.from(positions.keys(),id=>groups.get(id)??-1)
  const needed=census.map(g=>g.members.length)
  const targets=methods[0].picks.filter(p=>p.status==='exact').map(p=>p.members[0].code)
  const exact=census.map(g=>targets.includes(g.code))
  const lists=names.map(k=>rows.map((r,i)=>i).filter(i=>rows[i][k]!=null)
    .sort((a,b)=>rows[a][k]-rows[b][k]))
  const seen=new Uint8Array(rows.length)
  const cuts=new Array(names.length).fill(0)
  const best=Array.from({length:census.length+1},()=>[])
  let used=0,total=0,covered=0,matched=0
  function record(){
    const old=best[covered][matched]
    if(old&&(used>old.used||used===old.used&&total>=old.total))return
    best[covered][matched]={used,total,covered,matched,cuts:Object.fromEntries(names.map((key,i)=>[key,cuts[i]])),
      codes:census.filter((g,i)=>needed[i]===0).map(g=>g.code)}
  }
  function visit(i){
    if(i===names.length){
      record()
      return
    }
    visit(i+1)
    const order=lists[i]
    for(let j=0;j<order.length;j++){
      const id=order[j]
      if(seen[id]++)continue
      used++
      const g=tags[id]
      if(g<0)continue
      if(--needed[g]===0){
        covered++
        if(exact[g])matched++
      }
      cuts[i]=j+1
      total+=j+1
      visit(i+1)
      total-=j+1
    }
    cuts[i]=0
    for(const id of order){
      if(--seen[id])continue
      used--
      const g=tags[id]
      if(g>=0&&needed[g]++===0){
        covered--
        if(exact[g])matched--
      }
    }
  }
  visit(0)
  // A cheaper prefix with at least as many matches on both measures
  // makes the more expensive combination irrelevant at every budget.
  const pools=best.flat()
  return pools.filter(a=>!pools.some(b=>a!==b&&b.used<=a.used&&b.matched>=a.matched&&b.covered>=a.covered))
    .sort((a,b)=>a.used-b.used)
}

function rankMaps(samples,ranks){
  const lexical=[doc('trial-local').rank,doc('trial-replication').plan.index.map(p=>p.rank),...maskedRanks()]
  const orders=[doc('trial-groups').plan,doc('trial-replication').plan].map(p=>p.arms[0].ids)
  return samples.map((index,k)=>{
    const positions=orders[k]?.map(i=>lexical[k][i])||lexical[k]
    if(positions.length!==index.length||new Set(positions).size!==index.length||
      positions.some(r=>!Number.isInteger(r)||r<1||r>index.length))throw Error('Bad TF-IDF positions')
    const maps={tfidf:positions}
    for(const method of ['bm25','dense','hybrid'])maps[method]=endpointRanks(ranks[k][method],index.map(p=>p.period))
    return new Map(index.map((p,i)=>[p.pmid,Object.fromEntries(Object.entries(maps).map(([name,list])=>[name,list[i]]))]))
  })
}

export function holdoutStudy(data=doc('holdout')){
  if(fingerprint(data)!=='7b8e49ef8d455b4ae1a33057b07c57d8d764ea0049610c1310a21290b768b294')throw Error('Changed holdout archive')
  const {index}=data
  const previous=inputs(archive().fresh).concat([another().index]).flat()
  for(const key of ['pmid','code']){
    const seen=new Set(previous.map(p=>p[key]))
    if(index.some(p=>seen.has(p[key])))throw Error('Overlapping holdout '+key)
  }
  return recheck(data,'840a30c69f3024c41bc734928d41c9f07fc7c13da928765adb5628eacc03b50d')
}

export function holdout(data=doc('holdout')){
  const study=holdoutStudy(data)
  const {index,ranks,extra}=data
  const runs=[...study.methods,...localScores(index,ranks,extra)]
  const rows=runs.map(m=>({
    method:m.method,size:m.size,exact:m.exact,partial:m.partial,mixed:m.mixed,excluded:m.excluded,empty:m.empty,
    input:m.usage?.input,output:m.usage?.output,ms:m.ms,
    codes:m.picks.filter(p=>p.status==='exact').map(p=>p.members[0].code)
  }))
  const families=study.census.map(({code,members})=>({
    code,pmids:members.map(p=>p.pmid),
    included:study.methods.map((_,i)=>members.filter(p=>p.present[i]).length),
    recovered:rows.filter(r=>r.codes.includes(code)).map(r=>r.method)
  }))
  return {depth:runs.filter(r=>r.depth).map(({size,method,depth})=>({size,method,depth})),rows,families,checked:study.crosscheck.checked,total:study.crosscheck.total}
}

function localScores(index,ranks,extra){
  return ['bm25','dense','hybrid'].map(name=>evaluateGraph(ranks[name],index,name))
    .concat(extra.map(({ids,groups,method})=>({method,pool:ids.map(id=>index[id].pmid),size:ids.length,...score({groups},ids,index)})))
}

export function holdoutTable(study){
  const out=['method,records,exact,partial,mixed,excluded,empty,input_tokens,output_tokens,elapsed_ms,exact_registrations']
  for(const r of study.rows)out.push([r.method,r.size,r.exact,r.partial,r.mixed,r.excluded,r.empty,r.input,r.output,r.ms,r.codes.join(' ')].join(','))
  return out.join('\n')+'\n'
}

export function compareMethods(){
  const {ranks,fresh,passes:extra}=archive()
  const next=another()
  const followup=recheck(next,'504097d581ad89e8c722b5d473e3639671279711b1c7a04d1eeb35bd32eaf522')
  // Response IDs are one-based and local to the frozen input, not retrieval ranks.
  for(const [i,{ids,method}] of next.lock.plans.entries()){
    const rows=ids.map(id=>next.index[id])
    followup.methods[i].request={
      pmids:rows.map(r=>r.pmid),
      split:rows.findIndex(r=>r.period==='later'),
      answer:next.records[method].run.answer
    }
  }
  const samples=inputs(fresh).concat([next.index])
  for(const key of ['pmid','code']){
    const prior=new Set(samples.slice(0,3).flat().map(p=>p[key]))
    if(next.index.some(p=>prior.has(p[key])))throw Error('Overlapping collection '+key)
  }
  ranks.push(next.ranks)
  extra.push(next.extra)
  const local=samples.map((index,i)=>localScores(index,ranks[i],extra[i]))
  const {index,run,lock}=fresh
  const census=Object.entries(Object.groupBy(index,r=>r.code)).filter(([,rows])=>rows.length>=3&&new Set(rows.map(r=>r.period)).size===2)
    .map(([code,members])=>({code,members}))
  for(const f of census)for(const p of f.members)p.present=lock.plans.map(a=>a.ids.includes(index.indexOf(p)))
  const decoded=decodePeriodGroups(run.answer,index)
  const all=score(decoded,lock.plans[0].ids,index)
  if(all.exact||all.partial)throw Error('Stop condition changed')
  const methods=lock.plans.map(({ids,method},k)=>{
    const available=census.filter(f=>f.members.every(r=>ids.includes(index.indexOf(r)))).length
    return k?{method:method==='hybrid'?'fusion128':'top',size:ids.length,available,notRun:true,picks:[]}:
      {method,size:ids.length,available,...all,rejected:checkGroups(decoded,index).rejected}
  })
  return {positions:rankMaps(samples,ranks),local,followup,fresh:{methods,census,total:census.length,sources:lock.sources,tokens:run.usage.input}}
}

// Keep input coverage separate from what the model actually returned.
export function replaySummary(data) {
  const {methods, total, minimumPools} = data.groups.scope.followup
  const full = methods.find(m => m.method === 'all')
  const labels = {all:'Full', fusion128:'Hybrid', top:'TF-IDF'}
  const lines = [
    'Savant 1.4 | Saved requests | Input tokens | Five proposal slots per request',
    'Eligible groups span both periods and contain at least three records.',
    'Available counts complete groups in the input. Exact requires the same set in the answer.',
    '',
    'Input     Records   Tokens   Available   Exact   Mixed   Partial   Rejected   Empty',
  ]
  for (const m of methods) {
    const values = [m.size, m.usage.input, m.available+'/'+total, m.exact, m.mixed, m.partial, m.rejected.length, m.empty]
    const widths = [9,9,12,8,8,10,11,8]
    lines.push(labels[m.method].padEnd(8)+values.map((n,i) => String(n).padStart(widths[i])).join(''))
  }
  lines.push('', 'Full request | PMID / registration / TF-IDF rank / hybrid rank')
  for (const pick of full.picks) {
    lines.push(String(pick.slot).padStart(2,'0')+' '+pick.status)
    for (const p of pick.members) {
      lines.push('   '+[p.pmid, p.code, p.positions.tfidf ?? 'unranked', p.positions.hybrid ?? 'unranked'].join(' / '))
    }
  }
  const pool = minimumPools.at(-1)
  lines.push('', 'With the '+pool.pmids.length+' target papers known, the smallest union of prefixes',
    'from the four fixed rankings contains '+pool.used+' records. New queries can change the ranks.')
  const {samples, total:eligible, missed, added} = marginalGroups(data)
  lines.push('', 'Exact groups across completed methods | Five slots each | Methods vary by collection',
    'Records   Eligible   Without full Savant   With full Savant   Added')
  for (const s of samples) {
    lines.push([s.size, s.rows.length, s.without, s.combined, s.combined-s.without]
      .map((n,i) => String(n).padStart([7,11,22,19,8][i])).join(''))
  }
  lines.push('Combined '+(eligible-missed)+'/'+eligible+' | Full Savant added '+added+' groups.',
    'These checks replay saved answers. Registration matches do not prove participant overlap.')
  return lines.join('\n')
}

if(import.meta.main){
  const {ranks,fresh}=archive()
  const [op,a,b,c,out]=process.argv.slice(2)
  if(op==='--prefix-coverage'){
    const {positions,followup}=compareMethods()
    console.log(JSON.stringify(prefixCoverage(positions[3],followup),null,2))
    process.exit(0)
  }
  if(op==='--proposals'){
    const {local}=compareMethods()
    console.log('sample,method,proposals,exact_first_five,exact_total,slot_registration_pmids')
    for(const {size,method,depth} of [...local.flat(),...holdout().depth]){
      if(!depth)continue
      const {count,exact}=depth
      const hits=exact.map(h=>[h.slot,h.code,...h.pmids].join('/'))
      console.log([size,method,count,exact.filter(h=>h.slot<=5).length,exact.length,hits.join(' ')].join(','))
    }
    process.exit(0)
  }
  if(op==='--holdout'){
    const study=holdout()
    if(a)verifyRebuild(a,doc('holdout'),b)
    process.stdout.write(holdoutTable(study))
    process.exit(0)
  }
  if(op==='--pubmed'){
    const data=another()
    const live=await confirmSources(data,a)
    const outcomes=list=>fingerprint(list.map(r=>r.checks))
    if(outcomes(live)!==outcomes(data.pubmed))throw Error('PubMed outcomes changed')
    if(a&&fingerprint(live)!==fingerprint(data.pubmed))throw Error('Snapshot mismatch')
    console.error('Checked PubMed records',live.flatMap(batch=>batch.checks).length)
  }else if(op==='--new-input'){
    const data=another()
    verifyRebuild(a,data,b)
    verifyOrder(b?readFileSync(b,'utf8'):collect(a,data.lock.protocol,data.matched).corpus,maskedRanks()[1])
  }else if(op==='--new-ranks'){
    if(fingerprint(read(a))!==fingerprint(another().ranks))throw Error('New ranks changed')
  }else if(op==='--extract'){
    const rebuilt=collect(c,fresh.lock.protocol,fresh.matched)
    const studies=[makePlan(a),replicate(b)]
    verifyOrder(rebuilt.corpus,maskedRanks()[0])
    const original=doc('trial-local').rank
    const repeated=doc('trial-replication').plan.index
    if(studies[0].order.length!==original.length||studies[0].order.some((id,n)=>original[id]!==n+1)||
      fingerprint(studies[1].plan.index)!==fingerprint(repeated))throw Error('Earlier ranking changed')
    const raw=studies.map(p=>p.requests[0].body.messages[1].content).concat(rebuilt.corpus)
    if(raw.some((text,i)=>hash(text)!==ranks[i].digest)||fingerprint(rebuilt.index)!==fresh.lock.index||
       fingerprint(rebuilt.sources)!==fingerprint(fresh.lock.sources)||
       fingerprint(planFor(JSON.parse(rebuilt.corpus),ranks[2]))!==fingerprint(fresh.lock.plans))throw Error('Input changed')
    if(fingerprint(raw.map((text,i)=>passes(text,ranks[i])))!==fingerprint(archive().passes))throw Error('Local passes changed')
    mkdirSync(out)
    raw.forEach((text,i)=>writeFileSync(out+'/'+i+'.json',text,{flag:'wx'}))
  }else if(op==='--verify-ranks'){
    ranks.forEach((r,i)=>{if(fingerprint(read(a+'/'+i+'-ranks.json'))!==fingerprint(r))throw Error('Ranking changed '+i)})
  }else if(op&&!['--trace','--depth','--budget','--minimum','--summary'].includes(op))throw Error('Expected --summary, --prefix-coverage, --proposals, --minimum, --budget, --depth, --trace, --extract, --verify-ranks, --new-input, --new-ranks, --pubmed or no arguments')
  const {seedReplay}=await import('./seed-study.mjs')
  const data=seedReplay()
  if(op==='--summary'){
    console.log(replaySummary(data))
    process.exit(0)
  }
  const {groups,replication}=data
  const report=groups.scope
  if(op==='--minimum'){
    console.log('sample,registrations,target_records,distinct_records,tfidf,bm25,dense,hybrid,duplicates,target_pmids')
    for(const s of [groups,replication,report.fresh,report.followup]){
      for(const {codes,pmids,used,total,cuts} of s.minimumPools){
        console.log([s.methods[0].size,codes.join(' '),pmids.length,used,cuts.tfidf,cuts.bm25,cuts.dense,cuts.hybrid,total-used,pmids.join(' ')].join(','))
      }
    }
  }else if(op==='--budget'){
    console.log('sample,per_list,record_cap,ordering,used,eligible,complete,full_exact,full_exact_present,registrations,added_vs_pool,missing_vs_pool')
    for(const s of [groups,replication,report.fresh,report.followup]){
      const size=s.methods[0].size
      for(const k of [32,128,256,512,1024,size].filter(k=>k<=size)){
        const {cap,exact,rows}=sameRecordBudget(s,k)
        for(const r of rows)console.log([size,k,cap,r.method,r.used,s.census.length,r.complete.length,exact.length,
          r.overlap.length,r.complete.join(' '),r.gained.join(' '),r.lost.join(' ')].join(','))
      }
    }
  }else if(op==='--depth'){
    console.log('sample,registration,full_exact_slot,ordering,complete_at,member_pmids,positions,distinct_at_completion')
    for(const s of [groups,replication,report.fresh,report.followup]){
      for(const f of s.census){
        const full=f.trace[0]
        for(const name of [...Object.keys(f.members[0].positions),'union']){
          const positions=f.members.map(p=>name==='union'?firstPosition(p.positions):p.positions[name])
          const complete=positions.includes(null)?'unranked':Math.max(...positions)
          console.log([s.methods[0].size,f.code,full.state==='exact'?full.slots[0]:'',name,complete,
            f.members.map(p=>p.pmid).join(' '),positions.map(r=>r??'-').join(' '),complete==='unranked'?'':name==='union'?s.unionSize[complete]:complete].join(','))
        }
      }
    }
  }else if(op==='--trace'){
    console.log('sample,registration,method,state,present,total,slots,missing_pmids,all_pmids')
    for(const s of [groups,replication,report.fresh,report.followup]){
      for(const f of s.census)for(const r of f.trace){
        const ids=f.members.map(p=>p.pmid)
        console.log([s.methods[0].size,f.code,r.method,r.state,ids.length-r.missed.length,ids.length,
          r.slots.join(' '),r.missed.join(' '),ids.join(' ')].join(','))
      }
    }
  }else{
    console.log('sample,eligible,method,papers_at_grouping,exact,partial,mixed,rejected,empty,complete_in_separate_top128,exclusive')
    for(const [i,s] of [groups,replication,report.fresh,report.followup].entries()){
      const size=s.methods[0].size
      const runs=[...s.methods,...(s.local?[{method:'words',...s.wordVotes},s.local]:[]),...report.local[i]]
      const codes=m=>m.picks.filter(p=>p.status==='exact').map(p=>p.members[0].code)
      for(const m of runs){
        const counts=['exact','partial','mixed'].map(status=>m.picks.filter(p=>p.status===status).length)
        const rejected=m.excluded??m.rejected?.length??0
        const exclusive=codes(m).filter(c=>!runs.some(r=>r!==m&&codes(r).includes(c)))
        const values=m.notRun?['not run','','','','']:[...counts,rejected,5-m.picks.length-rejected]
        console.log([size,s.total,m.method,m.size||size,...values,['bm25','dense','hybrid'].includes(m.method)?m.available:'',exclusive.join(' ')].join(','))
      }
    }
  }
}
