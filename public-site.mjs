// Build into a new directory so the deployment never includes local sources or keys.
// bun public-site.mjs OUT --webfonts
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { writeWorkspace, applicationPrompts } from './public-workspace.mjs'
import { webfontCss } from './app.mjs'
import {filmPage,reviewPage} from './public-review.mjs'
import {sampleReport} from './report-sample.mjs'
import { trialHTML } from './paper-study.mjs'
import { installLanguage, lexicalSearch, radarArchive, readRadarArchive } from './vault.mjs'
import { importReferences, searchPairs } from './archive-discovery.mjs'
import { browserSource, liveDialog, serverSource } from './public-live.mjs'

export async function searchCatalog(items, query, progress, cancelled) {
  const normalize = s => s.normalize('NFKC').toLowerCase()
  const phrase = normalize(query.trim())
  const words = phrase.match(/[\p{L}\p{N}]+/gu) || []
  const terms = new Set()
  for (const word of words) {
    if (terms.size >= 32) break
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word) && word.length > 2) {
      for (let i=1;i<word.length && terms.size<32;i++) terms.add(word.slice(i-1,i+1))
    } else if (!/^(the|and|for|what|how|why|are|is|of|to|in|a|an|do|we)$/.test(word)) terms.add(word)
  }
  const hits = []
  const locate = (text, term) => {
    const first = text.indexOf(term)
    if (first < 0 || !/^[a-z0-9 ]+$/.test(term)) return first
    for (let i=first;i>=0;i=text.indexOf(term,i+1)) {
      if (!/[a-z0-9]/.test(text[i-1] || '') && !/[a-z0-9]/.test(text[i+term.length] || '')) return i
    }
    return -1
  }
  let skipped = 0
  // Safari reports every file read to its main process while extensions are enabled. A 23,262-file
  // vault read at about 1,600 files per second exhausted that process (2026-12-16), so reads stay
  // few at a time, paced, and kept for later searches within a fixed budget.
  const parallel = 4, readsPerSecond = 300, cacheBudget = 128e6, chunk = 262144
  let next = 0, cached = 0
  for (const item of items) if (item.cachedText !== undefined) cached += item.bytes
  // Spacing from the previous slot, not from the start, so a slow stretch is never repaid in a burst.
  async function pace() {
    const now = performance.now(), slot = Math.max(next, now)
    next = slot + 1000 / readsPerSecond
    if (slot > now) await new Promise(resolve=>setTimeout(resolve,slot-now))
  }
  async function read(item, index) {
    let best = 0, excerpt = ''
    const score = (source, path = false) => {
      const text = normalize(source)
      let at = locate(text,phrase)
      let points = at < 0 ? 0 : terms.size + 1
      for (const term of terms) {
        const pos = locate(text,term)
        if (pos < 0) continue
        points++
        if (at < 0) at = pos
      }
      if (!points) return
      points = points*2 + (path ? 0 : 1)
      if (points <= best) return
      best = points
      // Copy the short preview so a hit cannot retain an entire file buffer.
      excerpt = path ? '' : Array.from(source.slice(Math.max(0,at-70),at+150)).join('').trim()
    }
    score(item.name,true)
    try {
      if (!item.file) score(item.text)
      else if (item.cachedText !== undefined) score(item.cachedText)
      else if (item.bytes <= chunk) {
        await pace()
        if (cancelled()) return
        const text = await item.file.text()
        if (cached + item.bytes <= cacheBudget) {
          // Non-enumerable so exports and copies of the catalog never carry the cached text.
          Object.defineProperty(item,'cachedText',{value:text,configurable:true})
          cached += item.bytes
        }
        score(text)
      } else {
        const decoder = new TextDecoder()
        let tail = ''
        for (let i=0;i<item.bytes;i+=chunk) {
          if (cancelled()) return
          await pace()
          if (cancelled()) return
          const end = i+chunk
          const part = tail+decoder.decode(await item.file.slice(i,end).arrayBuffer(),{stream:end<item.bytes})
          score(part)
          tail = part.slice(-Math.max(256,phrase.length))
        }
      }
    } catch {
      skipped++
      return
    }
    if (best) hits.push({item,index,score:best,excerpt})
  }
  if (!phrase) return {hits,skipped}
  let last = performance.now()
  for (let i=0;i<items.length;i+=parallel) {
    if (cancelled()) return
    await Promise.all(items.slice(i,i+parallel).map((item,j)=>read(item,i+j)))
    if (cancelled()) return
    if (performance.now()-last > 100 || i+parallel>=items.length) {
      progress(Math.min(i+parallel,items.length))
      await new Promise(resolve=>setTimeout(resolve,0))
      last = performance.now()
    }
  }
  hits.sort((a,b)=>b.score-a.score || a.index-b.index)
  return {hits,skipped}
}

