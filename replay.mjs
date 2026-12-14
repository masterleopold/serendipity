import {readFileSync} from 'node:fs'
import { stressSummary, auditStress } from './stress.mjs'
import {
  groups,
  fixture,
  verifyRows,
  task,
  scoreProduct,
  score,
} from './linkage-study.mjs'
import { rareLines } from './decision-study.mjs'
import { compareInput } from './vault.mjs'
import { revision } from './archive-coverage.mjs'

// Keep answer keys out of the search query and score only literal input coverage.
export function ablate(variant, controls) {
  const rows = fixture(120)
  const keys = rows
    .filter((n) => n.text.split('\n').length === 12)
    .map((n) => n.text.split('\n').at(-1))
  const groups = [0, 1, 2].map((i) => [keys[i], keys[i + 3], keys[i + 6]])
  if (variant === 'reverse') rows.reverse()
  if (variant === 'repeat')
    for (const n of rows.slice(0, 14)) n.text += '\n' + keys[3]
  if (variant === 'absent')
    for (const n of rows) n.text = n.text.replace(keys[3], '')
  if (variant === 'decoys')
    for (const n of rows.slice(0, 40))
      n.text += '\n課題、適用条件、検証可能な改善仮説。K19は別の建物の番号。'
  const notes = rows.map((n) => ({
    path: String(n.index),
    text: n.text,
    line: 1,
  }))
  return [...controls, 'rare', 'oracle'].map((method) => {
    const input =
      method === 'full'
        ? notes
        : method === 'oracle'
          ? notes.filter((n) =>
              keys.some((k) => n.text.split('\n').includes(k)),
            )
          : method === 'rare'
            ? rareLines(notes)
            : compareInput(notes, task, method)
    const lines = new Set(input.flatMap((n) => n.text.split('\n')))
    return {
      method,
      records: input.length,
      passages: keys.filter((k) => lines.has(k)).length,
      links: groups.filter((g) => g.every((k) => lines.has(k))).length,
    }
  })
}
export function checkedPatentStudy(study) {
  for (const run of study.runs) {
    run.references = run.anchors.map((key, i) => {
      if (run.suite === 'cycles') return { element: i, id: key }
      const [element, doc] = key.split('-').map(Number)
      return { element, id: run.documents[doc] }
    })
    if (
      run.references.length !== 4 ||
      run.summaries.length !== run.queries.length * 2
    )
      throw Error('Incomplete comparison')
    for (const [j, row] of run.summaries.entries()) {
      if (
        row.index !== Math.floor(j / 2) ||
        row.method !== ['full', 'tfidf'][j % 2] ||
        row.evidence.length !== 4 ||
        row.input.some((id) => !run.documents.includes(id)) ||
        run.references.some(
          ({ element, id }, i) =>
            !run.queries[row.index][element] ||
            !/^[A-Z]{2}[A-Z0-9]+$/.test(id) ||
            (row.evidence[i] && !row.input.includes(id)),
        ) ||
        row.included !==
          run.references.filter((r) => row.input.includes(r.id)).length ||
        row.hits !== row.evidence.filter(Boolean).length
      )
        throw Error('Inconsistent patent results')
    }
  }
  return study
}

export function pairedEvidence(study) {
  const sets = study.runs || study.studies
  return sets.flatMap((set, group) => {
    const rows = set.summaries || study.rows.filter(r => r.topic === group)
    const ids = set.references?.map(r => r.id) || set.refs.map(r => r[0])
    if (rows.length !== set.queries.length * 2) throw Error('Incomplete pairs')
    return set.queries.map((_, index) => {
      const pair = rows.filter(r => r.index === index)
      const [a, b] = ['full', 'tfidf'].map(method => pair.find(r => r.method === method))
      const matches = r => r.evidence?.map(Boolean) || r.status.map(s => s === 'matched')
      if (pair.length !== 2 || !a || !b || a.skipped ||
          ids.some(id => !a.input.includes(id)) ||
          pair.some(r => matches(r).length !== ids.length ||
            ids.some((id, i) => matches(r)[i] && !r.input.includes(id))))
        throw Error('Invalid pair')
      const full = matches(a)
      const ranked = matches(b)
      const outcomes = ids.map((id, i) => {
        if (b.skipped) return 'skipped'
        if (!full[i]) return ranked[i] ? 'ranked' : 'neither'
        if (ranked[i]) return 'both'
        return b.input.includes(id) ? 'present' : 'outside'
      })
      return { group, index, outcomes }
    })
  })
}

export function linkMetrics(row) {
  const n = row.score.links.length
  const savant = row.model === 'Savant 1.4'
  const usd = !row.tokens ? null : savant
    ? ((row.tokens - row.cached) * 0.1 + row.cached * 0.01 + row.output * 0.5) / 1e6
    : (row.tokens * 8 + row.write30 * 2 + row.output * 40) / 1e6
  return { usd, perLink: n && usd !== null ? usd / n : null, seconds: n ? row.ms / 1000 / n : null }
}

export async function buildReplay(sets, controls, replies = [], destination = 'docs/replay.html', comparisonTools, publicJobs) {
  const saved = await Bun.file('docs/linkage-runs.json').json()
  verifyRows(saved)
  const run = saved.rows.find((r) => r.condition === 'full' && r.size === 17550)
  const records = fixture(run.size)
  const ideas = [...run.data.ideas]
    .sort((a, b) => a.excerpts[0].index - b.excerpts[0].index)
    .map((idea) => ({
      ...idea,
      excerpts: idea.excerpts.map((ref) => {
        const record = records[ref.index]
        if (!record.text.split('\n').includes(ref.quote))
          throw Error('Unverified replay')
        return { ...ref, source: record.text }
      }),
    }))
  const variants = ['base', 'reverse', 'repeat', 'decoys', 'absent'].map(
    (name) => ({ name, rows: ablate(name, controls) }),
  )
  const scale = await Bun.file('docs/linkage-460.json').json()
  const { payload: makeRequest } = await import('./subq.mjs')
  const notes = fixture(460)
  const { messages, response_format } = makeRequest(task, JSON.stringify(notes), 'linkage', undefined, 'ja')
  const digest = new Bun.CryptoHasher('sha256').update(JSON.stringify({ messages, response_format })).digest('hex')
  if (scale.length !== 3 || new Set(scale.map(r => r.model)).size !== 3 ||
      scale.some(r => r.digest !== digest)) throw Error('Mismatched scale input')
  const rows = [...saved.rows, ...scale.map(r => ({
    ...r, condition: 'full', calls: 1, size: 460, score: score(notes, r.data),
  }))].map(
    ({ model, condition, size, calls, ms, tokens, output, score, cached, write30 }) => ({
      ...linkMetrics({model, ms, tokens, output, score, cached, write30}),
      model,
      condition,
      size,
      calls,
      ms,
      tokens,
      output,
      score,
    }),
  )
  const literature = await Bun.file('docs/literature-results.json').json()
  const patents = checkedPatentStudy(await Bun.file('docs/patent-study-results.json').json())
  const { cases, compare, summarize } = comparisonTools ?? await import('./model-comparison.mjs')
  const requests = await cases()
  const { results } = await compare(requests, replies)
  const comparisons = {}
  for (const domain of ['literature', 'patents']) {
    const belongs = row => row.id.startsWith('literature-') === (domain === 'literature')
    comparisons[domain] = summarize(requests.filter(belongs), results.filter(belongs))
  }
  const compact = await Bun.file('docs/public-locations.json').exists()
  const measurements = Bun.file(compact ? 'docs/public-locations.json' : 'docs/public-results.json')
  const publicResults = await measurements.exists() ? await measurements.json() : []
  if (publicResults.length) {
    const prepare = async () => (await import('./public-study.mjs')).prepare(compact)
    const jobs = publicJobs?.some(j => !!j.decode) === compact ? publicJobs : await prepare()
    if (publicResults.length !== jobs.length || jobs.some((job,i) => {
      const row = publicResults[i]
      return job.digest !== row.digest || job.domain !== row.domain || job.method !== row.method ||
        job.size !== row.size || (row.status !== null && row.status.length !== (job.domain === 2 ? 2 : 4))
    })) throw Error('Public comparison has changed')
  }
  const sourceSets = await Bun.file('docs/public-coverage.json').json()
  const batchFile = Bun.file('docs/public-batches.json')
  const batch = compact && await batchFile.exists() ? await batchFile.json() : null
  if (batch && batch.digest !== new Bun.CryptoHasher('sha256').update(JSON.stringify(sourceSets)).digest('hex'))
    throw Error('Changed batch comparison')
  const data = {
    publicResults, compact, batchRows: batch?.rows ?? [],
    literature, patents, comparisons,
    publicSets: sourceSets,
    pairs: { patents: pairedEvidence(patents), literature: pairedEvidence(literature) },
    groups,
    runs: auditStress(await Bun.file('docs/stress-savant-dec12.json').json()),
    follow: auditStress(await Bun.file('docs/stress-paired-dec12.json').json()),
    stress: stressSummary(['full', 'keyword', 'tfidf', 'rare']),
    before: (await Bun.file('.lab/peps/pep-0690.rst').text())
      .split('\n')
      .slice(17, 19)
      .join('\n'),
    after: (await Bun.file('.lab/peps/pep-0810.rst').text())
      .split('\n')
      .slice(1058, 1063)
      .join('\n'),
    product: scoreProduct(saved.product.report),
    sets,
    controls,
    variants,
    rows,
    ideas,
    revision,
    task,
  }
  await Bun.write(destination, await renderReplay(data))
}

