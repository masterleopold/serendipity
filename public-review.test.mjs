import {test,expect} from 'bun:test'
import {filmPage,reviewPage,reviewTasks,summarizeReviews,setupSummary} from './public-review.mjs'
import chapters from './docs/film.json'
import {comparisonStudy} from './context-study.mjs'

test('the on-screen comparison matches the original and period-corrected saved answers',()=>{
  const rows=comparisonStudy().rows
  const byName=name=>rows.find(r=>r.name===name)
  expect(['all','reduce','hops','pilot'].map(name=>{
    const r=byName(name)
    return [r.input,r.result.exact,r.result.mixed,r.result.byPaper.exact]
  })).toEqual([[280245,3,2,3],[285408,1,1,1],[35414,2,0,2],[56080,2,0,4]])
  const ids=['all','hops'].flatMap(name=>byName(name).result.picks.filter(p=>p.status==='exact').map(p=>p.members[0].code))
  expect(new Set(ids).size).toBe(5)
})

test('film chapters are contiguous and available without playback',()=>{
  const page=filmPage('')
  let end=0
  for(const scene of chapters){
    expect(scene.start).toBe(end)
    expect(page).toContain('data-time="'+end+'"')
    end=scene.end
  }
  expect(end).toBe(113)
  expect(page).toContain('/demo#tour')
})

test('review tasks preserve original proposals and the three reference members',()=>{
  const page=reviewPage('')
  const tasks=reviewTasks()
  for(const task of tasks){
    expect(task.rows).toHaveLength(12)
    expect(new Set(task.rows.map(r=>r.pmid)).size).toBe(12)
    expect(task.rows.filter(r=>r.code===task.code)).toHaveLength(3)
    expect(task.suggested).toHaveLength(3)
  }
  expect(tasks[1].suggested).toContain('39225258')
  expect(tasks[1].rows.filter(r=>r.code===tasks[1].code).map(r=>r.pmid)).toContain('35697255')
  expect(page).not.toContain('fetch(')
})

test('film and timed review use the demo header, background and preferences',()=>{
  for(const page of [filmPage(''),reviewPage('')]){
    expect(page).toContain('<header class="demoHeader"></header>')
    expect(page).toContain('<div class="dotWave" aria-hidden="true"></div>')
    expect(page).toContain('serendipity-theme')
    expect(page).toContain('serendipity-language')
    expect(page).toContain('backdrop-filter:var(--composer-filter)')
    expect(page).toContain('.reviewPage label:has(input:checked)')
  }
})

test('offline report script hashes still match after styling changes',async()=>{
  let checked=0
  for(const name of new Bun.Glob('*.html').scanSync(import.meta.dir+'/docs')){
    const html=await Bun.file(import.meta.dir+'/docs/'+name).text()
    if(!html.includes("script-src 'sha256-"))continue
    for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
      const hash=new Bun.CryptoHasher('sha256').update(script).digest('base64')
      expect(html.includes("script-src 'sha256-"+hash+"'"),name).toBe(true)
      checked++
    }
  }
  expect(checked).toBeGreaterThan(0)
})


test('pair correct first-time sessions only and retain mistakes in accuracy',()=>{
  const row={version:1,prior:'No',reuse:'Yes',results:[4,5].map((slot,i)=>({
    slot,assisted:i===1,seconds:12-i*3,clicks:3,missed:0,extra:0,exact:true
  }))}
  const wrong=structuredClone(row)
  Object.assign(wrong.results[1],{seconds:1,extra:1,exact:false})
  wrong.results.reverse()
  const experienced=structuredClone(row), unsure=structuredClone(row)
  experienced.results[0].seconds=17
  unsure.results[0].seconds=22
  const data=summarizeReviews([row,wrong,{...unsure,prior:'Unsure'},{...experienced,prior:'Yes'}],1)
  expect(data).toMatchObject({completed:4,abandoned:1,firstTime:2,bothCorrect:1,
    assistedFirst:1,assisted:{exact:1,extra:1,medianSeconds:5},medianManualMinusAssistedSeconds:3})
  expect(summarizeReviews([wrong]).medianManualMinusAssistedSeconds).toBeNull()
  expect(summarizeReviews([]).manual.medianSeconds).toBeNull()
  expect(()=>summarizeReviews([row,row])).toThrow()
  expect(()=>summarizeReviews([row,{...row,results:row.results.slice().reverse()}])).toThrow()
  expect(()=>summarizeReviews([{...row,results:[row.results[0],row.results[0]]}])).toThrow()
  expect(()=>summarizeReviews([row],-1)).toThrow()
})

test('the review summary can be saved without a network request',()=>{
  const page=reviewPage('')
  expect(page).toContain('id="saveSummary"')
  expect(page).toContain('review-summary.json')
  expect(page).not.toContain('fetch(')
  const empty=summarizeReviews([],2)
  expect(empty.abandoned).toBe(2)
  expect(empty.byCase.map(row=>row.assisted.count)).toEqual([0,0])
  expect(empty.byOrder.map(row=>row.manual.medianSeconds)).toEqual([null,null])
})

test('saving a local summary downloads aggregates and clears stale results after an invalid import',async()=>{
  const session={version:1,prior:'No',reuse:'Unsure',results:[4,5].map((slot,i)=>({
    slot,assisted:i===1,seconds:15-i,clicks:3,missed:0,extra:0,exact:true
  }))}
  const input={isConnected:true,files:[new Blob([JSON.stringify(session)])]}
  const save={}, fields={sessions:input,aggregate:{},abandoned:{valueAsNumber:1},saveSummary:save,begin:{addEventListener(){}}}
  let url
  const anchor={click(){url=this.href}}
  setupSummary(summarizeReviews,en=>en,{
    getElementById:id=>fields[id],addEventListener(){},createElement:()=>anchor
  })
  await input.onchange()
  expect(save.hidden).toBe(false)
  save.onclick()
  expect(anchor.download).toBe('review-summary.json')
  try{
    expect(await (await fetch(url)).json()).toEqual(summarizeReviews([session],1))
  }finally{ URL.revokeObjectURL(url) }
  input.files.push(input.files[0])
  await input.onchange()
  expect(save.hidden).toBe(true)
  expect(save.onclick).toBeNull()
})
