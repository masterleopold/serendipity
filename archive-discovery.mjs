import { estimateTokens, estimateTrialInput, comparisonCsv } from './vault.mjs'

import { groupInput, checkGroups } from './trial-groups.mjs'

const lenses = {
  all: 'Consider hidden connections, contradictions, shelved ideas made feasible by changed constraints, solutions transferable across fields, and missing evidence. Return distinct findings only.',
  hidden: 'Find unexpected links across projects with different vocabulary. Explain the constraint they share.',
  conflict: 'Identify incompatible claims about the same subject under comparable conditions. Check dates and scope before calling a conflict.',
  revisit: 'Find a shelved idea and a later record that changes the original reason to reject it. Specify what remains unresolved.',
  transfer: 'Transfer a solution between fields. Cite the original need, the mechanism and a constraint that might prevent transfer.',
  missing: 'Identify a decision whose evidence is incomplete. Cite both the requirement and what was actually observed. Specify the missing measurement.',
}

function checkSecrets(corpus) {
  if (/PRIVATE KEY-----|(?:api[_-]?key|password|secret)\s*[:=]|\bsk-[\w-]{20,}/i.test(corpus))
    throw Error('Remove possible secrets before sending.')
}

export function prepareLibrary(records, cutoff) {
  if (!Number.isInteger(cutoff)) throw Error('Choose a publication year.')
  const papers = records.filter(r => r.meta).map(({id,meta}) => {
    const year = Number(meta.year.match(/\b(?:18|19|20)\d{2}\b/)?.[0])
    const raw = [meta.title,meta.abstract].join(' ')
    checkSecrets(raw)
    const codes = [...new Set(raw.toUpperCase().match(/\bNCT[\s:#-]*\d{8}\b/g)?.map(s=>s.replace(/[\s:#-]/g,'')))]
    const text = raw.toLowerCase().replace(/<[^>]*>|(?:https?:\/\/|www\.|10\.\d{4,}\/)[^\s]+|\b(?:nct|isrctn|actrn|eudract|pmid|doi)[\s:#-]*[\w./-]+/gi,' ')
      .match(/(?<![a-z0-9])[a-z]{2,}(?![a-z0-9])/g)?.join(' ')
    return {id,year,codes,text,period:year <= cutoff ? 'earlier':'later'}
  }).filter(p=>p.year && p.text).sort((a,b)=>a.year-b.year || a.id-b.id)
  const rows = papers.map(({period,text})=>({period,text}))
  if (rows.length < 3 || !rows.some(p=>p.period==='earlier') || !rows.some(p=>p.period==='later'))
    throw Error('Choose at least three dated English references spanning both sides of the cutoff.')
  const {task,corpus} = groupInput(rows)
  if (estimateTrialInput(corpus)+35000>4000000) throw Error('Choose a smaller library.')
  return {papers,rows,task,corpus}
}

export function libraryReview(records, data) {
  const {size,cutoff,groups,edits=[]} = data
  if (!Number.isInteger(size) || size<3 || size>records.length || !Array.isArray(edits)) throw Error('Invalid review size')
  const {papers,rows}=prepareLibrary(records.slice(0,size),cutoff)
  const checked=checkGroups({groups},rows)
  if (checked.excluded) throw Error('Invalid proposal')
  const items=groups.map(({ids,reason})=>({ids,reason}))
  for (const edit of edits) {
    if (!Number.isInteger(edit.group) || !items[edit.group] ||
        !Array.isArray(edit.ids) || new Set(edit.ids).size!==edit.ids.length ||
        edit.ids.some(id=>!Number.isSafeInteger(id)||!papers[id-1]) ||
        !['keep','split','hold'].includes(edit.decision) || typeof edit.note!=='string' ||
        (edit.decision==='keep' && edit.ids.length<2)) throw Error('Invalid review change')
  }
  return {size,cutoff,groups:items,edits}
}

export function reviewedReferences(records, data) {
  const {size,cutoff,groups,edits}=libraryReview(records,data)
  const {papers}=prepareLibrary(records.slice(0,size),cutoff)
  const notes = new Map()
  for (const [i,g] of groups.entries()) {
    const edit=edits.findLast(e=>e.group===i)
    if (!edit) continue
    for(const id of new Set([...g.ids,...edit.ids])){
      const p=papers[id-1]
      const role=edit.ids.includes(id)?(g.ids.includes(id)?'retained':'added'):'separated'
      const label='Serendipity group '+(i+1)+' / '+edit.decision+' / '+role+' / '+(p.codes.join(', ')||'no NCT')+' / '+edit.note
      notes.set(p.id,[...(notes.get(p.id)||[]),label])
    }
  }
  return records.filter(r=>notes.has(r.id)).map(r=>({...r,review:notes.get(r.id).join(' | ')}))
}

export function libraryCsv(records, data) {
  const {size,cutoff,groups,edits}=libraryReview(records,data)
  const {papers}=prepareLibrary(records.slice(0,size),cutoff)
  const ids=list=>list.map(id=>papers[id-1].id).join(' ')
  const titles=list=>list.map(id=>records[papers[id-1].id-1].meta.title).join(' | ')
  return comparisonCsv([
    ['revision','group','decision','proposed_record_ids','selected_record_ids','selected_titles','note'],
    ...edits.map(({group,decision,ids:selected,note},i)=>[
      String(i+1),String(group+1),decision,ids(groups[group].ids),ids(selected),titles(selected),note
    ])
  ])
}

export function livingChanges(run, previous) {
  return run.findings.map(f=>{
    const old=previous.findings[f.prior-1]
    const added=f.evidence.filter(e=>e.id>previous.size).map(e=>e.id)
    const kind=!old ? 'new' : !added.length ? 'unconfirmed' :
      f.status==='contradicted' ? 'contradicted' : f.status==='weakened' ? 'weakened' :
      f.status==='supported' ? (old.status==='supported' ? 'additional' : 'stronger') : 'revisit'
    return {kind,added,claim:f.claim,from:old?.status,to:f.status}
  })
}

const instructions = {
  discover:
    'Without a search seed, identify unexpected, useful connections across different fields or projects. Look for a failed approach whose constraints changed, a shared need, a conflicting assumption or a solution from another field.',
  contradict:
    'Look for the strongest direct counterexample to the claim under comparable conditions. Distinguish a scope mismatch from a contradiction.',
  omit: 'Reassess the stated claim from scratch using only the supplied records. State which parts still stand and what cannot be evaluated.',
  alternative:
    'Propose the strongest plausible alternative explanation, explain which observations it fits, and give a test that separates it from the original.',
  conditions:
    'Specify an observable decision threshold, a reversal condition and the evidence missing to decide. Do not invent measurements.',
  refresh:
    'Reassess every prior claim against the combined archive. Identify new support, constraints and contradictions from added records, then look for genuinely new connections involving added records.',
}
export function archiveRequest({ records, mode, claims = [], previousSize, omit, lens = "all" }) {
  if (
    !Object.hasOwn(instructions, mode) || !Object.hasOwn(lenses,lens) ||
    !Array.isArray(records) ||
    records.length < 2 ||
    records.length > 20000 ||
    records.some((r, i) => r.id !== i + 1 || typeof r.text !== 'string' || !r.text.trim())
  )
    throw Error('Select 2–20,000 nonempty records.')
  if (
    !Array.isArray(claims) ||
    claims.length > 5 ||
    claims.some((c) => typeof c !== 'string' || !c.trim() || c.length > 2000) ||
    (mode === 'refresh'
      ? !(Number.isInteger(previousSize) && previousSize >= 2 && previousSize < records.length)
      : claims.length !== (mode === 'discover' ? 0 : 1))
  )
    throw Error('Check the prior claims and archive size.')
  if (mode === 'omit' && (!Number.isInteger(omit) || records[omit - 1]?.id !== omit))
    throw Error('Select a record to exclude.')
  const sources = records
    .filter((r) => mode !== 'omit' || r.id !== omit)
    .map(({ id, text }) => ({ id, text }))
  const corpus = JSON.stringify({
    sources,
    claims,
    previousSize: mode === 'refresh' ? previousSize : undefined,
  })
  checkSecrets(corpus)
  const task =
    instructions[mode] + (mode === 'discover' ? ' '+lenses[lens] : '') +
    (mode === 'refresh' ? ' Cite any added evidence that materially changes a previous assessment. For new connections identify what first became possible with these additions.' : '') +
    ' Return one review per claim in original order, using its 1-based index in prior. Keep claim text unchanged for reviews. ' +
    (['discover', 'refresh'].includes(mode)
      ? 'Also return up to five new findings (prior 0), each with evidence from at least two distinct records. Prefer quality. Return none if unsupported. '
      : 'Return no new findings. ') +
    'For each finding give a claim, assessment explaining the connection, test that could disprove it and status supported, weakened, contradicted or uncertain. Silence alone implies uncertain. Cite record id, role and a short exact, unique, substantive quote from each relevant record. Use one quote per record. No evidence is allowed only for uncertain reviews. Numbers greater than previousSize identify added records.'
  const tokens = estimateTokens(corpus) + estimateTokens(task) + 1000
  if (tokens + 32768 > 4000000 || new TextEncoder().encode(corpus).length > 21000000)
    throw Error('Reduce the selection. The archive exceeds a single request.')
  return { task, corpus, tokens, sources }
}
export function checkedFindings({ findings }, request) {
  const { claims, previousSize } = JSON.parse(request.corpus)
  const map = new Map(request.sources.map((r) => [r.id, r.text]))
  const seen = new Set()
  const fail = () => {
    throw Error('Could not verify this response against the selected records. No changes saved.')
  }
  if (!Array.isArray(findings) || findings.length > claims.length + 5) fail()
  const results = findings.map(({ prior, claim, status, assessment, test, evidence }) => {
    if (
      ![claim, assessment, test].every((s) => typeof s === 'string' && s.trim() && s.length <= 2000) ||
      !['supported', 'weakened', 'contradicted', 'uncertain'].includes(status) ||
      !Number.isInteger(prior) ||
      prior < 0 ||
      prior > claims.length ||
      !Array.isArray(evidence) ||
      evidence.length > 32
    )
      fail()
    if (prior) {
      if (seen.has(prior) || claim !== claims[prior - 1] || (!evidence.length && status !== 'uncertain'))
        fail()
      seen.add(prior)
    } else if (
      (claims.length && !previousSize) ||
      evidence.length < 2 ||
      (previousSize && !evidence.some((e) => e.id > previousSize))
    )
      fail()
    const ids = new Set()
    const refs = evidence.map(({ id, role, quote }) => {
      const source = map.get(id)
      if (
        !source ||
        ids.has(id) ||
        typeof quote !== 'string' ||
        (quote.match(/[\p{L}\p{N}]/gu) || []).length < 4 ||
        source.indexOf(quote) < 0 ||
        source.indexOf(quote) !== source.lastIndexOf(quote) ||
        typeof role !== 'string' ||
        !role.trim()
      )
        fail()
      ids.add(id)
      return { id, role, quote }
    })
    return { prior, claim, status, assessment, test, evidence: refs }
  })
  if (seen.size !== claims.length) fail()
  return results
}

// Cap the postings list so common vocabulary cannot force a quadratic scan.
export function searchPairs(records) {
  const terms = new Map()
  for (const { id, text } of records) {
    const words = text.toLowerCase().match(/[a-z0-9-]{4,}|[\p{Script=Han}\p{Script=Katakana}]{2,}/gu) || []
    for (const word of new Set(words)) {
      if (!terms.has(word)) terms.set(word, [])
      const list = terms.get(word)
      if (list.length <= 32) list.push(id)
    }
  }
  const pairs = new Map()
  for (const [word, list] of terms) {
    if (list.length > 32 || (records.length > 2 && list.length === records.length)) continue
    for (let i = 1; i < list.length; i++)
      for (let j = 0; j < i; j++) {
        const ids = [list[j], list[i]],
          key = ids.join(',')
        if (!pairs.has(key)) {
          if (pairs.size >= 150000) continue
          pairs.set(key, { ids, score: 0, words: [] })
        }
        const pair = pairs.get(key)
        pair.score += Math.log((records.length + 1) / list.length)
        if (pair.words.length < 4) pair.words.push(word)
      }
  }
  return [...pairs.values()].sort((a, b) => b.score - a.score).slice(0, 100)
}
export function discoveryGap(findings, pairs, limit) {
  const keyed = new Map()
  for (const f of findings) {
    const ids = f.evidence.map((e) => e.id).sort((a, b) => a - b)
    for (let i = 1; i < ids.length; i++)
      for (let j = 0; j < i; j++) {
        const pair = [ids[j], ids[i]]
        keyed.set(pair.join(','), { ids: pair, claim: f.claim })
      }
  }
  for (const pair of pairs.slice(0, limit)) {
    const key = pair.ids.join(',')
    keyed.set(key, { ...keyed.get(key), ...pair })
  }
  return [...keyed.values()]
}

export function importReferences(filename, raw) {
  const records = []
  const clean = (s) =>
    String(s ?? '')
      .replace(/\s+/g, ' ')
      .trim()
  function add(title, authors, year, abstract, doi, url, journal, type) {
    title = clean(title)
    if (!title) throw Error('Every reference needs a title.')
    const meta = {
      title,
      authors: authors.map(clean).filter(Boolean),
      year: clean(year),
      abstract: clean(abstract),
      doi: clean(doi),
      url: clean(url),
      journal: clean(journal),
      type: /^[A-Z0-9]{2,8}$/.test(type) ? type : 'GEN',
    }
    const text = [title, meta.authors.join(', '), meta.journal, meta.year, meta.abstract, meta.doi, meta.url]
      .filter(Boolean)
      .join('\n')
    records.push({ name: title, text, meta })
  }
  if (/\.ris$/i.test(filename)) {
    let r, tag
    for (const line of raw.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
      if (!line.trim()) continue
      const match = line.match(/^([A-Z0-9]{2})\s+-\s*(.*)$/)
      if (!match) {
        if (!tag || !r) throw Error('Invalid RIS record.')
        r[tag][r[tag].length - 1] += ' ' + line.trim()
        continue
      }
      tag = match[1]
      if (tag === 'TY' && !r) r = {}
      else if (!r || tag === 'TY') throw Error('Check TY and ER in RIS.')
      if (tag === 'ER') {
        const get = (...keys) => keys.map((k) => r[k]?.[0]).find(Boolean)
        add(
          get('TI', 'T1', 'CT'),
          r.AU || r.A1 || [],
          get('PY', 'Y1', 'DA'),
          get('AB', 'N2'),
          get('DO'),
          get('UR'),
          get('JO', 'JF', 'T2'),
          get('TY'),
        )
        r = tag = undefined
      } else (r[tag] ??= []).push(match[2])
    }
    if (r) throw Error('Missing RIS end marker.')
  } else if (/\.json$/i.test(filename)) {
    const items = JSON.parse(raw)
    if (!Array.isArray(items)) throw Error('Export a CSL JSON list from Zotero.')
    for (const item of items) {
      const authors = (item.author || []).map(
        (a) => a.literal || [a.family, a.given].filter(Boolean).join(', '),
      )
      add(
        item.title,
        authors,
        item.issued?.['date-parts']?.[0]?.[0],
        item.abstract,
        item.DOI,
        item.URL,
        item['container-title'],
        item.type === 'article-journal' ? 'JOUR' : 'GEN',
      )
    }
  } else if (/\.(md|txt)$/i.test(filename) && raw.trim()) records.push({ name: filename, text: raw })
  if (!records.length) throw Error('Choose nonempty TXT, MD, RIS or Zotero CSL JSON files.')
  return records
}
export function exportRis(records) {
  return records
    .map(({ name, text, meta, review }) => {
      const m = meta || { title: name, abstract: text }
      const fields = [
        ['TY', m.type || 'GEN'],
        ['TI', m.title],
        ...(m.authors || []).map((a) => ['AU', a]),
        ['JO', m.journal],
        ['PY', m.year],
        ['AB', m.abstract],
        ['DO', m.doi],
        ['UR', m.url],
        ['N1', review],
      ]
      return (
        fields
          .filter(([, v]) => v)
          .map(([tag, v]) => tag + '  - ' + String(v).replace(/[\r\n]+/g, ' '))
          .join('\r\n') + '\r\nER  -\r\n'
      )
    })
    .join('\r\n')
}

function baseRun(history) {
  return history.findLast((r) => ['discover', 'refresh'].includes(r.mode))
}
function makePlan(records, history, mode, index, omit) {
  const base = baseRun(history)
  const claims =
    mode === 'discover'
      ? []
      : mode === 'refresh'
        ? base.findings.slice(0, 5).map((f) => f.claim)
        : [base.findings[index].claim]
  return {
    records: records.map(({ id, text }) => ({ id, text })),
    mode,
    claims,
    previousSize: base?.size,
    omit,
  }
}
export function restoreArchive(data) {
  const { records, history } = data
  if (
    data.format !== 'serendipity-archive-1' ||
    !Array.isArray(records) ||
    !Array.isArray(history) ||
    records.length > 20000 ||
    records.some(
      (r, i) => r.id !== i + 1 || typeof r.name !== 'string' || typeof r.text !== 'string' || !r.text.trim(),
    )
  )
    throw Error('Invalid archive.')
  for(const {meta} of records){
    if(meta!=null && (!['title','year','abstract','doi','url','journal','type'].every(k=>typeof meta[k]==='string') ||
        !Array.isArray(meta.authors)||meta.authors.some(a=>typeof a!=='string'))) throw Error('Invalid reference.')
  }
  const checked = []
  for (const run of history) {
    if (!Number.isInteger(run.size) || run.size > records.length || run.size < (checked.at(-1)?.size || 2))
      throw Error('Invalid history.')
    const plan = makePlan(records.slice(0, run.size), checked, run.mode, run.index, run.omit)
    if (run.lens !== undefined) plan.lens = run.lens
    const findings = checkedFindings(run, archiveRequest(plan))
    if(run.decisions!==undefined&&(!Array.isArray(run.decisions)||run.decisions.length!==findings.length||
        run.decisions.some(d=>!['pending','accept','hold','reject','recheck'].includes(d))))throw Error('Invalid decision.')
    checked.push({ ...run, findings })
  }
  return { records, history: checked, library: data.library ? libraryReview(records,data.library) : null }
}

export function installArchive(root, { node, t, language, graph, selection }) {
  const focusNames = {
    all:t('Explore all five types','5つの観点で探索'),hidden:t('Hidden connections','意外なつながり'),
    conflict:t('Contradictions','矛盾する記録'),revisit:t('Forgotten ideas','見送った案の再検討'),
    transfer:t('Transferable solutions','他分野の解決策'),missing:t('Missing evidence','判断に足りない根拠')
  }
  let library = null, lens = 'all', atlasMode = 'both'
  let records = [],
    history = [],
    pairs = [],
    limit = 5,
    pending,
    busy = false,
    message = '',
    imported = false
  const action = (label, fn, primary = false) =>
    Object.assign(node('button', label), {
      type: 'button',
      className: primary ? 'primary' : '',
      onclick: fn,
    })
  const stack = (cls = 'archiveStack') => Object.assign(node('div', ''), { className: cls })
  const row = (...els) => {
    const div = stack('gapActions')
    div.append(...els)
    return div
  }
  const detail = (title, ...els) => {
    const d = node('details', '')
    d.append(node('summary', title), ...els)
    return d
  }
  function download(name, data) {
    const a = node('a', '')
    a.download = name
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  const labels = () => ({
    discover: t('Discover connections', 'つながりを探す'),
    contradict: t('Find counterevidence', '反証を探す'),
    omit: t('Reassess without this record', 'この資料を除いて再評価'),
    alternative: t('Test another explanation', '別の説明を検討'),
    conditions: t('What would change the decision?', '判断が変わる条件を調べる'),
    refresh: t('Reassess with new records', '追加資料で再評価'),
  })
  const status = (s) =>
    ({
      supported: t('Supported', '支持あり'),
      weakened: t('Weakened', '根拠が弱まった'),
      contradicted: t('Contradicted', '矛盾あり'),
      uncertain: t('Uncertain', '判断保留'),
    })[s]
  const jump = (el) => el.scrollIntoView({ block: 'start' })
  function update() {
    pending = null
    pairs = searchPairs(records)
    render()
  }
  const canReplace = () =>
    !records.length ||
    confirm(
      t(
        'Replace this archive and its review history? Save a copy first to keep it.',
        '現在の資料と履歴を置き換えますか？ 残す場合は先に保存してください。',
      ),
    )
  async function add(files, restore = false) {
    if (busy || !files.length) return
    busy = true
    try {
      if (files.reduce((n, f) => n + f.size, 0) > (restore ? 128000000 : 64000000))
        throw Error(t('Select a smaller collection.', '資料を減らしてください。'))
      if (restore) {
        const next = restoreArchive(JSON.parse(await files[0].text()))
        if (!canReplace()) return
        records = next.records
        history = next.history
        library = next.library
        imported = true
        message = t(
          'Opened locally. Quotes were checked against the saved texts. Authorship is unverified.',
          '端末で開き、保存済みの本文と引用を照合しました。作成者は未確認です。',
        )
      } else {
        const seen = new Set(records.map((r) => r.text))
        const additions = []
        let skipped = 0
        for (const f of files) {
          const text = await f.text()
          if (text.includes('\0') || text.includes('\uFFFD')) throw Error('Use UTF-8 text files.')
          for (const record of importReferences(f.name, text)) {
            if (seen.has(record.text)) {
              skipped++
              continue
            }
            seen.add(record.text)
            additions.push({ ...record, id: records.length + additions.length + 1 })
          }
        }
        if (
          records.length + additions.length > 20000 ||
          [...seen].reduce((n, s) => n + s.length, 0) > 48000000
        )
          throw Error('Select a smaller collection.')
        records.push(...additions)
        message = t(
          'Added ' + additions.length + ' · Duplicates skipped ' + skipped,
          additions.length + '件追加 · 重複' + skipped + '件を除外',
        )
      }
    } catch (e) {
      message = e.message
    } finally {
      busy = false
      update()
    }
  }
  function pick(label, kind) {
    const input = node('input', '')
    input.type = 'file'
    input.multiple = kind !== 'restore'
    input.accept = kind === 'restore' ? '.json' : '.txt,.md,.ris,.json'
    if (kind === 'folder') input.webkitdirectory = true
    input.onchange = () => {
      const files = [...input.files].filter(
        (f) =>
          kind !== 'folder' ||
          (/\.(md|txt|ris)$/i.test(f.name) &&
            !f.webkitRelativePath.split('/').some((p) => p.startsWith('.') || p === 'node_modules')),
      )
      if (!files.length) {
        message = t('No TXT, MD or RIS files found.', 'TXT、MD、RISファイルが見つかりません。')
        render()
      } else add(files, kind === 'restore')
    }
    return action(label, () => input.click())
  }
  function preview(mode, index, omit) {
    if (busy) return
    try {
      const plan = makePlan(records, history, mode, index, omit)
      if (mode === 'discover') plan.lens = lens
      pending = { plan, request: archiveRequest(plan), index }
      message = ''
    } catch (e) {
      message = e.message
    }
    render()
    jump(root.querySelector('.sendArchive') || root)
  }
  async function send() {
    if (!pending || busy) return
    busy = true
    const { plan, request, index } = pending
    const controller = new AbortController()
    const progress = node(
      'p',
      t('Reading the archive in one request…', '全資料を1回のリクエストで読み込んでいます…'),
    )
    root.replaceChildren(
      row(
        progress,
        action(t('Cancel', '中止'), () => controller.abort()),
      ),
    )
    try {
      const response = await fetch('/archive-discovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...plan, language: language(), consent: true }),
        signal: controller.signal,
      })
      const data = await response.json()
      if (!response.ok) throw Error(data.error)
      const findings = checkedFindings({ findings: data }, request)
      history.push({
        mode: plan.mode,
        lens:plan.lens,
        index,
        omit: plan.omit,
        size: records.length,
        findings,
        input: response.headers.get('X-SubQ-prompt-tokens'),
        output: response.headers.get('X-SubQ-completion-tokens'),
      })
      message = findings.length
        ? t(
            'Quotes match the source texts. Assessments still need review.',
            '引用は原文と一致しました。判断内容はご自身で確認してください。',
          )
        : t('No supported connection returned.', '根拠を示せるつながりは見つかりませんでした。')
    } catch (e) {
      message =
        e.message +
        t(
          ' · No automatic retry. Usage may still be billed.',
          ' · 再送はしません。中断しても料金が発生する場合があります。',
        )
    } finally {
      busy = false
      pending = null
      render()
      jump(root)
    }
  }
  function view(record, quote) {
    const content = node('pre', '')
    content.translate = false
    if (quote) {
      const [start, end] = record.text.split(quote)
      content.append(start, node('mark', quote), end)
    } else content.textContent = record.text
    return detail(record.id + ' · ' + record.name, content)
  }
  function trajectory(run,index){
    const line=stack()
    const current=run.findings[index]
    const refs=current.evidence.toSorted((a,b)=>(records[a.id-1].meta?.year||'~').localeCompare(records[b.id-1].meta?.year||'~')||a.id-b.id)
    for(const e of refs){
      const source=records[e.id-1]
      line.append(node('b',[source.meta?.year,'#'+e.id,e.role,source.name].filter(Boolean).join(' · ')))
    }
    const ids=new Set(refs.map(e=>e.id))
    const rank=pairs.findIndex(p=>p.ids.every(id=>ids.has(id)))
    line.append(node('small',rank<0?t('No cited pair in the local word ranking.','端末内の単語検索の順位に引用ペアはありません。'):
      t('First cited pair in local word ranking · ','端末内の単語検索で最上位の引用ペア · ')+'#'+(rank+1)+' · '+pairs[rank].ids.join(' + ')+' · '+pairs[rank].words.join(', ')))
    let base=run,slot=index
    if(!['discover','refresh'].includes(run.mode)){
      base=baseRun(history.slice(0,history.indexOf(run)))
      slot=run.index
    }
    while(base?.mode==='refresh'&&base.findings[slot]?.prior){
      slot=base.findings[slot].prior-1
      base=baseRun(history.slice(0,history.indexOf(base)))
    }
    for(let i=history.indexOf(base);i>=0&&i<history.length;i++){
      const step=history[i]
      if(step!==base){
        if(step.mode==='discover')break
        if(step.mode==='refresh'){
          slot=step.findings.findIndex(f=>f.prior===slot+1)
          if(slot===-1)break
          base=step
        }else if(step.index!==slot)continue
      }
      const f=step.findings[step===base?slot:0]
      if(f)line.append(detail((i+1)+' · '+labels()[step.mode]+' · '+status(f.status),node('p',f.assessment)))
    }
    return detail(t('Discovery trajectory','発見の経緯'),line)
  }
  function inbox(base,cards){
    const panel=stack('archiveStack archiveCard')
    const choices={pending:t('Unreviewed','未確認'),accept:t('Keep','採用'),hold:t('Hold','保留'),reject:t('Dismiss','却下'),recheck:t('Recheck','再検証')}
    const filter=node('select',''),items=stack(),counter=node('small','')
    const title=t('Discovery inbox','発見の受信箱')
    filter.setAttribute('aria-label',title)
    filter.add(new Option(t('All decisions','すべての判断'),''))
    for(const [id,label] of Object.entries(choices))filter.add(new Option(label,id))
    const state=i=>base.decisions?.[i]||'pending'
    const quotes=Object.assign(node('input',''),{type:'checkbox'})
    const names=Object.assign(node('input',''),{type:'checkbox'})
    const option=(label,input)=>{
      const el=node('label',label)
      el.className='libraryChoice'
      el.prepend(input)
      return el
    }
    const preview=stack()
    const downloadReport=action(t('Save this preview · HTML','プレビューをHTMLで保存'),()=>{
      const html=document.createElement('html')
      html.lang=document.documentElement.lang
      const head=document.createElement('head')
      head.innerHTML='<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>Serendipity</title>'
      const style=document.createElement('style')
      const tokens=getComputedStyle(document.documentElement)
      const vars=['gap','sm','rad','prose','font','heading','meta','brand','canvas','ink','panel','line','muted'].map(k=>'--'+k+':'+tokens.getPropertyValue('--'+k)).join(';')
      style.textContent=':root{color-scheme:light dark;'+vars+'}body{background:var(--canvas);color:var(--ink);font:var(--font);max-width:var(--prose);margin:auto;padding:var(--gap);overflow-wrap:anywhere}article{border:thin solid var(--line);padding:var(--gap);border-radius:var(--rad);background:var(--panel);margin-block:var(--gap)}h2,h3{font:var(--heading)}summary,small{color:var(--brand);font:var(--meta)}summary{cursor:pointer;padding-block:var(--sm)}blockquote{color:var(--muted);margin-inline:var(--gap)}'
      head.append(style)
      const body=document.createElement('body')
      body.append(...Array.from(preview.children,c=>c.cloneNode(true)))
      html.append(head,body)
      download('serendipity-review.html','<!doctype html>'+html.outerHTML)
    })
    function refreshPreview(){
      preview.replaceChildren(node('h2',t('Serendipity · Discovery review','Serendipity · 発見の記録')),
        node('p',labels()[base.mode]+' · '+base.size+t(' records · Model suggestions and reviewer decisions','件 · モデルの提案と確認者の判断')))
      base.findings.forEach((f,i)=>{
        if(filter.value&&filter.value!==state(i))return
        const section=node('article','')
        section.append(node('small',status(f.status)+' / '+choices[state(i)]),node('h3',f.claim),node('p',f.assessment),node('p',f.test))
        for(const e of f.evidence){
          const label='#'+e.id+' · '+e.role+(names.checked?' · '+records[e.id-1].name:'')
          section.append(quotes.checked?detail(label,node('blockquote',e.quote)):node('p',label))
        }
        preview.append(section)
      })
      downloadReport.disabled=!preview.querySelector('article')
    }
    function show(){
      items.replaceChildren()
      base.findings.forEach((f,i)=>{
        if(filter.value&&filter.value!==state(i))return
        const select=node('select','')
        select.setAttribute('aria-label',t('Decision ','判断 ')+(i+1))
        for(const [id,label] of Object.entries(choices))select.add(new Option(label,id))
        select.value=state(i)
        select.onchange=()=>{
          base.decisions??=base.findings.map(()=>'pending')
          base.decisions[i]=select.value
          show()
          ;(items.querySelectorAll('select')[i]||filter).focus()
        }
        items.append(row(action((i+1)+' · '+f.claim,()=>jump(cards.children[i])),select))
      })
      counter.textContent=items.childElementCount+' / '+base.findings.length
      refreshPreview()
    }
    quotes.onchange=names.onchange=refreshPreview
    filter.onchange=show
    show()
    panel.append(row(node('h3',title),filter,counter),items,node('small',t('Save the archive to keep decisions. Choose a claim to inspect its evidence and run checks.','判断はアーカイブに保存できます。仮説を選択すると根拠の確認や再検証ができます。')),
      detail(t('Preview a shareable report','共有レポートを確認'),node('p',t('Only filtered discoveries are included. Read the text for private details, even with names and quotes off.','絞り込んだ仮説を出力します。ファイル名や引用を除いても本文に個人情報が残ることがあります。')),
        row(option(t('Include source names','資料名を含める'),names),option(t('Include quotes','引用を含める'),quotes)),preview,downloadReport))
    return panel
  }
  function card(f, index, run, previous, interactive) {
    const div = stack('archiveStack archiveCard')
    const prior = previous?.findings[f.prior - 1]
    const before = prior ? status(prior.status) + ' → ' : run.mode === 'refresh' ? t('New · ', '新規 · ') : ''
    const label = node('strong', before + status(f.status))
    label.className = f.status === 'contradicted' || f.status === 'weakened' ? 'warn' : 'archiveStatus'
    div.append(label, node('h3', f.claim), node('p', f.assessment))
    if (prior) div.append(detail(t('Previous assessment', '前回の判断'), node('p', prior.assessment)))
    const refs = stack()
    for (const e of f.evidence) {
      const source = records[e.id - 1]
      const quote = node('blockquote', e.quote)
      quote.translate = false
      const added = run.mode === 'refresh' && e.id > previous.size
      refs.append(
        row(node('b', (added ? t('Added · ', '追加 · ') : '') + e.role), node('small', '#' + e.id)),
        quote,
        view(source, e.quote),
      )
    }
    div.append(trajectory(run,index),refs, node('strong', t('How to test it', '検証方法')), node('p', f.test))
    if (f.evidence.length)
      div.append(
        action(t('Export cited records · RIS', '引用資料をRISで保存'), () =>
          download('evidence.ris', exportRis(f.evidence.map((e) => records[e.id - 1]))),
        ),
      )
    if (interactive) {
      const actions = row(
        ...['contradict', 'alternative', 'conditions'].map((mode) =>
          action(labels()[mode], () => preview(mode, index)),
        ),
      )
      if (f.evidence.length) {
        const select = node('select', '')
        select.setAttribute('aria-label', t('Record to exclude', '除外する資料'))
        for (const { id } of f.evidence) select.add(new Option(id + ' · ' + records[id - 1].name, id))
        actions.append(
          select,
          action(labels().omit, () => preview('omit', index, +select.value)),
        )
      }
      div.append(
        detail(
          t('Challenge this discovery', 'この仮説を検証する'),
          node(
            'p',
            t(
              'Each check previews a separate request. Excluding a source keeps the claim but removes the source and previous quotes.',
              '各検証で送信内容を確認できます。除外時は仮説を残し、対象資料と過去の引用を外します。',
            ),
          ),
          actions,
        ),
      )
    }
    return div
  }
  function showRun(run, i, interactive = false) {
    const previous = baseRun(history.slice(0, i))
    const box = stack()
    const note = run.mode === 'omit' ? t(' · Excluded #', ' · 除外 #') + run.omit : ''
    box.append(
      node(
        'small',
        labels()[run.mode] +
          note +
          ' · ' +
          (run.size - (run.mode === 'omit' ? 1 : 0)) +
          t(' records', '件') +
          (run.input ? ' · ' + run.input + ' in / ' + run.output + ' out' : ''),
      ),
    )
    if(run.lens)box.append(node('small',t('Search focus · ','探索の観点 · ')+focusNames[run.lens]))
    if(run.mode==='refresh'){
      const changes=stack('archiveStack archiveCard')
      changes.append(node('h3',t('Living Archive · What changed?', '資料の追加で変わった判断')))
      const names={
        new:t('New connection','新しい関係'),stronger:t('New support','新たな支持'),
        additional:t('Further support','支持する資料が増加'),weakened:t('Weaker evidence','根拠が弱まった'),
        contradicted:t('Counterevidence','反証あり'),revisit:t('Reconsider','再検討'),
        unconfirmed:t('No new citation · check again','追加資料の引用なし・要確認')
      }
      for(const [j,c] of livingChanges(run,previous).entries()){
        const link=action(names[c.kind]+' · '+c.claim,()=>jump(box.querySelectorAll(':scope > .archiveCard')[j+1]))
        changes.append(link,node('small',(c.from?status(c.from)+' → ':'')+status(c.to)+' '+c.added.map(i=>'#'+i).join(' ')))
      }
      box.append(changes)
    }
    const cards=stack()
    run.findings.forEach((f, j) => cards.append(card(f, j, run, previous, interactive)))
    if(run===baseRun(history)&&run.findings.length)box.append(inbox(run,cards))
    box.append(cards)
    return box
  }
  function libraryPanel() {
    const refs=records.filter(r=>r.meta)
    if (!refs.length) return
    const panel=stack('archiveStack archiveCard')
    root.append(panel)
    const years=[...new Set(refs.map(r=>Number(r.meta.year.match(/\b(?:18|19|20)\d{2}\b/)?.[0])).filter(Boolean))].sort()
    panel.append(node('h3',t('Which papers share a trial?', '同じ試験を扱う論文を探す')),
      node('p',t('Compare English references across publication years. Check registration numbers locally after reviewing each suggestion.','英語文献を出版年で分けて照合します。候補を読んでから登録番号を端末で確認できます。')))
    if (refs.length<3 || years.length<2) {
      panel.append(node('small',t('Add at least three references spanning two publication years.','出版年が異なる文献を合計3件以上追加してください。')))
      return
    }
    const cutoff=node('select','')
    for (const y of years.slice(0,-1)) cutoff.add(new Option(t('Published through ','区切りの年 ')+y,y))
    cutoff.value=library?.cutoff||years[Math.floor((years.length-2)/2)]
    cutoff.setAttribute('aria-label',t('Last year of the earlier period','前半の最終年'))
    const previewBox=stack()
    cutoff.onchange=()=>previewBox.replaceChildren()
    const previewButton=action(t('Preview masked references','匿名化した入力を確認'),()=>{
      try {
        const year=+cutoff.value
        const {rows,task,corpus}=prepareLibrary(records,year)
        const send=action(t('Send masked references once','登録番号を伏せて1回送信'),async()=>{
          if (busy || (library && !confirm(t('Replace this trial review? Save the archive first to keep it.', '現在の照合結果を置き換えますか？ 残す場合は先に保存してください。')))) return
          busy=true
          const controller=new AbortController()
          root.replaceChildren(row(node('p',t('Comparing references…','文献を照合中…')),action(t('Cancel','中止'),()=>controller.abort())))
          try {
            const res=await fetch('/trial-pairs',{method:'POST',headers:{'Content-Type':'application/json'},
              body:JSON.stringify({rows,consent:true,language:language(),grouped:true}),signal:controller.signal})
            const answer=await res.json()
            if (!res.ok) throw Error(answer.error)
            library=libraryReview(records,{size:records.length,cutoff:year,groups:answer.groups})
            message=t('Groups proposed · ','候補数 · ')+library.groups.length+t(' · Invalid groups excluded · ',' · 形式不正で除外 · ')+answer.excluded
          } catch(e) { message=e.message+t(' · No automatic retry.',' · 再送しません。') }
          finally {busy=false;pending=null;render();jump(root)}
        },true)
        previewBox.replaceChildren(node('p',rows.length+' / '+records.length+t(' records · Only dated English text from titles and abstracts. Review for sensitive content before sending.','件 · 日付のあるタイトルと抄録の英単語が対象です。機密情報がないか送信前に確認してください。')),
          node('small',t('One paid Savant request · estimated input tokens ','Savantの有料リクエスト1回 · 入力概算 ')+(estimateTrialInput(corpus)+estimateTokens(task)+1000)+t(' · up to 32,768 output',' · 出力最大32,768トークン')),
          detail(t('Inspect request','送信内容'),node('pre',task+'\n'+corpus)),send)
      } catch(e) { previewBox.replaceChildren(node('p',e.message)) }
    })
    panel.append(row(cutoff,previewButton),previewBox)
    if (!library) return
    const {papers}=prepareLibrary(records.slice(0,library.size),library.cutoff)
    panel.append(node('strong',papers.length+t(' records · Split after ','件 · 区切り ')+library.cutoff+' · '+library.groups.length+t(' proposals','組')),
      node('small',t('A shared registration does not establish participant overlap. The original proposals stay intact.','登録番号だけでは参加者の重複は判断できません。元の提案は保存されます。')))
    if(library.size!==records.length)panel.append(node('b',t('New records have not been checked yet.','追加した文献は未照合です。')))
    const saveRis=action(t('Export reviewed papers for Zotero · RIS','検討した文献をZotero用RISで保存'),()=>{
      download('reviewed-papers.ris',exportRis(reviewedReferences(records,library)))
    })
    const saveHistory=action(t('Save review history · CSV','変更履歴をCSVで保存'),()=>{
      download('review-history.csv',libraryCsv(records,library))
    })
    saveHistory.disabled=saveRis.disabled=!library.edits.length
    library.groups.forEach(({ids,reason},group)=>{
      const box=stack('archiveStack archiveCard'), evidence=stack()
      const current=library.edits.filter(e=>e.group===group)
      const original=new Set(ids)
      const chosen=new Set(current.at(-1)?.ids??ids)
      const codes=new Set(ids.flatMap(id=>papers[id-1].codes))
      const candidates=new Set([...ids,...current.flatMap(e=>e.ids)])
      papers.forEach((p,i)=>{if (p.codes.some(c=>codes.has(c))) candidates.add(i+1)})
      box.append(node('strong',t('Proposal ','候補 ')+(group+1)),node('p',reason))
      for(const id of ids)box.append(node('b',records[papers[id-1].id-1].name.replace(/NCT[\s:#-]*\d{8}/ig,'[…]')))
      const revisions=stack()
      function changes(){
        revisions.replaceChildren(...current.map((e,i)=>node('small',
          (i+1)+' · '+({hold:t('Hold','保留'),split:t('Split','分割'),keep:t('Keep','維持')})[e.decision]+' · '+e.ids.map(n=>'#'+papers[n-1].id).join(', ')+' · '+e.note)))
      }
      changes()
      const reveal=action(t('Reveal IDs and adjust group','登録番号を表示して組を修正'),()=>{
        reveal.hidden=true
        const options=stack(), inputs=new Map()
        const assessment=node('strong','')
        assessment.setAttribute('role','status')
        function assess(){
          const selected=[...chosen].map(i=>papers[i-1])
          const labels=new Set(selected.flatMap(p=>p.codes))
          const unknown=selected.filter(p=>p.codes.length!==1).length
          const others=papers.filter(p=>!selected.includes(p)&&p.codes.some(c=>labels.has(c))).length
          const state=selected.length<2 ? t('Select at least two papers','2件以上選択してください') :
            unknown ? t('Missing or ambiguous IDs','登録番号が不明または複数') :
            labels.size===1 ? t('One shared ID','登録番号が一致') : t('Different IDs','登録番号が不一致')
          assessment.textContent=selected.length+t(' selected · ','件選択 · ')+state+
            (others ? ' · '+others+t(' other papers share an ID','件の未選択文献に同じ登録番号あり') : '')
        }
        assess()
        function show(id){
          if(inputs.has(id))return
          const p=papers[id-1], item=records[p.id-1]
          const label=node('label',''),check=node('input','')
          check.type='checkbox'
          check.checked=chosen.has(id)
          check.onchange=()=>{if(check.checked)chosen.add(id);else chosen.delete(id);assess()}
          label.append(check,node('span',(original.has(id)?t('Proposed','候補'):t('Additional','追加'))+' · #'+p.id+' · '+(p.codes.join(', ')||t('No NCT','登録番号なし'))))
          label.className='libraryChoice'
          inputs.set(id,check)
          options.append(label,view(item))
        }
        for(const id of candidates)show(id)
        const more=node('select','')
        more.setAttribute('aria-label',t('Other reference','ほかの文献'))
        for(const [i,p] of papers.entries())more.add(new Option('#'+p.id+' · '+records[p.id-1].name,i+1))
        const note=node('input','')
        note.placeholder=t('Reason for this decision','判断の理由')
        note.setAttribute('aria-label',note.placeholder)
        const info=node('small','')
        info.setAttribute('role','status')
        const commit=(key,label)=>action(label,()=>{
          if (key==='keep'&&chosen.size<2){info.textContent=t('Select at least two papers.','2件以上選択してください。');return}
          const edit={group,ids:[...chosen],decision:key,note:note.value}
          current.push(edit)
          library.edits.push(edit)
          note.value=''
          saveHistory.disabled=saveRis.disabled=false
          changes()
          info.textContent=t('Recorded locally. Save the archive to keep this history.','端末内に記録しました。履歴はアーカイブに保存できます。')
        })
        evidence.append(node('small',t('Checked papers stay together. Unchecked papers are set aside for separate review.','チェックした文献を同じ組に残し、外した文献は分けて検討します。')),
          assessment,options,row(more,action(t('Inspect another paper','文献を追加して確認'),()=>show(+more.value))),note,
          row(commit('keep',t('Keep selection','選択を維持')),commit('split',t('Record split','分割を記録')),commit('hold',t('Hold','保留'))),info)
      })
      box.append(reveal,evidence,revisions)
      panel.append(box)
    })
    panel.append(row(saveRis,saveHistory))
  }

  function render() {
    if (busy) return
    const base = baseRun(history),
      last = history.at(-1),
      count = records.length
    const changed = base && base.size < count
    const controls = row(
      pick(count ? t('Add records', '資料を追加') : t('Choose files', 'ファイルを選ぶ'), 'files'),
      pick(t('Add folder', 'フォルダを追加'), 'folder'),
      pick(t('Open saved archive', '保存した資料を開く'), 'restore'),
    )
    if (selection().length)
      controls.append(action(t('Use selected files', '選択済みの資料を使う'), () => add(selection())))
    const title = node('h2', t('Discover without a question', '問いを決めずに探索'))
    root.replaceChildren(
      row(
        title,
        action(t('Close', '閉じる'), () => {
          root.hidden = true
          pending = null
          document.getElementById('openArchive').focus()
        }),
      ),
      node(
        'p',
        t(
          'Add notes or a Zotero export. Review the local search first, then let Savant look across every record for unexpected connections.',
          'メモやZoteroの書き出しを追加します。端末での検索結果を確認してから、Savantで資料全体の意外なつながりを探せます。',
        ),
      ),
      controls,
      node(
        'small',
        t(
          'TXT, Markdown, RIS or Zotero CSL JSON. Folders skip hidden entries and JSON files. Nothing is sent until you confirm.',
          'TXT、Markdown、RIS、ZoteroのCSL JSONに対応。フォルダ内の隠し項目とJSONは読みません。確認するまで送信しません。',
        ),
      ),
    )
    const info = node('p', message)
    info.setAttribute('role', 'status')
    if (message) root.append(info)
    if (!count) {
      root.append(
        action(
          t('Try a saved example · Museum audio guides', '保存例を開く · 博物館の音声案内（英語）'),
          async () => {
            if (busy) return
            busy = true
            try {
              const response = await fetch('/working-archive')
              if (!response.ok) throw Error('Could not open the example.')
              const example = restoreArchive(await response.json())
              records = example.records
              history = example.history
              message = t(
                'Synthetic records · Six saved Savant runs. Review the earlier assessments below. No new request was sent to SubQ.',
                '架空の資料を使ったSavantの実行記録6回分です。下の履歴で判断の変化を追えます。SubQへの新規送信はありません。',
              )
            } catch (e) {
              message = e.message
            } finally {
              busy = false
              update()
            }
          },
        ),
      )
      return
    }
    const list = detail(count + t(' records · Inspect sources', '件 · 原文を確認'))
    let shown = 0
    const more = action(t('Show more', 'さらに表示'), load)
    function load() {
      more.remove()
      for (const r of records.slice(shown, shown + 40)) {
        const entry = detail(r.id + ' · ' + r.name)
        entry.ontoggle = () => {
          if (entry.open && entry.children.length === 1) entry.append(node('pre', r.text))
        }
        list.append(entry)
      }
      shown += 40
      if (shown < count) list.append(more)
    }
    list.ontoggle = () => {
      if (list.open && !shown) load()
    }
    root.append(
      list,
      row(
        action(t('Save archive with full texts · JSON', '全文と履歴をJSONで保存'), () =>
          download('serendipity.json', JSON.stringify({ format: 'serendipity-archive-1', records, history, library })),
        ),
        action(t('Export records · RIS', 'RISで保存'), () => download('records.ris', exportRis(records))),
        action(t('Clear', 'クリア'), () => {
          if (canReplace()) {
            records = []
            history = []
            library = null
            message = ''
            imported = false
            update()
          }
        }),
      ),
    )
    libraryPanel()
    if (count < 2) {
      root.append(node('p', t('Add another record to compare.', '比較する資料をもう1件追加してください。')))
      return
    }
    if (imported)
      root.append(
        node(
          'small',
          t(
            'Imported history · saved text and quotes checked locally.',
            '読み込んだ履歴 · 端末で本文と引用を照合済み',
          ),
        ),
      )
    if (changed)
      root.append(
        node(
          'strong',
          '+' +
            (count - base.size) +
            t(
              ' records · Earlier findings cover only the original selection. Reassess up to five previous claims.',
              '件 · 以前の結果は追加前の資料に基づきます。先頭の5件までの仮説を再評価します。',
            ),
        ),
      )
    if (pending) {
      const { request, plan } = pending
      const box = stack('archiveStack archiveCard sendArchive')
      const cost = ((request.tokens * 0.1 + 32768 * 0.5) / 1e6).toFixed(5)
      box.append(
        node('h3', labels()[plan.mode]),
        node(
          'p',
          t('One SubQ Savant 1.4 request · ', 'SubQ Savant 1.4に1回送信 · ') +
            request.sources.length +
            t(' records · about ', '件 · 入力約') +
            request.tokens +
            t(' input tokens · up to 32,768 output', 'トークン · 出力最大32,768'),
        ),
        node(
          'small',
          t('Estimated at maximum output · $', '最大出力時の概算 $') +
            cost +
            t(
              ' at $0.10 / $0.50 per million input / output. Actual billing may differ.',
              '（100万トークンあたり入力$0.10、出力$0.50）。請求額は変わる場合があります。',
            ),
        ),
        detail(
          t('Inspect task and full data to be sent', '送信する指示と全文を確認'),
          node('pre', request.task + '\n' + request.corpus),
        ),
        row(
          action(t('Send once to SubQ', 'SubQに1回送信'), send, true),
          action(t('Cancel', '中止'), () => {
            pending = null
            render()
          }),
        ),
      )
      root.append(box)
    } else {
      if (!changed) {
        const type=node('select','')
        type.setAttribute('aria-label',t('Discovery focus','探索する内容'))
        for (const [key,label] of Object.entries(focusNames)) type.add(new Option(label,key))
        type.value=lens
        type.onchange=()=>{lens=type.value}
        root.append(row(node('strong',t('Discovery focus','探索する内容')),type))
      }
      root.append(
        action(
          changed ? labels().refresh : labels().discover,
          () => preview(changed ? 'refresh' : 'discover'),
          true,
        ),
      )
    }
    if (base) {
      if (history.length > 1) {
        const picker = node('select', ''),
          inspect = stack()
        const entries = history.map((r, i) => [r, i]).reverse()
        for (const [run, i] of entries) {
          const outcome = run.findings[0]?.status
          picker.add(
            new Option(i + 1 + ' · ' + labels()[run.mode] + (outcome ? ' · ' + status(outcome) : ''), i),
          )
        }
        picker.setAttribute('aria-label', t('Inspect a previous run', '過去の実行結果を確認'))
        picker.onchange = () =>
          inspect.replaceChildren(
            +picker.value === history.length - 1 ? '' : showRun(history[+picker.value], +picker.value),
          )
        root.append(
          row(node('strong', t('Review history · ', '検証履歴 · ') + history.length), picker),
          inspect,
        )
      }
      if (last !== base) root.append(showRun(last, history.length - 1))
      root.append(showRun(base, history.indexOf(base), !changed))
    }
    const panel = stack('archiveStack archiveCard')
    const label = node('label', ''),
      caption = node('span', ''),
      range = node('input', '')
    Object.assign(range, {
      type: 'range',
      min: 1,
      max: Math.max(1, pairs.length),
      value: limit,
      disabled: pairs.length < 2,
    })
    label.append(caption, range)
    const area = stack()
    const compare = base && !changed
    let omitted=0
    panel.append(
      node('h3', compare ? 'Discovery Gap' : t('Local search', '端末で検索')),
      node(
        'small',
        t(
          'Search ranks pairs by rare shared terms. Terms in every record (for 3+ records) or over 32 are skipped. Up to 100 pairs from the first 150,000 candidates.',
          '共通する珍しい語でペアを順位付けします。3件以上の全資料または33件以上に現れる語を除き、先着15万組のうち上位100組まで表示します。',
        ),
      ),
    )
    if (compare)
      panel.append(
        node(
          'small',
          t(
            'Blue dots mark records cited together, purple dots mark search hits. Orange connections fall outside the chosen search depth. A shared citation does not establish truth.',
            '青は一緒に引用された資料、紫は検索結果です。オレンジの線は指定した検索順位から外れた組です。引用の一致だけで仮説の正しさは判断できません。',
          ),
        ),
      )
    function draw() {
      const k = Math.min(+range.value, pairs.length)
      caption.textContent = t('Search depth · ', '検索上位 ') + k + ' / ' + pairs.length
      const all = discoveryGap(compare ? base.findings : [], pairs, k)
      const visible=all.filter(g=>!compare || atlasMode==='both' || (atlasMode==='search'?g.words:atlasMode==='gap'?g.claim&&!g.words:g.claim))
      const groups=visible.filter(g=>!g.ids.includes(omitted))
      const focus = (id) => {
        const div=stack()
        div.append(view(records[id-1]))
        if(compare){
          for(const [index,f] of base.findings.entries()){
            if(f.evidence.some(e=>e.id===id))div.append(action(t('Reassess claim ','仮説を再評価 ')+(index+1)+t(' without #',' · 除外 #')+id,()=>preview('omit',index,id)))
          }
        }
        return div
      }
      area.replaceChildren(
        node('small',omitted ? t('Links hidden locally · ','端末内で非表示にした関係 · ')+(visible.length-groups.length)+' / '+visible.length+t(' · No model run',' · モデルの再実行なし') :
          t('Connections shown · ','表示中の関係 · ')+groups.length),
        graph(
          records.map((r) => r.id),
          groups,
          t,
          focus,
        ),
      )
    }
    if(compare){
      const mode=node('select','')
      mode.setAttribute('aria-label',t('Discovery Atlas view','発見マップの表示'))
      for(const [key,text] of [['both',t('All connections','全関係')],['model',t('Savant citations','Savantの引用')],['search',t('Search pairs','検索結果')],['gap',t('Beyond search depth','検索範囲の外')]])mode.add(new Option(text,key))
      mode.value=atlasMode
      mode.onchange=()=>{atlasMode=mode.value;draw()}
      const hide=node('select','')
      hide.setAttribute('aria-label',t('Hide connections to a source','資料に関係する線を隠す'))
      hide.add(new Option(t('Show every source','全資料を表示'),0))
      for(const id of new Set([...pairs.flatMap(p=>p.ids),...base.findings.flatMap(f=>f.evidence.map(e=>e.id))])){
        hide.add(new Option(t('Hide links to #','関係を隠す #')+id+' · '+records[id-1].name.slice(0,35),id))
      }
      hide.onchange=()=>{omitted=+hide.value;draw()}
      panel.append(row(node('strong','Discovery Atlas'),mode,hide))
    }
    range.oninput = () => {
      limit = +range.value
      draw()
    }
    draw()
    panel.append(label, area)
    root.append(panel)
  }
  return async function open(files = []) {
    root.hidden = false
    if (files.length && !records.length) await add(files)
    else {
      if (files.length && !busy)
        message = t(
          'Archive kept. Choose “Use selected files” to add the current selection.',
          '現在の資料を残しています。「選択済みの資料を使う」で追加できます。',
        )
      render()
    }
    jump(root)
  }
}
