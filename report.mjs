import { displayAssessment, displayPlan, conditionLabels, patentRows, patentAssessment } from './vault.mjs'

function confidenceSection(profile,lines,ja){
  if(!profile?.checkedCount)return ''
  const citations=lines.flatMap(line=>{
    const m=/^  ([+−]) (.+?):(\d+)  “(.*)”$/.exec(line)
    if(!m)return []
    const [,sign,path,num,quote]=m
    return [{sign,path,num,quote}]
  })
  return '<h3>'+(ja?'根拠の信頼性':'Evidence confidence')+'</h3>'+conditionLabels(profile,citations,ja).map(s=>'<p>'+Bun.escapeHTML(s)+'</p>').join('')
}

export function chartSection(profile, lines, ja) {
  if (profile?.lens !== 'patent') return ''
  const safe = Bun.escapeHTML
  const citations = lines.flatMap(line=>{
    const found = /^  ([+−]) (.+?):(\d+)  “(.*)”$/.exec(line)
    if (!found) return []
    const [,sign,path,num,quote] = found
    return [{sign,path,num,quote}]
  })
  const rows = patentRows(profile,citations)
  if (!rows.length) return ''
  const labels = ja ? {direct:'直接の根拠',related:'関連情報',challenge:'反証',missing:'記載不足',alternative:'別構造',unverified:'反証未確認',unrelated:'無関係'}
    : {direct:'Direct evidence',related:'Related only',challenge:'Counterevidence',missing:'Missing detail',alternative:'Alternative design',unverified:'Unverified challenge',unrelated:'Unrelated'}
  const assessment = patentAssessment(profile,rows)
  rows.forEach((row,i)=>{row.direct=assessment.direct.has(i)})
  const rating = ja ? {'Fully supported':'全面的な裏付け','Partially supported':'部分的な裏付け','Unconfirmed':'未確認','Counterevidence found':'反証あり'}[assessment.verdict] : assessment.verdict
  const history = profile.patentHistory ? '<details><summary>'+(ja?'根拠の差分・履歴':'Evidence changes')+'</summary>'+assessment.links.map(l=>{
    const state=ja?{New:'新規',Repeated:'再引用',Retained:'過去の引用・原文を再確認',Reclassified:'分類変更','Not found':'原文未確認・判定対象外'}[l.state]:l.state
    return '<p>'+state+' · '+safe(rows[l.row].name)+' · '+safe(l.path+':'+l.line)+' · '+
      (l.previous?labels[l.previous]+' → ':'')+labels[l.relation]+'</p><blockquote>'+safe(l.quote)+'</blockquote>'+(l.conflict?'<blockquote>'+safe(l.conflict)+'</blockquote>':'')+'<p>'+safe(l.reason)+'</p>'
  }).join('')+'</details>' : ''
  const {fixed,agreement}=assessment
  const proofList=(lines=[])=>lines.map(line=>'<p>'+safe(line)+'</p>').join('')
  const fixedLabel=key=>key==='unverified'?(ja?'判定不可':'Unrated'):labels[key]
  const checks=fixed.length?'<details><summary>'+(ja?'固定引用の再判定 · 比較可能':'Fixed passage check · Compared')+
    ' '+agreement.compared+' / '+agreement.total+' · '+(ja?'分類一致':'Same classification')+' '+agreement.same+' / '+agreement.compared+
    '</summary><p>'+(ja?'この比較結果は総合判定に含めません。':'This separate check does not change the verdict.')+'</p>'+
    fixed.map(r=>'<p>'+safe(rows[r.row].name+' · '+r.path+':'+r.line)+' · '+fixedLabel(r.relation)+' → '+fixedLabel(r.current)+
      '</p><blockquote>'+safe(r.quote)+'</blockquote><p>'+safe(r.reason)+'</p>'+proofList(r.checks)).join('')+'</details>':''
  const stats=assessment.stability
  const ratio=(n,d)=>d?n+' / '+d:'—'
  const stability=stats?'<p>'+(ja?'引用の再現率':'Citation overlap')+' · '+ratio(stats.shared,stats.union)+
    ' · '+(ja?'分類の一致率':'Classification agreement')+' · '+ratio(stats.agreed,stats.shared)+'</p>'+
    '<details><summary>'+(ja?'繰り返し同じ評価を得た根拠':'Consistent evidence')+' · '+stats.consensus.length+'</summary>'+
    stats.consensus.map(l=>'<p>'+safe(rows[l.row].name)+' · '+safe(l.path+':'+l.line)+' · '+labels[l.relation]+'</p><blockquote>'+safe(l.quote)+'</blockquote>').join('')+'</details>':''
  const scope=profile.patentTarget!==undefined?'<p>'+(ja?'今回再検証した要件':'Only this criterion was rechecked')+' · '+safe(rows[Number(profile.patentTarget)]?.name||'')+'</p>':''
  const whole = rows.find(row=>row.combination)
  const verdict = !whole ? (ja?'組み合わせ全体は未評価':'Combination not assessed')
    : whole.direct ? (ja?'単一の引用に組み合わせ全体の記載あり':'Combination disclosed in one passage')
    : (ja?'組み合わせ全体の直接の根拠なし':'No direct citation for the combination')
  const entries = rows.map(row=>{
    const links = [...row.cells.values()].flat().map(({citation:c,relation,reason,conflict,modelRelation,checks})=>
      '<li>'+labels[relation]+' · '+safe(c.path+':'+c.num)+' · '+safe(reason)+proofList(checks)+(modelRelation?'<p>'+(ja?'モデルは直接の根拠と判定しましたが、荷重経路の統合を引用から確認できず、関連情報としました。':'Model: direct. The check could not verify a shared load path.')+'</p>':'')+(conflict?'<blockquote>'+safe(conflict)+'</blockquote>':'')+(['·','~'].includes(c.sign)?'<blockquote>'+safe(c.quote)+'</blockquote>':'')+'</li>')
    return '<h4>'+(row.combination?(ja?'組み合わせ全体 · ':'Full combination · '):'')+safe(row.name)+'</h4>'+(links.length ? '<ul>'+links.join('')+'</ul>' : '')+
      (row.direct ? '' : '<p>'+(ja?'直接の根拠なし。追加検索の候補':'No direct citation. Suggested query')+' · '+safe(row.query)+'</p>')
  })
  const headings={'Documented features':'資料に明記された構成','Potential differences':'差別化の候補','Open questions':'要確認の項目'}
  const summary=Object.entries(assessment.summary).map(([title,items])=>
    '<h4>'+(ja?headings[title]:title)+'</h4><p>'+safe(items.join(' / ') || '—')+'</p>').join('')
  return summary+'<h3>'+(ja?'構成要件対比表':'Claim chart')+'</h3><p>'+
    (ja?'Savantによる引用の分類です。新規性や権利範囲は判断できません。':'Savant classified these passages. This does not establish novelty or claim scope.')+
    '</p><p>'+rating+' · '+verdict+'</p>'+scope+checks+stability+history+entries.join('')
}

