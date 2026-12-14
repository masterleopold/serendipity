import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {replaySearch,proposalNames} from './deep-search.mjs'
import {designRequest,recordedBodies} from './body-study.mjs'
import {excerpt} from './lineage-study.mjs'
import {neighbors} from './open-lineage.mjs'
import {replayBreadth,breadthSummary} from './breadth-study.mjs'
import {replayFusion} from './fusion-study.mjs'
import {replayResolution} from './resolve-study.mjs'
import {replayObjections} from './objection-study.mjs'
import {replayDebate} from './counter-study.mjs'
import {replaySemantic} from './semantic-study.mjs'
import {replayHops} from './hop-study.mjs'
import {replayChanges} from './double-study.mjs'
import {replayLifecycle} from './lifecycle-study.mjs'
import {switchReport,replayClause} from './switch-study.mjs'
import {replaySplit} from './chain-study.mjs'
import {fingerprint} from './dispatch-study.mjs'
const [dir,mode]=process.argv.slice(2)
if (!dir || mode && mode!=='--verify') throw Error('Usage: bun before-the-question.mjs PATH [--verify]')
const {lock}=await Bun.file('docs/open-lineage.json').json()
const {pool,revision,labels}=lock
const saved=await Bun.file('docs/body-study.json').json()
const full=recordedBodies()[0],searches=replaySearch(),titles=proposalNames()
const read=pep=>readFileSync(dir+'/pep-'+String(pep).padStart(4,'0')+'.rst','utf8').replaceAll('\r\n','\n')
const all=lock.requests[0].ids.map(id=>({id,text:excerpt(read(pool[id-1]),Infinity).text}))
assert.equal(fingerprint(designRequest(all)),saved.plan[0].digest)
const ids=all.map(x=>pool[x.id-1])
for(const {replacement,previous,line} of labels){
  const header=read(replacement).split('\n')[line-1]
  assert(/^Replaces:/.test(header)&&header.split(':')[1].split(',').map(Number).includes(previous))
  assert(ids.includes(previous)&&ids.includes(replacement))
}
function coverage(files,pairs){
  const kept=new Set(files)
  return pairs.filter(p=>kept.has(p.previous)&&kept.has(p.replacement))
}
for(const arm of searches){
  assert.deepEqual(arm.rounds[0].files,ids)
  console.log(arm.mode,arm.rounds.map(x=>coverage(x.files,labels).length))
}
function terms(text){return text.toLowerCase().match(/[a-z]{2,}/g)||[]}
function key(word){
  let h=2166136261
  for(let i=0;i<word.length;i++) h=Math.imul(h^word.charCodeAt(i),16777619)
  return (h>>>0).toString(36)+'-'+word.length
}
const postings={},dictionary=new Map()
const sizes=all.map(({text},i)=>{
  const words=terms(text),freq=new Map()
  for(const t of words)freq.set(t,1+(freq.get(t)||0))
  for(const [word,n] of freq){
    const h=key(word)
    if(dictionary.has(h)) assert.equal(word,dictionary.get(h))
    dictionary.set(h,word)
    ;(postings[h]??=[]).push(i,n)
  }
  return words.length
})
const index={ids,sizes,postings}
function rank({ids,sizes,postings},query){
  const avg=sizes.reduce((a,b)=>a+b,0)/ids.length
  const scores=ids.map(()=>0)
  for(const word of new Set(terms(query))){
    const hits=postings[key(word)]
    if(!hits)continue
    const df=hits.length/2,idf=Math.log(1+(ids.length-df+0.5)/(df+0.5))
    for(let j=0;j<hits.length;j+=2){
      const i=hits[j],tf=hits[j+1]
      scores[i]+=idf*tf*2.2/(tf+1.2*(0.25+0.75*sizes[i]/avg))
    }
  }
  return scores.map((s,i)=>({s,id:ids[i]})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s).map(x=>x.id)
}
const breadth=replayBreadth()
const [whole,short,cues]=breadthSummary(breadth)
const shorter=new Set([...short.distinct,...cues.distinct])
assert.deepEqual([whole.matches,short.matches,cues.matches,shorter.size],[3,9,5,5])
assert.deepEqual(whole.distinct.filter(p=>!shorter.has(p)),['554 → 734','386 → 440'])
const titleHits=labels.filter(p=>coverage(rank(index,titles[p.replacement]).slice(0,8),[p]).length)
assert.equal(titleHits.length,23)
assert.equal(titles[554],titles[734])
assert.deepEqual([554,734].map(id=>rank(index,titles[734]).indexOf(id)+1),[2,3])
assert(breadth.find(r=>r.method==='full'&&r.seed===43).picks.some(p=>p.previous===554&&p.replacement===734&&p.state==='matched'))
assert(read(554).split('\n')[127].includes('create_channel()'))
assert(read(734).split('\n')[468].includes('create_queue(maxsize=0)'))
const semantic={ranking:(await Bun.file('docs/semantic.json').json()).plan.ranking,rows:replaySemantic()}
const hops=replayHops()
const changes=replayChanges()
const lifecycle=replayLifecycle()
const resolution=replayResolution()
const fusion=replayFusion()
const rematch=replayObjections()
const counter=replayDebate()
assert.deepEqual([counter.rows[11].target,counter.rows[11].short.id,counter.rows[11].full.id,counter.rows[11].rank],[1760,1912,1760,776])
const clause=replayClause(dir)
assert.equal(clause.failed.length,1)
assert.equal(clause.failed[0].answers[0].match,false)
assert.equal(clause.rows.length,6)
assert(clause.rows.every(r=>r.answers.length===3&&r.answers.every(a=>a.match)))
const decision=switchReport(dir)
assert.deepEqual(decision.pair.map(p=>p.position),[99,680])
assert.deepEqual(decision.selections.map(r=>r.matches),[1,1,2])
assert.deepEqual(decision.calls.map(c=>c.answers.map(a=>a.value+(a.direct===false?'?':'')).join(' ')),
  ['no yes no','no unknown unknown','unknown yes no','no yes? unknown'])
for(const row of decision.selections){
  for(const p of row.picks)if(p.state==='matched')assert(shorter.has(p.previous+' → '+p.replacement))
}
assert.deepEqual([decision.calls[3],decision.calls[0]].map(c=>[c.answers[1].start,c.answers[1].end]),[[138,152],[187,195]])
assert.deepEqual(lifecycle.corrections.map(c=>c.evidence[2].version),['5.0','5.1'])
assert.equal(coverage(decision.order.slice(0,96),labels).length,13)
assert.deepEqual([386,440,554,734].map(id=>decision.order.indexOf(id)+1),[295,114,82,83])
assert.deepEqual([386,440].map(id=>rank(index,titles[440]).indexOf(id)+1),[3,2])
const positions=q=>[722,723].map(id=>rank(index,q).indexOf(id)+1)
assert.deepEqual(positions('replaces proposal'),[103,197])
assert.deepEqual(positions('script dependencies'),[1,2])
assert.deepEqual(searches.map(s=>s.rounds.map(r=>coverage(r.files,labels).length)),[[41,0,0],[41,4,1]])
const split=replaySplit()
const order=[...neighbors(all.map(n=>({...n,text:n.text.slice(0,1000)})),all.length)].map(i=>pool[i-1])
assert.equal(order.length,729)
assert.deepEqual([386,440].map(id=>order.indexOf(id)+1),[270,545])
assert([554,734].every(id=>!order.slice(0,96).includes(id)))
const selectedIds=(await Bun.file('docs/chain-study.json').json()).plan.requests[2].ids
assert.deepEqual(ids.filter(id=>order.slice(0,96).includes(id)),selectedIds.map(id=>pool[id-1]))
assert.equal(coverage(order.slice(0,96),labels).length,10)
const recorded=split.runs[0]
assert(recorded.score.grounded)
assert.deepEqual(recorded.score.ids,[241,314,345,566])
const proof=[
  [60,61,'Version 1.0 was the only allowed value.'],
  [62,63,'Both 1.0 and 1.1 became valid.'],
  [518,518,'The author’s email became optional.'],
  [151,151,'Two fields appeared for descriptions and optional features.']
]
const chain=recorded.score.ids.map((id,i)=>{
  const raw=read(id)
  const lines=raw.split('\n')
  const [start,end,note]=proof[i]
  const header=recorded.score.lines[i-1]||0
  const slot='abcd'[i]
  const quote=recorded.check.answer['q'+slot]
  const span=recorded.score.spans[i]
  const position=ids.indexOf(id)+1
  assert.equal(all[position-1].id,recorded.selection.answer[slot])
  assert.equal(all[position-1].text.indexOf(quote),span.at)
  if(header)assert.equal(lines[header-1],'Replaces: '+recorded.score.ids[i-1])
  return {id,position,note,header,start,end,quote,line:span.line,
    year:raw.match(/^Created:.*?(\d{4})\s*$/m)[1],
    original:lines.slice(start-1,end).join(' ').replaceAll('``','').trim(),
    change:i?recorded.check.answer['ab bc cd'.split(' ')[i-1]]:''}
})
const authorRule=read(314).split('\n').slice(186,189).join(' ').split("It's ")[1].split('  A catalog')[0]
assert(authorRule.startsWith('not optional'))
const unseen=labels.filter(p=>!coverage(order.slice(0,96),[p]).length)
  .sort((a,b)=>Math.max(order.indexOf(a.previous),order.indexOf(a.replacement))-Math.max(order.indexOf(b.previous),order.indexOf(b.replacement)))[0]
