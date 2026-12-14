import { demoTemplate } from './replay.mjs'
import { writeFileSync } from 'node:fs'
const data = await Bun.file('.lab/v2/results.json').json()
const labels = {
  full: 'Whole archive',
  keyword: 'Keyword',
  vector: 'TF-IDF',
  digest: 'Extracts',
  oracle: 'Reference set',
}
const safe = Bun.escapeHTML
const keys = Object.keys(labels).filter((k) => data[k])
if (!keys.length) throw Error('Score the study first')
const labelsJa = {full:'全資料',keyword:'キーワード',vector:'TF-IDF',digest:'抜粋',oracle:'参照資料'}
const source = (id) =>
  'https://peps.python.org/pep-' + String(id).padStart(4, '0') + '/'
function evidence(items) {
  return items
    .map((e) =>
      e.line
        ? `<details><summary>PEP ${e.id} · L${e.line}</summary><blockquote>${safe(e.quote)}</blockquote><a href="${source(e.id)}">Read proposal ↗</a></details>`
        : e.recoveredLine
          ? `<details><summary>PEP ${e.id} · L${e.recoveredLine} · spacing restored</summary><blockquote>${safe(e.recovered)}</blockquote><small>Model text</small><p>${safe(e.quote)}</p><a href="${source(e.id)}">Read proposal ↗</a></details>`
          : '<small>Unmatched excerpt omitted</small>',
    )
    .join('')
}

const ids = (await import('node:fs'))
  .readdirSync('.lab/peps')
  .filter((f) => /^pep-\d{4}\.rst$/.test(f))
  .map((f) => Number(f.slice(4, 8)))
  .filter((id) => id < 4000)
  .sort((a, b) => a - b)
