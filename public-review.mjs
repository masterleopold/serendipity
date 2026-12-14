import chapters from './docs/film.json'
import {comparisonStudy} from './context-study.mjs'
import {evaluatePatentRuns} from './patent-evaluation.mjs'
import saved from './docs/second-look.json'

const repo = 'https://github.com/masterleopold/serendipity'
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;')
const time = s => Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
const filing = 'https://www.sec.gov/Archives/edgar/data/320193/000032019324000123/aapl-20240928.htm'

function frame(fonts,title,body,script='') {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Serendipity</title>
  <meta name="referrer" content="no-referrer"><meta name="theme-color" content="#0e1121">
  <style>${fonts}
  *{box-sizing:border-box}body{margin:auto;padding:1.25rem;max-width:73rem;background:radial-gradient(circle at 5% 12%,#30346688,transparent 50%),radial-gradient(#384268 1px,transparent 1.5px) 0 0/19px 19px,#0d1020;color:#f5f6ff;font:500 1.07rem/1.52 "TT Norms Pro",system-ui,sans-serif;color-scheme:dark}
  h1,h2,h3{line-height:1.12;text-wrap:balance}h1{font-size:clamp(2rem,5vw,3.6rem);letter-spacing:-.035em;margin:1.6rem 0 1rem}h2{margin-top:2rem}h3{font-size:1.55rem;margin:.7rem 0}
  nav,.row{display:flex;gap:.55rem;align-items:center;flex-wrap:wrap}nav b{margin-right:auto;font-size:1.4rem}
  a,button,article,section,details{background:linear-gradient(130deg,#52689a40,#26264c55),#11152cb0;border:1px solid #a7b9ff52;backdrop-filter:blur(15px);-webkit-backdrop-filter:blur(15px)}
  button,a{display:inline-flex;align-items:center;color:#eeeaff;min-height:44px;text-decoration:none;border-radius:40px;padding:.6rem 1rem;font:600 1rem/1.35 "TT Norms Pro",system-ui,sans-serif;cursor:pointer}
  a:hover,button:hover{border-color:#bdb5ff;background:#363964}:focus-visible{outline:3px solid #95e4ff;outline-offset:3px}
  .primary{background:#613bec;color:white}p{max-width:72ch;color:#d4d9f0}strong,small{color:#94e1ff}small{font-size:.94rem}
  .cards{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))}article,section,details{padding:1.2rem;border-radius:20px;min-width:0}
  video{width:100%;border-radius:20px;aspect-ratio:16/9;background:#10111c;display:block;margin:1rem auto}summary{cursor:pointer;font-weight:700}
  details{margin:1rem 0}details p{margin:1em 0}details button{margin-right:.6rem}label{display:flex;align-items:center;padding:.5rem;gap:.55rem;flex-wrap:wrap;border-bottom:1px solid #93adff33;min-height:50px}
  input{width:1.4rem;height:1.4rem;accent-color:#a593ff}input[type=search]{width:min(100%,26rem);height:3rem;padding:.5rem;font:inherit;border:1px solid #8197ce;border-radius:.7rem}label:has(:checked){background:#96a8ff1c}select{font:inherit;max-width:100%;padding:.5rem}footer{margin:2rem 0}
  </style><nav><b>Serendipity</b><a href="/demo#tour" class="primary">60-second tour</a><a href="/demo">18 demos</a><a href="/">Workspace</a></nav>
  <main>${body}</main><footer class="row"><a href="/film">Film &amp; evidence</a><a href="/review-test">Timed review</a><a href="${repo}">Source on GitHub ↗</a></footer>
  ${script?'<script type="module">'+script+'</script>':''}</html>`
}

export function filmPage(fonts) {
  const {scores}=evaluatePatentRuns()
  return frame(fonts,'Watch the evidence',`<h1>Three papers. One trial?</h1>
  <div class="row"><small>1:53 · English on screen · No audio</small><a href="/demo#reviewLeads">Correct a proposal</a><a href="/demo#lab">Compare saved runs</a><a href="/search-replay.mp4">54s short film</a></div>
  <video playsinline controls preload="metadata" poster="/tour.jpg" src="/serendipity-tour.mp4" aria-label="Serendipity discovery and evidence review"></video>
  <details><summary>Jump to a chapter or read the transcript</summary>${chapters.map(c=>'<p><button data-time="'+c.start+'">'+time(c.start)+' · '+escape(c.title)+'</button>'+escape(c.body)+' <small>'+escape(c.foot)+'</small></p>').join('')}</details>
  <h2 id="evidence">Check the three workflows against public records</h2>
  <p>The film uses synthetic workspace examples after the paper review. These additional checks use different, public records. None sends a new model request.</p>
  <div class="cards"><article><small>Business Discovery · Filing arithmetic</small><h3>Which sales grew?</h3><p>Apple’s FY2024 sales rose $7,750 million. Services alone rose $10,969 million. The other categories together fell $3,219 million. Company growth can hide a decline in product sales.</p>
  <details><summary>Check the calculation</summary><p>USD millions, FY2024 less FY2023. Total 391,035 − 383,285. Services 96,169 − 85,200. Subtract the second change from the first. This is a local calculation, not a model prediction.</p></details><a href="${filing}">Apple 10-K · Item 7 ↗</a></article>
  <article><small>Patent Discovery · Saved checks</small><h3>Does a passage support the feature?</h3><p>In a folding bicycle record, a mounting cylinder and the connection between parts require separate checks. Across a 20-item reference set, the two saved classifications scored ${scores[0].correct}/20 and ${scores[1].correct}/20. Both missed item 8.</p><p>Passage labels cannot establish patentability.</p><div class="row"><a href="${repo}/blob/main/docs/patent-locked-comparison.csv">Inspect passages</a><a href="${repo}/blob/main/examples/patent-holdout.json">Labels</a></div></article>
  <article><small>Drug Discovery · Evidence review</small><h3>Are the reports independent?</h3><p>Proposal 04 linked reports on care, costs and patient experience. One ranked 611th. Check the shared registration, then verify participant overlap before counting outcomes.</p><div class="row"><a href="https://clinicaltrials.gov/study/NCT01927367">Trial record ↗</a><a href="/demo#tour">Review papers</a></div></article></div>
  <h2>Where the long read fell short</h2><p>On 11,822 other papers neither ordering produced a complete match among 81 eligible groups. In the smaller study a 214-paper input selected after seeing the answers matched two groups, or four with period labels corrected. The full read matched three under both rules.</p>
  <div class="row"><a href="/demo#lab">Inspect results</a><a href="${repo}/blob/main/docs/holdout-results.md">Fresh collection</a><a href="/review-test">Time your review</a></div>`,
  `const film=document.querySelector('video')
  document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>{film.currentTime=Number(b.dataset.time);film.scrollIntoView({block:'center'});film.play().catch(()=>{})})`)
}

// Keep both tasks the same size and randomize assistance independently of task order.
function timedReview(tasks) {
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
    host.innerHTML='<h1>Review '+(index+1)+' of 2</h1><section><strong>'+(assisted?'Saved Savant suggestion · check the preselected papers':'Manual review · start with no selections')+'</strong><p>Select all papers sharing the registration of PMID '+task.anchor+'. Include the starting paper. You can search any displayed number.</p><input type="search" placeholder="Filter by PMID or registry ID" aria-label="Filter papers"><div id="items"></div><p id="status" role="status"></p><button class="primary" id="finish">Submit selection</button></section>'
    const items=get('items'), search=host.querySelector('input[type=search]')
    let clicks=0
    const status=()=>{get('status').textContent=selected.size+' selected across all rows'}
    function show(){
      items.replaceChildren()
      for(const r of task.rows){
        if(!(r.pmid+' '+r.code).toLowerCase().includes(search.value.trim().toLowerCase()))continue
        const label=document.createElement('label'),check=document.createElement('input')
        check.type='checkbox'
        check.checked=selected.has(r.pmid)
        check.onchange=()=>{clicks++;if(check.checked)selected.add(r.pmid);else selected.delete(r.pmid);status()}
        label.append(check,'PMID '+r.pmid+' · '+r.code+(task.anchor===r.pmid?' · Starting paper':''))
        items.append(label)
      }
      if(!items.children.length)items.textContent='No matching papers. Clear the filter to return.'
      status()
    }
    search.oninput=show
    show()
    focus()
    const start=performance.now()
    get('finish').onclick=()=>{
      const seconds=Number(((performance.now()-start)/1000).toFixed(1))
      const truth=task.rows.filter(r=>r.code===task.code).map(r=>r.pmid)
      const missed=truth.filter(id=>!selected.has(id)).length
      const extra=[...selected].filter(id=>!truth.includes(id)).length
      results.push({slot:task.slot,assisted,seconds,clicks,missed,extra,exact:!missed&&!extra})
      if(!index)return run()
      host.innerHTML='<h1>Review complete</h1><div class="cards">'+results.map(r=>'<article><strong>'+(r.assisted?'Assisted':'Manual')+'</strong><h3>'+r.seconds+' seconds</h3>'+r.missed+' missed · '+r.extra+' extra · '+r.clicks+' selection changes</article>').join('')+'</div><p>These two tasks differ. This single session cannot establish time savings. The download includes only task metrics, familiarity and your reuse preference.</p><label>Would you use it again? <select id="reuse"><option>Unsure</option><option>Yes</option><option>No</option></select></label><button id="save">Download my results</button>'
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

export function reviewPage(fonts){
  const tasks=reviewTasks()
  return frame(fonts,'Timed review',`<h1>Does a suggested group help?</h1><section><p>Two 12-paper tasks in random order. Match registration IDs by hand on one and check a saved Savant suggestion on the other. A suggestion can be wrong. This tests review effort, not blind discovery.</p><p>Each timer runs until submission, even if you leave the tab. Starting over clears this session. Nothing is uploaded.</p><label>Have you seen these cases? <select id="prior"><option>Unsure</option><option>No</option><option>Yes</option></select></label><button class="primary" id="begin">Begin timed review</button></section>`,
    '('+timedReview.toString()+')('+JSON.stringify(tasks)+')')
}
