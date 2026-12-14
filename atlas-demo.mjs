import {fixture,groups as referenceGroups} from './linkage-study.mjs'
import {replaySearch,proposalNames} from './deep-search.mjs'
import {recordedTime} from './time-study.mjs'
import {recordedBodies} from './body-study.mjs'
import {replayAdaptive} from './adaptive-study.mjs'
import {replayOne} from './open-lineage.mjs'
import {openPrompt,checkFollowup} from './blind-discovery.mjs'
import {hashPacket} from './integrity-study.mjs'
import {semanticRows,lexicalSearch} from './vault.mjs'
import {verifyScores} from './release-benchmark.mjs'
import {atlasData,validateForward,replayBudget,shortlistAlternatives} from './discovery-study.mjs'
const source=await Bun.file(import.meta.dir+'/index.html').text()
const benchmarkCSS=await Bun.file(import.meta.dir+'/benchmark.css').text()
const tokens=source.match(/:root \{[^}]+\}/)[0]
const forward=await Bun.file(import.meta.dir+'/docs/public-forward.json').json()
validateForward(forward)
if(forward.ranking.length!==80 || new Set(forward.ranking).size!==80 ||
  forward.ranking.some(i=>!Number.isInteger(i)||i<0||i>=80)) throw Error('Invalid release ranking')
const integrity=await Bun.file(import.meta.dir+'/docs/integrity-runs.json').json()
const lock=await Bun.file(import.meta.dir+'/docs/release-lock.json').json()
const scores=verifyScores(lock,await Bun.file(import.meta.dir+'/docs/release-scores.json').json())
const openLock=await Bun.file(import.meta.dir+'/docs/blind-lock.json').json()
const openStudy=await Bun.file(import.meta.dir+'/docs/blind-results.json').json()
if(openStudy.digest!==openLock.digest||openStudy.lines.length!==openStudy.proposal.locations.length||
  openStudy.lines.some((l,i)=>l.id!==openStudy.proposal.locations[i]))throw Error('Open case mismatch')
const {claim,confirm,reject}=openStudy.proposal
if(hashPacket(openPrompt({claim,confirm,reject,quotes:openStudy.lines.map(l=>l.quote)}))!==openStudy.reviewDigest)
  throw Error('Changed independent review input')
openStudy.rows=semanticRows(openStudy.rows,openStudy.lines.length)
const proof=await Bun.file(import.meta.dir+'/docs/blind-followup.json').json()
checkFollowup(openStudy,proof)
const archive=await atlasData()
const {noisy,stories}=archive
const budgets=noisy[1]?[1,2,3].map(n=>replayBudget(noisy[1].partitions,stories,n)):[]
const alternatives=budgets.length?shortlistAlternatives(budgets[1]):[]
const pilot=await Bun.file(import.meta.dir+'/docs/open-lineage.json').json()
const lineage=replayOne(pilot,
  await Bun.file(import.meta.dir+'/docs/one-link.json').json())