function archive(r) {
  const cited = new Set(
    r.stories.flatMap((s) => s.evidence.filter((e) => e.line).map((e) => e.id)),
  )
  return (
    '<small>ARCHIVE ORDER · ' +
    cited.size +
    ' DISTINCT PROPOSALS WITH STRICT QUOTE MATCHES</small><div class="archive">' +
    ids
      .map((id) =>
        cited.has(id)
          ? '<a href="' +
            source(id) +
            '" title="PEP ' +
            id +
            '" aria-label="PEP ' +
            id +
            '"></a>'
          : '<i></i>',
      )
      .join('') +
    '</div>'
  )
}
const {css, navigation} = await demoTemplate()
const date = new Date(Bun.file('.lab/v2/results.json').lastModified).toISOString().slice(0,10)
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Public archive · Serendipity</title><style>${css}
.study {
  --pad:var(--sm);--type:var(--meta);--head:var(--display);--accent:var(--brand);--signal:var(--warn);
  --cell-gap:3px;--cell-height:.75rem;--copy-width:46rem;
}
.study :is(small,footer,summary) {font:var(--meta)}
.study :is(summary,a:not(header a),.studyHero small,article>small) {color:var(--brand)}
.study :is(footer,small) {color:var(--muted)}
.study .studyHero {margin:var(--lg) auto;text-align:center}
.studyHero h1 {margin:var(--gap) auto}
.studyHero p {max-width:var(--copy-width);margin:var(--gap) auto;text-wrap:balance}
.studyHero .lead {font:var(--subhead)}
.studyHero .actions {display:flex;justify-content:center;flex-wrap:wrap;gap:var(--sm)}
.study .actions a {
  display:inline-flex;align-items:center;min-height:var(--control);background:var(--panel);
  border:var(--rule);border-radius:var(--circle);padding:var(--tiny) var(--gap);font:var(--meta);text-decoration:none;
}
.study .actions a:first-child {background:var(--key);color:var(--on-key);border-color:transparent}
.study .actions a:first-child:hover {background:var(--key-hover)}
.study .actions a:hover {border-color:var(--brand)}
.study nav:not(.demoHeader nav) {display:flex;flex-wrap:wrap;gap:var(--tiny)}
.study nav:not(.demoHeader nav) button {display:block;flex:auto;font:var(--meta);white-space:normal}
.study nav span {color:inherit}
.study :is(#story,#coverage) {scroll-margin-top:var(--bar)}
.study section {padding:0;background:transparent;border:0}
.study .methods {margin-block:var(--gap)}
.study nav.methods button {flex:1 1 0;min-width:0;text-align:start;border-radius:var(--rad);padding:var(--gap)}
.study .methods :is(b,small) {display:block;color:inherit}
.study .methods b {font:var(--heading);margin-block:var(--tiny)}
.study button[aria-pressed=true] {color:var(--on-key);background:var(--key);border-color:transparent}
.study :is(main,article,aside,footer,.reading) {margin-block:var(--gap);border:var(--rule);border-radius:var(--rad);background:var(--panel);padding:var(--gap);min-width:0}
.study main>p:first-child {margin-top:0}
.study section {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--col)),1fr));gap:var(--sm);margin-block:var(--gap)}
.study article {margin:0;background:var(--surface)}
.study h2 {margin-top:var(--sm)}
.study aside b {color:var(--brand)}
.study details {border-top:var(--rule);padding-block:var(--sm);margin:0}
.study blockquote {margin:var(--sm) 0;white-space:pre-wrap;overflow-wrap:anywhere}
.study .archive {display:grid;grid-template-columns:repeat(81,1fr);gap:var(--cell-gap);margin-top:var(--sm)}
.study .archive :is(i,a) {height:var(--cell-height);background:var(--line);border-radius:var(--cell-gap)}
.study .archive a {background:var(--key-edge)}
.study #storyLanguage {display:none}
.study #story>header {min-height:0;border:0}
.study #coverage progress {height:var(--sm)}
@media(max-width:60rem) {
  .study .methods {display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  .study nav.methods button {padding:var(--sm)}
  .study .methods b {font:var(--font)}
  .study .methods button:first-child {grid-column:1/-1}
  .study .archive {grid-template-columns:repeat(27,1fr)}
  .study :is(main,article,aside) {padding:var(--sm)}
}
.study .studyHero small {letter-spacing:normal}
.study .studyHero h1 {letter-spacing:var(--tight);margin:var(--sm) auto}
.study .studyHero .lead {font:var(--deck);max-width:var(--prose);margin:var(--sm) auto var(--gap)}
.study .methods button {transition:background-color var(--fade),border-color var(--fade)}
.study .methods button:not([aria-pressed=true]):hover {border-color:var(--brand);background:var(--accent-wash)}
.study .methods button:not([aria-pressed=true]) small {color:var(--muted)}
.study .methods button b {font-variant-numeric:tabular-nums}
.study .methods button meter {display:block;width:100%;height:var(--tiny);margin:var(--sm) 0;appearance:none;background:none;border:0}
.study .methods meter::-webkit-meter-bar {border:none;background:var(--meter-track);border-radius:var(--circle);height:100%}
.study .methods meter::-webkit-meter-optimum-value {background:currentColor;border-radius:var(--circle)}
.study .methods meter {--meter-track:var(--line);color:var(--brand)}
.study .methods [aria-pressed=true] meter {--meter-track:var(--key-edge);color:var(--on-key)}
.study .reading {margin-block:var(--sm);padding:var(--sm) var(--gap);background:var(--glass)}
.study main > p:first-child {padding-bottom:var(--sm);border-bottom:var(--rule)}
.study .archive {margin-bottom:var(--lg)}
.study .archive a {outline-offset:var(--focus-gap)}
.study main > section > article > p {color:var(--ink)}
.study #story h1,.study #coverage h1 {font:var(--page-title);margin-block:var(--gap) var(--sm)}
.study :is(#story,#coverage) > p {max-width:var(--prose);text-wrap:pretty}
.study #coverage section[aria-live] {grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--field-label)),1fr))}
.study #coverage section[aria-live] > * {padding:var(--sm);border:var(--rule);border-radius:var(--rad);background:var(--panel)}
.study #coverage progress {accent-color:var(--key)}
@media(max-width:44rem) {
  .study .studyHero {margin-block:var(--gap)}
  .study .actions {gap:var(--tiny);flex-direction:column}
  .study .actions a {justify-content:center}
  .study nav.methods button {padding:var(--sm);display:grid;gap:var(--tiny)}
  .study nav.methods button b,.study nav.methods button meter {margin:0}
  .study .reading {padding:var(--sm)}
  .study .archive {margin-bottom:var(--gap)}
}
</style></head><body class="study replayPage">
<div class="dotWave" aria-hidden="true"></div>
<header class="demoHeader"></header>
<div class="studyHero">
  <small data-ja="Pythonの設計提案 · 729件">Python design archive · 729 proposals</small>
  <h1 data-ja="一度見送られた案が、再び採用された理由は？">What gets a second chance?</h1>
  <p class="lead" data-ja="Pythonが再検討した3つのアイデアをたどります。Savantに渡す資料を変えると、どの提案まで引用できるでしょうか。">Python revisited three ideas. Which parts of their history could Savant cite with each set of inputs?</p>
  <div class="actions"><a href="#story" data-ja="発見をたどる →">Explore the story →</a></div>
</div>
<nav class="methods" aria-label="Compare inputs">${keys.map((k, i) => `<button data-mode="${k}" aria-pressed="${!i}"><span data-ja="${labelsJa[k]}">${labels[k]}</span><b data-ja="完全一致 ${data[k].hits} / 9">${data[k].hits} / 9 strict</b><meter aria-hidden="true" min="0" max="9" value="${data[k].hits}"></meter><small data-ja="空白補正後 ${data[k].recoveredHits} / 9">${data[k].recoveredHits} / 9 with recovery</small></button>`).join('')}</nav>
<div class="reading"><small data-ja="各方式を1回ずつ実行しました。完全一致は、指定のテーマで原文を正確に引用した提案の数です。空白補正後は、同じ入力と資料内で空白を戻すと一意に特定できた引用も含みます。推論の質は採点していません。以下に英語の回答と引用を掲載します。">Each method ran once. Strict scores count target proposals quoted exactly under the expected topic. Recovery also counts passages uniquely matched after restoring whitespace in the same document and input. Neither score measures reasoning quality.</small></div>

${keys
  .map((k, i) => {
    const r = data[k]
    return `<main id="${k}" ${i ? 'hidden' : ''}><p><small>${r.input?.toLocaleString('en-US') ?? 'Unreported'} input tokens · ${r.reachable} of 9 sources in input · ${r.output ?? 'Unreported'} output · ${(r.ms / 1000).toFixed(1)} s · ${r.valid}/${r.total} exact quotes · ${r.recoveredQuotes} restored</small></p>
  ${archive(r)}<section>${r.stories.map((s, j) => `<article><small>0${j + 1} / ${['IMPORTS', 'ANNOTATIONS', 'PATTERNS'][j]}</small><h2>${safe(s.title)}</h2><p>${safe(s.finding)}</p>${evidence(s.evidence)}</article>`).join('')}</section>
  <aside><b>Hypothesis</b><p>${safe(r.insight)}</p><b>How to challenge it</b><p>${safe(r.test)}</p></aside>
  ${k === 'full' && data.challenge ? `<aside><b>Counterexample search · ${data.challenge.input?.toLocaleString('en-US') ?? 'Unreported'} input tokens</b><p>The second pass searched all 729 proposals. Check the cited passages before accepting the revision. It does not count toward first-pass scores.</p><p>${safe(data.challenge.finding)}</p>${evidence(data.challenge.evidence)}<h2>Revised hypothesis</h2><p>${safe(data.challenge.revision)}</p></aside>` : ''}</main>`
  })
  .join('')}
<footer>SubQ Savant 1.4 · ${date} UTC · Single run per method. Coverage counts distinct reference PEPs quoted under the intended topic. Matching text does not verify the interpretation. Open a citation to inspect it. <a href="https://peps.python.org/">Python Enhancement Proposals</a></footer>
<script>
const modes=document.querySelectorAll('[data-mode]')
for(const button of modes) button.onclick=()=>{
  for(const el of modes) el.setAttribute('aria-pressed',String(el===button))
  for(const page of document.querySelectorAll('main')) page.hidden=page.id!==button.dataset.mode
}
${navigation}
const coverageLink = document.querySelector('#coverage + a')
if (coverageLink) {
  coverageLink.textContent = 'Inspect passage coverage'
  coverageLink.dataset.ja = '引用箇所の収録状況を確認'
  document.querySelector('.actions').append(coverageLink)
}
const labels = [...document.querySelectorAll('[data-ja]')].map(el => [el,el.textContent])
function renderLanguage(ja) {
  const lang = ja ? 'ja' : 'en'
  document.documentElement.lang = lang
  demoHeader(document.querySelector('.demoHeader'),'study',ja,renderLanguage)
  for (const [el,en] of labels) el.textContent = ja ? el.dataset.ja : en
  const story = document.getElementById('story')
  if (story && story.lang !== lang) document.getElementById('storyLanguage').click()
}
let ja = false
try { ja = localStorage.getItem('serendipity-language') === 'ja' } catch {}
renderLanguage(ja)
</script></body></html>`
const path = 'docs/second-chances.html'
const previous = Bun.file(path)
const panel = (await previous.exists()) &&
  (await previous.text()).match(/<!--coverage-start-->[\s\S]*?<!--coverage-end-->/)?.[0]
writeFileSync(path, panel ? html.replace('</header>', () => '</header>' + panel) : html)
