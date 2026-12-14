import { targetWorkspace } from './target-workspace.mjs'
import { reviewMarker, isReview, literatureKeys, publicationFlags, compareScreens, symbolAliases, targetLeads } from './targets.mjs'
export { literatureKeys, publicationFlags, compareScreens, symbolAliases, targetLeads }
export function parseOps(xml, publication, section = 'claims') {
  if (/<!DOCTYPE/i.test(xml)) throw Error('Invalid OPS XML')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) throw Error('Invalid OPS XML')
  const nodes = (root, name) =>
    Array.from(root.getElementsByTagNameNS('*', name))
  const value = (root, name) => nodes(root, name)[0]?.textContent.trim() || ''
  if (publication) {
    const description = section==='description'
    const text = nodes(doc, section)
      .flatMap(n=>{
        const paragraphs=nodes(n,description?'p':'claim')
        return (paragraphs.length?paragraphs:[n]).map(p=>p.textContent.trim())
      })
      .join('\n')
    if (!text) throw Error('No '+section+' returned')
    return [
      {
        id: publication,
        url: 'https://patents.google.com/patent/' + publication,
        title: publication + (description?' · Description':' · Claims'),
        text,
      },
    ]
  }
  return nodes(doc, 'exchange-document').map((d) => {
    const id = ['country', 'doc-number', 'kind']
      .map((k) => d.getAttribute(k))
      .join('')
    if (!/^[A-Z]{2}[A-Z0-9]+$/.test(id)) throw Error('Invalid publication ID')
    return {
      id,
      url: 'https://patents.google.com/patent/' + id,
      family: /^[A-Za-z0-9._-]{1,80}$/.test(d.getAttribute('family-id')||'') ? d.getAttribute('family-id') : undefined,
      title: value(d, 'invention-title'),
      date: value(nodes(d, 'publication-reference')[0] || d, 'date'),
      text: nodes(d, 'abstract')
        .map((a) => a.textContent.trim())
        .join('\n'),
    }
  })
}

export function compare(text, terms) {
  const lines = text.split(/\r?\n/)
  return terms.map((term) => {
    const index = lines.findIndex((line) =>
      term
        .split('|')
        .some(
          (t) =>
            t.trim() && line.toLowerCase().includes(t.trim().toLowerCase()),
        ),
    )
    return index < 0 ? null : { line: index + 1, quote: lines[index] }
  })
}

const destinations = {
  'Google Patents': 'https://patents.google.com/?q=',
  GitHub: 'https://github.com/search?type=repositories&q=',

  PATENTSCOPE: 'https://patentscope.wipo.int/search/en/search.jsf',
}

export function articleRecords(data) {
  const doc = new DOMParser().parseFromString(data.articles || data.article, 'application/xml')
  if (doc.querySelector('parsererror')) throw Error('Invalid article XML')
  const full = !!data.article
  const records = [...doc.querySelectorAll(full ? 'article' : 'PubmedArticle')].map(node => {
    const metadata = full ? node.querySelector('front article-meta') || node : node
    const get = selector => metadata.querySelector(selector)?.textContent.trim()
    const pmid = full ? get('article-id[pub-id-type="pmid"]') : get('MedlineCitation > PMID') || get(':scope > PMID')
    const doi = get(full ? 'article-id[pub-id-type="doi"]' : 'ArticleId[IdType="doi"]')
    const pmc = get(full ? 'article-id[pub-id-type="pmcid"],article-id[pub-id-type="pmc"]' : 'ArticleId[IdType="pmc"]')
    const pmcid = pmc && 'PMC' + pmc.replace(/^PMC/, '')
    const text = [...node.querySelectorAll(full ? 'body title,body p' : 'Abstract AbstractText')]
      .map(p => [p.getAttribute('Label'), p.textContent.trim()].filter(Boolean).join(' · ')).join('\n')
    const flags = publicationFlags([node.getAttribute('article-type'),
      ...Array.from(metadata.querySelectorAll('PublicationType'),n=>n.textContent),
      ...Array.from(metadata.querySelectorAll('CommentsCorrections'),n=>n.getAttribute('RefType'))])
    const updates = []
    for (const link of metadata.querySelectorAll('CommentsCorrections')) {
      const ref = link.getAttribute('RefType')
      const flag = {RetractionOf:'retracted',ErratumFor:'corrected',ExpressionOfConcernFor:'concern'}[ref]
      const original = link.querySelector('PMID')?.textContent.trim()
      if (typeof flag==='string' && /^\d+$/.test(original)) updates.push({key:'pmid:'+original,flag})
    }
    return { flags, updates, types:[node.getAttribute('article-type'),...Array.from(metadata.querySelectorAll('PublicationType'),n=>n.textContent)].filter(Boolean), id: full ? pmcid : pmid, pmid, pmcid, doi,
      kind: full ? 'Article body' : 'Abstract',
      title: get(full ? 'article-title' : 'ArticleTitle'),
      date: get(full ? 'pub-date year' : 'PubDate Year'),
      url: full ? 'https://europepmc.org/articles/' + pmcid : 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/',
      text }
  })
  if (full && !records[0]?.text) throw Error('Article body unavailable')
  return records
}