lineage.titles=proposalNames()
lineage.deep=replaySearch()
lineage.time=recordedTime()
lineage.bodies=recordedBodies()
lineage.adaptive=replayAdaptive(pilot,await Bun.file(import.meta.dir+'/docs/adaptive.json').json())
const data={lineage,alternatives,budgets,proof,openLock,openStudy,lock,scores,integrity,forward,...archive}
const comparisons=await Bun.file(import.meta.dir+'/docs/discovery-comparison.json').json()
function play({lineage,shortlist,matched,alternatives,budgets,proof,openLock,openStudy,lock,scores,integrity,forward,placements,balanced,noisy,audit,blind,runs,decisions,stories,tokens,size,ms,calls},comparisons){
  const get=id=>document.getElementById(id)
  if(location.pathname==="/atlas" && ["localhost","127.0.0.1"].includes(location.hostname))get("sample-link").hidden=false
  const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
  const names=['Library × warehouse','Museum × railway','Theatre × ceramics market']
  const questions=['Could a produce warehouse save a library 40 minutes every morning?','Could a mountain train keep museum audio playing underground?','Could a ceramics market help theatre guests catch the last bus?']
  const summaries=[
    ['Condensation obscures return-box barcodes. Re-entry takes 40 minutes each morning.','The liner uses K19 and must tolerate washing.','A washable K19 anti-fog film reduced label misreads in a produce warehouse.'],
    ['Visitors leave early when the underground guide cuts out.','Entrance sync works, but storage holds only 12 minutes.','A train caches just the next segment at each stop.'],
    ['A queue at the cloakroom makes guests miss the last bus.','The tags already encode seating area and exit order.','A ceramics market halved collection time by staging goods in departure order.']
  ]
  let current=1
  get('metrics').textContent=size.toLocaleString('en-US')+' synthetic records · '+tokens.toLocaleString('en-US')+' input tokens · '+calls+' Savant 1.4 call · '+Math.round(ms/1000)+' s'
  const first=get('first-search')
  const firstInput=get('first-input')
  const casePicker=get('first-case')
  function prepareFirst(){
    const id=Number(casePicker.value)
    firstInput.value=stories[id].query
    get('first-problem').textContent=summaries[id][0]
    get('first-source').textContent=stories[id].excerpts[0].quote
  }
  get('skip-first').onclick=()=>first.close()
  casePicker.onchange=prepareFirst
  function openFirst(){
    prepareFirst()
    first.showModal()
    firstInput.focus()
  }
  get('try-first').onclick=openFirst
  const rankArchive=(value,method)=>{
    const notes=fixture(size,false,groups).map(n=>({path:String(n.index),text:n.text}))
    return lexicalSearch(notes,value,method,size)
  }
  get('first-form').onsubmit=event=>{
    event.preventDefault()
    const value=firstInput.value.trim()
    if(!value){firstInput.focus();return}
    current=Number(casePicker.value)
    const matches=rankArchive(value,'bm25')
    draw()
    search.value=value
    engine.value='bm25'
    cap.value='8'
    cache=matches
    showSearch()
    const found=stories[current].excerpts.map(e=>matches.slice(0,8).some(n=>n.path===String(e.index)&&n.text.includes(e.quote)))
    const result=get('first-result')
    result.hidden=false
    result.textContent='Your BM25 search “'+value+'” retained '+found.filter(Boolean).length+' / 3 cited records in the top eight. Savant received the entire archive without a topic. This compares evidence access, not answer quality.'
    get('local-lab').open=true
    first.close()
    result.focus()
    result.scrollIntoView({block:'start'})
  }
  const search=get('local-query')
  const engine=get('local-engine')
  const cap=get('local-cap')
  const output=get('local-results')
  const hints=['返却箱 結露 バーコード K19 防曇膜','地下展示 音声案内 入口 同期 観光列車 保存','劇場 手荷物 受け渡し 預かり札 陶器市']
  let cache
  function resetSearch(){
    cache=null
    output.replaceChildren()
    get('local-count').textContent='Run the search to see the ranks.'
  }
  function showSearch(){
    if(!cache)return
    const limit=Number(cap.value)
    const story=stories[current]
    const ranks=story.excerpts.map(e=>cache.findIndex(n=>n.path===String(e.index)&&n.text.includes(e.quote))+1)
    const kept=ranks.filter(r=>r>0&&r<=limit).length
    get('local-count').textContent=kept+' / 3 citations in the first '+Math.min(limit,cache.length)+' of '+cache.length+' matching records.'
    output.replaceChildren()
    ranks.forEach((rank,i)=>{
      const row=el('article','')
      row.dataset.active=String(rank>0&&rank<=limit)
      row.append(el('b',['Problem','Constraint','Transfer'][i]+' · '+(rank?'rank '+rank:'no match')),
        el('p',summaries[current][i]),el('blockquote',story.excerpts[i].quote))
      output.append(row)
    })
  }
  cap.onchange=showSearch
  search.oninput=engine.onchange=resetSearch
  get('local-hints').onclick=()=>{search.value=hints[current];resetSearch();search.focus()}
  get('local-expand').onclick=()=>{search.value=stories[current].query+' オフライン 再生';resetSearch();search.focus()}
  get('local-reset').onclick=()=>{search.value=stories[current].query;resetSearch();search.focus()}
  get('local-form').onsubmit=event=>{
    event.preventDefault()
    if(!search.value.trim()){resetSearch();return}
    get('local-count').textContent='Searching the synthetic archive…'
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      cache=rankArchive(search.value,engine.value)
      showSearch()
    }))
  }
  function draw(){
    get('first-result').hidden=true
    get('local-expand').hidden=current!==1
    search.value=stories[current].query
    resetSearch()
    const story=stories[current]
    get('question').textContent=questions[current]
    get('claim').textContent=story.claim
    get('query').textContent=story.query
    const cards=get('cards')
    cards.replaceChildren()
    const checks=story.excerpts.map((e,i)=>{
      const article=el('article','')
      const label=el('label','')
      const toggle=el('input','')
      toggle.type='checkbox'
      toggle.checked=true
      label.append(toggle,['Problem','Constraint','Transfer'][i]+' · #'+(e.index+1))
      const quote=el('blockquote',e.quote)
      quote.lang='ja'
      article.append(label,el('p',summaries[current][i]),quote)
      cards.append(article)
      toggle.onchange=update
      return toggle
    })
    function update(){
      const topic=get('hint').value==='known'
      get('query').textContent=topic?story.query:'異分野をつなぐ意外で検証可能な改善仮説'
      const flags=topic?story.retained[get('method').value]:blind[get('method').value][current]
      const missing=checks.flatMap((c,i)=>c.checked?[]:[['problem','constraint','transfer'][i]])
      get('result').textContent=missing.length?'Incomplete chain · missing '+missing.join(', '):'All three links present · hypothesis still needs testing'
      get('count').textContent=flags.filter(Boolean).length+' / 3 citations retained in the top eight'
      const points=story.excerpts.map(e=>30+940*e.index/(size-1))
      const svg=get('plot')
      svg.replaceChildren()
      function shape(tag,attrs){
        const item=document.createElementNS(svg.namespaceURI,tag)
        for(const [k,v] of Object.entries(attrs))item.setAttribute(k,v)
        svg.append(item)
        return item
      }
      for(let i=0;i<175;i++)shape('path',{d:'M'+(30+i*940/174)+' 100v10',stroke:'var(--line)'})
      checks.forEach((c,i)=>{
        const card=cards.children[i]
        card.dataset.active=c.checked
        card.querySelector('small')?.remove()
        card.append(el('small',flags[i]?'Retrieved':'Missed by this search'))
        const x=points[i]
        const color=c.checked?'var(--brand)':'var(--line)'
        if(i && c.checked && checks[i-1].checked)
          shape('path',{d:'M'+points[i-1]+' 105 Q'+((x+points[i-1])/2)+' -65 '+x+' 105',stroke:color,fill:'none','stroke-width':3})
        shape('circle',{cx:x,cy:105,r:8,fill:color})
        shape('text',{x,y:138,fill:'var(--ink)','text-anchor':'middle'}).textContent='#'+(story.excerpts[i].index+1)
      })
    }
    get('hint').onchange=get('method').onchange=update
    Array.from(get('tabs').children).forEach((b,i)=>b.setAttribute('aria-pressed',i===current))
    update()
  }
  names.forEach((name,i)=>{
    const b=el('button',name)
    b.onclick=()=>{current=i;draw()}
    get('tabs').append(b)
  })
  for(const method of Object.keys(stories[0].retained))get('method').add(new Option(method,method))
  get('theme').onclick=()=>document.documentElement.dataset.theme=getComputedStyle(document.documentElement).colorScheme==='dark'?'light':'dark'
  for(const c of comparisons){
    const row=el('details','')
    row.append(el('summary',c.archive+' · '+c.size+' · '+c.query))
    for(const r of c.rows)row.append(el('p',r.method+' · '+r.hits+'/'+c.targets.length+' · '+r.paths.join(', ')))
    get('comparison').append(row)
  }
  const order=get('order')
  for(const run of balanced)order.append(Object.assign(el('option','Seed '+run.seed),{value:String(run.seed)}))
  function showOrder(){
    const result=balanced.find(r=>String(r.seed)===order.value)
    function showTrial(panel,run,title){
      panel.replaceChildren()

      if(run){
        const s=run.result
        panel.append(el('h3',title+' · '+s.links.length+' / 3 complete groups'),
          el('p',s.exact+' / '+s.refs+' exact quotes · '+s.unique+' / 9 reference lines · '+run.input.toLocaleString('en-US')+' input tokens · '+(run.ms/1000).toFixed(1)+' s · $'+run.cost.toFixed(4)+' est.'))
        for(const idea of run.answer.ideas){
          const details=el('details','')
          details.append(el('summary',idea.claim))
          for(const e of idea.excerpts)details.append(el('blockquote','#'+(e.index+1)+' · '+e.quote))
          panel.append(details)
        }
      }else panel.append(el('p','No recorded model call for this placement.'))
    }
    const bySeed=r=>String(r.name)===order.value
    showTrial(get('placementRun'),placements.find(bySeed),'All 5,400 records')
    showTrial(get('shortlist-run'),shortlist.find(bySeed),'12 selected records')
    const full=placements.find(bySeed)
    const compact=shortlist.find(bySeed)
    get('pair-summary').textContent=full&&compact?
      'The shortlist used '+(100*compact.input/full.input).toFixed(2)+'% of the full input tokens. Saved answers appear below.':
      'Only recorded runs appear here.'
    const body=get('retention')
    body.replaceChildren()
    for(const row of result.rows){
      const tr=el('tr','')
      tr.append(el('th',row.method))
      for(const scores of [row.open,row.hinted]){
        tr.append(el('td',scores.join(' / ')),el('td',scores.filter(x=>x===3).length+' of 3'))
      }
      body.append(tr)
    }
  }
  order.onchange=showOrder
  showOrder()
  if(budgets.length){
    const select=get('keep-count')
    const controls=get('swap-controls')
    const picks=[1,2,3].map(part=>{
      const label=el('label','Partition '+part+' ')
      const choice=el('select','')
      choice.id='omit-'+part
      for(const rank of [3,2,1]){
        const index=noisy[1].partitions[part-1][rank-1].index
        choice.append(Object.assign(el('option','Drop rank '+rank+' · #'+(index+1)),{value:String(rank)}))
      }
      label.append(choice)
      controls.append(label)
      choice.onchange=()=>refresh()
      return choice
    })
    const best=alternatives.reduce((a,b)=>a.complete>=b.complete?a:b)
    const counts=[0,1,2].map(n=>alternatives.filter(a=>a.complete===n).length)
    get('distribution').textContent='Of the '+alternatives.length+' ways to keep two picks per partition, '+counts[0]+' preserve no complete group, '+counts[1]+' preserve one and '+counts[2]+' preserve two. The best choice uses the known answers. It is an upper bound, not a model result.'
    function setOmissions(omit){
      picks.forEach((pick,i)=>pick.value=String(omit[i]))
      refresh()
    }
    get('best-six').onclick=()=>setOmissions(best.omit)
    get('rank-six').onclick=()=>setOmissions([3,3,3])
    const refresh=()=>{
      const limit=Number(select.value)
      get('swap-panel').hidden=limit!==2
      const choice=alternatives.find(a=>a.omit.every((rank,i)=>rank===Number(picks[i].value)))
      const groups=limit===2?budgets[1].map((g,i)=>g.map((r,j)=>({...r,kept:choice.kept[i][j]}))):budgets[limit-1]
      const complete=groups.filter(group=>group.every(e=>e.kept)).length
      const total=noisy[1].partitions.reduce((n,p)=>n+Math.min(p.length,limit),0)
      get('survival').textContent=total+' records retained · '+complete+' / '+groups.length+' groups have all three clues'
      const survivors=names.filter((_,i)=>groups[i].every(e=>e.kept))
      get('swap-result').textContent=survivors.length?'Complete groups · '+survivors.join(' / '):'No group has all three clues.'
      const cards=get('budget-cards')
      cards.replaceChildren()
      groups.forEach((items,i)=>{
        const card=el('article','')
        card.append(el('b',names[i]))
        items.forEach(({rank,index,part,kept},j)=>{
          const line=el('details','')
          line.append(el('summary',(kept?'Kept':'Lost')+' · '+['Problem','Constraint','Solution'][j]),
            el('p',summaries[i][j]),el('small',rank?'Record '+(index+1)+' · partition '+part+' · rank '+rank:'Outside all selections'),
            el('blockquote',stories[i].excerpts[j].quote))
          card.append(line)
        })
        cards.append(card)
      })
    }
    select.onchange=()=>setOmissions([3,3,3])
    get('budget-panel').hidden=false
    refresh()
  }
  const trial=get('trial')
  for(const r of noisy){
    const card=el('article','')
    const cost=(r.input*.1-r.cached*.09+r.output*.5)/1e6
    card.append(el('small',r.name),el('h3',r.score.links.length+' / 3 complete groups'),
      el('p',r.score.exact+' / '+r.score.refs+' exact quotes · '+r.documents.toLocaleString('en-US')+' records at final step'),
      el('p',r.input.toLocaleString('en-US')+' input tokens · '+r.calls+(r.calls===1?' call · ':' calls · ')+Math.round(r.ms/1000)+' s · $'+cost.toFixed(4)+' est.'))
    for (const idea of r.data.ideas){
      const answer=el('details','')
      answer.append(el('summary',idea.claim))
      for (const e of idea.excerpts)answer.append(el('blockquote','#'+(e.index+1)+' · '+e.quote))
      card.append(answer)
    }
    trial.append(card)
  }
  if(noisy.length===1)trial.append(el('p','Follow-up not run. The comparison required three complete groups, exact quotes and a cost checkpoint.'))
  const sanity=get('sanity')
  for (const [i,run] of audit.entries()){
    const card=el('article','')
    card.append(el('h3',i?'One extra unique line per record':'Original synthetic ledger'))
    for(const [key,label] of [['all','All records'],['rare','Rare lines'],['limited','First nine rare records']]){
      const r=run[key]
      card.append(el('p',label+' · '+r.documents.toLocaleString('en-US')+' records · '+r.characters.toLocaleString('en-US')+' characters'),
        el('small',r.hits+' / 9 clues · '+r.complete+' / 3 complete groups available'))
    }
    sanity.append(card)
  }
  const formats={full:'One request',split:'Merge excerpts',ids:'Restore selected records',base:'Original',reverse:'Reversed',repeat:'Repeated',rare:'Rare lines'}
  const scenarios = [...new Set(runs.map(r=>r.size))].sort((a,b)=>b-a)
  for(const n of scenarios)get('scale').add(new Option(n.toLocaleString('en-US')+' input records',n))
  function drawRuns(){
    const size=Number(get('scale').value)
    const output=get('strategies')
    output.replaceChildren()
    const visible=runs.filter(r=>r.size===size)
    if(size===matched.size)visible.push(matched)
    for(const r of visible){
      const card=el('article','')
      if(r===matched){
        if(!r.score){
          card.append(el('h3','Selection stopped'),el('p','A required clue was missing. No merge was requested.'))
          output.append(card)
          continue
        }
      }
      const exact=r.score.exact
      const links=r.score.links.length
      card.append(el('small',r.model),el('h3',formats[r.condition]),el('strong',links+' / 3 chains'),
        el('p',exact+' / '+r.score.refs+' exact quotes · '+r.calls+(r.calls===1?' call · ':' calls · ')+Math.round(r.ms/1000)+' s'))
      if(r.tokens){
        const usd=(r.tokens*.1-r.cached*.09+r.output*.5)/1e6
        card.append(el('p',r.tokens.toLocaleString('en-US')+' in · '+r.output.toLocaleString('en-US')+' out · $'+usd.toFixed(4)+' est.'))
      }else card.append(el('p','Token usage and cost unavailable'))
      if(size===matched.size){
        const peak=r===matched?Math.max(...r.inputs):r.tokens
        card.append(el('p','Largest request · '+peak.toLocaleString('en-US')+' input tokens'))
      }
      const details=el('details','')
      details.append(el('summary','Inspect saved answers'))
      if(r===matched)details.append(el('p',r.hits.map((n,i)=>'Part '+(i+1)+' · '+n+'/3').join(' · ')))
      for(const idea of r.data.ideas){
        details.append(el('p',idea.claim))
        for (const e of idea.excerpts) details.append(el('blockquote','#'+(e.index+1)+' · '+e.quote))
      }
      card.append(details)
      output.append(card)
    }
    get('lesson').textContent=size===5400?'All strategies returned nine exact quotes. Only the one-request run and the ID-based workflow reconstructed all three reference groups. The ID workflow was faster here.':
      size===17550?'Both routes recovered all three groups. Splitting was faster in this trial. Each of three 5,850-record requests still needed over 1.26 million input tokens. We checked all nine targets before merging. One call avoids preselection but showed no accuracy advantage here.':'The smaller runs show how other models perform when the clues fit. Rare lines are selected locally.'
  }
  get('scale').value='17550'
  get('scale').onchange=drawRuns
  drawRuns()
  const variants={full:'All records',removed:'Remove the restriction',permit:'Add permission, reverse order and add a distractor',repeat:'Repeat full input','128k':'Ranked 128K budget',rare:'Rare lines',keyword:'Keyword',related:'Related terms',lsa:'Local semantic search',digest:'Opening excerpts',strict:'Permission with strict quote instructions'}
  for(const [key,label] of Object.entries(variants))get('variant').add(new Option(label,key))
  function decide(){
    const d=decisions.find(d=>d.method===get('variant').value)
    const output=get('verdicts')
    output.replaceChildren()
    get('hash').textContent='Input hash · '+d.hash+' · '+d.models[0].score.available+' of 4 reference facts present'
    for (const r of d.models){
      const card=el('article','')
      card.append(el('small',r.model),el('h3',r.decision),el('p',r.score.verified+' / 4 reference facts cited'),el('p',r.explanation))
      const details=el('details','')
      details.append(el('summary',r.score.matched+' / '+r.score.returned+' quotes located'))
      for(const e of r.excerpts)details.append(el('blockquote','#'+(e.index+1)+' · '+e.quote))
      card.append(details)
      output.append(card)
    }
  }
  get('variant').onchange=decide
  decide()
{
  const {sources,runs}=forward
  function sourceLink(index){
    const source=sources[index]
    const link=el('a',source.tag+' · '+source.date.slice(0,10))
    link.href='https://github.com/microsoft/PowerToys/releases/tag/'+encodeURIComponent(source.tag)
    link.target='_blank'
    link.rel='noopener noreferrer'
    return link
  }
  function renderRun(node,run){
    node.append(el('p',run.answer.claim))
    for(const e of run.answer.excerpts){
      const quote=el('blockquote',e.quote)
      if(e.status)quote.prepend(el('small',e.status),el('br',''))
      quote.append(el('br',''),sourceLink(e.index))
      node.append(quote)
    }
  }
  renderRun(get('prediction'),runs[0])
  const {joint}=forward
  const challenge=get('joint-check')
  challenge.append(el('p','Savant found the pattern above without a topic hint. We narrowed it to a testable claim about the wording of three quotations.'),
    el('h3',joint.claim),el('p','Which omission would leave too little evidence? Pick one to reveal the recorded judgment.'))
  const options=el('section','')
  const runView=el('article','')
  runView.setAttribute('aria-live','polite')
  const labels={supported:'Supported',unresolved:'Unresolved',mixed:'Mixed evidence',contradicted:'Contradicted'}
  for(const run of joint.runs){
    const removed=runs[0].answer.excerpts[run.omit-1]
    const label=removed?'Remove '+sources[removed.index].tag:'All three'
    const pick=el('button',label)
    pick.setAttribute('aria-pressed','false')
    pick.onclick=()=>{
      for(const other of options.children)other.setAttribute('aria-pressed',String(other===pick))
      const outcome=labels[run.answer.status]
      const base=labels[joint.runs[0].answer.status]
      runView.replaceChildren(el('small',label+' · '+run.usage.input+' input tokens'),
        el('h3',removed?base+' → '+outcome:outcome),el('p',run.answer.reason))
      runs[0].answer.excerpts.filter(e=>e!==removed).forEach((e,i)=>{
        const quote=el('blockquote',e.quote)
        quote.prepend(el('small','Quotation '+(i+1)),el('br',''))
        quote.append(el('br',''),sourceLink(e.index))
        runView.append(quote)
      })
    }
    options.append(pick)
  }
  const rules=el('details','')
  rules.append(el('summary','Read both criteria'),el('p',joint.profile.confirmRule),el('p',joint.profile.rejectRule))
  challenge.append(options,runView,rules,el('p','Three recorded calls used the same criteria, with no previous verdict in the input. Each ran once. This checks the wording of cited excerpts. It cannot establish the cause of a software defect.'))
  options.firstChild.click()

  renderRun(get("reduced-power"),forward.reduced)
  const cutoff=get('release-limit')
  cutoff.oninput=()=>{
    const limit=Number(cutoff.value)
    let retained=0
    const rows=runs[0].answer.excerpts.map(({index})=>{
      const rank=forward.ranking.indexOf(index)+1
      if(rank<=limit)retained++
      const row=el('li','Rank '+rank+' · '+(rank<=limit?'Included':'Omitted')+' · ')
      row.append(sourceLink(index))
      return row
    })
    get('release-ranks').replaceChildren(...rows)
    get('release-count').textContent=limit+' of 80 releases · '+retained+' of '+rows.length+' citations retained'
  }
  cutoff.oninput()
  for(const source of sources.slice(80)){
    const p=el('li','')
    p.append(sourceLink(source.index))
    get('later').append(p)
  }
  get('judge').onchange=()=>{
    get('reveal').disabled=!get('judge').value
  }
  get('reveal').onclick=()=>{
    const judgment=get('judge')
    if(!judgment.value||judgment.disabled)return
    judgment.disabled=true
    get('reveal').disabled=true
    const result=get('resolution')
    result.append(el('h3','Savant · separate call on the last 20 releases'))
    result.append(el('p','Review required. Only 1 of 5 quotations matched the cited release. One matched another release, two were replaced with original lines linked to unique pull requests, and one was excluded. Savant broadened registration to integration. Treat the narrow claim as unresolved.'))
    renderRun(result,runs[1])
    const [early,later]=forward.recurrence
    result.append(el('h3','Did either pattern recur?'),
      el('p','We defined these text checks after seeing the claims and prior review. Both checks scan the same 80 earlier and 20 later releases. A missing phrase cannot rule out a change in the software.'))
    for(const [key,title,rule] of [
      ['registration','Menu registration','A single line mentions context menu and a form of register or registration.'],
      ['hotfix','Repeated hotfix notes','Two distinct lines contain “(This was a hotfix for X.Y)” for the previous minor version.'],
      ['menuMentions','Menu mentions only','At least one menu mention, with no registration match anywhere in the release. Inspect the first mention in each.']
    ]){
      const panel=el('details','')
      panel.append(el('summary',title+' · '+early[key].length+'/80 earlier · '+later[key].length+'/20 later'),el('p',rule))
      for(const period of [later,early]){
        panel.append(el('h4',period===later?'Later releases':'Earlier releases'))
        if(!period[key].length)panel.append(el('p','No matching releases.'))
        for(const row of period[key]){
          const quote=el('blockquote','')
          quote.append(sourceLink(row.index))
          for(const item of row.examples || [row])quote.append(el('p','L'+item.line+' · '+item.quote))
          panel.append(quote)
        }
      }
      result.append(panel)
    }
  }
}
  {
    const {labels,paths,ranks,titles,revision,rows}=lineage
    const chooser=get('lineage-pair')
    const limit=get('lineage-limit')
    const name=id=>'PEP '+id+' · '+titles[id]
    function source(id,line){
      const a=el('a','PEP '+id+(line?' · L'+line:'')+' ↗')
      a.href='https://github.com/python/peps/blob/'+revision+'/peps/pep-'+String(id).padStart(4,'0')+'.rst'+(line?'#L'+line:'')
      a.target='_blank'
      a.rel='noopener noreferrer'
      return a
    }
    for(const [i,pair] of labels.entries()){
      const opt=el('option',pair.replacement+' → '+pair.previous+' · '+titles[pair.replacement])
      opt.value=String(i)
      opt.selected=pair.replacement===443&&pair.previous===245
      chooser.append(opt)
    }
    function drawRoute(){
      const i=Number(chooser.value)
      const pair=labels[i]
      const via=paths[i].via
      const budget=Number(limit.value)
      const hit=n=>n>0&&n<=budget
      get('lineage-k').textContent='Top '+budget+' / 728'
      const lead=get('lineage-lead')
      lead.replaceChildren(source(pair.replacement,pair.line),' replaces ',source(pair.previous),el('br',''),titles[pair.replacement]+' → '+titles[pair.previous])
      const cards=get('lineage-card')
      cards.replaceChildren()
      const expanded=paths.map(p=>p.rank)
      for(const [method,values,bridge] of [['Direct search',ranks,null],['Two follow-up searches',expanded,via]]){
        const panel=el('article','')
        const n=values[i]
        panel.dataset.active=String(hit(n))
        const bar=el('meter','')
        bar.max=labels.length
        bar.value=values.filter(hit).length
        bar.setAttribute('aria-label',method+' · earlier proposals retained')
        const path=el('p','')
        path.append(source(pair.replacement),' → ')
        if(bridge!==null)path.append(source(bridge),' → ')
        path.append(source(pair.previous))
        panel.append(el('small',method),el('h3','Rank '+(n||'—')+' · '+(hit(n)?'Kept':'Missed')),path)
        if(bridge!==null)panel.append(el('p','Followed '+name(bridge)))
        panel.append(bar,el('span',bar.value+' / '+labels.length+' links retained across all searches'))
        cards.append(panel)
      }
      const gained=expanded.filter((n,j)=>hit(n)&&!hit(ranks[j])).length
      const lost=ranks.filter((n,j)=>hit(n)&&!hit(expanded[j])).length
      get('lineage-change').textContent='At this cutoff, follow-up searches recover '+gained+' and lose '+lost+' of the 41 links.'
    }
    chooser.onchange=drawRoute
    limit.oninput=drawRoute
    for(const k of [8,32,96,728]){
      const jump=el('button',k===728?'All 728':'Top '+k)
      jump.onclick=()=>{limit.value=String(k);drawRoute()}
      get('lineage-jumps').append(jump)
    }
    drawRoute()
    const names={all:'All openings',short:'Short openings',bm25:'BM25 + follow-up',neighbors:'TF-IDF neighbors'}
    {
      const deep=lineage.deep
      const pick=get('deep-file')
      const modes=get('deep-mode').children
      const grid=get('deep-maps')
      const panel=get('deep-answer')
      const pool=deep[0].rounds[0].files
      const format=n=>n.toLocaleString('en-US')
      const focus=[723,722]
      for(const id of [...pool].sort((a,b)=>a-b))
        pick.add(new Option('PEP '+id+' · '+titles[id].replaceAll('``',''),String(id)))
      pick.value='722'
      let current=0
      function maps(){
        const chosen=Number(pick.value)
        grid.replaceChildren()
        for(const [i,r] of deep[current].rounds.entries()){
          const card=el('article','')
          const present=r.files.includes(chosen)
          card.append(el('small',['01 · Scan openings','02 · Inspect matches','03 · Decide'][i]),
            el('h3',r.files.length+' files · '+format(r.input)+' tokens'))
          const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
          svg.setAttribute('viewBox','-2 -2 274 274')
          svg.setAttribute('aria-hidden','true')
          const squares=[[],[]]
          for(const [j,pep] of pool.entries()){
            const x=j%27*10+5, y=Math.floor(j/27)*10+5
            squares[Number(r.files.includes(pep))].push('M'+(x-2.5)+' '+(y-2.5)+'h5v5h-5z')
            for(const cross of [false,true]){
              if(cross ? chosen!==pep : !focus.includes(pep))continue
              const mark=document.createElementNS(svg.namespaceURI,'path')
              mark.setAttribute('d','M'+x+' '+y+(cross?'m-6 0h12m-6 -6v12':'m-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0'))
              mark.setAttribute('fill','none')
              mark.setAttribute('stroke',cross?'var(--warn)':'var(--ink)')
              mark.setAttribute('stroke-width','2')
              svg.append(mark)
            }
          }
          for(const [j,positions] of squares.entries()){
            const path=document.createElementNS(svg.namespaceURI,'path')
            path.setAttribute('d',positions.join(''))
            path.setAttribute('fill',j?'var(--brand)':'var(--line)')
            svg.prepend(path)
          }
          const seen=el('p','')
          seen.append(source(chosen),present?' · Included':' · Absent')
          card.append(svg,seen)
          for(const k of [1,0])card.append(el('p','PEP '+focus[k]+' · '+(r.kept[k]==='File only'?'Excerpt without quote':r.kept[k])))
          if(r.queries){
            card.append(el('small','Chosen for closer reading'),el('p','PEP '+r.picks.join(' · ')),el('small','Search queries'))
            for(const q of r.queries)card.append(el('p',q))
          }else if(r.result){
            card.append(el('small','Phrases from this answer'))
            for(const ref of r.result.refs.slice().reverse()){
              card.append(source(ref.pep,ref.line),el('blockquote',ref.line?'“'+ref.phrase+'”':'Phrase unverified'))
            }
          }
          grid.append(card)
        }
      }
      function show(i){
        current=i
        for(const [j,b] of [...modes].entries())b.setAttribute('aria-pressed',String(i===j))
        const trial=deep[i]
        const last=trial.rounds[2]
        const out=last.result
        const kept=last.kept.filter(k=>k==='Exact phrase').length
        panel.replaceChildren(el('small',i?'Hint · Focus on how a single Python script declares its dependencies.':'No subject, proposal or example supplied.'))
        if(out){
          const {previous,replacement,line}=out.checked
          const title=el('h3','')
          title.append(source(previous),' → ',source(replacement,line))
          panel.append(title,el('p','Savant · '+out.change.replaceAll('``','')))
          const verdict=el('p',line?'Replacement confirmed. ':'No matching Replaces header. ')
          if(previous===460&&replacement===461)
            verdict.append('A real competing design. ',source(460,141),' says accepting PEP 461 made it obsolete. The earlier design ',source(460,16),' already included percent formatting alongside .format(). The model overstates the contrast.')
          if(out.backwards)verdict.append('The proposed successor was drafted earlier. Check the dates below.')
          const dates=el('p','Created · ')
          dates.append(source(previous,out.dates[1].line),' · '+out.dates[1].iso+' → ',source(replacement,out.dates[0].line),' · '+out.dates[0].iso)
          panel.append(verdict,dates,el('p',out.refs.filter(r=>r.line).length+' / 2 of this answer’s phrases verified · '+kept+' / 2 original phrases available in the final input'))
        }else panel.append(el('p','Savant returned no pair.'))
        panel.append(el('small',format(trial.total)+' input tokens across 3 calls · '+format(trial.peak)+' largest input · '+(trial.ms/1000).toFixed(1)+' s'))
        maps()
      }
      for(const [i,b] of [...modes].entries())b.onclick=()=>show(i)
      pick.onchange=maps
      show(0)
    }
    const clock=lineage.time
    const picker=get('time-picker')
    const reveal=get('time-reveal')
    const result=get('time-result')
    const older=(doc,span)=>{
      const a=el('a','PEP '+doc.pep+(span?' · L'+doc.start+'–'+doc.end:'')+' ↗')
      a.href='https://github.com/python/peps/blob/'+clock.historical+'/'+doc.name+(span?'#L'+doc.start+'-L'+doc.end:'')
      a.target='_blank'
      a.rel='noopener noreferrer'
      return a
    }
    const title=d=>d.title.replaceAll('``','')
    for(const d of [...clock.pool].sort((a,b)=>a.pep-b.pep))
      picker.add(new Option('PEP '+d.pep+' · '+title(d),String(d.pep)))
    picker.onchange=()=>{
      const record=clock.pool.find(d=>d.pep===Number(picker.value))
      get('time-own').replaceChildren()
      if(record)get('time-own').append(older(record,false),' · '+record.status+' · '+title(record))
    }
    const methods=['All 412 texts','412 openings','163 BM25 extracts']
    const buttons=get('time-buttons')
    function showPast(i){
      const row=clock.rows[i]
      for(const [j,b] of [...buttons.children].entries())
        b.setAttribute('aria-pressed',String(j===i))
      const area=get('time-proposals')
      area.replaceChildren()
      get('time-cost').textContent=row.input.toLocaleString('en-US')+' input tokens · '+(row.ms/1000).toFixed(1)+' s · recorded Savant call'
      for(const d of row.choices){
        const card=el('article','')
        card.append(older(d,true),el('small',' · '+d.status),el('h3',title(d)),el('p',d.idea),el('small','What could stop it?'),el('p',d.risk))
        const proof=el('details','')
        proof.append(el('summary','2020 passage · start'),el('blockquote',d.sample))
        card.append(proof)
        if(!result.hidden){
          const p=el('p','')
          if(d.event)p.append('Later replacement · ',source(d.event.pep,d.event.line),' · '+d.event.status)
          else p.textContent='No later Replaces header found.'
          card.append(p,'Later status · ',source(d.pep,d.later.line),' · '+d.later.status)
        }
        area.append(card)
      }
    }
    for(const [i,label] of methods.entries()){
      const b=el('button',label)
      b.onclick=()=>showPast(i)
      buttons.append(b)
    }
    function rewind(){
      result.hidden=true
      result.replaceChildren()
      reveal.hidden=false
      picker.disabled=false
      picker.value=''
      picker.onchange()
      showPast(0)
    }
    reveal.onclick=()=>{
      picker.disabled=true
      reveal.hidden=true
      result.hidden=false
      result.append(el('small','2021 onwards · 195 later proposals'),el('h3','Two shelved proposals got formal successors'))
      for(const event of clock.events){
        const d=clock.pool.find(d=>d.pep===event.previous)
        const p=el('p','')
        p.append(older(d,false),' · '+title(d)+' → ',source(event.pep,event.line),' · '+event.status)
        result.append(p)
      }
      if(picker.value){
        const linked=clock.events.some(l=>l.previous===Number(picker.value))
        const picked=clock.statuses.find(s=>s.pep===Number(picker.value))
        const info=el('p','Your pick · PEP '+picker.value+(linked?' has a formal successor.':' has no later Replaces match.'))
        info.append(' Later status · ',source(picked.pep,picked.line),' · '+picked.status)
        result.append(info)
      }
      const table=el('div','')
      table.className='lineage-grid'
      for(const [i,row] of clock.rows.entries()){
        const card=el('article','')
        card.append(el('small',methods[i]),el('h3',row.hits+' / 3 matched'),
          el('p',row.choices.map(c=>'PEP '+c.pep+(c.event?' ✓':'')).join(' · ')))
        table.append(card)
      }
      result.append(table,el('p','A match means a later proposal named the earlier one in its Replaces header. It does not show that the model anticipated the right change or that the new design shipped. A draft counts here.'),
        el('p','Savant may have learned later events in training. One historical replay per method cannot measure forecasting ability.'))
      const post=el('details','')
      const doc=el('a','Python 3.14 documentation ↗')
      doc.href='https://docs.python.org/3.14/library/codecs.html#codecs.open'
      doc.target='_blank'
      doc.rel='noopener noreferrer'
      post.append(el('summary','After scoring · What did the headers miss?'),
        el('p','We checked the picks from all three methods after the run. The formal scores above stay unchanged.'),
        el('h3','BM25 extracts'),
        source(536,27),' was withdrawn in favor of ',source(701,38),'. Its withdrawal note credits the newer design with covering the important points.',
        el('p','PEP 312 remained deferred.'),
        source(789,662),' discusses PEP 568 as a hypothetical change.',
        el('h3','Openings'),
        source(534,28),' was withdrawn because the core ideas had been implemented. ',source(467,5),' moved from deferred to draft.',
        el('h3','All texts'),
        'PEP 533 (also picked from openings) · ',source(789,558),' mentions the same issue and explicitly leaves it unresolved.',
        el('p','PEP 406 · We found no formal successor in the later set.'),
        'PEP 400 · The ',doc,' deprecates codecs.open in favor of open. This is narrower than the suggested change to stream interfaces.')
      result.append(post)
      const reset=el('button','Return to 2020')
      reset.onclick=()=>{rewind();picker.focus()}
      result.append(reset)
      showPast([...buttons.children].findIndex(b=>b.getAttribute('aria-pressed')==='true'))
      result.focus({preventScroll:true})
      result.scrollIntoView({block:'start'})
    }
    rewind()
    const inputs=lineage.bodies
    const labelsByMethod={bodies:'All 729 texts',openings:'First 450 characters',bm25:'BM25',paired:'BM25 + neighbors'}
    const evidence=get('body-evidence')
    const byInput=get('body-choices')
    function showBodies(selected){
      const {link,original,moves,rawMatches,quotes,change,sources,matrix,matched}=inputs[selected]
      for(const [i,b] of [...byInput.children].entries()) b.setAttribute('aria-pressed',String(i===selected))
      evidence.replaceChildren()
      const gallery=get('body-grid')
      gallery.replaceChildren()
      if(!link){
        evidence.append(el('p','Savant abstained. No pair to trace.'))
        return
      }
      evidence.append(el('small','Recorded answer · '+inputs[selected].input.toLocaleString('en-US')+' input tokens · '+(inputs[selected].ms/1000).toFixed(1)+' s'),
        el('p','PEP '+original.previous+' → PEP '+original.replacement+' · '+rawMatches+' / 2 exact phrases · '+(original.line?'Header matched':'No matching header')))
      for(const [k,move] of moves.entries()){
        if(!move)continue
        const note=el('article','')
        note.append(el('small','Local correction after scoring'),
          el('p','Savant returned ID '+move.from+' (PEP '+move.pep+'). The exact phrase occurs once in this input, in ID '+move.to+' (PEP '+(k?link.previous:link.replacement)+'). The original score stays unchanged.'))
        evidence.append(note)
      }
      const title=el('h3','Source check · PEP '+link.previous+' → PEP '+link.replacement)
      evidence.append(title,el('p','Savant · '+change),el('small',matched+' / 2 phrases matched in this input · '))
      if(link.line)evidence.append('Replaces header confirmed in ',source(link.replacement,link.line))
      else if(link.replacement===604&&link.previous===645){
        evidence.append('No matching header. The chronology runs the other way. ',source(604,10),' was proposed in 2019. ',source(645,7),' followed in 2020 and its ',source(645,19),' withdrawal note cites the existing alternative.')
      }else if(link.replacement===465&&link.previous===225){
        evidence.append('Related design, no formal replacement. ',source(465,1010),' compares the earlier proposals and explains why a single operator won support.')
      }else evidence.append('No matching Replaces header. Other links may exist.')
      const quotesGrid=el('div','')
      quotesGrid.className='lineage-grid'
      for(const k of [1,0]){
        const id=k?link.previous:link.replacement
        const card=el('article','')
        const ref=sources[k]
        card.append(el('small',k?'Earlier design · ':'Later design · '),source(id,ref?.line),
          el('blockquote','“'+quotes[k]+'”'),el('small',ref?
            'First occurrence at character '+(ref.at+1).toLocaleString('en-US')+(ref.repeated?' · repeated':''):
            'No exact match in the processed body'))
        quotesGrid.append(card)
      }
      evidence.append(quotesGrid,el('h3','Which inputs kept these phrases?'))
      for(const [i,r] of inputs.entries()){
        const card=el('article','')
        card.dataset.active=String(i===selected)
        card.append(el('small',labelsByMethod[r.method]),el('h3',matrix[i].filter(x=>x==='Phrase present').length+' / 2'),
          el('p','PEP '+link.previous+' · '+matrix[i][1]),el('p','PEP '+link.replacement+' · '+matrix[i][0]),
          el('small',r.records+' files · '+r.input.toLocaleString('en-US')+' tokens'))
        card.append(el('p',r.available+' / 41 pairs with both files'))
        gallery.append(card)
      }
    }
    for(const [i,r] of inputs.entries()){
      const button=el('button',labelsByMethod[r.method])
      button.onclick=()=>showBodies(i)
      byInput.append(button)
    }
    showBodies(0)
    const trials=lineage.adaptive
    const menu=get('agent-pair')
    const order=get('agent-order')
    const targets=new Map()
    for(const row of rows){
      if(!['all','short'].includes(row.method)||!row.hits)continue
      const pair=row.links[0]
      const key=pair.replacement+' → '+pair.previous
      if(!targets.has(key))targets.set(key,{...pair,found:[]})
      targets.get(key).found.push(names[row.method]+' · order '+row.seed)
    }
    for(const [key,pair] of targets)
      menu.append(Object.assign(el('option',key+' · '+titles[pair.replacement]),{value:key}))
    for(const trial of trials)
      order.append(Object.assign(el('option','Order '+trial.seed),{value:trial.seed}))
    const next=get('agent-next')
    let last=0
    function showSearch(){
      const target=targets.get(menu.value)
      const trial=trials.find(t=>t.seed===Number(order.value))
      const card=get('agent-target')
      card.replaceChildren(el('small',target.found.join(' / ')),el('h3',titles[target.replacement]),
        source(target.replacement,target.line),' replaces ',source(target.previous),' · '+titles[target.previous])
      const grid=get('agent-steps')
      grid.replaceChildren()
      const pair=[target.replacement,target.previous]
      for(const [i,step] of trial.trace.entries()){
        const panel=el('article','')
        panel.dataset.active=String(i<=last)
        panel.append(el('small',['Starting search','First follow-up','Final selection'][i]+' · '+step.count+' files'))
        if(i>last){
          panel.append(el('p','Waiting for reveal'))
        }else{
          const present=pair.filter(id=>step.proposals.includes(id))
          panel.append(el('h3',present.length+' / 2 sources'),el('p',pair.map(id=>'PEP '+id+(present.includes(id)?' kept':' missing')).join(' · ')),
            el('small',step.available+' / 41 documented links present'))
          if(step.queries){
            const list=el('ul','')
            for(const q of step.queries)list.append(el('li',q))
            panel.append(el('p','Savant searched next for'),list)
          }else{
            const link=trial.link
            panel.append(el('p','Savant returned'),source(link.replacement,link.line),' → ',source(link.previous),
              el('p',link.line?'Exact header match':'No matching header'))
            if(link.replacement===12&&link.previous===9)
              panel.append(el('small','Checked after scoring · '),source(9,12),el('p','The older template explicitly names its replacement in the withdrawal note.'))
            if(link.replacement===567&&link.previous===550)
              panel.append(el('small','Checked after scoring · '),source(550,29),el('p','The withdrawn proposal names PEP 567 as its successor. The newer design limits the scope to asynchronous tasks.'))
            if(link.replacement===604&&link.previous===645)
              panel.append(el('small','Checked after scoring · '),source(645,19),el('p','The withdrawal cites an existing alternative. PEP 604 predates PEP 645.'))
          }
        }
        grid.append(panel)
      }
      const result=get('agent-result')
      if(last<2)result.textContent='Step '+(last+1)+' of 3. The selected pair stays hidden from the model.'
      else if(!pair.every(id=>trial.trace[2].proposals.includes(id)))result.textContent='At least one ID was absent. The model could not return this pair from these 90 proposals.'
      else result.textContent=pair[0]===trial.link.replacement&&pair[1]===trial.link.previous?
        'The searches recovered both sources and Savant chose this pair.':
        'Both sources reached the model. It chose a different pair.'
      next.textContent=['Reveal 61 files','Reveal final answer','Compare all orders'][last]
      get('agent-reset').disabled=last===0
    }
    next.onclick=()=>{
      if(last<2){last++;showSearch()}
      else{
        get('agent-score').open=true
        get('agent-score').scrollIntoView({block:'start'})
        get('agent-score').querySelector('summary').focus({preventScroll:true})
      }
    }
    menu.onchange=order.onchange=get('agent-reset').onclick=()=>{
      last=0
      get('agent-score').open=false
      showSearch()
    }
    get('agent-more').onclick=()=>{
      get('lineage').open=true
      get('lineage').querySelector('summary').focus({preventScroll:true})
      get('lineage').scrollIntoView()
    }
    showSearch()
    for(const [name,runs] of [
      ['729 · 1,000 characters',rows.filter(r=>r.method==='all')],
      ['729 · 450 characters',rows.filter(r=>r.method==='short')],
      ['90 · Fixed BM25',rows.filter(r=>r.method==='bm25')],
      ['90 · Adaptive BM25',trials]
    ]){
      const panel=el('article','')
      const good=runs.filter(r=>r.hits)
      const unique=new Set(good.map(r=>{
        const link=r.link??r.links[0]
        return link.replacement+'/'+link.previous
      }))
      panel.append(el('small',name),el('h3',good.length+' / '+runs.length+' header matches'),
        el('p',unique.size+' distinct matches'),el('p',runs.reduce((n,r)=>n+r.input,0).toLocaleString('en-US')+' total input tokens'))
      get('agent-totals').append(panel)
    }
    const missed=[...targets.values()].filter(p=>trials.every(t=>![p.replacement,p.previous].every(id=>t.trace[2].proposals.includes(id))))
    get('agent-difference').textContent='Of the '+targets.size+' distinct header matches found when all proposals were available, '+missed.length+
      ' had at least one source missing in every adaptive selection.'
    const review=get('lineage-note')
    if(lineage.note){
      review.append(el('summary','Did the answer key miss a real replacement?'),
        el('p','Savant paired PEP 12 with PEP 9. The newer proposal has no Replaces header. The older one carries this withdrawal notice:'),
        el('blockquote',lineage.note),source(9,12),
        el('p','The full input also produced PEP 590 and PEP 580. The earlier design names the alternative in its rejection notice. That wording documents a decision, with no formal Replaces header.'),
        el('blockquote',lineage.rejection),source(580,15),
        el('p','We checked these passages after scoring. The model saw the wording with numbers masked. Neither pair earns header credit.'))
    }else review.hidden=true
    for(const [method,name] of Object.entries(names)){
      const trials=rows.filter(r=>r.method===method)
      const card=el('article','')
      const attempts=trials.filter(t=>t.status==='answered')
      const verified=attempts.filter(t=>t.hits)
      const unique=new Set(verified.map(t=>t.links[0].replacement+'/'+t.links[0].previous))
      card.append(el('small',name),
        el('h3',attempts.length?verified.length+' / '+attempts.length+' matched':'No scores'),
        el('p',unique.size+' distinct matches · '+trials[0].records+' proposals'),
        el('p',trials[0].available+' / '+labels.length+' links present'))
      for(const trial of trials){
        const p=el('p','Order '+trial.seed+' · ')
        if(trial.status==='answered'){
          const link=trial.links[0]
          p.append(source(link.replacement,link.line),' → ',source(link.previous),el('br',''),link.line?'Header match':'No matching header')
        }else p.append(trial.status==='length'?'Output limit':'Not run')
        if(trial.retained&&['all','short'].includes(method)){
          const [bm,tf]=trial.retained
          p.append(el('br',''),el('small','Sources kept · BM25 '+bm+'/2 · TF-IDF '+tf+'/2'))
        }
        if(trial.input)p.append(el('br',''),el('small',trial.input.toLocaleString('en-US')+' input tokens'))
        card.append(p)
        if(trial.hits){
          const link=trial.links[0]
          const jump=el('button','Trace '+link.replacement+' → '+link.previous)
          jump.onclick=()=>{
            chooser.value=String(labels.findIndex(l=>l.replacement===link.replacement&&l.previous===link.previous))
            drawRoute()
            chooser.focus()
            get('lineage-lead').scrollIntoView({block:'center'})
          }
          card.append(jump)
        }
      }
      get('lineage-metrics').append(card)
    }
  }
  const openCase=get('open-case')
  for(const [button,id] of [['compare-search','balanced'],['judge-case','open-case']]){
    get(button).onclick=()=>{
      const section=get(id)
      section.open=true
      section.querySelector('summary').focus({preventScroll:true})
      section.scrollIntoView()
    }
  }
  openCase.append(el('p','Savant read '+openLock.size+' release notes from fd and ripgrep without a topic hint. Attempt one omitted both criteria. Attempt two used the same sources with a revised prompt and a higher output limit. This is exploratory, not an unbiased success rate.'))
  openCase.append(el('h3',openStudy.proposal.claim))
  for(const [name,key] of [['Proposed mechanism','mechanism'],['Transfer limit','limit'],['Confirm','confirm'],['Falsify','reject']])
    openCase.append(el('b',name),el('p',openStudy.proposal[key]))
  const verdict=el('div','')
  verdict.id='peer-result'
  verdict.hidden=true
  const choices=el('div','')
  choices.id='vote'
  choices.append(el('p','Would you act on these quotations? Choose to reveal the independent review.'))
  for(const label of ['Act','Hold','Reject','Skip to review']){
    const button=el('button',label)
    button.onclick=()=>{
      for(const other of choices.querySelectorAll('button'))other.setAttribute('aria-pressed',String(other===button))
      verdict.hidden=false
      verdict.scrollIntoView({block:'nearest'})
    }
    choices.append(button)
  }
  const direct=openStudy.rows.filter(r=>r.relation==='supports').length
  verdict.append(el('h3',direct+' / '+openStudy.rows.length+' direct matches · hold for more evidence'),
    el('p',openStudy.reviewer.join(', ')+' received the claim, criteria and quotations without source names, the proposed mechanism or Savant’s conclusion about each passage.'))
  for(const row of openStudy.rows){
    const line=openStudy.lines[row.id-1]
    const [repo,tag]=line.tag.split('@')
    const block=el('details')
    const link=el('a',line.tag+' · '+line.id)
    link.href='https://github.com/'+repo+'/releases/tag/'+encodeURIComponent(tag)
    link.target='_blank'
    link.rel='noopener noreferrer'
    openCase.append(link,el('blockquote',line.quote))
    block.append(el('summary',line.tag+' · '+row.relation),el('p',row.reason))
    verdict.append(block)
  }
  const follow=el('details','')
  follow.id='follow-up'
  const github='https://github.com/sharkdp/fd/'
  const sourceLink=(name,path)=>{
    const link=el('a',name)
    link.href=github+path
    link.target='_blank'
    link.rel='noopener noreferrer'
    return link
  }
  follow.append(el('summary','What happened in the actual fix? Inspect the commit'),
    el('h3','Reject the shared-library explanation for fd #1209'),
    el('p','After the review, we checked one cited fix against Savant’s rejection criterion. This additional evidence was outside the original release notes.'),
    el('blockquote',proof.release.map(line=>line.trim()).join(' ')),
    sourceLink('Fix '+proof.commit.slice(0,8)+' · src/main.rs','commit/'+proof.commit),
    el('pre',proof.change.join('\n')),
    el('p','The fix changed when fd reads its global ignore file. The two Cargo.lock files are byte-for-byte identical.'))
  for(const [label,sha] of [['Before',proof.parent],['After',proof.commit]]){
    const p=el('p','')
    p.append(sourceLink(label+' · ignore '+proof.version,'blob/'+sha+'/Cargo.lock#L'+proof.line+'-L'+(proof.line+1)))
    follow.append(p)
  }
  follow.append(el('b','Keep the narrower question open'),
    el('p','This counterexample concerns local configuration. Other parsing fixes can still come from the shared library. Check each fix before assigning it upstream.'),
    el('code','bun blind-discovery.mjs --verify-public'))
  verdict.append(follow)
  openCase.append(choices,verdict)
  const locked=get('locked')
  locked.append(el('p',lock.rule),el('small','Inputs and expected positions frozen · '+lock.time))
  for(const result of scores){
    const group=el('details')
    group.append(el('summary',result.repo+' · '+result.hits+' / '+result.rows.length+' correct · '+result.absent+' absent'))
    for(const row of result.rows){
      const link=el('a',row.tag)
      link.href='https://github.com/'+result.repo+'/releases/tag/'+encodeURIComponent(row.tag)
      link.rel='noopener noreferrer'
      link.target='_blank'
      const note=el('blockquote','')
      note.append(link,el('p','Expected '+(row.expected||'absent')+' · returned '+(row.actual||'absent')),el('p',row.quote))
      group.append(note)
    }
    locked.append(group)
  }
  for(const study of integrity){
    const card=el('article','')
    const {repo,proposal,reviews}=study
    card.append(el('h3',repo),el('p',proposal.claim),el('p','Confirm · '+proposal.confirm),el('p','Falsify · '+proposal.falsify))
    function references(label,rows){
      const box=el('details','')
      box.append(el('summary',label+' · '+rows.length+' lines'))
      for(const row of rows){
        const source=el('a',row.tag+' · '+row.id)
        source.href='https://github.com/microsoft/'+repo+'/releases/tag/'+encodeURIComponent(row.tag)
        source.target='_blank'
        source.rel='noopener noreferrer'
        const block=el('blockquote',row.quote)
        block.append(el('br',''),source)
        box.append(block)
      }
      return box
    }
    card.append(references('Initial evidence',study.initial))
    const audit=study.audit
    card.append(el('h3','Local criterion check · '+audit.status),
      el('p',repo==='TypeScript'?'The rule specifies the next stable patch. '+audit.tag+' has no fixed-issues query for its own version. Later patches cannot substitute for it.':
      'Checked '+audit.count+' installer rows across ten tables for the SHA256 column and a 64-digit hexadecimal value. This checks the notes only.'),
      references('Criterion evidence',audit.lines))
    const agreed=reviews[0].verdict===reviews[1].verdict
    card.append(el('h3',agreed?'Both models · '+reviews[0].verdict:'Disagreement · review required'))
    for(const r of reviews){
      card.append(el('p',r.model+' · '+r.verdict+(r.reported!==r.verdict?' (reported '+r.reported+')':'')),el('p',r.reason))
      for(const key of ['support','against']){
        if(r[key].length)card.append(references(key,r.evidence.filter(e=>r[key].includes(e.id))))
      }
    }
    get('independent').append(card)
  }
  get('export').onclick=()=>{
    const a=el('a','')
    a.href=URL.createObjectURL(new Blob([JSON.stringify({lineage,shortlist,matched,alternatives,budgets,proof,openLock,openStudy,lock,scores,integrity,forward,placements,balanced,noisy,audit,runs,decisions,stories,blind,comparisons},null,2)],{type:'application/json'}))
    a.download='serendipity-replay.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  }
  draw()
  function openSection(){
    const id=location.hash.slice(1)
    if(id==='first-search'){
      if(!first.open)openFirst()
      return
    }
    if(first.open)first.close()
    if(!['deep','time','bodies','adaptive','lineage','joint-check'].includes(id))return
    get(id==='joint-check'?'public-review':id).open=true
    get(id).scrollIntoView()
  }
  addEventListener('hashchange',openSection)
  openSection()
}
const safe=value=>JSON.stringify(value).replaceAll('<','\\u003c')
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Discovery Atlas · Serendipity</title><style>
${tokens}
:root,:root[data-theme="light"]{color-scheme:light}
@media(prefers-color-scheme:dark){:root:not([data-theme]){color-scheme:dark}}
:root[data-theme="dark"]{color-scheme:dark}
*{box-sizing:border-box}
body{max-width:var(--width);margin:auto;padding:var(--gap);background:var(--paper);color:var(--ink);font:var(--font);overflow-wrap:anywhere}
nav,header,section{display:flex;flex-wrap:wrap;align-items:center;gap:var(--sm);margin-block:var(--gap)}
.lineage-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr));gap:var(--sm);margin-block:var(--gap)}
#lineage-metrics article{display:flex;flex-direction:column;align-items:flex-start;gap:var(--sm)}
#lineage-metrics :is(p,h3){margin:0}
#lineage-metrics button{min-height:var(--field-height)}
.lineage-grid meter,#lineage-limit,#lineage-pair{display:block;width:100%;margin-block:var(--sm);accent-color:var(--brand)}
#agent-pair{display:block;max-width:100%;margin-block:var(--sm)}
#agent-steps ul{padding-inline-start:var(--gap);color:var(--muted)}
#agent-steps li+li{margin-top:var(--tiny)}
#agent-next{background:var(--key);color:var(--on-key)}
#deep-file{min-width:0;flex:1 1 16rem}
#deep h3{font:var(--heading);margin-block:var(--sm)}
#deep a{color:var(--brand)}
#deep-maps small{display:block;margin-bottom:var(--sm)}
#deep-maps svg{display:block;margin:auto;max-width:16rem}
#time-picker{display:block;width:100%;margin-block:var(--sm)}
#time-reveal{background:var(--key);color:var(--on-key)}
#time h3{font:var(--heading);margin-block:var(--sm)}
header a,#time a,#bodies a{color:var(--brand)}
#body-grid article[data-active=true]{border-color:var(--brand)}
#bodies h3,#adaptive h3{font:var(--heading);margin-block:var(--sm)}
#adaptive button{min-height:var(--field-height)}
#adaptive article[data-active=true]{border-color:var(--brand)}
#adaptive a,#agent-result,#agent-difference,#lineage a,#lineage-change{color:var(--brand)}
#lineage article[data-active=true]{border-color:var(--brand)}
#lineage h3{margin-block:var(--sm);font:var(--heading)}
#lineage-limit{margin-inline:0}
#balanced>div{overflow:auto}#balanced table{width:100%;border-collapse:collapse}#balanced :is(th,td){text-align:left;white-space:nowrap;padding:var(--sm);border-bottom:var(--rule)}
header{justify-content:space-between;border-bottom:var(--rule);padding-bottom:var(--sm)}
button,select,article,details{border:var(--rule);background:var(--panel);color:var(--ink);border-radius:var(--rad);padding:var(--sm);font:inherit}
button,select,summary,label{cursor:pointer}
button[aria-pressed=true]{background:var(--key);color:var(--on-key)}
h1{font:var(--display);margin:0;text-wrap:balance}strong{font:var(--logo)}
small,label,header span{font:var(--meta);font-variant-numeric:tabular-nums;color:var(--brand)}
#first-search::backdrop{background:var(--paper)}
#first-search{background:var(--panel);color:var(--ink);width:min(100%,42rem);padding:var(--gap);border:var(--rule)}
#first-title{font:var(--heading)}
#first-result{padding:var(--sm);border:var(--rule);color:var(--brand)}
#first-input,#local-query{display:block;box-sizing:border-box;width:100%;background:var(--paper);color:var(--ink);border:var(--rule);font:inherit;padding:var(--sm)}
#pair-runs,#local-results,#budget-cards,#cards,#strategies,#verdicts,#sanity,#trial{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--col)),1fr));gap:var(--sm)}
blockquote{margin:0;color:var(--muted);padding-block:var(--sm)}
article[data-active=false]{border:var(--rule);color:var(--muted);background:var(--paper)}
article,select{min-width:0;max-width:100%}article details{padding:var(--sm)}svg{width:100%;font:var(--heading)}
details{margin-top:var(--gap)}#result{color:var(--brand)}input{accent-color:var(--brand)}
#follow-up pre{white-space:pre-wrap;overflow-wrap:anywhere}#vote button{margin:var(--sm)}#vote [aria-pressed=true]{color:var(--on-key);background:var(--key)}#open-case{overflow-wrap:anywhere}header{flex-wrap:wrap;gap:var(--sm)}
html{background:var(--canvas)}
body{background:transparent}

