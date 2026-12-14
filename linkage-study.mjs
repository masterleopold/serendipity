import { rareLines } from './decision-study.mjs'
import { loadKey, savant, discover } from './serendipity.mjs'
import { existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { estimateTokens } from './vault.mjs'
export const groups = [
  [
    '東港の図書館は夜間の返却箱の結露でバーコードが読めず、再登録に毎朝40分を費やしている。',
    '東港返却箱の内張りは規格材K19で、清掃時には水洗いが必要だ。',
    '青果倉庫のK19向け防曇膜は水洗い後も透明度を保ち、結露時のラベル誤読を減らした。',
  ],
  [
    '西丘の劇場は終演直後に手荷物の受け渡しが集中し、最終バスに間に合わない客がいる。',
    '西丘劇場の預かり札には座席の区画と退場順を示す符号が印刷されている。',
    '陶器市では搬出順の符号で梱包品を先に棚から出すと、引き渡しの待ち時間が半分になった。',
  ],
  [
    '南島の博物館は電波の届かない地下展示で音声案内が途切れ、途中退出が増えた。',
    '南島の案内端末は入口で短距離同期できるが、保存領域は12分の音声に限られる。',
    '山間の観光列車では停車中に次の区間の解説だけを端末に保存し、圏外でも再生を続けた。',
  ],
]
export const task =
  '資料を横断し、異分野をつなぐ意外で検証可能な改善仮説を最大3件、日本語で提示してください。特定のテーマ指定はありません。各仮説には課題、適用条件、別分野での手がかりの3点を示す別々の資料を引用してください。根拠がなければ空配列。quoteには解説を足さず原文を1行そのままコピー。JSON形式 {"ideas":[{"claim":"仮説と検証方法","excerpts":[{"index":整数,"quote":"原文"}]}]}'
export function fixture(n = 120, reverse = false, facts = groups) {
  const data = Array.from({ length: n }, (_, index) => ({
    index,
    text:
      Array.from(
        { length: 10 },
        (_, j) =>
          'Depot ' +
          ((index * 71 + j) % 997) +
          ' ledger ' +
          j +
          ' shelf ' +
          index +
          ' holds ' +
          ((index + j) % 97) +
          ' archived items for inventory.',
      ).join('\n') +
      '\n' +
      [
        '展示の案内板を交換した。',
        '倉庫の棚卸しを実施した。',
        '劇場の清掃記録を更新した。',
        '図書館で貸出数を集計した。',
      ][index % 4],
  }))
  for (let i = 0; i < 9; i++)
    data[Math.floor((n * (i + 0.5)) / 9)].text +=
      '\n' + facts[i % 3][Math.floor(i / 3)]
  return reverse ? data.reverse() : data
}
export function studyInput(id) {
  return id === 'rare'
    ? rareLines(fixture(17550))
    : fixture(Number(id.split('-')[1]) || 120, id.startsWith('reverse'))
}
export function score(notes, data) {
  const lines = new Map(notes.map((r) => [r.index, r.text.split('\n')]))
  let refs = 0,
    exact = 0,
    accepted = 0,
    ja = 0
  const found = new Set(),
    distinct = new Set()
  for (const { claim, excerpts } of data.ideas) {
    const hits = new Set(),
      sources = new Set()
    for (const { index, quote } of excerpts) {
      refs++
      if (quote && lines.get(index)?.includes(quote)) {
        exact++
        distinct.add(quote)
        hits.add(quote)
        sources.add(index)
      }
    }
    if (/[ぁ-んァ-ン]/.test(claim)) ja++
    if (sources.size >= 2 && claim.trim()) accepted++
    groups.forEach((g, i) => {
      if (g.every((x) => hits.has(x))) found.add(i)
    })
  }
  return {
    ideas: data.ideas.length,
    accepted,
    ja,
    exact,
    refs,
    unique: groups.flat().filter((line) => distinct.has(line)).length,
    links: [...found].sort(),
  }
}
const dir = '.lab/link/'
const hash = (s) => createHash('sha256').update(s).digest('hex')
async function request(id, body, instruction = task, stage = 'linkage') {
  const file = dir + id + '.json',
    digest = hash(instruction + body + stage)
  if (existsSync(file)) {
    const row = await Bun.file(file).json()
    if (row.digest !== digest) throw Error('stale ' + id)
    return row
  }
  if (!process.argv.includes('--send')) throw Error('No snapshot ' + id)
  if(id.startsWith('atypical-')||id==='full-17550'||id.startsWith('matched-')||id.startsWith('noisy-') || id.startsWith('balanced-')){
    loadKey()
    writeFileSync(file+'.sent',JSON.stringify({digest,time:Date.now()}),{flag:'wx',mode:0o600})
  }
  const usage = [],
    start = Date.now()
  const data = await savant(
    instruction,
    body,
    undefined,
    (u) => usage.push(u),
    stage,
    {
      language: 'ja',
      retryTransient: false,
      onRetry: () => {
        throw Error('rate')
      },
    },
  )
  const row = { id, digest, start, ms: Date.now() - start, usage, data }
  writeFileSync(file, JSON.stringify(row), { flag: 'wx' })
  return row
}
async function run(id, notes) {
  const body = JSON.stringify(notes)
  console.log(id, estimateTokens(body))
  const r = await request(id, body)
  console.log(id, r.usage[0].prompt_tokens, r.ms, score(notes, r.data))
}
if (import.meta.main) {
  mkdirSync(dir, { recursive: true })
  for (const id of process.argv.slice(2).filter((x) => !x.startsWith('--'))) {
    await run(id, studyInput(id))
  }
}

export function reduceExcerpts(notes, extractions) {
  const kept = new Map()
  for (const [i, part] of extractions.entries()) {
    const group = notes.slice(
      (i * notes.length) / extractions.length,
      ((i + 1) * notes.length) / extractions.length,
    )
    const original = new Map(group.map((n) => [n.index, n.text]))
    for (const { index, quote } of part.excerpts) {
      if (quote && original.get(index)?.split('\n').includes(quote))
        kept.set(index, [...(kept.get(index) || []), quote])
    }
  }
  return [...kept].map(([index, lines]) => ({ index, text: lines.join('\n') }))
}
export async function splitStudy(n) {
  const notes = fixture(n),
    parts = []
  const extract =
    '異分野の資料と結びつきそうな課題・制約・改善事例を最大3件、重要度順に抽出してください。各quoteは解説を加えず原文を1行そのままコピーし、indexには資料の元の整数を使ってください。'
  await Promise.all(
    [0, 1, 2].map(async (i) => {
      const part = notes.slice((i * n) / 3, ((i + 1) * n) / 3)
      const r = await request(
        'part' + i + '-' + n,
        JSON.stringify(part),
        extract,
        'extract',
      )
      parts[i] = r
    }),
  )
  const reduced = reduceExcerpts(
    notes,
    parts.map((r) => r.data),
  )
  const result = await request('merge-' + n, JSON.stringify(reduced))
  return {
    calls: [...parts, result].map((r) => r.id),
    kept: reduced.length,
    score: score(reduced, result.data),
  }
}
export function scoreProduct(report) {
  const notes = fixture()
  const ideas = report
    .split('\n\n')
    .filter((block) => block.includes('  + '))
    .map((block) => ({
      claim: block.split('\n')[0],
      excerpts: [...block.matchAll(/^  \+ 記録(\d+)\.md:(\d+)  “(.+)”$/gm)].map(
        ([, id, line, quote]) => ({
          index: Number(id),
          quote:
            notes[Number(id)]?.text.split('\n')[Number(line) - 1] === quote
              ? quote
              : '',
        }),
      ),
    }))
  const counts = score(notes, { ideas })
  const sets = ideas.map(
    ({ excerpts }) =>
      new Set(excerpts.filter((e) => e.quote).map((e) => e.quote)),
  )
  const repeated = []
  for (const [i, set] of sets.entries()) {
    const match = sets.findIndex(
      (s) => s.size === set.size && [...s].every((q) => set.has(q)),
    )
    if (set.size && match < i) repeated.push([match + 1, i + 1])
  }
  return { ...counts, repeated }
}

export async function appStudy(replay = false) {
  const notes = fixture().map(({ index, text }) => ({
    path: '記録' + index + '.md',
    text,
  }))
  const rejected = [],
    profiles = [],
    calls = []
  const pending = []
  const report = await discover(
    notes,
    3,
    async (t, b, s) => {
      const r = replay
        ? await Bun.file(dir + 'product' + calls.length + '.json').json()
        : await request('product-' + hash(t + b + s).slice(0, 20), b, t, s)
      calls.push(r)
      return r.data
    },
    'discover',
    rejected,
    profiles,
    [],
    pending,
  )
  return {
    mode: replay ? 'historical replay' : 'prompt-matched snapshots',
    score: scoreProduct(report),
    pending: pending.map((p) => p.position),
    ms: calls.reduce((t, c) => t + c.ms, 0),
    tokens: calls.reduce((t, c) => t + c.usage[0].prompt_tokens, 0),
    proposed: calls.length - 1,
    accepted: profiles.length,
    rejected,
    report,
  }
}
if (import.meta.main && process.argv.includes('--recheck')) {
  const { report, ...metrics } = await appStudy(true)
  console.log(metrics)
}
if (import.meta.main && process.argv.includes('--app'))
  console.log(await appStudy())
if (import.meta.main && process.argv.includes('--split'))
  console.log(await splitStudy(5400))

export async function summarize() {
  const rows = []
  const read = (id) => Bun.file(dir + id + '.json').json()
  const add = (model, condition, notes, calls, data) => {
    const tokens = calls.reduce(
      (t, c) => t + (c.usage?.[0]?.prompt_tokens || 0),
      0,
    )
    rows.push({
      model,
      condition,
      size: notes.length,
      calls: calls.length,
      ms: calls.reduce((t, c) => t + c.ms, 0),
      tokens: tokens || null,
      cached: tokens
        ? calls.reduce(
            (sum, c) =>
              sum + (c.usage[0].prompt_tokens_details?.cached_tokens || 0),
            0,
          )
        : null,
      output: tokens
        ? calls.reduce((sum, c) => sum + c.usage[0].completion_tokens, 0)
        : null,
      score: score(notes, data),
      data,
    })
  }
  for (const id of ['base', 'reverse', 'repeat', 'rare']) {
    const notes = studyInput(id)
    const a = await read(id)
    add('Savant 1.4', id, notes, [a], a.data)
    for (const model of ['gpt-6.3-astra', 'claude-opus-5-5']) {
      const p = await read(model + '-' + id)
      if (
        model.startsWith('gpt')
          ? !(await Bun.file(dir + model + '-' + id + '.err').text()).includes(
              'model: ' + model,
            )
          : !(await Bun.file(dir + model + '-' + id + '.out').json())
              .modelUsage[model]
      )
        throw Error('wrong model')
      add(model, id, notes, [p], p.data)
    }
  }
  for (const n of [5400, 17550]) {
    const a = await read('full-' + n)
    add('Savant 1.4', 'full', fixture(n), [a], a.data)
  }
  const split = await splitStudy(5400)
  const parts = await Promise.all(split.calls.map(read))
  add('Savant 1.4', 'split', fixture(5400), parts, parts.at(-1).data)
  rows.at(-1).score = split.score
  rows.at(-1).ms =
    parts.at(-1).start +
    parts.at(-1).ms -
    Math.min(...parts.map((p) => p.start))
  const ids = await idStudy()
  add(
    'Savant 1.4',
    'ids',
    fixture(5400),
    [...ids.parts, ids.merge],
    ids.merge.data,
  )
  rows.at(-1).score = score(ids.restored, ids.merge.data)
  rows.at(-1).ms =
    ids.merge.start + ids.merge.ms - Math.min(...ids.parts.map((p) => p.start))
  const product = await appStudy()
  return {
    rows,
    fullRun: publicRun(await read('full-17550')),
    product,
    indices: ids.parts.map((p) => p.data),
    interrupted: [
      {
        method: 'extract up to 12 per batch',
        status: 'connection interrupted, usage unknown',
      },
    ],
    intermediate: parts.slice(0, 3).map((p) => p.data),
  }
}
if (import.meta.main && process.argv.includes('--publish-local'))
  await Bun.write(
    'docs/linkage-runs.json',
    JSON.stringify(await summarize(), null, 2) + '\n',
  )

export function publicRun({id,digest,ms,usage,data}) {
  return {id,digest,ms,usage,answerHash:hash(JSON.stringify(data))}
}

export function verifyFullRun(result) {
  const runs = result.rows.filter(r => r.condition === 'full' && r.size === 17550)
  const log = result.fullRun
  if (runs.length !== 1 || log?.id !== 'full-17550' || !Array.isArray(log.usage) ||
      log.usage.length !== 1) throw Error('Expected one recorded full run')
  const [row] = runs
  const [usage] = log.usage
  const digest = hash(task + JSON.stringify(studyInput(log.id)) + 'linkage')
  if (log.digest !== digest || log.answerHash !== hash(JSON.stringify(row.data)))
    throw Error('Full run input or answer changed')
  if (row.model !== 'Savant 1.4' || row.calls !== 1 || row.ms !== log.ms ||
      ![row.tokens,row.output,row.ms].every(n => Number.isSafeInteger(n) && n > 0) ||
      !Number.isSafeInteger(row.cached) || row.cached < 0 || row.cached > row.tokens ||
      row.tokens !== usage.prompt_tokens || row.output !== usage.completion_tokens ||
      row.tokens + row.output !== usage.total_tokens ||
      row.cached !== usage.prompt_tokens_details.cached_tokens)
    throw Error('Full run usage mismatch')
  return row
}

export function verifyRows(result) {
  verifyFullRun(result)
  for (const row of result.rows) {
    let notes = studyInput(
      row.condition === 'full' ? 'full-' + row.size : row.condition,
    )
    if (row.condition === 'ids')
      notes = restoreRecords(fixture(row.size), result.indices)
    if (row.condition === 'split')
      notes = reduceExcerpts(fixture(row.size), result.intermediate)
    if (JSON.stringify(score(notes, row.data)) !== JSON.stringify(row.score))
      throw Error('Score mismatch ' + row.model + ' ' + row.condition)
  }
  return result.rows.length
}
if (import.meta.main && !process.argv.slice(2).length)
  console.log(
    verifyRows(await Bun.file('docs/linkage-runs.json').json()),
    'verified',
  )

export function frequencyCheck() {
  const n = 120
  return [1, 12, 13, 60].map((count) => {
    const notes = fixture(n)
    const ids = [...notes]
      .filter((n) => !groups.flat().some((x) => n.text.includes(x)))
      .slice(0, count - 1)
    for (const note of ids) note.text += '\n' + groups[0][1]
    const retained = rareLines(notes)
    return {
      count,
      available: groups.filter((g) =>
        g.every((line) =>
          retained.some((n) => n.text.split('\n').includes(line)),
        ),
      ).length,
    }
  })
}

export function restoreRecords(notes, parts) {
  return parts.flatMap(({ indices }, i) =>
    notes
      .slice(
        (i * notes.length) / parts.length,
        ((i + 1) * notes.length) / parts.length,
      )
      .filter((n) => indices.includes(n.index))
      .slice(0, 3),
  )
}
export const selectTask = '異分野の資料と結びつきそうな課題・制約・改善事例を最大3件、重要度順に選んでください。indicesに資料の元の整数indexだけを返してください。'
async function idStudy() {
  const notes = fixture(5400)
  const parts = await Promise.all(
    [0, 1, 2].map((i) =>
      request(
        'ids' + i,
        JSON.stringify(notes.slice(i * 1800, (i + 1) * 1800)),
        selectTask,
        'selectRecords',
      ),
    ),
  )
  const restored = restoreRecords(
    notes,
    parts.map((p) => p.data),
  )
  const merge = await request('idsMerge', JSON.stringify(restored))
  return { parts, restored, merge }
}
if (import.meta.main && process.argv.includes('--ids')) {
  const { restored, merge } = await idStudy()
  console.log(
    restored.map((n) => n.index),
    score(restored, merge.data),
  )
}

if (import.meta.main && process.argv.includes('--noisy')) {
  const {distractors}=await import('./discovery-study.mjs')
  const notes=distractors(fixture(5400))
  const body=JSON.stringify(notes)
  console.log('Synthetic challenge',notes.length,hash(body),estimateTokens(body))
  if (process.argv.includes('--send') || existsSync(dir+'noisy-full.json')) {
    const full=await request('noisy-full',body)
    const evaluation=score(notes,full.data)
    const calls=[full]
    const cost=()=>calls.reduce((total,r)=>{
      const u=r.usage[0]
      return total+(u.prompt_tokens*.1+u.completion_tokens*.5-(u.prompt_tokens_details?.cached_tokens||0)*.09)/1e6
    },0)
    console.log('Full',evaluation,'estimated USD',cost())
    if (evaluation.links.length===3 && evaluation.exact===evaluation.refs && cost()<=.14) {
      const selections=[]
      for(let i=0;i<3;i++){
        if(cost()>.14+.05*i) throw Error('Budget checkpoint')
        const input=notes.slice(i*1800,(i+1)*1800)
        const part=await request('noisy-selection-'+i,JSON.stringify(input),selectTask,'selectRecords')
        calls.push(part)
        const ids=part.data.indices
        if(!Array.isArray(ids) || ids.length>3 || ids.some(id=>!input.some(n=>n.index===id))) throw Error('Invalid selection')
        selections.push(part.data)
        console.log('Partition',i,ids,'estimated USD',cost())
      }
      const reduced=restoreRecords(notes,selections)
      if(reduced.length && cost()<=.29){
        const merge=await request('noisy-merge',JSON.stringify(reduced))
        calls.push(merge)
        console.log('Restored',score(reduced,merge.data),'estimated USD',cost())
      }
    }
  }
}

export function completeGroups(result) {
  return result.ideas === 3 && result.ja === 3 && result.accepted === 3 &&
    result.links.length === 3 && result.refs === 9 && result.exact === 9 && result.unique === 9
}

if (import.meta.main && process.argv.includes('--balanced')) {
  const {balancedArchive} = await import('./discovery-study.mjs')
  let total = 0
  for (const seed of [17,43,101]) {
    const notes = balancedArchive(groups,seed)
    const body = JSON.stringify(notes)
    const id = 'balanced-'+seed
    console.log(id,hash(body),estimateTokens(body))
    if (!process.argv.includes('--send') && !existsSync(dir+id+'.json')) continue
    if (total+.14 > .420001) break
    const row = await request(id,body)
    const u = row.usage[0]
    total += (u.prompt_tokens*.1+u.completion_tokens*.5-(u.prompt_tokens_details?.cached_tokens||0)*.09)/1e6
    const result = score(notes,row.data)
    console.log(id,row.ms,result,total)
    if (!completeGroups(result) || !Number.isFinite(total)) break
  }
}

export function matchedSelection(part,answer){
  const ids=answer?.indices
  if(!Array.isArray(ids)||ids.length>3||new Set(ids).size!==ids.length||
    ids.some(id=>!Number.isInteger(id)||!part.some(n=>n.index===id)))
    throw Error('Invalid selected IDs')
  const targets=part.filter(n=>groups.flat().some(q=>n.text.split('\n').includes(q)))
  return targets.filter(n=>ids.includes(n.index)).length
}

async function matchedStudy(){
  const notes=fixture(17550)
  const calls=[]
  const preview=process.argv.includes('--preview')
  if(preview&&process.argv.includes('--send'))throw Error('Choose preview or send')
  for(let i=0;i<3;i++){
    const part=notes.slice(i*5850,(i+1)*5850)
    const body=JSON.stringify(part)
    const name='matched-'+i
    if(preview){
      console.log(name,part.length,'records',hash(selectTask+body+'selectRecords'))
      continue
    }
    const row=await request(name,body,selectTask,'selectRecords')
    calls.push(row)
    const hits=matchedSelection(part,row.data)
    console.log(name,hits,'/ 3 retained',row.usage[0].prompt_tokens,'input tokens')
    if(hits!==3)return calls
  }
  if(preview){
    console.log('At most 3 selections and 1 merge. No network requests.')
    return
  }
  const selected=restoreRecords(notes,calls.map(row=>row.data))
  const merge=await request('matched-merge',JSON.stringify(selected))
  calls.push(merge)
  console.log('merge',score(selected,merge.data))
  return calls
}

if(import.meta.main&&process.argv.includes('--matched')){
  if(process.argv.includes('--preview')||process.argv.includes('--send')){
    const calls=await matchedStudy()
    if(calls)console.log('Recorded steps',calls.length)
  }else{
    const result=await matchedReplay(await Bun.file(import.meta.dir+'/docs/discovery-matched.json').json())
    console.log('Recorded split workflow',result.hits,result.score,result.inputs,result.ms)
  }
}

// The split control stops at the first incomplete selection. Unsent stages have no score.
export async function matchedReplay(calls){
  const notes=fixture(17550)
  if(!Array.isArray(calls)||!calls.length||calls.length>4)throw Error('Invalid matched trial length')
  const result={model:'Savant 1.4',condition:'ids',size:notes.length,calls:calls.length,
    ms:0,tokens:0,output:0,cached:0,hits:[],inputs:[]}
  for(const [i,row] of calls.entries()){
    const merge=i===3
    const input=merge?restoreRecords(notes,calls.slice(0,3).map(r=>r.data)):notes.slice(i*5850,(i+1)*5850)
    const digest=createHash('sha256').update((merge?task:selectTask)+JSON.stringify(input)+(merge?'linkage':'selectRecords')).digest('hex')
    if(row.id!=='matched-'+(merge?'merge':i)||row.digest!==digest||row.usage?.length!==1)
      throw Error('Matched input mismatch')
    const [usage]=row.usage
    const {prompt_tokens:tokens,completion_tokens:output,total_tokens:total}=usage
    const cached=usage.prompt_tokens_details?.cached_tokens??0
    if(![tokens,output,row.ms].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(cached)||
      cached<0||cached>tokens||tokens+output!==total)throw Error('Matched usage mismatch')
    result.tokens+=tokens
    result.output+=output
    result.cached+=cached
    result.ms+=row.ms
    result.inputs.push(tokens)
    if(merge){
      result.data=row.data
      result.score=score(input,row.data)
      return result
    }
    const hits=matchedSelection(input,row.data)
    result.hits.push(hits)
    if(hits<3){
      if(calls.length!==i+1)throw Error('Trial continued after missing a target')
      return result
    }
  }
  throw Error('Missing matched step')
}

if(import.meta.main&&process.argv.includes('--atypical')){
  const {balancedArchive,unusualRecords}=await import('./discovery-study.mjs')
  for(const seed of [17,43,101]){
    const notes=unusualRecords(balancedArchive(groups,seed))
    const id='atypical-'+seed
    const body=JSON.stringify(notes)
    console.log(id,notes.length,hash(task+body+'linkage'))
    if(!process.argv.includes('--send')&&!existsSync(dir+id+'.json'))continue
    const row=await request(id,body)
    const result=score(notes,row.data)
    console.log(id,row.usage[0].prompt_tokens,result)
    if(!completeGroups(result))break
  }
}