export function installResearch(root, workspace) {
  root.translate = false
  const language = document.getElementById('language')
  let lens,
    generation = 0,
    timer,
    busy = false
  const el = (tag, text = '') => {
    const item = document.createElement(tag)
    item.textContent = text
    return item
  }
  let panel
  function build(next) {
    if (next === lens) return
    panel?.abort()
    panel = new AbortController()
    lens = next
    root.dataset.lens = lens
    generation++
    clearInterval(timer)
    timer = null
    busy = false
    root.replaceChildren()
    const patent = lens === 'patent'
    const business = ['business', 'chances', 'discover', 'chains'].includes(lens)
    root.hidden = !patent && !business && lens !== 'drug'
    if (root.hidden) return
    const t = (en, ja) => (language.value === 'ja' ? ja : en)
    const button = (text, fn) => {
      const b = el('button', text)
      b.type = 'button'
      b.onclick = fn
      return b
    }
    const field = (name, control) => {
      const label = el('label', name)
      label.append(control)
      return label
    }
    const provider = el('select'),
      query = el('input'),
      status = el('p'),
      results = el('div')
    query.type = 'text'
    query.maxLength = 300
    status.role = 'status'
    const options = patent
      ? [
          'EPO',
          'EPO CQL',
          'EPO claims',
          'EPO description',
          'EPO family',
          'Google Patents',
          'PATENTSCOPE',
          'JPO',
          'USPTO',
          'GitHub',
        ]
      : ['Europe PMC', 'PubMed', 'ClinicalTrials.gov', 'Crossref', 'Savant planner']
    for (const name of business ? ['SubQ', 'OpenAlex', 'GitHub', 'Google Patents'] : [...options, 'OpenAlex', 'SubQ', ...(patent ? ['Crossref'] : ['Google Patents'])])
      provider.add(new Option(name === 'SubQ' ? 'SubQ Web Search' : name, name))
    const notice = el('p'),
      controls = el('div')
    controls.className = 'row'
    root.append(
      el('summary', t('Web search & external sources', 'Web検索・外部資料')),
      el(
        'p',
        t(
          'Enter public terms only. Files stay here. Selected abstracts join your next analysis after review.',
          '公開できる語句だけを入力してください。ファイルは検索先に送りません。追加した抄録は次回の分析時に送信前の確認対象になります。',
        ),
      ),
      field(t('Destination', '検索先'), provider),
      field(t('Public query or number', '検索語または番号'), query),
      notice,
      controls,
      status,
      results,
    )
    const guidance = el('p', business
      ? t('Look for buyer evidence and competing explanations.', '購入実績や別の説明を公開資料で調べます。')
      : patent
        ? t('Check earlier disclosures and publication dates.', '先行文献や公開日を調べます。')
        : t('Check human studies, trial records and contrary findings.', 'ヒト研究や試験登録情報、反証候補を調べます。'))
    query.parentNode.before(guidance)
    root.addEventListener('webfollowup', event => {
      if (!busy) prepare('SubQ', event.detail)
    }, { signal: panel.signal })
    const seen = new Set()
    const plan = el('div')
    plan.className = 'row'
    if (!patent) status.before(plan)
    let gapClaim
    function prepare(name, value) {
      gapClaim = undefined
      provider.value = name
      query.value = value.slice(0, 300)
      reset()
      root.open = true
      query.focus()
    }
    const notices = {retracted:t('Retracted','撤回済み'),notice:t('Editorial notice','訂正・撤回等の通知'),
      concern:t('Expression of concern','懸念表明'),corrected:t('Correction linked','訂正情報あり')}
    const pool = []
    let screening, batch
    const attempts = new Map()
    let drug, clearScreen = () => {}
    async function search(watch = false, target = provider.value, term = query.value.trim(), limit = 0, page = {}) {
      if (busy || !root.isConnected) return
      const name = target, q = term
      if (!q) return
      const version = generation
      busy = true
      status.textContent = t('Searching…', '検索中…')
      try {
        const response = await fetch('/research', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: name, limit, cursor:page.cursor, offset:page.offset,
            ...(name === 'SubQ' ? { lens: business ? 'business' : lens } : {}),
            query: q,
            approved: true,
            language: language.value,
            acceptCharges: ['SubQ', 'Savant planner'].includes(name),
          }),
        })
        const data = await response.json()
        if (version !== generation) return
        if (!response.ok) throw Error(data.error || response.status)
        if (name === 'Savant planner') {
          status.textContent = t('Review a query before sending', '検索語を選び、送信前に確認してください')
          plan.replaceChildren(...data.queries.map(value => {
            const option = button(value, () => {
              prepare('PubMed', value)
              for (const item of plan.children) item.setAttribute('aria-pressed', String(item === option))
            })
            option.setAttribute('aria-pressed', 'false')
            return option
          }))
          plan.append(button(t('Clear plan', '検索計画を消去'), () => plan.replaceChildren()))
          results.replaceChildren()
          return
        }
        if (data.answer || data.history) {
          status.textContent = data.answer
            ? t(
                'Unverified leads · queries executed',
                '未検証の候補・実行した検索語',
              ) +
              ' ' +
              data.queries.join(' / ')
            : t('Application history', '出願経過')
          if (data.history) results.replaceChildren(el('pre', JSON.stringify(data.history, null, 2)))
          else {
            results.replaceChildren(el('p', data.answer))
            if (data.tokens) results.append(el('small',
              t('Input / output tokens · ', '入力 / 出力トークン · ') +
              data.tokens.input + ' / ' + data.tokens.output))
            const links = new Set()
            for (const raw of data.answer.match(/https:\/\/[^\s<>"「」]+/g) || []) {
              let url
              try { url = new URL(raw.replace(/[.,;。)、)\]]+$/, '')) } catch { continue }
              if (url.username || url.password || links.has(url.href)) continue
              links.add(url.href)
              const a = el('a', url.hostname + ' ↗')
              a.href = url.href
              a.target = '_blank'
              a.rel = 'noopener noreferrer'
              const item = el('p')
              item.append(a, document.createTextNode(' · ' + url.pathname))
              results.append(item)
              if (links.size === 5) break
            }
            results.append(el('p', t('Open the original before adding a passage. Adding a source clears the current report. Save it first.', '原文を開いて確認してください。資料を追加すると現在のレポートが消えるため、先に保存してください。')))
            if (links.size) {
              const source = el('select'), excerpt = el('textarea')
              for (const url of links) source.add(new Option(url, url))
              excerpt.maxLength = 12000
              const add = button(t('Add checked passage', '確認した原文を資料に追加'), async () => {
                const url = source.value, text = excerpt.value.trim()
                if (!text || busy || version !== generation) return
                const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url))
                if (version !== generation) return
                const id = Array.from(new Uint8Array(bytes).slice(0, 8), b => b.toString(16).padStart(2, '0')).join('')
                status.textContent = workspace.add('External/Web-' + id + '.txt',
                  ['User-provided excerpt · original page not independently verified', url, text].join('\n'), url)
                  ? t('Added', '追加しました') : t('Duplicate or workspace busy', '追加済み、または処理中です')
              })
              results.append(field(t('Original URL', '原文URL'), source),
                field(t('Paste original text · checked by you only', '確認した原文を貼り付け（自動照合なし）'), excerpt), add)
            }
            if (!business) results.append(button(patent
              ? t('Check with EPO', 'EPOで照合') : t('Check with PubMed', 'PubMedで照合'),
              () => prepare(patent ? 'EPO' : 'PubMed', q)))
          }
          return
        }
        const claims = name === 'EPO claims'
        const description = name === 'EPO description'
        const records = data.articles || data.article ? articleRecords(data) : data.xml
          ? parseOps(data.xml, claims || description ? q : null, description?'description':'claims')
          : data.records
        if (data.article && (records.length !== 1 || records[0].pmcid !== q))
          throw Error(t('Article identifier mismatch','本文の識別子が一致しません'))
        let count = 0
        for (const record of records) {
          const { id, title, date, url, text } = record
          if (
            !/^[a-z0-9._-]+$/i.test(id) ||
            !URL.canParse(url) ||
            new URL(url).protocol !== 'https:' ||
            seen.has(name + ':' + url)
          )
            continue
          seen.add(name + ':' + url)
          count++
          if (limit || (data.article && screening && pool.some(r=>r.pmcid===q)))
            pool.push({...record,provider:name})
          if (limit && drug?.historicalMode) continue
          const card = el('details'),
            link = el('a', id + ' ↗')
          link.href = url
          link.target = '_blank'
          link.rel = 'noopener noreferrer'
          card.append(
            el('summary', [name, date, title || id].filter(Boolean).join(' · ')),
            link,
            el('p', text || t('No abstract', '抄録なし')),
          )
          if (patent && name.startsWith('EPO')) {
            const publication=id
            if (/^[A-Z]{2}\d{4,14}(?:[A-Z]\d?)?$/.test(publication)) {
              if (!claims) card.append(button(t('Fetch claims','請求項を取得'),()=>search(false,'EPO claims',publication)))
              if (!description) card.append(button(t('Fetch description','明細書を取得'),()=>search(false,'EPO description',publication)))
            }
          }
          const keys = literatureKeys(record)
          if (!patent) {
            card.append(el('small', [record.journal, ...keys.slice(0, -1)].filter(Boolean).join(' · ')))
            if (record.pmcid && !data.article)
              card.append(button(t('Fetch article body from Europe PMC', 'Europe PMCから本文を取得'),
                () => search(false, 'PMC full text', record.pmcid)))
            if (keys[0]?.startsWith('doi:') && name !== 'Crossref')
              card.append(button(t('Check DOI on Crossref', 'CrossrefでDOIを照合'),
                () => search(false, 'Crossref', keys[0].slice(4))))
            if (/^W[0-9]+$/.test(id)) {
              card.append(button(t('References · OpenAlex', '引用文献 · OpenAlex'), () => search(false, 'References', id)),
                button(t('Citing works · OpenAlex', '被引用文献 · OpenAlex'), () => search(false, 'Citing works', id)))
            }
          }
          if (record.flags?.length) card.prepend(el('p',record.flags.map(k=>notices[k]).join(' · ')))
          if (text && !record.flags?.some(k=>['retracted','notice'].includes(k))) {
            const add = button(
              data.article ? t('Use article body instead of abstract', '抄録に代えて本文を使用')
              : name === 'ClinicalTrials.gov' ? t('Add registry record', '試験登録情報を追加')
              : description ? t('Add description to sources','明細書を資料に追加')
              : claims
                ? t('Add claims to sources', '請求項を資料に追加')
                : t('Add abstract to sources', '抄録を資料に追加'),
              () => {
                const path =
                  'External/' + name.replaceAll(' ', '-') + '-' + id + '.txt'
                const note = [
                  title,
                  date,
                  url,
                  ...(record.family ? ['family_id: '+record.family] : []),
                  ...(patent ? [] : keys.slice(0, -1)),
                  description ? 'Description' : claims ? 'Claims' : record.kind || 'Abstract',
                  ...(!patent && isReview(record) ? [reviewMarker] : []),
                  text,
                ].join('\n')
                const added = workspace.add(path, note, url, patent ? [url] : keys, !!data.article, claims || description ? name : '')
                if (added && patent && gapClaim) {
                  const {claim,baseline} = gapClaim
                  card.append(button(t('Recheck original invention with added records', '追加資料で元の発明を再検証する準備'), () =>
                    root.dispatchEvent(new CustomEvent('patentrecheck',{detail:{claim,baseline}}))))
                }
                status.textContent = added
                  ? t('Added', '追加しました')
                  : t(
                      'Duplicate or workspace busy',
                      '追加済み、または処理中です',
                    )
              },
            )
            const quote = el('textarea'),
              match = el('p')
            quote.maxLength = 3000
            quote.oninput = () => {
              const excerpt = quote.value.trim()
              const pos = text.indexOf(excerpt)
              match.textContent = !excerpt
                ? ''
                : pos < 0
                  ? t('No exact match', '一致なし')
                  : t(
                      'Exact match in source · line ',
                      '資料内に完全一致・行 ',
                    ) + text.slice(0, pos).split('\n').length
            }
            card.append(
              add,
              field(t('Verify quotation', '引用を照合'), quote),
              match,
            )
          }
          results.prepend(card)
        }
        status.textContent =
          new Date().toLocaleTimeString() +
          ' · ' +
          count +
          t(' new records in returned results', '件の新しい検索結果')
        if (data.article && screening && pool.some(r=>r.pmcid===q)) {
          attempts.set(q,'loaded')
          if (!batch) screening()
        }
        if (limit) return {provider:name,returned:records.length,accepted:count,atLimit:records.length>=limit,
          total:data.total,nextCursor:data.nextCursor,nextOffset:data.nextOffset}
        if (watch && !timer) {
          timer = setInterval(() => {
            if (version !== generation) return
            if (provider.value !== name || query.value.trim() !== q)
              return reset()
            search(true)
          }, 3600000)
          configure()
        }
      } catch (error) {
        if (version === generation) {
          clearInterval(timer)
          timer = null
          configure()
          status.textContent = error.message
          if (name==='PMC full text' && screening) {
            attempts.set(q,'failed')
            if (!batch) screening()
          }
          if (limit) return {provider:name,failed:true}
        }
      } finally {
        if (version === generation) busy = false
      }
    }
    function configure() {
      const name = provider.value,
        q = query.value.trim()
      controls.replaceChildren()
      const info = {
        'Savant planner': t('Savant proposes three editable queries. No web search runs automatically.', 'Savantが検索語を3案作成します。Web検索は自動実行しません。'),
        'EPO description': 'EP1000000 · EPO_KEY / EPO_SECRET',
        'EPO claims': 'EP1000000 · EPO_KEY / EPO_SECRET',
        'EPO CQL': 'CPC / IPC · cpc=G06F · EPO_KEY / EPO_SECRET',
        'EPO family': 'EP1234567 · EPO_KEY / EPO_SECRET',
        EPO: 'EPO_KEY / EPO_SECRET',
        JPO: '2016045210 · JPO_ACCESS_TOKEN',
        USPTO: '12345678 · USPTO_API_KEY',
        SubQ: t(
          'SubQ may generate additional web queries, retain searches and charge for usage. No automatic retry.',
          'SubQ が追加の検索語を生成します。検索履歴の保存や料金発生の可能性があります。自動再送はしません。',
        ),
        PATENTSCOPE: t(
          'Open and enter terms manually.',
          '移動先で検索語を入力してください。',
        ),
      }
      notice.textContent = info[name] || ''
      if (/PRIVATE KEY-----|(?:api[_-]?key|password|secret)\s*[:=]/i.test(q)) {
        notice.textContent = t(
          'Remove possible credentials.',
          '認証情報らしき文字列を削除してください。',
        )
        return
      }
      if (name in destinations) {
        if (!q && name !== 'PATENTSCOPE') return
        const a = el('a', name + ' ↗')
        a.href =
          destinations[name] +
          (name === 'PATENTSCOPE' ? '' : encodeURIComponent(q))
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
        controls.append(a)
        return
      }
      if (!q) return
      notice.append(el('p', name + ' ← ' + q))
      if (timer) {
        controls.append(
          button(t('Stop hourly watch', '1時間ごとの監視を停止'), () => {
            clearInterval(timer)
            timer = null
            generation++
            busy = false
            configure()
            status.textContent = t('Stopped', '停止しました')
          }),
        )
        return
      }
      controls.append(
        button(
          name === 'Savant planner' ? t('Accept charges and plan queries', '料金に同意して検索計画を作成')
          : name === 'SubQ'
            ? t('Accept charges and search', '料金に同意して検索')
            : t('Send query', '検索語を送信'),
          () => search(),
        ),
      )
      if (['EPO', 'EPO CQL', 'OpenAlex', 'Europe PMC'].includes(name))
        controls.append(
          button(
            t(
              'Watch top 10 hourly in this tab · API usage may cost extra',
              'このタブで上位10件を毎時確認（API料金の可能性あり）',
            ),
            () => search(true),
          ),
        )
    }
    function reset() {
      generation++
      clearInterval(timer)
      timer = null
      busy = false
      clearScreen()
      screening = batch = undefined
      attempts.clear()
      pool.length = 0
      seen.clear()
      results.replaceChildren()
      status.textContent = ''
      configure()
    }
    provider.onchange = query.oninput = reset
    configure()
    document.getElementById('reset').addEventListener('click', () => {
      query.value = ''
      gapClaim = undefined
      reset()
    }, { signal: panel.signal })
    if (business) return
    if (!patent) {
      const all = ['PubMed', 'Europe PMC', 'OpenAlex', 'ClinicalTrials.gov', 'Crossref']
      const depth = el('select'), screen = el('section')
      for (const n of [10, 50, 100]) depth.add(new Option(String(n), String(n)))
      const aliases = el('textarea'), warning = el('p')
      aliases.rows = 2
      aliases.maxLength = 4000
      aliases.placeholder = 'ABC1 ABC-1'
      let mapping = new Map()
      const apply = button(t('Apply aliases locally','別名を端末内で反映'),()=>{
        try {
          mapping = symbolAliases(aliases.value)
          warning.textContent = ''
          screening?.()
        } catch (e) {
          warning.textContent = t('Invalid or conflicting symbol · ','形式または対応が不正です · ') + e.message
        }
      })
      const enrich = button(t('Fetch next 10 available article bodies from Europe PMC','Europe PMCで本文を追加取得（次の最大10件）'),async()=>{
        if (!screening || busy || batch || timer) return
        const run = batch = {version:generation}
        const ids = pending().slice(0,10)
        enrich.disabled = true
        stop.hidden = false
        for (const id of ids) {
          if (batch !== run || run.version !== generation || run.stop) break
          await search(false,'PMC full text',id)
        }
        if (batch !== run || run.version !== generation) return
        batch = undefined
        stop.hidden = true
        screening?.()
      })
      const stop = button(t('Stop after this article','この論文で停止'),()=>{if(batch) batch.stop=true})
      stop.hidden = true
      function pending() {
        return [...new Set(pool.map(r=>r.pmcid).filter(id=>/^PMC[0-9]+$/.test(id) && !attempts.has(id)))]
      }
      drug=targetWorkspace({el,t,button,field,workspace,pool,screen,question:text=>{
        idea.value=text
        idea.oninput()
        idea.focus()
      }})
      panel.signal.addEventListener('abort',drug.stop,{once:true})
      let previous, searchedAt
      function showScreen(q, log, limit, coverage) {
        const more=el('div')
        for (const name of ['PubMed','Europe PMC']) {
          const pages=coverage.filter(c=>c.provider===name && !c.failed)
          const last=pages.at(-1)
          if (!last) continue
          const n=pages.reduce((s,p)=>s+p.returned,0)
          more.append(el('p',name+' · '+n+' / '+(last.total??'?')))
          if ((!last.nextCursor && !last.nextOffset) || n>=last.total || pages.length>=100) continue
          const next=button(t('Next page · ','次のページ · ')+name,async()=>{
            if (busy || batch || !next.isConnected) return
            next.disabled=true
            const id=generation
            const result=await search(false,name,q,limit,{cursor:last.nextCursor,offset:last.nextOffset})
            if (generation!==id) return
            coverage.push(result || {provider:name,failed:true})
            log.push(name+' · '+status.textContent)
            screening()
          })
          more.append(next)
        }
        if (drug.historical(q,coverage)) {
          screen.prepend(more,el('p',t('Search failures · ','検索失敗 · ')+coverage.filter(r=>r.failed).length))
          return
        }
        const report = targetLeads(pool, mapping)
        screen.replaceChildren(el('h3', t('Target leads', '標的候補') + ' · ' + report.candidates.length),
          el('p', q + ' · ' + log.join(' / ')),
          el('p', t('Save your report before adding sources. Add records, then prepare a review. Preparation replaces the prior question. No automatic submission.', '資料の追加前にレポートを保存してください。引用元を追加してから評価を準備すると、以前の問いが置き換わります。自動送信はしません。')),
          el('p', t('Unique records / without text · ', '重複除外後 / 本文・抄録なし · ') + report.unique + ' / ' + report.missing),
          el('p', t('Limited search. English symbol patterns can miss targets or match abbreviations. Counts are records, not independent studies. Check disease relevance, human evidence and prior work. Novelty is unknown.',
            '各検索先の上位分だけを対象に、英文の記号と周辺語で抽出します。略語の誤認や見落としがあります。件数は独立した研究数を示しません。疾患との関連、ヒトでの根拠、既報と新規性は未確認です。')))
        const remaining = pending().length
        enrich.disabled = !remaining || !!batch
        screen.append(el('p',t('Bodies / registry records / pending PMC IDs · ','本文取得済み / 試験登録 / 未取得のPMC ID · ') +
          [report.bodies,report.registries,remaining].join(' / ')),
          el('p',t('Search failures / at result limit / body failures · ','検索失敗 / 上限到達 / 本文取得失敗 · ') +
            [coverage.filter(r=>r.failed).length,coverage.filter(r=>r.atLimit).length,
              [...attempts.values()].filter(v=>v==='failed').length].join(' / ')),
          el('p',t('Only PMC IDs are sent for body requests. Review imported material before sending to Savant.',
            '本文の取得時にはPMC IDだけを送ります。Savantに送信する前に追加資料を確認してください。')),enrich,stop,
          field(t('Symbol groups · preferred symbol first, one group per line','標的記号の別名（1行1組、先頭が代表名、空白区切り）'),aliases),apply,warning)
        const snapshot = {version:2,query:q,limit,log,coverage,aliases:Object.fromEntries(mapping),
          articleRequests:Object.fromEntries(attempts),searchedAt,...report}
        screen.append(more)
        const {nodes,unknown}=drug.overview(snapshot,screening)
        drug.radar(snapshot,mapping,compareScreens,()=>screen.isConnected)
        const flagged = report.publications.filter(p=>p.flags.length)
        const integrity = el('details')
        integrity.append(el('summary',t('Publication alerts','出版情報の警告')+' · '+flagged.length),
          el('p',t('Retracted records and notices are excluded from screening. Missing flags do not establish validity. Review earlier imports separately.',
            '撤回済み資料と通知は候補集計から除外します。警告がなくても有効性は未確認です。追加済みの資料は別途確認してください。')))
        for (const p of flagged) {
          const link = el('a',p.flags.map(k=>notices[k]).join(' / ')+' · '+p.work+' · '+(p.title||p.url))
          link.href=p.url
          link.target='_blank'
          link.rel='noopener noreferrer'
          const line=el('p')
          line.append(link)
          for (const u of p.linked) line.append(el('small',' · '+u.source))
          integrity.append(line)
        }
        const delta = el('div')
        function comparePrevious() {
          delta.replaceChildren()
          if (!previous) return
          const changes=compareScreens(previous,snapshot)
          const currentBySymbol=new Map(report.candidates.map(c=>[c.symbol,c]))
          delta.append(el('h4',t('Changed leads','変化のあった候補')+' · '+changes.length),
            el('p',t('Compared with ','比較元 · ')+(previous.searchedAt||'—')),
            el('p',t('New to these results does not imply newly published. Check limits, aliases, body coverage and search failures.',
              '今回初めて取得した資料には過去の論文も含まれます。検索上限、別名、本文の取得状況、検索失敗も確認してください。')))
          for (const d of changes) {
            const detail=el('details')
            detail.append(el('summary',d.symbol+' · '+t('Passages ','引用数 ')+d.previous+' → '+d.current+
              (d.changed?t(' · wording or publication status changed',' · 引用または出版情報の変化あり'):'')))
            for (const key of d.added) detail.append(el('p',t('Added · ','追加 · ')+key))
            for (const key of d.absent) detail.append(el('p',t('Not in current screen · ','今回の候補集計に該当なし · ')+key))
            for (const p of previous.candidates.find(c=>c.symbol===d.symbol).passages)
              detail.append(el('p',t('Previous · ','前回 · ')+p.sentence))
            const current=currentBySymbol.get(d.symbol)
            for (const p of current?.passages||[]) detail.append(el('p',t('Current · ','今回 · ')+p.sentence))
            if (current) detail.append(button(t('Prepare updated assessment','再評価を準備'),()=>{
              idea.value = t('Reassess human literature for ','ヒトでの文献を再評価してください。') + d.symbol + ' · '+q+
                t('. Check newly retrieved sources against prior evidence. Separate corrections and retractions. Only use selected sources. New records: ',
                '。今回追加された資料と従来の根拠を照合し、訂正と撤回を区別してください。選択資料だけを対象にしてください。追加資料 ')+
                d.added.slice(0,20).join(', ').slice(0,1500)
              idea.oninput()
              idea.focus()
            }))
            delta.append(detail)
          }
        }
        const load=el('input')
        load.type='file'
        load.accept='.json'
        load.onchange=async()=>{
          const file=load.files[0]
          if (!file) return
          load.value=''
          try {
            if (file.size>32000000) throw Error()
            const parsed=JSON.parse(await file.text())
            if (!load.isConnected) return
            if (parsed.query!==q || !Array.isArray(parsed.candidates) || parsed.candidates.some(c=>
              typeof c?.symbol!=='string' || !Array.isArray(c.passages) || c.passages.some(p=>
                typeof p?.sentence!=='string' || typeof p.url!=='string' ||
                (p.keys!==undefined && !Array.isArray(p.keys))))) throw Error()
            compareScreens(parsed,snapshot)
            previous=parsed
            comparePrevious()
          } catch {
            previous=undefined
            delta.textContent=t('Choose screening JSON from the same query (up to 32 MB).','同じ検索語の候補JSON（32 MB以内）を選択してください。')
          }
        }
        comparePrevious()
        screen.append(integrity,field(t('Compare saved screening JSON locally','前回の候補JSONと端末内で比較'),load),delta)
        const gaps = {few:t('Fewer than two publications','論文2件未満'),
          abstractOnly:t('No body passage','本文の引用なし'),unclear:t('Direction unclear','方向不明'),
          flagged:t('Publication alert','出版情報に警告あり')}
        screen.append(el('p',t('Comparisons use wording in excerpts. Check populations, outcomes and study design before inferring disagreement.',
          '比較は引用中の表現に基づきます。矛盾の判断には対象集団、評価項目、研究デザインを確認してください。')))
        const labels = {mention:t('Association or mention','関連・言及'), negative:t('Possible negative finding','否定表現あり'),
          ambiguous:t('Multiple symbols · check attribution in context','複数の記号あり・原文を確認'),
          precedent:t('Possible prior intervention','介入の既報候補'), registry:t('Registry','試験登録')}
        const filter = el('select'), rows = [], tally = el('p')
        for (const [key,title] of Object.entries({
          all:t('All leads','すべての候補'), discovery:t('Beyond query · multiple papers','検索語以外・複数の文献'), multiple:t('Multiple records','複数資料'),
          body:t('Body passages','本文に記載'), mixed:t('Compare opposing wording','異なる記述を比較'), ...gaps, ...labels,
          intervention:t('Intervention wording, including negative results','否定表現も含めて介入の記述を確認'),
        })) filter.add(new Option(title,key))
        filter.onchange = () => {
          let shown = 0
          for (const {row,works,passages,evidence} of rows) {
            row.hidden = !(filter.value === 'all' || (filter.value==='discovery' && unknown.includes(row.dataset.symbol)) || (filter.value === 'multiple' && works > 1) ||
              (filter.value==='intervention' && evidence.interventionWording>0) ||
              evidence.gaps.includes(filter.value) || (filter.value==='mixed' && evidence.mixed) ||
              passages.some(p => filter.value === 'body' ? p.kind === 'Article body' : p.signal === filter.value))
            if (!row.hidden) shown++
          }
          tally.textContent = t('Shown / total · ','表示中 / 全件 · ') + shown + ' / ' + rows.length
        }
        screen.append(field(t('Filter leads','候補の絞り込み'),filter),tally)
        for (const {symbol,works,passages,evidence} of report.candidates) {
          const row = el('details')
          row.append(el('summary', symbol + ' · ' + works + ' · ' + [...new Set(passages.map(p => labels[p.signal]))].join(' / ')))
          if (evidence.reviews) row.append(el('p',t('Reviews · ','総説 · ')+evidence.reviews+t(' · Check for overlapping primary studies.','・元の研究との重複を確認してください。')))
          row.append(el('p',t('Publications / trial registrations / publications mentioning intervention · ',
            '文献 / 試験登録 / 介入に関する表現がある文献 · ')+[evidence.publications,evidence.registries,evidence.interventionWording].join(' / ')))
          if (evidence.ambiguous) row.append(el('p',t('Multiple symbols in one clause. Check which result belongs to each symbol. These clauses have no assigned direction.',
            '同じ節に複数の記号があるため、その節の判定を保留しました。どの結果がどの記号に対応するか原文で確認してください。')))
          row.append(el('p',t('Association or increase / null or unchanged · ','関連・増加 / 関連なし・変化なし · ')+evidence.positive+' / '+evidence.negative+
            (evidence.mixed?t(' · Compare across publications',' · 論文間で要比較'):'')))
          if (evidence.gaps.length) row.append(el('p',evidence.gaps.map(k=>gaps[k]).join(' · ')))
          for (const p of passages) {
            const link = el('a', [p.literal,p.work,p.review?t('Review article','総説'):'',...p.flags.map(k=>notices[k]),p.title || p.url,p.date,p.provider,p.kind==='Article body'?t('Body','本文'):''].filter(Boolean).join(' · '))
            link.href = p.url
            link.target = '_blank'
            link.rel = 'noopener noreferrer'
            row.append(link, el('p',labels[p.signal] + ' · ' + p.sentence))
          }
          const symbols = [...new Set([symbol,...passages.map(p => p.literal)])]
          const next = symbols.length === 1 ? q + ' ' + symbol : '(' + q + ') AND (' + symbols.join(' OR ') + ')'
          const revisit = button(t('Prepare prior work search','既報検索を準備') + ' · ' + next, () => prepare('PubMed', next))
          revisit.disabled = next.length > 300
          row.append(el('p',t('Check the symbol and disease first. A trial registration alone does not show a result. No intervention wording does not establish novelty.',
            'まず記号と対象疾患を確認してください。試験登録だけでは結果は分かりません。介入の記述がなくても新規性は未確認です。')))
          row.append(revisit, button(t('Add cited records for review','引用元を分析資料に追加'), () => {
            let added = 0
            for (const {url,provider,sentence,review} of passages) {
              const r = pool.find(v => v.url === url && v.provider === provider && v.text?.includes(sentence))
              if (r && workspace.add('External/' + r.provider.replaceAll(' ','-') + '-' + r.id + '.txt',
                [r.title,r.date,url,r.kind || 'Abstract',...(review ? [reviewMarker] : []),r.text].join('\n'),url,literatureKeys(r),r.kind==='Article body')) added++
            }
            status.textContent = t('Added · ','追加件数 · ') + added
          }))
          row.append(button(t('Prepare Savant review','Savantでの評価を準備'), () => {
            idea.value = t('Review human evidence for ', 'ヒトでの根拠を検討する対象は ') + symbols.join(' / ') + ' · ' + q +
              t('. Use only the supplied literature. Check symbol identity and disease subtype. Separate human association, prior intervention results and registry entries. Identify shared cohorts, conflicting findings and gaps. Compare populations and outcomes before calling findings contradictory. Cite the original passages. Treat novelty as unverified.',
              '。選択資料で記号と疾患の病型を確認し、ヒトでの関連、介入結果、試験登録を区別してください。集団の重複や不足する根拠を示し、対象集団と評価項目を比較してから矛盾を判断してください。原文を引用し、新規性は未確認としてください。')
            idea.oninput()
            idea.focus()
          }))
          row.dataset.symbol=symbol
          nodes.set(symbol,{filter,row})
          drug.review(row,{symbol,works,passages,evidence},snapshot)
          rows.push({row,works,passages,evidence})
          screen.append(row)
        }
        filter.onchange()
        screen.append(button(t('Save screening JSON','候補と検索記録をJSONで保存'), () => {
          const a = el('a')
          a.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}))
          a.download = 'target-screen.json'
          a.click()
          setTimeout(() => URL.revokeObjectURL(a.href),1000)
        }))
      }
      const multi = button(t('Search all five databases', '5つのデータベースを横断検索'), async () => {
        const q = query.value.trim()
        if (!q || busy || timer) return
        if (/PRIVATE KEY-----|(?:api[_-]?key|password|secret)\s*[:=]/i.test(q)) {
          status.textContent = t('Remove possible credentials.', '認証情報らしき文字列を削除してください。')
          return
        }
        if (!drug.year.reportValidity()) return
        reset()
        drug.start()
        const version = generation
        const limit = Number(depth.value)
        searchedAt = new Date().toISOString()
        multi.disabled = true
        const log = [], coverage = []
        for (const name of all) {
          if (version !== generation) break
          coverage.push(await search(false, name, q, limit) || {provider:name,failed:true})
          log.push(name + ' · ' + status.textContent)
        }
        if (version === generation) status.textContent = log.join(' / ')
        if (version === generation) {
          screening = () => showScreen(q,log,limit,coverage)
          screening()
        }
        multi.disabled = false
      })
      const idea = el('textarea')
      document.getElementById('reset').addEventListener('click', () => {
        plan.replaceChildren()
        idea.value = ''
        idea.oninput()
        query.value = ''
        reset()
      }, { signal: panel.signal })
      idea.maxLength = 4000
      idea.value = document.getElementById('revisit').value
      idea.oninput = () => {
        const input = document.getElementById('revisit')
        input.value = idea.value
        input.oninput()
      }
      const fromFiles = button(t('Suggest terms locally from selected notes', '選択資料から端末内で検索語を提案'), async () => {
        const version = generation
        const counts = new Map()
        for (const n of workspace.sources().slice(0, 40)) {
          const raw = n.file ? await n.file.slice(0, 8192).text() : n.text || ''
          for (const term of new Set(raw.toLowerCase().match(/[a-z]{5,}|[一-龥ァ-ヴ]{3,}/g))) {
            if (!/^(?:https|which|these|about|study|results|abstract|their|there|using|after|between|methods|patients)$/.test(term))
              counts.set(term, (counts.get(term) || 0) + 1)
          }
        }
        if (version === generation) {
          const words = [...counts].sort((a,b) => b[1]-a[1]).slice(0, 5).map(([term]) => term)
          prepare('Savant planner', words.join(' '))
          status.textContent = t('Check for private terms before sending.', '送信前に非公開の語句がないか確認してください。')
        }
      })
      root.insertBefore(el('p', t('An optional prior hypothesis is sent to Savant during analysis. Search requests use only the reviewed terms.', '過去の仮説を入力すると分析時にSavantへ送ります。検索時に送るのは確認した検索語だけです。')), provider.parentNode)
      root.insertBefore(field(t('Second Chances · prior hypothesis (optional)', '再評価したい過去の仮説（任意）'), idea), provider.parentNode)
      controls.after(fromFiles, el('p', all.join(' · ')), field(t('Results per database · provider fees may apply','各検索先の上限（利用料が発生する場合があります）'),depth),drug.history,multi,screen)
      drug.year.oninput=reset
      clearScreen = () => {
        drug.clear()
        previous = undefined
        screen.replaceChildren()
        stop.hidden = true
        aliases.value = ''
        mapping = new Map()
        warning.textContent = ''
      }
      root.addEventListener('literaturefollowup', event => {
        plan.replaceChildren()
        idea.value = event.detail.claim
        idea.oninput()
        prepare('PubMed', event.detail.query)
      }, { signal: panel.signal })
      return
    }
    const terms = el('textarea'),
      out = el('div')
    terms.maxLength = 1500
    root.addEventListener('patentfollowup', event => {
      const {query: phrase, elements} = event.detail
      root.open = true
      if (busy) {
        status.scrollIntoView({block:'center'})
        return
      }
      if (Array.isArray(elements)) {
        const text = elements.join('\n')
        if (text.length > terms.maxLength) {
          status.textContent = t('Shorten the elements to 1,500 characters before comparing.', '構成要件を1,500文字以内にまとめてから比較してください。')
          status.scrollIntoView({block:'center'})
          return
        }
        if (terms.value && terms.value!==text && !confirm(t('Replace the current comparison elements?', '入力中の構成要件を置き換えますか？'))) return
        terms.value = text
        terms.oninput()
        terms.focus()
        terms.scrollIntoView({block:'center'})
      } else if (typeof phrase==='string' && phrase.trim()) {
        if ((timer || query.value && query.value!==phrase) && !confirm(t('Replace the search and stop any active watch?', '検索語を置き換え、実行中の定期確認を停止しますか？'))) return
        prepare('EPO',phrase)
        gapClaim = typeof event.detail.claim==='string' ? event.detail : undefined
        status.textContent = t('Check the provider and remove confidential details before searching. Nothing sent.', '検索先と検索語を確認し、機密情報を除いてください。まだ送信していません。')
        query.scrollIntoView({block:'center'})
      }
    }, {signal:panel.signal})
    const run = button(
      t('Compare selected files locally', '選択資料を端末内で比較'),
      async () => {
        const elements = [
          ...new Set(
            terms.value
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ]
        const sources = workspace.sources()
        out.replaceChildren()
        if (!elements.length || elements.length > 12 || !sources.length) {
          out.append(
            el(
              'p',
              t(
                'Select files and enter 1–12 elements.',
                '資料を選び、構成要素を1〜12件入力してください。',
              ),
            ),
          )
          return
        }
        run.disabled = true
        const progress = el('p')
        out.append(progress)
        const totals = elements.map(() => 0)
        const pairs = elements.flatMap((_, i) =>
          elements.slice(i + 1).map((_, k) => ({ i, j: i + 1 + k, count: 0 })),
        )
        let all = 0,
          errors = 0,
          shown = 0
        const rows = []
        try {
          for (const [i, source] of sources.entries()) {
            if (!progress.isConnected) return
            if (i % 20 === 0) progress.textContent = i + ' / ' + sources.length
            let text
            try {
              text = await source.file.text()
            } catch {
              errors++
              continue
            }
            if (!progress.isConnected) return
            const hits = compare(text, elements)
            hits.forEach((hit, j) => {
              if (hit) totals[j]++
            })
            for (const pair of pairs)
              if (hits[pair.i] && hits[pair.j]) pair.count++
            if (hits.every(Boolean)) all++
            if (!hits.some(Boolean)) continue
            if (shown++ < 100) rows.push({ id: i, path: source.path, hits })
          }
          progress.textContent =
            t('Files containing all terms', '全要素の語句を含む資料') +
            ' ' +
            all +
            ' / ' +
            (sources.length - errors) +
            ' · ' +
            t('Unread', '読込失敗') +
            ' ' +
            errors
          out.append(
            el('p', elements.map((e, j) => e + ' × ' + totals[j]).join(' · ')),
          )
          if (pairs.length) {
            const gaps = el('details')
            gaps.append(
              el(
                'summary',
                t(
                  'Least frequent pairs in selected files',
                  '選択資料で共起が少ない組み合わせ',
                ),
              ),
            )
            for (const { i, j, count } of pairs.sort(
              (a, b) => a.count - b.count,
            )) {
              gaps.append(
                el(
                  'p',
                  count +
                    ' / ' +
                    (sources.length - errors) +
                    ' · ' +
                    elements[i] +
                    ' × ' +
                    elements[j],
                ),
              )
            }
            out.append(gaps)
          }
          const matrix = (parent, ids, matches) => {
            const wrap = el('div'),
              table = el('table'),
              head = table.createTHead().insertRow(),
              body = table.createTBody(),
              detail = el('p')
            wrap.className = 'sourceMatrix'
            head.append(
              el('th', t('File', '資料')),
              ...elements.map((e) => el('th', e)),
            )
            const lookup = new Map(
              matches.map((m) => [m.document + '-' + m.element, m]),
            )
            for (const id of ids) {
              const tr = body.insertRow()
              tr.append(el('th', sources[id].path))
              elements.forEach((term, j) => {
                const cell = tr.insertCell(),
                  hit = lookup.get(id + '-' + j)
                if (!hit) {
                  cell.textContent = '·'
                  return
                }
                cell.className = 'for'
                cell.append(
                  button('L' + hit.line, () => {
                    detail.textContent = [
                      term,
                      sources[id].path + ' L' + hit.line,
                      hit.quote,
                      hit.rationale,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  }),
                )
              })
            }
            wrap.append(table)
            parent.append(wrap, detail)
          }
          out.append(
            el(
              'p',
              t(
                'Select a line to inspect the passage. A dot means no match was recorded.',
                '行番号で原文を確認できます。点は一致が記録されなかった箇所です。',
              ),
            ),
          )
          matrix(
            out,
            rows.map((r) => r.id),
            rows.flatMap((r) =>
              r.hits.flatMap((h, element) =>
                h ? [{ ...h, element, document: r.id }] : [],
              ),
            ),
          )
          if (
            !errors &&
            sources.length <= 100 &&
            sources.reduce((sum, s) => sum + s.file.size, 0) <= 480000
          ) {
            const review = el('details'),
              outputs = el('div'),
              actions = el('div')
            actions.className = 'row'
            review.append(
              el(
                'summary',
                t('Semantic comparison · Savant', '意味に基づく比較・Savant'),
              ),
              el(
                'p',
                t(
                  'Each click authorizes one potentially billed analysis. Savant receives the elements and complete text of the chosen documents, without file paths. Only exact quotations are shown. Review interpretations yourself.',
                  'ボタンごとに有料の可能性がある分析1回を承認します。構成要素と対象資料の全文をパスなしでSavantへ送信します。原文と一致した引用のみ表示します。解釈はご確認ください。',
                ),
              ),
              el('p', elements.join(' / ')),
              actions,
              outputs,
            )
            out.append(review)
            const notes = await Promise.all(
              sources.map(async (s) => ({ text: await s.file.text() })),
            )
            if (!progress.isConnected) return
            const comparisons = {},
              delta = el('div')
            outputs.before(delta)
            const pairKey = (m) => m.document + '-' + m.element
            function showDifferences() {
              if (!comparisons.full || !comparisons.tfidf) return
              delta.replaceChildren(
                el(
                  'h4',
                  t(
                    'Differences by file and element',
                    '資料と構成要素ごとの差分',
                  ),
                ),
              )
              const top = comparisons.tfidf
              const all = comparisons.full
              const keys = new Set(top.matches.map(pairKey))
              const fullKeys = new Set(all.matches.map(pairKey))
              const extra = all.matches.filter((m) => !keys.has(pairKey(m)))
              const missed = extra.filter((m) => !top.ids.includes(m.document))
              const groups = [
                [t('Outside the ranked input', '上位入力の対象外'), missed],
                [
                  t(
                    'Only full analysis matched, despite inclusion',
                    '上位入力にも含まれたが全件分析だけで一致',
                  ),
                  extra.filter((m) => top.ids.includes(m.document)),
                ],
                [
                  t('Only ranked analysis matched', '上位分析だけで一致'),
                  top.matches.filter((m) => !fullKeys.has(pairKey(m))),
                ],
              ]
              for (const [label, items] of groups) {
                const details = el('details')
                details.append(el('summary', label + ' · ' + items.length))
                for (const m of items)
                  details.append(
                    el(
                      'p',
                      sources[m.document].path +
                        ' L' +
                        m.line +
                        ' · ' +
                        elements[m.element] +
                        ' · ' +
                        m.quote,
                    ),
                  )
                delta.append(details)
              }
            }
            for (const method of ['full', 'tfidf']) {
              const label =
                method === 'full'
                  ? t('All selected', '選択全件')
                  : 'TF-IDF · Top 8'
              const ids =
                method === 'full'
                  ? sources.map((_, i) => i)
                  : workspace.rank(notes, elements)
              if (!ids.length) {
                actions.append(
                  el(
                    'p',
                    t(
                      'TF-IDF found no matching terms. Try terms in the source language or review all selected files.',
                      'TF-IDFで一致する語句がありません。原文の言語で入力するか、選択全件で比較してください。',
                    ),
                  ),
                )
                continue
              }
              const box = el('details')
              box.append(
                el('summary', label + ' · ' + ids.length),
                ...ids.map((id) => el('p', sources[id].path)),
              )
              const send = button(
                t('Send to Savant', 'Savantへ送信') + ' · ' + label,
                async () => {
                  send.disabled = true
                  const result = el('section'),
                    msg = el('p', label + ' …')
                  result.append(msg)
                  outputs.prepend(result)
                  try {
                    const data = await workspace.postAnalysis('/claim-map', {
                      approved: true,
                      notes,
                      elements,
                      method,
                      language: language.value,
                    })
                    msg.textContent =
                      label +
                      ' · ' +
                      data.matches.length +
                      t(' matches', '件一致') +
                      ' · ' +
                      data.excluded +
                      t(' excluded', '件除外') +
                      ' · ' +
                      data.ms +
                      ' ms'
                    if (data.rejected?.length) {
                      const reasons = {
                        invalid: t('Invalid fields or ID', '形式またはIDが不正'),
                        duplicate: t('Duplicate pair', '重複した組み合わせ'),
                        quotation: t('Quotation not found', '引用が原文と不一致'),
                      }
                      const details = el('details')
                      details.append(el('summary', t('Excluded matches', '除外の内訳')))
                      for (const r of data.rejected) {
                        details.append(el('p', [reasons[r.reason], elements[r.element], sources[r.document]?.path].filter(Boolean).join(' · ')))
                      }
                      result.append(details)
                    }
                    matrix(result, data.ids, data.matches)
                    comparisons[method] = data
                    showDifferences()
                    result.append(
                      button(
                        t(
                          'Save comparison with paths and quotes',
                          'パスと引用を含む比較結果を保存',
                        ),
                        () => {
                          const artifact = {
                            method,
                            elements,
                            files: data.ids.map((id) => ({
                              id,
                              path: sources[id].path,
                            })),
                            ...data,
                          }
                          const a = el('a')
                          a.href = URL.createObjectURL(
                            new Blob([JSON.stringify(artifact, null, 2)], {
                              type: 'application/json',
                            }),
                          )
                          a.download = 'claim-map-' + method + '.json'
                          a.click()
                          setTimeout(() => URL.revokeObjectURL(a.href), 1000)
                        },
                      ),
                    )
                  } catch (e) {
                    msg.textContent = e.message
                    send.disabled = false
                  }
                },
              )
              box.append(send)
              actions.append(box)
            }
          } else
            out.append(
              el(
                'p',
                t(
                  'Savant comparison requires up to 100 readable files and 480 KB.',
                  'Savantでの比較は読み込み可能な100件、合計480 KBまでです。',
                ),
              ),
            )
          if (shown > 100)
            out.append(
              el(
                'p',
                t(
                  'First 100 matching files shown',
                  '一致した先頭100資料を表示',
                ),
              ),
            )
          for (const { path, hits } of rows) {
            const row = el('details')
            row.append(
              el(
                'summary',
                hits.filter(Boolean).length +
                  '/' +
                  elements.length +
                  ' · ' +
                  path,
              ),
            )
            hits.forEach((hit, j) =>
              row.append(
                el(
                  'p',
                  elements[j] +
                    ' · ' +
                    (hit
                      ? 'L' + hit.line + ' ' + hit.quote
                      : t('No literal match', '語句の一致なし')),
                ),
              ),
            )
            out.append(row)
          }
          if (workspace.canTransfer())
            out.append(
              button(
                t(
                  'Copy elements to Parallax draft',
                  '構成要素をParallaxの下書きに追加',
                ),
                () =>
                  workspace.transfer(
                    elements
                      .map(
                        (term, i) =>
                          term +
                          ' (' +
                          totals[i] +
                          '/' +
                          (sources.length - errors) +
                          ')',
                      )
                      .join('\n'),
                  ),
              ),
            )
        } catch (e) {
          progress.textContent = e.message
        } finally {
          run.disabled = false
        }
      },
    )
    terms.oninput = () => out.replaceChildren()
    root.addEventListener('researchreset', terms.oninput, {
      signal: panel.signal,
    })
    root.append(
      el('h3', t('Claim comparison', '構成要素の比較')),
      el(
        'p',
        t(
          'One element per line. Separate synonyms with |. Counts show literal matches anywhere in a file, not legal coverage or novelty.',
          '1行に1要素、同義語は | で区切ります。件数は資料内の語句の一致を示します。権利範囲や新規性は判断できません。',
        ),
      ),
      field(t('Elements', '構成要素'), terms),
      run,
      out,
    )
  }
  language.addEventListener('change', () => {
    const old = lens
    lens = null
    build(old)
  })
  return build
}