export function demoTemplate(template=readFileSync(import.meta.dir + '/index.html','utf8')) {
  const css = template.match(/<style>([\s\S]*?)<\/style>/)[1]
  const navigation = template.match(/function installDotLight\([\s\S]*?function demoHeader\([\s\S]*?\n      }/)[0]
  return {css, navigation}
}

export async function renderReplay(data) {
  const payload = JSON.stringify(data).replaceAll('<', '\\u003c')
  const {css, navigation} = await demoTemplate()
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Serendipity · Discovery Replay</title><style>${css}
  #replay {
    --metric:500 clamp(1.2rem,3vw,2.35rem)/1.15 var(--sans);
    --replay-copy:44rem;
    --frame:1px solid var(--edge);
    display:grid;grid-template-columns:minmax(0,1fr);gap:var(--gap);min-width:0;
  }
  #replay section {display:grid;grid-template-columns:minmax(0,1fr);gap:var(--sm);min-width:0}
  #replay :is(h1,h2,p,blockquote) {margin:0;overflow-wrap:anywhere}
  #replay pre {white-space:pre-wrap;overflow-wrap:anywhere;font:var(--meta)}
  #replay .sheet {min-width:0;overflow:auto;background:var(--panel);border:var(--rule);border-radius:var(--rad)}
  #replay .sheet th {background:var(--surface);color:var(--ink)}
  #replay .sheet td {font-variant-numeric:tabular-nums}
  #replay .sheet tr:last-child td {border-bottom:0}
  #replay table {width:100%;border-collapse:collapse;font:var(--meta)}
  #replay :is(td,th) {text-align:left;border-bottom:var(--rule);padding:var(--sm);white-space:nowrap}
  #replay :is(label,select) {min-width:0;max-width:100%}
  #replay .row {justify-content:flex-start;gap:var(--tiny)}
  #replay button {white-space:normal;min-height:var(--touch);padding:var(--tiny) var(--sm);font:var(--meta)}
  #replay :is([aria-pressed=true],.primary) {background:var(--key);color:var(--on-key);border-color:transparent}
  #replay .primary {font:var(--font);padding:var(--sm) var(--gap)}
  #replay .primary:hover {background:var(--key-hover)}
  #replay .strip {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--col)),1fr));gap:var(--sm)}
  #replay .strip>div {
    padding:var(--gap);border-radius:var(--rad);border:var(--frame);background:var(--panel);
    display:grid;align-content:start;grid-template-columns:minmax(0,1fr);gap:var(--sm);min-width:0;
  }
  #replay .strip>.missing {border-color:var(--warn)}
  #replay .missing blockquote {color:var(--muted);text-decoration:line-through}
  #replay .rail, #replay .metrics {
    display:flex;justify-self:center;max-width:100%;padding:var(--tiny);gap:var(--tiny);
    background:var(--glass);border:var(--frame);border-radius:var(--circle);backdrop-filter:blur(var(--haze));
  }
  #replay .rail button {border:0}
  #replay .rail button[aria-pressed=false] {color:var(--muted);background:transparent}
  #replay .rail button[aria-pressed=false]:hover {color:var(--ink);background:var(--accent-wash)}
  #replay .demoMenu {display:none}
  #replay .replayHero {
    position:relative;text-align:center;justify-items:center;gap:var(--gap);background:transparent;border:none;padding-inline:0;
    padding-block:var(--gap);
  }
  #replay section:empty {display:none}
  #replay .replayHero p, #replay .caseCopy {max-width:var(--replay-copy);text-wrap:balance;color:var(--ink)}
  #replay .metrics {
    width:min(100%,var(--prose));border-radius:var(--curve);padding:var(--gap) 0;
    gap:0;
  }
  #replay .metrics>div {flex:1;display:grid;align-content:start;gap:var(--tiny);font:var(--meta);color:var(--muted)}
  #replay .metrics>div+div {border-inline-start:var(--frame)}
  #replay .metrics b {font:var(--metric);letter-spacing:var(--tight);color:var(--ink)}
  #replay .question {border:0;padding:0;margin:0;max-width:100%}
  #replay .question summary {color:var(--ink);padding:var(--tiny) var(--sm);border-radius:var(--circle);background:var(--glass)}
  #replay .question p {margin-top:var(--sm);text-align:left;background:var(--panel);padding:var(--gap);border-radius:var(--rad)}
  #replay .caseCopy {text-align:center;justify-self:center}
  #replay .cases button {min-width:var(--art)}
  #replay .records>div {grid-template-rows:auto 1fr auto auto;border-radius:var(--rad)}
  #replay .records strong {font:var(--meta);color:var(--brand);display:flex;align-items:center;gap:var(--tiny)}
  #replay .records strong::before {content:'';width:var(--tiny);aspect-ratio:1;border-radius:var(--circle);background:currentColor}
  #replay .records blockquote {font:var(--font);color:var(--ink);line-height:1.8}
  #replay .records details {margin:0}
  #replay .records summary {padding-block:var(--tiny)}
  #replay [role=status] {font:var(--heading)}
  @media (max-width:68rem) {
    #replay .demoTabs {display:none}
    #replay .demoMenu {display:flex;align-items:center;justify-content:center;gap:var(--sm);margin:0}
    #replay .demoMenu select {border-radius:var(--circle);padding-block:var(--tiny);min-height:var(--touch)}
  }
  @media (max-width:44rem) {
    #replay .replayHero {padding-block:var(--sm) var(--lg);gap:var(--sm)}
    #replay .metrics {padding-block:var(--sm)}
    #replay .metrics>div {flex:auto}
    #replay .cases button {min-width:0}
    #replay .cases {gap:0}
    #replay .cases button {padding-inline:var(--sm)}
  }
  @media (prefers-reduced-motion:no-preference) {
    #replay .records {animation:arrive .3s ease-out}
  }
  #replay {padding-bottom:var(--xl)}
  #replay > .demoTabs {margin-bottom:var(--sm)}
  #replay > h1 {font:var(--page-title);letter-spacing:var(--tight);margin-top:var(--gap)}
  #replay > h1 + p {font:var(--deck);max-width:var(--prose);text-wrap:pretty}
  #replay > h2 {margin-top:var(--gap);text-wrap:balance}
  #replay > :is(p,small) {max-width:var(--prose);text-wrap:pretty}
  #replay > :is(details,section:not(.replayHero)) {margin:0}
  #replay > button {justify-self:start;min-width:var(--field-label)}
  #replay .sheet {scrollbar-color:var(--brand) var(--surface)}
  #replay .sheet :is(th,td):not(:first-child) {text-align:right}
  #replay .sheet :is(th,td):first-child {position:sticky;left:0;background:var(--panel);border-right:var(--rule)}
  #replay .sheet th:first-child {background:var(--surface)}
  #replay .sheet tr:first-child th {color:var(--muted)}
  #replay .sheet tr:nth-child(even) td {background:var(--surface)}
  #replay .sheet tr:hover td {background:var(--selected-surface)}
  #replay .sheet:focus-visible {outline:var(--ring)}
  #replay .replayHero p {color:var(--muted);font:var(--deck)}
  #replay .replayHero .metrics b {font-variant-numeric:tabular-nums}
  #replay .replayHero .question summary {background:none;color:var(--brand)}
  #replay .cases {margin-top:var(--sm)}
  #replay .records {align-items:stretch}
  #replay .records button {background:var(--surface)}
  #replay .records + [role=status] {padding-top:var(--gap);border-top:var(--rule)}
  #replay .challengeBox,#replay .forecast {justify-self:center;width:min(100%,var(--prose));padding:var(--lg);gap:var(--gap)}
  #replay .challengeBox .query {display:flex;gap:var(--sm)}
  #replay .challengeBox input {min-width:0;flex:1}
  #replay .challengeBox .primary {border-radius:var(--circle)}
  #replay .challengeBox > button {justify-self:center;color:var(--control-ink);background:var(--surface)}
  #replay .challengeBox details {margin-top:var(--sm)}
  #replay .challengeBox small {color:var(--muted)}
  #replay .forecast blockquote {font:var(--deck);padding:var(--gap);background:var(--surface);border-radius:var(--rad);color:var(--ink)}
  #replay .forecast .row button {flex:auto;background:var(--surface)}
  #replay .forecast .row button:hover {background:var(--selected-surface);border-color:var(--brand)}
  #replay:has(.challengeBox,.forecast) > :is(h1,h1 + p) {text-align:center;justify-self:center;text-wrap:balance}
  #replay .compareExtras {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(var(--col),100%),1fr));gap:var(--sm)}
  #replay .compareExtras:has(details[open]) {grid-template-columns:minmax(0,1fr)}
  #replay .compareExtras details {margin:0;min-width:0;background:var(--panel);border:var(--rule);border-radius:var(--rad);padding:var(--sm)}
  #replay .compareExtras summary {cursor:pointer}
  #replay .rankControls {background:var(--panel);border-radius:var(--rad);border:var(--rule);padding:var(--gap)}
  #replay .rankControls label {flex:1;display:flex;align-items:center;gap:var(--sm);flex-wrap:wrap;margin:0}
  #replay .rankControls input {flex:1;min-width:var(--field-label);accent-color:var(--key)}
  #replay .rankList {display:grid;gap:var(--tiny)}
  #replay .rankList p {background:var(--panel);padding:var(--sm) var(--gap);border-radius:var(--sm);font:var(--meta)}
  #replay .rankList p strong {font:var(--meta);color:var(--art-business)}
  #replay .rankList p span {color:var(--warn)}
  @media(max-width:44rem) {
    #replay {gap:var(--sm)}
    #replay > h1 {margin-top:var(--sm)}
    #replay .demoMenu {justify-content:space-between;font:var(--meta);color:var(--muted)}
    #replay .demoMenu select {flex:1;width:auto;font:var(--meta)}
    #replay .sheet :is(th,td) {padding:var(--sm) var(--tiny)}
    #replay .sheet :is(th,td):first-child {min-width:min(var(--field-label),32vw);max-width:var(--field-label);white-space:normal;overflow-wrap:break-word}
    #replay .replayHero {gap:var(--sm)}
    #replay .challengeBox,#replay .forecast {padding:var(--sm);gap:var(--sm)}
    #replay .challengeBox .query {gap:var(--tiny)}
    #replay .challengeBox .query > * {padding:var(--tiny) var(--sm)}
    #replay .challengeBox > button {justify-self:stretch}
    #replay .rankControls {padding:var(--sm)}
    #replay .rankControls label {flex-basis:100%}
    #replay .rankList p {padding:var(--sm)}
  }
  #replay .challengeBox > [role=status]:empty {display:none}
  @media(max-width:23rem) {
    #replay .forecast .row {display:grid;grid-template-columns:1fr}
  }
 </style><body class="replayPage"><div class="dotWave" aria-hidden="true"></div><main id="replay"></main><script>${navigation}\n(${replay.toString()})(${payload},${fixture.toString()})<\/script></body></html>`
}
function replay(data, fixture) {
  const root = document.getElementById('replay')
  const el = (tag, text = '', cls = '') => {
    const e = document.createElement(tag)
    e.textContent = text
    e.className = cls
    return e
  }
  const button = (label, action) => {
    const b = el('button', label)
    b.onclick = action
    return b
  }
  const link = (label, url) => {
    const a = el('a', label)
    a.href = url
    return a
  }
  const table = (head, rows) => {
    const box = el('div', '', 'sheet'),
      t = el('table')
    for (const [i, values] of [head, ...rows].entries()) {
      const r = el('tr')
      for (const v of values) r.append(el(i ? 'td' : 'th', v ?? '—'))
      t.append(r)
    }
    box.tabIndex = 0
    box.setAttribute('role','region')
    box.setAttribute('aria-label',head.join(' · '))
    box.append(t)
    return box
  }
  let ja = false,
    topic = 0,
    wording = 0,
    suite = 0,
    patentIndex = 0,
    domain = 0, queryIndex = 0, limit = 8,
    lab =
      location.hash === '#coverage' ? 6 : location.hash === '#literature'
        ? 5
        : location.hash === '#patents'
          ? 4
          : location.hash === '#challenge'
            ? 2
            : location.hash === '#blind'
              ? 3
              : location.pathname === '/methodology' ||
                location.hash === '#lab',
    active = 0,
    variant = 0,
    set = 0
  const hidden = new Set()
  try {
    ja = localStorage.getItem('serendipity-language') === 'ja'
  } catch {}
  const tr = (en, jp) => (ja ? jp : en)
  // Keep the archived response intact. The English search and the cards use the same translations.
  const translations = new Map([
    ['展示の案内板を交換した。', 'The exhibit sign was replaced.'],
    ['倉庫の棚卸しを実施した。', 'The warehouse inventory was checked.'],
    ['劇場の清掃記録を更新した。', 'The theatre cleaning log was updated.'],
    ['図書館で貸出数を集計した。', 'The library tallied the number of loans.'],
  ])
  const queryTranslations = new Map([
    ['スライドでロック解除','Slide to unlock'],
    ['文書の端を越えると跳ね返る','Bounce back past the end of a document'],
    ['仮想キーボードの上方向スワイプ','Swipe up on a virtual keyboard'],
    ['画面のロックを図形の移動で解除 display','Move a shape to unlock the screen · display'],
    ['資料の端を超過した際の復帰 scroll','Return after passing the edge of a document · scroll'],
    ['仮想キー上で上向きに指を滑らせる touch','Slide a finger upward on a virtual key · touch'],
    ['解錠のための画像移動 screen','Move an image to unlock · screen'],
    ['画面外の余白が元に戻る document','Offscreen blank space springs back · document'],
    ['文字盤で上向きのジェスチャー keyboard','Upward gesture on the keypad · keyboard'],
    ['ペダル軸と折りたたみの支点を一体化','Integrate the pedal axle and folding pivot'],
    ['ブレーキパッドの等間隔の溝','Evenly spaced brake pad grooves'],
    ['自転車の子供用シートの可動式雨よけ','Adjustable rain cover for a bicycle child seat'],
    ['カーボンフレームの非導電性の部材に無線表示器を収納','House a wireless display in a nonconductive carbon frame insert'],
    ['ビタミンD補充と骨折の予防','Vitamin D supplementation and fracture prevention'],
    ['オメガ3脂肪酸と心血管イベント','Omega-3 fatty acids and cardiovascular events'],
  ])
  const queryLabel = text => !ja && queryTranslations.has(text)
    ? queryTranslations.get(text) + ' (translated from Japanese)' : text
  const passages = [
    'Overnight condensation in the East Port library return box makes barcodes unreadable. Staff spend 40 minutes every morning registering books again.',
    'The East Port return box has a K19 lining that must be washed with water during cleaning.',
    'At a produce warehouse, an anti-fog film for K19 stayed clear after washing and reduced label misreads when condensation formed.',
    'At West Hill Theatre, so many people collect their bags just after the show that some miss the last bus.',
    'West Hill Theatre prints codes for the seating section and exit order on each bag tag.',
    'At a pottery fair, staff used pickup codes to take packages off the shelves in advance. Waiting times fell by half.',
    'At South Island Museum, audio guides cut out in the underground gallery where there is no signal. More visitors started leaving early.',
    'The museum’s devices can sync over a short distance at the entrance, but each holds only 12 minutes of audio.',
    'At each stop, a mountain sightseeing train saved just the commentary for the next leg on each device. Playback continued even without reception.',
  ]
  data.groups.flat().forEach((line, i) => translations.set(line, passages[i]))
  const claims = [
    'An anti-fog film on the return box lining could reduce barcode errors caused by condensation. Keep washing the K19 lining as usual. After nights with condensation, compare scan success rates and time spent registering books again with and without the film.',
    'Sorting bags by the exit codes on the tags could ease the rush after a show. Change the pickup order using the seating section and exit codes, then compare wait times and the number of people who miss the last bus.',
    'Syncing at the entrance and saving only the next segment could reduce audio interruptions in the underground gallery. Overwrite each segment within the 12-minute limit. Compare early departure rates and playback interruptions before and after the change.',
  ]
  const translate = text => text.split('\n').map(line => translations.get(line) ?? line).join('\n')
  const claim = idea => tr(claims[data.groups.findIndex(g => g.includes(idea.excerpts[0].quote))], idea.claim)
  function original(text) {
    const details = el('details')
    const source = el('pre', text)
    source.lang = 'ja'
    details.append(el('summary', 'View Japanese original'), source)
    return details
  }
  const names = {
    full: 'Full',
    tfidf: 'TF-IDF · 8',
    keyword: 'Keyword · 8',
    lsa: 'LSA · 20',
    hybrid: 'Hybrid · 8',
    iterative: '2 × TF-IDF · 8',
    digest: 'Opening',
    rare: 'Rare',
    oracle: 'Oracle',
    ids: 'Split · IDs',
    split: 'Split · quotes',
  }
  const tabs = (labels, current, select, group) => {
    const row = el('div', '', group ? 'rail ' + group : 'row')
    if (group) {
      row.setAttribute('role', 'group')
      row.setAttribute('aria-label', group === 'cases' ? tr('Case', '事例') : tr('Demos', 'デモ'))
    }
    labels.forEach((l, i) => {
      const b = button(l, () => {
        select(i)
        draw()
        if (group) root.querySelector('.' + group + ' [aria-pressed=true]')?.focus({preventScroll:true})
      })
      b.setAttribute('aria-pressed', String(i === current))
      row.append(b)
    })
    return row
  }
  function draw() {
    document.documentElement.lang = ja ? 'ja' : 'en'
    const header = el('header')
    demoHeader(header, 'demo', ja, next => {
      ja = next
      corpus = undefined
      query = ''
      draw()
    })
    const labels = [
      tr('Discovery replay', '発見を追体験'),
      tr('Context Ablation Lab', '入力の比較実験'),
      tr('4M Challenge', '400万に挑戦'),
      tr('Blind forecast', '予測して検証'),
      tr('Patent evidence', '特許の根拠を比較'),
      tr('Trial evidence', '論文の根拠を比較'),
      tr('Public data lab', '公開資料で試す'),
    ]
    const menu = el('label', tr('Demos', 'デモ'), 'demoMenu')
    const picker = el('select')
    labels.forEach((text, i) => picker.add(new Option(text, i)))
    picker.selectedIndex = Number(lab)
    picker.onchange = () => {
      lab = picker.selectedIndex
      draw()
      root.querySelector('.demoMenu select').focus({preventScroll:true})
    }
    menu.append(picker)
    root.replaceChildren(
      header, tabs(labels, Number(lab), (i) => { lab = i }, 'demoTabs'), menu,
    )
    if (lab === 6) return coverageLab()
    if (lab === 5) return literature()
    if (lab === 4) return patents()
    if (lab === 2) return challenge()
    if (lab === 3) return blind()
    if (lab) return compare()
    const run = data.rows.find(
      (r) => r.size === 17550 && r.condition === 'full',
    )
    const hero = el('section', '', 'replayHero')
    hero.append(
      el('small', tr('Savant 1.4 · Synthetic records', 'Savant 1.4 · 合成資料')),
      el(
        'h1',
        tr(
          'What connects three distant records?',
          '離れた3件の記録にどんなつながりがあるか？',
        ),
      ),
      el(
        'p',
        tr(
          'We asked Savant to connect ideas across fields. This replay translates the Japanese records and the saved response into English.',
          '分野を指定せずに関連を探したときの回答を再現します。引用と仮説は原文です。',
        ),
      ),
    )
    const stats = el('div', '', 'metrics')
    for (const [value, label] of [
      [run.size, tr('Documents', '資料数')],
      [run.tokens, tr('Input tokens', '入力トークン')],
      [run.calls, tr('Request', 'リクエスト数')],
    ]) {
      const c = el('div')
      c.append(el('b', value.toLocaleString('en-US')), el('span', label))
      stats.append(c)
    }
    const question = el('details')
    question.className = 'question'
    question.append(
      el('summary', tr('View request', '実際の指示')),
      el('p', tr('Read across the records and propose up to three unexpected, testable improvements that connect different fields. Answer in Japanese. There is no fixed topic. For each idea, cite three separate records showing the problem, a condition for applying the idea and a clue from another field. If unsupported, return an empty array. Copy one full line verbatim into each quote without commentary. Return JSON {"ideas":[{"claim":"hypothesis and test","excerpts":[{"index":integer,"quote":"original line"}]}]}', data.task)),
    )
    if (!ja) question.append(original(data.task))
    const start = button(tr('Try finding the evidence first →', '先に自分で根拠を探す →'), () => {
      revealed = false
      lab = 2
      draw()
      window.scrollTo(0, 0)
    })
    start.className = 'primary'
    hero.append(stats, start, question)
    root.append(
      hero,
      tabs(
        ja ? ['図書館', '劇場', '博物館'] : ['Library', 'Theatre', 'Museum'],
        active,
        (i) => {
          active = i
          hidden.clear()
        },
        'cases',
      ),
    )
    const item = data.ideas[active],
      grid = el('div', '', 'strip records')
    const english = [
      'Test a washable anti-fog film on the library’s return box. Compare barcode errors and time spent registering books again.',
      'Use the exit order on baggage tags to reorder pickups. Compare waiting times and missed buses.',
      'Cache the next audio segment before museum visitors enter a zone without reception.',
    ]
    if (!ja) root.append(el('p', 'Editorial summary · ' + english[active], 'caseCopy'))
    const outcome = el('strong')
    outcome.setAttribute('role', 'status')
    const update = () => {
      outcome.textContent =
        item.excerpts.length -
        hidden.size +
        ' / ' +
        item.excerpts.length +
        ' · ' +
        (hidden.size
          ? tr(
              'The cited chain is incomplete.',
              '引用のつながりが途切れました。',
            )
          : tr(
              'All three cited passages are present.',
              '3件の引用がそろっています。',
            ))
    }
    for (const ref of item.excerpts) {
      const c = el('div'),
        d = el('details')
      d.append(
        el('summary', tr('Inspect full record', '資料の全文を確認')),
        el('pre', tr(translate(ref.source), ref.source)),
      )
      if (!ja) d.append(original(ref.source))
      const toggle = button('', () => {
        if (hidden.has(ref.index)) hidden.delete(ref.index)
        else hidden.add(ref.index)
        sync()
        update()
      })
      function sync() {
        const off = hidden.has(ref.index)
        c.className = off ? 'missing' : ''
        toggle.textContent = off
          ? tr('Restore', '戻す')
          : tr('Remove from check', '検証から外す')
      }
      sync()
      c.append(
        el('strong', 'ID ' + ref.index),
        el('blockquote', tr(translate(ref.quote), ref.quote)),
        d,
        toggle,
      )
      grid.append(c)
    }
    update()
    root.append(
      grid,
      outcome,
      el(
        'small',
        tr(
          'This checks citation coverage locally. It does not rerun the model or establish causation.',
          '引用の有無を端末内で確認します。再推論や因果関係の判定は行いません。',
        ),
      ),
      el('h2', tr('Hypothesis and test', '仮説と検証方法の原文')),
      el('p', claim(item)),
      ...ja ? [] : [original(item.claim)],
      button(tr('Compare the inputs', '入力方法を比較'), () => {
        lab = true
        draw()
        window.scrollTo(0, 0)
      }),
    )
  }
  let corpus,
    query = '',
    revealed = false,
    prediction
  function coverageLab() {
    const sets = data.publicSets
    const set = sets[domain]
    const names = [tr('PowerToys releases','PowerToysのリリース記録'),
      tr('Bicycle patents','自転車関連の特許'), tr('PubMed abstracts','PubMedの抄録')]
    const targets = [
      [tr('Introduction','機能の導入'), tr('Image to text','画像から文字抽出'), 'Advanced AI', tr('Media transcoding','メディア変換')],
      [tr('Folding pivot','折りたたみ支点'), tr('Brake grooves','ブレーキの溝'), tr('Child seat canopy','子ども用座席の屋根'), tr('Display insert','表示装置の取り付け')],
      [tr('Four-monthly dosing trial','4か月ごとの投与試験'), tr('VITAL fracture study','VITAL骨折研究')],
    ][domain]
    const base = ['https://github.com/microsoft/PowerToys/releases/tag/', 'https://patents.google.com/patent/', 'https://pubmed.ncbi.nlm.nih.gov/'][domain]
    const run = set.runs[queryIndex]
    root.append(el('h1',tr('Which sources reach the model?', 'どの資料がモデルに届くか？')),
      el('p',tr('Change the search wording or the cutoff. This replays local TF-IDF rankings. It measures source inclusion only. No model runs here.',
        '検索語や上位件数を変えて、端末内で計算したTF-IDF順位を確認できます。測るのは参照資料が入力に残るかどうかです。モデルは実行しません。')),
      tabs(names.map((name,i) => name + ' · ' + sets[i].size),domain,i => {domain=i; queryIndex=0; limit=8}),
      tabs(set.runs.map((_,i) => tr('Query ','検索語 ') + (i+1)),queryIndex,i => {queryIndex=i}),
      el('blockquote',queryLabel(run.query)))
    const label = el('label')
    const slider = el('input')
    Object.assign(slider,{type:'range',min:1,max:set.size,value:limit})
    const counter = el('strong')
    label.append(tr('Keep top ','検索上位 '),counter,slider)
    const status = el('h2')
    status.setAttribute('aria-live','polite')
    const list = el('div')
    function update() {
      limit = Number(slider.value)
      counter.textContent = limit + ' / ' + set.size
      const kept = r => r !== null && r <= limit
      const total = targets.length
      status.textContent = tr('Ranked input ','上位検索 ') + run.ranks.filter(kept).length + '/' + total +
        tr(' · All documents ','　全件入力 ') + total + '/' + total
      list.replaceChildren()
      set.targets.forEach((id,i) => {
        const rank = run.ranks[i]
        const p = el('p')
        p.append(link(id, base + encodeURIComponent(id)), ' · ' + targets[i] + ' · ',
          rank === null ? tr('No term matched','検索語の一致なし') : tr('Rank ','順位 ') + rank,
          ' · ', el(kept(rank) ? 'strong' : 'span', kept(rank) ? tr('Included','入力に残る') : tr('Omitted','入力から外れる')))
        list.append(p)
      })
    }
    slider.oninput = update
    update()
    const controls = el('div','','row rankControls')
    controls.append(label,button(tr('Reset to 8','8件に戻す'),()=>{slider.value=8;update()}))
    list.className='rankList'
    root.append(controls,status,list,
      el('small',tr('Documents with a matching term: ','検索語に一致した資料数 ') + run.matched + '/' + set.size +
        tr('. Documents are ranked by their highest-scoring 1,200-character passage. All documents includes unmatched sources.',
          '。各資料を1,200文字ずつに分割し、最高得点の部分で順位を決めました。全件入力には検索語が一致しない資料も含みます。')),
      el('p', [tr('100 Microsoft PowerToys release notes. Four selected milestones for Advanced Paste.',
        'Microsoft PowerToysのリリース記録100件から、Advanced Pasteの変更4件を選定しました。'),
        tr('37 patent abstracts and four selected publications. See Patent evidence for recorded model answers.',
          '特許抄録37件と選定した公報4件です。実測した回答は「特許の根拠を比較」で確認できます。'),
        tr('495 Europe PMC abstracts plus two selected reference trials. Query 2 uses known trial terms. This is not a blind evaluation or a clinical conclusion.',
          'Europe PMCの抄録495件に参照試験2件を追加しました。検索語2には既知の試験の語句を使っています。盲検評価や臨床効果の判定には使えません。')][domain]))
    const rows = data.publicResults.filter(row => row.domain === domain)
    root.append(el('h2',tr('Savant · verified references', 'Savant・参照先の引用検証')))
    if (!rows.length) {
      root.append(el('p',tr('Not measured yet. The counts above describe input coverage only.',
        '未測定です。上の件数は入力に含まれる資料のみを示します。')))
      return
    }
    if (data.compact && domain !== 1)
      root.append(el('p',tr('Savant selected document and passage numbers. The app recovered the text locally. The trial task asks for up to 12 results and checks the estimate, confidence interval and direction.',
        'Savantが選んだ資料番号と段落番号から端末内で原文を復元しました。論文では最大12件を抽出し、推定値、信頼区間、方向を照合します。')))
    const unresolved = r => r.failure === 'length' ? tr('Token limit','トークン上限') :
      r.failure === 'json' ? tr('Invalid JSON','回答形式エラー') : tr('No saved response','回答未保存')
    const labels = {
      outside:tr('Outside input','入力対象外'), matched:tr('Verified','原文一致'),
      missing:tr('Not cited','引用なし'), unverified:tr('Quote check failed','引用不一致'),
      direction:tr('Different direction','判定が異なる'), different:tr('Different change','変更内容が異なる'),
    }
    root.append(el('p', tr('Query 1 with the top 8 or all documents. Missing responses are not scored. The slider does not change these results. An exact quote alone cannot establish the interpretation.',
      '検索語1で上位8件と全件を比較します。未保存の回答は採点対象外です。スライダーで実測結果は変わりません。原文との一致だけでは解釈の妥当性は判断できません。')),
      table([tr('Source','参照先'),tr('Top 8','上位8件'),tr('All','全件')],
        set.targets.map((id,i) => [id,...rows.map(r=>r.status ? labels[r.status[i]] : unresolved(r))])),
      table([tr('Records','資料数'),tr('Verified','一致'),tr('Input tokens','入力トークン'),tr('Seconds','秒')],
        rows.map(r=>[r.size, r.status ? r.status.filter(s=>s==='matched').length+'/'+targets.length : unresolved(r),
          r.tokens, r.ms == null ? null : (r.ms/1000).toFixed(1)])))
    const batch = data.batchRows.find(r=>r.domain===domain)
    if (batch) {
      const result = list => list ? list.filter(s=>s==='matched').length+'/'+targets.length : tr('Unscored','未採点')
      const stage = batch.local ? tr('Local keyword matches','端末内のキーワード検索') : tr('Savant extraction','Savantによる抽出')
      root.append(el('h3',tr('Ten batches · query 1','10分割での検証・検索語1')),
        el('p',batch.local
          ? tr('Savant returned no passages in a pilot batch containing two references. We then searched all releases locally for “Advanced Paste” and asked Savant to review the matches together.',
            '既知の参照先を2件含む試行で、Savantは引用を返しませんでした。そこで全製品記録から「Advanced Paste」を含む箇所を端末内で探し、Savantがまとめて判定しました。')
          : tr(batch.completed+'/10 batches complete. Each batch has its own output budget. Review requires all ten batches and at least two sources.',
            '10分割のうち'+batch.completed+'件が完了しました。出力上限は各回に適用されます。全件の処理が完了し、2資料以上から引用できた場合に統合します。')),
        table([tr('Stage','段階'),tr('Known references found','既知の参照先との一致'),tr('Passages','引用数')],
          [[stage,result(batch.status),batch.quotes],
           [tr('Savant review','Savantによる統合後'),result(batch.reviewed),batch.selected??'–']]),
        el('p',tr('Candidates came from '+batch.sources+' documents. Reference matches measure coverage only. Other passages were not graded.',
          batch.sources+'件の資料から引用候補を抽出しました。事前に指定した参照先との一致数を示しています。ほかの引用の妥当性は未評価です。')))
      const detail = el('details')
      detail.append(el('summary',tr('Source checks and calls','参照先ごとの結果と呼び出し履歴')),
        table([tr('Source','参照先'),stage,tr('After review','統合後')],
          set.targets.map((id,i)=>[id,...[batch.status,batch.reviewed].map(list=>list ? labels[list[i]] : '–')])),
        table([tr('Call','呼び出し'),tr('Input','入力トークン'),tr('Output','出力トークン'),tr('Seconds','秒')],
          [...(batch.local ? [[tr('Pilot','試行'),batch.pilot]] : batch.batches.map((b,i)=>[i+1,b])),
            ...(batch.review?.ms!=null ? [[tr('Review','統合'),batch.review]] : [])]
            .map(([name,b])=>[name,b.tokens,b.output,(b.ms/1000).toFixed(1)])))
      root.append(detail)
    }
    for (const row of rows.filter(r => r.returned === 0))
      root.append(el('p', row.size + tr(' records: the model returned an empty location list. This does not imply that evidence was absent.',
        '件の測定でモデルが返した引用位置は0件でした。資料に根拠がないとは判断できません。')))
    if (rows.some(r => r.reasoning != null)) {
      const details = el('details')
      details.append(el('summary', tr('Output token breakdown','出力トークンの内訳')),
        table([tr('Records','資料数'), tr('Output','総出力'), tr('Reasoning','推論'), tr('Other output','推論以外')],
          rows.map(r=>[r.size, r.output, r.reasoning, r.reasoning == null ? null : r.output - r.reasoning])))
      for (const row of rows)
        if (row.failure === 'length' && row.output > 0 && row.output === row.reasoning)
          details.append(el('p', row.size + tr(' records: reasoning consumed the entire output budget. No answer was scored.',
            '件の測定では推論だけで出力上限に達したため、回答は採点していません。')))
      root.append(details)
    }
  }
  function challenge() {
    const groups = ja ? data.groups : data.groups.map(group => group.map(translate))
    if (!corpus) {
      corpus = fixture(17550, false, groups)
      if (!ja) for (const row of corpus) row.text = translate(row.text)
    }
    const field = el('input'),
      results = el('div'),
      answer = el('section')
    const panel = el('section','','challengeBox')
    const row = el('div','','query')
    const submit = button(tr('Search','検索'),search)
    submit.className = 'primary'
    row.append(field,submit)
    const examples = el('div','','row')
    examples.append(el('small',tr('Try a search','検索例')))
    for (const term of ja ? ['図書館 結露','劇場 荷物','博物館 音声'] : ['library condensation','theatre bags','museum audio']) {
      examples.append(button(term,()=>{field.value=term;search()}))
    }
    results.setAttribute('role','status')
    panel.append(row,examples,results,button(tr('Compare with Savant','Savantと比較'),()=>{
      revealed=true
      search()
      answer.tabIndex=-1
      answer.focus({preventScroll:true})
      answer.scrollIntoView({block:'start'})
    }))
    field.type = 'search'
    field.value = query
    field.placeholder = tr('Try library condensation', '例　図書館　結露')
    field.setAttribute('aria-label', tr('Search records', '資料を検索'))
    root.append(
      el('h1', tr('4 Million Token Challenge', '400万トークンへの挑戦')),
      el(
        'p',
        tr(
          'Search the English translation of 17,550 synthetic records. The top eight match the most distinct search terms. Savant read the original Japanese text.',
          '合成資料17,550件から3つの関連を探します。スペースで区切った検索語の一致種類数で上位8件を表示します。通信は行いません。',
        ),
      ),
      panel,
      answer,
    )
    field.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) search()
    }
    function search() {
      query = field.value
      const norm = (s) => s.normalize('NFKC').toLowerCase()
      const terms = [...new Set(norm(query).split(/\s+/).filter(Boolean))]
      const matches = terms.length
        ? corpus
            .map((r) => {
              const text = norm(r.text)
              return { r, n: terms.filter((t) => text.includes(t)).length }
            })
            .filter((x) => x.n)
            .sort((a, b) => b.n - a.n)
        : []
      const top = matches.slice(0, 8)
      results.replaceChildren(
        ...(terms.length ? [el('p', matches.length.toLocaleString('en-US') + tr(' matching records', '件が一致'))] : []),
      )
      for (const { r } of top) {
        const d = el('details')
        d.append(
          el(
            'summary',
            '#' +
              r.index +
              ' · ' +
              r.text
                .split('\n')
                .find((l) => terms.some((t) => norm(l).includes(t))),
          ),
          el('blockquote', r.text),
        )
        results.append(d)
      }
      if (!revealed) return
      const lines = new Set(top.flatMap((x) => x.r.text.split('\n')))
      const total = groups.filter((g) =>
        g.every((l) => lines.has(l)),
      ).length
      const run = data.rows.find(
        (r) => r.size === 17550 && r.condition === 'full',
      )
      answer.replaceChildren(
        el(
          'h2',
          tr(
            'Complete sets in search results',
            '検索結果に原文がそろった関連',
          ) +
            ' ' +
            total +
            '/3',
        ),
        el(
          'p',
          tr(
            'Saved Savant run · 3/3 links with exact citations. Search measures availability only.',
            '保存済みのSavant実測は原文一致の関連3/3件。検索側は原文の有無だけを集計します。',
          ) +
            ' ' +
            run.tokens.toLocaleString('en-US') +
            tr(' input tokens', '入力トークン'),
        ),
      )
      const savedComparisons = el('details')
      savedComparisons.append(el('summary', tr('What worked with fewer tokens?', '短い入力でも発見できたか？')),
        el('p', tr('Recorded calls. Scores count complete three-passage sets cited together. The repeated synthetic background makes rare-line filtering unusually effective. Your search above has no model score.',
          '保存した実測です。必要な3つの引用が同じ仮説にそろった組数を示します。合成資料には反復が多いため、低頻度の行の抽出が特に有効です。上の検索ではモデルの回答を採点していません。')))
      savedComparisons.append(table(
        [tr('Model','モデル'), tr('Records','資料数'), tr('Links','関連'), tr('Seconds','秒'),
          tr('Est. USD','概算USD'), tr('USD / link','USD / 組'), tr('Sec / link','秒 / 組')],
        data.rows.filter(r => r.condition === 'full').sort((a,b) => a.size-b.size).map(r =>
          [r.model,r.size,r.score.links.length + '/3',(r.ms/1000).toFixed(1),r.usd?.toFixed(4),
            r.perLink?.toFixed(4),r.seconds?.toFixed(2)])),
        el('small', tr('Single runs with all records. Estimated at standard token rates including reported cache writes. Time per link divides total elapsed time by verified sets. Only Savant was tested above 460 records.',
          '全資料を使い各1回実測。記録されたキャッシュ書き込みを含め標準単価で試算しました。1組あたりの時間は所要時間を回収した組数で割った値です。460件超はSavantのみ実測しました。')))
      for (const r of data.rows.filter(r => r.size >= 460 || r.condition === 'rare')) {
        const name = {
          full: tr('All records', '全資料'),
          rare: tr('Rare lines from 17,550 records', '17,550件から低頻度行を抽出'),
          split: tr('Split and merge', '分割・統合'),
          ids: tr('Split with evidence IDs', '根拠ID付き分割'),
        }[r.condition]
        savedComparisons.append(el('p', [r.model, name, r.size.toLocaleString('en-US') + tr(' records','件'),
          r.calls + tr(' calls','回'), r.tokens ? r.tokens.toLocaleString('en-US') + tr(' tokens','トークン') : '',
          r.score.links.length + '/3'].filter(Boolean).join(' · ')))
      }
      answer.append(savedComparisons)
      const simulation = el('section')
      const count = el('strong')
      const excluded = new Set()
      const update = () => {
        const complete = groups.filter(group => !group.some(line => excluded.has(line))).length
        count.textContent = tr('Complete evidence sets remaining · ', '必要な引用が残る組み合わせ · ') + complete + '/3'
      }
      simulation.append(el('h3', tr('Remove a source', '資料を外して試す')),
        el('p',tr('Local simulation only. The recorded model output stays fixed. Uncheck any passage to test the dependency.',
          '引用を外して、根拠のつながりを端末内で確認できます。モデルの実測結果は変わりません。')), count)
      answer.append(simulation)
      update()
      groups.forEach((g, i) => {
        const idea = data.ideas.find(idea => idea.excerpts.some(e => data.groups[i].includes(e.quote)))
        answer.append(el('h3', tr('Connection ', '関連 ') + (i + 1)))
        if (idea) answer.append(el('p', claim(idea)))
        for (const l of g) {
          const row = el('label')
          const toggle = el('input')
          toggle.type = 'checkbox'
          toggle.checked = true
          toggle.onchange = () => {
            if (toggle.checked) excluded.delete(l)
            else excluded.add(l)
            update()
          }
          row.append(toggle, el('span', (lines.has(l) ? '✓ ' : '− ') + '#' +
            corpus.find(r => r.text.includes(l)).index + ' · ' + l))
          answer.append(row)
        }
      })
      answer.append(button(tr('Restart blind search', '検索からやり直す'), () => {
        revealed = false
        query = ''
        draw()
      }))
    }
    search()
  }
  function blind() {
    const pep = (id, line) =>
      link(
        'PEP ' + id + ' ↗',
        'https://github.com/python/peps/blob/' +
          data.revision +
          '/pep-' +
          String(id).padStart(4, '0') +
          '.rst#L' +
          line,
      )
    const forecast = el('section','','forecast')
    root.append(
      el(
        'h1',
        tr('Forecast before revealing the archive', '後年の資料を見る前に予測'),
      ),
      el(
        'p',
        tr(
          'PEP 690 · Lazy Imports · 2022. Will a later proposal give developers explicit control over individual imports?',
          'PEP 690・遅延インポート・2022年。後続の提案ではインポートごとに開発者が遅延を明示できるでしょうか？',
        ),
      ),
      forecast,
    )
    forecast.append(
      el('blockquote', data.before),
      el(
        'p',
        tr(
          'Your forecast stays until reload. This retrospective exercise uses a current snapshot and does not measure model accuracy.',
          '予測は再読み込みまで保持します。現行の資料を使って過去を振り返る演習です。モデルの予測精度は測定しません。',
        ),
      ),
    )
    const choices = ja
      ? ['明示できる', '暗黙のまま', '判断保留']
      : ['Explicit choice', 'Still implicit', 'Unsure']
    if (prediction === undefined)
      return forecast.append(tabs(choices, -1, (i) => (prediction = i)))
    forecast.append(
      el('h2', tr('Your forecast · ', 'あなたの予測・') + choices[prediction]),
      pep(690, 18),
      el('blockquote', data.after),
      pep(810, 1059),
      el(
        'p',
        tr(
          'PEP 810 explicitly describes opt-in behavior. This supports the first forecast for this case only.',
          'PEP 810は個別に選べる方式を明記しています。この事例では最初の選択肢を裏付けます。',
        ),
      ),
    )
  }

  function compare() {
    const stress = el('details')
    stress.append(
      el(
        'summary',
        tr(
          'Stress test · 10 cases · 32k target · input coverage only',
          '負荷試験・10条件・目標3.2万トークン・入力内の原文数',
        ),
      ),
      table(
        [tr('Case', '条件'), 'Full', 'Keyword', 'TF-IDF', 'Rare'],
        data.stress.map((s) => [
          s.name,
          ...s.counts.map((n) => (s.required ? n + '/' + s.required : '—')),
        ]),
      ),
    )
    const recorded = data.runs
    const measured = el('details')
    const valid = recorded.filter((r) => !r.failed)
    const count = (rows) => rows.filter((r) => r.verified).length
    const paired = data.follow.filter((r) => !r.failed)
    const original = paired.map((p) => valid.find((r) => r.key === p.key))
    measured.append(
      el(
        'summary',
        tr(
          'Savant 1.4 · Verified stress results',
          'Savant 1.4・負荷試験の実測結果',
        ),
      ),
      el(
        'p',
        tr(
          'Synthetic records. Correct decisions also require all exact citations to pass. For missing evidence, abstention passes. Transport failures are separate.',
          '合成資料で検証。正しい結論と必要な原文引用がすべてそろえば合格です。根拠不足のケースは判断保留を正解とし、通信失敗は別集計します。',
        ),
      ),
      table(
        ja
          ? ['入力トークン実測', '回答', '結論正解', '根拠まで合格', '通信失敗']
          : [
              'Actual input tokens',
              'Replies',
              'Correct',
              'Verified',
              'Failed requests',
            ],
        [...new Set(recorded.map((r) => r.n))].map((n) => {
          const items = valid.filter((r) => r.n === n),
            tokens = items.map((r) => r.tokens)
          return [
            items.length
              ? Math.min(...tokens).toLocaleString('en-US') +
                ' – ' +
                Math.max(...tokens).toLocaleString('en-US')
              : '—',
            items.length,
            items.filter((r) => r.correct).length,
            count(items),
            recorded.filter((r) => r.n === n && r.failed).length,
          ]
        }),
      ),
      el(
        'p',
        tr(
          'Matched follow-up with explicit applicability checks. Selected cases include previous failures.',
          '適用条件の確認を明示した追試。前回失敗した事例を選んで含めています。',
        ) +
          ' ' +
          count(original) +
          '/' +
          original.length +
          ' → ' +
          count(paired) +
          '/' +
          paired.length +
          ' · ' +
          tr('Transport failures ', '通信失敗 ') +
          (data.follow.length - paired.length),
      ),
      el(
        'p',
        tr(
          'An exact quote can still leave a gap. In the locker example a permit was cited without a rule linking that permit to the locker.',
          '原文どおりの引用にも見落としがあります。ロッカーの事例では許可証を引用しても、その許可証が対象のロッカーに適用される根拠が抜けていました。',
        ),
      ),
    )
    const extras = el('div','','compareExtras')
    extras.append(measured,stress)
    root.append(
      el('h1', tr('Which evidence survives?', 'どの根拠が残るか？')),
      el('h2', tr('01 · Saved model runs', '01・保存したモデルの実測')),
      el(
        'p',
        tr(
          'Links count complete sets of three exact citations within a single idea. A match does not establish that an idea works.',
          '1つの仮説に正解の原文3件がそろうと関連1件と数えます。仮説の有効性は別途検証が必要です。',
        ),
      ),
      extras,
    )
    root.append(
      table(
        ja
          ? [
              'モデル',
              '条件',
              '資料',
              '関連',
              '原文一致',
              '呼出',
              '入力',
              '出力',
              '秒',
            ]
          : [
              'Model',
              'Input',
              'Docs',
              'Links',
              'Exact',
              'Calls',
              'In',
              'Out',
              'Sec',
            ],
        [...data.rows]
          .reverse()
          .map((r) => [
            r.model,
            names[r.condition] || r.condition,
            r.size,
            r.score.links.length + '/3',
            r.score.exact + '/' + r.score.refs,
            r.calls,
            r.tokens,
            r.output,
            (r.ms / 1000).toFixed(1),
          ]),
      ),
    )
    root.append(
      el(
        'p',
        tr(
          'Only Savant ran above 460 records. At 5,400 records both full input and split IDs recovered all three links. Split runs selected up to three records per third. Prompts differ. CLI and API settings differ. One interrupted run is excluded. Billing was not recorded.',
          '460件超の実測はSavantのみです。5,400件では全文と分割ID方式の両方で3件の関連が見つかりました。分割時は各区間から最大3件を選びました。指示やCLIとAPIの設定は異なります。中断1件を除き、請求額は記録していません。',
        ),
      ),
    )
    const product = data.product
    root.append(
      el(
        'h2',
        tr('Separate app review · 120 records', 'アプリの別実測・120件'),
      ),
      el(
        'p',
        tr('Exact supporting quotes', '原文と一致した裏付け') +
          ' ' +
          product.exact +
          '/' +
          product.refs +
          ' · ' +
          tr('Distinct complete chains', '重複を除く関連') +
          ' ' +
          product.links.length +
          '/3',
      ),
      el(
        'p',
        tr(
          'Group by citation set before interpreting the result. Exact quotes may still concern a different subject.',
          '引用が同じ組み合わせの候補を確認してください。原文と一致していても別の話題を扱う場合があります。',
        ),
      ),
    )
    for (const pair of product.repeated)
      root.append(
        el(
          'strong',
          tr(
            'Same supporting passages in candidates ',
            '裏付けの引用が同じ候補 ',
          ) + pair.join(' / '),
        ),
      )
    root.append(
      el('h2', tr('02 · Local input coverage', '02・入力に残った根拠')),
      el(
        'p',
        tr(
          '120 synthetic records. Change one condition and inspect what reaches the model. No inference runs here. Oracle uses the answer key.',
          '合成資料120件の条件を変えて、推論前に残る根拠を確認します。Oracleは正解を使う参考値です。',
        ),
      ),
      tabs(
        ja
          ? ['元の順序', '逆順', '条件を反復', '紛らわしい記録', '条件を削除']
          : [
              'Original',
              'Reverse',
              'Repeat a condition',
              'Decoys',
              'Delete a condition',
            ],
        variant,
        (i) => (variant = i),
      ),
    )
    root.append(
      table(
        ja
          ? ['方式', '資料', '根拠', '関連']
          : ['Method', 'Docs', 'Passages', 'Chains'],
        data.variants[variant].rows.map((r) => [
          names[r.method],
          r.records,
          r.passages + '/9',
          r.links + '/3',
        ]),
      ),
    )
    root.append(
      el(
        'p',
        tr(
          'Hybrid merges TF-IDF and latent semantic ranks. Round two expands the query with the first two TF-IDF results. Rare removes lines occurring in more than 10% of records after normalizing numbers.',
          '複合検索はTF-IDFと潜在意味検索の順位を統合します。2段階検索は初回の上位2件を検索語に加えます。Rareは数字を正規化して10%超の資料に出る行を除きます。',
        ),
      ),
    )
    root.append(
      el('h2', tr('03 · 729 Python proposals', '03・Pythonの提案書729件')),
      el(
        'p',
        tr(
          'Nine hand-picked source passages. This measures literal availability in the selected input. Full coverage is expected when nothing is removed.',
          '手作業で選んだ原文9件が入力に残ったかを調べます。全文ではすべて残ります。',
        ),
      ),
      tabs(
        data.sets.map((s) => s.name),
        set,
        (i) => (set = i),
      ),
    )
    const results = data.sets[set].results,
      refs = results.flatMap((r) => r.passages)
    root.append(
      table(
        ['PEP', ...data.controls.map((m) => names[m])],
        [
          ...refs.map((r) => [
            r.id,
            ...r.states.map((s) =>
              s === 'Present'
                ? '✓'
                : s === 'File omitted'
                  ? '—'
                  : tr('Outside excerpt', '抜粋外'),
            ),
          ]),
          [
            tr('Total', '合計'),
            ...data.controls.map(
              (_, i) =>
                refs.filter((r) => r.states[i] === 'Present').length + '/9',
            ),
          ],
        ],
      ),
    )
    for (const r of results) {
      const d = el('details')
      d.append(el('summary', r.question))
      for (const p of r.passages)
        d.append(
          link(
            'PEP ' + p.id + ' ↗',
            'https://github.com/python/peps/blob/' +
              data.revision +
              '/' +
              p.path +
              '#L' +
              p.start +
              '-L' +
              p.end,
          ),
          el('pre', p.quote),
        )
      root.append(d)
    }
    const download = button(
      tr('Download measurements · JSON', '計測結果をJSONで保存'),
      () => {
        const a = link(
          '',
          URL.createObjectURL(
            new Blob([JSON.stringify(data, null, 2)], {
              type: 'application/json',
            }),
          ),
        )
        a.download = 'serendipity-replay.json'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      },
    )
    root.append(download)
  }
  function pairedPanel(key, names) {
    const pairs = data.pairs[key]
    const panel = el('section')
    panel.append(el('h2', tr('What changed for the same question?', '同じ問いで何が変わったか')),
      el('p', tr('Each count compares one reference under the same wording. Full-only matches are split by whether TF-IDF retained the source. Rewordings reuse references. These are not independent discoveries.',
        '同じ質問文で同じ参照先を照合した回数です。全件入力だけで回収できた場合は、上位検索に資料が残ったかで分けました。言い換えで同じ資料を再利用するため、独立した発見の数ではありません。')))
    const categories = ['both', 'outside', 'present', 'ranked', 'neither', 'skipped']
    const labels = [tr('Both', '両方で回収'), tr('Full only · source omitted', '全件のみ・検索対象外'),
      tr('Full only · source retained', '全件のみ・検索に残存'), tr('TF-IDF only', '上位のみ'),
      tr('Neither', '両方未回収'), tr('No ranked call', '検索側の送信なし')]
    panel.append(table([tr('Dataset','資料群'), ...labels], names.map((name, g) => {
      const outcomes = pairs.filter(p => p.group === g).flatMap(p => p.outcomes)
      return [name, ...categories.map(k => outcomes.filter(v => v === k).length)]
    })))
    const list = el('details')
    list.append(el('summary', tr('Inspect each paired result', '質問ごとの結果を確認')))
    for (const {group, index, outcomes} of pairs) {
      const jump = el('button', names[group] + ' · ' + (index + 1))
      jump.onclick = () => {
        if (key === 'patents') { suite = group; patentIndex = index }
        else { topic = group; wording = index }
        draw()
        root.querySelector('[data-paired]').nextElementSibling?.scrollIntoView()
      }
      const line = el('p')
      line.append(jump, ' ', outcomes.map((k,i) => (i+1) + '. ' + labels[categories.indexOf(k)]).join(' · '))
      list.append(line)
    }
    panel.dataset.paired = key
    panel.append(list)
    const models = el('details')
    models.dataset.models = key
    const toggle = el('input')
    toggle.type = 'checkbox'
    toggle.checked = true
    const label = el('label')
    label.append(toggle, tr(' Only requests answered by all three models', ' 3モデルすべてが回答した条件に限定'))
    const scores = el('div')
    function renderScores() {
      const rows = data.comparisons[key].map(r => {
        const n = toggle.checked ? r.sharedCases : r.submitted
        const v = toggle.checked ? r.threeModelSubset : r.paired
        return [r.model, r.method === 'full' ? tr('All', '全件') : 'TF-IDF',
          n + ' / ' + r.available, ...(v ? [v.both, v.savant, v.other, v.neither] :
            [tr('Unmeasured', '未測定'), null, null, null])]
      })
      scores.replaceChildren(table([tr('Comparator','比較モデル'), tr('Input','入力'),
        tr('Requests','回答条件数'), tr('Both','両方'), tr('Savant only','Savantのみ'),
        tr('Comparator only','比較先のみ'), tr('Neither','両方未回収')], rows))
    }
    toggle.onchange = renderScores
    renderScores()
    models.append(el('summary', tr('Compare models on matched inputs','同一入力でモデルを比較')), label,
      el('p', tr('Counts show verified references for the same question and document order. Missing responses are excluded. A reference can recur across questions.',
        '質問文と資料順が同じ条件で、引用を確認できた参照先の数です。未回答は除外します。同じ参照先が複数の質問に登場します。')), scores)
    panel.append(models)
    return panel
  }
  function literature() {
    const { studies, rows } = data.literature
    const selected = studies[topic]
    const conditions = rows.filter(
      (r) => r.topic === topic && r.index === wording,
    )
    const name = (m) =>
      m === 'full'
        ? tr('All abstracts', '全抄録')
        : tr('TF-IDF · up to 8', 'TF-IDF・上位8件まで')
    const status = {
      matched: tr('Verified', '一致'),
      outside: tr('Outside input', '入力対象外'),
      missing: tr('No result returned', '回答なし'),
      unverified: tr('Quote check failed', '引用不一致'),
      direction: tr('Direction differs', '判定が異なる'),
    }
    const summary = ['full', 'tfidf'].map((m) => {
      const runs = rows.filter((r) => r.method === m)
      const checks = runs.flatMap((r) => r.status)
      const hits = checks.filter((x) => x === 'matched').length
      const outside = checks.filter((x) => x === 'outside').length
      return [
        name(m),
        runs.filter((r) => r.status.every((s) => s === 'matched')).length +
          ' / ' +
          runs.length,
        hits + ' / ' + checks.length,
        outside,
        checks.length - hits - outside,
        runs.reduce((sum, r) => sum + r.tokens, 0).toLocaleString('en'),
      ]
    })
    root.append(
      el(
        'h1',
        tr(
          'Did both trial results survive the search?',
          '検索後も両方の試験結果を確認できるか',
        ),
      ),
      el(
        'p',
        tr(
          'Savant 1.4 reviewed 14 public abstracts. Each question has two reference trials. One reported a reduction and the other found no significant difference.',
          '公開抄録14件を使い、Savant 1.4で比較しました。各テーマで、リスク低下を報告した試験と有意差を確認できなかった試験を1件ずつ選びました。',
        ),
      ),
      table(
        [
          tr('Input', '入力'),
          tr('Both found', '両方回収'),
          tr('Verified results', '回収数'),
          tr('Outside input', '入力対象外'),
          tr('In input, missed', '入力後の未回収'),
          tr('Input tokens', '入力トークン'),
        ],
        summary,
      ),
      pairedPanel('literature', studies.map(s => s.name)),
      el(
        'small',
        tr(
          'Six queries reuse four trials. Formulations and populations differ. These results measure retrieval and quotation accuracy and cannot establish clinical effectiveness.',
          '4試験を6通りの検索語で繰り返し評価しました。製剤や対象集団が異なります。この比較は検索と引用の精度を測るもので、臨床効果は判断できません。',
        ),
      ),
      tabs(
        [
          tr('Vitamin D · fractures', 'ビタミンD・骨折'),
          tr('Omega-3 · cardiovascular events', 'オメガ3・心血管イベント'),
        ],
        topic,
        (i) => {
          topic = i
        },
      ),
      tabs(
        [
          tr('English', '英語'),
          tr('Paraphrase', '言い換え'),
          tr('Japanese', '日本語の検索語'),
        ],
        wording,
        (i) => {
          wording = i
        },
      ),
      el('h2', queryLabel(selected.queries[wording])),
    )
    const cards = el('div', '', 'strip')
    selected.refs.forEach(([id, ratio, low, high], i) => {
      const card = el('div'),
        a = link(
          'PubMed · ' + id + ' ↗',
          'https://pubmed.ncbi.nlm.nih.gov/' + id + '/',
        )
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      card.append(
        el(
          'strong',
          i
            ? tr('No significant difference', '有意差なし')
            : tr('Lower risk', 'リスク低下'),
        ),
        a,
        el(
          'p',
          tr('Reference estimate', '照合対象の推定値') +
            ' · ' +
            ratio +
            ' (95% CI ' +
            low +
            '–' +
            high +
            ')',
        ),
      )
      for (const r of conditions)
        card.append(
          el(
            'p',
            name(r.method) + ' · ' + status[r.status[i]],
            r.status[i] === 'matched' ? '' : 'warn',
          ),
        )
      cards.append(card)
    })
    root.append(
      cards,
      el(
        'small',
        tr(
          'Verification requires the correct study, outcome direction and a verbatim passage with the estimate and 95% interval in the normalized abstract.',
          '論文、結果の方向、推定値と95%信頼区間を含む引用が一致した場合に回収と判定します。抄録のタグと空白は整形しています。',
        ),
      ),
    )
    for (const r of conditions) {
      const d = el('details')
      d.append(
        el(
          'summary',
          name(r.method) +
            ' · ' +
            r.input.length +
            tr(' abstracts', '件') +
            ' · ' +
            r.tokens.toLocaleString('en') +
            tr(' tokens', 'トークン'),
        ),
        el(
          'p',
          r.input.join(' · ') ||
            tr(
              'No terms matched. No model call.',
              '検索語に一致する資料がなく、モデルの呼び出しはありません。',
            ),
        ),
      )
      root.append(d)
    }
  }
  function patents() {
    const runs = data.patents.runs
    const totals = (list, method) => {
      const rows = list
        .flatMap((r) => r.summaries)
        .filter((r) => r.method === method)
      const sum = (k) => rows.reduce((s, r) => s + (r[k] ?? 0), 0)
      return [
        sum('hits') + ' / ' + rows.length * 4,
        rows.length * 4 - sum('included'),
        sum('included') - sum('hits'),
        sum('tokens').toLocaleString('en'),
      ]
    }
    const fullLabel = tr('All documents', '全資料')
    const topLabel = tr('TF-IDF · up to 8', 'TF-IDF・上位8件まで')
    const labels = [
      tr('US first claims', '米国公報の請求項1'),
      tr('Bicycle abstracts', '自転車関連の抄録'),
    ]
    const run = runs[suite]
    const options = el('select')
    const version = el('label', tr('Query wording', '検索語の組み合わせ'))
    for (const [i, terms] of run.queries.entries()) {
      const [a, b] = run.summaries.filter((r) => r.index === i)
      options.add(
        new Option(
          i + 1 + ' · ' + a.hits + ' / ' + b.hits + ' · ' + queryLabel(terms[0]),
          i,
        ),
      )
    }
    options.value = String(patentIndex)
    options.onchange = () => {
      patentIndex = options.selectedIndex
      draw()
      root.querySelector('select:not(.demoMenu select)').focus()
    }
    version.append(options)
    const [a, b] = run.summaries.filter((r) => r.index === patentIndex)
    const chart = el('div', '', 'strip')
    for (const [row, name] of [
      [a, fullLabel],
      [b, topLabel],
    ]) {
      const card = el('div')
      const bar = el('progress')
      bar.max = 4
      bar.value = row.hits
      bar.setAttribute('aria-label', name)
      card.append(
        el('strong', name + ' · ' + row.hits + ' / 4'),
        bar,
        el(
          'p',
          row.skipped
            ? tr(
                'No text matched. No call made.',
                '検索に一致する資料がなく、送信なし',
              )
            : row.input.length +
                tr(' documents', '資料') +
                ' · ' +
                row.tokens.toLocaleString('en') +
                tr(' input tokens', ' 入力トークン') +
                ' · ' +
                (row.ms / 1000).toFixed(1) +
                ' s',
        ),
      )
      const list = el('details')
      list.append(
        el('summary', tr('Documents sent', '送信した資料')),
        el('p', row.input.join(' · ') || '0'),
      )
      card.append(list)
      chart.append(card)
    }
    root.append(
      el(
        'h1',
        tr(
          'Which evidence did search leave out?',
          '検索でどの根拠が抜け落ちたか',
        ),
      ),
      el(
        'p',
        tr(
          'Saved Savant 1.4 runs on 12 US first claims and 37 abstracts from EPO. Each query checks four selected links between an element and a publication.',
          '米国公報12件の請求項1とEPOから取得した抄録37件を使ったSavant 1.4の実測です。各条件で、構成要素と公報の対応を4組ずつ確認しました。',
        ),
      ),
      table(
        [
          tr('Input', '入力'),
          tr('Recovered', '回収'),
          tr('Outside input', '入力から除外'),
          tr('In input, no verified match', '入力内で一致未確認'),
          tr('Input tokens', '入力トークン'),
        ],
        [
          [fullLabel, ...totals(runs, 'full')],
          [topLabel, ...totals(runs, 'tfidf')],
        ],
      ),
      pairedPanel('patents', labels),
      el(
        'small',
        tr(
          '16 query variants reuse eight reference pairs. These totals measure repeated checks on this sample. Both methods use the same model.',
          '16通りの検索語で同じ8組を繰り返し確認した集計です。両方式とも同じモデルを使用しました。',
        ),
      ),
      tabs(labels, suite, (i) => {
        suite = i
        patentIndex = 0
      }),
      el(
        'p',
        tr(
          'Each option shows the query number, matches with all files / ranked files, and the first element.',
          '選択肢は条件番号、全資料での一致数 / 上位資料での一致数、最初の構成要素の順です。',
        ),
      ),
      version,
      chart,
    )
    run.references.forEach(({ element, id }, i) => {
      const section = el('section')
      const source = link(id + ' ↗', 'https://patents.google.com/patent/' + id)
      source.target = '_blank'
      source.rel = 'noopener noreferrer'
      section.append(el('h3', queryLabel(run.queries[patentIndex][element])), source)
      const cells = el('div', '', 'strip')
      for (const [row, name] of [
        [a, fullLabel],
        [b, topLabel],
      ]) {
        const box = el('div')
        const quote = row.evidence[i]
        const status = quote
          ? tr('Exact quote', '引用一致')
          : row.input.includes(id)
            ? tr('In input, no verified match', '入力内で一致未確認')
            : tr('Outside input', '入力から除外')
        box.append(el('strong', name), el('span', status, quote ? '' : 'warn'))
        if (quote) box.append(el('blockquote', quote))
        cells.append(box)
      }
      section.append(cells)
      root.append(section)
    })
    root.append(
      el(
        'small',
        tr(
          'Quotes match the captured text. Check the technical interpretation against the linked publication. This comparison does not assess patentability.',
          '引用は取得時のテキストと照合しました。技術的な解釈はリンク先の公報で確認してください。特許性は評価していません。',
        ),
      ),
    )
  }
  window.addEventListener('hashchange', () => {
    lab =
      {
        '#coverage': 6,
        '#literature': 5,
        '#patents': 4,
        '#challenge': 2,
        '#blind': 3,
        '#lab': 1,
      }[location.hash] ?? 0
    draw()
  })
  draw()
}
