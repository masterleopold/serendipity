import {expect, test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {evaluate, gradeSavant, quote, replay, sample} from './holdout-study.mjs'

const read = name => JSON.parse(readFileSync(import.meta.dir + '/docs/holdout-' + name + '.json','utf8'))

test('locked replay checks both shortlists and local failures', () => {
  const {eligible,depth,results} = replay()
  expect(eligible).toHaveLength(5)
  expect(depth.map(r => r.covered)).toEqual([0,0,1,3,5])
  expect(results.map(r => [r.size,r.covered])).toEqual([[393,5],[128,1],[128,1],[128,0]])
  expect(results.map(r => r.triples.partial)).toEqual([1,1,1,0])
  for (const row of results) {
    expect(row.reciprocal.mixed).toBe(5)
    expect(row.triples.exact).toBe(0)
  }
  const plan = read('plan'), local = read('local')
  plan.arms[1].ids.reverse()
  expect(() => replay(plan,local)).toThrow('Changed holdout plan')
  local[0].reciprocal.pop()
  expect(() => replay(read('plan'),local)).toThrow('Changed local predictions')
})

test('both sources of overlap, repeated mentions and multiple codes', () => {
  const result = Array.from({length:750}, (_,i) => ({
    pmid:String(30000000+i), pubYear:'2019', title:'Study', abstractText:'NCT01234567 NCT-01234567',
  }))
  result[0].abstractText += ' NCT76543210'
  result[1].abstractText = 'NCT: 01234568'
  result[2].pmid = result[3].pmid
  const page = {hitCount:750,request:{queryString:'SRC:MED AND HAS_ABSTRACT:Y AND ABSTRACT:NCT* AND TITLE_ABS:"heart failure" AND PUB_YEAR:[2017 TO 2021]'},resultList:{result}}
  const {counts,papers} = sample([page],new Set(['NCT01234568','30000004']))
  expect(counts[0]).toEqual({hitCount:750,duplicate:1,unsuitable:1,prior:2,survivors:746})
  expect(papers).toHaveLength(500)
  expect(papers.every(p => p.code === 'NCT01234567' && p.pmid !== '30000004')).toBe(true)
})

test('the full collection defines exact membership even when one paper is unavailable', () => {
  const index = ['earlier','earlier','later','later'].map((period,i) => ({period,pmid:String(i),code:'A',rank:i+1}))
  const arms = [{method:'three',ids:[0,1,2]}]
  const result = evaluate({index,arms},[{method:'three',reciprocal:[[1,2,3]],triples:[]}])
  expect(result.results[0].covered).toBe(0)
  expect(result.results[0].reciprocal.partial).toBe(1)
  const answer = Object.fromEntries([1,2,3,4,5].map(n => ['group'+n,{earlier:[],later:[],reason:''}]))
  answer.group1 = {earlier:[1,3],later:[2,4],reason:'wrong period'}
  answer.group2 = {earlier:[1,2],later:[3,4],reason:'valid'}
  answer.group3 = answer.group2
  const grade = gradeSavant({index,arms:[{ids:[0,1,2,3]}]},0,answer)
  expect([grade.exact,grade.excluded,grade.empty]).toEqual([1,2,2])
  expect(grade.slots[0].slot).toBe(2)
  delete answer.group4
  expect(() => gradeSavant({index,arms},0,answer)).toThrow('Missing period group')
})

test('budget guard covers the entire selected set including maximum output', () => {
  const {arms} = read('plan')
  expect(quote(arms,2,0.1,0.5,0.06).total).toBeCloseTo(0.0518441,7)
  expect(() => quote(arms,4,0.1,0.5,0.06)).toThrow('exceeds budget')
  for (const args of [[1,1,1,1],[2,0,1,1],[2,1,NaN,1],[4,1,1,Infinity]])
    expect(() => quote(arms,...args)).toThrow()
})

test('the recorded model calls remain bound to the fixed inputs',async()=>{
  const {replaySavant}=await import('./holdout-study.mjs')
  const runs=replaySavant()
  expect(runs.map(r=>r.method)).toEqual(['all','top','expanded','split'])
  expect(runs.map(r=>[r.exact,r.partial,r.mixed,r.excluded,r.empty])).toEqual([
    [1,0,0,1,3],[1,1,2,0,1],[1,0,0,1,3],[0,1,2,1,1]
  ])
  const exact=runs.slice(0,3).map(r=>r.slots.find(s=>s.status==='exact').pmids.slice().sort())
  expect(exact[0]).toEqual(exact[1])
  expect(exact[0]).toEqual(exact[2])
  expect(runs.reduce((sum,r)=>sum+r.usage.input,0)).toBe(161191)
  expect(runs.reduce((sum,r)=>sum+r.usage.output,0)).toBe(78248)
  for(const r of runs){
    if(r.status==='answered')expect(r.exact+r.partial+r.mixed+r.empty+r.excluded).toBe(5)
    else expect(r.exact).toBeUndefined()
  }
  const altered=read('savant')
  altered[0].answer.group2.earlier=[]
  expect(()=>replaySavant(altered)).toThrow()
})

test('reranking checks pair order separately and rejects altered rankings',async()=>{
  const {replayNeighbors}=await import('./holdout-study.mjs')
  const rows=await replayNeighbors()
  expect(rows.map(r=>r.method)).toEqual(['bm25','dense','hybrid','forward','reverse'])
  expect(rows.map(r=>r.depth.count)).toEqual([37,47,43,24,24])
  expect(rows.every(r=>r.mixed===5 && !r.depth.exact.length && !r.available)).toBe(true)
  expect(rows[3].slots[0].pmids).toEqual(['28465311','38970587','30912838','38910557'])
  expect(rows[4].slots[0].pmids).toEqual(['40935414','39553845','33454896'])
  const graph=read('neighbors')
  graph.forward[0].reverse()
  await expect(replayNeighbors(graph)).rejects.toThrow()
})
