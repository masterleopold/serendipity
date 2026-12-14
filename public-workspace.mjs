import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {examples} from './app.mjs'
import {writePages,hostedRoute} from './public-pages.mjs'
import {providerSource} from './public-provider-build.mjs'

const read = name => readFileSync(import.meta.dir+'/'+name,'utf8')
function between(source,from,to,replace='') {
  const start = source.indexOf(from)
  const end = source.indexOf(to,start+from.length)
  if (start<0 || end<0) throw Error('Missing browser build boundary '+from)
  return source.slice(0,start)+replace+source.slice(end)
}

// Only the platform adapters change. The local validators, analysis, reporting and UI are shared.
function escapeHTML(text) {
  return String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;')
}

function adapt(file) {
  let source = read(file)
  if (file==='app.mjs') {
    const samples = examples.business.notes.filter(n=>['interviews.txt','losses.txt','operations.txt','sales.txt'].includes(n.path))
    source = source.slice(0,source.indexOf('const replayPages ='))
      .replace("collect(import.meta.dir + '/examples/business')",JSON.stringify(samples))
      .replace('job.timer.unref()','job.timer.unref?.()')
    source = between(source,'function credentials()', 'export async function extract(', "const fto = () => {throw Error('External service unavailable')}\n")
  }
  if (file==='serendipity.mjs') {
    source = source.slice(0,source.indexOf('if (import.meta.main)')).replace(/^import .* from 'node:.*$/gm,'')
    source = between(source,'export function collect(', 'export const maxHypotheses', "export function collect(){ throw Error('Use the file picker.') }\n")
    source = between(source,'export function loadKey()', 'export async function savant(', "export function loadKey(){ throw Error('Enter your SubQ API key.') }\n")
      .replace('key: loadKey(),','key: options.apiKey || loadKey(),')
      .replace('function availableModels(signal)', 'function availableModels(signal,apiKey)')
      .replace("'Bearer ' + loadKey()", "'Bearer ' + (apiKey || loadKey())")
      .replace("redirect: 'error',","redirect: 'error', credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',")
  }
  if (file==='subq.mjs') {
    source = between(source.slice(source.indexOf('import { estimateTokens')), '// Only reservations are shared.', 'const text = { type:',
      "import {pool,sleep,streamChunks} from './public-pool.mjs'\nexport {pool}\n")
      .replace(/gate\.(take|finish|pause)\(/g,'await gate.$1(')
      .replace("timeout: false,", "credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store',")
  }
  if (file==='research-server.mjs') {
    source = between(source,"    case 'EPO':","    case 'SubQ':")
      .replace("import { patentAuth } from './patent-auth.mjs'",'import {streamChunks} from "./public-pool.mjs"')
      .replace('env = process.env','env = {}')
      .replace("patentAuth(provider?.split?.(' ')[0], env)",'env')
      .replace('of res.body)', 'of streamChunks(res.body))')
      .replace('Buffer.concat(chunks).toString()', 'await new Blob(chunks).text()')
  }
  return source.replaceAll('of response.body)','of streamChunks(response.body))')
    .replaceAll('Buffer.byteLength(', 'byteLength(')
    .replaceAll('Bun.escapeHTML','escapeHTML')
    + '\nfunction byteLength(text){return new TextEncoder().encode(text).byteLength}\n'
    + escapeHTML.toString()
}

export async function browserEngine() {
  const result = await Bun.build({
    entrypoints:[import.meta.dir+'/public-worker.mjs'],target:'browser',format:'iife',
    plugins:[{name:'workspace',setup(build){
      build.onLoad({filter:/\/(app|serendipity|report|claim-map|research-server|subq)\.mjs$/},({path})=>({
        contents:adapt(path.split('/').pop()),loader:'js',
      }))
    }}],
  })
  if (!result.success) throw new AggregateError(result.logs,'Workspace bundle failed')
  const js = await result.outputs[0].text()
  if (/Bun\.|Buffer\.|spawnSync|process\.env|node:fs|bun:sqlite|\/Users\//.test(js)) throw Error('Non-browser dependency in workspace engine')
  return js
}

export const applicationPrompts = [
  ['Which onboarding problems show up in both support tickets and lost deals?', '問い合わせと失注記録の両方に出てくる導入時の課題は？'],
  ['Which features of our design already appear in earlier patents?', '今回の設計のどの部分が、過去の特許に記載されている？'],
  ['Why do studies of the same drug target reach different conclusions?', '同じ創薬標的を調べた研究で、なぜ結論が異なるのか？'],
]

const settings = `
  <div id="workspaceTools">
    <h3 translate="no" id="toolsTitle"></h3>
    <details id="accountSettings" translate="no">
    <summary id="accountTitle"></summary>
    <label for="personalKey" id="keyTitle"></label>
    <div class="row"><input id="personalKey" type="password" autocomplete="off" spellcheck="false" maxlength="512" placeholder="SubQ API key"><button id="clearPersonalKey" type="button"></button></div>
    <small id="keyInfo"></small>
    <div id="providerKeys"></div>
    </details>
  </div>
  <button id="goToSources" type="button" translate="no" hidden></button>
  <div id="selectionGuide" translate="no" hidden>
    <button id="editSources" type="button"></button>
    <small id="focusHint"></small><span id="guideMessage" role="status"></span>
  </div>
  <dialog id="keyRequest" aria-labelledby="keyRequestHeading" translate="no">
    <form method="dialog">
      <h2 id="keyRequestHeading"></h2><p id="keyRequestText"></p>
      <input type="password" id="requestedKey" autocomplete="off" spellcheck="false" maxlength="512" aria-label="SubQ API key" aria-describedby="keyFeedback" autofocus>
      <small id="keyFeedback" role="status" class="warn" hidden></small>
      <div class="row"><button value="ok" class="primary" id="acceptKey" disabled></button><button id="cancelKey" value="cancel"></button></div>
    </form>
  </dialog>`

// File objects move between two tabs on the same origin, without a server upload or storage.
function receiveSelection() {
  const nonce = /^#open=([a-f0-9-]{36})$/.exec(location.hash)?.[1]
  if (!nonce) return
  history.replaceState(null,'',location.pathname)
  const channel = new BroadcastChannel('workspace-'+nonce)
  const timer = setTimeout(()=>{
    channel.close()
    $('error').textContent = localReview('Could not transfer this selection. Choose the files here.','引き継げませんでした。この画面で資料を選んでください。')
  },30000)
  channel.onmessage = ({data})=>{
    if (data?.type!=='selection') return
    clearTimeout(timer)
    channel.close()
    if (controller || library || scan) return
    const field = Object.keys(fields).find(key=>fields[key][0]===data.field)
    select(field || 'business')
    if (data.files.length) {
      library = data.files.map(({file,path,checked})=>({file,path,checked,search:path.toLowerCase()}))
      shown = 100
      sourceLabel = localReview('Selected files','選択した資料')
      notes = []
      $('mode').value = 'live'
      $('filter').value = ''
      refresh()
    }
    $('budget').value = data.budget
    $('budget').dispatchEvent(new Event('change'))
    $('prompt').value = data.question
    syncDraft()
  }
  channel.postMessage({type:'ready'})
}

function landingIcons() {
  const paths = {
    '#startWorkspace': 'M3 4h18v16H3zM3 9h18M9 9v11',
    '#exploreLinks a[href="/demo#gallery"]': 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    '#exploreLinks a[data-report-sample]': 'M4 3h16v18H4zM8 8h8M8 12h8M8 16h5',
    '#exploreLinks a[href="/film"]': 'M8 6l10 6-10 6z',
    '.tryReplay': 'M8 6l10 6-10 6z',
    '#exploreLinks a[href$="#lab"]': 'M9 3h6M10 3v7L4 20q0 1 1 1h14q1 0 1-1l-6-10V3M8 14h8',
    '#exploreLinks a[href$="#samples"]': 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h4',
    '#exploreLinks a[href$="#visuals"]': 'M3 3v18h18M8 16v-5M13 16V5M18 16V9',
    '#hostedInvite': 'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 8v2m0 4v2',
    '#guidedLink': 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    '#hostedReports': 'M2 6h8l2 2h10v12H2zM3 12h18',
    '#moreTitle': 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    '#openArchive': 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
    '#entryLinks a[href="/challenge"]': 'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
    '#entryLinks a[href="/atlas"]': 'M2 5l7-2 6 2 7-2v16l-7 2-6-2-7 2zM9 3v16M15 5v16',
    '#entryLinks a[href="#sources"]': 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
    '#entryLinks a[href="/demo"]': 'M3 11a9 9 0 1 1 2 7M3 5v6h6',
    '#allBenchmarks': 'M3 18a9 9 0 1 1 18 0M12 14l5-5'
  }
  return Object.entries(paths).map(([selector,path])=>{
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+path+'"/></svg>'
    return selector+' {--glyph:url("data:image/svg+xml,'+encodeURIComponent(svg)+'")}'
  }).join('\n')
}

export function fullHTML(fonts='') {
  const template = hostedRoute(read('index.html'))
  const html = template
    .replace('href="/app?demo=trials#challenge"', 'href="/demo#tour"')
    .replace('id="exploreLinks" aria-label="Examples">','id="exploreLinks" aria-label="Examples"><a href="/sample.html" data-report-sample="true" data-ja="分析結果を試す">Open a sample report</a><a href="/film" data-ja="動画を見る（1分53秒）">Watch 1:53</a><a href="/demo#gallery" data-ja="18件のデモを見る">Explore 18 demos</a>')
    .replace('Try a demo</b><span>Explore 1,201 papers without an API key', 'Take the 60-second tour</b><span>No API key needed')
    .replace("if (!demoPage && !location.search && !location.hash) {", `
      if (location.pathname==='/' && location.hash==='#usage') location.replace('/?monitor')
      if (location.pathname==='/' && /^#(?:samples|visuals|lab|challenge|visual-.*)$/.test(location.hash))
        location.replace('/demo'+location.hash)
      const landing = location.pathname==='/' && !demoPage && !location.hash && !location.search.startsWith('?watch=') && location.search!=='?monitor'
      $('entryLinks').hidden = !landing
      if (!demoPage && !location.search.startsWith('?watch=') && location.search!=='?monitor') arrangeWorkspace()
      $('hostedReports').onclick = () => {
        $('savedExplorer').open = true
        $('chooseReport').focus({preventScroll:true})
        $('savedExplorer').scrollIntoView({block:'start'})
      }
      if (landing) {
        $('hostedHome').hidden = true
        $('moreExamples').hidden = false
        $('moreExamples').append($('entryLinks'),$('allBenchmarks'))
        const secondary = document.createElement('div')
        secondary.className = 'extraDemos'
        secondary.append(...$('exploreLinks').querySelectorAll('a:not([data-report-sample])'))
        $('fullNav').prepend($('startWorkspace'))
        $('welcome').querySelector('.heroActions').append($('exploreLinks'))
        $('moreExamples').append($('monitorLink'))
        $('moreExamples').append(secondary)
        $('fullNav').append($('openArchive'))
        $('startWorkspace').onclick = () => openWorkspace()
        const questions = ${JSON.stringify(applicationPrompts)}
        buttons.forEach((button,i)=>{
          const example = node('small','')
          example.translate = false
          const update = () => example.textContent = localReview('“'+questions[i][0]+'”', '「'+questions[i][1]+'」')
          update()
          $('language').addEventListener('change',update)
          button.append(example)
          const choose = button.onclick
          button.onclick = () => { choose(); openWorkspace() }
        })
    `)
    .replace("      let connected\n      busy(true)", `
      else if (!demoPage && !location.search.startsWith('?watch=') && location.search!=='?monitor') {
        const brand = document.querySelector('header > strong')
        const home = node('a','')
        home.className = 'wordmark'
        home.href = '/'
        brand.replaceWith(home)
        home.append(brand)
        $('fullNav').append($('openArchive'))
        const selectedFiles = () => library ? selected().map(n=>n.file) : []
        const explore = installArchive($('archiveFlow'), {node,t:localReview,language:()=>$('language').value,graph:evidenceGraph,selection:selectedFiles})
        $('openArchive').onclick = () => explore(selectedFiles())
        $('language').addEventListener('change',()=>{
          if (!$('archiveFlow').hidden) explore()
        })
      }
      let connected
      busy(true)`)
    .replace(/if\(lens==='business'&&!\$\('prompt'\).value.trim\(\)\)\$\('openArchive'\).click\(\)\s+else openWorkspace\(\)/, 'openWorkspace()')
    .replace(/new IntersectionObserver\(\(\[entry\]\) => \{\s*light.hidden = !entry.isIntersecting\s*\}\).observe\(\$\('welcome'\)\)/, `
        const visibleGlass = new Set()
        const backdrop = new IntersectionObserver(entries=>{
          for(const entry of entries){
            if(entry.isIntersecting)visibleGlass.add(entry.target)
            else visibleGlass.delete(entry.target)
          }
          light.hidden = !visibleGlass.size
        })
        for(const id of ['welcome','fullNav','fields'])backdrop.observe($(id))`)
    .replace('</style>',fonts+`
      #workspaceTools {margin-top:var(--gap);min-width:0;border-top:var(--rule);padding-top:var(--gap)}
      #workspaceTools h3 {font:var(--meta);color:var(--muted);margin:0 0 var(--sm)}
      #workspaceTools > details {margin:0;border:0;border-bottom:var(--rule);background:transparent;border-radius:0;padding:0}
      #workspaceTools > details > summary {font:var(--meta);padding:var(--sm) 0;min-height:var(--touch);cursor:pointer}
      #workspaceTools > details[open] {padding-bottom:var(--sm)}
      #workspaceTools :is(select,input,button,textarea) {min-width:0;max-width:100%;box-sizing:border-box}
      #workspaceTools,#selectionGuide,#budgetDialog {overflow-wrap:anywhere}
      #selectionGuide:not([hidden]) {display:flex;flex-wrap:wrap;align-items:center;gap:var(--sm);margin:var(--sm) 0}
      #selectionGuide button,#goToSources {font:var(--meta);color:var(--control-ink)}
      #guideMessage {font:var(--meta);color:var(--warn)}
      #analysis #goToSources {width:100%;margin-block:var(--sm);background:var(--key);color:var(--on-key)}
      #focusHint {font:var(--meta);color:var(--muted)}
      #guideMessage:empty {display:none}
      #moreExamples {font:var(--meta);color:var(--control-ink)}
      #moreExamples summary {min-height:var(--touch);align-content:center;cursor:pointer}
      #moreExamples #entryLinks {margin:0}
      #moreExamples[open] {width:100%;background:var(--panel);border:var(--rule);border-radius:var(--rad);padding:var(--sm);text-align:center}

      #workspaceTools #contextLab .choice {display:block;max-width:100%}
      #workspaceTools #contextLab .choice select {width:100%}
      #workspaceTools #accountSettings > label {display:block;margin-block:var(--sm)}
      #workspaceTools #keyInfo {display:block;color:var(--muted)}
      #keyRequest #acceptKey {flex:1}
      #selectionGuide button {padding-block:var(--tiny);min-height:var(--touch)}
      .replayPage :is(#workspaceTools,#goToSources,#selectionGuide) {display:none}
      .setup :is(#pickerMessage,#sourceName,#historyBox,#runContext,#runNote,#progress,#error) {overflow-wrap:anywhere;max-width:100%}
      .setup #alertControl label {min-height:var(--touch);display:flex;align-items:center;gap:var(--tiny)}
      .setup #alertControl input {flex-shrink:0}
      .setup:not(.replayPage) #modeLabel,.setup:not(.replayPage) #emptySources,
      .setup #options:not(.running) #storage:empty,
      .setup:not(.replayPage) #options:not(.running) #cost,
      .setup:not(.replayPage) #options:not(.running) label:has(#count:disabled),
      .setup:not(.replayPage) #options:not(.running):has(#count:disabled) #countHint,
      .setup:not(.replayPage) #options:not(.running) #recoveryOption:not(:has(:checked)) small {display:none}
      .setup:not(.replayPage) #options:not(.running) #inspectPlan + small {display:block;font:var(--meta);color:var(--muted)}
      #options > label:has(#consent) {padding:var(--sm);background:var(--canvas);border-radius:var(--sm);border:var(--rule)}
      #options > label:has(#consent:focus-visible) {outline:var(--ring)}
      #options > label:has(#consent:checked) {border-color:var(--brand)}
      .setup #options:not(.running) :is(#manage,#inspectPlan) {font:var(--meta)}
      .setup #analysis :is(#scope,#depthHint,#countHint),.setup #sources #pickerHint {font:var(--meta);margin-block:var(--sm)}
      .setup #alertControl:has(#alertInfo:empty) {margin-block:var(--tiny)}
      .setup #options:not(.running) > :is(details,label,div) {margin-block:var(--sm)}
      .setup #actions #progress:empty {display:none}
      .setup #analysis #run {min-height:3rem}
      .setup :is(#consent,#persist,#alerts,#retainCall) {inline-size:1.1rem;block-size:1.1rem;vertical-align:middle}
      .setup :is(#tools,#workspaceTools,#actions,#error,#output) {scroll-margin-block:var(--gap)}
      .setup #workspaceTools > details > summary:focus-visible {outline-offset:2px}
      .setup.analyzing :is(#workspaceTools,#entryLinks,#selectionGuide,#goToSources,#alertControl,#withoutQuestion,#patentReview,#literatureMode,#studyLink,#savedExplorer,#archiveFlow,#revisit),
      .setup.analyzing #analysis > label:has(#revisit) {display:none}
      @media(max-width:44rem){
        #fullNav {justify-content:center}
        .setup #analysis > h2 {margin-bottom:var(--sm)}
        .setup #analysis #revisit {min-height:5rem;height:5.5rem}
        .setup #analysis #options:not(.running) > :is(details,label,div) {margin-block:var(--tiny)}
        .setup #analysis #options > details > summary {min-height:var(--touch);padding-block:var(--tiny);align-content:center}
        .setup #analysis #selectionGuide {margin-block:var(--tiny)}
        .setup #analysis #alertControl label {font:var(--meta)}
        .setup #analysis #options > label:has(#consent) {font:var(--meta)}
        .setup #analysis #inspectPlan {padding-block:var(--tiny);min-height:var(--touch)}
        #workspaceTools > details > summary {padding-block:1rem}
      }
      #accountSettings .row, #keyRequest .row {display:flex;gap:var(--sm);flex-wrap:wrap;margin-block:var(--sm)}
      #accountSettings input[type=password],#requestedKey {min-width:0;max-width:100%;width:100%;box-sizing:border-box;padding:var(--sm);color:inherit;background:var(--panel);border:var(--rule);border-radius:var(--sm)}
      #accountSettings #personalKey {flex:1 1 9rem}
      #providerKeys details {margin-top:var(--sm)}
      #providerKeys label {display:block;margin-block:var(--sm)}
      #keyRequest {max-width:min(30rem,90vw)}
      .landing #fields button small {grid-column:1/-1;display:block;border-top:var(--rule);padding-top:var(--sm);margin-top:var(--sm);font:var(--body);color:var(--ink)}
      .landing #fields button {align-content:start}
      .landing #welcome {padding-bottom:var(--gap);min-height:calc(90svh - var(--bar))}
      .landing #fullNav {max-width:65rem;margin:0 auto var(--lg);gap:var(--sm);justify-content:center}
      .landing #moreExamples:not([open]) {border:none;padding:0;background:none;margin:0}
      .landing #moreExamples[open] {background:var(--glass)}
      .landing #moreTitle {list-style:none}
      .landing #moreTitle::-webkit-details-marker {display:none}
      .landing #moreTitle::after {content:"";width:.45rem;height:.45rem;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-20%) rotate(45deg)}
      .landing #moreExamples[open] #moreTitle::after {transform:translateY(20%) rotate(225deg)}
      .landing #moreExamples[open] #entryLinks {margin:var(--sm) auto}
      .landing #welcome #exploreLinks {margin:0}
      .landing header #samplesLink {display:none}
      @media(max-width:36rem) {
        body.landing header:has(#demoLink) {display:grid;grid-template-columns:auto 1fr;gap:.5rem}
        body.landing header #demoLink,body.landing header .choice {justify-self:end}
        body.landing header #theme {justify-self:start}
      }
      body.landing #welcome .heroActions a.tryReplay[href] {background:var(--key)!important;color:var(--on-key)}
      .landing #welcome #exploreLinks a[data-report-sample] {padding:.75rem 1.25rem}
      @media(max-width:48rem){.landing #welcome #exploreLinks a[data-report-sample] {width:100%}}
      .landing #fullNav a:is(:hover,:focus-visible) {text-decoration:none}
      .landing .extraDemos {justify-content:center}
      .landing :is(#welcome .heroActions,#welcome #exploreLinks,#fullNav) :is(a,button,#moreTitle) {
        display:inline-flex;flex-direction:row;align-items:center;justify-content:center;gap:.55rem;
        color:var(--ink);text-decoration:none;font:var(--meta);text-align:center;
        min-height:2.85rem;max-width:100%;padding:.55rem 1rem;margin:0;
        border:1px solid var(--edge);border-radius:.5rem;background:var(--glass);
        box-shadow:none
      }
      .landing #welcome .heroActions :is(button,a) {padding:.75rem 1.25rem}
      .landing #welcome .heroActions a.tryReplay {border-color:var(--key-edge);background:var(--key);color:var(--on-key);order:-1}
      .landing #welcome .heroActions a.tryReplay:hover {background:var(--key);filter:brightness(1.1)}
      .landing .extraDemos {display:flex;flex-wrap:wrap;gap:var(--sm);margin-block:var(--sm)}
      .landing .extraDemos a::before {display:none}
      .landing #welcome .heroActions .tryReplay::before {background:currentColor}
      .landing #welcome .heroActions .tryReplay span {color:inherit}
      .landing #welcome .tryReplay span:last-child {display:none}
      .landing #fullNav #entryLinks a::after {content:none}
      .landing :is(#welcome .heroActions,#welcome #exploreLinks,#fullNav) :is(a,button,#moreTitle)::before {
        content:"";flex:none;width:1.15rem;height:1.15rem;background:var(--brand);
        -webkit-mask:var(--glyph) center/contain no-repeat;mask:var(--glyph) center/contain no-repeat
      }
      ${landingIcons()}
      @supports (backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px)) {
        .landing :is(#welcome .heroActions,#welcome #exploreLinks,#fullNav) :is(a,button,#moreTitle),
        .landing #fields button {
          background:var(--glass-surface);
          -webkit-backdrop-filter:var(--composer-filter);backdrop-filter:var(--composer-filter);
          border-color:light-dark(#3b409d40,#e2e5ef38)
        }
        .landing #fields button {box-shadow:inset 0 1px 0 #ffffff20,0 8px 28px #00000012}
        .landing #fields button[aria-pressed=true] {background-color:var(--selected-surface);border-color:var(--brand)}
      }
      .landing :is(#welcome .heroActions,#welcome #exploreLinks,#fullNav) :is(a,button,#moreTitle):is(:hover,:focus-visible),
      .landing #fields button:hover {border-color:var(--brand);background-color:var(--selected-surface)}
      @media(max-width:40rem){
        .landing #welcome .heroActions .tryReplay {flex-wrap:wrap;border-radius:.5rem;gap:.3rem .55rem}
        .landing #welcome .tryReplay span:first-of-type {flex-basis:100%;text-align:center;color:inherit}
        .landing #welcome #exploreLinks,.landing #fullNav {gap:.55rem}
        .landing :is(#welcome #exploreLinks,#fullNav) :is(a,button,#moreTitle) {padding-inline:.8rem}
      }

      #fullNav :is(#hostedReports,#openArchive) {font:var(--meta);padding:var(--tiny) var(--sm);color:var(--control-ink)}
      #fullNav a {font:var(--meta);color:var(--control-ink);min-height:var(--touch);align-content:center;text-underline-offset:.22em}
      #fullNav {display:flex;gap:var(--gap);flex-wrap:wrap;align-items:center;margin:var(--gap) auto}
      .replayPage #fullNav,.analyzing #fullNav {display:none}
    </style>`)
    .replace("if (target === $('revisit') && target.value.trim()) $('contextLab').open = true", '')
    .replace("const target = filled ? question : $('upload')", "const target = filled ? question : library ? $('approach') : $('upload')")
    .replace("const panel = filled ? $('analysis') : $('sources')", "const panel = filled || library ? $('analysis') : $('sources')")
    .replace("$('selectedCount').textContent =", "$('selectedCount').dataset.count = picked.length\n        $('selectedCount').textContent =")
    .replace("picked.length + ' / ' + library.length + ' FILES'", "picked.length.toLocaleString('en') + ' / ' + library.length.toLocaleString('en') + ' FILES'")
    .replace('if (stats.preview || !accepted) {','if (stats.preview || !accepted || !(await requestKey())) {')
    .replace("workspace.href='/'","workspace.href='/app'")
    .replace("else if (!library && lens !== 'patent')", "else if (lens !== 'patent')")
    .replace(/(id="inputRate"\s+value=")0"/,'$1'+'0.10"')
    .replace(/(id="outputRate"\s+value=")0"/,'$1'+'0.50"')
    .replace('Move verified excerpts from both passes between ports.', 'Move verified excerpts from both passes between workspaces.')
    .replace('on both ports.', 'in both workspaces.')
    .replace('if (!demoPage && location.hash)', 'if (!demoPage)')
    .replace('<div class="heroActions">', '<div class="heroActions"><button id="startWorkspace" type="button" translate="no"></button>')
    .replace('<nav aria-label="Discovery field"', '<nav id="fullNav" translate="no"><a href="/" id="hostedHome"></a><a href="/quick?invite=1" id="hostedInvite" target="_blank" rel="noopener"></a><a href="/app?demo=business" target="_blank" rel="noopener" id="guidedLink"></a><a href="/benchmark" target="_blank" rel="noopener" id="allBenchmarks"></a><button id="hostedReports" type="button"></button><details id="moreExamples" hidden><summary id="moreTitle"></summary></details></nav><nav aria-label="Discovery field"')
    .replace('<label id="modeLabel"',settings+'<label id="modeLabel"')
    .replace('<script type="module">',`<script type="module">
      import {workspaceFetch as fetch, requestKey, arrangeWorkspace} from '/public-client.mjs'
      ${receiveSelection}
    `)
    .replace("if (exampleKey==='fees')", "if (landing) buttons.forEach(b=>b.setAttribute('aria-pressed','false'))\n            if (!demoPage) receiveSelection()\n            if (exampleKey==='fees')")
    .replace('Buyer credentials found. Meter requires 5,000 credits per analysis. Balance unverified.','Enter Parallax credentials in External services before submitting. Verify the current price and your balance.')
    .replace(/<small>Requires browser saving\.[^<]+<\/small>/,'<small id="retainInfo" translate="no"></small>')
    .replace(/<p>\s+Shared across updated Serendipity processes on this Mac\.[^<]+<\/p>/, '<p id="usageCoverage" translate="no"></p>')
    .replace(/'Port ' \+\s+location.port \+/, "'Browser' +")
    .replace(/'Resume on port ' \+\s+location.port \+/, "'Resume in this browser' +")
    .replaceAll("'Port ' + location.port", "'This browser'")
    .replace(/'Browser storage enabled on port ' \+\s+location.port \+/, "'Browser storage enabled' +")
    .replace("'Stay in this browser on port ' + location.port", "'Stay in this browser'")
    .replace('Start the local Serendipity server and reload.', 'Could not load the workspace. Check your connection and reload.')
    .replaceAll('on this Mac','in this browser').replaceAll('local server','browser worker').replaceAll('Local server','Browser worker')
  if (!html.includes("if (landing) {") || !html.includes("if (!demoPage && !location.search.startsWith('?watch=')") || !html.includes('receiveSelection()\n            if') || !html.includes('id="personalKey"')) throw Error('Incomplete workspace template')
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]
  const hash = createHash('sha256').update(script.replaceAll('\r\n','\n')).digest('base64')
  const policy = `default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; worker-src 'self'; script-src 'self' 'sha256-${hash}'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self'`
  return html.replace('<meta charset="utf-8" />', `$&<meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer">`)
}

export async function writeWorkspace(out,fonts,write) {
  const engine = await browserEngine()
  write('workspace-engine.js',engine)
  const app = fullHTML(fonts)
  write('index.html',app)
  write('app.html',app)
  for (const name of ['public-client','public-providers','vault','archive-discovery','trial-groups','targets','research','similarity','target-workspace']) {
    const adapter = ['archive-discovery','research','target-workspace'].includes(name)
      ? "import {workspaceFetch as fetch} from './public-client.mjs'\n" : ''
    write(name+'.mjs',adapter+read(name+'.mjs'))
  }
  write('api/providers.mjs',providerSource())
  return [
    {source:'/quick',destination:'/quick.html'},
    {source:'/app',destination:'/app.html'},
    {source:'/benchmark',destination:'/app.html'},
    ...await writePages(out,fonts),
  ]
}