assert.deepEqual([unseen.previous,unseen.replacement,order.indexOf(354)+1,order.indexOf(435)+1],[354,435,117,116])
assert.equal(recorded.selection.usage.input,2880599)
assert.equal(split.runs[2].selection.usage.input+split.runs[2].check.usage.input,74933)
const comparisons=split.runs.map(row=>{
  const selected='abcd'.split('').map(k=>pool[row.selection.answer?.[k]-1])
  return {selected,input:row.selection.usage.input+(row.check?.usage.input||0),
    stage:row.selection.status==='length'?'Selection limit':row.check?.status==='length'?'Quote limit':!row.check?'No valid selection':'',
    links:row.score?.lines.filter(Boolean).length,quotes:row.score?.spans.filter(Boolean).length}
})
function play({index,labels,full,searches,titles,revision,chain,comparisons,order,breadth,decision,lifecycle,counter,rematch,resolution,changes,hops,semantic,clause,fusion}){
  const $=id=>document.getElementById(id)
  const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
  const fmt=n=>n.toLocaleString('en-US')
  if(location.pathname==='/challenge') $('next').hidden=false
  const target=[full.link.previous,full.link.replacement]
  const pairName=p=>'PEP '+p.previous+' → '+p.replacement
  function link(id,line){
    const a=make('a','PEP '+id+' · '+titles[id]+' ↗')
    a.href='https://github.com/python/peps/blob/'+revision+'/peps/pep-'+String(id).padStart(4,'0')+'.rst#L'+line
    a.target='_blank'
    a.rel='noreferrer noopener'
    return a
  }
  $('theme').onclick=()=>{
    const root=document.documentElement
    root.dataset.theme=(root.dataset.theme|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark'?'light':'dark'
  }
  const budget=$('budget'), pair=$('pair')
  const selection=()=>$('selector').value==='body'?decision.order:order
  const rankOf=id=>selection().indexOf(id)+1
  const threshold=p=>Math.max(rankOf(p.previous),rankOf(p.replacement))
  const pairs=labels.slice().sort((a,b)=>threshold(a)-threshold(b))
  const grid=$('links')
  for(const [i,p] of pairs.entries()){
    const text=pairName(p)
    const tile=make('button','')
    tile.setAttribute('aria-label',text)
    tile.title=text
    tile.onclick=()=>{pair.value=String(i);drawBudget()}
    grid.append(tile)
    pair.add(new Option(text,i))
  }
  function drawBudget(){
    const n=Number(budget.value)
    const chosen=pairs[Number(pair.value)]
    const kept=coverage(selection().slice(0,n),pairs).length
    $('files').textContent=fmt(n)+' / 729'
    $('linkCount').textContent=kept+' / 41 pairs remain'
    $('retention').textContent=n===96?'Recorded selection':'Local preview'
    for (const [i,p] of pairs.entries()){
      const tile=grid.children[i]
      tile.classList.toggle('primary',threshold(p)<=n)
      tile.setAttribute('aria-pressed',String(p===chosen))
      tile.title=pairName(p)+(threshold(p)<=n?' · retained':' · missing')
      tile.setAttribute('aria-label',tile.title)
    }
    $('pairProof').replaceChildren()
    const byTitle=rank(index,titles[chosen.replacement])
    $('afterTitle').textContent='Query after the reveal · '+titles[chosen.replacement]
    const observed=[...breadth,...decision.selections].filter(r=>r.picks.some(p=>p.state==='matched'&&p.previous===chosen.previous&&p.replacement===chosen.replacement))
    $('seenPair').textContent=observed.length ? 'Matched in the five-pair test · '+observed.map(r=>methods[r.method]+' ('+r.seed+')').join(' / ') : 'No match in the recorded five-pair answers.'
    for (const id of [chosen.previous,chosen.replacement]) {
      const row=make('article','')
      const position=rankOf(id)
      const label=make('strong','#'+position+(position<=n?' · in view':' · excluded'))
      label.className=position<=n?'meta':'lost'
      row.append(label,link(id,id===chosen.previous?2:chosen.line))
      row.append(make('small','BM25 with the new title · '+rankText(id,byTitle)))
      $('pairProof').append(row)
    }
    $('need').textContent=threshold(chosen)<=n?'Both files are in view.':'This pair needs at least '+threshold(chosen)+' files in this order.'
    $('includePair').disabled=threshold(chosen)<=n
  }
  $('selector').onchange=budget.oninput=pair.onchange=drawBudget
  $('includePair').onclick=()=>{budget.value=String(threshold(pairs[Number(pair.value)])); drawBudget()}
  $('maxBudget').onclick=()=>{budget.value='729';drawBudget()}
  $('originalBudget').onclick=()=>{
    $('selector').value='opening'
    budget.value='96'
    pair.value=String(pairs.findIndex(p=>threshold(p)>96))
    drawBudget()
  }
  const methods={full:'Full bodies',neighbors:'96 similar openings',cues:'729 cue excerpts',body:'96 by body similarity'}
  $('originalBudget').click()
  const trials=$('trials')
  const selectedOrder=$('selectedOrder')
  const seeds=[...new Set(breadth.map(r=>r.seed))]
  seeds.forEach((seed,i)=>selectedOrder.add(new Option('Order '+(i+1)+' · seed '+seed,seed)))
  function showTrials(){
    trials.replaceChildren()
    const results=[...breadth,...decision.selections].filter(r=>r.seed===Number(selectedOrder.value))
    const unique=new Set(), outside=new Set()
    let matched=0
    for (const row of results) {
      const box=make('article','')
      const name=methods[row.method]
      const score=row.matches===null?'Output limit':row.matches+' / 5 matched'
      matched+=row.matches||0
      box.append(make('h3',name),make('strong',score),
        make('small',fmt(row.input)+' input tokens · '+row.available+' pairs in view'))
      for (const p of row.picks) {
        if(p.state==='matched'){
          unique.add(pairName(p))
          if ([p.previous,p.replacement].some(id=>order.indexOf(id)>=96)) outside.add(pairName(p))
          const button=make('button','✓ '+pairName(p)+' ↑')
          button.onclick=()=>{
            pair.value=String(pairs.findIndex(q=>q.previous===p.previous&&q.replacement===p.replacement))
            $('selector').value=row.method==='body'?'body':'opening'
            budget.value='96'
            drawBudget()
            $('pair').focus({preventScroll:true})
            $('coverage').scrollIntoView()
          }
          box.append(button)
        } else {
          const text={invalid:'Invalid IDs',abstained:'No selection',duplicate:'Repeat · '+pairName(p),unconfirmed:pairName(p)}
          box.append(make('span',text[p.state]))
        }
      }
      trials.append(box)
    }
    $('trialSummary').textContent='Across these answers · '+matched+' matches · '+unique.size+' distinct · '+outside.size+' outside the opening shortlist'
  }
  $('seeOutside').onclick=()=>{
    selectedOrder.value='43'
    showTrials()
    selectedOrder.focus({preventScroll:true})
    $('breadth').scrollIntoView()
  }
  for(const [id,line,text] of [[554,128,'PEP 554 · create_channel() ↗'],[734,469,'PEP 734 · create_queue() ↗']]){
    const source=link(id,line)
    source.textContent=text
    $('outside').append(source)
  }
  selectedOrder.onchange=showTrials
  showTrials()

  function trailPanel(){
    const {cases,totals,sources}=hops
    const names=['Full archive','Top 8','Top 32','Title expansion']
    let mode=1,diagnostic=false
    const select=$('trailIndex')
    cases.forEach((c,i)=>select.add(new Option(String(i+1)+' / '+cases.length,i)))
    select.value='9'
    const buttons=names.map((label,j)=>{
      const button=make('button',label)
      button.onclick=()=>{mode=j;draw()}
      $('trailModes').append(button)
      return button
    })
    function draw(){
      const item=cases[Number(select.value)]
      const pick=item.picks[mode]
      const score=diagnostic?pick.diagnostic:pick
      buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(mode===j)))
      $('trailHint').textContent=item.key==='q10'
        ? 'The team ranked first. The conference history ranked tenth. Compare Top 8 with Top 32 and the full archive.'
        : 'Which input contains both articles? Compare the sources available to Savant with the IDs it returned.'
      $('trailQuestion').textContent=item.question
      const target=$('trailSources')
      target.replaceChildren()
      for(const id of new Set(item.facts.map(f=>f.id))){
        const refs=item.facts.filter(f=>f.id===id)
        const source=sources.find(s=>s.id===id)
        const box=make('article','')
        const available=source.included[mode]
        const status=make('span','Rank '+fmt(refs[0].rank)+' · '+(available?'In this input':'Outside this input'))
        status.className=available?'meta':'lost'
        box.append(status)
        if(available){
          const link=make('a',source.title+' ↗')
          link.href='https://en.wikipedia.org/wiki/'+encodeURIComponent(source.title.replaceAll(' ','_'))
          link.target='_blank'
          link.rel='noreferrer'
          box.append(link)
          for(const {ref} of refs){
            const cited=(diagnostic?pick.fixed:pick.evidence).includes(ref)
            const tag=make('small','Reference '+ref+' · '+(cited?'Cited':'No matching citation ID'))
            tag.className=cited?'meta':'lost'
            box.append(make('blockquote',source.sentences[Number(ref.split('.')[1])-1].trim()),tag)
          }
        }else{
          box.append(make('h3','Missing reference article'))
          const action=make('button','Reveal in the full archive')
          action.onclick=()=>{buttons[0].click();buttons[0].focus({preventScroll:true})}
          box.append(action)
        }
        target.append(box)
      }
      const result=$('trailAnswer')
      const changed=pick.fixed.some((ref,i)=>ref!==pick.evidence[i])
      const outcome=!pick.answer?'No answer':!pick.correct?'Answer differs from the key':
        changed&&!diagnostic?'Citation format rejected':score.strict?'Answer and sentences match':score.match?'Answer and articles match. Sentence sets differ.':'No exact article match'
      result.replaceChildren(make('strong',names[mode]+' · '+outcome),
        make('p','Savant · '+(pick.answer||'Abstained')+'   /   Reference · '+item.answer),
        make('small','Returned IDs · '+(pick.evidence.join(', ')||'None')+(changed&&diagnostic?' → '+pick.fixed.join(', '):'')))
      $('trailFormat').setAttribute('aria-pressed',String(diagnostic))
      $('trailRule').textContent=diagnostic?
        'After scoring, we accepted 29 alternate IDs such as 58.s1 as 58.1. Each still had to resolve to a sentence in the supplied input. The saved answers stay unchanged.':
        'Original scoring. Title expansion returned 29 IDs like 58.s1 instead of 58.1. Toggle the rule to check how that affected the scores.'
      $('trailTable').replaceChildren(...totals.map((t,j)=>{
        const tr=make('tr','')
        if(j===mode)tr.setAttribute('aria-current','true')
        for(const value of [names[j],fmt(t.records),fmt(t.input),t.available,t.answer,diagnostic?t.revised:t.match,diagnostic?t.exact:t.strict])
          tr.append(make('td',value))
        return tr
      }))
    }
    select.onchange=draw
    $('trailFormat').onclick=()=>{diagnostic=!diagnostic;draw()}
    draw()
  }
  trailPanel()
  function counterPanel(){
    const {rows,shortSize,size,usage}=counter
    const matches=key=>rows.filter(r=>r[key].state==='matched').length
    const delta=(a,b)=>rows.filter(r=>r[a].state==='matched' && r[b].state!=='matched')
    let current
    function score(label,kind,caption){
      const tile=make('article','')
      const strip=make('div','')
      strip.className='debateStrip'
      strip.setAttribute('aria-hidden','true')
      for(const r of rows){
        const mark=make('span',r[kind].state==='matched'?'✓':'·')
        mark.title='Claim '+r.slot+' · '+r[kind].state
        mark.dataset.state=r[kind].state
        strip.append(mark)
      }
      tile.append(make('span',label),make('strong',matches(kind)+' / '+rows.length),strip,make('small',caption))
      $('debateScores').append(tile)
    }
    score('Pooled top 8 · '+fmt(shortSize)+' candidates','short',fmt(usage.slice(2).reduce((n,u)=>n+u.input,0))+' input tokens · four calls')
    if(counter.expanded.complete)score('32 per claim · follow-up','wide',fmt(counter.expanded.usage.reduce((n,u)=>n+u.input,0))+' input tokens · four calls')
    score('Full input · '+fmt(size)+' candidates','full',fmt(usage[0].input)+' input tokens · one call')
    const other=counter.expanded.complete?'wide':'short'
    const comparison=counter.expanded.complete?'32 per claim':'the pooled list'
    const fullWins=delta('full',other),searchWins=delta(other,'full')
    const both=matches('full')-fullWins.length
    $('debateSummary').textContent='Comparing all records with '+comparison+', both found the paired reply for '+both+
      ' claims and both missed it for '+(rows.length-both-fullWins.length-searchWins.length)+'. Explore the differences below.'
    for(const [label,group] of [['Full input only',fullWins],['Search only',searchWins]]){
      for(const r of group){
        const jump=make('button',label+' · '+r.slot)
        jump.onclick=()=>inspect(r)
        $('debateDifferences').append(jump)
      }
    }
    function inspect(r){
      current=r
      control.onchange()
      for(const button of $('debateSlots').children)button.setAttribute('aria-pressed',String(Number(button.textContent)===r.slot))
      const pick=p=>p.id===0?'abstained':'#'+p.id+' · '+p.state
      $('debateTrace').replaceChildren(
        make('strong','Claim '+r.slot+' · paired rebuttal #'+r.target),
        make('p','BM25 ranked the paired rebuttal '+fmt(r.rank)+' of '+fmt(size)+'. '+
          (r.rank<=8?'This claim brought it into the shortlist.':r.retained?'Another claim brought it into the shortlist.':'It fell outside every top eight.')),
        make('span','Pooled top 8 → '+pick(r.short)),make('span','All records → '+pick(r.full)))
      if(r.wide){
        const diagnosis=r.wide.rank>32?'The top 32 excluded the paired reply.':
          r.wide.state==='matched'?'The top 32 included the paired reply and Savant chose it.':'The top 32 included the paired reply but Savant did not select it.'
        $('debateTrace').append(make('span','Top 32 without exact self-matches → '+pick(r.wide)+' · paired reply rank '+fmt(r.wide.rank)),make('p',diagnosis))
      }
      if(r.slot===13)$('debateTrace').append(make('p','The claim concerned peer pressure at school. Both searches led Savant to the reply about pressure continuing outside school. The full call chose a different objection about school exclusions. These are editorial summaries.'))
    }
    for (const r of rows) {
      const button=make('button',String(r.slot))
      button.onclick=()=>inspect(r)
      $('debateSlots').append(button)
    }
    const sample=rows[11]
    const options=[
      [1912,'Adults should be free to choose how to spend their money.'],
      [1760,'People at greatest risk could still place bets in person if the online option disappeared.'],
    ]
    $('motion').textContent='Claim 12 · What changes when an activity moves online?'
    $('argument').textContent='One speaker argued that making gambling easier to access online would draw in more people and multiply the harm. Which reply was paired with that claim?'
    for(const [id,text] of options){
      const option=make('button',text)
      option.onclick=()=>{
        for(const b of $('replies').children)b.setAttribute('aria-pressed',String(b===option))
        $('response').textContent=(id===sample.target?'You picked the paired objection. ':'The archive paired the other objection. ')+
          'The paired reply suggests that people might simply bet elsewhere. The freedom argument addresses a different issue. The full call picked #'+sample.full.id+', the pooled shortlist #'+sample.short.id+'. BM25 placed the paired reply at rank '+sample.rank+'.'
        $('debateResult').hidden=false
        inspect(sample)
      }
      $('replies').append(option)
    }
    const control=$('debateDepth')
    for(const point of counter.expanded.coverage)control.add(new Option('Top '+point.limit,point.limit))
    control.value='32'
    control.onchange=()=>{
      const point=counter.expanded.coverage.find(r=>r.limit===Number(control.value))
      if(current?.wide){
        const rank=current.wide.rank
        $('debateAccess').textContent='Claim '+current.slot+' · The paired reply ranks '+fmt(rank)+' after removing exact copies. '+
          (point.limit>=rank?'It is in this list.':'This list stops '+fmt(rank-point.limit)+' places too soon.')
      }
      $('debateBudget').textContent=point.kept+' / 16 paired replies available to their own claim · '+fmt(point.files)+' distinct records across all lists'
    }
    control.onchange()
  }
  counterPanel()
  function rematchPanel(){
    const {rows,totals,size,pilot}=rematch
    const names={fixed:'Original search',adaptive:'Revised search',full:'All records'}
    const labels={limit:'Output limit · no answer',matched:'Matched',invalid:'Invalid choice',other:'Different reply',abstained:'No selection'}
    const correct=(r,k)=>r[k].state==='matched'
    const bothSearches=r=>correct(r,'fixed')||correct(r,'adaptive')
    const missing=r=>totals.some(({arm})=>r[arm].state==='limit')
    const filters=[
      ['All claims',()=>true],
      ['Only all records matched',r=>!missing(r)&&correct(r,'full')&&!bothSearches(r)],
      ['Search matched, full missed',r=>!missing(r)&&!correct(r,'full')&&bothSearches(r)],
      ['Query changed availability',r=>r.fixed.available!==r.adaptive.available],
      ['Hit output limit',missing],
      ['No match',r=>!missing(r)&&!correct(r,'full')&&!bothSearches(r)],
    ]
    const choose=$('matchFilter')
    for(const [i,[label,predicate]] of filters.entries()){
      const n=rows.filter(predicate).length
      const opt=new Option(label+' ('+n+')',i)
      opt.disabled=n===0
      choose.add(opt)
    }
    const slots=$('matchSlots')
    const status=$('matchDetail')
    const tiles=totals.map(t=>{
      const tile=make('article','')
      const evidence=make('p','')
      tile.append(make('h3',names[t.arm]),make('strong',t.matches+' / '+rows.length),
        make('span',t.available+' paired replies in reach'),make('span',t.returned+' / '+rows.length+' answers returned'),
        make('small',fmt(t.input)+' input tokens · '+t.calls+' calls'),evidence)
      $('matchScores').append(tile)
      return evidence
    })
    function inspect(r){
      for(const b of slots.children)b.setAttribute('aria-pressed',String(Number(b.textContent)===r.slot))
      for(const [i,t] of totals.entries()){
        const item=r[t.arm]
        const text=item.state==='limit'||item.available?labels[item.state]:'Reply missing from input'
        tiles[i].textContent='Claim '+r.slot+' · '+text+(item.id?' · picked #'+item.id:'')
        tiles[i].dataset.correct=String(item.state==='matched')
      }
      const availability=r.fixed.available===r.adaptive.available?
        (r.fixed.available?'Both searches retained the paired reply.':'Both searches excluded the paired reply.'):
        (r.adaptive.available?'The extra query brought the paired reply into the list.':'Making room for the extra query displaced the paired reply.')
      status.replaceChildren(make('h3','Claim '+r.slot+(r.target===null?' · missing paired reply':' · paired reply #'+r.target)),
        make('p',r.target===null?'The answer key names a record missing from the source archive. None of the workflows could select it.':'The paired reply ranked '+fmt(r.rank)+' of '+fmt(size)+' for the original claim. '+availability),
        make('small','Search terms Savant proposed after seeing three results'),make('blockquote',r.query),
        make('small',missing(r)?'At least one call hit its output limit. This claim counts in the totals but is excluded from the head-to-head filters.':'All three workflows returned a response.'))
    }
    choose.onchange=()=>{
      const filtered=rows.filter(filters[Number(choose.value)][1])
      slots.replaceChildren(...filtered.map(r=>{
        const b=make('button',String(r.slot))
        b.onclick=()=>inspect(r)
        return b
      }))
      inspect(filtered[0])
    }
    choose.onchange()
    const comparable=rows.filter(r=>!missing(r))
    $('matchCommon').textContent='On the '+comparable.length+' claims with replies from all three workflows, the match counts were '+totals.map(t=>names[t.arm].toLowerCase()+' '+comparable.filter(r=>correct(r,t.arm)).length).join(', ')+'.'
    $('matchLimit').textContent='An earlier attempt asked all 16 questions in one call. It reached the '+fmt(pilot.output)+' output token limit after '+fmt(pilot.input)+' input tokens and returned no usable answer. We excluded it from all scores and totals.'
  }
  rematchPanel()
  function fusionPanel(){
    const {rows,prior,totals}=fusion
    const [a,b,c]=totals
    const labels=['Full archive','Hybrid top 32','Semantic top 32']
    const count=f=>rows.filter(f).length
    const metrics=[
      ['Full and search',r=>r.fullHit&&(r.shortHit||r.semanticHit)],
      ['Full only',r=>r.fullHit&&!r.shortHit&&!r.semanticHit],
      ['Search only',r=>!r.fullHit&&(r.shortHit||r.semanticHit)],
      ['No match',r=>!r.fullHit&&!r.shortHit&&!r.semanticHit]
    ]
    $('fusionSummary').textContent='Full input matched '+a.hits+' of 16. Savant matched '+c.hits+' after semantic search and '+b.hits+' after hybrid search. Semantic search retained '+count(r=>r.retained)+' and hybrid search retained '+count(r=>r.inList)+' of '+count(r=>r.target)+' available replies. Together they covered '+count(r=>r.retained||r.inList)+'.'
    const incomplete=totals.reduce((n,t)=>n+t.limited,0)
    if(incomplete){
      const common=rows.filter(r=>r.full!==null&&r.meaning!==null&&r.short!==null)
      const scores=totals.map(t=>common.filter(r=>r[t.arm+'Hit']).length)
      $('fusionCommon').textContent='Output limit reached on claims '+rows.filter(r=>!common.includes(r)).map(r=>r.slot).join(', ')+'. These count as misses for the affected method. Restricting the comparison to the '+common.length+' claims with responses from all three, full input matched '+scores[0]+', semantic search '+scores[2]+' and hybrid search '+scores[1]+'. This secondary comparison excludes incomplete groups.'
    }
    for(const i of [0,2,1]){
      const t=totals[i]
      const tr=make('tr','')
      for(const value of [labels[i],t.hits+' / 16',t.calls,fmt(t.input),fmt(t.output),t.limited]) tr.append(make('td',value))
      $('fusionScores').append(tr)
    }
    const buttons=$('fusionSlots')
    function show(r){
      for(const btn of buttons.children)btn.setAttribute('aria-pressed',String(+btn.value===r.slot))
      const box=$('fusionCase')
      const cards=make('div','')
      cards.className='cols'
      const title=metrics.find(([,f])=>f(r))[0]
      for(const [label,id] of [[labels[0],r.full],[labels[2],r.meaning],[labels[1],r.short]]){
        const card=make('article','')
        const num=make('strong',id===null?'Output limit':id===0?'Abstained':'#'+id)
        num.className='num'
        card.append(make('small',label),num)
        const visible=!!r.target&&(label===labels[0]|| (label===labels[2]?r.retained:r.inList))
        const matched=r.target===id&&visible
        card.dataset.outcome=matched?'hit':visible?'miss':'excluded'
        card.append(make('span',!r.target?'Unavailable':matched?'Matched':!visible?'Outside top 32':id===null?'No selection':id===0?'Abstained':'Another reply'))
        cards.append(card)
      }
      box.replaceChildren(make('h3','Claim '+r.slot+' · '+title+(r.target?' · Paired reply #'+r.target:'')),cards)
      if(r.slot===10||r.slot===5){
        box.append(make('p',r.slot===10?
          'The claim proposes housing incentives to bring teachers to rural schools. The paired reply offers distance learning instead. Semantic search retained it at rank 7, but Savant chose a broader objection about migrant housing. With the full archive, Savant chose distance learning.':
          'The claim says binding climate targets are too hard to negotiate. The paired reply suggests letting countries set their own targets before making them binding. Both shortlists led Savant to it. Full input led to an argument about penalties.'),
          make('small','Editorial paraphrase of the claim and replies, selected after scoring.'))
      }
      if(r.target){
        box.append(make('p','Reply #'+r.target+' ranked '+r.bm25+' by keyword and '+r.semantic+' by meaning. Combining ranks put it at '+r.hybrid+', '+(r.inList?'inside':'outside')+' the top 32.'))
      }else box.append(make('p','We excluded this reply because its text had appeared in an earlier sample. All three attempts count as misses.'))
    }
    for(const r of rows){
      const btn=make('button',r.slot)
      btn.value=r.slot
      btn.onclick=()=>show(r)
      buttons.append(btn)
    }
    for(const [name,f] of metrics){
      const btn=make('button',name+' · '+count(f))
      const matching=rows.filter(f)
      btn.disabled=!matching.length
      btn.onclick=()=>{
        const at=matching.findIndex(r=>buttons.children[r.slot-1].getAttribute('aria-pressed')==='true')
        show(matching[(at+1)%matching.length])
      }
      $('fusionJump').append(btn)
    }
    $('schoolReply').onclick=()=>show(rows[9])
    $('climateReply').onclick=()=>show(rows[4])
    show(rows[9])
    const originals=[counter.rows,rematch.rows,resolution.rows]
    const archive=$('fusionArchive')
    const depth=$('fusionDepth')
    const all=[...prior,rows]
    const names=['Education & economy','Five other topics','Law & politics','International']
    names.forEach((name,i)=>archive.add(new Option(name,String(i))))
    archive.value='3'
    function keep(){
      const sample=all[Number(archive.value)]
      const limit=Number(depth.value)
      const valid=sample.filter(r=>r.target!==null)
      const strips=$('fusionStrips')
      strips.replaceChildren()
      const methods=[['bm25','Keyword'],['semantic','Semantic'],['hybrid','Hybrid']]
      for(const [key,name] of methods){
        const retained=valid.filter(r=>r[key]<=limit).length
        const strip=make('div','')
        strip.className='debateStrip'
        for(const [i,r] of sample.entries()){
          const cell=make('span',r.target===null?'?':r[key]<=limit?'✓':'×')
          cell.dataset.state=r.target!==null&&r[key]<=limit?'matched':'outside'
          cell.title='Claim '+(i+1)+' · '+(r.target===null?'No reply':'Rank '+r[key])
          cell.setAttribute('aria-label',cell.title)
          strip.append(cell)
        }
        strips.append(make('strong',name+' · '+retained+' / '+valid.length),strip)
      }
      const absent=valid.filter(r=>methods.every(([k])=>r[k]>limit))
      const recovered=absent.filter(r=>{
        if(archive.value==='3')return r.fullHit
        const old=originals[Number(archive.value)][sample.indexOf(r)]
        return old.matched?.full||old.full?.state==='matched'
      })
      const slots=recovered.map(r=>sample.indexOf(r)+1)
      $('fusionLost').textContent=absent.length?'Outside all three lists · '+absent.length+'. Full input matched '+slots.length+(slots.length?' (claim '+slots.join(', ')+').':'.'):'Every available reply reached at least one list.'
    }
    for(const n of [1,4,8,16,32,64,96,256,512,1024])depth.add(new Option('Top '+n,String(n)))
    depth.value='32'
    archive.onchange=depth.onchange=keep
    keep()

    for(const [n,group] of prior.entries()){
      for(const [i,r] of group.entries()){
        const old=originals[n][i]
        if(r.target!==old.target||r.bm25!==(old.wide?.rank??old.rank))throw Error('Inconsistent reference')
        if(r.bm25<=32||!(old.matched?.full||old.full?.state==='matched'))continue
        const tr=make('tr','')
        for(const v of [['Education & economy','Five other topics','Law & politics'][n],i+1,r.bm25,r.semantic,r.hybrid,r.hybrid<=32?'Yes':'No'])tr.append(make('td',v))
        $('priorRanks').append(tr)
      }
    }
  }
  fusionPanel()
  function routingPanel(){
    const {rows,total,size}=resolution
    const table=$('routeScores')
    const labels={top32:'Top 32',top96:'Top 96',full:'Full input',fallback:'Full + fallback',combined:'Fallback + review'}
    for(const t of total){
      const tr=make('tr','')
      tr.append(make('th',labels[t.method]))
      for(const value of [t.matches+' / 16',t.selected+' / 16',t.calls,fmt(t.input),fmt(t.output)])tr.append(make('td',value))
      table.append(tr)
    }
    const count=fn=>rows.filter(fn).length
    const reviewed=r=>['reviewed','unresolved'].includes(r.path)
    const short=total.find(t=>t.method==='top32')
    const gain=count(r=>!r.matched.fallback&&r.matched.combined)
    const loss=count(r=>r.matched.fallback&&!r.matched.combined)
    $('routeSummary').textContent='Top 32 alone matched '+short.matches+' replies in '+short.calls+' calls. Full input answered all 16, so fallback never ran. Reviewing '+count(reviewed)+' disagreements corrected '+gain+' full-input answers and lost '+loss+'. The result tied Top 32 in more than twice as many calls.'
    const gaps=rematch.rows.filter(row=>row.full.state==='limit')
    const found=gaps.filter(row=>row.fixed.state==='matched')
    $('routeReplay').textContent='Earlier sample · Applying fallback alone to the previous test would fill '+gaps.length+' missing answers and recover '+found.length+' paired replies (claims '+found.map(r=>r.slot).join(' and ')+'). This is a retrospective calculation. It is excluded from the table above.'
    const select=$('routeFilter')
    const filters=[
      ['Every claim',()=>true],
      ['Only full input matched',r=>r.matched.full&&!r.matched.top32&&!r.matched.top96],
      ['Only search matched',r=>!r.matched.full&&(r.matched.top32||r.matched.top96)],
      ['Output limit',r=>r.capped.length],
      ['Review helped',r=>r.matched.combined&&!r.matched.fallback],
      ['Review hurt',r=>!r.matched.combined&&r.matched.fallback],
      ['Neither candidate matched',r=>!r.matched.top32&&!r.matched.full],
    ]
    for(const [i,[label,f]] of filters.entries()){
      const opt=new Option(label+' ('+count(f)+')',String(i))
      opt.disabled=!count(f)
      select.add(opt)
    }
    const slots=$('routeSlots')
    function show(row){
      for (const b of slots.children)b.setAttribute('aria-pressed',String(Number(b.textContent)===row.slot))
      const block=$('routeCase')
      const choices=make('div','')
      choices.className='cols'
      for(const method of ['top32','full','combined']){
        const box=make('article','')
        const id=row.selected[method]
        const value=make('strong',id===null?(row.capped.includes(method)?'Output limit':'No selection'):'#'+id)
        value.className='num'
        box.append(make('small',labels[method]),value,make('span',row.matched[method]?'Matched':'No match'))
        choices.append(box)
      }
      const route={
        none:'Neither input produced a valid choice.',
        'short only':'Only the shortlist produced a valid choice. It supplied the answer.',
        'full only':'Only the full input produced a valid choice. It supplied the answer.',
        agree:'The two inputs agreed. No new call was needed.',
        reviewed:'The two choices differed. Savant read just the claim and both original replies, without the method labels.',
        unresolved:'The two choices differed. The review did not return either candidate, so we left this unanswered.'
      }
      const ref=row.rank===null?'No paired record in this input.':'Paired reply #'+row.target+' · BM25 rank '+fmt(row.rank)+' of '+fmt(size)
      block.replaceChildren(make('h3','Claim '+row.slot+' · '+ref),choices,make('p',route[row.path]),
        make('small','Top 96 control · '+(row.selected.top96===null?(row.capped.includes('top96')?'Output limit':'No selection'):'#'+row.selected.top96+(row.matched.top96?' · matched':' · different reply'))))
    }
    select.onchange=()=>{
      const filtered=rows.filter(filters[Number(select.value)][1])
      slots.replaceChildren(...filtered.map(r=>{
        const b=make('button',r.slot)
        b.onclick=()=>show(r)
        return b
      }))
      if(filtered.length)show(filtered[0])
    }
    select.onchange()
    show(rows.find(r=>r.matched.combined&&!r.matched.full) ?? rows[0])
  }
  routingPanel()
  function coveragePanel(){
    const samples=[
      ['Education & economy',counter.rows.map(r=>[r.slot,r.wide.rank,r.full.state]),'counter','debateSlots'],
      ['Five other topics',rematch.rows.map(r=>[r.slot,r.rank,r.full.state]),'rematch','matchSlots','matchFilter'],
      ['Law & politics',resolution.rows.map(r=>[r.slot,r.rank,r.matched.full?'matched':'other']),'resolve','routeSlots','routeFilter']
    ]
    const depths=$('cutoffs')
    function render(limit){
      for(const b of depths.children)b.setAttribute('aria-pressed',String(b.value===String(limit)))
      const groups=$('outsideSearch')
      groups.replaceChildren()
      for(const [name,items,route,slots,filter] of samples){
        const missed=items.filter(([,rank])=>rank!==null&&rank>limit)
        const found=missed.filter(([,rank,state])=>state==='matched').length
        const box=make('article','')
        box.append(make('h3',name),make('strong',missed.length?'Full input found '+found+' of '+missed.length+' outside the list':'All ranked replies fit'))
        for(const [slot,rank,state] of missed){
          const status=state==='matched'?'Matched':state==='limit'?'Output limit':'Missed'
          const button=make('button','Claim '+slot+' · rank '+rank+' · '+status)
          button.dataset.correct=String(state==='matched')
          button.onclick=()=>{
            if(filter){
              $(filter).value='0'
              $(filter).onchange()
            }
            const selected=$(slots).children[slot-1]
            selected.click()
            if(route==='counter'){
              $('debateDepth').value=counter.expanded.coverage.some(p=>p.limit===limit)?String(limit):'32'
              $('debateDepth').onchange()
              $('debateResult').hidden=false
            }
            const focusClaim=()=>{
              selected.focus({preventScroll:true})
              selected.scrollIntoView({block:'center'})
            }
            if(location.hash==='#'+route)focusClaim()
            else {
              window.addEventListener('hashchange',focusClaim,{once:true})
              location.hash=route
            }
          }
          box.append(button)
        }
        groups.append(box)
      }
    }
    for(const n of [8,32,96,256,512,1024]){
      const b=make('button','Top '+n)
      b.value=String(n)
      b.onclick=()=>render(n)
      depths.append(b)
    }
    render(32)
  }
  coveragePanel()
  function upgradePanel(){
    const buttons=[]
    const root='https://github.com/django/django/blob/5.2/docs/'
    function source(title,path,line,end){
      const anchor=make('a',title+' · L'+line+(end>line?'–'+end:'')+' ↗')
      anchor.href=root+path+'.txt#L'+line+(end>line?'-L'+end:'')
      anchor.target='_blank'
      anchor.rel='noreferrer noopener'
      return anchor
    }
    function readable(text){
      return text.replace(/\s+/g,' ').replace(/:[a-z]+:`([^<`]+?)\s*<[^\x60]+>`/g,'$1')
        .replace(/:[a-z]+:`[~.]?/g,'').replaceAll('`','').replace(/^\* /,'').replaceAll('\\s','s')
    }
    function excerpt(text){
      const block=make('div','')
      const more=make('details','')
      more.append(make('summary','Source text'),make('blockquote',text))
      block.append(make('p',readable(text)),more)
      return block
    }
    const mixed=lifecycle.indexed.results[0].paths.find(p=>p.identifier==='assertFormsetError')
    const stories=[mixed,...lifecycle.corrections]
    const notes=[
      'Savant linked the warning for an argument to the removal of the method. All three passages name the method. The warning and the removal concern different changes.',
      'The 4.1 warning concerned errors=None. Django 5.0 removed that behavior. The old method name still existed. Use an empty list for this case.',
      'The method name was deprecated in 4.2 and removed in 5.1. The replacement uses a capital S in FormSet.'
    ]
    const versions=['Savant’s original path','Trace errors=None','Trace the method name']
    const controls=versions.map((text,i)=>{
      const b=make('button',text)
      b.onclick=()=>{
        controls.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(i===j)))
        const panel=$('forkPath')
        panel.replaceChildren()
        const story=stories[i]
        for(const [step,row] of story.evidence.entries()){
          const item=make('article','')
          const head=make('span',['Introduced','Deprecated','Removed'][step])
          head.className='meta'
          item.append(head,make('h2','Django '+row.version),
            make('p',readable(row.text)),
            source('Release notes','releases/'+row.version,row.start,row.end))
          panel.append(item)
        }
        const note=$('forkNote')
        note.textContent=notes[i]+' '
        note.className=i===0?'lost':''
        if(story.timeline)note.append(source('See the separate timeline','internals/deprecation',story.timeline.line))
      }
      $('forkControls').append(b)
      return b
    })
    controls[0].click()
    function inspect(p,button){
      for(const el of buttons)el.setAttribute('aria-pressed',String(el===button))
      const panel=$('pathEvidence')
      const cards=make('div','')
      cards.className='cols'
      const title=make('div','')
      title.className='row'
      title.append(make('h2',p.identifier),make('span',p.matched?'Matches the timeline':'Needs review'))
      title.lastChild.className=p.matched?'meta':'lost'
      panel.replaceChildren(title,make('small','Savant’s suggestion for these historical releases. Check the scope before applying it.'),make('p',p.migration.replaceAll('`','')),cards)
      for(const [i,row] of p.evidence.entries()){
        const part=make('div','')
        part.className='milestone'
        const step=['What’s new','Deprecation','Removal section'][i]
        if(!row)part.append(make('strong','Missing record'))
        else {
          part.append(make('strong',step+' · '+row.version),
            make('small',lifecycle.retained.includes(row.id)?'Kept by shortlist':'Outside shortlist'),
            source('Django '+row.version,'releases/'+row.version,row.start,row.end),
            make('small',readable([row.title,row.heading].filter(Boolean).join(' / '))),
            excerpt(row.text))
        }
        cards.append(part)
      }
      if(p.timeline){
        const entry=lifecycle.timelines[p.timeline.line]
        panel.append(source('Withheld timeline','internals/deprecation',entry.start,entry.end),excerpt(entry.text))
        const present=lifecycle.available[1][p.identifier]||[]
        const included=p.evidence.filter(r=>present.includes(r.id)).length
        const kept=p.evidence.filter(r=>lifecycle.retained.includes(r.id)).length
        panel.append(make('p',kept+' of these 3 paragraphs survived the similarity shortlist. '+included+' appeared under this name in the shorter request.'+
          (kept<3?' Losing the early paragraph left no complete path for this name.':'')))
      }else panel.append(make('p',!p.located?'The records do not form an ordered chain in the requested sections.':!p.literal?'The identifier is missing from at least one selected passage or heading.':'The timeline did not confirm this identifier and both later versions.'))
    }
    for(const [i,run] of lifecycle.results.entries()){
      const trial=lifecycle.plan.trials[i]
      const box=make('article','')
      const name=i?'Grouped after shortlisting':'Grouped across the archive'
      box.append(make('h3',name),make('small',fmt(trial.records)+' paragraphs → '+run.groups+' names · '+fmt(run.records)+' distinct paragraphs sent · '+fmt(run.usage.input)+' tokens in'))
      const group=make('div','')
      group.className='tools'
      for(const p of run.paths){
        const b=make('button',(p.matched?'✓ ':'')+p.identifier)
        b.onclick=()=>inspect(p,b)
        buttons.push(b)
        group.append(b)
      }
      box.append(group,make('small',run.paths.filter(p=>p.matched).length+' / 3 matched the timeline'))
      $('histories').append(box)
    }
    buttons[0]?.click()
    $('djangoLicense').textContent=lifecycle.license
  }
  upgradePanel()

  function changePanel(){
    const {cases,arms}=changes
    const tasks={
      render_to_response:['A template view calls render_to_response() with dirs.','Remove the dirs parameter','Switch to render and supply the request'],
      password_reset:['An older password_reset() call passes is_admin_site.','Drop the is_admin_site argument','Migrate the function-based view to PasswordResetView'],
      configure_user:['A backend override accepts only the original arguments.','Accept request as the first argument after self','Accept the created argument with its default of True'],
      assertFormsetError:['A test passes errors=None to the old assertion method.','Replace errors=None with errors=[]','Use assertFormSetError with a capital S'],
      assertQuerysetEqual:['A test compares a queryset with strings using implicit repr().','Set transform=repr to keep the string comparison','Use assertQuerySetEqual with a capital S'],
      is_safe_url:['An old call uses the host keyword and the former function name.','Use the allowed_hosts argument','Switch to url_has_allowed_host_and_scheme']
    }
    const labels={archive:'All release notes',short:'Similarity shortlist',focused:'Repeated names'}
    const url=r=>'https://github.com/django/django/blob/5.2/docs/releases/'+r.version+'.txt#L'+r.start+'-L'+r.end
    const target=$('changeTarget')
    const picks=$('changeNames')
    const menu=$('changeMenu')
    const progress=new Map()
    const file=$('changeFile')
    const report=$('changeLines')
    let reading=0
    function clear(){
      reading++
      file.value=''
      report.replaceChildren()
    }
    $('clearChanges').onclick=clear
    file.onchange=async()=>{
      const ticket=++reading
      const source=file.files[0]
      report.replaceChildren()
      if(!source)return
      if(!source.name.toLowerCase().endsWith('.py')||source.size>1024*1024){
        report.textContent='Choose one .py file up to 1 MiB.'
        return
      }
      try{
        const text=await source.text()
        if(ticket!==reading)return
        const lines=text.split(/\r\n?|\n/)
        for(const [i,c] of cases.entries()){
          const pattern=new RegExp('\\b'+c.name+'\\b')
          const hits=[]
          for(const [j,line] of lines.entries())if(pattern.test(line))hits.push(j+1)
          if(!hits.length)continue
          const more=hits.length>8?' · '+(hits.length-8)+' more':''
          const b=make('button',c.name+' · '+(hits.length===1?'line ':'lines ')+hits.slice(0,8).join(', ')+more)
          b.onclick=()=>{
            picks.children[i].click()
            const control=menu.offsetWidth?menu:picks.children[i]
            control.focus()
          }
          report.append(b)
        }
        if(!report.childElementCount)report.textContent='None of the six old names appeared. Other changes may still apply.'
      }catch{
        if(ticket===reading)report.textContent='Could not read that file. Choose a local text file.'
      }
    }

    function choose(c,active){
      menu.value=c.name
      const prior=progress.get(c.name)
      for(const b of picks.children)b.setAttribute('aria-pressed',String(b===active))
      const [headline,...actions]=tasks[c.name]
      const extra=changes.checks[c.name]
      $('extraCheck').hidden=!extra
      $('extraNote').textContent=c.name==='password_reset'?
        'The 138-paragraph run pointed to a warning whose heading names the function. The paragraph alone never does. We checked both deadlines in a separate timeline after scoring.':
        'The 366-paragraph run pointed to a list of functions. We restored the preceding lines to confirm that the removed argument was dirs. Both deadlines also appear in the separate timeline.'
      $('checkTimeline').replaceChildren()
      for(const r of extra||[]){
        const box=make('article','')
        const a=make('a','Django '+r.version+' · separate timeline ↗')
        a.href='https://github.com/django/django/blob/5.2/docs/internals/deprecation.txt#L'+r.start+'-L'+r.end
        a.target='_blank'
        a.rel='noreferrer'
        box.append(a,make('blockquote',r.text))
        $('checkTimeline').append(box)
      }
      $('changeStart').textContent=headline
      const ends=[c.source[1].version,c.source[3].version]
      target.replaceChildren(...ends.map(v=>new Option('Django '+v,v)))
      target.selectedIndex=prior?.index??1
      const cards=$('changeSteps')
      cards.replaceChildren()
      const controls=actions.map((text,i)=>{
        const box=make('article','')
        const label=make('label','')
        const check=make('input','')
        check.type='checkbox'
        check.checked=prior?.done[i]??false
        check.onchange=update
        label.append(check,document.createTextNode(text))
        const tag=make('small','')
        const notes=make('details','')
        notes.append(make('summary','Check both sources'))
        for(const [j,r] of c.source.slice(i*2,i*2+2).entries()){
          const a=make('a',(j?'Change':'Warning')+' · Django '+r.version+' · lines '+r.start+'–'+r.end+' ↗')
          a.href=url(r)
          a.target='_blank'
          a.rel='noreferrer'
          notes.append(a,make('blockquote',r.text))
        }
        box.append(tag,label,notes)
        cards.append(box)
        return {tag,check}
      })
      function update(){
        progress.set(c.name,{index:target.selectedIndex,done:controls.map(r=>r.check.checked)})
        let left=0
        for(const [i,{check,tag}] of controls.entries()){
          const due=i<=target.selectedIndex
          if(due&&!check.checked)left++
          tag.className=check.checked?'meta':due?'lost':''
          tag.textContent='Django '+ends[i]+' · '+(check.checked?'Marked done':due?'Due':'Later release')
        }
        const title=make('h2',left?left+' open '+(left===1?'change':'changes')+' for '+target.value:'Both checks due by '+target.value+' are marked done')
        if(!left&&!target.selectedIndex)title.textContent='First deadline covered'
        const detail=target.selectedIndex===0&&!controls[1].check.checked?'The second change takes effect in '+ends[1]+'. Try that target next.':
          left?'Mark each change you have made. The deadlines come from the removal notes.':'Run the application’s tests before upgrading.'
        title.className=left?'lost':'num'
        $('changeStatus').replaceChildren(title,make('p',detail))
      }
      target.onchange=update
      update()
      $('saveSteps').onclick=()=>{
        const lines=['# Django '+target.value+' · '+c.name,'',headline,'','Historical release checklist. Confirm each change with your tests.','']
        controls.forEach(({check},i)=>{
          lines.push('- ['+(check.checked?'x':' ')+'] '+actions[i]+' (Django '+ends[i]+')')
          for(const r of c.source.slice(i*2,i*2+2))lines.push('  - '+url(r))
        })
        const a=make('a','')
        a.download='django-'+c.name+'-'+target.value+'.md'
        a.href=URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/markdown;charset=utf-8'}))
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),0)
      }
      $('changeArms').replaceChildren(...arms.map((arm,i)=>{
        const e=c.evidence[i]
        const box=make('article','')
        const count=e.included.filter(Boolean).length
        const status=make('strong',e.matched?(extra?'Found beyond the key':'Both pairs matched'):count<4?'Incomplete input':arm.status==='length'?'Output limit':'No exact match')
        status.className=e.matched?'meta':'lost'
        box.append(make('h3',labels[arm.name]),status,make('p',count+' of 4 passages present'),
          make('small',fmt(arm.records)+' paragraphs · '+fmt(arm.input)+' input tokens'),
          make('small','Across four scored cases · '+arm.matches+' exact matches'))
        return box
      }))
    }
    for(const c of cases){
      menu.add(new Option(c.name+'()',c.name))
      const b=make('button',c.name+'()')
      b.onclick=()=>choose(c,b)
      picks.append(b)
    }
    menu.onchange=()=>picks.children[menu.selectedIndex].click()
    picks.children[4].click()
    $('changeLicense').textContent=lifecycle.license
    $('pilotNote').textContent='The initial run over 4,523 paragraphs hit the 8,000-token output limit and returned no choices. We stopped that experiment. In the follow-up we grouped repeated names, requested IDs instead of explanations and raised the output limit to 16,000.'
    $('changeFinding').textContent='The repeated-name filter surfaced password_reset outside the four-case key. The full input contained all its evidence, but Savant returned a different name and four unrelated passages. The full run had no exact matches.'
  }
  changePanel()
  function clausePanel(){
    const names=['intact','index','control']
    const buttons=[...$('editRule').children]
    const labels=['Does the old grammar accept it?','Can the team use it privately?','Can PyPI accept this label?']
    const verdict={yes:'Yes',no:'No',unknown:'Unknown'}
    const intact=clause.rows[0]
    function draw(i){
      const [start,end]=i===2?[240,242]:[193,195]
      const source=$('ruleSource')
      source.href=link(440,start).href+'-L'+end
      source.textContent='PEP 440 · '+start+'–'+end+' ↗'
      $('ruleState').textContent=['Rule supplied','Sentence removed','Definition removed · PyPI rule retained'][i]
      $('ruleText').textContent=clause.removed[i===2?1:0]
      $('ruleEdit').classList.toggle('removed',i!==0)
      buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
      const group=clause.rows.filter(r=>r.name===names[i])
      const area=$('ruleCalls')
      area.replaceChildren()
      for(const [j,label] of labels.entries()){
        const card=make('article','')
        const answer=group[0].answers[j]
        const from=intact.answers[j].value
        const changed=from!==answer.value
        const text=make('strong',(changed?verdict[from]+' → ':'')+verdict[answer.value])
        text.className='num'
        card.classList.toggle('lost',changed)
        const count=group.filter(r=>r.answers[j].value===answer.value).length
        card.append(make('b',label),text,make('small',count+' / 2 recorded answers · '+(changed?'changed':'unchanged')))
        const proof=make('details','')
        proof.append(make('summary','Inspect both checks'))
        for(const row of group){
          const a=row.answers[j]
          proof.append(make('p','Round '+row.repeat+' · '+verdict[a.value]))
          if(a.state==='abstained'){
            proof.append(make('small','No lines cited. The model withheld its answer.'))
            continue
          }
          const pep=j===0?386:440
          const h=link(pep,a.start)
          h.href+='-L'+a.end
          h.textContent='PEP '+pep+' · '+a.start+'–'+a.end+' ↗'
          proof.append(h,make('pre',a.lines))
        }
        card.append(proof)
        area.append(card)
      }
      $('ruleFinding').textContent=[
        'The private build and public upload have different rules. Try removing the sentence specific to PyPI.',
        'Both runs withheld the upload decision. The private build still had explicit permission. Missing evidence gives no permission to publish.',
        'Removing the definition of a release series left all three answers unchanged in both runs.'
      ][i]
    }
    const pilot=clause.failed[0].answers[0]
    $('rulePilot').textContent='The pilot stopped at its first call. Savant said no and cited the shorthand on line '+pilot.start+' of PEP 386. We required the full regular expression on lines 300–309, so this citation failed.'
    $('ruleUsage').textContent=clause.rows.map(row=>row.name+' · '+fmt(row.usage.input)+' in / '+fmt(row.usage.output)+' out').join('   /   ')+' tokens'
    buttons.forEach((b,i)=>b.onclick=()=>draw(i))
    draw(0)
  }
  clausePanel()
  function decisionPanel(){
    const scenarios=['Both proposals','Earlier only','Successor only','Omit 187–195']
    const questions=['Old grammar accepts it?','Private build allowed?','PyPI upload allowed?']
    const readings=['The old grammar ends after its optional post and development segments. It cannot consume the plus sign.',
      'The successor allows local labels on private builds. A validator applying this rule should accept this example.',
      'The successor gives PyPI a separate restriction. Accepting a private build does not authorize uploading it there.']
    let selected=0,focus=1
    const tabs=scenarios.map((name,i)=>{
      const b=make('button',name)
      b.onclick=()=>{selected=i;draw()}
      $('cases').append(b)
      return b
    })
    const buttons=questions.map((q,i)=>{
      const b=make('button','')
      b.append(make('span',q),make('strong',''))
      b.onclick=()=>{focus=i;draw()}
      $('verdicts').append(b)
      return b
    })
    function draw(){
      const {answers,input}=decision.calls[selected]
      tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)))
      buttons.forEach((b,i)=>{
        const value=answers[i].value
        const label={yes:'Yes',no:'No',unknown:'Unknown'}[value]
        b.lastChild.textContent=label+(answers[i].direct===false?' · indirect':'')
        b.classList.toggle('lost',!answers[i].direct)
        b.setAttribute('aria-pressed',String(i===focus))
      })
      const proof=$('reason')
      const pep=focus===0?386:440
      const a=answers[focus]
      proof.replaceChildren()
      if(a.state==='abstained'){
        proof.append(make('strong','Savant withheld a decision.'),
          make('p',selected===3?'This run omitted the paragraph that distinguishes private builds from PyPI uploads. A missing answer leaves the rule unresolved.':'This run excluded PEP '+pep+', the source requested for this check. Unknown is not a refusal or a permission.'))
      }else{
        const h=link(pep,a.start)
        h.href+='-L'+a.end
        h.textContent='PEP '+pep+' · lines '+a.start+'–'+a.end+' ↗'
        const explanation=a.direct?readings[focus]:'Savant still answered yes. This passage describes compatible patches. The explicit permission for private builds is in the removed paragraph, so we mark this answer as indirect.'
        const details=make('details','')
        details.append(make('summary','Read the cited lines'),make('pre',a.lines))
        proof.append(h,make('p',explanation),details)
      }
      $('record').textContent='Recorded Savant check · ' +fmt(input)+' input tokens. Select any answer to see its source. We restored the cited lines locally and wrote the explanations. These historical proposals describe the rules assessed here.'
    }
    draw()
    for(const item of decision.pair){
      const box=make('article','')
      box.append(make('small','Input position '+item.position+' / 729'),make('strong','PEP '+item.id),link(item.id,item.line))
      $('picked').append(box)
    }
    const query=$('decisionQuery')
    query.oninput=()=>{
      const hits=rank(index,query.value)
      $('decisionRanks').textContent=decision.pair.map(p=>'PEP '+p.id+' · '+rankText(p.id,hits)).join(' / ')
    }
    $('decisionTitle').onclick=()=>{query.value=titles[440];query.oninput()}
    $('decisionReset').onclick=()=>{query.value=query.defaultValue;query.oninput()}
    query.oninput()
  }
  decisionPanel()
  function semanticPanel(){
    const select=$('semanticPair')
    function show(){
      const pair=select.value.split('-').map(Number)
      const cards=$('semanticCards')
      cards.replaceChildren()
      for(const [key,title] of [['mean','Meaning'],['hybridMean','Meaning + keywords']]){
        const positions=pair.map(id=>semantic.ranking[key].indexOf(id)+1)
        const trials=semantic.rows.filter(t=>t.method===key)
        const box=make('article','')
        const matches=t=>t.picks.filter(p=>p.state==='matched')
        const hits=trials.filter(t=>matches(t).some(p=>p.previous===pair[0]&&p.replacement===pair[1])).length
        const label=make('strong',hits+' / '+trials.length+' orders')
        label.className='num'
        box.append(make('h3',title),make('p',pair.map((id,j)=>'PEP '+id+' · #'+positions[j]).join('  /  ')),label,
          make('p',positions.every(n=>n<=96)?'Both files made the cut.':'At least one file fell below rank 96.'),
          make('small',trials[0].available+' of 41 reference pairs retained · '+trials.reduce((n,t)=>n+t.matches,0)+' of 15 slots matched'))
        for(const [i,t] of trials.entries()){
          const line=make('p','Order '+(i+1)+' · ')
          for(const [j,p] of matches(t).entries()){
            if(j)line.append(' / ')
            line.append(make(p.previous===pair[0]&&p.replacement===pair[1]?'strong':'span',p.previous+' → '+p.replacement))
          }
          box.append(line)
        }
        cards.append(box)
      }
    }
    select.onchange=show
    show()
  }
  semanticPanel()
  function choicePanel(){
    const cases=[
      {
        name:'A patched Python package',
        intro:'Your team fixed a bug in version 1.0 without changing its API or ABI. The new label is 1.0+abc.5. What does this historical proposal explicitly permit?',
        source:decision.calls[3].answers[1],extra:decision.calls[0].answers[1],
        questions:['May the team use this local label for a private build?', 'May PyPI accept this local label?'],
        key:[[2,2],[0,1]],
        reason:'The first passage describes a version label. The added paragraph permits private use and explicitly bars PyPI from accepting it.',
        context:'Without a topic hint, Savant connected PEP 386 and PEP 440 in one read of 729 proposals. Neither proposal made the top 96 by opening similarity. The passages here come from separate follow-up checks. Removing nine lines left the upload question unresolved.',
        route:'#decision',link:'Inspect the four recorded checks'
      },
      {
        name:'A Django upgrade',
        intro:'A test suite uses assertFormsetError() with errors=None. The team plans to upgrade from Django 4.2 to 5.0, then 5.1. Which changes do these release notes establish?',
        source:lifecycle.corrections[1].evidence[2],extra:lifecycle.corrections[0].evidence[2],
        questions:['Does Django 5.1 remove the old method name?', 'Does Django 5.0 already remove support for errors=None?'],
        key:[[0,2],[0,0]],
        reason:'The 5.1 note concerns the method name. Passing None stopped working one release earlier. The added passage settles the second question without changing the first.',
        context:'Savant linked the introduction, a warning and a removal across 26 releases, but confused the two changes. We traced each change separately against the release notes. Both passages were available in the shorter input too.',
        route:'#upgrade',link:'Inspect the mixed timeline and its correction'
      }
    ]
    const labels=['Yes','No','Not established']
    const host=$('choices')
    let step=0
    const answers=[]
    function passage(row){
      const box=make('article','')
      const tag=make('span',(row.version?'Django '+row.version:'PEP 440')+' · lines '+row.start+'–'+row.end)
      tag.className='meta'
      box.append(tag,make('blockquote',(row.lines||row.text).replace(/\s+/g,' ').trim()))
      return box
    }
    function draw(){
      const i=Math.floor(step/2)
      const reveal=step%2===1
      const data=cases[i]
      const heading=$('choiceTitle')
      host.replaceChildren()
      if(!data){
        heading.textContent='What changed when you read more?'
        $('choiceStep').textContent='YOUR DECISIONS / 4 QUESTIONS'
        const changes=cases.reduce((n,c,k)=>n+c.questions.filter((q,j)=>answers[k*2][j]!==answers[k*2+1][j]).length,0)
        const score=side=>cases.reduce((n,c,k)=>n+c.key[side].filter((v,j)=>answers[k*2+side][j]===v).length,0)
        const stats=make('div','')
        stats.className='cols'
        for(const [title,count] of [['Choices changed',changes],['Matched first passages',score(0)],['Matched expanded passages',score(1)]]){
          const tile=make('article','')
          const number=make('strong',count+' / 4')
          number.className='num'
          tile.append(make('small',title),number)
          stats.append(tile)
        }
        host.append(stats,make('p','We selected these examples after the runs and wrote the answer key. A match means your choice agrees with our reading of the passages visible at that step. This is a personal exercise, not an accuracy estimate.'))
        for(const [k,c] of cases.entries()){
          const part=make('article','')
          part.append(make('h3',c.name))
          for(const [j,q] of c.questions.entries()){
            const pair=list=>list.map(row=>labels[row[j]]).join(' → ')
            const line=make('div','')
            line.append(make('strong',q),make('p','You · '+pair(answers.slice(k*2,k*2+2))),make('p','Source reading · '+pair(c.key)))
            part.append(line)
          }
          const route=make('a',c.link+' ↗')
          route.href=c.route
          part.append(make('p',c.reason),make('p',c.context),route)
          host.append(part)
        }
        const save=make('button','Save my four answers as CSV')
        save.onclick=()=>{
          const rows=[['Case','Question','First choice','Second choice','Changed','First reading','Second reading']]
          for(const [k,c] of cases.entries()){
            for(const [j,q] of c.questions.entries()){
              const a=answers[2*k][j],b=answers[2*k+1][j]
              rows.push([c.name,q,labels[a],labels[b],a===b?'No':'Yes',labels[c.key[0][j]],labels[c.key[1][j]]])
            }
          }
          const csv=rows.map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
          const a=make('a','')
          a.download='serendipity-four-questions.csv'
          a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
          a.click()
          setTimeout(()=>URL.revokeObjectURL(a.href),3000)
        }
        const restart=make('button','Start over')
        restart.onclick=()=>{step=0;answers.length=0;draw()}
        const actions=make('div','')
        actions.className='tools'
        actions.append(save,restart)
        const effects={corrected:0,reversed:0,resolved:0,deferred:0,other:0}
        for(const [k,c] of cases.entries()){
          for(const [j,key] of c.key[1].entries()){
            const a=answers[2*k][j], b=answers[2*k+1][j]
            if(a===b)continue
            if(b===2)effects.deferred++
            else if(a===2)effects[b===key?'resolved':'other']++
            else effects[b===key?'corrected':'reversed']++
          }
        }
        const audit=make('p','Using the expanded passages as a fixed reference, '+effects.corrected+' choices changed from wrong to right and '+effects.reversed+' from right to wrong. From “Not established”, '+effects.resolved+' moved to a match and '+effects.other+' to a mismatch. '+effects.deferred+' moved to “Not established”.')
        audit.id='choiceEffects'
        stats.after(audit,actions)
      }else{
        $('choiceStep').textContent='CASE '+(i+1)+' / 2 · '+(reveal?'ADDITIONAL EVIDENCE':'FIRST READING')
        heading.textContent=data.name
        const text=make('div','')
        text.className='cols'
        text.append(passage(data.source))
        if(reveal){
          const extra=passage(data.extra)
          extra.className='addedEvidence'
          extra.firstChild.prepend('NEW · ')
          text.append(extra)
        }
        host.append(make('p',data.intro),text,make('small',reveal?'Decide again with both passages. Your earlier choices are locked.':'Use only the passage shown. Choose “Not established” if the text does not settle the question.'))
        const picks=[]
        const next=make('button',!reveal?'Reveal another passage →':i===0?'Next case →':'Compare your decisions →')
        next.disabled=true
        next.className='primary'
        const choices=make('div','')
        choices.className='cols'
        for(const [j,q] of data.questions.entries()){
          const part=make('article','')
          const tools=make('div','')
          tools.className='tools'
          tools.setAttribute('role','group')
          tools.setAttribute('aria-label',q)
          part.append(make('strong',q))
          if(reveal)part.append(make('small','First choice · '+labels[answers[step-1][j]]))
          for(const [v,label] of labels.entries()){
            const pick=make('button',label)
            pick.setAttribute('aria-pressed','false')
            pick.onclick=()=>{
              for(const b of tools.children)b.setAttribute('aria-pressed',String(b===pick))
              picks[j]=v
              next.disabled=!data.questions.every((_,p)=>Number.isInteger(picks[p]))
            }
            tools.append(pick)
          }
          part.append(tools)
          choices.append(part)
        }
        next.onclick=()=>{answers.push(picks);step++;draw()}
        host.append(choices,next)
      }
      if(location.hash==='#judgment'){
        heading.focus({preventScroll:true})
        $('judgment').scrollIntoView()
      }
    }
    draw()
  }
  choicePanel()

  function guidedTour() {
    const panel=$('tour')
    const ids=index.ids
    const focus=chain.map(c=>c.id)
    const sample=order.slice(0,96)
    const missed=pairs.find(p=>threshold(p)>96)
    const lostPair=[missed.previous,missed.replacement]
    const positions=focus.map(id=>ids.indexOf(id)+1)
    const frames=[
      [6,'SEARCH BEFORE YOU KNOW THE TOPIC','What would you search for?', 'Each dot is a real Python proposal. We removed the headers, masked the numbers and shuffled all 729 records.', '729 proposals · 41 hidden links',ids,[]],
      [7,'SUBQ SAVANT / 2,880,599 INPUT TOKENS','Find four revisions of one design.', 'We gave Savant the processed archive in one call. No topic, no starting document. It picked these four positions in order.',positions.join(' → '),ids,focus],
      [6,'LOCAL CHECK / THREE LINKS','How Python describes a package.', 'The hidden headers confirmed each replacement. The proposals span 2001 to 2017.', 'PEP '+focus.join(' → '),ids,focus],
      [7,'FOLLOW THE EVIDENCE / TWO REVISIONS','Can a package omit the author’s email?', 'A second call read just those four records. Savant said a required field became optional. Its quote mentioned a version number.', 'A matching quote can miss the point.',ids,focus.slice(1,3)],
      [7,'SOURCE CHECK / PEP 345 · LINE 518','The change log settled it.', 'We checked the original change log. A validator using the old rule would reject a package for a field it could now omit.', '“Author-email (change to optional field)”',ids,focus.slice(1,3)],
      [6,'SAME TASK / SHORTER INPUT','Could 96 proposals do as well?', 'Yes. We selected files by opening similarity. Savant found the same sequence and quoted all four records in a follow-up call.', '74,933 input tokens across two calls',sample,focus],
      [7,'THE REST OF THE ARCHIVE','What else was still visible?', 'Only 10 of the 41 documented replacement pairs had both files in the shortlist. That measures availability, before any model makes a choice.', '10 intact pairs · 31 incomplete',sample,coverage(sample,labels).flatMap(p=>[p.previous,p.replacement])],
      [7,'ONE MISSING PAIR / PYTHON ENUMS','Two designs fell out together.', 'Two proposals for enumerations ranked 117th and 116th in this order. Neither made the shortlist.', 'PEP '+lostPair.join(' → ')+' · both excluded',sample,lostPair],
      [7,'SERENDIPITY / YOUR TURN','What would your search leave out?', 'Try the same 729 proposals. Change the cutoff, follow a connection and check the source behind it.', 'Explore all 41 documented links',ids,lostPair],
    ]
    const svg=$('field')
    function shape(type,attrs,text){
      const node=document.createElementNS('http://www.w3.org/2000/svg',type)
      for (const k in attrs)node.setAttribute(k,attrs[k])
      if(text)node.textContent=text
      return node
    }
    const xy=id=>{
      const n=ids.indexOf(id)
      return [24+n%27*18,24+Math.floor(n/27)*18]
    }
    const dots=ids.map(id=>{
      const [cx,cy]=xy(id)
      const dot=shape('circle',{cx,cy,r:3.7})
      svg.append(dot)
      return dot
    })
    const path=shape('g',{})
    svg.append(path)
    let at=0, timer
    const steps=$('tourSteps')
    function render(){
      const [duration,label,heading,copy,stat,kept,highlight]=frames[at]
      panel.dataset.step=at
      panel.dataset.seconds=duration
      const available=new Set(kept)
      $('tourHeading').textContent=heading
      $('tourCopy').textContent=copy
      $('tourLabel').textContent=label
      $('tourStat').textContent=stat
      $('tourPosition').textContent=String(at+1).padStart(2,'0')+' / 09'
      $('tourNext').textContent=at===frames.length-1?'Replay ↻':'Next →'
      $('tourBack').disabled=!at
      $('tourExplore').href=at<3?'#chain':at<5?'#legacy':at===5?'#chainComparison':'#coverage'
      $('tourExplore').textContent=at<3?'Inspect the chain':at<5?'See the original rule':at===5?'Check both runs':'Move the cutoff'
      for (const [i,btn] of [...steps.children].entries()) btn.setAttribute('aria-pressed',String(i===at))
      dots.forEach((dot,i)=>dot.setAttribute('class',available.has(ids[i])?'in':'out'))
      const trace=(group,color)=>{
        const points=group.map(id=>xy(id))
        const d=points.map(([x,y],i)=>{
          if(!i)return 'M'+x+' '+y
          const [u,v]=points[i-1]
          const bend=group.length===4 && i===3 ? 110 : 0
          return 'Q'+((u+x)/2+bend)+' '+((v+y)/2)+' '+x+' '+y
        }).join(' ')
        path.append(shape('path',{d,class:color,pathLength:1}))
      }
      path.replaceChildren()
      if (at===6) {
        for(const p of coverage(kept,labels)) trace([p.previous,p.replacement],'edge')
      } else if(highlight.length)trace(highlight,at===7?'absent':'edge')
      for(const [i,id] of highlight.entries()){
        const [cx,cy]=xy(id)
        const color=available.has(id)?'edge':'absent'
        path.append(shape('circle',{cx,cy,r:at===6?6:14,class:color}))
        if(at!==6)path.append(shape('text',{x:cx,y:cy,'text-anchor':'middle','dominant-baseline':'central'},String(i+1)))
      }
      svg.setAttribute('aria-label',kept.length+' documents in view. '+stat)
      if(timer){
        clearTimeout(timer)
        timer=setTimeout(()=>{
          if(at===frames.length-1)return pause()
          at++
          render()
        },duration*1000)
      }
    }
    function pause(){
      clearTimeout(timer)
      timer=null
      $('tourPlay').textContent='Play'
    }
    function go(i){pause();at=i;render()}
    frames.forEach(([duration,label],i)=>{
      const btn=make('button','')
      btn.setAttribute('aria-label','Step '+(i+1)+' · '+label)
      btn.title=label
      btn.onclick=()=>go(i)
      steps.append(btn)
    })
    $('tourBack').onclick=()=>go(Math.max(0,at-1))
    $('tourNext').onclick=()=>go((at+1)%frames.length)
    $('tourPlay').onclick=()=>{
      if(timer)return pause()
      if(at===frames.length-1)at=0
      timer=-1
      $('tourPlay').textContent='Pause'
      render()
    }
    panel.onkeydown=e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault()
        go(Math.max(0,Math.min(frames.length-1,at+(e.key==='ArrowRight'?1:-1))))
      }
    }
    function sync(){
      const open=location.hash==='#tour'
      panel.hidden=!open
      $('judgment').hidden=location.hash!=='#judgment'
      $('clause').hidden=location.hash!=='#clause'
      $('decision').hidden=location.hash!=='#decision'
      $('counter').hidden=location.hash!=='#counter'
      $('rematch').hidden=location.hash!=='#rematch'
      $('fusion').hidden=location.hash!=='#fusion'
      $('resolve').hidden=location.hash!=='#resolve'
      $('trail').hidden=location.hash!=='#trail'
      $('twice').hidden=location.hash!=='#twice'
      $('upgrade').hidden=location.hash!=='#upgrade'
      $('archiveName').textContent=location.hash==='#fusion'?'ARGUANA / HYBRID SEARCH':location.hash==='#clause'?'PYTHON / TWO PROPOSALS':location.hash==='#trail'?'HOTPOTQA / 2,556 ARTICLES':location.hash==='#twice'?'DJANGO / TWO DEADLINES':location.hash==='#resolve'?'ARGUANA / PAIRED REVIEW':location.hash==='#judgment'?'PYTHON + DJANGO / DECISIONS':location.hash==='#rematch'?'ARGUANA / SECOND TEST':location.hash==='#counter'?'ARGUANA / 2,322 REBUTTAL CANDIDATES':location.hash==='#upgrade'?'DJANGO / 26 RELEASES':'PYTHON DESIGN ARCHIVE / 729 PROPOSALS'
      if (open) {
        render()
        panel.scrollIntoView()
      } else {
        pause()
        if(location.hash==='#legacy')$('legacy').open=true
        if(['#fusion','#clause','#trail','#twice','#resolve','#judgment','#rematch','#counter','#upgrade','#decision','#legacy','#coverage','#chain','#chainComparison','#breadth','#search'].includes(location.hash))
          $(location.hash.slice(1)).scrollIntoView()
      }
    }
    window.addEventListener('hashchange',sync)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
    sync()
  }

  const steps=$('versions')
  function inspect(i){
    for(const [j,btn] of [...steps.children].entries())btn.setAttribute('aria-pressed',String(i===j))
    const item=chain[i]
    const {id,note,position,quote,line,original,start,header,change}=item
    const source=(n,caption)=>{
      const a=link(id,n)
      a.textContent=caption+' · L'+n+' ↗'
      return a
    }
    const record=make('article','')
    const location=make('span','MODEL INPUT / RECORD '+position+' OF 729')
    location.className='meta'
    record.append(location,make('h3','What Savant quoted'),make('blockquote',quote),
      source(line,'PEP '+id),make('small','Digits were masked with # and line breaks were joined. Headers were hidden.'))
    const evidence=make('article','')
    evidence.append(make('span',header?'HIDDEN HEADER / REPLACES '+chain[i-1].id:'ORIGINAL PROPOSAL'),
      make('h3',note),make('blockquote',original),source(start,'Read the original'))
    evidence.firstChild.className='meta'
    if(header)evidence.append(source(header,'Verify the replacement'))
    if(change){
      const detail=make('details','')
      detail.append(make('summary','Savant’s explanation'),make('p',change))
      evidence.append(detail)
    }
    $('sourceProof').replaceChildren(record,evidence)
  }
  function drawChain(){
    const ranks=rank(index,$('chainQuery').value)
    const n=Number($('chainLimit').value)
    const kept=chain.map(x=>ranks.indexOf(x.id)+1).map(r=>r>0&&r<=n)
    const links=kept.slice(1).filter((ok,i)=>ok&&kept[i]).length
    $('chainResult').textContent=kept.filter(Boolean).length+' / 4 files in view · '+links+' / 3 links intact'
    for(const [i,item] of chain.entries()){
      const btn=steps.children[i]
      btn.lastChild.textContent=rankText(item.id,ranks)+(kept[i]?' · kept':' · out')
      btn.lastChild.className=kept[i]?'meta':'lost'
    }
  }
  for(const [i,item] of chain.entries()){
    const btn=make('button','')
    btn.append(make('small',item.year+' · #'+item.position),make('strong','PEP '+item.id),make('span',''))
    btn.onclick=()=>inspect(i)
    steps.append(btn)
  }
  $('chainQuery').oninput=$('chainLimit').onchange=drawChain
  $('chainHint').onclick=()=>{
    $('chainQuery').value='package metadata'
    drawChain()
  }
  $('chainReset').onclick=()=>{
    $('chainQuery').value='replaces proposal'
    $('chainLimit').value='8'
    inspect(2)
    drawChain()
  }
  for (const [i,c] of comparisons.entries()){
    const row=make('tr','')
    const fields=[['729 complete bodies','729 openings','96 similar openings'][i],
      fmt(c.input),c.selected.every(Boolean)?c.selected.join(' → '):'No selection',
      c.stage||c.links+' / 3',c.stage?'Unscored':c.quotes+' / 4']
    fields.forEach((v,j)=>{
      const cell=make(j?'td':'th',v)
      cell.dataset.label=['First call','Total input','Selected PEPs','Links','Quotes'][j]
      row.append(cell)
    })
    $('chainRuns').append(row)
  }
  inspect(2)
  drawChain()
  let list=[],shown=false,first=null
  function rankText(id,results){
    const pos=results.indexOf(id)
    return pos<0?'no match':'#'+(pos+1)
  }
  function describe(results,n){
    const kept=results.slice(0,n)
    return target.map(id=>'PEP '+id+' · '+rankText(id,results)).join('     /     ')+'     ·     '+target.filter(id=>kept.includes(id)).length+' of 2 in view'
  }
  function outcome(results,n){
    const retained=coverage(results.slice(0,n),labels)
    const same=retained.some(p=>p.previous===target[0] && p.replacement===target[1])
    if(same)return 'Your search kept both of Savant’s sources. Did you expect these two to be related?'
    if(retained.length)return 'You kept a different pair, '+pairName(retained[0])+'. Savant chose a different topic. Both relationships are documented.'
    return 'No formal pair survived this cut. Other connections may still be worth investigating.'
  }
  function draw(){
    const n=Number($('limit').value)
    const hits=list.slice(0,n),pairs=coverage(hits,labels)
    $('count').textContent=hits.length+' of '+list.length+' matching proposals'
    $('hits').replaceChildren(...hits.map(id=>make('li','PEP '+id+' · '+titles[id])))
    $('hits').scrollTop=0
    $('matches').textContent=pairs.length+' / '+labels.length
    $('dots').replaceChildren(...labels.map(p=>{
      const item=make('span','')
      for(const id of [p.previous,p.replacement]){
        const part=make('i','')
        if(hits.includes(id))part.className='kept'
        item.append(part)
      }
      return item
    }))
    $('others').replaceChildren(...pairs.map(p=>{
      const a=link(p.replacement,p.line)
      a.textContent=pairName(p)+' · '+titles[p.replacement]+' ↗'
      return a
    }))
    $('other-box').hidden=!pairs.length
    if(shown)$('now').textContent='Current search · '+describe(list,n)
  }
  function run(q){
    $('query').value=q
    list=rank(index,q)
    draw()
  }
  $('form').onsubmit=e=>{e.preventDefault();run($('query').value.trim())}
  $('query').oninput=()=>{list=rank(index,$('query').value);draw()}
  $('limit').onchange=draw
  for(const b of document.querySelectorAll('[data-q]'))b.onclick=()=>run(b.dataset.q)
  function reveal(){
    if(shown)return
    shown=true
    first={q:$('query').value,n:Number($('limit').value),results:list.slice()}
    $('outcome').textContent=first.q.trim()?outcome(first.results,first.n):'No initial query. Try the topic Savant found.'
    $('before').textContent=first.q.trim()?'“'+first.q+'” · top '+first.n+' · '+describe(first.results,first.n):'Skipped'
    $('old').replaceChildren()
    for(const j of [1,0]){
      const article=make('article','')
      article.append(link(j===1?full.link.previous:full.link.replacement,full.sources[j].line),make('blockquote',full.quotes[j]))
      $('old').append(article)
    }
    $('head').replaceChildren(link(full.link.replacement,full.link.line))
    $('head').firstChild.textContent='Check the Replaces header at line '+full.link.line+' ↗'
    $('traces').replaceChildren()
    for(const arm of [null,...searches]){
      const rounds=arm?.rounds||[{files:index.ids,input:full.input}]
      const result=arm?rounds.at(-1).result.checked:full.link
      const row=make('tr','')
      row.append(make('th',!arm?'One reading':arm.mode==='open'?'Search · open':'Search · hinted'),
        make('td',rounds.map(x=>x.files.length).join(' → ')),
        make('td',rounds.map(x=>coverage(x.files,labels).length).join(' → ')),
        make('td',fmt(rounds.reduce((s,x)=>s+x.input,0))),
        make('td',pairName(result)+(result.line?' · header match':' · no header match')))
      Array.from(row.cells).forEach((cell,i)=>cell.dataset.label=document.querySelector('thead tr').cells[i].textContent)
      $('traces').append(row)
    }
    $('reveal').hidden=true
    $('story').hidden=false
    $('evidence').hidden=false
    draw()
    $('story').focus()
    $('story').scrollIntoView()
  }
  $('reveal').onclick=reveal
  $('hint').onclick=()=>{
    run('script dependencies')
    $('now').focus()
    $('lab').scrollIntoView()
  }
  $('reset').onclick=()=>{
    shown=false
    first=null
    $('story').hidden=true
    $('evidence').hidden=true
    $('reveal').hidden=false
    $('other-box').open=false
    $('limit').value='8'
    run('replaces proposal')
    $('query').focus()
    scrollTo(0,0)
  }
  run('replaces proposal')
  guidedTour()
}
const benchmarkCSS=readFileSync(import.meta.dir+'/benchmark.css','utf8')
const tokens=readFileSync('index.html','utf8').match(/:root \{[^}]+\}/)[0]
const data=JSON.stringify({index,labels,full,searches,titles,revision,chain,comparisons,order,breadth,decision,lifecycle,counter,rematch,resolution,changes,hops,semantic,clause,fusion}).replaceAll('<','\\u003c')
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Before the question · Serendipity</title>
<style>
${tokens}
@media(prefers-color-scheme:dark){:root{color-scheme:dark}}
:root[data-theme="light"]{color-scheme:light}:root[data-theme="dark"]{color-scheme:dark}
html{background:var(--canvas)}