const dark =
  '--paper:#151c20;--ink:#f1eee4;--positive:#80dbc4;--negative:#ffa484;--rule:#4a555a'
export function render(
  report,
  size,
  date = new Date(),
  language = 'en',
  constraints = [],
  profiles = [],
) {
  const ja = language === 'ja'
  const safe = Bun.escapeHTML
  const flags = constraints.length
    ? '<section><h2>' +
      (ja ? '確認が必要な制約' : 'Constraints to check') +
      '</h2><p>' +
      (ja
        ? '抽出時に見つかった制約です。自動的に反証としては数えません。'
        : 'Flagged during extraction. These passages do not count as counterevidence by default.') +
      '</p>' +
      constraints
        .map(
          (r) =>
            '<blockquote><small>' +
            safe(r.path + ':' + r.line) +
            '</small><p>' +
            safe(r.text) +
            '</p></blockquote>',
        )
        .join('') +
      '</section>'
    : ''
  const cards = report
    .split('\n\n')
    .map((block, i) => {
      const [title, ...lines] = block.split('\n')
      const rows = lines
        .map((line) => {
          const text = safe(line.slice(4))
          if (line.startsWith('  + '))
            return '<p class="for">+ ' + text + '</p>'
          if (line.startsWith('  − '))
            return '<p class="against">− ' + text + '</p>'
          if (line.startsWith('Assessment · '))
            return (
              '<h3' +
              (ja ? '>評価<' : '>Assessment<') +
              '/h3><p>' +
              safe(displayAssessment(line.slice(13), ja)).replaceAll('\n', '<br>') +
              '</p>'
            )
          if (line.startsWith('Test · '))
            return (
              '<h3' +
              (ja ? '>検証方法<' : '>How to test it<') +
              '/h3><p>' +
              safe(displayPlan(line.slice(7), ja)).replaceAll('\n', '<br>') +
              '</p>'
            )
          return '<p>' + safe(line) + '</p>'
        })
        .join('')
      return (
        '<article><small' +
        (ja ? '>仮説 /' : '>HYPOTHESIS /') +
        ' ' +
        String(i + 1).padStart(2, '0') +
        '</small><h2>' +
        safe(title) +
        '</h2><details open><summary' +
        (ja ? '>根拠と評価<' : '>Evidence and assessment<') +
        '/summary>' +
        rows + confidenceSection(profiles[i], lines, ja) + chartSection(profiles[i], lines, ja) +
        '</details></article>'
      )
    })
    .join('')
  return `<!doctype html><html lang="${ja ? 'ja' : 'en'}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
<title>Serendipity</title><style>
:root{--measure:48rem;--space:1rem;--section:2rem;--line:1px;--font:1rem/1.85 system-ui;--brand:italic 2.5rem Georgia;--meta:.85rem/1.6 monospace;--headline:600 1.32rem/1.7 system-ui}
:root,:root[data-theme="light"]{--paper:#faf9f4;--ink:#19272c;--positive:#006952;--negative:#a33815;--rule:#cccac1}
@media(prefers-color-scheme:dark){:root{${dark}}}
:root[data-theme="dark"]{${dark}}
body{max-width:var(--measure);margin:auto;padding:var(--space);background:var(--paper);color:var(--ink);font:var(--font);overflow-wrap:anywhere}
h1{font:var(--brand)}h2{font:var(--headline)}small{font:var(--meta);font-variant-numeric:tabular-nums}
article{margin-top:var(--section);padding-top:var(--section);border-top:var(--line) solid var(--rule)}
.for,small{color:var(--positive)}.against{color:var(--negative)}summary{cursor:pointer}
</style></head><body><h1>Serendipity</h1><small>${date.toISOString().slice(0, 10)} UTC · ${Number(size)} ${ja ? 'ノート' : 'NOTES'} · SAVANT 1.4</small>${flags}${cards}</body></html>`
}