function publicWorkspace(modes, art, prompts) {
  const $ = id => document.getElementById(id)
  // Existing bookmarks from the replay-only site still refer to the same chapter.
  if ((location.hash && !['#usage','#workspace'].includes(location.hash)) || new URLSearchParams(location.search).get('demo') === 'trials') {
    location.replace('/demo' + (location.hash || '#challenge'))
    return
  }
  window.addEventListener('hashchange', () => {
    if (location.hash === '#workspace') enter()
    else if (location.hash === '#usage') show('usage')
    else if (location.hash) location.replace('/demo' + location.hash)
    else if (!running) $('backHome').click()
  })
  const panel = $('archiveFlow')
  const prompt = $('prompt')
  const field = $('quickField')
  const sources = $('sourceDialog')
  const fields = [
    ['Business Discovery', 'libraryExample', 'Explore a saved library', '保存した資料を調べる'],
    ['Patent Discovery', 'visual-patent-claims', 'Compare patent claims', '特許の構成要件を比べる'],
    ['Drug Discovery', 'oneTrial', 'Which papers share a trial?', '同じ試験を扱う論文は？'],
  ]
  const workspace = $('workbench')
  const applications = $('applications')
  const approach = $('approach')
  const question = $('revisit')
  modes.forEach(([label],i) => {
    field.add(new Option(label,String(i)))
    approach.add(new Option(label,String(i)))
  })
  const cards = modes.slice(0,3).map(([label,description],i) => {
    const button = document.createElement('button')
    button.innerHTML = art(i)
    for (const [tag,text] of [['b',label],['span',description]]) {
      button.append(Object.assign(document.createElement(tag),{textContent:text}))
    }
    button.onclick = () => selectMode(i)
    $('fields').append(button)
    const entry = button.cloneNode(true)
    entry.setAttribute('aria-controls','workbench')
    entry.append(document.createElement('q'),document.createElement('small'))
    entry.onclick = () => {
      selectMode(i)
      enter()
    }
    applications.append(entry)
    return button
  })
  function selectMode(i) {
    approach.selectedIndex = field.selectedIndex = i
    cards.forEach((button,index)=>button.setAttribute('aria-pressed',String(i === index)))
    $('scope').textContent = modes[i][2]
    $('withoutQuestion').hidden = i !== 0
  }
  selectMode(0)
  approach.onchange = () => selectMode(approach.selectedIndex)
  question.oninput = () => { prompt.value = question.value; question.setCustomValidity(''); clearSearch() }
  installLanguage()
  const tr = (en, ja) => $('language').value === 'ja' ? ja : en
  const make = (tag, text) => Object.assign(document.createElement(tag), {textContent:text})
  let theme = 'dark'
  try { theme = localStorage.getItem('serendipity-theme') || theme } catch {}
  const next = {dark:'system', system:'light', light:'dark'}
  if (!Object.hasOwn(next, theme)) theme = 'dark'
  function applyTheme() {
    document.documentElement.dataset.theme = theme
    $('theme').textContent = theme[0].toUpperCase() + theme.slice(1)
  }
  $('theme').onclick = () => {
    theme = next[theme]
    try { localStorage.setItem('serendipity-theme',theme) } catch {}
    applyTheme()
  }
  applyTheme()
  let records = [], catalog = [], mode = '', running = false, activeSources
  function openFull(event) {
    if (!window.BroadcastChannel || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const nonce = crypto.randomUUID()
    const channel = new BroadcastChannel('workspace-'+nonce)
    const selection = {
      type:'selection', field:modes[field.selectedIndex][0],
      question:workspace.hidden ? prompt.value : question.value, budget:$('budget').value,
      files:catalog.map(({name,text,file,checked})=>({
        file:file || new File([text],name,{type:'text/plain'}),path:name,checked,
      })),
    }
    channel.onmessage = ({data})=>{
      if (data?.type==='ready') {
        channel.postMessage(selection)
        channel.close()
      }
    }
    setTimeout(()=>channel.close(),60000)
    window.open('/app#open='+nonce,'_blank','noopener')
  }
  $('advanced').onclick = $('transferWork').onclick = openFull
  function enter() {
    if (location.hash !== '#workspace') history.replaceState(null,'','#workspace')
    $('welcome').hidden = true
    applications.hidden = true
    workspace.hidden = false
    question.value = prompt.value
    selectMode(field.selectedIndex)
    $('workTitle').focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  $('backHome').onclick = () => {
    clearSearch()
    history.replaceState(null,'',location.pathname+location.search)
    workspace.hidden = true
    $('welcome').hidden = false
    applications.hidden = false
    mode = ''
    panel.hidden = true
    prompt.focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  const live = installLive({
    tr, records:()=>records, field:()=>modes[field.selectedIndex][0], scope:()=>modes[field.selectedIndex][2],
    showWork:enter,
    exclude(indices) {
      const chosen = catalog.filter(item=>item.checked)
      for (const i of indices) chosen[i].checked = false
      showList()
      return updateSelection()
    },
    lock(active,ids) {
      running = active
      activeSources = active ? new Set(catalog.filter(item=>item.checked).filter((item,i)=>ids.has(i+1))) : null
      for (const el of [...cards,approach,$('budget'),$('upload'),$('reset'),$('clearAll'),$('withoutQuestion'),$('include'),$('exclude'),$('recent'),$('backHome'),$('addSource')]) el.disabled = active
      question.readOnly = active
      $('runWork').hidden = active
      $('workMeter').hidden = !active
      workspace.classList.toggle('comparing',active)
      setSelectionLabel()
      $('workResults').setAttribute('aria-busy',String(active))
      if (active) {
        clearSearch()
        mode = ''
        panel.hidden = true
        $('selection').open = true
        enter()
      }
      if (active) $('filter').value = ''
      showList()
      syncCounts()
      if (active) $('workMeter').scrollIntoView({block:'center'})
    },
    question:()=>prompt.value.trim(), refresh:()=>{ $("workUsage").textContent = live.usage(); if (mode) draw() },
  })
  function setSelectionLabel() {
    $('selectionLabel').textContent = running ? tr('Sources in this run','今回の対象資料') : tr('Review and edit selection','選択内容を確認・編集')
  }
  function labels() {
    setSelectionLabel()
    $('exploreLinks').setAttribute('aria-label',tr('Examples','例を見る'))
    const links = [tr('Comparison Lab','比較ラボ'),tr('Sample results','結果サンプル'),tr('Visualizations','可視化ギャラリー')]
    Array.from($('exploreLinks').children).forEach((link,i)=>{ link.textContent = links[i] })
    applications.setAttribute('aria-label',tr('Discovery applications','用途から探索を始める'))
    prompts.forEach(([en,ja],i)=>{
      const entry = applications.children[i]
      entry.querySelector('q').textContent = tr(en,ja)
      entry.querySelector('small').textContent = tr('Open workspace →','ワークスペースを開く →')
    })
    $('openArchive').textContent = tr('Quick workspace · Files, folders or Zotero →','簡易版を開く · ファイル、フォルダ、Zotero →')
    $('samplesLink').querySelector('.fullLabel').textContent = tr('Sample results','結果サンプル')
    $('samplesLink').querySelector('.shortLabel').textContent = tr('Samples','結果例')
    $('sourceHint').textContent = tr('Search in this tab. Nothing is sent unless you confirm a live request.', '資料はこの端末内で検索します。送信する前に内容を確認できます。')
    $('dropHint').textContent = tr('Or drag a folder onto Choose folder or Obsidian vault.', '「フォルダを選択」か「Obsidian 保管庫」にフォルダをドラッグしても読み込めます。')
    $('advanced').textContent = tr('Full workspace →','全機能版を開く →')
    $('transferWork').textContent = tr('Open full workspace →','全機能版で開く →')
    $('fullHelp').textContent = tr('Compare across batches, save progress and build an interactive report. Opens in a new tab with your selection.', '分割をまたぐ分析、進捗保存、対話型レポートを利用できます。選択を新しいタブに引き継ぎます。')
    $('install').textContent = tr('Get the local app →','ローカル版を入手 →')
    $('notice').textContent = tr('Search locally for free. Run Savant with an invite or your own key.', '端末内の検索は無料です。招待コードかご自身のキーでSavantを試せます。')
    $('backHome').textContent = tr('← Home','← ホーム')
    $('workTitle').textContent = tr('Discovery workspace','探索ワークスペース')
    $('clearAll').textContent = tr('Clear sources','資料をクリア')
    $('onlyLabel').textContent = tr('Show selected only','選択した資料だけを表示')
    $('stopSearch').textContent = tr('Cancel','キャンセル')
    $('logTitle').textContent = tr('Request log','送信履歴')
    $('logHint').textContent = tr('The log excludes keys, file names, questions and document text.','キー、ファイル名、問い、資料の本文を含まない履歴です。')
    $('saveLog').textContent = tr('Save request log (.txt)','送信履歴を保存（.txt）')
    $('loadHint').textContent = tr('Choose files or a folder. Obsidian imports Markdown only. Open a .radar snapshot by itself to restore its notes.', 'ファイルかフォルダを選びます。ObsidianはMarkdownだけを読み込みます。.radarを単独で開くとノートを復元できます。')
    $('reset').textContent = tr('Load example','例を読み込む')
    $('workInstall').textContent = tr('Get the local app for automatic imports ↗','自動取り込みに使えるローカル版を入手 ↗')
    $('saveRadar').textContent = tr('Save selection as .radar','選択した資料を.radarで保存')
    $('externalHint').textContent = tr('Search in a new tab, then paste the passage you want to include. Your notes are not sent to the search site.', '別タブで検索し、追加する文章を貼り付けてください。ノートは検索先に送りません。')
    $('webQuery').placeholder = tr('Search terms for Google','Googleで検索する語句')
    $('webSearch').textContent = tr('Search Google ↗','Googleで検索 ↗')
    $('sourceTitleInput').placeholder = tr('Title or URL','タイトルまたはURL')
    $('sourceText').placeholder = tr('Paste a passage','文章を貼り付ける')
    for (const id of ['webQuery','sourceTitleInput','sourceText']) $(id).setAttribute('aria-label',$(id).placeholder)
    $('addSource').textContent = tr('Add to sources','資料に追加')
    $('externalLabel').textContent = tr('Web search & external sources','Web検索・外部資料')
    $('workUsage').textContent = live.usage()
    if (catalog.length) showList()
    if (result) renderHits()
    syncCounts()
    if (mode) draw()
  }
  $('language').addEventListener('change', labels)
  function draw() {
    const usage = mode === 'usage'
    const query = mode === 'search' ? prompt.value.trim() : ''
    const title = make('h2', usage ? tr('Usage monitor','利用状況') : query ? tr('Matching passages','一致した箇所') : tr('Shared terms','共通する言葉'))
    const close = make('button',tr('Close','閉じる'))
    close.onclick = () => {
      mode = ''
      panel.hidden = true
      panel.replaceChildren()
      if (workspace.hidden) prompt.focus()
      else question.focus()
    }
    const row = make('div','')
    row.className = 'row'
    row.append(title,close)
    panel.replaceChildren(row)
    panel.hidden = false
    panel.append(make('p',tr(records.length+' records in this tab','このタブの資料は'+records.length+'件です。')),make('small',live.usage()))
    if (!usage && records.length && !large()) {
      if (query) {
        const hits = lexicalSearch(records, query, 'bm25')
        panel.append(make('h3',tr('Local search','端末内の検索')+' · '+query))
        if (!hits.length) panel.append(make('p',tr('No matching words. Try a different search.', '一致する語がありません。別の語で検索してください。')))
        for (const hit of hits) panel.append(make('b',hit.path),make('blockquote',hit.text))
      } else {
        const pairs = searchPairs(records).slice(0,8)
        if (!pairs.length) panel.append(make('p',tr('No distinctive terms shared yet. Try a question or choose two related records.', '共通する特徴語が見つかりません。問いを入力するか、関連のある資料を2件選んでください。')))
        for (const {ids,words} of pairs) {
          const detail = make('details','')
          detail.append(make('summary',ids.map(id=>records[id].name).join(' ↔ ')+' · '+words.join(', ')))
          for (const id of ids) detail.append(make('b',records[id].name),make('blockquote',records[id].text))
          panel.append(detail)
        }
      }
    }
    if (!workspace.hidden) return
    const actions = make('div','')
    actions.className = 'gapActions'
    const choose = make('button',records.length ? tr('Replace sources','資料を入れ替える') : tr('Choose sources','資料を選ぶ'))
    choose.onclick = () => sources.showModal()
    actions.append(choose)
    if (records.length) {
      const clear = make('button',tr('Clear sources','資料をクリア'))
      clear.onclick = () => $('clearAll').click()
      actions.append(clear)
      if (records.length >= 2) {
        const analyze = make('button',tr('Analyze with my SubQ key','自分のSubQキーで分析'))
        analyze.className = 'primary'
        analyze.onclick = () => $('ownKey').click()
        actions.prepend(analyze)
      }
    }
    const [,route,en,ja] = fields[field.selectedIndex] || fields[0]
    const example = make('a',tr('Example · ','例 · ')+tr(en,ja)+' →')
    example.href = '/demo#'+route
    actions.append(example)
    panel.append(actions,make('small',$('notice').textContent),$('install').cloneNode(true))
    panel.lastChild.removeAttribute('id')
  }
  function show(view) {
    mode = view
    draw()
    panel.focus({preventScroll:true})
    panel.scrollIntoView({block:'start'})
  }
  $('monitorLink').onclick = event => { event.preventDefault(); show('usage') }
  let pending = 'search'
  function start(view) {
    pending = view
    enter()
    if (records.length && !large()) { mode = view; draw() }
    else panel.hidden = true
  }
  $('attach').onclick = () => { pending = 'search'; sources.showModal() }
  $('openArchive').onclick = () => start('pairs')
  $('continueSetup').onclick = () => start('search')
  field.onchange = () => { selectMode(field.selectedIndex); if (mode) draw() }
  prompt.onkeydown = event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
    event.preventDefault()
    start('search')
  }
  let catalogBytes = 0, scan = 0, scanning = false, result
  const large = () => catalogBytes > safeBytes
  const contextLimit = () => discoveryLimit('archive',$('budget').value,catalogBytes,catalog.length)
  $('budget').onchange = () => syncCounts()
  const number = n => n.toLocaleString('en-US')
  let revision = 0, reading = false, skippedNotes = []
  const mb = bytes => (bytes/1000000).toFixed(2)+' MB'
  function syncCounts() {
    const selected = running ? [...activeSources] : catalog.filter(item=>item.checked)
    const bytes = selected.reduce((n,item)=>n+item.bytes,0)
    const exceeds = bytes > maxBytes
    const count = number(catalog.length)
    $('total').textContent = tr(count+' RECORDS',count+'件')
    $('tools').hidden = $('clearAll').hidden = !catalog.length
    $('loadHint').hidden = !!catalog.length
    $('selectedCount').textContent = number(selected.length)+(running ? tr(' in this run','件が分析対象') : tr(' selected','件を選択'))
    $('size').textContent = (bytes < 100000 ? Math.ceil(bytes/1000)+' KB' : mb(bytes))+' / 1 GB'
    $('collection').hidden = !large() || running
    $('collectionHint').textContent = mb(catalogBytes)+tr(' total · Search all files locally. Large selections are split into separate requests.',' · 全件を端末内で検索できます。大きな資料は複数回に分けて送信します。')
    $('recent').hidden = !catalog.some(item=>item.file?.lastModified)
    $('withoutQuestion').textContent = large() && !selected.length && !$('recent').hidden ?
      tr('Find a question in recent files','最近の資料から問いを探す') : tr('Find a question across my files','問いを決めずに資料から探す')
    $('recent').textContent = (selected.length ? tr('Replace with recent files · up to ','最近の資料に絞る · 最大') : tr('Select recent files · up to ','最近の資料を選ぶ · 最大'))+(contextLimit()/1e6)+' MB'
    $('selectAll').hidden = selected.length === catalog.length || catalogBytes > maxBytes
    $('selectAll').textContent = tr('Select all ','全')+count+tr(' files','件を選択')
    question.placeholder = large() ? tr('Enter keywords or a question to search all files','キーワードや問いを入力して全資料を検索') : ''
    $('searchWork').textContent = large() ? tr('Search all '+count+' locally','全'+count+'件を端末内で検索') : tr('Search locally','端末内で検索')
    $('searchWork').classList.toggle('primary',large() && !records.length)
    $('saveRadar').disabled = reading || !records.length
    $('pickerMessage').textContent = reading ? tr('Reading selected notes…','選択したノートを読み込んでいます…') :
      exceeds ? tr('Select up to 1 GB for analysis. You can still search all files.', '分析対象を1 GB以内に絞ってください。全件検索は引き続き使えます。') :
      skippedNotes.length ? tr('Empty or unreadable notes skipped','空または読み込めないノートを除外しました')+' · '+number(skippedNotes.length)+' · '+skippedNotes.slice(0,3).join(', ') : ''
    $('runWork').disabled = running || reading || scanning || records.length < 2
    const hasResults = $('workResults').hasChildNodes()
    // Samples must never replace a tab holding a selected vault or a running analysis.
    for (const link of document.querySelectorAll('a[href^="/demo"]:not(.tryReplay)')) {
      if (catalog.length || running) {
        link.target = '_blank'
        link.rel = 'noopener'
      } else link.removeAttribute('target')
    }
    $('workHint').hidden = running || hasResults
    $('runWork').classList.toggle('primary',!hasResults)
    $('runWork').textContent = hasResults ? tr('Review a new run from the start','最初から実行する内容を確認') : tr('Review with my SubQ key','自分のSubQキーで送信内容を確認')
    $('logBox').hidden = !running && !$('diagnostics').childElementCount
    $('searchWork').disabled = running || scanning || reading || (!large() && !records.length)
    $('workHint').textContent = bytes > contextLimit() && !exceeds && records.length >= 2 ? tr('Review the request count and estimated cost before sending.', '送信前にリクエスト数と概算料金を確認できます。') : large() && !records.length ? tr('Choose at least two files. Only the files you confirm go to SubQ.', '比較する資料を2件以上選んでください。SubQへ送るのは確認した資料だけです。') :
      records.length < 2 ? tr('Choose at least two records to compare them in Savant.', 'Savantで比較する資料を2件以上選んでください。') : ''
    $('attachNote').textContent = records.length ? tr(records.length+' records',records.length+'件') : tr('Files, folder or vault','ファイル、フォルダ、保管庫')
    $('ownKey').disabled = reading
    $('workUsage').hidden = !running && !$('workResults').hasChildNodes()
  }
  const matches = () => {
    const filter = $('filter').value.trim().toLowerCase()
    return catalog.filter(item=>(running ? activeSources.has(item) : !$('only').checked || item.checked) && item.name.toLowerCase().includes(filter))
  }
  function showList() {
    const found = matches()
    $('matched').textContent = number(found.length)+' / '+number(catalog.length)
    const list = $('list')
    list.replaceChildren()
    list.scrollTop = 0
    let cursor = 0
    function more() {
      for (const item of found.slice(cursor,cursor+60)) {
        const row = make('div','')
        row.className = 'sourceItem'
        const box = document.createElement('input')
        box.type = 'checkbox'
        box.checked = item.checked
        box.disabled = running
        box.setAttribute('aria-label',item.name)
        box.onchange = () => {
          if (!live.canChange()) { box.checked = item.checked; return }
          item.checked = box.checked
          if ($('only').checked) showList()
          updateSelection()
        }
        const detail = make('details','')
        detail.append(make('summary',item.name))
        detail.ontoggle = async () => {
          if (!detail.open || detail.childElementCount > 1) return
          const preview = make('blockquote','…')
          detail.append(preview)
          try { preview.textContent = item.file ? await item.file.slice(0,24000).text() : item.text.slice(0,24000) }
          catch { preview.textContent = tr('Could not open this file.','ファイルを開けませんでした。') }
        }
        if (!running) row.append(box)
        row.append(detail)
        list.append(row)
      }
      cursor += 60
      if (cursor < found.length) {
        const next = make('button',tr('Show more','さらに表示'))
        next.onclick = () => { next.remove(); more() }
        list.append(next)
      }
    }
    more()
  }
  async function updateSelection() {
    clearSearch()
    const id = ++revision
    live.clear()
    records = []
    mode = ''
    panel.hidden = true
    panel.replaceChildren()
    const chosen = catalog.filter(item=>item.checked)
    const selected = []
    reading = false
    skippedNotes = []
    if (chosen.reduce((n,item)=>n+item.bytes,0) > maxBytes) {
      syncCounts()
      return
    }
    // Keep file handles until review so selecting a vault never loads it into a single string.
    if (large()) {
      records = chosen
      syncCounts()
      return true
    }
    reading = true
    syncCounts()
    const skipped = []
    // Small catalogs only, but still at most about 300 reads per second (see searchCatalog).
    for (let i=0;i<chosen.length;i+=4) {
      if (i) await new Promise(resolve=>setTimeout(resolve,4000/300))
      if (id !== revision) return
      const batch = chosen.slice(i,i+4)
      const texts = await Promise.all(batch.map(async item=>{
        try { return item.file ? await item.file.text() : item.text }
        catch { return '' }
      }))
      if (id !== revision) return
      for (const [j,item] of batch.entries()) {
        const text = texts[j]
        if (!text.trim()) {
          skipped.push(item.name)
          item.checked = false
          continue
        }
        selected.push({name:item.name,file:item.file,text,id:selected.length,path:(selected.length+1)+' · '+item.name})
      }
    }
    if (skipped.length) {
      skippedNotes = skipped
      showList()
    }
    records = selected
    reading = false
    syncCounts()
    return true
  }
  function setCatalog(items) {
    catalog = items
    catalogBytes = items.reduce((n,item)=>n+item.bytes,0)
    const all = catalogBytes <= maxBytes
    for (const item of catalog) item.checked = all
    $('selection').open = $('only').checked = false
    $('filter').value = ''
    showList()
    return updateSelection()
  }
  $('filter').oninput = $('only').onchange = showList
  function clearSearch() {
    if (mode === 'search' || mode === 'pairs') {
      mode = ''
      panel.hidden = true
      panel.replaceChildren()
    }
    scan++
    result = null
    $('scanBox').hidden = $('resultsBox').hidden = true
    $('useHits').onclick = null
    $('hits').replaceChildren()
    if (scanning) {
      scanning = false
      syncCounts()
    }
  }
  $('stopSearch').onclick = () => { clearSearch(); question.focus() }
  function shortlist(items, limit, byteLimit) {
    const chosen = new Set()
    let size = 0
    for (const item of items) {
      if (chosen.size >= limit) break
      if (!item.bytes || size + item.bytes > byteLimit) continue
      size += item.bytes
      chosen.add(item)
    }
    return chosen
  }
  function useSelection(chosen) {
    if (!chosen.size) return
    const changed = catalog.some(item=>item.checked!==chosen.has(item))
    if (changed && !live.canChange()) return
    for (const item of catalog) item.checked = chosen.has(item)
    $('filter').value = ''
    $('only').checked = true
    $('selection').open = true
    showList()
    if (changed) updateSelection()
    else clearSearch()
    $('workHint').scrollIntoView({block:'nearest'})
  }
  $('selectAll').onclick = () => useSelection(new Set(catalog))
  $('recent').onclick = () => {
    const recent = catalog.filter(item=>item.file?.lastModified).sort((a,b)=>b.file.lastModified-a.file.lastModified)
    const chosen = shortlist(recent,Infinity,contextLimit())
    if (chosen.size) useSelection(chosen)
    else $('pickerMessage').textContent = tr('No files fit this shortcut. Select larger files manually for split analysis.', '最近の資料をまとめて選べません。大きなファイルは手動で選ぶと分割して分析できます。')
  }
  async function searchAll() {
    const query = question.value.trim()
    if (!query) {
      question.setCustomValidity(tr('Enter a keyword or question first.', 'キーワードか問いを入力してください。'))
      question.reportValidity()
      return
    }
    clearSearch()
    const id = scan
    scanning = true
    syncCounts()
    $('scanBox').hidden = false
    $('scanMeter').max = catalog.length
    function progress(n) {
      $('scanMeter').value = n
      $('scanStatus').textContent = tr('Searching locally','端末内を検索中')+' · '+number(n)+' / '+number(catalog.length)
    }
    progress(0)
    const data = await searchCatalog(catalog,query,progress,()=>id!==scan)
    if (id !== scan) return
    scanning = false
    $('scanBox').hidden = true
    syncCounts()
    const chosen = shortlist(data.hits.map(hit=>hit.item),20,maxBytes)
    result = {...data,chosen}
    renderHits()
    $('resultsBox').scrollIntoView({block:'nearest'})
  }
  function renderHits() {
    const {hits,skipped,chosen} = result
    $('resultsBox').hidden = false
    $('hitCount').textContent = (hits.length ? tr(number(hits.length)+' matching files',number(hits.length)+'件が一致') :
      tr('No matches. Try different keywords.', '一致する資料がありません。別の語句で検索してください。')) +
      (skipped ? tr(' · Unreadable files skipped: ',' · 読み込めなかった資料 ')+number(skipped) : '')
    const list = $('hits')
    list.replaceChildren()
    const use = $('useHits')
    use.hidden = $('hitHint').hidden = list.hidden = !hits.length
    const update = () => {
      const bytes = [...chosen].reduce((n,item)=>n+item.bytes,0)
      use.disabled = !chosen.size || bytes > maxBytes
      use.textContent = (catalog.some(item=>item.checked) ? tr('Replace selection','選択を入れ替える') : tr('Use selected files','選択した資料を使う'))+' · '+chosen.size+' · '+mb(bytes)
      $('hitHint').textContent = tr('Select up to 1 GB. The first 20 that fit are checked.', '合計1 GBまで選べます。上位から容量に収まる20件までにチェックを付けました。')
    }
    use.onclick = () => useSelection(chosen)
    update()
    let cursor = 0
    function more() {
      for (const {item,excerpt} of hits.slice(cursor,cursor+20)) {
        const row = make('label',''), box = document.createElement('input')
        box.type = 'checkbox'
        box.checked = chosen.has(item)
        box.disabled = item.bytes > maxBytes
        box.onchange = () => {
          if (box.checked) chosen.add(item)
          else chosen.delete(item)
          update()
        }
        const body = make('span',item.name)
        body.append(make('small',excerpt || tr('File name match','ファイル名が一致')))
        if (box.disabled) body.append(make('small',tr('Over 1 GB. Paste an excerpt below.', '1 GBを超えています。下の入力欄に抜粋を貼り付けてください。')))
        row.append(box,body)
        list.append(row)
      }
      cursor += 20
      if (cursor < hits.length) {
        const next = make('button',tr('Show more','さらに表示'))
        next.onclick = () => { next.remove(); more() }
        list.append(next)
      }
    }
    more()
    list.scrollTop = 0
  }
  for (const action of ['include','exclude']) $(action).onclick = () => {
    const found = matches()
    const checked = action === 'include'
    if (!found.some(item=>item.checked!==checked) || !live.canChange()) return
    for (const item of found) item.checked = checked
    showList()
    updateSelection()
  }
  $('upload').onclick = () => { pending = 'search'; sources.showModal() }
  $('webSearch').onclick = () => {
    const query = $('webQuery').value.trim()
    if (!query) return $('webQuery').focus()
    window.open('https://www.google.com/search?q='+encodeURIComponent(query),'_blank','noopener,noreferrer')
  }
  $('addSource').onclick = () => {
    const name = $('sourceTitleInput').value.trim(), text = $('sourceText').value.trim()
    if (!name || !text) return $(name ? 'sourceText' : 'sourceTitleInput').focus()
    if (!live.canChange()) return
    catalog.push({name,text,bytes:new TextEncoder().encode(text).length,checked:true})
    catalogBytes += catalog.at(-1).bytes
    $('only').checked = false
    $('sourceTitleInput').value = $('sourceText').value = $('filter').value = ''
    $('selection').open = true
    showList()
    updateSelection()
    $('sources').scrollIntoView({block:'nearest'})
  }
  $('saveRadar').onclick = () => {
    const paths = new Set()
    const entries = records.map(({name,text,file},index) => {
      let path = name.replace(/[\\\x00-\x1f]/g,'_')
      if (!/\.(md|txt)$/i.test(path) || path.split('/').some(p=>!p || p.startsWith('.') || p==='node_modules'))
        path = path.replace(/[/.]/g,'_')+'.txt'
      while (paths.has(path)) path = (index+1)+'-'+path
      paths.add(path)
      return {path,file:file || new Blob([text])}
    })
    const link = document.createElement('a')
    try { link.href = URL.createObjectURL(radarArchive(entries)) }
    catch {
      $('pickerMessage').textContent = tr('The snapshot index is too large. Save a smaller selection or shorten file names.', '資料の一覧が大きすぎます。選択を減らすかファイル名を短くしてください。')
      return
    }
    link.download = 'serendipity.radar'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  $('clearAll').onclick = () => { if (live.canChange()) setCatalog([]) }
  $('reset').onclick = async () => {
    if (!live.canChange()) return
    selectMode(0)
    prompt.value = question.value = sampleQuestion
    await setCatalog(examples.map(({id,text})=>({name:'Example '+id,text,bytes:new TextEncoder().encode(text).length})))
  }
  $('runWork').onclick = () => $('ownKey').click()
  $('searchWork').onclick = () => large() ? searchAll() : show('search')
  $('withoutQuestion').onclick = () => {
    if (question.value.trim() && !confirm(tr('Clear the question and explore your records?', '問いを消して資料を探索しますか？'))) return
    prompt.value = question.value = ''
    clearSearch()
    if (large() && !catalog.some(item=>item.checked) && !$('recent').hidden) $('recent').click()
    selectMode(modes.findIndex(([label])=>label==='Missing Questions'))
    approach.focus()
  }
  const feedback = $('sourceFeedback')
  labels()
  if (location.hash === '#usage') show('usage')
  if (location.hash === '#workspace') enter()
  if (['1','jury'].includes(new URLSearchParams(location.search).get('invite'))) $('tryLive').click()
  const canDrop = typeof window.DataTransferItem?.prototype.webkitGetAsEntry === 'function'
  $('dropHint').hidden = !canDrop
  sources.onclose = () => { feedback.textContent = '' }
  const excluded = name => name.startsWith('.') || name === 'node_modules'
  async function* droppedNotes(entry, accepts) {
    if (!sources.open || excluded(entry.name)) return
    if (entry.isFile) {
      if (accepts(entry.name)) {
        const file = await new Promise((resolve,reject) => entry.file(resolve,reject))
        yield {file,path:entry.fullPath.slice(1)}
      }
      return
    }
    const reader = entry.createReader()
    // Browsers may return directory entries in several batches.
    while (sources.open) {
      const batch = await new Promise((resolve,reject) => reader.readEntries(resolve,reject))
      if (!batch.length) return
      for (const child of batch) yield* droppedNotes(child,accepts)
    }
  }
  for (const [key, id] of [['chooseFiles','files'],['folder','directory'],['vault','obsidian']]) {
    const input = $(id)
    const directory = key !== 'chooseFiles'
    const button = $(key)
    const accepts = name => (key === 'vault' ? /\.md$/i : /\.(md|txt)$/i).test(name)
    button.onclick = () => {
      if (directory && !input.webkitdirectory) {
        feedback.textContent = tr('This browser cannot select folders. Use Choose files to select multiple notes.', 'このブラウザではフォルダを選べません。「ファイルを選択」で複数のノートを選べます。')
        return
      }
      input.click()
    }
    if (directory && canDrop) {
      button.ondragover = event => { event.preventDefault() }
      button.ondrop = event => {
        event.preventDefault()
        if (button.disabled) return
        const items = event.dataTransfer.items
        const entry = items.length === 1 && items[0].webkitGetAsEntry()
        if (!entry?.isDirectory) {
          feedback.textContent = tr('Drop one folder here.', 'フォルダを1つドロップしてください。')
          return
        }
        readSelection(droppedNotes(entry,accepts))
      }
    }
    input.onchange = () => {
      const files = Array.from(input.files,file=>({file,path:directory ? file.webkitRelativePath : file.name}))
      input.value = ''
      if (files.length) readSelection(files)
    }
    async function readSelection(files) {
      const inLive = $('liveDialog').open
      const controls = sources.querySelectorAll(':scope > button')
      for (const control of controls) control.disabled = true
      const items = []
      let current = '', bytes = 0
      feedback.textContent = tr('Reading sources…','資料を読み込んでいます…')
      try {
        for await (const {file,path} of files) {
          if (!sources.open) return
          if (directory && (!file.size || !path || path.split('/').some(excluded) || !accepts(file.name))) continue
          current = path
          if (/\.radar$/i.test(path)) {
            if (files.length !== 1) {
              feedback.textContent = tr('Open one .radar snapshot by itself.', '.radarファイルを1つだけ選んでください。')
              return
            }
            for (const [name,blob] of await readRadarArchive(file)) {
              if (!name.split('/').some(excluded)) items.push({name,file:blob,bytes:blob.size})
            }
          } else if (/\.(md|txt)$/i.test(path)) {
            if (file.size) items.push({name:path,file,bytes:file.size})
          } else {
            bytes += file.size
            if (bytes > maxBytes) {
              feedback.textContent = tr('Choose reference exports up to 1 GB in total.', '文献データは合計1 GB以内で選んでください。')
              return
            }
            for (const {name,text} of importReferences(path,await file.text()))
              items.push({name,text,bytes:new TextEncoder().encode(text).length})
          }
        }
      } catch {
        if (sources.open) feedback.textContent = tr('Could not open this file or folder. Check its format and access permissions.', '形式と読み取り権限を確認してください。')+' '+current
        return
      } finally { for (const control of controls) control.disabled = false }
      if (!sources.open) return
      if (!items.length) {
        feedback.textContent = key === 'vault' ? tr('No nonempty Markdown notes found.', '本文のあるMarkdownノートが見つかりません。') : tr('No supported files with text found.', '本文のある対応ファイルが見つかりません。')
        return
      }
      if (!live.canChange()) return
      if (inLive) {
        $('sendLive').disabled = true
        $('liveKey').oninput = null
      }
      const ready = setCatalog(items)
      if (inLive && catalogBytes <= maxBytes) {
        await ready
        sources.close()
        live.updateSources()
        return
      }
      sources.close()
      if (inLive) $('liveDialog').close()
      enter()
      if (await ready && records.length && !large() && !workspace.hidden) {
        mode = pending
        draw()
      }
    }
  }
}

export function workspaceHTML(fonts = '') {
  const template = readFileSync(import.meta.dir+'/index.html','utf8')
  function section(start, end) {
    const i = template.indexOf(start), j = template.indexOf(end,i+start.length)
    if (i < 0 || j < 0) throw Error('Missing workspace section '+start)
    return template.slice(i,j)
  }
  const hero = section('<div id="welcome" hidden>', '<section id="archiveFlow"')
    .replace('id="welcome" hidden','id="welcome"')
    .replaceAll('/?demo=trials','/demo')
    .replace('<nav class="exploreLinks"', `<div class="heroActions">
      <div class="workspaceTools">
        <div class="workspaceRow">
          <div class="liveActions">
            <button id="tryLive"></button><button id="ownKey"></button><button id="lastLive" hidden></button>
          </div>
          <nav class="exploreLinks"`)
    .replace('</nav>', `</nav>
        </div>
        <div class="workspaceHelp">
          <small id="notice"></small>
          <a href="/app" id="advanced" target="_blank" rel="noopener"></a>
          <a id="install" href="https://github.com/masterleopold/serendipity#readme" target="_blank" rel="noopener"></a>
        </div>
      </div>
    </div>`)
  const dialog = section('<dialog id="sourceDialog"', '<dialog id="budgetDialog"')
    .replace('</dialog>', `  <small id="dropHint"></small>
      <div id="sourceFeedback" role="status"></div>
      <input id="files" type="file" multiple accept=".md,.txt,.ris,.json,.radar" hidden>
      <input id="directory" type="file" webkitdirectory hidden>
      <input id="obsidian" type="file" webkitdirectory hidden>
    </dialog>`)
    .replace('.md · .txt · .radar','.md · .txt · .ris · .json · .radar')
    .replace('Choose 2+ documents or one .radar snapshot.','')
  const fieldSource = section('      const fields = {','      let samples, lens')
  const workspace = `<main id="workbench" hidden>
    <div class="row" id="workTop"><button id="backHome"></button><h1 id="workTitle" tabindex="-1"></h1><small>SubQ Savant 1.4</small></div>
    ${section('<nav aria-label="Discovery field" id="fields">','        <p id="pickerHint">')}
        <p id="loadHint"></p>
        <div id="pickers">
          <button id="upload" class="primary" aria-haspopup="dialog" aria-controls="sourceDialog">Choose sources</button>
          <button id="clearAll" hidden></button>
        </div>
        <div class="row"><button id="reset"></button><button id="saveRadar"></button></div>
        <div id="collection" translate="no" hidden>
          <p id="collectionHint"></p>
          <button id="recent"></button>
          <button id="selectAll"></button>
        </div>
        <p id="pickerMessage" role="status" class="warn" translate="no"></p>
        ${section('<div id="tools" hidden>', '        <div id="examplesList">').replace('<div id="list">','<label id="onlyRow"><input type="checkbox" id="only"><span id="onlyLabel"></span></label><div id="list" translate="no">')}
      </section>
      <section id="analysis">
        <h2>02 &nbsp; Analysis</h2>
        <label><span class="fieldName">Discovery mode</span><span class="choice"><select id="approach"></select></span></label>
        <p id="scope"></p>
        <label><span class="fieldName">Context budget</span><span class="choice">${section('<select id="budget">','</select>')}</select></span></label>
        <label><span>Question or idea</span><textarea id="revisit" rows="3" maxlength="4000" translate="no"></textarea></label>
        <div id="workMeter" translate="no" hidden>
          <small id="runContext"></small>
          <div class="row"><b id="stage" data-pending role="status"></b><small id="elapsed"></small></div>
          <progress id="overall" aria-labelledby="stage"></progress>
          <div class="row"><small id="progressCount"></small><small id="runEstimate"></small></div>
          <small id="workNote"></small>
          <button id="stopLive" hidden></button>
        </div>
        <div id="workResults" translate="no" class="archiveStack" aria-live="polite"></div>
        <div id="fullAccess"><a href="/app" id="transferWork" target="_blank" rel="noopener"></a><small id="fullHelp"></small></div>
        <small id="workUsage" translate="no" hidden></small>
        <details id="logBox" translate="no" hidden>
          <summary id="logTitle"></summary><small id="logHint"></small>
          <ol id="diagnostics"></ol><button id="saveLog"></button>
        </details>
        <div class="row" id="workActions">
          <button id="withoutQuestion"></button><button id="searchWork"></button>
        </div>
        <div id="scanBox" translate="no" hidden>
          <div class="row"><b id="scanStatus" role="status"></b><button id="stopSearch"></button></div>
          <progress id="scanMeter" aria-labelledby="scanStatus"></progress>
        </div>
        <div id="resultsBox" translate="no" class="archiveStack" hidden>
          <b id="hitCount" role="status"></b>
          <small id="hitHint"></small>
          <div id="hits"></div>
          <button id="useHits" class="primary"></button>
        </div>
        <details id="externalResearch">
          <summary id="externalLabel"></summary>
          <div class="archiveStack">
            <small id="externalHint"></small>
            <div class="row"><input id="webQuery" type="search" maxlength="500"><button id="webSearch"></button></div>
            <input id="sourceTitleInput" type="text" maxlength="300">
            <textarea id="sourceText" rows="3" maxlength="500000"></textarea>
            <button id="addSource"></button><a id="workInstall" href="https://github.com/masterleopold/serendipity#readme" target="_blank" rel="noopener"></a>
          </div>
        </details>
        <p id="workHint"></p>
        <button class="primary" id="runWork" aria-haspopup="dialog"></button>
      </section>
    </div>
  </main>`
  const discoverySource = section('      const discoveryModes = {','      const previewPage =')
  const code = [browserSource(),installLanguage,lexicalSearch,searchPairs,importReferences,radarArchive,readRadarArchive,searchCatalog,publicWorkspace,fieldSource,discoverySource,'publicWorkspace(Object.values({...fields,...discoveryModes}), art, '+JSON.stringify(applicationPrompts)+')']
    .map(fn=>fn.toString()).join('\n').replaceAll('</script','<\\/script')
  const digest = createHash('sha256').update(code).digest('base64')
  return section('<!doctype html>','    <style>')+`
    <meta name="referrer" content="no-referrer">
    <meta name="description" content="Explore connections across your files in your browser or replay a SubQ Savant search across 1,201 papers.">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'self' https://api.subq.ai/v1/chat/completions; style-src 'unsafe-inline'; script-src 'sha256-${digest}'; font-src 'self'; base-uri 'none'; form-action 'none'">
    <style>${fonts}${section('<style>','</style>').slice(7)}
      #archiveFlow {overflow-wrap:anywhere}
      #applications {grid-template-columns:repeat(3,minmax(0,1fr));margin-block:0 var(--xl)}
      #applications button {
        display:grid;grid-template-columns:var(--art) minmax(0,1fr);
        grid-template-rows:auto 1fr auto auto;align-items:center;gap:var(--tiny) var(--sm);
        background:var(--panel);box-shadow:var(--drop);text-align:start;
      }
      #applications svg {grid-row:span 2;height:var(--bar)}
      #applications b {font-size:var(--gap)}
      #applications span {font:var(--meta);align-self:start}
      #applications q,#applications small {grid-column:1/-1}
      #applications q {border-top:var(--rule);padding-block:var(--sm);margin-top:var(--tiny);font:var(--font);color:var(--ink)}
      #applications small {font:var(--meta);color:var(--brand)}
      #applications button:is(:hover,:focus-visible) svg path {stroke:var(--brand)}
      #applications button:focus-visible {outline:var(--ring);outline-offset:var(--focus-gap)}
      #applications button:is(:hover,:focus-visible) small {text-decoration:underline;text-underline-offset:var(--tiny)}
      @media(min-width:44rem) and (max-width:66rem) {
        #applications {gap:var(--sm)}
        #applications button {grid-template-columns:1fr;grid-template-rows:auto auto auto 1fr auto;padding:var(--sm)}
        #applications svg {grid-row:auto;width:var(--art);height:var(--lg)}
        #applications b {font-size:var(--metric)}
        #applications q {align-self:stretch}
      }
      @media(max-width:44rem) {
        #applications {grid-template-columns:1fr}
        #applications button {grid-template-columns:var(--bar) minmax(0,1fr);padding:var(--sm)}
        #applications svg {grid-row:span 2}
        #applications b {font-size:var(--metric)}
      }
      #fullAccess {display:grid;gap:var(--tiny);margin-block:var(--sm)}
      #advanced,#transferWork {font:var(--meta);color:var(--control-ink)}
      #workTop {margin-top:var(--gap)}
      #workTitle {font:var(--heading);margin:0;outline:none}
      #workTop button,#workActions button,#workInstall {font:var(--meta);color:var(--control-ink)}
      #workbench #fields button:disabled {opacity:1}
      #workbench #fields button:disabled:hover {transform:none}
      #workbench #sources {background:var(--panel)}
      #workbench #sources > .row:first-child {margin-bottom:var(--gap)}
      #workbench #saveRadar {font:var(--meta);padding:var(--tiny) var(--sm)}
      #workbench #saveRadar:disabled {display:none}
      #workbench #externalResearch :is(input,textarea) {width:100%;min-width:0}
      #workbench #webQuery {flex:1 1 var(--col)}
      #workbench #sourceText {min-height:var(--art)}
      #workbench #workUsage {font:var(--meta);color:var(--muted)}
      #workbench #stage {font:var(--heading)}
      #workbench.comparing :is(#pickers,#reset,#recent,#saveRadar,#selection > .row,#selection > p,#externalResearch,#analysis > label,#scope,#fields) {display:none}
      #workbench #revisit {min-height:var(--touch)}
      #workbench #runContext,#workbench #workNote {display:block;overflow-wrap:anywhere}
      #workbench #runContext {margin-bottom:var(--sm);max-height:var(--art);overflow:auto}
      #workbench #workNote {border-top:var(--rule);padding-top:var(--sm);margin-top:var(--gap)}
      #workbench :is(#elapsed,#progressCount,#runEstimate,#diagnostics) {font:var(--meta);font-variant-numeric:tabular-nums}
      #workbench #workMeter #elapsed,#workbench #workMeter #progressCount {color:var(--brand)}
      #workbench #logBox {margin-block:var(--sm);font:var(--meta)}
      #workbench #diagnostics {max-height:var(--scroll);overflow:auto;padding:0;list-style:none}
      #workbench #workResults button {max-width:100%;white-space:normal}
      #workResults .failedRequests {max-height:18rem;overflow:auto}
      #workResults .failedRequests > div {display:flex;align-items:center;flex-wrap:wrap;gap:var(--sm);padding-block:var(--sm);border-top:var(--rule)}
      #workResults .failedRequests span {flex:1 1 15rem;font:var(--meta);color:var(--muted)}
      #workbench #workResults .row {flex-wrap:wrap;gap:var(--sm)}
      #workbench #workResults .row button {font:var(--meta);color:var(--control-ink)}
      #workbench #workResults :is(.warn,.paused) p {margin-top:var(--sm)}
      #workbench #workResults article {border-top:var(--rule);padding-top:var(--gap)}
      #workbench #workResults {scroll-margin-block:var(--gap)}
      #workbench #workResults .paused {color:var(--brand)}
      #workbench #workResults :is(.warn,.paused) {padding:var(--sm);border-radius:var(--sm);background:var(--panel)}
      #workbench #workMeter small {color:var(--muted)}
      #workbench :is(#workHint,#pickerMessage,#workResults):empty {display:none}
      #workbench :is(#filter,#revisit,#runWork,#recent,#selectAll) {width:100%}
      #workbench :is(#selectAll,#stopLive) {margin-top:var(--sm)}
      #workbench label:has(#budget) {margin-bottom:var(--gap)}
      #workbench :is(#workUsage,#workInstall,#reset,#recent) {display:block;margin-top:var(--sm)}
      #workbench.comparing #workActions {display:none}
      #workbench #workActions {justify-content:flex-start;margin-top:var(--sm)}
      #workActions #searchWork.primary {background:var(--key);color:var(--on-key);order:-1}
      #workbench #collection {margin-block:var(--sm);padding:var(--sm);background:var(--canvas);border-radius:var(--rad)}
      #workbench #collectionHint {margin:0}
      #workbench :is(#scanBox,#resultsBox) {margin-top:var(--gap)}
      #workbench #hits {max-height:var(--scroll);overflow:auto}
      #workbench :is(#hits label,#onlyRow) {display:flex;gap:var(--sm);align-items:baseline;font:var(--meta);padding-block:var(--sm);cursor:pointer;overflow-wrap:anywhere}
      #workbench #hits label {border-top:var(--rule)}
      #workbench #hits small {display:block;color:var(--muted);font:var(--meta);margin-top:var(--tiny)}
      #workbench :is(#hits,#onlyRow) input {flex:none;width:auto;accent-color:var(--key)}
      #workbench.comparing #onlyRow {display:none}
      #workbench #runWork {margin-top:var(--gap)}
      #workbench #workMeter,#workResults:not(:empty) {margin-block:var(--gap);padding:var(--gap);border:var(--rule);border-radius:var(--rad);background:var(--canvas)}
      #workResults :is(p,h3,details,blockquote) {margin:0}
      #workbench blockquote {max-height:var(--scroll);overflow:auto;white-space:pre-wrap;color:var(--ink);padding:var(--sm);background:var(--panel);border-radius:var(--sm)}
      #workResults summary {color:var(--brand)}
      #workbench #revisit {display:block;margin-top:var(--tiny);resize:vertical}
      #workbench #list .sourceItem {align-items:baseline}
      #workbench #list input {width:auto;accent-color:var(--key)}
      #workbench #list details {margin:0}
      @media(max-width:44rem) {
        #workbench .workspace {display:flex;flex-direction:column;align-items:stretch}
        #workbench #fields {margin-block:var(--sm);gap:var(--tiny)}
        #workbench #fields button {grid-template-columns:var(--xl) minmax(0,1fr);padding:var(--tiny) var(--sm)}
        #workbench #fields b {font:var(--font)}
        #workbench #fields svg {height:var(--lg)}
        #workTop small {display:none}
        #workTop h1 {font:var(--font)}
        #workbench #workMeter,#workResults:not(:empty) {padding:var(--sm)}
        #workbench:has(#workMeter:not([hidden]),#workResults:not(:empty)) #analysis {order:-1}
        #workbench:has(#workMeter:not([hidden])) #fields {display:none}
      }
      #dropHint:not([hidden]),#sourceFeedback:not(:empty) {display:block;margin-top:var(--sm);font:var(--meta)}
      #sourceFeedback {color:var(--brand)}
      @media(pointer:coarse) {#dropHint:not([hidden]) {display:none}}
      #archiveFlow a, #install {color:var(--control-ink);font:var(--meta)}
      .workspaceTools {width:100%;background:var(--panel);border:var(--rule);border-radius:var(--rad);padding:var(--sm) var(--gap)}
      .workspaceRow,.workspaceHelp,.liveActions {display:flex;align-items:center;flex-wrap:wrap;gap:var(--tiny);justify-content:space-between}
      .workspaceHelp {border-top:var(--rule);margin-top:var(--sm);padding-top:var(--sm)}
      #notice {font:var(--meta);color:var(--muted);text-wrap:balance}
      #install {white-space:nowrap;text-underline-offset:var(--tiny)}
      #welcome .exploreLinks {margin:0;gap:var(--tiny)}
      #welcome .exploreLinks a {display:flex;align-items:center;min-height:var(--touch);color:var(--ink);text-decoration:none;padding:var(--tiny)}
      #welcome .exploreLinks a:is(:hover,:focus-visible) {color:var(--control-ink);text-decoration:underline;text-underline-offset:var(--tiny)}
      .workspaceTools .liveActions button {font:var(--meta);background:var(--panel);color:var(--control-ink);margin:0;padding:var(--tiny) var(--sm);min-height:var(--touch)}
      .workspaceTools #tryLive {background:var(--key);color:var(--on-key)}
      .workspaceTools .liveActions button:hover {border-color:var(--brand)}
      @media(max-width:54rem) {
        .workspaceTools {padding:var(--sm)}
        .workspaceRow,.workspaceHelp,.liveActions {justify-content:center}
        .liveActions,#welcome .exploreLinks {width:100%}
        .workspaceHelp {margin-top:var(--tiny)}
      }
      #liveDialog {width:min(var(--dialog-width),calc(100% - var(--lg)));max-height:var(--dialog-height);padding:var(--gap);color:var(--ink);background:var(--paper);border:var(--rule);border-radius:var(--curve);overflow-wrap:anywhere}
      #liveDialog::backdrop {backdrop-filter:blur(var(--tiny))}
      #liveTitle {font:var(--heading);flex:1;outline:none}
      #liveDialog :is(button,input) {min-height:var(--touch)}
      #liveDialog #liveKey {width:100%;font:var(--font);color:var(--ink);border:var(--rule);margin-top:var(--tiny)}
      #liveDialog:has(.byok:not([hidden])) {max-width:var(--prose)}
      #liveDialog .liveOption {display:flex;gap:var(--sm);align-items:baseline;font:var(--meta);cursor:pointer}
      #liveDialog .liveOption input {flex:none;min-height:0;margin:0;padding:0;accent-color:var(--key)}
      #liveDialog #alertInfo:empty {display:none}
      #liveDialog #credentialField {margin:0;font:var(--meta)}
      #liveDialog #liveKey:focus {outline:var(--ring);outline-offset:var(--focus-gap)}
      #liveDialog #pickLive {justify-self:stretch;color:var(--control-ink);background:var(--panel);border:var(--rule)}
      #liveDialog #editWorkspace {font:var(--meta);padding:var(--tiny);color:var(--control-ink);border:none;background:transparent;text-decoration:underline;text-underline-offset:var(--tiny)}
      #liveDialog #liveCost {font:var(--meta);color:var(--muted)}
      #liveDialog #liveCost:empty,#liveDialog .sourceActions:not(:has(button:not([hidden]))) {display:none}
      #liveDialog .sourceActions {display:flex;flex-wrap:wrap;gap:var(--sm);align-items:center}
      #liveDialog #pickLive.replace,#liveDialog #editWorkspace {padding:var(--tiny) var(--sm);background:transparent;border:var(--rule);text-decoration:none}
      #liveDialog #pickLive:not(.replace) {flex:auto}
      #liveDialog #liveCost.estimate {padding:var(--sm);border-radius:var(--rad);background:var(--canvas)}
      #liveDialog #liveCost dl {display:flex;flex-wrap:wrap;gap:var(--sm);margin:0 0 var(--sm)}
      #liveDialog #liveCost dl div {flex:auto}
      #liveDialog #liveCost dd {margin:0;color:var(--ink);font:var(--heading);font-variant-numeric:tabular-nums}
      #liveDialog #liveCost dl div:first-child dd {color:var(--brand)}
      #liveDialog #liveCost summary {padding:var(--tiny) 0}
      #liveDialog #liveStatus:not(:empty) {display:grid;gap:var(--sm);font:var(--meta)}
      #liveDialog #liveStatus ul {max-height:var(--scroll);overflow:auto;list-style:none;padding:0}
      #liveDialog #liveStatus li {padding:var(--tiny);border-bottom:var(--rule)}
      #liveDialog #liveStatus progress {width:100%;accent-color:var(--key)}
      #liveDialog #liveSources[open] {max-height:var(--scroll);overflow:auto}
      #liveDialog #sendFirst {justify-self:stretch;color:var(--control-ink)}
      #liveDialog #sendFirst[hidden],#liveDialog #sendLive[hidden],#workbench [hidden] {display:none!important}
      #liveDialog .byok #liveQuestion {font:var(--meta);color:var(--brand)}
      #liveDialog .byok #liveCopy {font:var(--meta)}
      #liveDialog #liveStatus:not(:empty) {margin-top:var(--sm)}
      #liveDialog #sendLive {justify-self:stretch}
      #liveDialog blockquote {max-height:var(--scroll);overflow:auto}
      #liveDialog :is(p,h2,h3,blockquote,details) {margin:0}
      #liveDialog :is(blockquote,input,summary) {padding:var(--sm);background:var(--canvas);border-radius:var(--rad);white-space:pre-wrap}
      #liveDialog :is(.row,blockquote) {margin-bottom:var(--gap)}
      #liveDialog summary {color:var(--brand);cursor:pointer}
      #liveReview[hidden],#lastLive[hidden],#liveDialog [hidden] {display:none}
    </style>
  </head>
  <body class="landing setup">
    <header>
      <strong>Serendipity</strong>
      <div class="row">
        <a id="samplesLink" translate="no" href="/demo#samples"><span class="fullLabel"></span><span class="shortLabel"></span></a>
        <a id="monitorLink" href="#usage" aria-controls="archiveFlow">Usage monitor</a>
        <button id="theme" title="Change color theme">System</button>
        <a id="demoLink" href="/demo">Demos</a>
      </div>
    </header>
    ${hero}
    <nav id="applications"></nav>
    ${workspace}
    <section id="archiveFlow" class="archiveStack" tabindex="-1" translate="no" hidden></section>
    ${dialog}
    ${liveDialog}
    <script type="module">${code}</script>
  </body>
</html>`
}

if (import.meta.main) {
  const [, , out, option] = process.argv
  if (!out || option && option !== '--webfonts') throw Error('Usage: bun public-site.mjs OUT [--webfonts]')
  mkdirSync(out)
  const fonts = option ? webfontCss('/fonts/') : ''
  if (fonts) {
    mkdirSync(out+'/fonts')
    for (const [,name] of fonts.matchAll(/url\("\/fonts\/([^"]+)"\)/g))
      copyFileSync(import.meta.dir+'/.fonts/'+name,out+'/fonts/'+name)
  }
  function write(name, html) {
    writeFileSync(out+'/'+name,html,{flag:'wx'})
  }
  write('film.html',filmPage(fonts))
  write('review-test.html',reviewPage(fonts))
  for (const file of ['tour.jpg','serendipity-tour.mp4','review-tour.mp4']) copyFileSync(import.meta.dir+'/docs/'+file,out+'/'+file)
  write('quick.html',workspaceHTML(fonts))
  const reportStyle = readFileSync(import.meta.dir+'/index.html','utf8').split('<style>')[1].split('</style>')[0]
  write('sample.html',await sampleReport(reportStyle,'en'))
  write('sample-ja.html',await sampleReport(reportStyle,'ja'))
  mkdirSync(out+'/evidence')
  write('demo.html',trialHTML({site:true,fonts,workspacePath:'/',writeSource:write}))
  write('trial-links.html',trialHTML())
  copyFileSync(import.meta.dir+'/docs/search-replay.mp4',out+'/search-replay.mp4')
  mkdirSync(out+'/api')
  write('api/live.mjs',serverSource())
  write('package.json',JSON.stringify({private:true,type:'module',dependencies:{'@vercel/blob':'2.9.0'}}))
  const routes = await writeWorkspace(out,fonts,write)
  write('vercel.json',JSON.stringify({functions:{'api/live.mjs':{maxDuration:120},'api/providers.mjs':{maxDuration:120}},rewrites:[{source:'/film',destination:'/film.html'},{source:'/review-test',destination:'/review-test.html'},{source:'/demo',destination:'/demo.html'},...routes],headers:[{source:'/evidence/(.*)',headers:[
    {key:'Content-Disposition',value:'attachment'},
    {key:'Content-Security-Policy',value:"sandbox; default-src 'none'"}
  ]},{source:'/(.*)',headers:[
    {key:'X-Content-Type-Options',value:'nosniff'},
    {key:'X-Frame-Options',value:'DENY'}
  ]}]}))
}