*{box-sizing:border-box}body{background:transparent;color:var(--ink);font:var(--font);margin:0 auto;max-width:var(--width);padding:var(--gap);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
header,.row,form,.tools{display:flex;align-items:center;gap:var(--sm);flex-wrap:wrap}
header,.row{justify-content:space-between}header{padding-bottom:var(--gap);border-bottom:var(--rule)}header strong{font:var(--logo)}
h1,h2,h3,p,blockquote{margin:0}h1{font:var(--display)}h2,.num{font:var(--heading)}
main,section,article,aside,#others{display:grid;gap:var(--gap);min-width:0;align-content:start}
section,main{padding-block:var(--gap)}article,aside{background:var(--panel);padding:var(--gap);border:var(--rule);border-radius:var(--rad)}
.meta,li,td,th,blockquote{font:var(--meta)}.meta,a,.num,summary{color:var(--brand)}
button,input,select{font:inherit;min-height:var(--field-height);border:var(--rule);border-radius:var(--tiny);color:inherit;background:var(--panel);padding:var(--tiny) var(--sm);max-width:100%}
button,summary,select{cursor:pointer}button:hover,button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:var(--selected);outline-offset:var(--focus-gap)}
.primary{background:var(--key);color:var(--on-key);border-color:var(--key-edge)}
input{flex:1;min-width:min(100%,var(--col))}.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--col)),1fr));gap:var(--gap)}
ol{margin:0;padding-inline-start:var(--lg);height:var(--scroll);overflow:auto}
li{padding-block:var(--tiny);border-top:var(--rule)}li::marker,p,small{color:var(--muted)}
#dots{display:grid;grid-template-columns:repeat(41,1fr);gap:var(--icon-line)}
#dots span{display:grid;gap:var(--icon-line)}i{background:var(--line);height:var(--gap)}.kept{background:var(--brand)}
#story{border-top:var(--selected);outline:none}blockquote{border-inline-start:var(--selected);padding-inline:var(--sm)}.table{overflow:auto}table{width:100%;border-collapse:collapse}th,td{text-align:left;border-bottom:var(--rule);padding:var(--sm);white-space:nowrap}thead th{color:var(--brand)}
[hidden]{display:none}details[open]>summary{margin-bottom:var(--gap)}.tools button{font:var(--meta)}
#debateResult:not([hidden]){display:grid;gap:var(--gap)}
.debateStrip{display:grid;grid-template-columns:repeat(16,minmax(0,1fr));text-align:center;font:var(--meta)}
.debateStrip span{border-bottom:var(--rule);color:var(--muted)}
.debateStrip [data-state=matched]{border-bottom:var(--selected);color:var(--brand)}
#outsideSearch button{text-align:left;font:var(--meta)}
#outsideSearch button[data-correct=true]{color:var(--brand);border-color:var(--brand)}
#fusionStrips{display:grid;gap:var(--sm)}#fusionCase [data-outcome=hit] span{color:var(--brand)}#fusionCase [data-outcome=excluded] span{color:var(--warn)}#fusionCase .num,#fusion td{font-variant-numeric:tabular-nums}
#fusionSlots button[aria-pressed=true],#cutoffs button[aria-pressed=true],#routeSlots button[aria-pressed=true],#matchSlots button[aria-pressed=true]{background:var(--brand);color:var(--paper)}
#matchScores p{border-top:var(--rule);padding-top:var(--sm)}
#matchScores p[data-correct=true]{color:var(--brand);border-top:var(--selected)}
#matchScores strong,#debateScores strong{font:var(--display);color:var(--brand)}
#debateSlots button[aria-pressed=true],#replies button[aria-pressed=true]{background:var(--brand);color:var(--paper)}
#replies button{text-align:left;padding:var(--gap);line-height:1.55}
#rematch details p+p,#counter details p+p{margin-top:var(--sm)}
#choices{display:grid;gap:var(--gap);min-width:0}
#choices [aria-pressed=true]{background:var(--brand);color:var(--paper)}
#choices button:disabled{background:var(--panel);color:var(--muted);cursor:default}
#choices .addedEvidence{border-top:var(--selected)}
#editRule button[aria-pressed=true]{background:var(--brand);color:var(--paper)}
#ruleEdit.removed blockquote{color:var(--muted);border-color:var(--warn);text-decoration:line-through}
#ruleCalls .lost{border-color:var(--warn)}
#ruleCalls .lost .num{color:var(--warn)}
#ruleCalls pre{white-space:pre-wrap;overflow-wrap:anywhere;font:var(--meta)}
#ruleCalls details{min-width:0}
#ruleCalls details p{margin-block:var(--sm)}
#clause,#resolve,#judgment,#decision,#upgrade,#counter,#rematch{border-bottom:var(--rule)}
#changeNames button[aria-pressed=true],#forkControls button[aria-pressed=true],#histories button[aria-pressed=true]{background:var(--brand);color:var(--paper)}
#upgrade .milestone{display:grid;align-content:start;min-width:0;gap:var(--sm)}
#upgrade .milestone strong{font:var(--heading)}
#upgrade .milestone details,#pathEvidence>div>details{margin-top:var(--sm)}
#changeSteps label{display:flex;align-items:flex-start;gap:var(--sm);cursor:pointer}
#changeSteps input{appearance:auto;flex:none;min-width:auto;min-height:auto;margin:var(--tiny) 0;accent-color:var(--brand)}
#changeSteps details[open]{display:grid;gap:var(--sm)}
#changeSteps blockquote,#changeLicense,#extraCheck blockquote{font:var(--meta)}
#changeMenu{display:none}
#changeNames button,#changeLines button{overflow-wrap:anywhere}
#changeFile{min-width:0}
#checkLocal[open],#extraCheck[open]{display:grid;gap:var(--sm)}
#checkLocal[open]>summary,#extraCheck[open]>summary,#changeSteps details[open]>summary{margin-bottom:0}
#changeStatus h2{font:var(--heading)}
#trail,#twice{border-bottom:var(--rule)}
#trailAnswer,#trailSources article,#trailStory,#trail details[open]{display:grid;gap:var(--sm);min-width:0}
#trail details[open]>summary{margin:0}
#trail [aria-pressed=true]{background:var(--brand);color:var(--paper)}
#trail tr[aria-current=true]{color:var(--brand);background:var(--panel)}
#trail .lost{font:var(--meta);color:var(--warn)}
#changeSteps blockquote,#changeLicense,#upgrade blockquote,#djangoLicense{white-space:pre-wrap;overflow-wrap:anywhere}
#djangoLicense{font:var(--meta)}
#trials{grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
#cases button{flex:1 1 var(--field-label)}
#cases [aria-pressed=true]{background:var(--brand);color:var(--paper)}
#verdicts button{display:grid;gap:var(--sm);text-align:left;padding:var(--gap);border-radius:var(--rad);align-content:space-between}
#verdicts strong{font:var(--heading);color:var(--brand)}
#verdicts [aria-pressed=true]{border:var(--selected)}
#verdicts .lost strong{color:var(--warn)}
#reason,#journey[open]{display:grid;gap:var(--sm)}
#reason pre{white-space:pre-wrap;overflow-wrap:anywhere;font:var(--meta);margin:0}
#picked strong{font:var(--heading)}
@media (max-width:48rem){
  #verdicts button{display:flex;align-items:center;justify-content:space-between;padding:var(--sm)}
  #verdicts strong{font:var(--font)}
  #cases button{font:var(--meta);flex-basis:40%}
}
#chain{border-top:var(--selected);scroll-margin-top:var(--gap)}
.lead{font:var(--display)}
#metrics article{gap:var(--tiny)}
#budget{width:100%;min-width:0;margin:0;padding:0;accent-color:var(--brand);cursor:pointer}
#links{display:grid;grid-template-columns:repeat(41,minmax(0,1fr));gap:var(--tiny)}
#links button{min-height:var(--lg);padding:0;border-radius:var(--tiny)}
#links button[aria-pressed=true]{outline:var(--selected);outline-offset:var(--focus-gap)}
#pairProof article{background:var(--paper);gap:var(--tiny)}
#trials article{gap:var(--sm)}#trials strong{font:var(--heading)}#trials button{color:var(--brand);text-align:left}#trials span{font:var(--meta);color:var(--muted)}
#coverage button:disabled{opacity:.55;cursor:default}
#pairProof .lost{font:var(--meta)}
#versions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--sm)}
#versions button{display:grid;text-align:left;gap:var(--tiny);padding:var(--sm);font:var(--meta)}
#versions strong{font:var(--heading)}
#versions [aria-pressed=true]{border:var(--selected);background:var(--paper)}
.lost{color:var(--warn)}
#sourceProof article{gap:var(--sm)}
@media (max-width: 48rem) {
  #links{grid-template-columns:repeat(10,minmax(0,1fr))}
  #versions{grid-template-columns:repeat(2,minmax(0,1fr))}
  #metrics article{display:flex;align-items:center;justify-content:space-between}
  thead{position:absolute;clip-path:inset(100%);pointer-events:none}
  table,tbody,tr{display:block}tr{margin-block:var(--gap)}
  td,th{display:flex;justify-content:space-between;gap:var(--sm);white-space:normal;text-align:right;padding-inline:0}
  td::before,th::before{content:attr(data-label);color:var(--muted);text-align:left}
  th{color:var(--brand)}
}
#tour{border-bottom:var(--rule);padding:var(--gap);background:var(--paper);gap:var(--sm)}
#tour .stage{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--lg);align-items:center}
#tour .storyText{display:grid;gap:var(--gap);align-content:center}
#tourHeading{font:var(--display);text-wrap:balance}
#tourCopy{font:var(--font);font-size:var(--gap)}
#tourStat{border-top:var(--selected);padding-top:var(--sm);color:var(--brand);font:var(--heading)}
#tourSteps{display:flex;gap:var(--tiny)}
#tourSteps button{flex:1;padding:0;border:none;background:transparent;min-height:var(--lg)}
#tourSteps button::after{content:'';display:block;height:var(--tiny);background:var(--line);border-radius:var(--rad)}
#tourSteps [aria-pressed=true]::after{background:var(--brand)}
#tour .brand{font:var(--logo)}
#tourPlay{min-width:var(--art)}
#field{width:100%;display:block;background:var(--panel);border:var(--rule);border-radius:var(--rad)}
#field .in{fill:var(--muted);opacity:.65}
#field .out{fill:var(--line);opacity:.32}
#field .edge{color:var(--brand)}
#field .absent{color:var(--warn)}
#field g circle{fill:currentColor;stroke:var(--paper);stroke-width:var(--icon-line)}
#field text{font:var(--font);fill:var(--paper);font-weight:bold}
#field path{stroke:currentColor;stroke-width:var(--focus-gap);fill:none;stroke-linejoin:round}
#field path.absent{stroke-dasharray:.03 .025}
@media (prefers-reduced-motion:no-preference){
  #field>circle{transition:fill .4s,opacity .4s}
  #field path.edge{stroke-dasharray:1;animation:connect .85s ease-out}
  @keyframes connect{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
}
@media(max-width:48rem){
  #changeNames{display:none}
  #changeMenu{display:block;width:100%}
  #tour{padding:0 0 var(--gap)}
  #tour .stage{grid-template-columns:1fr;gap:var(--sm)}
  #tour .storyText{gap:var(--sm)}
  #tourHeading{font:var(--heading)}
  #tourCopy,#tourStat{font:var(--font)}
  #field{max-width:var(--col);justify-self:center}
}

${benchmarkCSS}
#lab > article,#lab > aside {border-radius:var(--rad)}
#search .row a {text-decoration:none;font:var(--meta)}
#search .row a:hover {text-decoration:underline}
#lab input[type=search] {border-radius:var(--circle)}
@media(max-width:44rem) {
  #archiveName {order:1;flex-basis:100%}
}
</style></head><body>
<header><strong>Serendipity</strong><span id="archiveName" class="meta">PYTHON DESIGN ARCHIVE / 729 PROPOSALS</span><button id="theme">Light / Dark</button><a hidden class="backLink" href="/benchmark">← All benchmarks</a></header>
<main>
<section id="judgment" hidden aria-label="Compare your decisions">
<div class="row"><span id="choiceStep" class="meta"></span><a href="#search">Search the archive ↓</a></div>
<h2 id="choiceTitle" tabindex="-1"></h2>
<div id="choices"></div>
<small>Two historical cases · Save a CSV at the end to keep your answers. Reloading clears this tab. No model calls.</small>
</section>
<section id="tour" hidden aria-label="One minute tour">
<div class="row"><span class="brand">Serendipity</span><span class="meta">SUBQ SAVANT / RECORDED RUNS</span><span id="tourPosition" class="meta"></span></div>
<div class="stage">
<div class="storyText" aria-live="polite" aria-atomic="true">
<span id="tourLabel" class="meta"></span><h2 id="tourHeading"></h2><p id="tourCopy"></p><div id="tourStat"></div>
</div>
<svg id="field" viewBox="0 0 516 516" role="img"></svg>
</div>
<div id="tourSteps" role="group" aria-label="Jump to scene"></div>
<div class="row"><div class="tools"><button id="tourBack">← Back</button><button id="tourPlay" class="primary">Play</button><button id="tourNext">Next →</button></div>
<div class="tools"><a id="tourExplore" href="#chain">Inspect the chain</a><a href="#search">Try your search ↓</a></div></div>
</section>
<section id="trail" hidden aria-label="Two articles per answer">
<div class="row"><span class="meta">HOTPOTQA / 12 QUESTIONS · SAVANT 1.4</span><a href="#counter">Try the harder-to-find objections →</a></div>
<h2>How much do you need to read?</h2>
<p id="trailHint"></p>
<div class="row"><div id="trailModes" class="tools" role="group" aria-label="Recorded inputs"></div>
<label>Question <select id="trailIndex"></select></label></div>
<div id="trailStory" aria-live="polite">
<h3 id="trailQuestion"></h3>
<div class="cols" id="trailSources"></div>
<article id="trailAnswer"></article>
</div>
<div class="row"><h3>All 12 questions</h3><button id="trailFormat" aria-pressed="false">Accept .s in citation IDs</button></div>
<p id="trailRule"></p>
<div class="table" tabindex="0" role="region" aria-label="Results across all questions">
<table><thead><tr><th>One call each</th><th>Articles</th><th>Input tokens</th><th>All sources available</th><th>Answer</th><th>+ articles</th><th>+ sentences</th></tr></thead><tbody id="trailTable"></tbody></table>
</div>
<p>With a specific question, widening search to 32 matched the full archive on the same seven answers and article sets. Both matched four exact sentence sets. A valid citation can still miss the point.</p>
<details><summary>How we scored these calls</summary>
<p>Each search pooled results for all 12 questions before one request. Ranks above are for the selected question. Another question can bring an article into the pool. Title expansion uses names found in the first eight results to fill up to 32 places per question.</p>
<p>We compare the normalized answer, then require the exact set of reference articles, then the exact set of reference sentences. A longer answer or a different valid explanation can score zero. We chose question 10 for this example after scoring. This small custom test uses public data that the model may have seen before.</p>
<p>Selected questions and renumbered excerpts from <a href="https://hotpotqa.github.io/" target="_blank" rel="noreferrer">HotpotQA</a> by Yang, Qi, Zhang et al. and Wikipedia contributors, under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Article links open current versions.</p>
</details>
</section>
<section id="counter" hidden aria-label="Counterargument test">
<div class="row"><span class="meta">ARGUANA / 16 CLAIMS · RECORDED SAVANT RUNS</span><a href="#search">Back to the Python challenge ↓</a></div>
<h2>Which objection actually answered the claim?</h2>
<a href="#trail">When is a wider search enough? Try 12 two-source questions →</a>
<a href="#rematch">New test · Let Savant search again on 16 different claims →</a>
<p>Each claim has a paired rebuttal in a public debate archive. We hid the pairings and asked Savant to find them. Try one before seeing the scores.</p>
<article>
<div class="row"><strong id="motion"></strong><small>Editorial paraphrases · English</small></div>
<p id="argument"></p>
<div class="cols" id="replies"></div>
<p role="status" id="response"></p>
</article>
<div id="debateResult" hidden>
<div class="row"><h3>How often did Savant pick the paired reply?</h3><small>✓ = exact match · claims 1 to 16, left to right</small></div>
<div class="cols" id="debateScores"></div>
<p id="debateSummary"></p>
<div class="tools" id="debateDifferences" role="group" aria-label="Claims where the two workflows differed"></div>
<div class="tools" role="group" id="debateSlots" aria-label="Check each claim"></div>
<article id="debateTrace" aria-live="polite"></article>
<a href="#resolve">Explore missed replies across all three samples →</a>
<article><h3>How deep would you need to search?</h3>
<p>For 14 claims the first BM25 result repeated the claim itself. Remove exact copies and change the limit for each claim. This recalculates access to the paired reply. The recorded model scores stay fixed.</p>
<div class="tools"><select id="debateDepth" aria-label="Search depth per claim"></select><span class="meta" id="debateBudget" role="status"></span></div>
<p id="debateAccess" role="status"></p>
</article>
<details><summary>How the comparison works</summary>
<p>We sampled 16 education and economics claims by hashing their IDs. We shuffled the 2,322 candidate texts from five topic areas by a separate hash. Savant read all candidates for all 16 claims in one request. BM25 produced 127 candidates by pooling the top eight per claim. The first call on these 127 candidates hit its 16,000-token output limit. We left it unscored and ran four groups of four claims, each with the same 127 candidates. We removed links and email addresses and replaced source IDs with numbers. The answer key stayed closed until both responses were saved.</p>
<p>After scoring, we removed exact copies of each claim and gave Savant the top 32 candidates separately for each claim, four claims per call. The sample and scorer stayed fixed.</p>
<p>A match means the archive paired these two texts. Other objections may also be valid. The workflows used different token budgets and question groupings. Input counts above exclude the unfinished call (39,560 input tokens). It measures matching for known claims. It cannot measure discovery without a topic.</p>
<p>Data from <a href="https://webis.de/data/arguana-counterargs.html" rel="noreferrer" target="_blank">Wachsmuth, Syed and Stein · ArguAna Counterargs ↗</a>, via BEIR. The example above was chosen after scoring. Counts cover all 16 claims.</p>
</details>
</div>
</section>
<section id="fusion" hidden aria-label="Hybrid search experiment">
<div class="row"><span class="meta">ARGUANA / INTERNATIONAL · 16 HELD-OUT CLAIMS</span><a href="#resolve">Earlier samples ↓</a></div>
<h2>Can a better search find the missing reply?</h2>
<p>We gave Savant the same four claims at a time. One request included all 1,899 replies. Two more requests each included 32 per claim. One ranked them by meaning alone. The other combined keyword and semantic search. The task was to pick the reply paired with each claim in the archive.</p>
<p id="fusionSummary"></p>
<div class="tools"><button id="schoolReply">10 · Rural schools</button><button id="climateReply">05 · Climate targets</button></div>
<div class="tools" id="fusionJump" role="group" aria-label="Cycle through claims by outcome"></div>
<div class="tools" id="fusionSlots" role="group" aria-label="Inspect one recorded claim"></div>
<article id="fusionCase" aria-live="polite"></article>
<small>Choose an outcome repeatedly to cycle through its claims. Numbers identify the recorded replies. A match verifies the archive pairing, not the strength of an argument.</small>
<h3>How much did each method read?</h3>
<div class="table" tabindex="0" role="region" aria-label="Usage by method">
<table><thead><tr><th>Input</th><th>Matched</th><th>Calls</th><th>Input tokens</th><th>Output tokens</th><th>Calls cut short</th></tr></thead><tbody id="fusionScores"></tbody></table>
</div>
<p id="fusionCommon"></p>
<aside aria-label="Search coverage simulator">
<div class="row"><h3>Which replies could reach the reader?</h3>
<div class="tools"><select id="fusionArchive" aria-label="Debate sample"></select><select id="fusionDepth" aria-label="Results to keep per claim"></select></div></div>
<small>Each position is one claim, from 1 to 16. ✓ means the paired reply survived. × means search excluded it. ? means the comparison pool lacks the reply. Changing the cutoff checks availability only. It never changes the recorded answers.</small>
<div id="fusionStrips"></div>
<p id="fusionLost" aria-live="polite"></p>
</aside>
<details><summary>Could search have kept the four earlier finds?</summary>
<p>In three earlier samples, Savant found four paired replies that ranked below the first 32 BM25 results. MiniLM alone retained all four in its top 32. Combining both rankings kept two. This checks availability only. No new model decisions were made on these four.</p>
<div class="table" tabindex="0" role="region" aria-label="Retrospective ranks">
<table><thead><tr><th>Sample</th><th>Claim</th><th>BM25</th><th>MiniLM</th><th>Combined</th><th>In top 32?</th></tr></thead><tbody id="priorRanks"></tbody></table>
</div>
</details>
<details><summary>How can I check this?</summary>
<p>We excluded texts seen in the three earlier samples, then took the first 16 remaining international claims in hash order. We removed exact copies of the claims, combined reciprocal ranks with equal weights and restored archive order before each request. Every missing answer counts as a miss. We fixed the requests locally before scoring. All three methods used Savant. The input budgets differ and training overlap is unknown.</p>
<p>With the public BEIR ArguAna files, run <code>bun fusion-study.mjs --verify PATH_TO_EXTRACTED/arguana</code> to check each request and rank. Run <code>bun fusion-study.mjs</code> for all answers, or <code>bun fusion-study.mjs --inspect PATH_TO_EXTRACTED/arguana 1</code> for claim 1 and its original replies.</p>
</details>
</section>
<section id="resolve" hidden aria-label="Search and full input together">
<div class="row"><span class="meta">ARGUANA / 16 NEW CLAIMS · SAVANT 1.4</span><a href="#rematch">See the earlier test ↓</a></div>
<h2>When should Savant take a second look?</h2>
<p>For each claim, Savant picked a rebuttal from 1,883 records and separately from the top 32 search results. If the full call left a gap, we used the search pick. When both gave different answers, Savant compared just those two originals. We fixed this rule before opening the answer key.</p>
<p id="routeSummary"></p>
<a href="#fusion">Try a stronger search on 16 unseen claims ↑</a>
<div class="table" tabindex="0" role="region" aria-label="Recorded answers and token counts">
<table><thead><tr><th>Workflow</th><th>Matched</th><th>Valid picks</th><th>Calls</th><th>Input tokens</th><th>Output tokens</th></tr></thead><tbody id="routeScores"></tbody></table>
</div>
<small>Workflows share calls. Each total includes the calls needed by that workflow. Top 96 is a separate control. Missing answers count as misses. Top 96 hit its output limit on claims 5–8.</small>
<div class="row"><h3>Trace one answer</h3><select id="routeFilter" aria-label="Filter by outcome"></select></div>
<div class="tools" role="group" aria-label="Inspect a claim" id="routeSlots"></div>
<article id="routeCase" aria-live="polite"></article>
<aside aria-label="Search coverage across three recorded samples">
<h3>What falls outside search?</h3>
<p>Change how many BM25 results each claim keeps. Open any excluded reply to see what Savant chose with the full archive. Only the search cutoff moves. The model answers stay fixed.</p>
<div class="tools" id="cutoffs" role="group" aria-label="Search results per claim"></div>
<div class="cols" id="outsideSearch" aria-live="polite"></div>
<small>Three samples of 16 claims each. The middle sample lacks one paired reply, so only 47 have ranks. The first sample removes exact copies per claim for ranking, the others remove copies across the sample. Archives and request sizes differ.</small>
</aside>
<p id="routeReplay"></p>
<details><summary>How was this scored?</summary>
<p>The first 16 law and politics queries in hash order are separate from the previous samples. We removed 15 exact copies from all inputs. Each workflow uses four claims per request, with 16,000 output tokens available. One extra request covers all disagreements. The same model chooses and reviews. A match is the exact paired record in the source archive. Another reasonable objection can score zero.</p>
<p>Inspect the claim and candidate texts in your own copy of the BEIR archive. For claim 4, run <code>bun resolve-study.mjs --inspect PATH_TO_EXTRACTED/arguana 4</code>.</p>
<p>Token budgets differ. This small test cannot separate model recall from evidence use. The two search controls share the same BM25 ranking. Neither represents every search system.</p>
<p><a href="https://webis.de/data/arguana-counterargs.html" target="_blank" rel="noreferrer">ArguAna Counterargs ↗</a> · Wachsmuth, Syed and Stein via BEIR</p>
</details>
</section>
<section id="rematch" hidden aria-label="A second test of paired objections">
<div class="row"><span class="meta">ARGUANA / 16 NEW CLAIMS · SAVANT 1.4</span><a href="#counter">Try the original debate ↑</a></div>
<h2>What if Savant could search again?</h2>
<a href="#resolve">Follow-up · See how the two answers work together ↑</a>
<p>We took a different part of the debate archive. We gave Savant four claims at a time and asked it to find the specific reply paired with each one. The two searches used the same selection prompt and 32 candidates each.</p>
<div class="cols" id="matchScores"></div>
<p>Scores count exact matches out of 16. A full-input call hit its output limit on claims 5–8. We kept missing answers in the denominator and finished the remaining groups without retrying any call. Claim 5 also has a missing source record. All three workflows score zero for it.</p>
<p id="matchCommon"></p>
<p>Revising the search changed which reply Savant picked on claim 11. It did not bring any more paired replies into reach. Only the full input recovered claims 4 and 10, ranked 463rd and 392nd. Both searches succeeded where the full input chose a different reply on claims 13 and 16.</p>
<div class="row"><h3>Inspect the differences</h3><select id="matchFilter" aria-label="Choose which claims to inspect"></select></div>
<div class="tools" role="group" id="matchSlots" aria-label="Select a claim"></div>
<article id="matchDetail" aria-live="polite"></article>
<a href="#resolve">Compare search cutoffs across all three samples ↑</a>
<details><summary>What changed between searches?</summary>
<p>The original search kept the 32 highest BM25 results per claim. For the revised search, Savant read each claim and its top three results, then proposed another query. We kept the first 24 results and filled the eight remaining places with new results from that query. The full input included all 1,717 candidates for each group of four claims. Fourteen exact copies of claims were removed from all three inputs.</p>
<p id="matchLimit"></p>
<p>The planning call counts toward the revised search. Token budgets differ. These are 16 claims from one public benchmark. Other replies may also be good objections. The test measures matching against the original pairings. It cannot establish whether the model had seen them in training.</p>
<p><a href="https://webis.de/data/arguana-counterargs.html" target="_blank" rel="noreferrer">ArguAna Counterargs ↗</a> · Wachsmuth, Syed and Stein via BEIR</p>
</details>
</section>
<section id="twice" hidden aria-label="Two changes to one Django method">
<div class="row"><span class="meta">DJANGO / 26 RELEASES · SAVANT 1.4</span><a href="#upgrade">See the original mistake ↓</a></div>
<h2 class="lead">One fix. Two deadlines.</h2>
<p>Django dropped an argument from password_reset(), then removed the function itself. Try the first fix and switch releases. Savant surfaced two cases beyond our four examples.</p>
<details id="checkLocal"><summary>Find these six names in a Python file</summary>
<p>Scan one .py file up to 1 MiB in this tab. Only line numbers and matching names appear. The page sends no file contents and the checklist omits your file details. Exact names also match comments and unrelated code, and can miss aliases.</p>
<div class="tools"><input id="changeFile" type="file" accept=".py" aria-label="Local Python file"><button id="clearChanges">Clear file</button></div>
<div class="tools" id="changeLines" role="status"></div>
</details>
<select id="changeMenu" aria-label="Choose a migration"></select>
<div class="tools" id="changeNames" role="group" aria-label="Choose a migration"></div>
<details id="extraCheck"><summary>Why this discovery earned no points</summary><p id="extraNote"></p><div class="cols" id="checkTimeline"></div></details>
<div class="row"><h3 id="changeStart"></h3><div class="tools"><label for="changeTarget">Target release</label><select id="changeTarget"></select></div></div>
<article id="changeStatus" aria-live="polite"></article>
<div class="cols" id="changeSteps"></div>
<div class="row"><small>Choices last until reload. These two checks cannot certify an upgrade.</small><button id="saveSteps">Download checklist</button></div>
<div class="row"><h2>Which input found both changes?</h2><span class="meta">FOUR SOURCE IDS PER MATCH</span></div>
<div id="changeArms" class="cols"></div>
<p id="changeFinding"></p>
<details><summary>How to read the scores</summary>
<p>We asked for a pattern without specifying a method to find. Each request included an automatically built index of words present in at least two warning releases and two removal releases. Savant could return up to four methods. A match requires one of four preselected names and both warning–removal pairs in order. The score only checks source selection. We kept password_reset and render_to_response outside the score. Neither was in the original key. We wrote the checklist after reading the sources.</p>
<p>The similarity shortlist follows the earlier study. The repeated-name filter keeps warning and removal paragraphs for recurring names. These are different token budgets and a small, familiar archive.</p>
<p id="pilotNote"></p>
<pre id="changeLicense"></pre>
</details>
</section>
<section id="upgrade" hidden aria-label="Django release histories">
<div class="row"><span class="meta">DJANGO / ONE METHOD, TWO CHANGES</span><a href="#search">Back to the Python challenge ↑</a></div>
<h2 class="lead">When did the method disappear?</h2>
<a href="#twice">Follow-up · Try the two-deadline checklist ↑</a>
<p>Savant connected three passages about <strong>assertFormsetError()</strong> in 26 Django releases. Can you spot the mismatch? Trace the argument and the method name separately.</p>
<div id="forkControls" class="tools" role="group" aria-label="Follow a change to assertFormsetError"></div>
<div id="forkPath" class="cols"></div>
<p id="forkNote" role="status"></p>
<details><summary>How Savant mixed up two changes</summary>
<p>Our first request included 4,523 shuffled paragraphs and no feature name. Savant returned no paths. With an index of recurring names, it proposed three paths. Two failed the release order or section check. The third linked three real passages about the same method. We checked them against the separate Django deprecation timeline and found two deadlines.</p>
<p>We tried sending all paragraphs with 2,330 candidate links. Savant returned no paths. The two corrections above are editorial readings of the release notes. All five paragraphs were also available in the shorter input. This example tests the meaning of the evidence.</p>
</details>
<div class="row"><h2>Can Savant choose better evidence?</h2><span class="meta">RECORDED FOLLOW-UP</span></div>
<p>We grouped passages by shared name and release order before sending them. Both runs found three matches, with no overlap. Start with CachedStaticFilesStorage to see how one missing paragraph made a whole group disappear.</p>
<div class="cols" id="histories"></div>
<article id="pathEvidence" aria-live="polite"></article>
<details><summary>What counts as a match?</summary>
<p>The same identifier must appear in three records in order, under What’s new, Features deprecated and Features removed. We check it against the separate deprecation timeline for the same two later releases. That timeline never entered either request. This checks the wording and versions. A shared name can refer to different behaviors.</p>
<p>The two grouped requests used the same question and release labels. The shorter input used TF-IDF to find the nearest earlier and later paragraphs for each deprecation. It ranked triples by the weaker similarity, skipping triples that did not fit. For both inputs we then grouped the eligible passages by identifier. These are two recorded answers. Changing the selection replays them locally.</p>
</details>
<details><summary>Source and license</summary><a href="https://github.com/django/django/tree/5.2/docs/releases" target="_blank" rel="noreferrer noopener">Django 5.2 archive ↗</a><pre id="djangoLicense"></pre></details>
</section>
<section id="clause" hidden aria-label="One sentence and three release checks">
<div class="row"><span class="meta">SERENDIPITY / EVIDENCE TEST</span><a href="#decision">How the two proposals surfaced →</a></div>
<h2 class="lead">What changes without this sentence?</h2>
<p>A team patches a package without breaking compatibility. Can it use <strong>1.0+abc.5</strong> internally and publish the same build on PyPI? Replay two rounds of Savant checks on historical Python proposals.</p>
<div class="tools" id="editRule" role="group" aria-label="Edit the evidence">
<button>Keep both documents</button><button>Remove the PyPI rule</button><button>Remove an unrelated definition</button>
</div>
<article id="ruleEdit"><div class="row"><strong id="ruleState"></strong><a id="ruleSource" target="_blank" rel="noopener"></a></div><blockquote id="ruleText"></blockquote></article>
<div class="cols" id="ruleCalls" aria-live="polite"></div>
<p id="ruleFinding"></p>
<details><summary>Check the experiment and the failed pilot</summary>
<p>The original discovery used 729 proposals. These follow-up checks used only PEP 386 and PEP 440. We selected this case after seeing the discovery. A semantic shortlist also recovered the pair.</p>
<p id="rulePilot"></p>
<p>We then explicitly required the complete expression. The answer key stayed fixed. We kept both documents, removed the PyPI sentence or removed a definition spanning three lines. Each request used the same questions. Round two reversed the order of calls. Only the PyPI check was expected to become unknown, and only when the PyPI rule was absent. Each source link opens the unedited original.</p>
<p id="ruleUsage" class="meta"></p>
</details>
<div class="row"><a href="#judgment">Try the decisions yourself →</a><a href="#search">Search the archive →</a></div>
</section>
<section id="decision" hidden aria-label="Recorded package decision">
<div class="row"><span class="meta">SERENDIPITY / FROM DISCOVERY TO DECISION</span><a href="#breadth">Compare the discovery runs ↓</a></div>
<h2 class="lead">Should the build pass?</h2>
<p>A team patched version 1.0 without changing its API or ABI. Their build is labeled <strong>1.0+abc.5</strong>. An old validator rejects it. Should the team change the validator? Does the same answer apply to PyPI?</p>
<p class="meta">Savant linked records 99 and 680 in one 2.88M-token read. Replay four separate checks. Omit lines 187–195 of PEP 440 to see which answer changes.</p>
<div class="tools" id="cases" role="group" aria-label="Choose the evidence Savant received"></div>
<div id="verdicts" class="cols" role="group" aria-label="Choose a decision to inspect its source"></div>
<article id="reason" aria-live="polite"></article>
<small id="record"></small>
<a href="#clause">Isolate the effect of one sentence in six follow-up checks →</a>
<details id="journey"><summary>How did Savant find the two proposals?</summary>
<p>Savant received 729 processed proposals (2,880,597 input tokens) in one request and picked five possible pairs. We withheld the headers, masked numbers and supplied no topic. Only one of these five matched a formal replacement. It led us to the local version rule. We chose the build example after seeing the pair.</p>
<div id="picked" class="cols"></div>
<p>These are positions in the third shuffle. The earlier and later proposals rank 270 and 545 by opening similarity. Ranking on complete bodies instead moves them to 295 and 114. Both selections omit both files at 96.</p>
<div class="tools"><input id="decisionQuery" type="search" maxlength="160" aria-label="Search the proposal bodies" value="package version number"><button id="decisionTitle">Try the successor’s title</button><button id="decisionReset">Reset query</button></div>
<p id="decisionRanks" role="status"></p>
<small>Local BM25 over the same masked bodies. The title hint uses the answer. It was unavailable during discovery.</small>
</details>
<details id="semantic"><summary>Can semantic search recover both discoveries?</summary>
<p>Yes, across two different shortlists. Each recovered one pair. Select a pair to see how often Savant named it. Each line lists all matches against the withheld headers.</p>
<div class="tools"><label for="semanticPair">Replacement pair</label><select id="semanticPair"><option value="386-440">386 → 440 · Version labels</option><option value="554-734">554 → 734 · Interpreters</option></select></div>
<div id="semanticCards" class="cols" aria-live="polite"></div>
<small>Retrospective check. We ranked all 729 masked bodies by MiniLM similarity and combined that ranking with TF-IDF for the second method. Savant saw the first 3,200 characters of each of the top 96, with five guesses per order. Each full-input pair in this comparison appeared in one of three full reads. The token budgets differ.</small>
</details>
<div class="row"><a href="#search">Try searching before the reveal ↓</a><a href="#tour">Watch the one-minute tour ↑</a></div>
</section>
<section id="search">
<div class="row"><span class="meta">01 / SEARCH BEFORE THE REVEAL</span><a href="#tour">60-second tour ↑</a><a href="#judgment">Try two decisions ↑</a><a href="#trail">Compare 12 two-source questions ↑</a><a href="#decision">Test a release decision ↑</a><a href="#upgrade">Check a Django upgrade ↑</a><a href="#counter">Find a rebuttal ↑</a><a href="#chain">Explore four revisions ↓</a></div>
<h1>What would you search for?</h1>
<p>Find a Python design that replaced an earlier one. You have 729 proposals and no starting topic. Can your search bring both designs into view?</p>
</section>
<div id="lab" class="cols">
<article><div class="row"><label for="query">Edit the example query</label><select aria-label="Results to keep" id="limit"><option value="8">Top 8</option><option value="21">Top 21</option><option value="32">Top 32</option><option value="100">Top 100</option><option value="729">All hits</option></select></div>
<form id="form"><input type="search" maxlength="160" id="query" placeholder="Enter English keywords" autocomplete="off"><button>Search</button></form>
<div class="tools"><span class="meta">Try</span><button data-q="rejected design">rejected design</button><button data-q="time zones">time zones</button><button data-q="package metadata">package metadata</button></div>
<div class="meta" id="count"></div><ol id="hits" tabindex="0" aria-label="Ranked proposals"></ol></article>
<aside><h2>Which pairs survived?</h2><div class="row"><span>Pairs with both files in view</span><strong id="matches" class="num" aria-live="polite"></strong></div>
<div id="dots" aria-hidden="true"></div>
<p>Each column is one documented replacement. A colored top half means the earlier file made the cut. The bottom half marks its successor.</p>
<details id="other-box" hidden><summary>Verify the pairs you found</summary><div id="others"></div></details>
<small>Local BM25 ranks processed bodies. The hidden Replaces headers are used only to score the selection. The headers cover formal replacements. They omit some competing designs.</small>
<button id="reveal" class="primary">Reveal Savant’s choice →</button>
<div id="story" tabindex="-1" hidden><section><div class="meta">02 / SUBQ SAVANT · ONE CALL · 2,880,593 INPUT TOKENS</div>
<h2>How should a script declare its dependencies?</h2>
<p>Savant found two designs without a topic hint. A local check corrected one source ID. How close was your search?</p>
<p id="outcome"></p><div><small>Search at reveal</small><div id="before"></div></div><button class="primary" id="hint">Try “script dependencies”</button>
<div id="now" class="meta" aria-live="polite" tabindex="-1"></div><a href="#evidence">Compare the sources ↓</a></section></div>
</aside></div>
<section id="evidence" hidden>
<div class="meta">03 / CHECK THE ORIGINALS</div>
<h2>PEP 722 → PEP 723</h2>
<p>The earlier proposal used a block headed by # Script Dependencies. The successor uses a typed metadata block. Savant attributed the second phrase to PEP 640. A local scan found that exact phrase only in PEP 723. The header confirmed the relationship separately.</p>
<div class="cols" id="old"></div><div id="head"></div>
<h2>What did the search planner keep?</h2>
<p>In a separate replay, Savant could choose four documents and issue two BM25 queries in each of two rounds before answering. Here is what reached each call.</p>
<div class="table" tabindex="0" role="region" aria-label="Recorded comparison"><table><thead><tr><th>Saved run</th><th>Files per call</th><th>Pairs in view / 41</th><th>Total input tokens</th><th>Checked answer</th></tr></thead><tbody id="traces"></tbody></table></div>
<p>File counts include partial documents. The pair count measures which files were available together, even if the relevant lines were missing. Each run was asked for just one pair.</p>
<p>The open search found a real competing design. <a href="https://github.com/python/peps/blob/${revision}/peps/pep-0460.rst#L141-L144" target="_blank" rel="noreferrer">PEP 460 credits PEP 461 ↗</a> even though the latter has no matching Replaces header. The hinted search reached the same pair as the full run with far fewer tokens. We wrote its hint after seeing that answer. Each route ran once.</p>
<nav id="next" class="row" hidden><a href="/atlas#deep">Trace the planner’s choices →</a><a href="/?demo=business">Try Beyond Search on sample notes →</a><a href="/app">Use your own documents →</a></nav>
</section>
<section id="chain">
<div class="row"><span class="meta">FOUR PROPOSALS / ONE DECISION</span><a href="#chainComparison">Compare saved runs ↓</a></div>
<h2 class="lead">Should a missing email block a package?</h2>
<p>Imagine a validator still rejecting packages without an author’s email. One revision made that check obsolete. Savant found this sequence among 729 Python proposals without a topic hint. We wrote the validator scenario afterwards.</p>
<div class="cols" id="metrics">
<article><small>Input tokens in one selection call</small><strong class="num">2,880,599</strong></article>
<article><small>Replacement links checked locally</small><strong class="num">3 / 3</strong></article>
<article><small>Exact quotes in a second call</small><strong class="num">4 / 4</strong></article>
</div>
<div class="row"><label for="chainQuery">Would your search keep that sequence?</label><strong class="meta" id="chainResult" role="status"></strong></div>
<div class="tools"><input type="search" id="chainQuery" value="replaces proposal" maxlength="160" aria-label="Local search for the chain">
<select id="chainLimit" aria-label="Chain results to keep"><option value="8">Top 8</option><option value="32">Top 32</option><option value="100">Top 100</option><option value="729">All hits</option></select>
<button id="chainHint">Try the topic</button><button id="chainReset">Reset</button></div>
<div id="versions" role="group" aria-label="Inspect a proposal"></div>
<small>Pick a proposal to compare the model’s quotation with the original. # marks the position in the shuffled input. Search ranks come from local BM25. Both endpoints must be in view to retain a link.</small>
<div id="sourceProof" class="cols" aria-live="polite"></div>
<details id="legacy"><summary>Where the old rule came from</summary>
<p>PEP 314 called the author email “${authorRule}” <a href="https://github.com/python/peps/blob/${revision}/peps/pep-0314.rst#L185-L189" target="_blank" rel="noreferrer">Read PEP 314 ↗</a></p>
<p>PEP 345 listed the change explicitly. A validator following that revision would accept a missing author email. Savant’s quotation from PEP 345 concerns the version number. The separate passage on line 518 supplies the evidence for the field change.</p></details>
<h2 id="chainComparison">Could a shorter input find the same sequence?</h2>
<p>Yes. Selecting 96 records by opening similarity found the same chain with 74,933 input tokens across two calls. Both checks saw the same four bodies. One noted a change to author email, the other highlighted new maintainer fields.</p>
<div class="table" role="region" tabindex="0" aria-label="Proposal chain comparison"><table><thead><tr><th>First call</th><th>Total input tokens</th><th>Selected PEPs</th><th>Links</th><th>Quotes</th></tr></thead><tbody id="chainRuns"></tbody></table></div>
<p>Each first call asked only for four record IDs. For four valid IDs, a second call read those four processed bodies to quote them and describe changes. All three conditions used the same task and selection budget. A selection limit means the model spent all 12,000 output tokens without a usable answer.</p>
<article id="coverage">
<a href="#breadth">Compare five predicted pairs per call ↓</a>
<div class="meta">BEYOND THE FIRST ANSWER / ALL 41 DOCUMENTED PAIRS</div>
<h2>Same chain. What else could you still discover?</h2>
<p>Both successful runs found the package history. The opening shortlist kept both ends of 10 of the archive’s 41 replacement pairs. Ranking by whole bodies kept 13 at the same cutoff. Move the cutoff or select any pair to see when both files enter the selection.</p>
<div class="row"><label for="budget">Files kept · <strong id="files"></strong></label><strong class="num" role="status" id="linkCount"></strong></div>
<div class="tools"><label for="selector">Rank proposals by</label><select id="selector"><option value="opening">Opening similarity</option><option value="body">Full-body similarity</option></select></div>
<input id="budget" type="range" min="1" max="729" value="96">
<div id="links" role="group" aria-label="Replacement pairs in fixed opening-similarity order"></div>
<div class="tools"><span class="meta" id="retention"></span><button id="originalBudget">Recorded 96</button><button id="maxBudget">All 729</button></div>
<div class="tools"><select id="pair" aria-label="Inspect a replacement pair"></select><span id="need"></span><button id="includePair">Include both</button></div>
<small id="seenPair" role="status"></small>
<div id="pairProof" class="cols"></div>
<small id="afterTitle"></small>
<small>How much does a hint help? Using each successor’s title as a separate BM25 query kept both files in the top eight for 23 of 41 pairs. These 41 searches use information revealed after grading.</small>
<small>Each square is a pair. Filled squares retain both files. Positions come from TF-IDF similarity of the first 1,000 characters or the complete processed bodies. Squares stay in the same order as you switch. Changing the cutoff previews file availability locally. It does not predict what Savant would find.</small>
</article>
<details><summary>What this trial can establish</summary>
<p>We knew the answer family when designing the test. There are two valid endings, 426 and 566. A formal replacement does not imply adoption. The other inputs used 450 characters per proposal or up to 3,200 characters per proposal for 96 records selected by opening similarity. Both included all four selected IDs.</p>
<p>Each method ran once. Our earlier attempt to select, explain and quote in one request exhausted its output budget. These scores check directed headers and literal quotes. They cannot establish the correctness of an explanation or a general advantage over retrieval.</p></details>
</section>
<section id="breadth">
<div class="row"><span class="meta">FIVE PAIRS / SAVED SAVANT CALLS</span><select id="selectedOrder" aria-label="Shuffled input order"></select></div>
<div class="row"><h2>Which links did Savant actually find?</h2><a href="#decision">What did PEP 386 → 440 change? ↑</a></div>
<p>We asked for five pairs without naming a topic. Compare the same shuffle across four inputs. A check means the later proposal explicitly lists the earlier one in its hidden Replaces header. Choose a checked pair to see both files at 96. The fourth column uses the full-body ranking. The others open the original ranking.</p>
<div class="cols" id="trials"></div>
<small id="trialSummary" role="status"></small>
<p>Across all three orders, the shortlist based on openings made the most matches, nine in 15 slots. It found the same three pairs each time. The three shorter methods together identified five distinct pairs. Full inputs identified three, including two absent from all nine shorter answers, PEP 554 → 734 and PEP 386 → 440. In a later test, two semantic shortlists recovered one each. <a href="#decision">Compare semantic search under the release decision ↑</a></p>
<article><h3>One link outside the shortlist</h3>
<p>In order 2, the full call paired PEP 554 with 734. Neither was among the 96. Both share a title, so a search with that title finds them at ranks 2 and 3. The model received neither title header.</p>
<p>The earlier proposal described a channel with two endpoints. The successor describes a queue. Savant returned the two IDs. We identified the API change.</p>
<div class="row" id="outside"><button id="seeOutside">Show order 2 ↑</button></div></article>
<details><summary>How we scored the answers</summary>
<p>All four inputs hide the headers and mask digits. We added the fourth comparison after seeing the first three. Both shortlists use up to 3,200 characters per file. One ranks proposals by their openings and the other ranks them by their complete processed bodies. Cue excerpts use up to 600 characters per file, prioritizing language about replacement. Each call had 16,000 output tokens. An exhausted budget has no score.</p>
<p>Pairs in view counts both files being present, even if a key passage was cut. Each directed match counts once per call. An unchecked suggestion may still point to a related design. The task tests one archive and one kind of relationship.</p></details>
</section>
<section><div class="row">
<span class="meta">SERENDIPITY / SAVED RUNS · 13 DEC 2026</span><button id="reset">Start again</button></div>
<details><summary>How this search works</summary>
<p>Sources are Python Enhancement Proposals by their respective authors, from <a href="https://github.com/python/peps/tree/${revision}" target="_blank" rel="noreferrer">python/peps ↗</a>. Every query stays here. The index contains word counts from the same 729 processed documents as the full request. It drops headers, lines containing @, URLs and digits. Search uses distinct English letter sequences of at least two characters, BM25 with k1 = 1.2 and b = 0.75, and original request order for ties. Only positive scores appear. This exercise measures file availability. It does not run an AI model. Source links open the pinned Python archive on GitHub.</p></details></section>
</main>
<script>
const terms=${terms.toString()},key=${key.toString()},rank=${rank.toString()},coverage=${coverage.toString()};
(${play.toString()})(${data})</script></body></html>`
for(const [,name] of html.matchAll(/var\((--[\w-]+)\)/g))assert(tokens.includes(name+':'))
assert(!html.split('<script>')[0].includes('—'))
const file='docs/before-the-question.html'
const output=html.replaceAll('—','\\u2014')
if(mode==='--verify') {
  assert.equal(fingerprint(await Bun.file(file).text()),fingerprint(output),'Stale public challenge')
  console.log('Verified the challenge HTML, 41 headers, search ranks and all three selections.')
} else await Bun.write(file,output)
