import {paperSearch} from './similarity.mjs'
import {paperReviewCsv,registrationDepths,registrationTraces,comparePaperSearch,pairVotes,sharedWordSearch,rankFromPair,reasonWords,possibleRegistrations,registrationAccess,contributionUnion,groupContributions,trialShortlists,registryInput,firstRepeatedPair,registrationHint,missingRegistrationChecks,referencePairs,registrationCoverage,tripleLists,splitPapers,localGroups,proposalDifferences,compareGroups,expandGroups,commonText,groupEvidence,groupInput} from './trial-groups.mjs'
import {trialInput, trialPeriods, trialOrder, trialSelections, combineTrialRuns, trialPapers, maskedPapers, trialCorpus, trialEvidence, reviewMarker, sharedRegistrations, hgncIndex, literatureWindow, revealFollowup, discoveryCandidates, targetAtlas,
  noveltyLabel, reviewRecords, targetPrompt, literatureKeys, targetLeads} from './targets.mjs'

import {compareInput} from './vault.mjs'

export function showReasonWords(check, reason, source, t) {
  const el = (tag, text = '') => {
    const item = document.createElement(tag)
    item.textContent = text
    return item
  }
  const box = el('div')
  box.className = 'recordField reasonWords'
  if (!check.words.length) {
    box.append(el('small', t('No words from the explanation appear in both masked starting records.',
      '説明に含まれる語のうち、起点の2件に共通する語はありません。')))
    return box
  }
  box.append(el('b', t('Check Savant’s explanation', 'Savantの説明と照合')))
  box.append(el('small', t('We check up to three of the rarest words shared by both starting papers and the explanation.',
    '起点の2件と説明に共通する語から、出現件数が少ない順に3語まで選びます。')))
  for (const row of check.records) {
    const record = el('div')
    const title = el('div', row.proposed ? 'Savant · ' : t('Alternative · ', '別候補 · '))
    title.append(source(row.id))
    record.append(title)
    for (const word of check.words) {
      const hit = row.present.includes(word)
      const label = el('span', (hit ? '✓\u00a0' : '×\u00a0') + word)
      label.className = hit ? 'in' : 'out'
      label.lang = 'en'
      label.translate = false
      record.append(label, '\u2002')
    }
    box.append(record)
  }
  const detail = el('details')
  detail.append(el('summary', t('Read Savant’s explanation', 'Savantの説明を読む（英語原文）')))
  const text = el('p')
  text.className = 'citation-context'
  text.lang = 'en'
  text.translate = false
  for (const token of reason.split(/([a-z]+)/i)) {
    text.append(check.words.includes(token.toLowerCase()) ? el('mark', token) : token)
  }
  detail.append(text, el('small', t('We rank other papers by all words the starting pair shares and show the first one outside the proposal. Filtering may remove words that appear in the original abstract.',
    '起点の2件に共通する全単語で順位を付け、提案に含まれない最上位の論文を別候補として表示します。前処理で原文の語が消えることがあります。')))
  box.append(el('small', t('✓ Present   × Absent in masked text. Check the trial ID separately.',
    '✓ あり　× なし。照合対象は前処理後の文です。登録番号も確認してください。')), detail)
  return box
}

export function rankedAlternatives(ranked, reference, source, t) {
  const make = (tag, text = '') => {
    const n = document.createElement(tag)
    n.textContent = text
    return n
  }
  const panel = make('details')
  panel.className = 'pairRanking'
  const match = reference && ranked.findIndex(r => reference.has(r.id))
  const label = !reference ? t('No single shared trial ID','起点の登録番号を1つに特定できません') :
    !reference.size ? t('No other record with this ID','同じ登録番号の別の資料はありません') :
    match < 0 ? t('No same-ID record ranked','同じ登録番号の資料は順位外です') :
    t('First other record with this ID at #'+(match+1),'同じ登録番号の別の資料は最上位で'+(match+1)+'位です')
  panel.append(make('summary',t('Rank by shared words','共通語で順位付け')+' · '+label))
  panel.append(make('p',t('Start with the same two papers. Each word they share adds more weight when it appears in fewer records. Only positive scores count. Trial IDs are checked after ranking.',
    '起点の2件で共通する語のうち、使われている資料が少ない語ほど大きく加点します。得点が正の資料だけを並べ、順位が決まってから登録番号を照合します。')))
  if (!ranked.length) {
    panel.append(make('small',t('No other paper scored above zero.','加点された資料はありません。')))
    return panel
  }
  const list = make('div'), controls = make('div'), count = make('b')
  controls.className = 'rankActions'
  count.setAttribute('aria-live','polite')
  let offset = 0
  function move(label, target) {
    const button = make('button',label)
    button.type = 'button'
    button.onclick = () => { offset = target(); draw() }
    controls.append(button)
    return button
  }
  const previous = move(t('Previous','前へ'),()=>offset-8)
  const next = move(t('Next','次へ'),()=>offset+8)
  if (match >= 8) move(t('Go to #'+(match+1),(match+1)+'位へ'),()=>Math.floor(match/8)*8)
  controls.append(count)
  function draw() {
    list.replaceChildren()
    const end = Math.min(offset+8, ranked.length)
    previous.disabled = !offset
    next.disabled = end === ranked.length
    count.textContent = (offset+1)+'–'+end+' / '+ranked.length
    ranked.slice(offset,end).forEach(({id,words},i) => {
      const row = make('div')
      row.className = 'rankCandidate'
      const text = make('span',words.join(' · '))
      text.translate = false
      row.append(make('b','#'+(offset+i+1)),source(id),text)
      if (reference?.has(id)) {
        row.classList.add('sameTrial')
        row.append(make('b',t('Same trial ID','登録番号が一致')))
      }
      list.append(row)
    })
  }
  panel.append(make('small',t('Up to three of the rarest shared words are shown for each record.',
    '各資料について、出現頻度が低い共通語を最大3語表示します。')),controls,list)
  draw()
  return panel
}

export function paperCoverage(pool,report,candidate,query,limit) {
  const ids=new Map(report.publications.flatMap(p=>p.keys.map(k=>[k,p.work])))
  const notes=reviewRecords(pool,report).map(r=>({
    path:literatureKeys(r).map(k=>ids.get(k)).find(Boolean),
    text:[r.title,r.date,r.text].join('\n'),
  }))
  const ranked=compareInput(notes,query,'bm25',Infinity)
  const ranks=new Map(ranked.map((r,i)=>[r.path,i+1]))
  const available=new Map(notes.map(n=>[n.path,n.text]))
  const items=[]
  for(const p of candidate.passages){
    if(p.signal==='registry')continue
    const rank=ranks.get(p.work)??null
    items.push({work:p.work,url:p.url,sentence:p.sentence,rank,review:p.review,
      included:rank!==null && rank<=limit,matched:!!available.get(p.work)?.includes(p.sentence)})
  }
  const count=rows=>new Set(rows.map(r=>r.work)).size
  return {query,limit,total:notes.length,ranked:ranked.length,works:count(items),
    retained:count(items.filter(r=>r.included)),passages:items.filter(r=>r.included&&r.matched).length,items}
}

function save(name, data, type='application/json') {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

function link(url,label) {
  const a=document.createElement('a')
  a.href=url
  a.textContent=label
  a.target='_blank'
  a.rel='noopener noreferrer'
  return a
}

async function lookup(provider,query) {
  const response=await fetch('/research',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({approved:true,provider,query})})
  if (!response.ok) throw Error(provider)
  return response.json()
}

