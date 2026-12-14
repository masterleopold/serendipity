import {readFileSync} from 'node:fs'

// Only the plotted values travel with the trial replay. Never read a user's workspace.
const text = file => readFileSync(import.meta.dir+'/docs/'+file,'utf8')
const json = name => JSON.parse(text(name+'.json'))
const counts = (rows, values) => values.map(value => rows.filter(x=>x===value).length)
const number = i => String(i+1).padStart(2,'0')

export function visualizationSamples(p,pairRuns) {
  const replay = text('replay.html')
  const saved = JSON.parse(replay.slice(replay.indexOf('})({"publicResults":')+3,replay.lastIndexOf(',function fixture(')))
  const archive = text('second-chances.html')
  const modes = JSON.parse(text('four-modes-ja.html').split('id="payload" type="application/json">')[1].split('</script>')[0])
  const files = ['Library/2020.md','Engineering/2025.md','Operations/2026.md']
  const links = modes[0].split('\n\n').map(block=>files.map(file=>{
    const line=block.split('\n').find(x=>x.includes(file+':1  “'))
    return !line ? 0 : line.includes('−') ? -1 : 1
  }))
  const study=p.groups.scope.followup
  const picks=study.methods[0].picks
  const members=picks.flatMap(group=>group.members)
  const methods=['TF-IDF','BM25','Dense','Hybrid']
  const trials=study.census
  const years=[...new Set(members.map(m=>m.date.slice(0,4)))].sort()
  const runs=json('decision-runs')
  const examples=[]
  // A row is a label followed by one value per series. Paired strings are UI translations.
  function add(group,slug,shape,title,caption,source,columns,rows,route,options={}) {
    examples.push({group,slug,shape,title,caption,source,columns,rows,route,...options})
  }
  const ferry=['Fictional ferry · four saved analyses','架空のフェリー・保存した4件の分析']
  const museum=['Fictional museum · saved runs','架空の博物館・保存した実行結果']
  const pub=['PubMed · 1,201 papers','PubMed・論文1,201件']
  const pep=['Python · 729 proposals','Python・提案729件']
  const stages=[['Discovery','発見'],['Counterevidence','反証'],['Omission','除外'],['Alternative','別解'],['Conditions','判断条件'],['New evidence','追加資料']]
  const reports=p.workingArchive.history.map(h=>h.findings[0])
  const names=[['Second chances','再検討'],['Connections','つながり'],['Contradictions','矛盾'],['Education','教育']]
  const refs=links.map((row,i)=>[names[i],...row])
  const linkNote=['Each line joins a finding on the left to a cited file on the right. Orange indicates an objection.','左の仮説と右の引用元を線で結びます。オレンジは反証です。']
  add('discovery','network','network',['Discovery Network','仮説ネットワーク'],linkNote,ferry,files,refs,'/four-modes#network')
  add('trials','challenge','field',['Discovery Challenge','検索チャレンジ'],
    ['Find the 11 papers from three exact groups in input order. Each dot is a paper.','入力順に並んだ1,201個の点から、完全一致した3組の論文11件を探せます。'],pub,
    [['Papers','論文数'],['Complete shortlists','全論文がそろう検索結果数']],p.challenge.goals.map((g,i)=>['0'+g.slot,g.ids.length,p.challenge.counts[i]]),'#challenge',
    {positions:p.challenge.goals.map(g=>g.ids),size:p.challenge.pmids.length,unit:['2,073 distinct shortlists of 128 papers each','128件ずつ選んだ2,073通りの検索結果']})
  add('archive','story','bars',['Discovery story','発見の経緯'],
    ['How many of nine Python proposals did each input recover? The second count allows unique whitespace corrections.','9件の提案のうち引用できた件数です。2列目は空白を補って一意に照合できた引用も含みます。'],pep,
    [['Strict','完全一致'],['With recovery','空白補正を含む']],
    [...archive.matchAll(/data-mode="(.*?)" aria-pressed="\w+"><span data-ja="([^"]+)">([^<]+).*?>(\d+) \/ 9 strict.*?>(\d+) \/ 9 with recovery/g)].map(m=>[[m[3],m[2]],+m[4],+m[5]]),'/study#story')
  add('discovery','atlas','arcs',['Discovery Atlas','発見マップ'],
    ['Each arc connects consecutive citations for one idea. Positions are record IDs in the full input.','1つの仮説で引用した資料を入力順に結びます。数値は資料IDです。'],
    ['17,550 synthetic records','架空の資料17,550件'],[['First','最初'],['Middle','中間'],['Last','最後']],
    saved.ideas.map((idea,i)=>[[['Library','図書館'],['Theatre','劇場'],['Museum','博物館']][i],...idea.excerpts.map(e=>e.index).sort((a,b)=>a-b)]),'/atlas',{size:17550})
  add('discovery','map','matrix',['Discovery Map','仮説の比較表'],
    ['Read across each hypothesis. +1 supports it, −1 challenges it and 0 means the file was not cited.','仮説ごとに引用元を横に並べました。+1は支持、−1は反証、0は引用なしです。'],ferry,files,refs,'/four-modes')
  add('discovery','impact','bars',['Quote impact','引用の影響範囲'],
    ['Which findings would lose a citation if a file disappeared? Counts show citation roles, not a model rerun.','資料を外すと何件の仮説が引用を失うか、役割別に数えました。モデルの再実行は伴いません。'],ferry,
    [['Support','支持'],['Objection','反証']],files.map((name,i)=>[name,...counts(links.map(r=>r[i]),[1,-1])]),'/four-modes#impact')
  add('discovery','confidence','matrix',['Evidence confidence','根拠の評価'],
    ['Saved ratings across four dimensions. Low, medium and high are 1, 2 and 3. Zero means unknown.','保存された4項目の評価です。1は低、2は中、3は高、0は不明です。'],ferry,
    [['Impact','影響'],['Feasibility','実現性'],['Originality','独自性'],['Evidence','根拠']],
    modes[1].map((m,i)=>[names[i],...['impact','feasibility','originality','evidence'].map(k=>['Unknown','Low','Medium','High'].indexOf(m[k]))]),'/four-modes')
  add('discovery','timeline','matrix',['Discovery Timeline','発見のタイムライン'],
    ['Trace citations through six checks. A filled cell means that record was cited at that step.','6回の検証で引用元がどう変わったかを示します。色の付いたセルはその回に引用した資料です。'],museum,
    p.workingArchive.records.map((_,i)=>'ID '+(i+1)),reports.map((r,i)=>[stages[i],...p.workingArchive.records.map((_,j)=>Number(r.evidence.some(e=>e.id===j+1)))]),'#searchFirst')
  add('discovery','dashboard','bars',['Discovery Dashboard','発見ダッシュボード'],
    ['Compare the number of records submitted with the number cited at each step.','各段階で入力した資料数と、回答が引用した資料数を比較できます。'],museum,
    [['Submitted','入力'],['Cited','引用']],reports.map((r,i)=>[stages[i],p.workingArchive.history[i].size,new Set(r.evidence.map(e=>e.id)).size]),'#searchFirst')
  add('discovery','feedback','matrix',['Living Archive','資料追加による再評価'],
    ['The last record changes the assessment. Each row marks one recorded verdict.','最後の資料で仮説の評価が変わります。各行はその時点の判定です。'],museum,
    [['Supported','支持あり'],['Weakened','根拠が弱まった'],['Contradicted','矛盾あり']],
    reports.map((r,i)=>[stages[i],...counts([r.status],['supported','weakened','contradicted'])]),'#searchFirst')
  const registrations=[...new Set(members.map(m=>m.code))]
  add('trials','matches','network',['Trial matches','試験と論文のつながり'],
    ['Each proposal points to the registrations of its papers. A branch means multiple IDs appeared in a group.','各候補から論文の登録番号に線を引きました。分岐は複数の登録番号が混在した候補です。'],pub,
    registrations,picks.map((g,i)=>[number(i),...counts(g.members.map(m=>m.code),registrations)]),'#reviewLeads')
  add('trials','years','matrix',['Publication timeline','発表年の分布'],
    ['Each row counts papers by publication year for one of the five original proposals.','修正前の5組について、論文を発表年ごとに集計しました。'],pub,years,
    picks.map((g,i)=>[number(i),...counts(g.members.map(m=>m.date.slice(0,4)),years)]),'#reviewLeads')
  add('trials','search','bars',['Shared words','共通する語'],
    ['How many search terms do the two starting papers share? Each row is one proposal.','起点となる論文2件に共通する検索語の数を候補別に比べられます。'],pub,
    [['Terms','共通語']],study.queries.proposals.map(g=>['0'+g.slot,g.pair.terms.length]),'#searchFirst')
  add('trials','ranks','matrix',['Search depth','検索順位'],
    ['Four rankings for each proposed paper. A slash means no rank was recorded.','4方式での各論文の順位です。斜線は順位の記録がない箇所です。'],pub,methods,
    members.map(m=>[m.pmid,...['tfidf','bm25','dense','hybrid'].map(k=>m.positions[k])]),'#searchDepth')
  add('trials','frontier','scatter',['Record budget','検索件数と網羅性'],
    ['Each point is a saved combination of ranked lists. The axes show unique papers and complete trials.','点は検索結果の組み合わせです。横軸は重複を除く論文数、縦軸は論文がそろった試験数です。'],pub,
    [['Unique papers','論文数'],['Complete trials','そろった試験数']],study.prefixCoverage.map((r,i)=>[number(i),r.used,r.covered]),'#prefixCoverage')
  add('trials','trace','matrix',['Where groups disappear','試験ごとの照合結果'],
    ['Each row is a registration. 2 means an exact match, 1 any other result with all papers available, and 0 missing input.','行は登録番号です。2は完全一致、1はそれ以外の結果、0は入力不足です。'],pub,
    trials[0].trace.map(x=>x.method),trials.map(r=>[r.code,...r.trace.map(x=>x.state==='exact'?2:x.state==='absent'?0:1)]),'#compareRuns')
  add('trials','inputs','bars',['Full vs. shortlisted','全件入力と検索の比較'],
    ['Of 16 eligible trials, how many were present in full and how many did Savant match exactly?','対象の16試験について、全論文が入力された数と、Savantが完全に照合した数を比べます。'],pub,
    [['Available','入力にそろった組'],['Exact','完全一致']],study.methods.map(r=>[r.method,r.available,r.exact]),'#compareRuns')
  add('trials','cost','scatter',['Token use','入出力トークン'],
    ['Input tokens on the horizontal axis and output tokens on the vertical axis for the same three runs.','同じ3回の実行について、横軸に入力、縦軸に出力のトークン数を示します。'],pub,
    [['Input','入力'],['Output','出力']],study.methods.map(r=>[r.method,r.usage.input,r.usage.output]),'#compareRuns')
  add('trials','contribution','bars',['Marginal contribution','入力別の寄与'],
    ['Compare each method with the full input. Counts refer to exact groups out of 22.','各方式と全件入力を比べ、対象22組のうち完全一致した組数を示します。'],['PubMed · 1,136 papers','PubMed・論文1,136件'],
    [['Full only','全件のみ'],['Both','両方'],['Other only','比較方式のみ']],p.groups.contributions.map(({scope,counts:c})=>[scope,c.fullOnly,c.both,c.otherOnly]),'#contribution')
  add('trials','two-stage','bars',['Two-stage search','2段階検索'],
    ['Compare the full input with fixed and two-stage searches on a separate collection.','別の資料群で全件入力と固定検索、2段階検索を比べました。'],['PubMed · 1,002 papers','PubMed・論文1,002件'],
    [['Available','入力にそろった組'],['Exact','完全一致']],p.horizon.results.map(r=>[r.name,r.covered,r.exact]),'#challenge')
  add('trials','registry','bars',['Registration audit','登録番号の照合'],
    ['How many papers share the hidden registration in the nearest list and in the union of all 15 lists?','同じ登録番号を持つ論文が、個別の検索候補と15件分の候補全体に何件含まれるかを比較します。'],['PubMed · registry review','PubMed・登録番号の確認'],
    [['Top','上位'],['Union','統合']],p.registry.map(r=>[r.pmid,r.top,r.union]),'#registryAudit')
  const refsByGroup=p.librarySample.proposals
  const codes=[...new Set(refsByGroup.flatMap(g=>g.flatMap(m=>m.codes)))]
  add('trials','library','network',['Zotero library','Zoteroの文献'],
    ['Follow the proposed groups to the identifiers in six fictional references.','架空の文献6件について、候補の組から登録番号をたどれます。'],['Synthetic references','架空文献'],codes,
    refsByGroup.map((g,i)=>[number(i),...counts(g.flatMap(m=>m.codes),codes)]),'#libraryExample')
  const positions=[...archive.matchAll(/<div class="archive">(.*?)<\/div>/g)].map(m=>
    [...m[1].matchAll(/<i>|<a /g)].flatMap(([tag],i)=>tag==='<i>'?[]:[i]))
  const archiveMethods=examples.find(x=>x.slug==='story').rows
  add('archive','coverage','field',['Public archive','公開アーカイブ'],
    ['One dot per proposal in archive order. Highlighted dots include every distinct proposal with a strict quote, including non-targets.','1点が1件の提案です。対象外の提案も含め、引用が完全一致した資料をアーカイブの順に示します。'],pep,
    [['Quoted proposals','引用した提案数']],positions.map((ids,i)=>[archiveMethods[i][0],ids.length]),'/study#coverage',{positions,size:729})
  const depths=json('open-lineage').ranks
  add('archive','lineage','bars',['Design lineage','設計の系譜'],
    ['For 41 documented links, count the reference ranks within each cutoff. The rows are cumulative.','記録された41件の関連について、指定した順位以内に入る件数を累計で示します。'],pep,
    [['Links','関連数']],[1,5,10,25,50,100,200,500,729].map(k=>['≤ '+k,depths.filter(v=>v>0&&v<=k).length]),'/atlas#lineage')
  const statuses=json('time-study').statuses
  const values=[...new Set(statuses.map(o=>o.status))]
  add('archive','time-machine','bars',['Time Machine','過去の提案'],
    ['Count the status labels of proposals in the historical sample.','過去の資料群に含まれる提案を、当時の状態ごとに数えました。'],['Python · historical sample','Python・過去の資料群'],
    [['Proposals','提案数']],values.map(x=>[x,statuses.filter(o=>o.status===x).length]),'/atlas#time')
  add('archive','search-steps','bars',['Search replay','検索の推移'],
    ['Count the proposal IDs at each step with and without a topic hint.','分野のヒントを与えた場合と与えない場合で、各段階の提案数を比較します。'],pep,
    [['First','1回目'],['Second','2回目'],['Third','3回目']],json('deep-search').trials.map(r=>[r.mode,...r.steps.map(s=>s.ids.length)]),'/atlas#deep')
  add('archive','deadline','bars',['Python deadline','Pythonの期限'],
    ['Compare how many records each run received when tracing the deadline.','期限を調べた各回で、入力した資料の件数を比較します。'],'Python',
    [['Records','資料数']],json('deadline').experiment.trials.map(r=>[r.method,r.count]),'/deadline')
  const snapshots=JSON.parse(text('silent-change.html').match(/const snapshots=(.*)/)[1])
  add('archive','storage','matrix',['Silent change','保存先の変更'],
    ['1 means in-memory storage. 0 means file storage. Compare the same settings across Django versions.','1はメモリ、0はファイルへの保存です。同じ設定でDjangoのバージョンごとの違いを比較できます。'],'Django',
    [['Legacy','旧設定'],['Modern','新設定']],['4.2.16','5.0','5.1'].map(v=>[v,...['legacy','modern'].map(k=>Number(snapshots[v+' '+k]==='InMemoryStorage'))]),'/silent-change')
  const releaseTrials=JSON.parse(text('between-releases.html').match(/const trials=(.*)/)[1])
  add('archive','releases','matrix',['Between releases','リリース間の変更'],
    ['Each column is a target passage. A highlighted cell means that run matched the passage.','各列は照合対象の一節で、色の付いたセルはその回に一致した箇所です。'],'Kubernetes',
    Array.from({length:5},(_,i)=>number(i)),releaseTrials.map(o=>[o.name+' · '+o.records,...o.matched.map(Number)]),'/between')
  const benchmarks=json('discovery-comparison')
  add('checks','benchmarks','matrix',['Public data lab','公開資料の比較'],
    ['Compare target hits for nine selectors. Each archive has three queries, in saved order.','9方式が拾った対象資料の数です。各資料群の3つの検索条件を記録順に並べています。'],['534 public records','公開資料534件'],
    benchmarks[0].rows.map(o=>o.method),benchmarks.map((r,i)=>[r.archive+' '+(1+i%3),...r.rows.map(o=>o.hits)]),'/demo#coverage')
  add('checks','ablation','bars',['Context Ablation Lab','入力条件の比較'],
    ['Complete links out of three and exact citations out of nine. The two measures have different denominators.','3組のつながりと9件の引用を別々に集計しています。'],['Savant 1.4 · synthetic records','Savant 1.4・架空の資料'],
    [['Links / 3','完全な組 / 3'],['Exact / 9','引用一致 / 9']],saved.rows.filter(r=>r.model==='Savant 1.4').map(r=>[r.size+' · '+r.condition,r.score.links.length,r.score.exact]),'/demo#lab')
  add('checks','release-check','matrix',['Release benchmark','リリースの照合'],
    ['Each column represents one release within its repository. Colored cells indicate a correct match.','1列がリポジトリ内の1リリースです。色の付いたセルは照合の正解を示します。'],['20 public releases','公開リリース20件'],
    Array.from({length:10},(_,i)=>number(i)),json('release-scores').results.map(r=>[r.repo,...r.rows.map(o=>Number(o.correct))]),'/atlas#locked')
  for(const {suite,documents,summaries} of json('patent-study-results').runs){
    add('checks','patent-'+suite,'bars',suite==='claims'?['Patent claim chart','特許の構成要件']:['Patent components','特許の部品比較'],
      ['Each row shows hits among four reference pairs for one query. The counts do not determine patentability.','検索条件ごとに、参照する4組のうち何組が一致したかを示します。特許性の判断には使えません。'],
      [documents.length+' patents','特許'+documents.length+'件'],[['Full','全件'],'TF-IDF'],summaries.filter(o=>o.method==='full').map(r=>
        [number(r.index),r.hits,summaries.find(o=>o.method==='tfidf'&&o.index===r.index).hits]),'/demo#patents')
  }
  add('checks','literature','matrix',['Literature evidence','文献の根拠'],
    ['Compare two reference checks per query. A colored cell marks a verified match.','各検索条件で2件の参照資料を照合しました。色の付いたセルが一致を示します。'],'PubMed',
    ['01','02'],json('literature-results').rows.map(r=>[number(r.topic)+' / '+number(r.index)+' · '+r.method,...r.status.map(x=>Number(x==='matched'))]),'/demo#literature')
  add('checks','exception','bars',['The hidden exception','例外条件の検証'],
    ['Compare available and matched evidence across saved runs. Some runs change the source set.','入力に含まれた根拠と照合できた根拠を比較します。実行ごとに資料が異なる場合があります。'],['Birch · synthetic records','Birch・架空の資料'],
    [['Available','入力に含まれる根拠'],['Matched','一致した根拠']],runs.map(r=>[r.method,r.score.available,r.score.matched]),'/?benchmark#birch')
  const illustration=['Illustrative review · fictional ferry','操作例・架空のフェリー']
  const progress=[['Planned','計画中'],['In progress','検証中'],['Done','完了']]
  add('discovery','planner','matrix',['Discovery Action Planner','検証アクションプラン'],
    ['Example workflow for four hypotheses. The highlighted cell shows the current review stage.','4つの仮説を検証する操作例です。色の付いたセルが各仮説の進捗です。'],illustration,progress,
    names.map((name,i)=>[name,...counts([[1,2,0,1][i]],[0,1,2])]),'')
  add('discovery','review-loop','matrix',['Discovery Feedback Loop','検証結果の振り返り'],
    ['Illustrative reviewer decisions for the same four hypotheses. These choices are examples, not measured outcomes.','同じ4つの仮説に判断を記録した例です。検証の実測値は含みません。'],illustration,
    [['Keep','採用'],['Review','再検討'],['Hold','保留']],names.map((name,i)=>[name,...counts([[1,0,2,1][i]],[0,1,2])]),'')
  const changes=json('impact').runs[1].answer.changes
  const events=[...new Set(changes.flatMap(c=>[c.earlier,c.exception]))]
  add('discovery','decisions','network',['Decision changes','判断の変更'],
    ['Two decisions cite the same new event. Follow each line to a record and line number on the right.','2つの判断が同じ出来事を引用しています。右側は資料番号と行番号です。'],['Synthetic policies · 1,056 records','架空の規定1,056件'],
    events,changes.map((c,i)=>[number(i),...counts([c.earlier,c.exception],events)]),'/?demo=impact')
  const objections=json('objections')
  add('discovery','objections','matrix',['Beyond Search','検索で漏れた反論'],
    ['A filled cell means a 32-record list included the reference objection. Only cases with a reference ID are shown.','32件の候補に参照対象の反論が含まれた場合に色が付きます。参照IDがある例を表示します。'],'ArguAna',
    [['Fixed','固定'],['Adaptive','追加検索']],objections.targets.flatMap(({target},i)=>target===null?[]:[[number(i),...['fixed','adaptive'].map(k=>Number(objections.lists[k][i].includes(target)))] ]),'/?demo=objections')
  const exact=trials.filter(r=>r.trace.some(o=>['all','words'].includes(o.method)&&o.state==='exact'))
  add('trials','evidence-graph','field',['Evidence graph','根拠の分布'],
    ['Dots mark the input positions of papers in exact groups found by Savant or by shared words. Choose a registration to isolate its papers. A value of 1 means an exact match.','Savantまたは共通語検索で完全一致した組の論文を入力順に示します。登録番号で絞り込めます。1は完全一致です。'],pub,
    ['Savant',['Shared words','共通語']],exact.map(r=>[r.code,...['all','words'].map(k=>Number(r.trace.some(o=>o.method===k&&o.state==='exact')))]),'#compareRuns',
    {positions:exact.map(r=>r.members.map(m=>p.challenge.pmids.indexOf(m.pmid))),size:p.challenge.pmids.length})
  const topics=[['Knee osteoarthritis','変形性膝関節症'],['Insomnia','不眠症'],['Low back pain','腰痛']]
  const pairs=['PubMed · three collections','PubMed・3つの資料群']
  add('trials','blocks','bars',['One request or four','1回と4分割の比較'],
    ['For the same 128 papers, compare registered pairs among the first five proposals, together or in four blocks.','同じ128件を一度に入力した場合と4分割した場合で、最初の5組の登録番号の一致数を比べます。'],pairs,
    [['Together','一括'],['Four blocks','4分割']],pairRuns.map((r,i)=>[topics[i],r.methods[4].results.slice(0,5).filter(x=>x.match).length,r.split.firstFive]),'#trialBlocks')
  add('trials','pairs','matrix',['Pair depth map','ペアの検索範囲'],
    ['Each cell counts matched proposals for a collection and input method.','資料群と入力方式ごとに、登録番号が一致したペアの数を示します。'],pairs,
    [['Full','全件'],'BM25 · 8','TF-IDF · 8','TF-IDF · 32','TF-IDF · 128'],pairRuns.map((r,i)=>[topics[i],...r.methods.map(m=>m.matched)]),'#trialDepthMap')
  add('trials','sequence','bars',['Search sequence','段階ごとの追加件数'],
    ['Count new matches as the same search expands from 32 to 128 and then to all abstracts.','32件から128件、全抄録へと広げた各段階で、新たに一致したペアを数えます。'],pairs,
    ['32','128',['Full','全件']],pairRuns.map((r,i)=>[topics[i],...r.sequence.map(s=>s.added)]),'#trialSequence')
  add('trials','pair-coverage','bars',['Pair coverage','ペアの網羅性'],
    ['For each collection, compare all reference pairs with pairs matched by any of the five runs.','資料群ごとに参照ペアの総数と、5回のうちいずれかで一致した数を比較します。'],pairs,
    [['Reference','対象'],['Matched','一致']],pairRuns.map((r,i)=>[topics[i],r.coverage.links.length,r.coverage.links.filter(l=>l.picks.length).length]),'#trialCoverage')
  add('trials','periods','bars',['Across publication years','発表年をまたぐ照合'],
    ['Papers published through 2022 and after 2022 form two pools. Compare submitted and matched pairs.','2022年までとそれ以後の論文を組み合わせた候補数と一致数を比較します。'],['PubMed · 1,136 papers','PubMed・論文1,136件'],
    [['Proposed','候補'],['Matched','一致']],p.methods.map((r,i)=>[['Savant · 1,136','Savant · 128','TF-IDF'][i],r.picks.length,r.matched]),'#trialYears')
  const chart=JSON.parse(text('patent-40-components.html').split('id="payload" type="application/json">')[1].split('</script>')[0])[3][0].patentEvidence.chart
  add('checks','invention-gap','bars',['Invention gap map','発明の構成要件と根拠'],
    ['Count direct and related passages for each proposed element. The last row covers the combination. Zero means no recorded citation.','提案の各要素に直接対応する記述と関連する記述を数えました。最終行は組み合わせ全体で、0は引用なしです。'],['Patent review · candidate 1','特許の照合・候補1'],
    [['Direct','直接対応'],['Related','関連']],chart.patentElements.map((name,i)=>[name,...counts(chart.patentRelations.filter((_,j)=>+chart.patentRows[j]===i),['direct','related'])]),'')
  const blind=json('blind-results')
  add('checks','forecast','matrix',['Blind forecast','結果を伏せた予測'],
    ['Each column is one source line in the saved forecast. Review labels distinguish context from direct evidence.','各列は予測で引用した行です。検証時の判定に従い、背景情報と直接の根拠を分けました。'],['Public releases · saved review','公開リリース・保存した判定'],
    blind.proposal.locations,[[['Context','背景情報'],...blind.rows.map(r=>Number(r.relation==='context'))],[['Other','その他'],...blind.rows.map(r=>Number(r.relation!=='context'))]],'/demo#blind')
  const delta=json('discovery-delta')
  add('archive','delta','bars',['Discovery Delta','候補の変化'],
    ['Each row counts the pairs proposed under three input conditions in the saved comparison.','3つの入力条件で提案されたペアの件数を、実行ごとに比較します。'],['Saved comparison','保存した比較結果'],
    ['wide','shortlist','spread'],[...new Set(delta.rows.map(x=>x.index))].map(i=>[number(i),...['wide','shortlist','spread'].map(k=>delta.rows.find(x=>x.mode===k&&x.index===i).picks.length)]),'/?demo=objections#delta')
  add('discovery','target-atlas','network',['Target Discovery Atlas','標的の関連図'],
    ['Trace shared papers across three fictional candidates. A shared source only indicates co-mention.','架空の候補3件がどの論文に登場するかを示します。同じ文献に記載があることだけを表します。'],['Illustrative sample · fictional papers','操作例・架空の論文'],
    ['P1','P2','P3','P4'],[['A',1,1,0,1],['B',0,1,1,0],['C',1,0,1,1]],'')
  // A repeated request may have the same digest but a different start time.
  const times=json('visual-run-times')
  const provenance=new Map()
  function register(slugs,kind,files,entries=[],note=null){
    const sources=files?files.split(' '):[]
    if(entries.some(r=>r.receipt))sources.push('visual-run-times.json')
    const model=entries.length?'SubQ Savant 1.4':null
    for(const id of slugs.split(' ')){
      if(provenance.has(id))throw Error('Duplicate source for '+id)
      provenance.set(id,{kind,files:sources,model,entries,note})
    }
  }
  function run(name,r){
    const key=r.digest+'-'+r.ms
    const receipt=times[key]?key:null
    return {name,input:r.usage.input,started:r.started||times[key]||null,receipt}
  }
  const entry=(name,input=null,dateJST=null)=>({name,input,dateJST})
  register('planner review-loop target-atlas','illustrative','')
  const usage=json('visual-usage')
  register('network map impact confidence','synthetic','four-modes-ja.html visual-usage.json',
    usage.ferry.flatMap((r,i)=>r.inputs.map((input,j)=>entry(names[i].map(s=>s+' · '+number(j)),input))),
    ['Each of the four analyses used two requests.','4種類の分析で、それぞれ2回ずつリクエストを送りました。'])
  register('timeline dashboard feedback','synthetic','working-archive.json',
    p.workingArchive.history.map((r,i)=>entry(stages[i],r.input)))
  const stress=saved.rows.filter(r=>r.model==='Savant 1.4')
  const stressEntry=r=>entry(r.size+' · '+r.condition,r.tokens)
  register('atlas','synthetic','replay.html',[stressEntry(stress.find(r=>r.condition==='full'&&r.size===17550))])
  register('ablation','synthetic','replay.html',stress.map(stressEntry))
  register('library','synthetic','library-example.json')
  register('exception','synthetic','decision-runs.json',runs.map(r=>entry(r.method,r.usage[0].prompt_tokens)))
  register('decisions','synthetic','impact.json',[run(['Full input','全件入力'],json('impact').runs[1])])

  const pepRuns=[...archive.matchAll(/<main id="([^"]+)"[^>]*><p><small>([\d,]+) input tokens/g)]
  if(pepRuns.length!==archiveMethods.length)throw Error('Missing archive usage')
  register('story coverage','real','second-chances.html',pepRuns.map((m,i)=>entry(archiveMethods[i][0],Number(m[2].replaceAll(',','')))))
  register('lineage','real','open-lineage.json')
  register('time-machine','real','time-study.json')
  register('storage','real','silent-change.html')
  register('search-steps','real','deep-search.json',json('deep-search').trials.flatMap(r=>
    r.steps.map((step,i)=>run(r.mode+' · '+number(i),step.response))))
  const experiment=json('deadline').experiment
  register('deadline','real','deadline.json',experiment.runs.map((r,i)=>run(experiment.trials[i].method,r)))
  register('releases','real','between-releases.html',releaseTrials.map(r=>entry(r.name+' × '+r.calls,r.input)),
    ['Each row totals the input for that method. The merged result includes six calls.','方式ごとに入力の合計を表示します。mergedは6回分の合計です。'])
  register('delta','real','discovery-delta.json',delta.files.map((r,i)=>{
    const [index,mode,,digest]=delta.plan.requests[i]
    if(digest!==r.digest)throw Error('Changed Delta order')
    return run(mode+' · '+number(index),r)
  }))

  const look=json('second-look')
  const comparisons=look.lock.plans.map((plan,i)=>{
    const {sent,run:result}=look.records[plan.method]
    const label=[['Full input','全件入力'],['Hybrid','複合検索'],'TF-IDF'][i]
    return run(label,{...result,started:sent.started})
  })
  const full=comparisons.slice(0,1)
  register('matches years ranks','real','second-look.json',full)
  register('challenge','real','second-look.json',full,
    ['One saved request supplied the target groups. Serendipity checked 2,073 distinct shortlists locally.','保存済みの1回の回答から対象の組を取り出し、2,073通りの検索結果をローカルで照合しました。'])
  register('search','real','second-look.json query-check.json',full)
  register('inputs cost','real','second-look.json',comparisons)
  register('trace','real','second-look.json',comparisons,
    ['Usage covers the full, hybrid and TF-IDF inputs. Other columns show additional comparisons.','入力数は全件、複合検索、TF-IDFの3方式分です。図には追加の比較結果も含みます。'])
  register('evidence-graph','real','second-look.json',full,
    ['The chart also includes matches from local word search.','図には端末内の単語検索による一致も含みます。'])
  register('frontier','real','second-look.json prefix-coverage.json')
  register('contribution','real','trial-groups.json',json('trial-groups').runs.map((r,i)=>run(p.groups.methods[i].method,r)))
  register('two-stage','real','horizon.json',json('horizon').runs.map(r=>run(r.name,r)))
  register('registry','real','registry-review.json')
  register('periods','real','periods.json',json('periods').runs.map((r,i)=>run('Savant · '+p.methods[i].papers.toLocaleString('en-US'),r)))
  const topicRuns=select=>pairRuns.flatMap((r,i)=>select(r).map((m,j)=>{
    const methods=[['Full input','全件入力'],'BM25 · 8','TF-IDF · 8','TF-IDF · 32','TF-IDF · 128']
    const label=methods[r.methods.indexOf(m)]||['Block '+j,'分割 '+j]
    return run(topics[i].map((s,k)=>s+' · '+(Array.isArray(label)?label[k]:label)),m)
  }))
  register('blocks','real','trial-links.json trial-blocks.json',topicRuns(r=>[r.methods[4],...r.split.blocks]))
  register('pairs pair-coverage','real','trial-links.json',topicRuns(r=>r.methods))
  register('sequence','real','trial-links.json',topicRuns(r=>[3,4,0].map(i=>r.methods[i])))

  register('benchmarks','real','discovery-comparison.json')
  register('release-check','real','release-scores.json visual-usage.json',
    usage.release.map(r=>({...entry(r.repo,r.input),started:r.started})))
  const patents=json('patent-study-results')
  for(const {suite,summaries} of patents.runs){
    register('patent-'+suite,'real','patent-study-results.json',
      summaries.filter(r=>!r.skipped).map(r=>entry(number(r.index)+' · '+r.method,r.tokens,patents.dateJST)),
      summaries.some(r=>r.skipped)?['TF-IDF returned no input for query 03. That request was skipped.','条件03ではTF-IDFの候補が0件だったため、リクエストを送りませんでした。']:null)
  }
  register('literature','real','literature-results.json',json('literature-results').rows.map(r=>
    entry(number(r.topic)+' / '+number(r.index)+' · '+r.method,r.tokens)))
  register('invention-gap','real','patent-40-components.html',[entry(['Candidate 1','候補1'])])
  register('forecast','real','blind-results.json visual-usage.json',[entry(['Forecast','予測'],usage.forecast.input)],
    ['The token count covers the saved forecast. '+blind.reviewer.join(', ')+' reviewed the cited lines.',
      '入力トークン数は保存した予測の分です。引用箇所の判定には'+blind.reviewer.join('、')+'を使いました。'])
  register('objections','real','objections.json',[run(['Query rewrite','検索語の書き換え'],objections.runs.rewrite)],
    ['The adaptive search uses rewritten queries. The chart compares local retrieval coverage.','追加検索には書き換えた検索語を使います。図は端末内検索での網羅性を比較します。'])
  return examples.map(item=>{
    if(!provenance.has(item.slug))throw Error('Missing source for '+item.slug)
    return {...item,provenance:provenance.get(item.slug)}
  })
}
