import {demoTemplate} from './replay.mjs'
import chapters from './docs/film.json'
import {comparisonStudy} from './context-study.mjs'
import {evaluatePatentRuns} from './patent-evaluation.mjs'
import saved from './docs/second-look.json'

const repo = 'https://github.com/masterleopold/serendipity'
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;')
const time = s => Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
const filing = 'https://www.sec.gov/Archives/edgar/data/320193/000032019324000123/aapl-20240928.htm'

function frame(fonts,title,body,script='') {
  const {css,navigation}=demoTemplate()
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Serendipity</title>
  <meta name="referrer" content="no-referrer">
  <style>${fonts}${css}
  body.reviewPage {
    --reading-grid-opacity:.13;
    --section-gap:clamp(1.5rem,3.5vw,3.5rem);
    --content-gap:clamp(1rem,1.8vw,1.75rem);
  }
  .reviewPage .dotWave {--dot-shade:radial-gradient(ellipse at 50% 30%,#0002 20%,#0006 63%,#000b)}
  .reviewPage :is(main,footer) {max-width:72rem;margin-inline:auto}
  .reviewPage main {border-top:var(--rule);padding-top:var(--section-gap)}
  .reviewPage h1 {font:var(--display);font-size:clamp(2rem,4vw,3.25rem);letter-spacing:var(--tight);text-wrap:balance;margin:0 0 var(--content-gap)}
  .reviewPage h1:lang(ja) {letter-spacing:normal;line-height:1.35}
  .reviewPage h2 {margin:var(--lg) 0 var(--sm)}
  .reviewPage h3 {font-size:1.3rem;line-height:1.25;margin:var(--sm) 0}
  .reviewPage p {max-width:72ch;color:var(--muted);margin:var(--sm) 0}
  .reviewPage main strong {font:var(--font);font-weight:600}
  .reviewPage main small {color:var(--muted)}
  .reviewPage .row {justify-content:flex-start;gap:var(--sm)}
  .reviewPage :is(main,footer) :is(a,button,article,section,details) {
    background:var(--glass-surface);border:var(--rule);border-radius:var(--rad);
    -webkit-backdrop-filter:var(--composer-filter);backdrop-filter:var(--composer-filter)
  }
  .reviewPage :is(main,footer) :is(a,button) {
    display:inline-flex;align-items:center;justify-content:center;color:var(--control-ink);
    font:var(--meta);text-decoration:none;min-height:var(--touch);max-width:100%;margin:0;
    border-radius:var(--circle);padding:var(--tiny) var(--sm);cursor:pointer
  }
  .reviewPage :is(main,footer) :is(a,button):hover {border-color:var(--brand)}
  .reviewPage main .primary {background:var(--key);color:var(--on-key);padding-inline:var(--gap)}
  .reviewPage .cards {display:grid;gap:var(--gap);grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));margin-block:var(--gap)}
  .reviewPage main :is(article,section,details) {padding:var(--gap);min-width:0}
  .reviewPage article {display:flex;flex-direction:column;align-items:start}
  .reviewPage article > :last-child {margin-top:auto}
  .reviewPage article details {background:none;border:0;padding:0;backdrop-filter:none;margin-bottom:var(--sm)}
  .reviewPage video {width:100%;aspect-ratio:16/9;background:var(--canvas);border-radius:var(--rad);display:block;margin:var(--gap) auto}
  .reviewPage summary {cursor:pointer;color:var(--control-ink)}
  .reviewPage details p {border-top:var(--rule);padding-top:var(--sm)}
  .reviewPage details button {margin-right:var(--sm)}
  .reviewPage label {display:flex;align-items:center;gap:var(--sm);flex-wrap:wrap;padding:var(--sm) 0;border-bottom:var(--rule);cursor:pointer}
  .reviewPage label:has(input:checked) {background:var(--selected-surface)}
  .reviewPage input[type=search] {width:min(100%,26rem)}
  .reviewPage .choice {flex:0 1 13rem}
  .reviewPage .choice select {border-radius:var(--sm);background:var(--glass-surface)}
  .reviewPage label:has(select) {border:0;margin-block:var(--gap);padding:0}
  .reviewPage main section {display:grid;justify-items:start;gap:var(--content-gap);padding:clamp(1.25rem,3vw,2.5rem)}
  .reviewPage main section > :is(p,label:has(select),#items,#status) {margin:0}
  .reviewPage main section > :is(label,#items) {width:100%}
  .reviewPage #items label {padding-inline:var(--sm)}
  .reviewPage #items input {flex:none}
  .reviewPage #aggregate {display:block;white-space:pre-line;line-height:1.8;margin-block:var(--sm)}
  .reviewPage #abandoned {width:6rem}
  .reviewPage #sessions {max-width:100%;min-width:0}
  .reviewPage #save {margin-top:var(--tiny)}
  .reviewPage footer {margin-block:var(--section-gap);padding-block:var(--content-gap);border-top:var(--rule)}
  .reviewPage main > .row small {margin-right:auto}
  @media(max-width:46rem){.reviewPage main > .row small {flex-basis:100%}}
  </style></head>
  <body class="replayPage reviewPage">
  <div class="dotWave" aria-hidden="true"></div>
  <header class="demoHeader"></header>
  <main>${body}</main>
  <footer class="row"><a href="/film" data-ja="動画と検証資料">Film &amp; evidence</a><a href="/review-test" data-ja="照合時間を測る">Timed review</a><a href="${repo}">GitHub ↗</a></footer>
  <script type="module">
  ${navigation}
  let ja=false
  try {ja=localStorage.getItem('serendipity-language')==='ja'} catch {}
  function translate(){
    for(const el of document.querySelectorAll('[data-ja]')){
      el.dataset.en??=el.textContent
      el.textContent=ja?el.dataset.ja:el.dataset.en
    }
  }
  function renderLanguage(next){
    ja=next
    document.documentElement.lang=ja?'ja':'en'
    demoHeader(document.querySelector('header'),'review',ja,renderLanguage,{home:'/',workspace:'/',demo:'/demo#gallery',samples:'/demo#samples'})
    translate()
    document.dispatchEvent(new Event('reviewlanguage'))
  }
  renderLanguage(ja)
  { ${script} }
  </script></body></html>`
}

export function filmPage(fonts) {
  const {scores}=evaluatePatentRuns()
  return frame(fonts,'Watch the evidence',`<h1 data-ja="3本の論文は同じ試験の報告か？">Three papers. One trial?</h1>
  <div class="row"><small data-ja="1分53秒・英語表示・音声なし">1:53 · English on screen · No audio</small><a class="primary" href="/demo#tour" data-ja="60秒ツアー">60-second tour</a><a href="/demo#reviewLeads" data-ja="候補を修正">Correct a proposal</a><a href="/demo#lab" data-ja="保存済みの結果を比較">Compare saved runs</a><a href="/search-replay.mp4" data-ja="54秒の短縮版">54s short film</a></div>
  <video playsinline controls preload="metadata" poster="/tour.jpg" src="/serendipity-tour.mp4" aria-label="Serendipity discovery and evidence review"></video>
  <details><summary data-ja="チャプターと英語の全文">Jump to a chapter or read the transcript</summary>${chapters.map(c=>'<p><button data-time="'+c.start+'">'+time(c.start)+' · '+escape(c.title)+'</button>'+escape(c.body)+' <small>'+escape(c.foot)+'</small></p>').join('')}</details>
  <h2 id="evidence" data-ja="3分野の分析を公開資料で検証">Check the three workflows against public records</h2>
  <p data-ja="動画後半の操作例には合成データを使用しています。以下は別の公開資料による検証です。新たなモデルの呼び出しはありません。">The film uses synthetic workspace examples after the paper review. These additional checks use different, public records. None sends a new model request.</p>
  <div class="cards"><article><small data-ja="Business Discovery・財務資料">Business Discovery · Filing arithmetic</small><h3 data-ja="伸びたのはどの売上か？">Which sales grew?</h3><p data-ja="Appleの2024年度の売上高は77億5,000万ドル増加。サービス部門は109億6,900万ドル増えましたが、残りの部門は合計32億1,900万ドル減少しました。">Apple’s FY2024 sales rose $7,750 million. Services alone rose $10,969 million. The other categories together fell $3,219 million. Company growth can hide a decline in product sales.</p>
  <details><summary data-ja="計算を確認">Check the calculation</summary><p data-ja="単位は百万ドル。2024年度から2023年度を引くと、全体は391,035 − 383,285、サービスは96,169 − 85,200です。両者の差は公開値から求めました。">USD millions, FY2024 less FY2023. Total 391,035 − 383,285. Services 96,169 − 85,200. Subtract the second change from the first. This is a local calculation, not a model prediction.</p></details><a href="${filing}">Apple 10-K · Item 7 ↗</a></article>
  <article><small data-ja="Patent Discovery・判定記録">Patent Discovery · Saved checks</small><h3 data-ja="記述は機能の裏付けになるか？">Does a passage support the feature?</h3><p data-ja="折りたたみ自転車の記録では、取付筒と部品間の接続を個別に確認します。20件の参照例での正解数は${scores[0].correct}件と${scores[1].correct}件。どちらも8番を誤りました。">In a folding bicycle record, a mounting cylinder and the connection between parts require separate checks. Across a 20-item reference set, the two saved classifications scored ${scores[0].correct}/20 and ${scores[1].correct}/20. Both missed item 8.</p><p data-ja="記述の分類だけでは特許性を判断できません。">Passage labels cannot establish patentability.</p><div class="row"><a href="${repo}/blob/main/docs/patent-locked-comparison.csv" data-ja="本文を確認">Inspect passages</a><a href="${repo}/blob/main/examples/patent-holdout.json" data-ja="参照ラベル">Labels</a></div></article>
  <article><small data-ja="Drug Discovery・根拠の照合">Drug Discovery · Evidence review</small><h3 data-ja="各報告の参加者は重複していないか？">Are the reports independent?</h3><p data-ja="候補04は診療、費用、患者体験の報告を関連付けました。うち1本は検索順位611位。集計前に登録番号と参加者の重複を確認してください。">Proposal 04 linked reports on care, costs and patient experience. One ranked 611th. Check the shared registration, then verify participant overlap before counting outcomes.</p><div class="row"><a href="https://clinicaltrials.gov/study/NCT01927367" data-ja="試験登録 ↗">Trial record ↗</a><a href="/demo#tour" data-ja="論文を照合">Review papers</a></div></article></div>
  <h2 data-ja="別の資料群での検証">Did the result repeat?</h2>
  <p data-ja="別の393件では全件と上位128件が同じ1組を見つけ、残り4組を逃しました。1,002件では全件で8組中1組、検索2方式ではいずれも0組でした。">On 393 new papers, the full read and the top 128 found the same group and missed four. On 1,002 papers, the full read found one of eight and both searches found zero.</p>
  <h2 data-ja="長文入力の限界">Where the long read fell short</h2><p data-ja="別の11,822本ではどちらの並び順でも対象81組の完全一致はゼロでした。小規模な検証では、正解を見て選んだ214本で2組、期間ラベルの修正後は4組が一致しました。全件入力は修正前後とも3組です。">On 11,822 other papers neither ordering produced a complete match among 81 eligible groups. In the smaller study a 214-paper input selected after seeing the answers matched two groups, or four with period labels corrected. The full read matched three under both rules.</p>
  <div class="row"><a href="/demo#lab" data-ja="結果を見る">Inspect results</a><a href="${repo}/blob/main/docs/holdout-results.md" data-ja="新しい論文群">Fresh collection</a><a href="/review-test" data-ja="照合時間を測る">Time your review</a></div>`,
  `const film=document.querySelector('video')
  document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>{film.currentTime=Number(b.dataset.time);film.scrollIntoView({block:'center'});film.play().catch(()=>{})})`)
}

// Keep both tasks the same size and randomize assistance independently of task order.
function timedReview(tasks,t,translate) {
  const host=document.querySelector('main')
  const results=[]
  const [order,first]=crypto.getRandomValues(new Uint8Array(2))
  const assistedFirst=first%2===1
  if(order%2) tasks.reverse()
  const get=id=>document.getElementById(id)
  const focus=()=>{const h=host.querySelector('h1');h.tabIndex=-1;h.focus()}
  let prior
  function run() {
    const index=results.length, assisted=index===0?assistedFirst:!assistedFirst
    const task=tasks[index]
    const selected=new Set(assisted?task.suggested:[])
    host.innerHTML='<h1></h1><section><strong></strong><p></p><input type="search"><div id="items"></div><p id="status" role="status"></p><button class="primary" id="finish"></button></section>'
    const items=get('items'), search=host.querySelector('input[type=search]')
    let clicks=0
    const status=()=>{get('status').textContent=selected.size+t(' selected across all rows','件を選択中')}
    function labels(){
      host.querySelector('h1').textContent=t('Review '+(index+1)+' of 2','照合 '+(index+1)+' / 2')
      host.querySelector('strong').textContent=assisted?t('Saved Savant suggestion · check the preselected papers','Savantの候補を確認してください'):t('Manual review · start with no selections','手動で論文を選択してください')
      host.querySelector('p').textContent=t('Select all papers sharing the registration of PMID '+task.anchor+'. Include the starting paper. You can search any displayed number.','PMID '+task.anchor+' と同じ登録番号の論文を、起点の論文を含めてすべて選んでください。番号で検索できます。')
      search.placeholder=t('Filter by PMID or registry ID','PMIDまたは登録番号を検索')
      search.setAttribute('aria-label',search.placeholder)
      get('finish').textContent=t('Submit selection','回答を確定')
      show()
    }
    function show(){
      items.replaceChildren()
      for(const r of task.rows){
        if(!(r.pmid+' '+r.code).toLowerCase().includes(search.value.trim().toLowerCase()))continue
        const label=document.createElement('label'),check=document.createElement('input')
        check.type='checkbox'
        check.checked=selected.has(r.pmid)
        check.onchange=()=>{clicks++;if(check.checked)selected.add(r.pmid);else selected.delete(r.pmid);status()}
        label.append(check,'PMID '+r.pmid+' · '+r.code+(task.anchor===r.pmid?t(' · Starting paper','・起点の論文'):''))
        items.append(label)
      }
      if(!items.children.length)items.textContent=t('No matching papers. Clear the filter to return.','該当なし。検索欄を空にすると一覧に戻ります。')
      status()
    }
    search.oninput=show
    document.addEventListener('reviewlanguage',labels)
    labels()
    focus()
    const start=performance.now()
    get('finish').onclick=()=>{
      document.removeEventListener('reviewlanguage',labels)
      const seconds=Number(((performance.now()-start)/1000).toFixed(1))
      const truth=task.rows.filter(r=>r.code===task.code).map(r=>r.pmid)
      const missed=truth.filter(id=>!selected.has(id)).length
      const extra=[...selected].filter(id=>!truth.includes(id)).length
      results.push({slot:task.slot,assisted,seconds,clicks,missed,extra,exact:!missed&&!extra})
      if(!index)return run()
      host.innerHTML='<h1 data-ja="照合完了">Review complete</h1><div class="cards">'+results.map(r=>'<article><strong>'+(r.assisted?'<span data-ja="候補あり">Assisted</span>':'<span data-ja="手動">Manual</span>')+'</strong><h3>'+r.seconds+'<span data-ja="秒"> seconds</span></h3>'+r.missed+'<span data-ja="件の漏れ・"> missed · </span>'+r.extra+'<span data-ja="件の余分な選択・"> extra · </span>'+r.clicks+'<span data-ja="回の選択変更"> selection changes</span></article>').join('')+'</div><p data-ja="課題は異なるため、今回の結果だけでは時間短縮の効果を判断できません。保存するのは作業記録、事前に事例を見たか、再利用の希望です。">These two tasks differ. This single session cannot establish time savings. The download includes only task metrics, familiarity and your reuse preference.</p><label><span data-ja="また使いますか？">Would you use it again?</span> <span class="choice"><select id="reuse"><option value="Unsure" data-ja="わからない">Unsure</option><option value="Yes" data-ja="はい">Yes</option><option value="No" data-ja="いいえ">No</option></select></span></label><button id="save" data-ja="結果を保存">Download my results</button>'
      const followup = document.createElement('section')
      followup.innerHTML = '<h2 data-ja="計測後の振り返り（任意）">Optional follow-up after timing</h2><p data-ja="結果を保存したら、ツアーを開いてください。どこで迷いましたか？ どんな間違いを直しましたか？ 何を追加で確認しますか？ ご自身のどの作業で使えそうですか？ 回答はアプリに保存されません。">Save your results first, then try the tour. Where did you hesitate? What did you correct? What still needs checking? Where would this help in your own work? The app does not record these answers.</p><a href="/demo#tour" target="_blank" rel="noopener" data-ja="ツアーを別のタブで開く">Open the tour in a new tab</a>'
      host.append(followup)
      translate()
      get('save').onclick=()=>{
        const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,prior,reuse:get('reuse').value,results},null,2)],{type:'application/json'}))
        const a=document.createElement('a')
        a.href=url;a.download='serendipity-review-timing.json';a.click()
        setTimeout(()=>URL.revokeObjectURL(url),30000)
      }
      focus()
    }
  }
  get('begin').onclick=()=>{prior=get('prior').value;run()}
}

export function reviewTasks(){
  const picks=comparisonStudy().rows[0].result.picks
  const tasks=[4,5].map(slot=>{
    const members=picks.find(p=>p.slot===slot).members
    const {pmid:anchor,code}=members[0]
    const suggested=members.map(m=>m.pmid)
    const rows=saved.index.filter(r=>r.code===code||suggested.includes(r.pmid))
    for(const r of saved.index.slice((slot-4)*40)){
      if(rows.length===12)break
      if(!rows.includes(r)&&!rows.some(m=>m.code===r.code))rows.push(r)
    }
    return {slot,anchor,code,suggested,rows:rows.sort((a,b)=>a.pmid.localeCompare(b.pmid)).map(({pmid,code})=>({pmid,code}))}
  })
  return tasks
}

// Only paired, first-exposure completions belong in the primary descriptive sample.
export function summarizeReviews(records,abandoned=0) {
  const choice=x=>['Yes','No','Unsure'].includes(x)
  const count=x=>Number.isSafeInteger(x)&&x>=0
  const valid=r=>r&&[4,5].includes(r.slot)&&typeof r.assisted==='boolean'&&
    Number.isFinite(r.seconds)&&r.seconds>=0&&count(r.clicks)&&count(r.missed)&&r.missed<=3&&
    count(r.extra)&&r.extra<=9&&r.exact===(r.extra===0&&r.missed===0)
  if(!count(abandoned))throw Error('Invalid abandonment count')
  const seen=new Set()
  for(const x of records){
    if(!x||x.version!==1||!choice(x.prior)||!choice(x.reuse)||!Array.isArray(x.results)||
        x.results.length!==2||!x.results.every(valid)||x.results[0].slot===x.results[1].slot||
        x.results[0].assisted===x.results[1].assisted)throw Error('Invalid review')
    // Keep task order for analysis, but do not let reordered copies count twice.
    const fingerprint=JSON.stringify(x.results.slice().sort((a,b)=>a.slot-b.slot)
      .map(r=>[r.slot,r.assisted,r.seconds,r.clicks,r.missed,r.extra]))
    if(seen.has(fingerprint))throw Error('Duplicate review')
    seen.add(fingerprint)
  }
  const first=records.filter(x=>x.prior==='No')
  const median=values=>{
    if(!values.length)return null
    const sorted=values.slice().sort((a,b)=>a-b), mid=Math.floor(sorted.length/2)
    return Number(((sorted[mid]+sorted[sorted.length-1-mid])/2).toFixed(2))
  }
  const arm=(assisted,subset=first,include=()=>true)=>{
    const rows=subset.map(x=>x.results.find(r=>r.assisted===assisted)).filter(include)
    return {count:rows.length,exact:rows.filter(r=>r.exact).length,missed:rows.reduce((n,r)=>n+r.missed,0),
      extra:rows.reduce((n,r)=>n+r.extra,0),medianSeconds:median(rows.map(r=>r.seconds)),
      medianChanges:median(rows.map(r=>r.clicks))}
  }
  const pairs=first.filter(x=>x.results.every(r=>r.exact))
  const assistedFirst=first.filter(x=>x.results[0].assisted).length
  const reuse=Object.fromEntries(['Yes','No','Unsure'].map(key=>[key,first.filter(x=>x.reuse===key).length]))
  return {completed:records.length,abandoned,firstTime:first.length,previouslySeen:records.filter(x=>x.prior==='Yes').length,
    unsure:records.filter(x=>x.prior==='Unsure').length,assistedFirst,case04First:first.filter(x=>x.results[0].slot===4).length,
    assistedOn05:first.filter(x=>x.results.some(r=>r.assisted&&r.slot===5)).length,
    byCase:[4,5].map(slot=>({slot,manual:arm(false,first,r=>r.slot===slot),assisted:arm(true,first,r=>r.slot===slot)})),
    byOrder:[false,true].map(assistedFirst=>{
      const subset=first.filter(x=>x.results[0].assisted===assistedFirst)
      return {assistedFirst,manual:arm(false,subset),assisted:arm(true,subset)}
    }),
    manual:arm(false),assisted:arm(true),bothCorrect:pairs.length,
    medianManualMinusAssistedSeconds:median(pairs.map(({results:r})=>r.find(v=>!v.assisted).seconds-r.find(v=>v.assisted).seconds)),reuse}
}

export function setupSummary(summarize,t,doc=document) {
  const get=id=>doc.getElementById(id)
  const files=get('sessions'), output=get('aggregate'), abandoned=get('abandoned')
  const download=get('saveSummary')
  let serial=0
  async function update(){
    const id=++serial
    download.hidden=true
    download.onclick=null
    output.textContent=''
    if(!files.files.length)return
    try{
      const data=await Promise.all(Array.from(files.files,async file=>{
        if(file.size>16384)throw Error('Unexpected file')
        return JSON.parse(await file.text())
      }))
      if(id!==serial||!files.isConnected)return
      const s=summarize(data,abandoned.valueAsNumber)
      const duration=n=>n===null?'—':n+t(' s','秒')
      const lines=[t('Completed','完了')+' '+s.completed+' · '+t('Abandoned','中断')+' '+s.abandoned,
        t('First-time only','初見のみ')+' '+s.firstTime+' / '+s.completed]
      if(s.firstTime){
        for(const [label,a] of [[t('Manual','手動'),s.manual],[t('Assisted','候補あり'),s.assisted]]){
          lines.push(label+' · '+a.exact+'/'+s.firstTime+t(' exact',' 正解')+' · '+a.missed+t(' missed','件の漏れ')+' · '+a.extra+t(' extra','件の余分な選択')+' · '+t('median ','中央値 ')+duration(a.medianSeconds)+' · '+t('median changes ','変更回数の中央値 ')+a.medianChanges)
        }
        lines.push(t('Both correct','両方正解')+' '+s.bothCorrect+' · '+t('Median paired difference (manual minus assisted)','時間差の中央値（手動 − 候補あり）')+' '+duration(s.medianManualMinusAssistedSeconds),
          t('Assisted first','候補ありが先')+' '+s.assistedFirst+' · '+t('04 first','04が先')+' '+s.case04First+' · '+t('Assisted on 05','05で候補あり')+' '+s.assistedOn05,
          t('Use again (yes / no / unsure)','再利用（はい／いいえ／不明）')+' '+[s.reuse.Yes,s.reuse.No,s.reuse.Unsure].join(' / '))
      }
      download.hidden=false
      download.onclick=()=>{
        const url=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}))
        Object.assign(doc.createElement('a'),{href:url,download:'review-summary.json'}).click()
        setTimeout(()=>URL.revokeObjectURL(url),30000)
      }
      output.textContent=lines.join('\n')
    }catch{
      if(id===serial)output.textContent=t('Check for duplicate or invalid files and enter a whole number of abandonments.','ファイルの重複や形式を確認し、中断人数を0以上の整数で入力してください。')
    }
  }
  files.onchange=abandoned.oninput=update
  doc.addEventListener('reviewlanguage',update)
  get('begin').addEventListener('click',()=>doc.removeEventListener('reviewlanguage',update))
}

export function reviewPage(fonts){
  const tasks=reviewTasks()
  return frame(fonts,'Timed review',`<h1 data-ja="候補の提示で照合は速くなるか？">Does a suggested group help?</h1><section><p data-ja="12本ずつの論文を使って、登録番号を手動で照合する課題と、Savantの候補を確認する課題にランダムな順番で取り組みます。候補には誤りが含まれる場合があります。測るのは照合作業の負担です。">Two 12-paper tasks in random order. Match registration IDs by hand on one and check a saved Savant suggestion on the other. A suggestion can be wrong. This tests review effort, not blind discovery.</p><p data-ja="タブを切り替えても回答が確定するまで計測は続きます。再読み込みで記録は消えます。データは送信されません。">Each timer runs until submission, even if you leave the tab. Starting over clears this session. Nothing is uploaded.</p><label><span data-ja="この事例を見たことがありますか？">Have you seen these cases?</span> <span class="choice"><select id="prior"><option value="Unsure" data-ja="わからない">Unsure</option><option value="No" data-ja="いいえ">No</option><option value="Yes" data-ja="はい">Yes</option></select></span></label><button class="primary" id="begin" data-ja="計測を始める">Begin timed review</button></section>
  <details><summary data-ja="調査担当者向け・計測結果をこの端末で集計">For facilitators · Summarize results locally</summary>
  <p data-ja="同意を得た完了データを1人1件選びます。初見のみ集計し、時間差は両方正解の人だけで計算します。結果は記述統計で、因果関係を示しません。">Choose one consented JSON per participant. Only first-time participants enter the comparison. Paired times require two correct answers. These results are descriptive.</p>
  <label><span data-ja="中断人数">Abandonments</span> <input id="abandoned" type="number" min="0" step="1" value="0"></label>
  <label><span data-ja="計測結果のJSON">Session JSON files</span> <input id="sessions" type="file" accept=".json" multiple></label>
  <output id="aggregate" role="status"></output><button hidden id="saveSummary" data-ja="集計結果をJSONで保存">Save summary JSON</button></details>`,
    '('+setupSummary.toString()+')('+summarizeReviews.toString()+', (en,jp)=>ja?jp:en);('+timedReview.toString()+')('+JSON.stringify(tasks)+', (en,jp)=>ja?jp:en, translate)')
}