export function targetWorkspace({el,t,button,field,workspace,pool,screen,question}) {
  const details=label=>{
    const d=el('details')
    d.append(el('summary',label))
    return d
  }
  const note=text=>el('p',text)
  const check=()=>{
    const input=el('input')
    input.type='checkbox'
    return input
  }
  const title=t('Target evidence','標的の根拠')
  const labels={
    unresolved:t('Unresolved','判定保留'),established:t('Established target','対象疾患で既報あり'),
    indication:t('New indication to investigate','別疾患で既報あり・新たな適応の候補'),
    emerging:t('Emerging evidence','関連研究が増加'),overlooked:t('Revisit a past lead','過去の候補を再検討'),
    potential:t('Potentially novel within the checked sources','確認範囲内で新規の可能性'),
  }
  const year=el('input')
  year.type='number'
  year.min='1800'
  year.max=String(new Date().getUTCFullYear()-1)
  year.placeholder=t('Optional','任意')
  year.id='targetYear'
  const history=details(t('Historical backtest · set before searching','年代別の検証・検索前に設定'))
  history.append(field(t('Last publication year to show','最初に表示する出版年の上限'),year),
    note(t('Leave blank for a normal search. Pick up to three earlier symbols before seeing later matches. Uses current metadata and search rankings, not a historical database snapshot.',
    '通常検索では空欄にしてください。後年の文献を見る前に、当時の候補を最大3件選びます。検索順位と書誌情報は現在のものです。')))
  let reference, referenceHash, selectedYear, timer, pendingPairs, revision=0
  const assessments=new Map()
  const reviewUpdates=new Set()
  const watches=new Map()
  let linkedPapers=[],pairPanel
  const judgmentLabel=value=>value==='related'?t('Likely related','関連の可能性が高い'):
    value==='separate'?t('Likely separate','別の試験と考える'):t('Needs review','要確認')
  function stop() {
    pendingPairs?.abort()
    pendingPairs=pairPanel=undefined
    linkedPapers=[]
    watches.clear()
    stopWatch()
  }
  function stopWatch() {
    reviewUpdates.clear()
    clearInterval(timer)
    timer=undefined
    revision++
  }
  function clear() {
    stop()
    selectedYear=undefined
    assessments.clear()
  }
  function start() {
    selectedYear=year.value ? Number(year.value) : undefined
  }
  function attach(records) {
    let added=0
    for (const r of records) {
      if (workspace.add('External/'+r.provider.replaceAll(' ','-')+'-'+r.id+'.txt',
        [r.title,r.date,r.url,r.kind||'Abstract',...(r.review?[reviewMarker]:[]),r.text].join('\n'),r.url,literatureKeys(r),r.kind==='Article body')) added++
    }
    return added
  }
  function cite(p) {
    const box=el('blockquote')
    box.append(link(p.url,[p.date,p.work,p.review?t('Review article','総説'):''].filter(Boolean).join(' · ')),note(p.sentence))
    return box
  }
  function reading(p){
    return {work:p.work,date:p.date,sentence:p.sentence,url:p.url,judgment:'pending',comment:''}
  }
  function reviewPassage(p,row) {
    const box=cite(p)
    const rating=el('select'),comment=el('input')
    rating.setAttribute('aria-label',t('Your reading of this passage','原文の読み取り')+' · '+p.work)
    for(const [key,en,ja] of [['pending','Not reviewed','未確認'],['supports','Supports','支持'],['challenges','Challenges','反証'],['unclear','Unclear','判断保留'],['unrelated','Unrelated or ambiguous identity','対象が異なる、または不明']])
      rating.add(new Option(t(en,ja),key))
    rating.value=row.judgment
    comment.value=row.comment
    rating.onchange=()=>{row.judgment=rating.value}
    comment.placeholder=t('Which claim and what limits?','対象の主張と留意点')
    comment.setAttribute('aria-label',comment.placeholder+' · '+p.work)
    comment.maxLength=500
    comment.oninput=()=>{row.comment=comment.value}
    box.append(rating,comment)
    return box
  }
  function historical(q,coverage) {
    if (!selectedYear) return false
    const run=literatureWindow(pool,selectedYear)
    const {registry,undated,future,overlap,unidentified}=run.counts
    screen.replaceChildren(el('h3',t('Historical backtest through ','年代別の検証・出版年の上限 ')+run.cutoff),
      note(q+' · '+t('Earlier works / symbols · ','前期の文献 / 記号 · ')+run.before.unique+' / '+run.before.candidates.length),
      note(t('Current records may have been edited. Later mentions alone do not confirm a prediction. The cutoff applies only to this panel.',
        '取得した文献は出版後に修正された可能性があります。後年の言及だけでは予測の正しさを判断できません。年の指定はこの欄だけに適用します。')))
    const chosen=new Set(), reveal=button(t('Lock picks and reveal later evidence','候補を確定して後年の根拠を表示'),()=>{
      const result=revealFollowup(run,[...chosen])
      const reviews=new Map()
      result.reviews=[]
      screen.append(note(t('Cumulative mentions in completed 1, 3 and 5 year windows. Each window uses only records available by publication year. Open a year to inspect the texts.',
        '出版年で区切り、終了した1年、3年、5年の各期間で言及した文献を累計します。年を開くと原文を確認できます。')))
      reveal.disabled=true
      for (const input of screen.querySelectorAll('input')) input.disabled=true
      const hits=list=>list.filter(r=>r.later).length+' / '+list.length
      screen.append(el('h4',t('Mentioned again · your picks / most frequent','後年にも言及あり・選んだ候補 / 前期の頻出候補')),
        note(hits(result.chosen)+' · '+hits(result.baseline)),
        note(t('Later works · ','後期の文献 · ')+result.laterWorks),
        note(t('Excluded records (registry / invalid date / future / no stable ID) and overlapping works · ',
          '除外した記録（試験登録 / 日付不明 / 未来 / 識別子なし）と重複文献 · ')+[registry,undated,future,unidentified,overlap].join(' / ')))
      for (const [list,label] of [[result.chosen,t('Chosen','選択')],[result.baseline,t('Frequency baseline','頻出順')]]) {
        for (const {symbol,later,history} of list) {
          const d=details(label+' · '+symbol+' · '+(later?.works||0))
          for(const {through,total,works,passages} of history){
            const window=details((run.cutoff+1)+'–'+through+' · '+(total?works.length+' / '+total:t('No records','文献なし')))
            for(const p of passages)window.append(cite(p))
            d.append(window)
          }
          if(!history.length)d.append(note(t('No complete year yet.','まだ1年分の観察期間がありません。')))
          if (!later) d.append(note(t('No later match in this search.','今回の検索では後期の一致なし。')))
          else {
            d.append(note(t('Association or increase / null or unchanged · ','関連・増加 / 関連なし・変化なし · ')+
              later.evidence.positive+' / '+later.evidence.negative))
            if(reviews.has(symbol))d.append(button(t('Review with your pick','選択した候補で確認'),()=>{
              const original=reviews.get(symbol)
              original.open=true
              original.scrollIntoView({block:'center'})
            }))
            else {
              const item={symbol,passages:later.passages.map(reading)}
              reviews.set(symbol,d)
              result.reviews.push(item)
              for(const [i,p] of later.passages.entries())d.append(reviewPassage(p,item.passages[i]))
            }
          }
          screen.append(d)
        }
      }
      screen.append(button(t('Save backtest JSON','年代別の検証をJSONで保存'),()=>save('backtest.json',{query:q,coverage,...result})))
      reveal.scrollIntoView({block:'center'})
    })
    reveal.disabled=true
    for (const c of run.before.candidates) {
      const select=check()
      select.onchange=()=>{
        if (select.checked) chosen.add(c.symbol)
        else chosen.delete(c.symbol)
        reveal.disabled=!chosen.size
        for (const input of screen.querySelectorAll('input')) input.disabled=!input.checked && chosen.size>=3
      }
      const d=details(c.symbol+' · '+c.works)
      for (const p of c.passages) d.append(cite(p))
      screen.append(field(t('Pick ','候補に追加 ')+c.symbol,select),d)
    }
    screen.append(reveal)
    return true
  }

  function registryReview(all){
    const targets=all.filter(p=>!p.codes.length)
    const donors=all.filter(p=>p.codes.length===1)
    if(!targets.length||donors.length<9||donors.length>1999)return
    const panel=details(t('Trace a missing registration · English abstracts','登録番号のない論文を照合・英文抄録'))
    panel.id='registryReview'
    const target=el('select'),scope=el('select'),view=el('div')
    for(const [i,p] of targets.entries())target.add(new Option(p.title,String(i)))
    scope.add(new Option(t('Up to eight closest papers','類似度上位8本まで'),'top'))
    scope.add(new Option(t('Up to four trial pairs','試験ごとに2本ずつ、最大4組'),'paired'))
    scope.add(new Option(t('All papers with one number','番号が1つの論文すべて'),'all'))
    const history=new Map()
    const compact=({title,url,work,codes})=>({title,url,work,codes})
    function draw(){
      const paper=targets[target.selectedIndex]
      const masked=commonText(maskedPapers([paper,...donors]))
      const references=donors.map((p,i)=>({id:i+1,text:masked[i+1].text})).filter(r=>r.text)
      const query={id:'Q1',text:masked[0].text}
      view.replaceChildren(link(paper.url,paper.title+' ↗'))
      if(!query.text||references.length<2){
        view.append(note(t('Not enough shared English words to compare.','共通する英単語が不足しています。')))
        return
      }
      const ranked=paperSearch([query,...references])([0]).results
      const ids=ranked.slice(0,8).map(r=>references[r.i-1].id)
      const nearest=ranked.length<2||ranked[1].rank===ranked[2]?.rank?[]:ids.slice(0,2)
      const source=id=>donors[id-1]
      const ranks=new Map(ranked.map((r,i)=>[references[r.i-1].id,i+1]))
      const repeated=firstRepeatedPair(ids.map(id=>({id,work:source(id).work,code:source(id).codes[0]}))).map(r=>r.id)
      const result=(name,refs,reason,container=view)=>{
        const records=refs.map(source)
        const code=registrationHint(paper.work,records)
        const header=el('p')
        header.append(el('b',name+' · '),code?link('https://clinicaltrials.gov/study/'+code,code+' ↗'):
          refs.length?t('Different numbers','番号が異なります'):t('No suggestion','候補なし'))
        container.append(header)
        if(reason)container.append(note(t('Unverified explanation · ','未確認の説明・')+reason))
        const references=records.map((r,i)=>{
          const rank=ranks.get(refs[i])??null
          const line=el('p')
          const position=rank?t('Rank '+rank,rank+'位'):t('Unranked','順位なし')
          line.append(position+' · ',link(r.url,r.title+' ↗'),' · '+r.codes[0])
          container.append(line)
          return {...compact(r),rank}
        })
        return {code,references}
      }
      const local=result(t('Two closest papers','類似度上位2本'),nearest)
      const alternative=details(t('Check repeated numbers in the top eight','上位8本で重複する番号を確認'))
      const extra=result(t('First number to appear twice','最初に2回現れた番号'),repeated,null,alternative)
      alternative.append(note(t('Two reports can agree on the wrong trial. Check the source paper before relying on this lead.',
        '別の試験の番号が2回現れることもあります。元の論文で確認してください。')))
      view.append(alternative)
      const key=target.value+'-'+scope.value
      const candidates=references.map(r=>({...r,code:source(r.id).codes[0],work:source(r.id).work}))
      const order=[...ranks.keys()]
      const pairsForQuery=()=>trialShortlists([query],candidates,[order])[0]
      let selected=ids
      if(scope.value==='paired'){
        selected=pairsForQuery()
        view.append(note(t('We combine TF-IDF and BM25 rankings locally and keep two reports per trial. The numbers stay on this device. The first pair may be unrelated.',
          '端末内でTF-IDFとBM25の順位を組み合わせ、試験ごとに2本を選びます。登録番号は送信しません。最初の組が別の試験に関する場合もあります。')))
        if(!selected.length){
          view.append(note(t('No matching papers share a number. Try a broader search or choose another input.',
            '検索に該当した論文に同じ番号の組がありません。検索範囲を広げるか、別の照合範囲を選んでください。')))
          return
        }
        const pairs=details(t('Check the proposed pairs','選ばれた組を確認'))
        for(let i=0;i<selected.length;i+=2)result(t('Pair ','候補 ')+(i/2+1),selected.slice(i,i+2),null,pairs)
        view.append(pairs)
      }
      const records=scope.value==='all'?references:references.filter(r=>selected.includes(r.id))
      if(records.length<2){
        view.append(note(t('Fewer than two matches. Try all papers.','一致する論文が2本未満です。全件を選択してください。')))
        return
      }
      const included=new Set(records.map(r=>r.id))
      const possible=possibleRegistrations(candidates.filter(r=>included.has(r.id)))
      const total=possibleRegistrations(candidates)
      if(!possible){
        view.append(note(total?t('No two papers in this input share a trial number. Try four pairs or all papers. Nothing was sent.',
          '選んだ範囲には同じ登録番号を持つ2本がありません。最大4組か全件を選んでください。送信はしていません。'):
          t('No two references share a trial number. Expand the collection first. Nothing was sent.',
            '参照論文全体で同じ登録番号を持つ2本がありません。論文を追加してください。送信はしていません。')))
        return
      }
      view.append(note(t('Trial numbers shared by two or more papers · '+possible+' of '+total+' retained. This checks coverage only.',
        '2本以上で一致する登録番号は、全'+total+'件のうち'+possible+'件が候補に残ります。元の論文との一致は未確認です。')))
      const input={questions:[query],records}
      let corpus
      try{corpus=registryInput(input).corpus}
      catch{view.append(note(t('Check the masked text and size.','マスキングした文章と容量を確認してください。')));return}
      const preview=details(t('Exact text for Savant','Savantへの送信内容'))
      const page=el('select'),content=el('blockquote')
      for(const r of [query,...records])page.add(new Option(String(r.id)+' · '+(r===query?paper.title:source(r.id).title)))
      const update=()=>{content.textContent=(page.selectedIndex?records[page.selectedIndex-1]:query).text}
      page.onchange=update
      update()
      preview.append(field(t('Paper','論文'),page),content)
      view.append(note(t('One query and '+records.length+' references. Only the displayed masked words and internal IDs are sent. Review for sensitive details.',
        '照合する1本と参照先'+records.length+'本です。送信対象は表示したマスキング後の語と整理番号だけです。機密情報の有無を確認してください。')),preview)
      const prior=history.get(key)
      if(prior){
        if(prior.invalid)view.append(note(t('Invalid references. No number assigned.','参照先が不正のため番号の候補はありません。')))
        else{
          const model=result('Savant',prior.refs,prior.reason)
          if(model.code){
            const paired=scope.value==='paired'?selected:pairsForQuery()
            const {available,secondRank,inputs}=registrationAccess(model.code,candidates,order,prior.refs,[ids,paired])
            model.coverage={available,secondRank,nearest:inputs[0],paired:inputs[1]}
            const check=details(t('Could a shorter list preserve this lead?','候補を絞ってもこの手がかりは残る？'))
            check.append(note(t('Local check of the suggested number only. No extra request. The source paper may concern a different trial.',
              '提案された番号を端末内だけで照合しました。追加送信はありません。元の論文は別の試験を扱っている可能性があります。')))
            check.append(el('p',t(available+' references share this number. ', 'この番号を記載した参照論文は'+available+'本です。')+
              (secondRank?t('Two appear by rank '+secondRank+'.','類似度の上位'+secondRank+'本で初めて2本そろいます。'):t('Fewer than two are ranked.','順位が付いた論文は2本未満です。'))))
            inputs.forEach(({count,exactPair},i)=>{
              const list=i?t('Up to four pairs','最大4組'):t('Top eight','上位8本')
              check.append(el('p',list+' · '+t(count+' matching papers',count+'本が一致')+' · '+
                (exactPair?t('Both citations retained','引用した2本が残ります'):count>=2?t('Another pair is available','別の組が残ります'):t('No pair possible','組を作れません'))))
            })
            view.append(check)
          }
          if(new Set([model.code,local.code,extra.code].filter(Boolean)).size>1)view.append(note(t('Conflicting suggestions. Check the source records.','候補が異なります。原資料を照合してください。')))
          if(nearest.some(id=>prior.refs.includes(id)))view.append(note(t('Both methods used at least one of the same sources.','両方式が同じ論文を参照しています。')))
          view.append(button(t('Save suggestions and source links (JSON)','候補と出典を保存（JSON）'),()=>save('registration-review.json',
            {paper:compact(paper),scope:scope.value,count:records.length,possibleRegistrations:{retained:possible,total},local,firstRepeat:extra,model,
              ...(scope.value==='paired'?{pairs:Array.from({length:selected.length/2},(_,i)=>
                selected.slice(i*2,i*2+2).map(id=>compact(source(id))))}:{}),reason:prior.reason,verified:false})))
        }
        return
      }
      const consent=check(),status=note('')
      status.role='status'
      const cancel=button(t('Stop waiting','待機を中止'),()=>pendingPairs?.abort())
      cancel.hidden=true
      const send=button(t('Review cost and compare','料金を確認して照合'),async()=>{
        if(pendingPairs||!consent.checked||!send.isConnected)return
        try{if(!workspace.confirmPairs(corpus,true))return}
        catch{status.textContent=t('Check the rates in settings.','設定で単価を確認してください。');return}
        const job=new AbortController()
        pendingPairs=job
        scope.disabled=target.disabled=send.disabled=consent.disabled=true
        consent.checked=cancel.hidden=false
        status.textContent=t('Comparing papers…','照合中です。')
        try{
          const {suggestions}=await workspace.linkTrials(input,job.signal,false,true)
          if(job.signal.aborted||!panel.isConnected)return
          history.set(key,suggestions[0])
          draw()
        }catch{
          status.textContent=t('No verified answer. The call may be billed. No automatic resend.','回答を確認できません。課金される可能性があります。自動再送はしません。')
        }finally{
          cancel.hidden=true
          scope.disabled=target.disabled=consent.disabled=false
          if(pendingPairs===job)pendingPairs=undefined
        }
      })
      send.disabled=true
      consent.onchange=()=>send.disabled=!consent.checked
      view.append(field(t('I can share this masked text with SubQ.','この文章をSubQに共有できます。'),consent),send,cancel,status)
    }
    panel.ontoggle=()=>{
      if(!panel.open)return
      panel.ontoggle=null
      target.onchange=scope.onchange=draw
      panel.append(note(t('Start with one paper missing a trial number. Two other reports must cite the same number to suggest a registry entry. Verify it before use. Original records stay unchanged. This check ignores the period filter.',
        '試験登録番号のない論文を1本選びます。ほかの2本が同じ番号を引用したときだけ候補を表示します。使用前に原文を確認してください。元の資料は変更しません。発表時期の絞り込みは適用しません。')),
        field(t('Paper without a number','登録番号のない論文'),target),field(t('Savant input','Savantの照合範囲'),scope),view)
      draw()
    }
    return panel
  }

  function pairReview(snapshot) {
    const panel=details(t('Find related papers with Savant','Savantで同じ試験の論文を探す'))
    panel.id='trialPairReview'
    panel.append(note(t('Check whether papers describe one trial. Choose publication periods to look for groups of three or more. Up to five suggestions per call. Try the local registration check first.',
      '同じ試験を扱う可能性がある論文を最大5組探します。発表時期を指定すると3本以上の組も探せます。まず端末内で登録番号を照合してください。')))
    const scopeLabel=scope=>{
      if(scope==='split')return t('Local split and merge','端末内で4分割して統合')
      if(scope==='words')return t('Local two-word search','端末内の2語検索')
      if(scope==='local')return t('Local TF-IDF · all papers','端末内TF-IDF・全論文')
      if(scope==='expanded')return t('64 + 64 similar papers','上位64件と類似論文64件')
      if(scope==='all')return t('All abstracts','全件')
      if(scope.includes('-'))return t('Ranks '+scope.replace('-','–'),scope.replace('-','〜')+'位')
      return t('Top '+scope,'上位'+scope+'件')
    }
    const year=el('select')
    year.id='trialYear'
    year.add(new Option(t('Any two papers','任意の2件'),''))
    const mode=el('select')
    mode.id='trialGrouping'
    mode.add(new Option(t('Pairs','2本ずつ照合'),'pairs'))
    mode.add(new Option(t('Groups of three or more · English','3本以上をまとめて照合・英文のみ'),'groups'))
    const modeField=field(t('Compare','照合方法'),mode)
    modeField.hidden=true
    const periodLabel=p=>p.period==='earlier'?t('Earlier','前期'):t('Later','後期')
    const prepare=button(t('Preview abstracts locally','送信する抄録を端末内で確認'),()=>{
      const all=trialPapers(pool,snapshot)
      const today=new Date().toISOString().slice(0,10)
      if(year.length===1){
        const dated=trialPeriods(all,Number(today.slice(0,4))-1,today)
        const years=[...new Set(dated.map(p=>Number(p.date.slice(0,4))))].sort((a,b)=>a-b)
        for(const y of years.slice(0,-1).reverse())
          year.add(new Option(t('Through '+y+' vs '+(y+1)+' onward',y+'年までと'+(y+1)+'年以降'),String(y)))
        if(year.length>1)prepare.before(field(t('Publication periods','論文の発表時期'),year))
      }
      const cutoff=Number(year.value)
      modeField.hidden=!cutoff
      const grouped=!!cutoff&&mode.value==='groups'
      const eligible=cutoff?trialPeriods(all,cutoff,today):all
      const masked=maskedPapers(eligible)
      try { trialCorpus(masked) }
      catch(e) {
        const warning=e.message==='paper contents'
          ? t('Check the text for sensitive information or unexpected formatting.','機密情報や想定外の書式がないか確認してください。')
          : t('Use 2–2,000 eligible abstracts totaling at most 8 MB.','抄録2〜2,000件、合計8 MB以内で検索してください。')
        output.replaceChildren(note(t('Eligible abstracts · ','対象の抄録 · ')+masked.length+' · '+warning))
        return
      }
      prepare.disabled=true
      const stripped=grouped?commonText(masked):[]
      if(grouped&&(eligible.length<10||stripped.some(r=>!r.text))){
        output.replaceChildren(note(t('Each paper needs English words shared by at least ten papers. Try pairs or a larger English collection.',
          '全論文に、10本以上で使われる英単語が必要です。2本ずつ照合するか、英文の資料を増やしてください。')))
        return
      }
      const byWork=new Map(stripped.map((r,i)=>[eligible[i].work,r]))
      const positions=new Map(eligible.map((p,i)=>[p.work,i]))
      let index
      function neighborsOf(ids){
        index??=paperSearch(stripped)
        return index(ids).results
      }
      function candidateFor(g,run){
        const choice=neighborsOf(g.members.map(p=>positions.get(p.work)))[0]
        if(!choice)return null
        const {work,title,date,codes,url}=eligible[choice.i]
        return {work,title,date,codes,url,inSelection:run.works.includes(work),decision:'pending'}
      }
      const ranking=grouped?stripped.map(r=>({period:r.period,sentences:[r.text]})):masked
      const order=masked.length>32?trialOrder(ranking):[]
      const depths=grouped&&order.length>32?registrationDepths(eligible,order):[]
      const scope=el('select')
      scope.id='trialScope'
      const selections=trialSelections(order,eligible.length)
      if(grouped&&order.length>=64&&eligible.length>128){
        const expanded=expandGroups(stripped,order)
        if(expanded.size===128)selections.set('expanded',expanded)
      }
      for(const [key,set] of selections){
        if(cutoff&&set&&new Set([...set].map(i=>eligible[i].period)).size<2)continue
        scope.add(new Option(scopeLabel(key),key))
      }
      scope.selectedIndex=0
      const runs=[],decisions=[]
      const result=el('div'),history=el('div'),previewArea=el('div')
      history.id='trialHistory'
      const update=()=>reviewUpdates.forEach(refresh=>refresh())
      function present(container,pair) {
        container.append(el('small',scopeLabel(pair.scope)+' · '+t('Savant’s interpretation · unverified','Savantの解釈・未確認')),note(pair.reason))
        const grid=el('div')
        grid.className='reviewSources'
        for(const s of pair.sources){
          const cell=el('section')
          if(s.period)cell.append(el('small',periodLabel(s)+' · '+s.date))
          cell.append(link(s.url,s.id+' · '+s.title+' ↗'),el('small',t('Original text · ','原文 · ')+s.position),el('blockquote',s.excerpt))
          for(const code of s.codes)cell.append(link('https://clinicaltrials.gov/study/'+code,code+' ↗'))
          if(!s.codes.length)cell.append(note(t('No NCT number found','NCT番号の記載なし')))
          grid.append(cell)
        }
        container.append(grid)
      }
      function renderResults() {
        const {pairs,steps}=combineTrialRuns(runs)
        history.replaceChildren(el('b',t('Distinct pairs · ','重複を除いた組 · ')+pairs.length))
        for(const [i,s] of steps.entries()){
          const line=note(scopeLabel(s.scope)+' · '+t(s.added+' new · '+s.repeated+' repeated · '+s.excluded+' excluded',
            '新規 '+s.added+'組・再登場 '+s.repeated+'組・除外 '+s.excluded+'組'))
          if(s.samePeriod)line.append(el('small',t(' · '+s.samePeriod+' excluded for being in the same period.','・うち同じ時期の論文同士のため除外 '+s.samePeriod+'組')))
          if(i&&s.added)line.append(el('small',t(' · Both papers were available for the first time in '+s.newlyAvailable+' of the new pairs.',
            '・新規のうち'+s.newlyAvailable+'組は、今回初めて両方の論文がそろいました。')))
          if(s.previouslySeparate)line.append(el('small',t(' Previously sent in separate requests · '+s.previouslySeparate,
            ' うち、別々の回に送った論文の組は'+s.previouslySeparate+'組です。')))
          history.append(line)
        }
        const oldCount=decisions.length
        while(decisions.length<pairs.length)decisions.push({decision:'pending',note:''})
        linkedPapers=pairs.map((p,i)=>({...p,decision:decisions[i].decision}))
        update()
        result.replaceChildren(note(t('Check both original papers. A matching registration may refer to another study. A missing match does not establish independence. Save before changing the search.',
          '両方の原論文を確認してください。登録番号は別の試験への言及かもしれません。候補に挙がらない論文も独立とは限りません。検索を変更する前に保存してください。')))
        if(pairs.length)result.append(note(t('Target reports include linked pairs and judgments. Free-text notes stay in the comparison JSON.',
          '標的レポートには関連する組と判断を含めます。検討メモは照合結果のJSONだけに保存します。')))
        const labels={
          missing:t('Missing registration · unverified','登録番号が不足・未確認'),
          multiple:t('Multiple registrations · review needed','複数の登録番号・要確認'),
          shared:t('Same NCT number · check participants','NCT番号が一致・参加者を確認'),
          different:t('Different NCT numbers · check the discrepancy','NCT番号が異なるため要確認'),
        }
        for(const [i,pair] of pairs.entries()){
          const origins=[pair,...pair.alsoFound].map(p=>scopeLabel(p.scope)).join(' / ')
          const card=details((i+1)+' · '+labels[pair.status]+' · '+origins)
          card.open=i===oldCount
          card.id='linkedPaper'+i
          if(pair.separate)card.append(note(t('Earlier requests included both papers, but never together. Check the link against the originals.',
            'これまで別々に送った論文が初めて同じ入力に入りました。原文で関連を確認してください。')))
          present(card,pair)
          for(const other of pair.alsoFound){
            const alternative=details(t('Compare excerpts · ','原文を比較 · ')+scopeLabel(other.scope))
            present(alternative,other)
            card.append(alternative)
          }
          const choice=el('select')
          for(const v of ['pending','related','separate'])choice.add(new Option(judgmentLabel(v),v))
          choice.value=decisions[i].decision
          choice.onchange=()=>{
            decisions[i].decision=linkedPapers[i].decision=choice.value
            update()
          }
          const memo=el('textarea')
          memo.value=decisions[i].note
          memo.oninput=()=>decisions[i].note=memo.value
          card.append(field(t('Your judgment','自分の判断'),choice),field(t('Review note · local only','検討メモ・端末内のみ'),memo))
          result.append(card)
        }
        result.append(button(t('Save comparison with notes and excerpts (JSON)','判断、メモ、原文をJSONで保存'),()=>save('paper-pairs.json',{
          version:2,searchedAt:snapshot.searchedAt,query:snapshot.query,abstracts:eligible.length,
          ...(cutoff?{cutoff,excludedDates:all.length-eligible.length,periods:eligible.map(({work,period,date})=>({work,period,date}))}:{}),
          excluded:steps.reduce((n,s)=>n+s.excluded,0),steps,pairs:pairs.map((p,i)=>({...p,...decisions[i]})),
        })))
      }
      const browse=details(t('Start with one known paper · local search','1本を起点に端末内で検索'))
      const start=el('select'),hits=el('div')
      start.id='knownPaper'
      hits.id='knownResults'
      let focusGroup
      function showNeighbors(){
        hits.replaceChildren()
        if(!start.value)return
        const i=Number(start.value)
        const matches=neighborsOf([i])
        const source=eligible[i]
        hits.append(link(source.url,source.title+' ↗'))
        if(focusGroup){
          const others=focusGroup.members.filter(m=>m.work!==source.work)
          const ranks=others.map(m=>matches.find(r=>eligible[r.i].work===m.work)?.rank)
          hits.append(note(ranks.includes(undefined)?
            t('At least one other member shares no weighted words with this paper.','同じ組の中に、起点と共通する語に重みが付かない論文があります。'):
            t('All other proposed members appear by rank '+Math.max(...ranks)+'.','提案された組のほかの論文は'+Math.max(...ranks)+'位までにそろいます。')))
        }
        const status=note('')
        status.role='status'
        const list=el('ul')
        let cursor=0
        function more(){
          const end=Math.min(matches.length,cursor+8)
          for(;cursor<end;cursor++){
            const {i:j,rank}=matches[cursor]
            const p=eligible[j]
            const row=el('li')
            row.append(el('small','#'+rank+' · '+p.date+' '),link(p.url,p.title+' ↗'))
            if(focusGroup?.members.some(m=>m.work===p.work))row.append(el('b',t(' · In this group','・この組に含まれる論文')))
            row.append(button(t('Search from here','ここから検索'),()=>openSearch(j)))
            row.append(button(t('Use both as starting papers','この2本から検索'),()=>openPair(i,j)))
            list.append(row)
          }
          status.textContent=matches.length?t('Showing '+cursor+' of '+matches.length+' papers with similar wording.','共通する語がある'+matches.length+'本中'+cursor+'本を表示中です。'):
            t('No other paper shares weighted terms with this paper.','重みのある語が一致する論文はありません。')
          next.hidden=cursor>=matches.length
        }
        const next=button(t('Show more papers','続きを表示'),more)
        hits.append(status,list,next)
        more()
      }
      function openSearch(i,group){
        focusGroup=group
        browse.open=true
        start.value=String(i)
        showNeighbors()
        browse.scrollIntoView({block:'start'})
        start.focus({preventScroll:true})
      }
      start.onchange=()=>{focusGroup=undefined;showNeighbors()}
      const pairPanel=details(t('Search from two papers · local only','2本の論文から端末内で検索'))
      pairPanel.id='pairLookup'
      const savedPairs=new Map()
      const pairResults=el('div'),pairControls=el('div')
      const first=el('select'),second=el('select')
      const papers=new Map(eligible.map(p=>[p.work,p]))
      const source=work=>link(papers.get(work).url,papers.get(work).title+' ↗')
      const pairKey=(a,b)=>[a,b].sort((x,y)=>x-y).join(',')
      let activePair,exportPairs,rankedPair,pairWords
      function pairReport(row){
        return {...row,...comparePaperSearch(eligible,row.seeds,row.hits,runs)}
      }
      function reportPairs(){
        const rows=[...savedPairs.values()].map(pairReport)
        const ids=new Set(rows.flatMap(r=>[...r.hits,...r.missing,...r.comparisons.flatMap(c=>c.additional)]))
        return {rows,sources:[...ids].map(id=>{
          const {work,title,url,date,codes}=papers.get(id)
          return {work,title,url,date,codes}
        })}
      }
      function showPairResult(){
        pairResults.replaceChildren()
        const saved=savedPairs.get(activePair)
        if(!saved)return
        const r=pairReport(saved)
        const list=(title,ids)=>{
          if(!ids.length)return
          const box=details(title+' · '+ids.length)
          box.ontoggle=()=>{
            if(!box.open||box.childElementCount>1)return
            let next=0
            const more=button(t('Show more','続きを表示'),append)
            function append(){
              more.remove()
              for(const id of ids.slice(next,next+10)){
                const p=papers.get(id)
                const line=el('p')
                line.append(source(id))
                for(const code of p.codes)line.append(' ',link('https://clinicaltrials.gov/study/'+code,code+' ↗'))
                box.append(line)
              }
              next+=10
              if(next<ids.length)box.append(more)
            }
            append()
          }
          pairResults.append(box)
        }
        pairResults.append(el('b',t('Saved search','保存した検索')+' · '+r.terms.join(' + ')),
          note(r.completed.length?t('Already run when saved','保存時点で実行済み')+' · '+r.completed.map(scopeLabel).join(' / '):
            t('Saved before the first group comparison.','最初のグループ照合の前に保存しました。')))
        list(t('Search matches','検索結果'),r.hits)
        const other=r.code?new Set(r.reference.filter(id=>!r.seeds.includes(id)).map(id=>positions.get(id))):null
        pairResults.append(rankedAlternatives(rankedPair,other,i=>source(eligible[i].work),t))
        if(r.code){
          pairResults.append(link('https://clinicaltrials.gov/study/'+r.code,r.code+' ↗'),
            note(t('Papers listing only this ID','この番号だけを記載した論文')+' · '+(r.reference.length-r.missing.length)+' / '+r.reference.length))
          list(t('Same ID missed by your search','検索から漏れた同じ番号の論文'),r.missing)
          list(t('A different ID in your results','別の番号を記載した検索結果'),r.other)
        }else pairResults.append(note(r.status==='different'?
          t('The starting papers list different IDs. Check the sources separately.','起点の2本の登録番号が異なります。個別に確認してください。'):
          t('One or both starting papers lack a single ID. No reference set was assigned.','起点の登録番号を1つに特定できないため、基準となる組は決めていません。')))
        list(t('Missing or multiple IDs in your results','登録番号がないか複数ある検索結果'),r.unclear)
        for(const c of r.comparisons){
          const label=scopeLabel(c.scope)
          pairResults.append(note(label+' · '+(c.missingSeeds.length?
            t('Starting papers missing from input','入力に含まれなかった起点の論文')+' · '+c.missingSeeds.length:
            c.slot===null?t('Both available, never proposed together','2本とも入力にあり、同じ組での提案なし'):
              t('Proposed together in slot ','同じ組で提案・候補')+c.slot)))
          const group=c.slot===null?null:runs.find(run=>run.scope===c.scope).groups.find(g=>g.slot===c.slot)
          if(group?.reason&&!['local','split','words'].includes(c.scope)){
            const ids=group.members.filter(m=>!r.seeds.includes(m.work)).map(m=>positions.get(m.work))
            if(ids.length){
              const check=reasonWords(group.reason,ids,pairWords.terms,pairWords.search,rankedPair)
              pairResults.append(showReasonWords(check,group.reason,i=>source(eligible[i].work),t))
              list(t('Papers with all these words','選んだ語を全て含む論文'),check.hits.map(i=>eligible[i].work))
            }
          }
          list(label+t(' · Matches outside the input','・入力外の検索結果'),c.outsideInput)
          list(label+t(' · Proposed beyond your search','・検索に出ず提案に含まれた論文'),c.additional)
          if(c.outsideGroup)list(label+t(' · Matches outside the proposal','・提案外の検索結果'),c.outsideGroup)
        }
        pairResults.append(note(t('IDs can refer to other trials. Check participant overlap separately. Nothing is merged.',
          '別の試験の登録番号を引用している場合があります。参加者の重複は別途確認してください。論文は統合しません。')))
      }
      function choosePair(){
        pairControls.replaceChildren()
        pairResults.replaceChildren()
        activePair=undefined
        for(const option of second.options)option.disabled=!!first.value&&option.value===first.value
        if(first.value===second.value)second.value=''
        if(!first.value||!second.value)return
        const a=Number(first.value),b=Number(second.value)
        activePair=pairKey(a,b)
        const seeds=[eligible[a].work,eligible[b].work]
        const {terms,search}=sharedWordSearch(stripped,[a,b])
        if(!terms.length){
          pairControls.append(note(t('No shared words remain after masking. Choose another paper.','マスキング後の共通語がありません。別の論文を選んでください。')))
          return
        }
        pairWords={terms,search}
        rankedPair=rankFromPair(eligible.length,[a,b],terms,search)
        const prior=savedPairs.get(activePair)
        const menus=[0,1,2].map(i=>{
          const menu=el('select')
          if(i)menu.add(new Option(t('Any','指定なし'),''))
          for(const term of terms)menu.add(new Option(term+' · '+search(term).length,term))
          menu.value=prior?.terms[i]??(i?'':terms[0])
          menu.onchange=preview
          pairControls.append(field(i?t('AND · optional','追加の語（任意）'):t('Shared word · papers','共通語・論文数'),menu))
          return menu
        })
        const count=note('')
        count.role='status'
        const capture=button(t('Keep first search and check IDs','初回の検索を保存して番号を照合'),()=>{
          if(savedPairs.has(activePair))return
          const terms=selected()
          savedPairs.set(activePair,{seeds,terms,hits:search(...terms).map(i=>eligible[i].work),completed:runs.map(r=>r.scope)})
          const option=new Option(terms.join(' + ')+' · '+first.selectedOptions[0].text+' / '+second.selectedOptions[0].text,first.value+','+second.value)
          savedMenu.add(option)
          savedMenu.value=option.value
          savedRow.hidden=exportPairs.hidden=false
          showPairResult()
          preview()
        })
        const selected=()=>menus.map(m=>m.value).filter(Boolean)
        const restore=button(t('Restore first search','初回の検索条件に戻す'),()=>{
          const saved=savedPairs.get(activePair)
          menus.forEach((menu,i)=>{menu.value=saved.terms[i]??''})
          preview()
          menus[0].focus()
        })
        function preview(){
          const used=new Set()
          for(const m of menus){
            if(used.has(m.value))m.value=''
            for(const o of m.options)o.disabled=used.has(o.value)
            if(m.value)used.add(m.value)
          }
          const hits=search(...selected())
          count.textContent=t('Matching papers including both starting papers','起点の2本を含む一致数')+' · '+hits.length+' / '+eligible.length
          const saved=savedPairs.get(activePair)
          capture.hidden=!!saved
          restore.hidden=!saved||saved.terms.join(' ')===selected().join(' ')
          if(saved){
            const now=hits.map(i=>eligible[i].work)
            const old=new Set(saved.hits)
            const added=now.filter(id=>!old.has(id)).length
            count.textContent+=t(' · Since first search','・初回との差')+' +'+added+' / −'+(old.size+added-now.length)
          }
        }
        pairControls.append(count,capture,restore)
        preview()
        showPairResult()
      }
      const savedMenu=el('select')
      savedMenu.add(new Option(t('Resume a saved search','保存した検索を選択'),''))
      const savedRow=field(t('Saved in this tab','このタブで保存した検索'),savedMenu)
      savedRow.hidden=true
      savedMenu.onchange=()=>{
        if(!savedMenu.value)return
        const [a,b]=savedMenu.value.split(',')
        first.value=a
        second.value=b
        choosePair()
      }
      first.onchange=second.onchange=()=>{savedMenu.value='';choosePair()}
      function openPair(i,j){
        pairPanel.open=true
        first.value=String(i)
        second.value=String(j)
        savedMenu.value=''
        choosePair()
        pairPanel.scrollIntoView({block:'start'})
        first.focus({preventScroll:true})
      }
      let referenceIndex
      function showWords(card,g,run){
        const panel=details(t('Check shared words locally','共通する語を端末内で検索'))
        panel.className='wordCheck'
        card.append(panel)
        panel.addEventListener('toggle',function open(){
          if(!panel.open)return
          panel.removeEventListener('toggle',open)
          const members=g.members.map(p=>positions.get(p.work))
          const {terms,search,narrow}=sharedWordSearch(stripped,members)
          panel.append(note(t('These words come from a group you already know. Matching words alone cannot confirm a shared trial. No request is sent.',
            '候補を見た後に選んだ語です。共通の語だけでは同じ試験と判断できません。追加送信はありません。')))
          if(terms.length){
            const controls=[0,1,2].map(i=>{
              const menu=el('select')
              if(i)menu.add(new Option(t('Any','指定なし'),''))
              for(const w of terms)menu.add(new Option(w+' · '+search(w).length,w))
              menu.value=g.wordCheck?.terms[i]??(i?'':terms[0])
              menu.onchange=update
              panel.append(field(i?t('AND · word '+(i+1)+' (optional)','追加の検索語'+(i+1)+'（任意）'):t('Word · papers','検索語・論文数'),menu))
              return menu
            })
            const status=note(''),extras=el('div'),input=new Set(run.works)
            status.setAttribute('role','status')
            const how=note('')
            const pinned=note('')
            const pin=button('',()=>{
              if(watches.has(g)){
                watches.delete(g)
                delete g.watchTerms
              }else{
                g.watchTerms=g.wordCheck.terms.slice()
                watches.set(g,g.watchTerms)
              }
              reflect()
            })
            function reflect(){
              const terms=watches.get(g)
              pin.textContent=terms?t('Remove from Radar','追跡を解除'):t('Check these words in Radar','この語を新着論文で確認')
              pinned.textContent=terms?t('Pinned in this tab · ','このタブで追跡中・')+terms.join(' + '):
                t('Radar checks these words locally when you check for new papers. No extra request.','新着論文を確認する際に端末内で照合します。追加の通信はありません。')
            }
            reflect()
            let suggestion
            panel.append(button(t('Suggest up to three words','検索語を最大3語まで提案'),()=>{
              suggestion??=narrow()
              const {best,tested}=suggestion
              controls.forEach((control,i)=>{control.value=best[i]||''})
              update()
              how.textContent=t('Tried combinations of up to three of the '+tested+' least frequent shared words. The suggestion keeps the fewest extra papers.',
                '共通する語のうち出現頻度の低い'+tested+'語から最大3語を組み合わせ、候補以外の論文が最も少ない組み合わせを選びました。')
            }),how,status,extras,pin,pinned)
            function update(){
              how.textContent=''
              const chosen=[]
              for(const control of controls){
                if(chosen.includes(control.value))control.value=''
                for(const o of control.options)o.disabled=chosen.includes(o.value)
                if(control.value)chosen.push(control.value)
              }
              const matched=search(...chosen)
              const other=matched.filter(i=>!members.includes(i))
              const inInput=matched.filter(i=>input.has(eligible[i].work)).length
              g.wordCheck={terms:chosen,matched:matched.length,inInput,extra:other.length,postHoc:true}
              status.textContent=t('Matches among eligible papers','対象論文の一致数')+' · '+matched.length+' / '+eligible.length+
                t(' · In this input ','・この入力内 ')+inInput+' / '+run.works.length+t(' · Outside this group ','・候補以外 ')+other.length
              extras.replaceChildren()
              if(other.length){
                extras.append(note(t('Other matches in collection order (up to 5)','ほかに一致した論文（資料順に最大5本）')))
                for(const i of other.slice(0,5)){
                  const p=note('')
                  p.append(link(eligible[i].url,eligible[i].title+' ↗'))
                  extras.append(p)
                }
              }
            }
            update()
          }else panel.append(note(t('No word appears in every masked record.','処理後の全論文に共通する語はありません。')))
          const raw=details(t('Read the masked inputs','伏せ字処理後の入力を読む'))
          for(const [i,id] of members.entries())raw.append(note('#'+g.members[i].id+' · '+stripped[id].text))
          panel.append(raw)
        })
      }
      function showMissing(card,g){
        if(!g.members.some(p=>!p.codes.length))return
        referenceIndex??=referencePairs(stripped)
        g.registrationChecks??=missingRegistrationChecks(g.members,eligible,referenceIndex)
        for(const row of g.registrationChecks){
          const paper=g.members.find(p=>p.work===row.work)
          const box=details(t('Missing registration · paper #','登録番号のない論文・#')+paper.id)
          box.className='registrationCheck'
          box.append(link(paper.url,paper.title+' ↗'),
            note(t('These leads can be wrong even if both agree. Check the original report and registry. A suggestion requires two or more papers with the same single number and no conflicting or missing numbers. No source data changes.',
              '両方が一致しても誤りの場合があります。原論文と試験登録を照合してください。参照した論文が2本以上あり、全論文に同じ番号が1つだけある場合に候補を示します。元の資料は変更しません。')))
          if(row.conflict){
            const warning=note(t('The two suggestions conflict. Review both before using either.','2つの候補が異なります。両方の根拠を確認してください。'))
            warning.className='warn'
            box.append(warning)
          }
          const common=g.members.filter(q=>row.neighborWorks.includes(q.work))
          if(common.length)box.append(note(t('Both methods use paper IDs ','両方式が参照した共通の論文・')+
            common.map(q=>'#'+q.id).join(' / ')+t('. Count each source once.','。重複して数えないでください。')))
          const showRefs=(label,code,papers)=>{
            const line=el('p')
            line.append(el('b',label+' · '),code?link('https://clinicaltrials.gov/study/'+code,code+' ↗'):t('No suggestion','候補なし'))
            box.append(line)
            if(!papers.length)box.append(note(t('No unambiguous pair of neighbors.','類似論文を2本に絞れません。')))
            const ul=el('ul')
            for(const q of papers){
              const li=el('li')
              li.append(link(q.url,q.title+' ↗'),' · '+(q.codes.join(' / ')||t('No number','番号なし')))
              ul.append(li)
            }
            box.append(ul)
          }
          showRefs(t('Other group members','同じ組のほかの論文'),row.group,g.members.filter(p=>p.work!==row.work))
          showRefs(t('Two closest papers in the collection','全資料の類似度上位2本'),row.near,row.neighborWorks.map(work=>eligible[positions.get(work)]))
          const action=el('select')
          for(const [key,label] of [['pending',t('Not checked','未確認')],['follow',t('Investigate further','追加で調べる')],['dismiss',t('Dismiss suggestions','候補を見送る')]])
            action.add(new Option(label,key))
          action.value=row.decision
          action.onchange=()=>row.decision=action.value
          box.append(field(t('Follow-up','次の対応'),action))
          card.append(box)
        }
      }
      const groupLabels={
        shared:t('Shared NCT number','NCT番号が一致'),
        different:t('Conflicting NCT numbers','NCT番号が異なる'),
        unknown:t('Missing or ambiguous numbers','登録番号が不足または複数'),
      }
      const compareState={}
      function renderGroups() {
        showPairResult()
        history.replaceChildren(note(t('These are suggestions. Matching IDs alone do not establish participant overlap. Check each paper before combining evidence.',
          '各組は確認用の候補です。番号の一致だけでは参加者の重複は分かりません。根拠をまとめる前に原論文を確認してください。')))
        result.replaceChildren()
        const cards=new Map()
        const differences=proposalDifferences(runs.flatMap(run=>run.groups.map(g=>({
          scope:run.scope,slot:g.slot,ids:g.members.map(p=>p.work),
        }))))
        const openSlot=(scope,slot)=>{
          const card=cards.get(scope+'-'+slot)
          card.open=true
          card.scrollIntoView({block:'start'})
          card.querySelector('summary').focus({preventScroll:true})
        }
        if(differences.length){
          const panel=details(t('Where do proposals disagree?','方式によって異なる論文を確認')+' · '+differences.length)
          panel.id='proposalDifferences'
          panel.open=true
          const select=el('select'),view=el('div')
          const label=s=>scopeLabel(s.scope)+' · '+s.slot
          for(const [i,d] of differences.entries()){
            select.add(new Option(label(d.left)+' / '+label(d.right),i))
          }
          function inspect(){
            const {shared,left,right}=differences[select.selectedIndex]
            view.replaceChildren()
            const column=(heading,ids,side)=>{
              const box=el('section')
              box.append(el('b',heading))
              if(!ids.length)box.append(note(t('No additional papers','追加の論文なし')))
              for(const id of ids){
                const p=papers.get(id)
                box.append(link(p.url,p.title+' ↗'))
                if(!p.codes.length)box.append(el('small',t('No trial ID found','登録番号の記載なし')))
                for(const code of p.codes)box.append(link('https://clinicaltrials.gov/study/'+code,code+' ↗'))
              }
              if(side)box.append(button(t('Review this proposal','この候補を確認'),()=>openSlot(side.scope,side.slot)))
              view.append(box)
            }
            column(t('In both proposals','両方に共通'),shared)
            for(const side of [left,right])column(t('Only in ','片方のみ・')+label(side),side.only,side)
          }
          select.onchange=inspect
          view.className='reviewSources'
          inspect()
          panel.append(note(t('These proposals share at least two papers. Check the differences against the original sources before choosing which papers to keep together.',
            '2本以上の論文を共有する候補です。片方だけに含まれる論文の出典を開き、同じ試験として扱えるか確認してください。')),
            field(t('Proposals to compare','比較する候補'),select),view)
          result.append(panel)
        }
        const comparisons=groupContributions(eligible,runs)
        const combined=contributionUnion(comparisons)
        const traces=registrationTraces(eligible,runs)
        if(runs.length&&traces.length){
          const panel=details(t('Where did each group drop out?','どの段階で見落としたか'))
          panel.id='workTrace'
          const chooser=el('select'),body=el('div')
          const papers=new Map(eligible.map(p=>[p.work,p]))
          const labels={
            absent:t('Missing from input','入力に不足'),unknown:t('Ambiguous registration','登録番号を特定できず'),
            exact:t('Complete match','完全一致'),partial:t('Incomplete group','一部のみ復元'),
            mixed:t('Mixed registrations','登録番号が混在'),unselected:t('No accepted proposal','採点対象の回答に含まれず'),
          }
          for(const row of traces)chooser.add(new Option(row.code+' · '+row.works.length,row.code))
          function inspect(){
            const {trace,works,code}=traces[chooser.selectedIndex]
            body.replaceChildren(link('https://clinicaltrials.gov/study/'+code,code+' ↗'))
            for(const row of trace){
              const line=el('p',scopeLabel(row.scope)+' · '+(works.length-row.missed.length)+'/'+works.length+' · '+labels[row.state])
              if(row.slots.length)line.append(t(' · Slot ','・回答枠 ')+row.slots.join(', '))
              body.append(line)
              if(row.missed.length){
                const left=details(t('Missing papers','不足した論文')+' · '+row.missed.length)
                for(const id of row.missed){
                  const p=papers.get(id)
                  const item=el('p')
                  item.append(link(p.url,p.title+' ↗'))
                  left.append(item)
                }
                body.append(left)
              }
            }
          }
          chooser.onchange=inspect
          inspect()
          panel.append(field(t('Registration','試験登録番号'),chooser),note(t(
            'Counts show records available at grouping time. Only records with one registration count. Reviewers’ suggestions stay separate.',
            'グループ化の対象に含まれた件数です。登録番号が1つの資料だけを数え、検討中の候補番号は使いません。')),body)
          result.append(panel)
        }
        if(combined.length){
          const unique=details(t('Which method added a complete group?','どの方式で新たな組が見つかったか'))
          unique.id='groupUnion'
          const n=combined.filter(r=>r.matches.length).length
          unique.append(note(t('Together these methods recovered '+n+' of '+combined.length+' eligible groups. Counts below show groups found only by each method.',
            '実施した全方式で対象'+combined.length+'組中'+n+'組を復元しました。下の件数は各方式だけで見つかった組を示します。')))
          for(const run of runs){
            const only=combined.filter(r=>r.matches.length===1&&r.matches[0].scope===run.scope)
            const line=el('p',scopeLabel(run.scope)+' · '+only.length)
            for(const r of only)line.append(' ',link('https://clinicaltrials.gov/study/'+r.code,r.code+' ↗'))
            unique.append(line)
          }
          result.append(unique)
          const panel=workspace.contributionView({
            t,comparisons,state:compareState,label:scopeLabel,
            sources:(code,scope)=>{
              const group=el('div')
              group.append(link('https://clinicaltrials.gov/study/'+code,code+' ↗'))
              const sent=new Set(runs.find(r=>r.scope===scope).works)
              const papers=eligible.filter(p=>p.codes.length===1&&p.codes[0]===code)
              const more=details(t('Inspect all '+papers.length+' papers','全'+papers.length+'本を確認'))
              if(papers.length>5)group.append(more)
              for(const p of papers){
                const line=el('div')
                line.className='evidenceLine'
                const kept=sent.has(p.work)
                const tag=el('small',kept?t('In comparison','比較先にあり'):t('Left out','比較先に不足'))
                if(!kept)tag.className='warn'
                line.append(tag,link(p.url,p.title+' ↗'))
                const container=papers.length>5?more:group
                container.append(line)
              }
              return group
            },
            openSlot,
          })
          panel.id='liveContribution'
          panel.open=compareState.open??true
          panel.ontoggle=()=>{if(panel.isConnected)compareState.open=panel.open}
          result.append(panel)
        }
        runs.forEach((run,k)=>{
          history.append(note(scopeLabel(run.scope)+' · '+run.works.length+t(' papers','本')+t(' · Proposed '+run.groups.length+' · Excluded '+run.excluded+' · Empty '+run.empty,
            '・候補 '+run.groups.length+'組・除外 '+run.excluded+'組・空欄 '+run.empty+'枠')))
          for(const rejected of run.rejected||[]){
            const issue=rejected.issue==='single'?t('All papers from one period','すべて同じ時期'):
              rejected.issue==='format'?t('Missing or invalid explanation','説明の欠落または形式の誤り'):t('Invalid, reused or too few paper IDs','論文番号の誤り、重複または件数不足')
            const label=scopeLabel(run.scope)+' · '+t('Excluded slot ','除外した枠 ')+rejected.slot+' · '+issue
            if(!rejected.members){history.append(note(label));continue}
            const excluded=details(label)
            for(const p of rejected.members){
              const line=el('p')
              line.append(el('small',p.date+' · '),link(p.url,p.title+' ↗'))
              excluded.append(line)
            }
            history.append(excluded)
          }
          for(const [j,g] of run.groups.entries()){
            const card=details(scopeLabel(run.scope)+' · '+g.slot+' · '+groupLabels[g.status]+t(' · '+g.members.length+' papers','・'+g.members.length+'本'))
            cards.set(run.scope+'-'+g.slot,card)
            card.open=k===runs.length-1&&j===0
            if(run.scope==='words')card.append(note(t(g.wordPairs+' word pairs returned exactly these papers. Check their registration numbers.',g.wordPairs+'通りの2語検索で、この組だけが一致しました。登録番号を確認してください。')))
            else if(run.scope==='local'||run.scope==='split')card.append(note(t('Local similarity. Each linked pair ranks the other among its two closest neighbors. Check the registration numbers below.',
              '互いに類似度が上位2件に入る論文を端末内で結びました。下の登録番号を確認してください。')))
            else card.append(el('small',t('Model explanation · unverified','モデルの説明・未確認')),note(g.reason))
            const show=(p,label)=>{
              const row=el('p')
              row.append(el('small',label+' · '+p.date+' '),link(p.url,p.title+' ↗'))
              for(const code of p.codes)row.append(el('small',' '),link('https://clinicaltrials.gov/study/'+code,code+' ↗'))
              card.append(row)
            }
            if(runs.length>1){
              const comparison=el('ul')
              for(const row of compareGroups(g,runs)){
                const label=row.selected?t('Same set proposed','同じ組を提案'):
                  row.count<g.members.length?t('Missing from input','入力に不足あり'):t('Available, not proposed together','全件が入力にあり、同じ組の提案なし')
                comparison.append(el('li',scopeLabel(row.scope)+' · '+row.count+' / '+g.members.length+' · '+label))
              }
              card.append(comparison)
            }
            for(const p of g.members){
              show(p,'#'+p.id)
              card.append(button(t('Search from paper #','この論文から検索・#')+p.id,()=>openSearch(positions.get(p.work),g)))
            }
            const [a,b]=g.members
            card.append(button(t('Search from #'+a.id+' and #'+b.id,'#'+a.id+'と#'+b.id+'から検索'),
              ()=>openPair(positions.get(a.work),positions.get(b.work))))
            showWords(card,g,run)
            showMissing(card,g)
            if(g.others.length){
              card.append(el('b',t('Other papers citing this number · found locally','同じ番号を記載したほかの論文・端末内で照合')))
              for(const p of g.others)show(p,p.sent?t('Also sent','送信済み'):t('Outside selection','送信範囲外'))
            }
            if(g.followup===undefined)g.followup=candidateFor(g,run)
            if(g.followup){
              const p=g.followup
              const extra=details(t('Check one more paper locally','端末内で追加候補を1本確認'))
              extra.className='extraSuggestion'
              extra.append(note(t('Among all eligible papers outside this group, this one had the highest average text similarity to its members. Only masked words affected the ranking.',
                '元の組に含まれない論文のうち、組内の各論文との平均類似度が最も高い1本です。マスキング後の単語だけで順位を付けます。')),
                el('small',(p.inSelection?t('In this input','今回の入力内'):t('Outside this input','今回の入力外'))+' · '+p.date+' '),link(p.url,p.title+' ↗'))
              for(const code of p.codes)extra.append(el('small',' '),link('https://clinicaltrials.gov/study/'+code,code+' ↗'))
              const known=g.status==='shared'&&p.codes.length===1
              extra.append(note(!known?t('Check the papers. Registration data cannot settle this link.','登録情報だけでは判断できません。原文を確認してください。'):
                p.codes[0]===g.members[0].codes[0]?t('Also listed above under the same number. Count this paper only once.','上の同じ登録番号の一覧にもある論文です。重複して数えないでください。'):
                t('The number differs from the group. Check before linking.','元の組と登録番号が異なります。関連を確認してください。')))
              const action=el('select')
              for(const [key,label] of [['pending',t('Undecided','未判断')],['keep',t('Flag for follow-up','あとで調べる')],['pass',t('Set aside','見送る')]])
                action.add(new Option(label,key))
              action.value=p.decision
              action.onchange=()=>{p.decision=action.value}
              extra.append(field(t('Extra paper only · leaves the group unchanged','追加候補の判断・元の組は変わりません'),action))
              card.append(extra)
            }
            const choice=el('select')
            for(const v of ['pending','related','separate'])choice.add(new Option(judgmentLabel(v),v))
            choice.value=g.decision
            choice.onchange=()=>{g.decision=choice.value}
            const memo=el('textarea')
            memo.value=g.note
            memo.oninput=()=>{g.note=memo.value}
            card.append(field(t('Your judgment','判断'),choice),field(t('Review notes','検討メモ'),memo))
            result.append(card)
          }
        })
        result.append(note(t('The JSON includes the search, shared words checked and their counts, titles, links, group judgments, registration suggestions, follow-up decisions and notes. Keep it private.','JSONには検索語、確認した共通語と一致数、論文名、リンク、各組の判断、登録番号の候補、追加確認の判断、メモが含まれます。取り扱いにご注意ください。')),
          button(t('Save groups and notes (JSON)','論文グループとメモを保存（JSON）'),()=>save('paper-groups.json',{
            version:1,query:snapshot.query,searchedAt:snapshot.searchedAt,cutoff,abstracts:eligible.length,excludedDates:all.length-eligible.length,
            mask:'common-lowercase-10',runs,comparisons,combined,traces,differences,tfidfDepths:depths,
            ...(savedPairs.size?{pairSearches:reportPairs()}:{}),
          })))
        if(runs.some(run=>run.groups.length)){
          result.append(button(t('Save paper review CSV','論文の照合結果をCSVで保存'),()=>{
            save('paper-review.csv',paperReviewCsv(runs),'text/csv;charset=utf-8')
          }),note(t('One row per paper in each proposal, including source links, decisions and private notes.',
            '候補ごとに論文を1行ずつ保存します。出典リンク、判断、個人用のメモも含まれます。')))
        }
      }
      function showPreview(){
        const key=scope.value
        if(runs.some(r=>r.scope===key)){
          previewArea.replaceChildren(note(t('Already compared. Select another input to compare more papers.',
            '照合済みです。追加で照合するには別の範囲を選んでください。')))
          return
        }
        const keep=selections.get(key)
        const papers=trialInput(keep?eligible.filter((_,i)=>keep.has(i)):eligible)
        const rows=grouped?papers.map(p=>byWork.get(p.work)):keep||cutoff?maskedPapers(papers):masked
        const corpus=grouped?groupInput(rows).corpus:trialCorpus(rows)
        const bytes=new TextEncoder().encode(corpus).length
        const preview=details(t('Exact numbered text for Savant','Savantに送る番号付きの文章'))
        const page=el('select'),content=el('blockquote')
        for (const [i,p] of papers.entries()) page.add(new Option((i+1)+' · '+p.title,String(i)))
        const show=()=>{
          const r=rows[+page.value]
          content.textContent=(grouped?'#'+(+page.value+1)+' · ':'')+(r.period?r.period+'\n':'')+(grouped?r.text:r.sentences.join('\n'))
        }
        page.onchange=show
        show()
        preview.append(field(t('Paper','論文'),page),content)
        const missing=papers.filter(p=>!p.codes.length).length
        const sentRuns=runs.filter(r=>!['local','words','split'].includes(r.scope))
        const seen=new Set(sentRuns.flatMap(r=>r.works))
        const repeats=papers.filter(p=>seen.has(p.work)).length
        const status=note('')
        status.role='status'
        const checked=check()
        const send=button(t('Review cost and send','料金と送信内容を確認'),async()=>{
          if(send.disabled||!checked.checked||!send.isConnected||pendingPairs)return
          try {
            if(!workspace.confirmPairs(corpus,!!cutoff))return
          } catch {
            status.textContent=t('Check your input and output rates or free access in analysis settings.',
              '分析設定で入出力の単価または無料利用の設定を確認してください。')
            return
          }
          checked.checked=false
          mode.disabled=year.disabled=scope.disabled=checked.disabled=send.disabled=true
          const job=new AbortController()
          pendingPairs=job
          cancel.hidden=false
          status.textContent=t('Savant is comparing the abstracts…','Savantが抄録を照合しています…')
          try {
            const response=await workspace.linkTrials(rows,job.signal,grouped)
            if(job.signal.aborted||!panel.isConnected)return
            const info={scope:key,works:papers.map(p=>p.work),excluded:response.excluded,bytes}
            if(grouped){
              const groups=groupEvidence(response.groups,papers,eligible).map(g=>({...g,decision:'pending',note:''}))
              const rejected=(response.rejected||[]).map(({slot,issue,ids})=>({
                slot,issue,members:ids?.map(id=>{
                  const {date,url,title}=papers[id-1]
                  return {date,url,title}
                })
              }))
              runs.push({...info,groups,rejected,empty:response.empty})
            }else{
              runs.push({...info,pairs:trialEvidence(papers,response.pairs),samePeriod:response.samePeriod})
            }
          } catch {
            if(!panel.isConnected)return
            status.textContent=(job.signal.aborted?t('Stopped waiting.','待機を中止しました。'):t('Could not verify a response.','応答を確認できませんでした。'))+
              t(' The request may still be billed. No automatic resend.',' 課金の可能性があります。自動再送はしません。')
            checked.disabled=false
            return
          } finally {
            cancel.hidden=true
            scope.disabled=false
            mode.disabled=year.disabled=!!runs.length
            if(pendingPairs===job)pendingPairs=undefined
          }
          status.textContent=t('Comparison complete.','照合が完了しました。')
          if(scope.length>runs.filter(r=>!['local','words','split'].includes(r.scope)).length)status.append(t(' Choose another range above to compare more papers.','追加で照合するには上の範囲を変更してください。'))
          if(grouped)renderGroups()
          else renderResults()
        })
        const cancel=button(t('Stop waiting','待機を中止'),()=>pendingPairs?.abort())
        cancel.hidden=true
        send.disabled=true
        checked.onchange=()=>send.disabled=!checked.checked
        const actions=el('div')
        actions.className='row'
        actions.append(send,cancel)
        previewArea.replaceChildren(note(t('Abstracts to send · ','送信する抄録 · ')+papers.length+' / '+eligible.length+
          t(' · Without an NCT number · ','・NCT番号なし · ')+missing+' · '+bytes.toLocaleString('en-US')+' B'))
        if(cutoff){
          const early=rows.filter(r=>r.period==='earlier').length
          previewArea.append(note(t('Paper IDs 1–'+early+' through '+cutoff+' · '+(early+1)+'–'+rows.length+' from '+(cutoff+1),
            '論文番号 1〜'+early+'は'+cutoff+'年まで、'+(early+1)+'〜'+rows.length+'は'+(cutoff+1)+'年以降です。')))
          previewArea.append(note(t(early+' earlier · '+(rows.length-early)+' later · '+(all.length-eligible.length)+' excluded for dates. Savant receives period labels. Only links across periods count.',
            '前期'+early+'件・後期'+(rows.length-early)+'件。日付不備などで全体から'+(all.length-eligible.length)+'件除外。前期・後期の区分を送信し、時期をまたぐ組だけを照合します。')))
        }
        if(grouped){
          const groups=registrationCoverage(eligible,papers)
          if(groups.length){
            const full=groups.filter(g=>!g.missing.length).length
            const audit=details(t('Before sending · '+full+' of '+groups.length+' known groups complete in this selection',
              '送信前の確認・既知の'+groups.length+'組中'+full+'組の論文がすべてそろっています'))
            audit.id='registrationCoverage'
            audit.append(note(t('Local check using papers that cite one NCT number. Each group has at least three papers across both periods. This tests selection only. A shared number cannot establish participant overlap.',
              'NCT番号が1つだけの論文を端末内で照合しました。両時期にまたがる3本以上の組が対象です。入力に含まれるかを示します。番号の一致だけでは参加者の重複は分かりません。')))
            for(const {code,count,missing} of groups){
              const line=el('p')
              line.append(link('https://clinicaltrials.gov/study/'+code,code+' ↗'),' · '+(count-missing.length)+' / '+count+t(' papers in range','本が範囲内'))
              audit.append(line)
              if(missing.length){
                const omitted=details(t('Outside this selection · '+missing.length,'範囲外の論文・'+missing.length+'本'))
                for(const p of missing){
                  const row=el('p')
                  row.append(el('small',periodLabel(p)+' · '+p.date+' '),link(p.url,p.title+' ↗'))
                  omitted.append(row)
                }
                audit.append(omitted)
              }
            }
            previewArea.append(audit)
          }
        }
        if(key==='expanded')previewArea.append(note(t('Each of the first 64 papers brings in one unused neighbor from either period. This checks a different selection at the same size as Top 128.',
          '上位64件のそれぞれに、時期を問わず類似する論文を重複なしで1件追加します。上位128件と同じ件数で比較できます。')))
        if(key.includes('-'))previewArea.append(note(t('This request compares only these 32 papers with one another. To check links across groups, choose the top 128 or all abstracts.',
          'この回で照合するのは選んだ32件だけです。別のグループとの関連を調べるには上位128件または全件を選んでください。')))
        if(sentRuns.length)previewArea.append(note(t('A separate request sends all '+papers.length+' abstracts in this selection, including '+repeats+' included in completed comparisons.',
          'この範囲の抄録'+papers.length+'件を別のリクエストで送ります。うち'+repeats+'件は照合済みの抄録です。')))
        previewArea.append(preview,field(t('I can share the previewed text with SubQ.','確認した文章をSubQに共有できます。'),checked),actions,status)
      }
      function depthControl(){
        const probe=details(t('How many papers should I include?','何件まで含めればよい？'))
        probe.id='trialDepth'
        const limit=el('input')
        limit.type='range'
        limit.min=32
        limit.max=order.length
        limit.value=32
        const group=el('select')
        for(const r of depths)group.add(new Option(r.code+' · '+r.positions.length,r.code))
        const current=el('b'),description=note(''),detail=note('')
        current.role='status'
        const use=button('',()=>{
          if(pendingPairs||scope.disabled||!probe.isConnected)return
          const end=Number(limit.value)
          const key=end===eligible.length?'all':String(end)
          if(!selections.has(key)){
            // A preview need not retain a separate copy of every unused prefix.
            for(const option of [...scope.options]){
              if(option.dataset.custom&&!runs.some(run=>run.scope===option.value)){
                selections.delete(option.value)
                option.remove()
              }
            }
            selections.set(key,new Set(order.slice(0,end)))
            const option=new Option(scopeLabel(key),key)
            option.dataset.custom='1'
            scope.add(option)
          }
          scope.value=key
          showPreview()
          previewArea.scrollIntoView({block:'start'})
        })
        const jump=button('',()=>{
          limit.value=Math.max(Number(limit.min),depths[group.selectedIndex].complete)
          update()
        })
        function update(){
          const k=Number(limit.value)
          const complete=depths.filter(r=>r.complete&&r.complete<=k).length
          current.textContent=t('Top '+k+' · '+complete+' of '+depths.length+' complete groups',
            '上位'+k+'件で全資料がそろう組・'+depths.length+'組中'+complete+'組')
          const row=depths[group.selectedIndex]
          const count=row.positions.filter(r=>r&&r<=k).length
          description.textContent=row.code+' · '+count+' / '+row.positions.length
          detail.textContent=row.complete?t('All its records first appear together at rank '+row.complete+'.',
            'この組の資料は上位'+row.complete+'件で初めてそろいます。'):t('Some records have no rank. Use all abstracts to include them.',
            '順位のない資料があります。すべて含めるには全件を選んでください。')
          jump.disabled=!row.complete
          jump.textContent=t('Show the required range','必要な範囲を表示')
          use.textContent=t('Preview '+k+' abstracts',k+'件の抄録をプレビュー')
        }
        limit.oninput=group.onchange=update
        update()
        probe.append(note(t('Explore local TF-IDF ranks using known registration numbers. Changing this slider does not change the send selection. Previewing a range resets consent.',
          '既知の登録番号を使い、端末内でTF-IDFの順位を確認します。スライダーを動かしても送信範囲は変わりません。プレビューを開くと送信への同意は解除されます。')),
          field(t('Registration','試験登録番号'),group),field(t('Top records','上位件数'),limit),
          current,description,detail,jump,use)
        return probe
      }
      scope.onchange=showPreview
      output.replaceChildren(note(t('One request sends numbered titles and abstracts. We skip flagged reviews, retractions, notices, registry entries and full texts. We mask common identifiers. Check the text for other identifying details.',
        '1回の送信に番号付きのタイトルと抄録を含めます。総説、撤回、訂正通知と判別した資料、試験登録情報、論文本文は除きます。主な識別番号を伏せていますが、ほかの識別情報が残っていないか確認してください。')))
      if(grouped)output.replaceChildren(note(t('Only common English words in lowercase are sent with paper IDs and period labels. Each word occurs in at least ten papers. Check the preview for names or other sensitive text. We request up to five groups spanning the cutoff.',
        '論文番号と時期のほか、10本以上の論文に現れる小文字の英単語を送ります。名前や機密情報が残っていないか確認してください。時期をまたぐ組を最大5組探します。')))
      if(scope.length>1)output.append(field(t('Abstracts to compare','照合する抄録'),scope),
        note(t('Start with similar papers ranked locally by TF-IDF. You can then compare all abstracts to look for other links. Each run needs separate approval.',
          '端末内でTF-IDFを使って類似文献を選びます。後から全件を照合して別の組を探せます。送信のたびに確認が必要です。')))
      if(grouped){
        start.add(new Option(t('Select a paper','論文を選択'),''))
        for(const [i,p] of eligible.entries())start.add(new Option(p.date+' · '+p.title,String(i)))
        browse.append(note(t('Rank all other eligible papers by similarity to one paper. Only masked words count. Tied papers share a rank. Changing the starting paper never sends text or changes your analysis selection.',
          '選んだ1本とマスキング後の文章が似ている順に、ほかの対象論文を並べます。同じ類似度の論文は同順位です。起点を変えても、外部への送信や分析対象の変更はありません。')),
          field(t('Starting paper','起点の論文'),start),hits)
        const scan=details(t('Search without a starting paper · local','起点を指定せずに端末内で検索'))
        scan.id='scanTriples'
        scan.ontoggle=()=>{
          if(!scan.open)return
          scan.ontoggle=null
          const lists=tripleLists(stripped)
          const width=el('select'),summary=note(''),shortlist=el('div')
          const rank=el('input'),record=el('div')
          rank.type='number'
          rank.min='1'
          for(const {k} of lists)width.add(new Option(String(k),String(k)))
          width.value='3'
          record.role='status'
          function inspect(){
            record.replaceChildren()
            const {ranked}=lists[width.selectedIndex]
            const index=rank.valueAsNumber-1
            if(!ranked[index])return
            const ids=ranked[index].ids.map(i=>i+1)
            const [group]=groupEvidence([{slot:index+1,ids}],eligible,eligible)
            record.append(el('b','#'+(index+1)+' · '+groupLabels[group.status]))
            if(group.others.length)record.append(note(t('Other eligible papers with this registration · ','同じ登録番号のほかの論文数・')+group.others.length))
            const list=el('ul')
            for(const p of group.members){
              const item=el('li')
              item.append(p.date+' · ',link(p.url,p.title+' ↗'),' ',button(t('Search from here','ここから検索'),()=>openSearch(p.id-1,group)))
              list.append(item)
            }
            record.append(list)
          }
          function refresh(){
            const {ranked}=lists[width.selectedIndex]
            rank.max=String(ranked.length)
            rank.disabled=!ranked.length
            rank.value=ranked.length?'1':''
            summary.textContent=t('Candidate triples · ','3本の候補・')+ranked.length
            shortlist.replaceChildren()
            ranked.forEach(({picked},i)=>{
              if(picked)shortlist.append(button('#'+(i+1),()=>{rank.value=String(i+1);inspect()}),' ')
            })
            inspect()
          }
          rank.oninput=inspect
          width.onchange=refresh
          scan.append(note(t('Try every paper with two of its nearest neighbors. We rank triples spanning both periods by average TF-IDF similarity to that paper. The buttons jump to up to five non-overlapping suggestions. You can also enter any rank. Matching numbers alone cannot establish participant overlap. No uploads.',
            '各論文と類似論文2本を組み合わせ、前期と後期にまたがる組を起点とのTF-IDF類似度の平均で並べます。ボタンで論文が重複しない上位5組までを確認できます。順位を直接入力することもできます。登録番号の一致だけでは参加者の重複は分かりません。外部送信はありません。')),
            field(t('Neighbors per paper','各論文から選ぶ類似論文数'),width),summary,shortlist,field(t('Rank','順位'),rank),record)
          refresh()
        }
        for(const [i,menu] of [first,second].entries()){
          menu.add(new Option(t('Select a paper','論文を選択'),''))
          for(const [index,p] of eligible.entries())menu.add(new Option(p.date+' · '+p.title,String(index)))
          pairPanel.append(field(t('Paper '+(i+1),'論文'+(i+1)),menu))
        }
        exportPairs=button(t('Save searches and source links (JSON)','検索結果と出典をJSONで保存'),()=>save('paper-searches.json',{
          version:1,query:snapshot.query,searchedAt:snapshot.searchedAt,cutoff,abstracts:eligible.length,
          mask:'common-lowercase-10',...reportPairs()
        }))
        pairPanel.append(note(t('Choose up to three words shared by both masked papers. Search the entire collection without sending data. Save before changing periods. The JSON contains titles and source links.',
          '2本に共通する語をマスキング後の文章から最大3語選び、対象の全論文を端末内で検索します。期間を変える前に保存してください。JSONには論文名と出典が含まれます。')),
          pairControls,savedRow,pairResults,exportPairs)
        exportPairs.hidden=true
        output.append(browse,pairPanel,scan)
        function compareLocal(control,key){
          if(control.disabled||pendingPairs)return
          control.disabled=true
          const ids=key==='split'?splitPapers(stripped):stripped.map((_,i)=>i)
          const selected=ids.map(id=>eligible[id])
          const {picks,count}=localGroups(ids.map(id=>stripped[id]))
          const sets=picks.map(({ids},i)=>({slot:i+1,ids:ids.map(id=>id+1),reason:'TF-IDF'}))
          const groups=groupEvidence(sets,selected,eligible).map((g,i)=>({...g,minSimilarity:picks[i].min,decision:'pending',note:''}))
          runs.push({scope:key,works:selected.map(p=>p.work),groups,empty:5-groups.length,excluded:0,bytes:0,count})
          mode.disabled=year.disabled=true
          showPreview()
          renderGroups()
          history.tabIndex=-1
          history.focus()
        }
        const local=button(t('Compare all papers locally','全論文を端末内で照合'),()=>compareLocal(local,'local'))
        const split=button(t('Split and merge locally','端末内で4分割して統合'),()=>compareLocal(split,'split'))
        split.id='groupSplit'
        local.id='groupLocal'
        const progress=note('')
        progress.role='status'
        const stop=button(t('Stop word search','2語検索を中止'),()=>{cancelled=true})
        stop.hidden=true
        let cancelled=false
        const vote=button(t('Find groups by two-word searches','2語検索でグループを探す'),async()=>{
          if(vote.disabled||pendingPairs)return
          vote.disabled=true
          cancelled=false
          stop.hidden=false
          const papers=trialInput(eligible)
          const job=pairVotes(papers.map(p=>byWork.get(p.work)),32_000_000)
          let last=0
          try{
            let step=job.next()
            while(!step.done){
              if(performance.now()-last>35){
                const {completed,pairs}=step.value
                progress.textContent=t('Searching locally','端末内で検索中')+' · '+Math.floor(completed*100/pairs)+'%'
                await new Promise(resolve=>setTimeout(resolve,0))
                if(cancelled||!vote.isConnected){
                  progress.textContent=t('Stopped. No partial results saved.','中止しました。途中の結果は保存しません。')
                  return
                }
                last=performance.now()
              }
              step=job.next()
            }
            if(!vote.isConnected)return
            if(step.value.tooLarge){
              progress.textContent=t('Too many distinct matches to rank in this tab. Try fewer papers. No partial results saved.',
                '一致した組が多すぎるため、論文数を減らしてください。途中の結果は保存していません。')
              return
            }
            const {picks,count,pairs,queries}=step.value
            const sets=picks.map(({slot,ids})=>({slot,ids,reason:'AND'}))
            const groups=groupEvidence(sets,papers,eligible).map((g,i)=>({...g,wordPairs:picks[i].votes,decision:'pending',note:''}))
            runs.push({scope:'words',works:papers.map(p=>p.work),groups,empty:5-groups.length,excluded:0,bytes:0,count,pairs,queries})
            mode.disabled=year.disabled=true
            progress.textContent=t('Word pairs tested · ','検索した語の組み合わせ・')+pairs+t(' · Distinct groups · ','・候補グループ数・')+count
            if(!pendingPairs)showPreview()
            renderGroups()
            history.tabIndex=-1
            history.focus()
          }finally{
            job.return()
            stop.hidden=true
            vote.disabled=runs.some(r=>r.scope==='words')
          }
        })
        vote.id='groupWords'
        const controls=el('div')
        controls.className='row'
        controls.append(vote,stop)
        output.append(note(t('Optional local search. Rank groups of at least three papers spanning both periods by how many word pairs return that exact set. Keep up to five groups without reusing a paper. No upload.',
          '端末内で両時期にまたがる3本以上の組を探します。同じ組に絞り込める2語の組み合わせが多い順に、論文が重複しないよう最大5組を選びます。外部送信はありません。')),controls,progress)

        output.append(note(t('Optional local check. Use all eligible papers regardless of the send selection. We show up to five groups linked by similar wording. No upload or API call. The period and method are fixed once results appear.',
          '送信範囲に関係なく、対象の全論文から表現が似ている組を最大5組探します。外部送信はありません。結果の表示後は時期と照合方法が固定されます。')),local)
        if(stripped.length>128)output.append(note(t('Divide papers into four interleaved sets. Keep up to 32 papers per set by cross-period similarity, then regroup the combined shortlist. No upload.',
          '論文を順番に4つの集合に振り分け、時期をまたぐ類似度で各集合から最大32本を選びます。統合して再び類似度で照合します。外部送信はありません。')),split)
      }
      if(depths.length)output.append(depthControl())
      output.append(previewArea,history,result)
      showPreview()
    })
    const output=el('div')
    year.onchange=()=>{
      if(year.disabled)return
      prepare.disabled=false
      prepare.click()
    }
    mode.onchange=year.onchange
    panel.append(prepare,modeField,output)
    const registry=registryReview(trialPapers(pool,snapshot))
    if(registry)panel.append(registry)
    return panel
  }

  function overview(snapshot,refresh) {
    // Dictionary and alias edits re-render the screen without changing the paper set.
    if(pairPanel && pairPanel.query===snapshot.query && pool.length===pairPanel.records.length &&
      pool.every((p,i)=>p===pairPanel.records[i])) stopWatch()
    else {
      stop()
      pairPanel={query:snapshot.query,records:pool.slice(),element:pairReview(snapshot)}
    }
    const q=snapshot.query
    const unknown=discoveryCandidates(snapshot,q).filter(s=>!reference || reference.get(s)?.length===1)
    snapshot.beyondQuery=unknown
    const docs=reviewRecords(pool,snapshot)
    const discover=details(t('Explore beyond the query','検索語に含まれない候補を探す')+' · '+unknown.length)
    const feedback=note('')
    discover.append(note(t('Symbols absent from your query in at least two papers with attributable passages. Review abbreviations and shared cohorts. These are leads only.',
      '検索語に含まれず、2件以上の文献で記述の対象を区別できた記号です。略語の意味と対象集団の重複を確認してください。')),
      note(unknown.join(' · ')||t('No qualifying symbols.','条件を満たす記号はありません。')),
      note(t('Include papers even when local screening missed the symbol. Review all selected files before sending. This replaces the prior question.',
        '記号を抽出できなかった論文も追加します。以前の問いは置き換わります。送信前に選択資料を確認してください。')))
    const draft=button(t('Add papers and prepare a Savant review','論文を追加してSavantの評価を準備')+' · '+docs.length,()=>{
      const added=attach(docs)
      feedback.textContent=t('New sources added · ','追加した資料 · ')+added+' / '+docs.length
      question(targetPrompt(t('Review human noninfectious disease literature for ','ヒトの非感染性疾患の文献を検討してください。対象は ')+q+
        t('. Look across the supplied papers for an explicitly named candidate absent from the question. Cite independent papers, contrary results and shared populations. Separate prior intervention from association. Assess only the literature. Novelty is unverified.',
          '。問いに含まれず複数の文献に明記された候補を探し、独立した研究と反証を引用してください。集団の重複、既報の介入と関連を区別し、文献の評価に限ってください。新規性は未確認です。'),eligible))
    })
    const eligible=unknown.filter(s=>reference?.get(s)?.length===1 && reference.get(s)[0].type==='approved')
    draft.disabled=docs.length<2 || !eligible.length || eligible.length>150
    discover.append(note(t('Exact approved HGNC symbols for Savant · ','Savantで調べるHGNC正式記号 · ')+(eligible.join(' · ')||t('Load HGNC or refine the search.','HGNCを読み込むか検索条件を見直してください。'))))
    if (eligible.length>150) discover.append(note(t('Narrow to 150 symbols or fewer.','150件以内に絞り込んでください。')))
    discover.append(draft,feedback)
    const identity=details(t('Check gene symbols with HGNC','HGNCで遺伝子記号を確認'))
    const input=el('input'), info=note('')
    input.type='file'
    input.accept='.tsv,.txt'
    input.id='targetDictionary'
    const fileLink=link('https://storage.googleapis.com/public-download-files/hgnc/tsv/tsv/hgnc_complete_set.txt',
      t('Download HGNC complete set (TSV)','HGNCの全件データを取得（TSV）'))
    identity.append(fileLink,note(t('Load the file locally. Symbols are not sent to HGNC. A name match alone cannot establish identity. Use the alias field only after checking the source.',
      'ファイルは端末内で読み込みます。記号はHGNCに送信しません。名称が一致しても原文で意味を確認してから別名を設定してください。')),
      field(t('Local HGNC file','端末内のHGNCファイル'),input),info)
    const download=button(t('Load the public HGNC table · up to 40 MB','公開HGNCデータを取得・最大40 MB'),()=>loadTable())
    identity.querySelector('summary').after(download)
    input.onchange=()=>{if (input.files[0]) loadTable(input.files[0])}
    async function loadTable(file) {
      download.disabled=true
      info.textContent=t('Reading gene names…','遺伝子記号を読み込み中…')
      input.disabled=true
      try {
        if (file?.size>40000000) throw Error()
        const bytes=file ? await file.arrayBuffer() : new TextEncoder().encode((await lookup('HGNC','complete')).table)
        const table=hgncIndex(new TextDecoder().decode(bytes))
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
        if (!input.isConnected) return
        reference=table
        referenceHash=hash
        assessments.clear()
        refresh()
      } catch {
        info.textContent=t('Choose an HGNC complete TSV up to 40 MB.','40 MB以内のHGNC全件TSVを選択してください。')
      } finally { input.disabled=false; download.disabled=false; input.value='' }
    }
    if (reference) {
      const names=snapshot.candidates.map(c=>reference.get(c.symbol)?.length||0)
      identity.open=true
      info.textContent=t('Single match / ambiguous / unmatched · ','一致1件 / 複数一致 / 一致なし · ')+
        [names.filter(n=>n===1).length,names.filter(n=>n>1).length,names.filter(n=>!n).length].join(' / ')
      snapshot.hgncDigest=referenceHash
      snapshot.identities=Object.fromEntries(snapshot.candidates.map(c=>[c.symbol,reference.get(c.symbol)||[]]))
    }
    const connections=targetAtlas(snapshot.candidates)
    const tracks=snapshot.candidates.filter(c=>c.evidence.publications>=2)
    const atlas=details(t('Target Discovery Atlas · shared papers','標的の関連図・共通の文献')+' · '+connections.length)
    atlas.append(note(t('A branch joins symbols mentioned in the same paper. Co-mention alone shows no biological relationship.',
      '同じ文献に登場する記号をつないでいます。共通の文献があっても、生物学的な関係は未確認です。')))
    const nodes=new Map()
    for (const w of connections) {
      const group=details(w.symbols.join(' ↔ '))
      group.append(link(w.url,w.title||w.work))
      for (const s of w.symbols) group.append(button(t('Inspect ','確認する ')+s,()=>{
        const {filter,row}=nodes.get(s)
        filter.value='all'
        filter.onchange()
        row.open=true
        row.scrollIntoView({block:'start'})
        row.querySelector('summary').focus({preventScroll:true})
      }))
      atlas.append(group)
    }
    const shared=details(t('Studies connected by a symbol','同じ記号が登場する研究')+' · '+tracks.length)
    for (const c of tracks) {
      const branch=details(c.symbol+' · '+c.evidence.publications)
      const cited=new Map()
      for (const p of c.passages) {
        if (p.signal==='registry') continue
        if (!cited.has(p.work)) cited.set(p.work,{...p,signals:new Set()})
        cited.get(p.work).signals.add(p.direction)
      }
      const directions={negative:t('Null or unchanged','関連なし・変化なし'),positive:t('Association or increase','関連・増加'),unknown:t('Unclear','不明')}
      const list=el('ol')
      for (const p of [...cited.values()].sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999')))) {
        const item=el('li')
        item.append(link(p.url,[p.date,p.work,p.review?t('Review','総説'):''].filter(Boolean).join(' · ')),
          note([...p.signals].map(s=>directions[s]).join(' / ')))
        list.append(item)
      }
      branch.append(list)
      shared.append(branch)
    }
    atlas.append(shared)
    const registrations=sharedRegistrations(pool,snapshot)
    snapshot.sharedRegistrations=registrations
    const overlap=details(t('Shared trial registrations','複数の論文に登場する試験登録番号')+' · '+registrations.length)
    overlap.append(note(t('Check for overlapping participants before counting papers as independent. A paper may cite a different study. Missing IDs can hide links.',
      '論文を独立した根拠として数える前に、参加者の重複を確認してください。別の試験を引用しただけの場合もあります。この欄では登録番号のない文献同士は照合できません。')))
    for(const {id,works} of registrations){
      const item=details(id+' · '+works.length+t(' papers','件の論文'))
      item.append(link('https://clinicaltrials.gov/study/'+id,t('View registry entry','試験登録を確認')))
      for(const w of works)item.append(cite(w))
      overlap.append(item)
    }
    screen.append(identity,overlap,pairPanel.element,discover,atlas)
    return {nodes,unknown}
  }

  function radar(snapshot,mapping,compare,active) {
    const control=details(t('Discovery Radar · new papers','新着論文の確認'))
    const status=note(''), updates=el('div')
    const current=revision
    let epoch=0
    const baseline=new Set(pool.flatMap(literatureKeys))
    const run=async()=>{
      if (runNow.disabled || !active() || !control.isConnected) return
      const runEpoch=epoch
      runNow.disabled=true
      status.textContent=t('Checking Europe PMC…','Europe PMCを確認中…')
      try {
        const data=await lookup('Europe PMC',snapshot.query)
        if (!active() || !control.isConnected || current!==revision || epoch!==runEpoch) return
        const papers=data.records.filter(r=>r.text && r.url?.startsWith('https://') &&
          !literatureKeys(r).some(k=>baseline.has(k))).map(r=>({...r,provider:'Europe PMC'}))
        const merged={query:snapshot.query,...targetLeads([...pool,...papers],mapping)}
        const changes=compare(snapshot,merged)
        status.textContent=new Date().toLocaleString()+' · '+t('Additional records / changed leads · ','追加資料 / 変化のある候補 · ')+
          papers.length+' / '+changes.length
        updates.replaceChildren()
        if (watches.size) {
          // The pinned terms already passed the original collection's frequency threshold.
          const words=commonText(maskedPapers(papers.map(p=>({sentences:[p.title||'',p.text]}))),1)
            .map(row=>new Set(row.text.split(' ')))
          for (const terms of watches.values()) {
            const hits=papers.filter((_,i)=>terms.every(term=>words[i].has(term)))
            const card=details(terms.join(' + ')+' · '+hits.length)
            card.append(note(t('Shared words only. Check the registration before linking papers.',
              '検索語が一致した論文です。関連付ける前に登録番号を確認してください。')))
            for(const item of hits){
              const row=note('')
              row.append(link(item.url,(item.title||item.url)+' ↗'))
              card.append(row)
            }
            updates.append(card)
          }
        }
        for (const d of changes) {
          const card=details(d.symbol+' · '+d.previous+' → '+d.current)
          const c=merged.candidates.find(c=>c.symbol===d.symbol)
          if (c) {
            for (const p of c.passages) if (!p.keys.some(k=>baseline.has(k))) card.append(cite(p))
            const docs=reviewRecords([...pool,...papers],merged,c.symbol)
            card.append(button(t('Add evidence and prepare reassessment','根拠を追加して再評価を準備'),()=>{
              const added=attach(docs)
              card.append(note(t('Added · ','追加件数 · ')+added))
              question(t('Reassess the human literature for ','ヒトでの研究を再評価してください。対象は ')+d.symbol+' · '+snapshot.query+
                t('. Compare the newly retrieved reports with prior evidence by actual publication year and cohort. Missing chronology is unresolved. New records: ',
                '。今回取得した資料と従来の根拠を出版年と対象集団で比較し、時系列が不明な場合は判断を保留してください。追加資料 ')+d.added.join(', ').slice(0,1400))
            }))
          }
          updates.append(card)
        }
      } catch {
        if (current===revision && runEpoch===epoch) status.textContent=t('Check failed. Baseline unchanged.','確認に失敗しました。元の結果は保持しています。')
      } finally { runNow.disabled=false }
    }
    const runNow=button(t('Check now','今すぐ確認'),run)
    const watch=button(t('Check hourly in this tab','このタブで毎時確認'),()=>{
      if (timer) {
        clearInterval(timer)
        watch.textContent=t('Check hourly in this tab','このタブで毎時確認')
        timer=undefined; epoch++
        status.textContent=t('Stopped.','停止しました。')
      } else {
        timer=setInterval(run,3600000)
        watch.textContent=t('Stop hourly checks','毎時確認を停止')
      }
    })
    control.append(note(t('Sends this query to Europe PMC for ten results per check. Compares against this screen. Newly retrieved papers can be older. Refreshing the screen stops the watch. No Savant calls.',
      '確認ごとにこの検索語をEurope PMCへ送り、上位10件をこの画面の結果と比較します。新たに取得した資料には古い論文も含まれます。画面を更新すると定期確認が止まります。Savantは呼び出しません。')),
      runNow,watch,status,updates)
    screen.append(control)
  }

  function review(row,c,snapshot) {
    const {symbol,passages,evidence}=c
    const panel=details(title+' · '+symbol)
    const prior=assessments.get(symbol)
    const record=prior?.record||{checks:{}}
    if(prior) delete record.coverageCheck
    // A changed selection requires renewed confirmation even when the name is unchanged.
    if (prior && JSON.stringify(prior.passages)!==JSON.stringify(passages)) {
      record.verified=record.checked=false
    }
    const judgments=prior && JSON.stringify(prior.passages)===JSON.stringify(passages)
      ? prior.judgments : passages.map(reading)
    assessments.set(symbol,{record,passages,judgments})
    const identity=el('div')
    const matches=reference?.get(symbol)||[]
    if (!reference) identity.append(note(t('Load the HGNC file above to look up public identifiers.',
      '上の欄でHGNCファイルを読み込むと公開識別子を確認できます。')))
    else if (matches.length!==1) identity.append(note(matches.length
      ? t('Ambiguous symbol. Check all matches.','複数の記号に一致します。対応を確認してください。')
      : t('No HGNC match. Check the literal abbreviation.','HGNCとの一致なし。略語の意味を確認してください。')))
    for (const hit of matches) {
      identity.append(link('https://www.genenames.org/data/gene-symbol-report/#!/hgnc_id/'+hit.id,
        [hit.symbol,hit.id,hit.type].join(' · ')),el('br'))
    }
    const idSelect=el('select')
    idSelect.add(new Option(t('Choose after checking the source','原文を確認して選択'),''))
    for (const m of matches) idSelect.add(new Option(m.symbol+' · '+m.id,m.id))
    idSelect.value=record.gene||''
    const external=el('div')
    const selected=()=>matches.find(m=>m.id===idSelect.value)
    const panelResult=note('')
    const decision=el('div')
    const dates=[...new Set(passages.filter(p=>p.signal!=='registry').map(p=>String(p.date||'').match(/^\d{4}/)?.[0]).filter(Boolean))].sort()
    const summary=()=>{
      const eligible=!!selected() && !!record.verified && !!record.prior && record.prior!=='unknown'
      const reviewed=!!record.checks.ot?.diseases && !!record.checks.chembl?.mechanisms
      const needsDates=record.emerging || record.overlooked
      record.classification=noveltyLabel({...record,verified:eligible && (!needsDates || dates.length>=2),checked:reviewed && record.checked},evidence)
      panelResult.textContent=labels[record.classification]
      if (needsDates && dates.length<2) panelResult.textContent+=t(' · Two publication years required','・出版年の異なる文献が必要です')
      if (record.classification==='unresolved' && record.prior==='none') panelResult.textContent+=t(' · Verify identity and both databases. Check at least two papers excluding reviews. Check for intervention mentions, trials, publication alerts and ambiguous symbols.','・記号と両データベースを照合してください。総説を除く文献を2件以上確認し、介入の記述、試験登録、出版情報の警告、記号の曖昧さを調べてください。')
    }
    function externalSources() {
      external.replaceChildren()
      const gene=selected()
      if (!gene) return
      external.append(note(t('Each check sends just the displayed identifier. Results are partial. Check the disease and indication in the source.',
        '照合先には表示した識別子だけを送ります。結果は一部です。疾患名と適応を原資料で確認してください。')))
      function checkSource(key,provider,id) {
        if (!id) { external.append(note(provider+t(' · identifier unavailable','・識別子なし'))); return }
        const output=el('div')
        function draw() {
          output.replaceChildren()
          const data=record.checks[key]
          if (!data) return
          output.append(note(data.checkedAt))
          if (key==='ot') {
            output.append(link('https://platform.opentargets.org/target/'+data.id,
              provider+' · '+data.symbol+' · '+data.diseases.length+' / '+data.total))
            for (const d of data.diseases) output.append(note(d.name+' · '+d.id))
          } else if (data.mechanisms) {
            output.append(link('https://www.ebi.ac.uk/chembl/explore/target/'+data.id,
              data.id+' · '+data.mechanisms.length+' / '+data.total))
            for (const m of data.mechanisms) output.append(el('br'),link('https://www.ebi.ac.uk/chembl/explore/compound/'+m.id,
              m.id+' · '+(m.description||'')))
          } else output.append(note(t('No unique human target in returned records.','取得範囲でヒトの標的を特定できません。')))
        }
        const request=button(provider+' · '+id,async()=>{
          request.disabled=true
          delete record.checks[key]
          summary()
          output.textContent=t('Checking…','照合中…')
          try {
            const data=await lookup(provider,id)
            if (!output.isConnected || selected()!==gene) return
            if (key==='ot' && data.symbol!==gene.symbol) throw Error()
            record.checks[key]={...data,checkedAt:new Date().toISOString()}
            draw()
            summary()
          } catch { output.textContent=t('Lookup failed or identifiers differ. No conclusion.','照合失敗または識別子の不一致。判定は保留です。') }
          finally { request.disabled=false }
        })
        external.append(request,output)
        draw()
      }
      checkSource('ot','Open Targets',gene.ensembl)
      checkSource('chembl','ChEMBL',gene.proteins?.length===1?gene.proteins[0]:null)
    }
    idSelect.onchange=()=>{
      record.gene=idSelect.value
      record.checks={}
      record.verified=record.checked=false
      record.reference=record.reason=''
      for (const input of decision.querySelectorAll('textarea')) input.value=''
      options.value='unknown'
      options.onchange()
      for (const input of decision.querySelectorAll('input[type=checkbox]')) input.checked=false
      externalSources()
      summary()
    }
    if (matches.length) identity.append(field(t('HGNC identity','HGNCでの対応'),idSelect))
    externalSources()
    const options=el('select')
    for (const [key,label] of Object.entries({
      unknown:t('Prior work not checked','既報未確認'),same:t('Prior work in this disease','対象疾患の既報を確認'),
      other:t('Prior work only in another indication','ほかの適応でのみ既報を確認'),
      emerging:t('Growing evidence over time','関連研究の増加を確認'),
      revisit:t('Earlier objection and later evidence','過去の懸念と後年の根拠を確認'),
      none:t('No precedent found in reviewed sources','調査範囲内で先行例なし')
    })) options.add(new Option(label,key))
    options.value=record.prior||'unknown'
    options.onchange=()=>{
      record.prior=options.value
      record.sameDisease=options.value==='same'
      record.otherDisease=options.value==='other'
      record.emerging=options.value==='emerging'
      record.overlooked=options.value==='revisit'
      summary()
    }
    decision.append(field(t('What did you verify?','既報の調査結果'),options))
    for (const [key,label] of [['verified',t('I checked identity and disease in the paper','記号と疾患を原文で確認済み')],
      ['checked',t('I reviewed both databases, trials and prior work','両データベース、試験登録、既報を確認済み')]]) {
      const input=check()
      input.checked=!!record[key]
      input.onchange=()=>{record[key]=input.checked;summary()}
      decision.append(field(label,input))
    }
    for (const [key,label] of [['reference',t('Source ID and search scope','出典の識別子と検索範囲')],
      ['reason',t('Reason, counterevidence and missing evidence','判断理由・反証・不足する根拠')]]) {
      const input=el('textarea')
      input.rows=2
      input.maxLength=1600
      input.value=record[key]||''
      input.oninput=()=>{record[key]=input.value;summary()}
      decision.append(field(label,input))
    }
    summary()
    const search=[symbol,snapshot.query].join(' ').slice(0,300)
    const patents=link('/app#target-patents='+encodeURIComponent(search),t('Prepare in Patent Discovery ↗','特許探索で検索を準備 ↗'))
    panel.append(identity,external,patents,note(t('Opens another tab. Check terms before sending.','別タブで開きます。送信前に検索語を確認してください。')),
      decision,panelResult,note(t('Provisional reviewer assessment. No conclusion about efficacy, safety or global novelty.',
        '調査者による暫定評価です。有効性、安全性、世界での新規性は未確認です。')))
    const compare=details(t('Would a short search keep these papers?','検索上位に残る文献を調べる'))
    const terms=el('input')
    terms.type='text'
    terms.maxLength=600
    terms.value=snapshot.query
    const count=el('select')
    for(const k of [8,16,32,64,128])count.add(new Option(String(k),String(k)))
    const results=el('div')
    results.setAttribute('aria-live','polite')
    const reset=()=>{
      delete record.coverageCheck
      results.replaceChildren()
    }
    const show=run=>{
      results.replaceChildren(note(t('Papers retained / cited papers · ','上位に残った文献 / 候補に言及した文献・')+run.retained+' / '+run.works+
        t(' · passages present · ','・残った記述 ')+run.passages+' / '+run.items.length),
        note(t('Ranked / available · ','順位あり / 検索対象・')+run.ranked+' / '+run.total))
      for (const item of run.items){
        const d=details((item.included?t('Included','上位'):t('Outside','上位外'))+' · '+
          (item.rank||t('No match','一致なし'))+' · '+item.work)
        if (!item.matched) d.append(note(t('This passage is missing from the selected version of the paper.',
          '検索対象の本文または抄録に該当箇所がありません。')))
        d.append(cite(item))
        results.append(d)
      }
    }
    const run=()=>{
      reset()
      if(!terms.value.trim())return
      record.coverageCheck=paperCoverage(pool,snapshot,c,terms.value.trim(),Number(count.value))
      show(record.coverageCheck)
    }
    terms.oninput=count.onchange=reset
    compare.className='paperCompare'
    compare.append(note(t('Local BM25 ranking of one version per paper, preferring the body. Checks which passages remain in the selected papers. No model call. Your comparison and search terms are included in saved target reports.',
      '文献ごとに本文を優先し、端末内でBM25の順位と残る記述を調べます。モデルの呼び出しはありません。標的レポートには比較用の検索語と結果も保存されます。')),
      field(t('Comparison query','比較用の検索語'),terms),field(t('Paper limit','上位件数'),count),
      button(t('Check locally','端末内で比較'),run),
      button(t('Try the original query with ','元の検索語に追加して比較・')+symbol,()=>{
        terms.value=snapshot.query+' '+symbol
        run()
      }),results)
    panel.append(compare)
    const revisit=el('textarea')
    revisit.rows=2
    revisit.maxLength=1200
    const response=note('')
    panel.append(field(t('Second Chances · why was this set aside?','再評価・以前に見送った理由'),revisit),
      button(t('Add papers and prepare reassessment','論文を追加して再評価を準備'),()=>{
        if (!revisit.value.trim() || dates.length<2) {
          response.textContent=t('Enter the prior concern. This review requires at least two publication years.',
            '以前の懸念を入力してください。出版年の異なる文献が必要です。')
          return
        }
        const added=attach(reviewRecords(pool,snapshot,symbol))
        record.concern=revisit.value.trim()
        response.textContent=t('Added · ','追加件数 · ')+added
        question('Second Chances · '+symbol+' · '+snapshot.query+' · '+record.concern+
          t('. Contrast dated human evidence before and after the objection. Check cohort overlap, null outcomes and remaining uncertainty. No claim of reversal without exact citations.',
          '。過去の懸念と後年のヒト研究を原文と出版年で比較し、集団の重複、差がなかった結果、不明点を示してください。引用なしに結論の変化を断定しないでください。'))
      }),response)
    revisit.value=record.concern||''
    const referenced=new Set(c.passages.map(p=>p.work))
    const overlaps=snapshot.sharedRegistrations.filter(g=>g.works.some(w=>referenced.has(w.work)))
    if(overlaps.length)panel.append(note(t('Check for overlapping studies · ','参加者が重複する可能性のある試験・')+
      overlaps.map(g=>g.id).join(', ')))
    const related=()=>linkedPapers.filter(pair=>pair.sources.some(s=>referenced.has(s.work)))
    const linked=el('div')
    panel.append(linked)
    const refresh=()=>{
      linked.replaceChildren()
      const found=related()
      if(!found.length)return
      linked.append(note(t('Related paper pairs to check before counting studies · ','研究数を数える前に確認する論文の組 · ')+found.length))
      for(const pair of found){
        const label=judgmentLabel(pair.decision)
        linked.append(button(label+' · '+pair.sources.map(s=>s.work).join(' + '),()=>{
          const parent=screen.querySelector('#trialPairReview')
          const card=parent.querySelector('#linkedPaper'+linkedPapers.indexOf(pair))
          parent.open=card.open=true
          card.querySelector('summary').focus()
          card.scrollIntoView({block:'center'})
        }))
      }
    }
    reviewUpdates.add(refresh)
    refresh()
    const readings=details(t('Review each passage','引用ごとに判断を記録'))
    readings.append(note(t('Your notes are stored in the exported JSON. They do not change the automated labels.',
      '判断とメモはJSONに保存します。自動分類は変わりません。')))
    readings.ontoggle=()=>{
      if(!readings.open||readings.querySelector('select'))return
      for(const [i,p] of passages.entries())readings.append(reviewPassage(p,judgments[i]))
    }
    panel.append(readings)
    const evidenceFile=()=>({judgments,paperPairs:related(),sharedRegistrations:overlaps,query:snapshot.query,searchedAt:snapshot.searchedAt,coverage:snapshot.coverage,
      hgncDigest:referenceHash,identity:selected(),matches,assessment:record,candidate:c})
    panel.append(button(t('Save target evidence JSON','標的の根拠をJSONで保存'),()=>save(symbol+'-evidence.json',evidenceFile())),
      button(t('Save target report HTML','標的レポートをHTMLで保存'),()=>{
        const doc=document.implementation.createHTMLDocument(title+' · '+symbol)
        doc.documentElement.lang=t('en','ja')
        const colors=el('meta')
        colors.name='color-scheme'
        colors.content='light dark'
        doc.head.append(colors)
        const layout=el('style')
        layout.textContent='body{overflow-wrap:anywhere} pre{white-space:pre-wrap}'
        doc.head.append(layout)
        doc.body.append(el('h1',doc.title),note(snapshot.query+' · '+snapshot.searchedAt),el('h2',labels[record.classification]),
          note(t('Reviewer judgement only. Novelty and clinical validity unverified.','調査者の暫定評価です。新規性と臨床的妥当性は未確認です。')),
          note(record.reference||''),note(record.reason||''),el('h2',t('Original passages','引用原文')))
        const ratings=readings.querySelectorAll('select')
        for (const [i,p] of passages.entries()){
          const rating=ratings[i]||reviewPassage(p,judgments[i]).querySelector('select')
          doc.body.append(note(p.signal+' · '+p.direction),cite(p),note(t('Your reading','あなたの判断')+' · '+rating.selectedOptions[0].text+' '+judgments[i].comment))
        }
        if(related().length){
          doc.body.append(el('h2',t('Related papers · reviewer judgments','関連する論文と調査者の判断')))
          for(const pair of related()){
            doc.body.append(note(pair.sources.map(s=>s.work).join(' + ')+' · '+judgmentLabel(pair.decision)),
              note(t('Unverified model interpretation · ','モデルの解釈（未確認）・')+pair.reason))
          }
        }
        doc.body.append(el('h2',t('Review record','確認記録')),el('pre',JSON.stringify(evidenceFile(),null,2)))
        save(symbol+'-evidence.html','<!doctype html>'+doc.documentElement.outerHTML,'text/html;charset=utf-8')
      }))
    row.append(panel)
  }
  return {history,year,start,clear,historical,overview,review,radar,stop,
    get historicalMode(){return !!selectedYear}}
}