button,select{border-radius:var(--circle)}
#first-search{border-radius:var(--rad)}
#first-search::backdrop{background:var(--chrome);backdrop-filter:blur(var(--tiny))}
h1,strong{letter-spacing:-.035em}
@media(prefers-reduced-motion:no-preference){
  button{transition:background var(--fade),border-color var(--fade)}
  button:hover{border-color:var(--brand)}
  dialog[open]{animation:appear .24s ease-out}
  @keyframes appear{from{opacity:0;transform:translateY(var(--sm))}}
}

${benchmarkCSS}
header .explore {order:1;flex-basis:100%;justify-content:center}
#tabs {justify-content:center}
#question {text-align:center}
#cards > article {border-radius:var(--rad)}
@media(max-width:44rem) {
  header .explore {justify-content:flex-start}
  header .explore button {flex:auto}
  #tabs {gap:var(--tiny)}
}
</style></head><body>
<header><strong>Serendipity</strong><nav class="explore"><button id="try-first">Search before reveal</button><button id="compare-search">Compare search</button><button id="judge-case">Judge real evidence</button><a href="#deep">Follow the search</a><a href="#time">Revisit 2020</a></nav><button id="theme">Light / Dark</button><a hidden class="backLink" href="/benchmark">← All benchmarks</a></header>
<main><p id="first-result" hidden tabindex="-1"></p><small id="metrics"></small><nav id="tabs"></nav>
<h1 id="question"></h1>
<svg xmlns="http://www.w3.org/2000/svg" id="plot" viewBox="0 0 1000 155" role="img" aria-label="Source positions in input order"></svg>
<div id="cards"></div>
<p id="result" role="status"></p>
<p>Uncheck a source to test the chain locally. The recorded model answer stays fixed.</p>
<details><summary>Read the original Savant hypothesis in Japanese</summary><p id="claim" lang="ja"></p></details>
<section><label for="method">Compare retrieval</label><select id="method"></select><b id="count" role="status"></b></section>
<p>Query · <span id="query" lang="ja"></span>. Choose the known problem or a general discovery instruction for a local top-eight search. Savant received the collection without this query. English summaries are editorial. Search can recover the same passages.</p>
<section><label for="hint">Query information</label><select id="hint"><option value="known">Known problem</option><option value="blind">No topic supplied</option></select></section>
<details id="local-lab"><summary>Try your own search across 17,550 records</summary>
<p>Search the reconstructed synthetic archive on this device. Japanese characters and Latin words are matched without translation. Ties follow archive order. Ranks measure access to the cited passages, not whether a model connects them.</p>
<form id="local-form"><label for="local-query">Search terms</label>
<input id="local-query" type="search" maxlength="160" required>
<section><label for="local-engine">Method</label><select id="local-engine"><option value="bm25">BM25</option><option value="keyword">Keyword</option><option value="tfidf">TF-IDF</option></select>
<label for="local-cap">Keep up to</label><select id="local-cap"><option>8</option><option>48</option><option>128</option><option>1024</option><option>17550</option></select>
<button type="submit">Search locally</button></section>
<section><button type="button" id="local-reset">Problem only</button><button type="button" id="local-expand">Add “offline playback” (post hoc)</button><button type="button" id="local-hints">Add terms from the answer</button></section></form>
<p id="local-count" role="status"></p><div id="local-results"></div></details>
<details id="deep"><summary>Search replay · How much does knowing the topic help?</summary>
<small>729 Python proposals · Six recorded Savant calls</small>
<h2>What would you search for before you knew the answer?</h2>
<p>With 2,880,593 tokens at once, Savant spotted a change in how scripts declare dependencies. It cited the wrong file for one phrase. <a href="#bodies">Trace the local correction</a> from PEP 640 to PEP 723.</p>
<p>Give the same model two chances to search before it answers. Watch what happens when we give the search planner one extra sentence.</p>
<section id="deep-mode" aria-label="Recorded search condition"><button>No topic given</button><button>Supply the topic</button></section>
<article id="deep-answer" aria-live="polite"></article>
<section><label for="deep-file">Trace any proposal</label><select id="deep-file"></select></section>
<p>Each square is a proposal. Bright squares reached that call. Rings mark PEP 722 and 723. The cross marks your selection.</p>
<div id="deep-maps" class="lineage-grid"></div>
<details><summary>What the two searches can tell us</summary>
<p>The first call saw up to 240 characters from every processed body, in the same order as the full run. Twice, Savant chose four files for closer reading and wrote two BM25 queries. Each query searched all 729 texts for up to 12 matches. The last call saw the selected text with the same question as the full run. It received no search history or hint.</p>
<p>We chose the topic after seeing the full answer. The task allowed any pair. A different discovery can also be correct. We scored the direction against hidden Replaces headers, then checked dates separately. The phrase counts track the two specific passages from the full answer. Other passages may express the same idea.</p>
<p>In the pilot, the hinted planner returned four IDs outside its input. We stopped that arm. The other answer reversed the chronology of PEPs 645 and 604. For both replays above we reused the opening selections and limited second-round IDs to the available records. The pilot answers are excluded from the displayed totals.</p>
<p>One completed run per condition under the revised rule. A different question, order or search strategy may change the outcome. Times sum the recorded model calls and exclude local retrieval.</p>
</details></details>
<details id="time"><summary>Time Machine · Which shelved ideas came back?</summary>
<small>December 2020 · Python design archive</small>
<h2>Which idea would you give a second chance?</h2>
<p>Python had 163 rejected, withdrawn or deferred proposals on the standards track. Savant picked three to revisit using only documents in the 2020 snapshot. Read the reasons, then open the later record.</p>
<label for="time-picker">Your pick (optional)</label>
<select id="time-picker"><option value="">Browse the 163 proposals</option></select>
<p id="time-own"></p>
<section id="time-buttons" aria-label="Compare saved selections"></section>
<small id="time-cost"></small>
<div id="time-proposals" class="lineage-grid"></div>
<button id="time-reveal">Reveal what happened next →</button>
<article id="time-result" tabindex="-1" hidden></article>
<details><summary>How we separated past and future</summary>
<p>Each call saw the same eligible proposals. The archive run used the processed bodies of 412 standards proposals. The openings run kept the first paragraphs. BM25 selected passages about unresolved needs and obstacles from eligible proposals only. The model received anonymous IDs, status and numbered passages. We stripped headers, URLs and lines with @, then masked digits. The titles and source links were added locally.</p>
<p>The later archive was read separately for scoring. We knew the outcomes when designing this retrospective exercise. The saved input hashes let you check what each request contained. They cannot rule out knowledge from model training.</p>
</details></details>
<details id="bodies"><summary>Public archive · What survives when we shorten 729 proposals?</summary>
<h2>Two real quotes. One wrong source.</h2>
<p>In 2,880,593 tokens, Savant found a change in how Python scripts describe dependencies. It attached one quotation to the wrong file. Serendipity traced the exact words to a single source. None of the three smaller inputs contained either phrase from that pair.</p>
<p><a href="#deep">See what happened when Savant could search twice before answering.</a></p>
<p>Savant chose its own pair each time. Pick an answer to compare the evidence across inputs.</p>
<section id="body-choices" aria-label="Recorded answers"></section>
<div id="body-evidence" aria-live="polite"></div>
<div id="body-grid" class="lineage-grid"></div>
<p>The 41 pairs come from formal Replaces headers. File counts ignore whether the relevant text survived. Missing a phrase leaves open the possibility of finding equivalent evidence elsewhere. Keeping it does not mean the model used it. A header confirms a replacement relationship only. Check the explanation against the linked originals.</p>
<details><summary>How the comparison works</summary>
<p>All four requests use the same document order, with headers removed, numbers masked, URLs and lines containing @ stripped and whitespace collapsed. Positions count characters in the processed body. Quote links open the first matching line in the pinned archive. We added the local ID check after inspecting the first answer. It uses only the text supplied to that request.</p>
<p>One input keeps all bodies. Another keeps the first 450 characters per proposal. BM25 searches the bodies for general replacement terms and keeps one passage per file for 270 files. The neighbor variant alternates a matching passage with a passage from a related file until it has 270. Each passage spans up to 1,200 characters.</p>
<p>One answer per method, in one order. The two phrases were selected by the model after it saw the input. This is a retrospective check of evidence availability. The task did not name a target or test the recall of all possible pairs.</p>
</details></details>
<details id="adaptive"><summary>Public test · Can Savant recover the same clues with two more searches?</summary>
<h2>What gets left out of 90 proposals?</h2>
<p>We asked Savant to identify one proposal that replaced another. It chose the topic. One approach kept the openings of all 729 Python proposals. Another started with 32 results and let Savant search twice more before it answered.</p>
<label for="agent-pair">Trace a verified pair found with all proposals available</label>
<select id="agent-pair"></select>
<article id="agent-target"></article>
<section><label for="agent-order">Recorded input order</label><select id="agent-order"></select>
<button id="agent-next">Reveal next step</button><button id="agent-reset">Start over</button></section>
<div id="agent-steps" class="lineage-grid"></div>
<p id="agent-result" role="status"></p>
<details id="agent-score"><summary>Compare all three orders and both 90-file methods</summary>
<div class="lineage-grid" id="agent-totals"></div>
<p id="agent-difference"></p>
<p><b>What the headers miss.</b> Two of the adaptive answers are explicit replacements in withdrawal notes. The third identifies an alternative that already existed. We checked the notes after scoring. The original scores above count only Replaces headers.</p>
<p>Both 90-file methods start with the same 32 matches for general replacement terms. Fixed BM25 uses each opening to retrieve two neighbors. Adaptive BM25 runs three model-written queries per round and takes 29 new files in rotation. The final prompt is identical. Input totals include both planning calls for the adaptive runs.</p>
<p>The selected pair is a retrospective check. Savant never received this target. A missing file rules out returning its ID. A retained file may lack the crucial sentence. One scored answer per order cannot measure every discovery. Each order rearranges the same archive.</p>
<button id="agent-more">Inspect the header checks and other inputs</button>
</details></details>
<details id="runs" open><summary>Can a shorter workflow match the discovery?</summary>
<p>Each chain requires all three reference lines in the same proposal. A match measures grouping, not the quality of the idea.</p>
<section><label for="scale">Recorded runs</label><select id="scale"></select></section>
<p id="lesson"></p><div id="strategies" aria-live="polite"></div>
<p>One synthetic collection per size. At 17,550 records the split calls ran sequentially. At 5,400 they ran in parallel before merging. Timing includes cache and scheduling effects. Illustrative USD per million tokens · 0.10 input, 0.01 cached, 0.50 output. Actual bills may differ.</p></details>
<details open id="noise"><summary>Harder case · 5,400 records with unique administrative notes</summary>
<p>Every record now has an extra line, including the distractors. Savant received the same open-ended task. Compare the original Japanese answers and check which facts were grouped together.</p>
<div id="trial"></div>
<div id="budget-panel" hidden>
<h2>How much can you discard?</h2>
<p>Savant ranked three records from each of three partitions. Start with the highest ranks, then swap records below to test a different selection. This offline simulation measures availability. Only the three-record setting was sent for synthesis.</p>
<section><label for="keep-count">Keep per partition</label><select id="keep-count"><option value="1">First only</option><option value="2" selected>Two per partition</option><option value="3">All three</option></select><strong id="survival" aria-live="polite"></strong></section>
<div id="budget-cards"></div>
<div id="swap-panel">
<h3>Can six records do better?</h3>
<p id="distribution"></p>
<section id="swap-controls"></section><p id="swap-result"></p>
<section><button id="best-six">Show a best possible selection</button><button id="rank-six">Restore Savant’s ranking</button></section>
</div></div>
<p>Single trial. Calls within this follow-up are sequential. Cache usage and scheduling affect elapsed time and estimated cost. Compare coverage before comparing speed.</p></details>
<details id="lineage"><summary>729 real Python proposals · Can a second search rescue a missed connection?</summary>
<h2>Where did this design come from?</h2>
<p>PEP 443 replaced three earlier proposals. One ranks first in a direct search. Another ranks 452nd. Try following the first two results, then change the cutoff to see which other connections drop out.</p>
<label for="lineage-pair">Choose a documented link · newer → earlier</label>
<select id="lineage-pair"></select>
<p id="lineage-lead"></p>
<label for="lineage-limit">Files kept per query · <output id="lineage-k" for="lineage-limit"></output></label>
<input id="lineage-limit" type="range" min="1" max="728" value="32">
<section id="lineage-jumps"></section>
<div id="lineage-card" class="lineage-grid"></div>
<p role="status" id="lineage-change"></p>
<details><summary>How these ranks were calculated</summary>
<p>Each of 35 known replacement proposals supplies its opening as a BM25 query. We check the ranks of its predecessors against 41 links from the original Replaces headers. The two follow-up queries use the first two matches. We keep both, then take one new file at a time from each follow-up and the original ranking, skipping duplicates. Both methods use the same file cutoff. No model makes these selections.</p>
<p>We chose the opening example after examining the ranks. The arrows show the search path. Only the original headers document a replacement.</p></details>
<h2>What if you have no starting proposal?</h2>
<p>In a separate test we asked Savant for one direct replacement pair. No topic or target IDs were supplied. We stripped the headers, masked numbers and shuffled the proposals. Each order uses the same records with different positions.</p>
<p>Scores count exact header matches among completed answers. Use any Trace button to try that link with a known starting point above.</p>
<details id="lineage-note"></details>
<div id="lineage-metrics" class="lineage-grid"></div>
<details><summary>What the model saw and how to read the results</summary>
<p>We used up to 1,000 characters from each opening, or 450 for the short condition. BM25 starts with general replacement terms, then searches with each of 32 hits. TF-IDF selects related proposals by cosine similarity. A link is present when both proposals reach the input. The excerpt may omit the relevant information.</p>
<p>A match requires the direction named in the original header. An unlisted link could still be useful. The archive is public and may be familiar to the model. A prior request for up to ten pairs reached its output limit. Unanswered requests receive no score.</p></details>
</details>
<details id="balanced"><summary>Shuffled records · Savant and nine local search methods</summary>
<p>Each of the nine clues shares its line count, character count and byte length with 599 other records. Switch the seed to move the clues among 5,400 records. Repetitive wording can still give clues away. Savant received the full archive without a topic hint. The table measures which lines survived selection, not the quality of a generated answer.</p>
<label>Record placement <select id="order"></select></label><p>Same Savant task, different inputs. A local filter looks for records with unusual three-character sequences, without a topic or answer key. Both routes run the model. Times exclude local filtering.</p>
<p id="pair-summary" role="status"></p><div id="pair-runs" aria-live="polite"><article id="placementRun"></article><article id="shortlist-run"></article></div>
<p>These are three arrangements of the same nine clues. Repetitive templates make the clues stand out. The filter was developed after inspecting this archive.</p>
<p>Each triplet counts retained lines for the library, theatre and museum, respectively. A complete group needs all three lines. Open search uses one top eight across all topics, so nine distinct citations cannot all survive. Guided search gets a separate top eight per topic.</p>
<div><table><thead><tr><th>Method</th><th>Open</th><th>Complete</th><th>Guided</th><th>Complete</th></tr></thead><tbody id="retention"></tbody></table></div></details>
<details><summary>Can a simple filter recover every clue?</summary><p>Keep lines found in at most 10% of records after masking standalone numbers. The original ledger makes the clues unusually easy to isolate. A second local test adds one distinct administrative note to every record without moving the clues.</p><div id="sanity"></div><p>First nine uses input order without ranking. These counts only measure what remains available. No model ran on the modified collection.</p></details>
<details id="counter" open><summary>Second Chances · Can Birch restart Saturday rentals?</summary>
<p>Staffing once prevented weekend returns. A new cabinet passed its test. Change the records and compare the saved decisions. The permission scenario also changes the order and adds a similar cabinet.</p>
<section><label for="variant">Evidence</label><select id="variant"></select><small id="hash"></small></section>
<div id="verdicts" aria-live="polite"></div>
<p>All cases are synthetic. Savant used the API. Peer models ran through CLIs. Only rows with the same task and corpus hash appear together.</p></details>
<details id="open-case"><summary>Blind discovery · One hypothesis across two projects</summary></details>
<details id="locked"><summary>Frozen benchmark · 20 public releases</summary><p>First matching line in each release body. This tests citation location only. A local exact search can solve this task.</p></details>
<details id="independent"><summary>Independent model check · PowerToys and TypeScript</summary>
<p>For each project, Savant used 30 releases to define a claim and two criteria. Two models then saw the same ten later records and criteria without each other’s answers. Click a line to inspect the release. Line numbers refer to the archived release body.</p>
<p>Inconsistent means the reported verdict conflicts with the directions of the cited evidence. Exact locations establish provenance only. Two retrospective cases cannot establish general accuracy.</p></details>
<details id="public-review"><summary>Public case · Does a pattern in 80 PowerToys releases recur in the next 20?</summary>
<p>Savant identified a recurring theme, but gave no specific future event or threshold. This retrospective check cannot establish forecast accuracy. The later records were excluded from the first request, but may have appeared in training.</p>
<h3>80 releases · 129,588 input tokens</h3><article id="prediction"></article>
<article id="joint-check"></article>
<section><h3>Would the 12-record shortcut work here?</h3>
<p>The same local filter that kept all nine synthetic clues ranked these 80 releases by unusual wording. Move the cutoff to see which quoted sources survive. The slider measures coverage of the original citations. The separate run below used the top 12 in chronological order.</p>
<label for="release-limit">Keep the top releases</label>
<input type="range" id="release-limit" min="1" max="80" value="12">
<output id="release-count" for="release-limit"></output><ul id="release-ranks"></ul></section>
<details id="reduced-case"><summary>Same question, 12 releases · 27,362 input tokens</summary>
<p>With fewer records Savant picked up a different pattern. All three quotes match. The third describes a new setting, so treating every example as a fix deserves scrutiny.</p>
<article id="reduced-power"></article>
<p>Neither run specified a measurable future event. One run per input cannot separate selection effects from model variation. The assessment below concerns only the original context-menu claim.</p></details>
<details><summary>Read the 20 later releases on GitHub</summary><ol id="later"></ol></details>
<p>Does later evidence address registration itself, or just menu appearance and performance? Inspect the original releases before comparing judgments.</p>
<section><label for="judge">Your assessment</label><select id="judge"><option value="">Choose a verdict</option><option>Supports</option><option>Mixed</option><option>Contradicts</option><option>Unresolved</option></select>
<button id="reveal" disabled>Compare with Savant</button></section>
<p>Your choice stays in this tab until reload. The second call used the same model. No independent review is claimed.</p>
<div id="resolution" aria-live="polite"></div></details>
<details id="sample-guide"><summary>Try the app without a key · Can a ferry restart library lending?</summary>
<p>Run <code>bun app.mjs</code> in the project folder. At the printed address, open <code>/?demo=chances</code>. This scripted example uses three fictional notes.</p>
<p id="sample-link" hidden><a href="/?demo=chances" target="_blank" rel="noopener">Open the ferry example in a new tab</a></p>
<p>Run the example and open <strong>Context dependency · input coverage</strong>. Check <strong>offline</strong> locally. Now try <strong>offline ferry</strong>. Which missing constraint changes the decision?</p></details>
<section><button id="export">Download replay data</button></section>
<details id="comparison"><summary>Public benchmarks · 534 records across three archives</summary><p>Target documents retained in up to eight results. This measures input coverage only. Expand a query for the returned IDs.</p></details>
</main>
<dialog id="first-search" aria-labelledby="first-title">
<small>17,550 SYNTHETIC RECORDS · OFFLINE</small>
<h1 id="first-title">What would you search for?</h1>
<form id="first-form">
<section><label for="first-case">Problem</label><select id="first-case"><option value="2">Theatre</option><option value="0">Library</option><option value="1">Museum</option></select></section>
<p id="first-problem"></p><blockquote id="first-source" lang="ja"></blockquote>
<label for="first-input">Your BM25 query</label>
<input id="first-input" required maxlength="160" type="search" autocomplete="off" lang="ja">
<p>Edit the Japanese terms or keep the suggested query. Search matches individual Japanese characters and Latin words without translation. Compare the top eight with Savant’s recorded sources. Your query stays in this tab.</p>
<section><button type="submit">Search and reveal</button><button type="button" id="skip-first">Skip to Atlas</button></section>
</form></dialog>
<script>const groups=${safe(referenceGroups)},fixture=${fixture.toString()},lexicalSearch=${lexicalSearch.toString()};(${play.toString()})(${safe(data)},${safe(comparisons)})</script></body></html>`
await Bun.write(import.meta.dir+'/docs/discovery-atlas.html',html)
