import { readFileSync } from 'node:fs'
import { payload, readSavantStream, outputBudget, retryAfterMs } from './subq.mjs'
import { quickPoolSource, streamChunks } from './public-pool.mjs'
import { spacingMatch } from './scoring.mjs'
import { checkedFindings } from './archive-discovery.mjs'
import { batches, maxBytes, contextBytes, safeBytes, discoveryLimit, estimateTokens, tokenCount, size, newlines } from './vault.mjs'

const examples = ['sales','operations','interviews','losses'].map((name,index)=>({
  id:index+1, text:readFileSync(import.meta.dir+'/examples/business/'+name+'.txt','utf8').trim(),
}))

export function liveBody(sources, question, field, language, scope = '') {
  const chains = field==='Multi-hop Discovery'
  // Apply the same evidence limits during generation and verification, without sharing mode-specific state.
  const response_format = structuredClone(baseRequest.response_format)
  const findings = response_format.json_schema.schema.properties.findings
  findings.maxItems = 1
  findings.items.properties.prior.enum = [0]
  const evidence = findings.items.properties.evidence
  evidence.minItems = chains ? 3 : 2
  evidence.maxItems = chains ? 7 : 2
  const task = 'Find one non-obvious connection across the records. Identify the strongest counterevidence and a practical test. ' +
    'Return one finding with prior 0, or no findings if unsupported. Give a claim, assessment, status and test. ' +
    (chains ? 'Cite three to seven distinct records in order, one quote per record. ' : 'Cite exactly two distinct records, one quote per record. ') +
    'Copy the numeric id on the same record as the quote. Use a short distinctive phrase within one line, preferably 12 to 80 characters. Copy at least four letters or digits exactly once from that record. Avoid repeated headings. Preserve spelling, whitespace and punctuation. Explain each role separately. If any required quote cannot be verified, return {"findings":[]}. Never include a placeholder finding. ' +
    'Do not give medical or legal advice. Write in '+language+' except for verbatim quotes. Field: '+field+'. '+(scope ? scope+' ' : '')+'Question: '+question
  return {
    ...baseRequest,
    response_format,
    messages:[{...baseRequest.messages[0],content:baseRequest.messages[0].content.replace('concise English','concise '+language)},{role:'user',content:JSON.stringify({sources,claims:[]})},{role:'user',content:task}],
  }
}

const baseRequest = {...payload('','','archive'),stream:false,max_tokens:8192,reasoning_effort:'low'}
const sampleQuestion = 'Should we cut prices to unblock stalled orders?'
const fixed = liveBody(examples,sampleQuestion,'Business Discovery','English')

export function readLive(data, body, field) {
  const choice = data?.choices?.[0]
  if (choice?.message?.refusal) throw Error('declined')
  if (choice?.finish_reason === 'length') throw Error('length')
  if (choice?.finish_reason !== 'stop') throw Error('incomplete')
  const raw = choice.message?.content
  if (typeof raw !== 'string' || !raw.trim()) throw Error('empty')
  let answer
  try {
    answer = JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i,'$1'))
  } catch { throw Error('format') }
  if (!Array.isArray(answer?.findings)) throw Error('format')
  const corpus = body.messages[1].content
  const sources = JSON.parse(corpus).sources
  const texts = new Map(sources.map(s=>[s.id,s.text]))
  const restored = new Set()
  const chains = field==='Multi-hop Discovery'
  // Recover formatting only in the specified record. Never guess a source or paraphrase.
  for (const f of answer.findings) {
    if (!Array.isArray(f?.evidence) || f.evidence.length>32) throw Error('verification:shape')
    if (f.evidence.length<2) throw Error('verification:insufficient')
    if (chains && (f.evidence.length<3 || f.evidence.length>7)) throw Error('verification:chain')
    const ids = new Set()
    for (const ref of f.evidence) {
      if (!ref || typeof ref.quote!=='string') throw Error('verification:shape')
      if (typeof ref.id==='string' && /^[1-9]\d{0,8}$/.test(ref.id)) ref.id=Number(ref.id)
      const text = texts.get(ref.id)
      if (!text) throw Error('verification:source')
      if (ids.has(ref.id)) throw Error('verification:duplicate')
      ids.add(ref.id)
      const n = (ref.quote.match(/[\p{L}\p{N}]/gu)||[]).length
      if (n<4) throw Error('verification:short')
      const at = text.indexOf(ref.quote)
      if (at>=0 && at!==text.lastIndexOf(ref.quote)) throw Error('verification:ambiguous')
      if (at>=0) continue
      const match = n>=12 && !/[\r\n]/.test(ref.quote) && /[ \t]/.test(ref.quote) && spacingMatch(text,ref.quote)
      if (match?.ambiguous) throw Error('verification:ambiguous')
      if (!match?.original) throw Error('verification:quote')
      ref.quote = match.original
      restored.add(ref)
    }
  }
  let findings
  try {
    findings = checkedFindings(answer,{corpus,sources})
  } catch { throw Error('verification:shape') }
  for (const [i,f] of findings.entries()) for (const [j,ref] of f.evidence.entries()) {
    if (restored.has(answer.findings[i].evidence[j])) ref.restored = true
  }
  return {findings,input:data.usage?.prompt_tokens,output:data.usage?.completion_tokens}
}

// Freeze checked batches as Blobs so only one needs to be decoded at a time.
export async function prepareLive(items, settings, signal, progress) {
  if (settings.field==='Assumption Challenge' && !settings.question.trim()) throw Error('assumption')
  const chains = settings.field==='Multi-hop Discovery'
  if (chains && items.length<3) throw Error('chain')
  const files = items.map((item,i)=>({path:String(i+1),file:item.file || new Blob([item.text])}))
  const total = files.reduce((sum,n)=>sum+n.file.size,0)
  const secret = /PRIVATE KEY-----|(?:api[_-]?key|password|secret)\s*[:=]|\bsk-[\w-]{20,}/i
  if (secret.test(settings.question)) throw Error('secret')
  async function prepare(limit) {
    const packets = [], flagged = new Map(), anchors = new Map(), paths = new Set()
    // Reserve space for a short second source if one large file fills a batch.
    const room = files.some(n=>n.file.size > limit/3) ? 2048 : 0
    let tail = '', lastPath
    for await (const parts of batches(files,signal,limit-room,flagged,progress)) {
      if (limit > safeBytes && estimateTokens(JSON.stringify(parts)) > 3600000) {
        packets.length = 0
        return prepare(safeBytes)
      }
      const sources = []
      for (const {path,text} of parts) {
        if (lastPath !== path) tail = ''
        if (secret.test(tail+text)) flagged.set(path,'Possible credential')
        tail = text.slice(-128)
        lastPath = path
        paths.add(path)
        const id = Number(path)
        if (anchors.size < 2 && !anchors.has(id)) anchors.set(id,{id,text:Array.from(text.slice(0,240)).join('')})
        if (sources.at(-1)?.id === id) sources.at(-1).text += text
        else sources.push({id,text})
      }
      if (!sources.length) continue
      const corpus = JSON.stringify({sources,claims:[]})
      packets.push({index:packets.length+1,snapshot:new Blob([corpus]),ids:sources.map(s=>s.id),only:sources.length===1 ? sources[0].id : null,tokens:estimateTokens(corpus)})
    }
    signal.throwIfAborted()
    if (flagged.size) {
      const error = Error('flagged')
      error.flagged = [...flagged].map(([path,reason])=>({index:Number(path)-1,reason}))
      throw error
    }
    if (paths.size < 2) throw Error('empty')
    if (chains && packets.some(packet=>packet.ids.length<3)) throw Error('chain')
    const template = liveBody([],settings.question,settings.field,settings.language,settings.scope)
    template.stream = true
    template.max_tokens = outputBudget
    const overhead = estimateTokens(template.messages[2].content)+1000
    for (const packet of packets) {
      if (packet.only) {
        const anchor = [...anchors.values()].find(a=>a.id!==packet.only)
        const data = JSON.parse(await packet.snapshot.text())
        data.sources.push(anchor)
        packet.ids.push(anchor.id)
        const corpus = JSON.stringify(data)
        packet.snapshot = new Blob([corpus])
        packet.tokens = estimateTokens(corpus)
      }
      packet.tokens += overhead
      if (packet.snapshot.size > limit || packet.tokens+template.max_tokens > 4000000) throw Error('context')
    }
    const omitted = files.flatMap(({path},i)=>paths.has(path) ? [] : [i])
    return {packets,template,limit,count:paths.size,omitted}
  }
  return prepare(discoveryLimit('archive',settings.budget,total,files.length))
}

// A reservation cannot be reused after a timeout. Never retry a billable request.
export async function sponsored(req,res) {
  res.setHeader('Cache-Control','private, no-store')
  const reject = status => res.status(status).json({error:status})
  if (req.method !== 'POST') return reject(405)
  if (req.headers.origin !== 'https://serendipity.modelina.ai' ||
      !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return reject(403)
  const {SUBQ_API_KEY,LIVE_CODE_HASHES,BLOB_READ_WRITE_TOKEN} = process.env
  if (!SUBQ_API_KEY || !LIVE_CODE_HASHES || !BLOB_READ_WRITE_TOKEN) return reject(503)
  const jury = req.body?.sample === 'jury'
  if (!req.body || Object.keys(req.body).length !== 1) return reject(400)
  const invites = LIVE_CODE_HASHES.trim().split(',')
  if (invites.length > 21 || !invites.every(hash=>/^[a-f0-9]{64}$/.test(hash))) return reject(503)
  let candidates
  if (jury) {
    if (Date.now() >= Date.parse('2027-01-01T08:00:00Z')) return reject(410)
    // Share the original reservations so the jury link never increases the sponsored budget.
    candidates = invites.slice(-5)
  } else {
    if (typeof req.body.code !== 'string' || !/^[\w-]{24}$/.test(req.body.code)) return reject(400)
    const hash = createHash('sha256').update(req.body.code).digest('hex')
    if (!invites.includes(hash)) return reject(403)
    candidates = [hash]
  }
  let reserved = false
  for (const hash of candidates) {
    try {
      await put('reserved/'+hash+'.txt','used',{access:'private',allowOverwrite:false,addRandomSuffix:false})
      reserved = true
      break
    } catch (err) {
      if (!/already exists/i.test(err.message)) return reject(503)
    }
  }
  if (!reserved) return reject(409)
  try {
    const reply = await fetch('https://api.subq.ai/v1/chat/completions',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(105000),
      headers:{Authorization:'Bearer '+SUBQ_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify(fixed),
    })
    if (!reply.ok) return reject(502)
    return res.status(200).json(readLive(await reply.json(),fixed))
  } catch {
    return reject(502)
  }
}

export function serverSource() {
  return `import {createHash} from 'node:crypto'
import {put} from '@vercel/blob'
const fixed=${JSON.stringify(fixed)}
${checkedFindings}
${spacingMatch}
${readLive}
export default ${sponsored}
`
}

// Keep the original request numbers and never mix retries into the unsent queue.
export function remainingLive(queue, packets, attempted, successful) {
  const sent = new Set(packets.slice(0,attempted))
  const unsent = queue.unsent.filter(packet=>!sent.has(packet))
  const failed = queue.failed.filter(packet=>!sent.has(packet))
  for (const packet of sent) if (!successful.has(packet)) failed.push(packet)
  return {unsent,failed}
}

function installLive({tr,records,field,scope,question,refresh,showWork,lock,exclude}) {
  const $ = id => document.getElementById(id)
  const dialog = $('liveDialog')
  const key = $('liveKey')
  window.addEventListener('pagehide',()=>{
    key.value = ''
    key.oninput?.()
  })
  const run = $('sendLive')
  const status = $('liveStatus')
  const results = $('liveResults')
  const node = (tag,text) => Object.assign(document.createElement(tag),{textContent:text})
  const stats = {runs:0,input:0,output:0,reports:0}
  let check, updateMeter, pending
  const next = node('button','')
  next.id = 'reviewNext'
  next.className = 'primary'
  next.setAttribute('aria-haspopup','dialog')
  const trial = $('sendFirst')
  const diagnostics = $('diagnostics')
  const logLines = () => Array.from(diagnostics.children,entry=>entry.textContent)
  function saveText(filename,lines) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}))
    link.download = filename
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  $('saveLog').onclick = () => saveText('serendipity-requests.txt',logLines())
  next.onclick = () => open(true,false,pending)
  let inviteStatus = ''
  const juryLink = new URLSearchParams(location.search).get('invite') === 'jury'
  const juryReceipt = 'serendipity.jury.2026'
  let spent = false
  if (juryLink) {
    try { spent = localStorage.getItem(juryReceipt) === 'used' } catch {}
  }
  let busy = false, saved, workspaceResult, generation = 0, workspaceRun = false
  const warnOnLeave = event => {
    event.preventDefault()
    event.returnValue = true
  }
  const alerts = $('alerts')
  const alertInfo = $('alertInfo')
  function syncGuard() {
    if (busy || pending) window.addEventListener('beforeunload',warnOnLeave)
    else window.removeEventListener('beforeunload',warnOnLeave)
  }
  function unavailable() {
    alerts.checked = false
    alertInfo.textContent = tr('Notifications unavailable. Check browser permissions.','通知を利用できません。ブラウザの通知設定をご確認ください。')
  }
  alerts.onchange = async () => {
    alertInfo.textContent = ''
    if (!alerts.checked) return
    try {
      if (await Notification.requestPermission()!=='granted') return unavailable()
      if (alerts.checked) alertInfo.textContent = tr('No file names, questions or results in notifications.','通知に資料名・問い・結果は含めません。')
    } catch { unavailable() }
  }
  function notify(own,failed) {
    if (!alerts.checked) return
    try {
      if (Notification.permission!=='granted') return unavailable()
      const body = failed ? tr('Analysis needs attention.','分析結果を確認してください。') :
        own && pending ? tr('Analysis paused.','分析を一時停止しました。') : tr('Analysis complete.','分析が完了しました。')
      const notification = new Notification('Serendipity',{body})
      notification.onclick = () => { window.focus(); notification.close() }
    } catch { unavailable() }
  }
  const number = n => n.toLocaleString('en-US')
  const usage = () => tr('Requests attempted in this tab','このタブでの送信試行')+' · '+number(stats.runs)+' · '+(stats.reports
    ? tr('Reported tokens in / out','報告された入力 / 出力トークン')+' · '+number(stats.input)+' / '+number(stats.output)
    : tr('Token usage not reported','トークン数の報告なし'))
  const estimate = (tokens,requests) => (tokens*0.1+requests*outputBudget*0.5)/1e6
  const dollars = amount => '$'+amount.toFixed(amount<1 ? 4 : 2)
  function labels() {
    $('alertLabel').textContent = tr('Notify me when analysis finishes, pauses or fails','分析の完了・一時停止・失敗を通知する')
    $('tryLive').textContent = juryLink ? tr('Live sample','ライブ体験') : tr('Try Live · Invite code','ライブ体験 · 招待コード')
    $('ownKey').textContent = tr('Use my SubQ key','自分のSubQキーを使う')
    $('closeLive').textContent = tr('Close','閉じる')
    $('lastLive').textContent = tr('Last live result','前回の実行結果')
    updateMeter?.()
    $('editWorkspace').textContent = tr('Edit in workspace','ワークスペースで編集')
    if (workspaceResult && !busy) render(workspaceResult)
  }
  labels()
  $('language').addEventListener('change',labels)
  function render({data,items,own,context,issue,completed,total}) {
    const results = own ? $('workResults') : $('liveResults')
    const failed = own ? pending?.failed.length || 0 : 0
    const unsent = own ? pending?.unsent.length || 0 : 0
    const title = failed && !unsent && completed ? tr('Analysis finished with gaps','一部の結果を確認できませんでした') : failed || issue ? tr('Analysis stopped','分析を停止しました') :
      unsent ? tr('Analysis paused','分析を一時停止しました') : tr('Analysis complete','分析完了')
    results.replaceChildren(node('h3',own ? title : tr('Savant 1.4 · Live result','Savant 1.4 · 実行結果')),
      node('small',own ? context : tr('Synthetic sales records','架空の商談記録')))
    const counts = completed+' / '+total+tr(' completed',' 回完了')
    if (own && pending) {
      const notice = node('div','')
      notice.className = failed || issue ? 'warn' : 'paused'
      notice.setAttribute('role',failed || issue ? 'alert' : 'status')
      notice.append(node('b',counts+' · '+unsent+tr(' unsent',' 回未送信')+(failed ? ' · '+failed+tr(' failed',' 回失敗') : '')))
      if (issue) notice.append(node('p',issue))
      if (failed) notice.append(node('p',tr('Check the request log and SubQ usage before resending.','再送前に送信履歴とSubQの利用状況をご確認ください。')))
      if (completed && !data.findings.length) notice.append(node('p',tr('The completed requests returned no findings.','完了した分では発見はありませんでした。')))
      notice.append(node('p',tr('Keep this tab open and the selection unchanged to continue.','続行するには、このタブを開いたまま資料の選択を維持してください。')))
      results.append(notice)
      if (unsent) {
        next.textContent = tr('Review unsent requests','未送信分を確認')+' · '+number(unsent)
        results.append(next)
      }
      if (failed) {
        const rows = node('div','')
        rows.className = 'failedRequests'
        for (const [i,packet] of pending.failed.entries()) {
          const row = node('div','')
          const retry = node('button',tr('Review failed request ','失敗した送信を確認 ')+ '#'+packet.index)
          retry.id = i ? 'reviewFailed'+packet.index : 'reviewFailed'
          retry.setAttribute('aria-haspopup','dialog')
          retry.onclick = () => open(true,false,pending,packet)
          row.append(retry,node('span',packet.issue))
          rows.append(row)
        }
        results.append(rows)
      }
    } else if (own) results.append(node('b',counts))
    if (data.input != null) results.append(node('small',tr('Reported tokens in / out','報告された入力 / 出力トークン')+' · '+number(data.input)+' / '+number(data.output)))
    if (data.findings.length) {
      const row = node('div','')
      row.className = 'row'
      const download = node('button',tr('Save findings and quotes (.txt)','結果と引用を保存（.txt）'))
      download.onclick = () => {
        const lines = [context,counts,tr('Check each interpretation against its sources.','解釈は原文と照らし合わせてください。')]
        if (own && pending) {
          lines.push(tr('Unsent requests','未送信')+' · '+pending.unsent.length)
          for (const packet of pending.failed) lines.push('#'+packet.index+' · '+packet.issue)
          lines.push(tr('This file is a record of results. Resume in the original tab.','このファイルは結果の記録です。続行には元のタブが必要です。'))
        }
        for (const f of data.findings) {
          lines.push('',f.batch || '',f.claim,f.status,f.assessment,tr('How to test it','検証方法'),f.test)
          for (const ref of f.evidence) lines.push('',ref.id+' · '+(ref.source?.name || ref.role),ref.quote,ref.role,...(ref.restored?[tr('Original spacing restored','原文の空白を復元')]:[]))
        }
        if (own) lines.push('',tr('Request log','送信履歴'),...logLines())
        saveText('serendipity-findings.txt',lines)
      }
      row.append(node('b',tr('Findings','発見')+' · '+number(data.findings.length)),download)
      results.append(row)
    } else if (completed && (!own || !pending)) results.append(node('p',tr('No supported connection returned. Try a more specific question or compare related records.','根拠のあるつながりは見つかりませんでした。問いを絞るか、関連する資料を選んでください。')))
    appendFindings(results,data.findings,items)
  }
  function appendFindings(results,findings,items) {
    for (const f of findings) {
      const group = node('article','')
      group.className = 'archiveStack'
      results.append(group)
      if (f.batch) group.append(node('small',tr('Batch ','分割 ')+f.batch))
      const verdict = {supported:'支持あり',weakened:'根拠が弱まった',contradicted:'反証あり',uncertain:'判断保留'}
      if (Object.hasOwn(verdict,f.status)) group.append(node('small',tr('Savant assessment','Savantの判定')+' · '+tr(f.status,verdict[f.status])))
      group.append(node('h3',f.claim),node('p',f.assessment),node('b',tr('How to test it','検証方法')),node('p',f.test),
        node('b',f.evidence.length+tr(' quotes matched exactly','件の引用が原文に一致しました')))
      for (const ref of f.evidence) {
        const detail = node('details','')
        const source = ref.source || items[ref.id-1]
        const start = source.text.indexOf(ref.quote)
        const context = node('blockquote','')
        context.append(source.text.slice(Math.max(0,start-220),start),node('mark',ref.quote),source.text.slice(start+ref.quote.length,start+ref.quote.length+220))
        detail.append(node('summary',ref.id+' · '+(source.name||ref.role)),node('p',ref.role),context)
        if (ref.restored) detail.append(node('small',tr('Original spacing restored from this source.','この資料から原文の空白を復元しました。')))
        group.append(detail)
      }
      group.append(node('small',tr('An exact quote confirms wording. Check the interpretation against the source.','引用の一致は文言の確認です。解釈は原文と照らし合わせてください。')))
    }
  }
  async function open(own, updating = false, continuation, retryPacket) {
    if (busy) return $('lastLive').click()
    const jury = juryLink && !own
    const expired = Date.now() >= Date.parse('2027-01-01T08:00:00Z')
    const unavailable = jury && (spent || expired)
    $('credentialField').hidden = jury
    $('juryTour').hidden = !jury
    $('juryTour').textContent = tr('Explore the saved 1,201-record study','論文1,201件の保存済みデモを見る')
    const items = own ? records() : examples
    const missing = items.length < 2
    const selected = generation
    check?.abort()
    check = new AbortController()
    const {signal} = check
    const settings = continuation?.settings || {question:question(),field:field(),language:tr('English','Japanese'),scope:scope(),budget:$('budget').value}
    let plan
    const title = own ? tr('Use my SubQ key','自分のSubQキーを使う') : tr('Try Live','ライブ体験')
    $('liveTitle').textContent = jury ? tr('Run Savant on four sales records','商談記録4件をSavantで分析') : title
    $('liveReview').hidden = false
    $('liveReview').classList.toggle('byok', own)
    $('liveReview').insertBefore($('credentialField'),own ? $('liveQuestion') : run)
    $('pickLive').hidden = !own || !!continuation
    $('editWorkspace').hidden = !own || !!continuation
    $('editWorkspace').onclick = () => {
      dialog.close()
      showWork()
      $('revisit').focus({preventScroll:true})
    }
    $('pickLive').textContent = items.length ? tr('Replace sources','資料を入れ替える') : tr('Choose sources','資料を選ぶ')
    $('pickLive').classList.toggle('replace',!!items.length)
    $('pickLive').onclick = () => $('sourceDialog').showModal()
    $('liveCopy').textContent = own
      ? tr('When you run, your key, question and full text go directly to SubQ. Your account is billed. This site never saves your key.',
        '実行するとキー、問い、資料の全文をSubQへ直接送り、ご自身のアカウントに課金されます。このサイトにキーは保存しません。')
      : tr('One sponsored call with four synthetic sales records. Only your invite code goes to our server. Your own files and question stay here. The code is spent when the run starts, even if it fails.',
        '架空の商談記録4件を使い、運営負担で1回実行します。サーバーに送るのは招待コードだけです。入力した問いと資料は送りません。実行開始後は失敗した場合もコードを再利用できません。')
    if (jury) $('liveCopy').textContent = tr(
      'This live example uses four synthetic records. Only these records and the question shown here go to Savant. Your files stay on this device.',
      '架空の商談記録4件と表示中の問いだけをSavantに送ります。ご自身のファイルは送信しません。')
    $('liveQuestion').textContent = own ? settings.field+' · '+(settings.question || tr('Open discovery','問いを決めずに探索')) : sampleQuestion
    if (own && !continuation && workspaceResult) {
      $('liveCopy').prepend(tr('A new run replaces these results and may bill previously sent requests again. ','新しく実行すると前の分析を置き換えます。送信済みの資料に再度料金がかかる場合があります。'))
    }
    if (continuation) {
      $('liveQuestion').append(retryPacket ? tr(' · Retry request ',' · 再送 ')+ '#'+retryPacket.index :
        tr(' · Original selection, unsent requests only',' · 元の資料のうち未送信の回のみ'))
      if (retryPacket) $('liveCopy').prepend(tr('The first attempt may have been billed. Sending again may incur another charge. ','前回分が課金済みの場合、再送で追加料金が発生する可能性があります。'))
    }
    $('liveSources').open = false
    $('liveSources').hidden = own
    $('liveSources').replaceChildren(node('summary',tr('Review sources','送信する資料を確認')+' · '+number(items.length)))
    $('liveCost').classList.remove('estimate')
    $('liveCost').textContent = missing
      ? tr('Select at least two records together to compare them. Selected now: '+items.length, '比較する資料を2件以上まとめて選んでください。現在の選択は'+items.length+'件です。')
      : own ? '' : tr('No key required · One use per invite','APIキー不要 · 招待コードは1回限り')
    if (jury) $('liveCost').textContent = unavailable
      ? tr('Live access has ended for this browser. The saved study is still available.','このブラウザでのライブ体験は終了しました。保存済みデモは引き続きご覧いただけます。')
      : tr('No key or payment needed. One attempt per browser, subject to availability. Starting a run uses the attempt even if it fails.','キーもお支払いも不要です。先着順で各ブラウザ1回限り。開始後は失敗しても枠を消費します。')
    if (!own) for (const item of items) $('liveSources').append(node('blockquote',item.text))
    $('liveLabel').textContent = own ? 'SubQ API key' : tr('Invite code','招待コード')
    if (!updating) key.value = ''
    key.placeholder = own ? tr('Enter your SubQ API key','SubQのAPIキーを入力') : tr('Enter your invite code','招待コードを入力')
    key.removeAttribute('maxlength')
    run.disabled = true
    run.hidden = own || unavailable
    trial.hidden = true
    $('retryLimitRow').hidden = !own
    $('retryLimit').checked = false
    $('retryLimitLabel').textContent = tr('If SubQ is busy (HTTP 429), wait and retry up to twice in this run. Other errors are never retried.','混雑時（HTTP 429）は待ってから今回の実行全体で最大2回再送する。その他のエラーは再送しません。')
    $('keepGoingRow').hidden = true
    $('keepGoing').checked = false
    $('keepGoingLabel').textContent = tr('If a result fails source checks or hits the output limit, skip it and continue the approved requests.','引用の照合に失敗した場合や回答が出力上限に達した場合は、その回を除いて承認済みの送信を続ける')
    run.textContent = own ? tr('Send to SubQ and run once','SubQに送信して1回実行') : tr('Run the sample once','サンプルを1回実行')
    key.oninput = () => {
      if (jury) {
        run.disabled = unavailable
        return
      }
      const valid = (own ? /^\S{12,512}$/ : /^[\w-]{24}$/).test(key.value.trim())
      trial.disabled = run.disabled = missing || (own && !plan) || !valid
      const invalid = !!key.value && !valid
      key.setAttribute('aria-invalid',String(invalid))
      $('keyHint').hidden = !invalid
      $('keyHint').textContent = own ? tr('Enter the full key without spaces (12–512 characters).','空白を含めずキー全体を入力してください（12〜512文字）。') :
        tr('Enter all 24 characters of the invite code.','招待コードを24文字すべて入力してください。')
    }
    key.oninput()
    status.textContent = ''
    results.replaceChildren()
    if (!updating) {
      dialog.showModal()
      if (own) key.focus({preventScroll:true})
    }
    dialog.scrollTop = 0
    if (own && !missing) {
      try {
        const checking = node('span',tr('Checking files on this device','この端末で資料を確認中'))
        const progress = node('progress','')
        progress.setAttribute('aria-label',checking.textContent)
        status.replaceChildren(checking,progress)
        if (continuation) {
          const packets = retryPacket ? [retryPacket] : continuation.unsent
          plan = {template:continuation.template,limit:continuation.limit,packets,omitted:[],
            count:new Set(packets.flatMap(packet=>packet.ids)).size}
        } else plan = await prepareLive(items,settings,signal,(n,total)=>{
          if (signal.aborted || (n%100 && n!==total)) return
          progress.max = total
          progress.value = n
          checking.textContent = tr('Checking files on this device','この端末で資料を確認中')+' · '+number(n)+' / '+number(total)
        })
      } catch (error) {
        if (signal.aborted) return
        const flagged = error.flagged
        status.textContent = flagged ? tr('Files to review before sending','送信前に確認する資料')+' · '+flagged.length :
          error.message==='chain' ? tr('Multi-hop needs 3 distinct sources per request. Adjust your selection or use a larger context budget.','複数資料をつなぐ探索には、各回に3件以上の資料が必要です。選択やコンテキスト容量を調整してください。') :
          error.message==='assumption' ? tr('Enter an assumption in the workspace before testing it.','ワークスペースに検証する前提を入力してください。') :
          error.message==='secret' ? tr('Remove possible secrets from your question.','問いに含まれる機密情報を除いてください。') :
          error.message==='empty' ? tr('Select at least two nonempty files.','本文のある資料を2件以上選んでください。') :
          tr('Cannot prepare this selection. Check file access or reduce the selection. Nothing was sent.','資料を準備できません。アクセス権を確認するか、選択を減らしてください。送信は行っていません。')
        if (flagged) {
          const groups = new Map()
          for (const {index,reason} of flagged) {
            if (!groups.has(reason)) groups.set(reason,[])
            groups.get(reason).push(items[index].name)
          }
          const count = number(flagged.length)
          const heading = node('b',tr('Files to review · '+count,count+'件の資料を確認してください'))
          heading.className = 'warn'
          status.replaceChildren(heading,node('p',tr('Nothing has been sent. Exclude these files to continue. Your originals stay unchanged.','まだ送信していません。該当する資料を選択から外すと続行できます。元のファイルは変更されません。')))
          for (const [reason,names] of groups) {
            const group = node('details','')
            const label = reason==='Possible credential' ? tr(reason,'認証情報の可能性') : reason==='Invalid UTF-8' ? tr(reason,'UTF-8以外の形式') : tr('Unable to read','読み取り不可')
            group.append(node('summary',label+' · '+number(names.length)))
            group.ontoggle = () => {
              if (!group.open || group.childElementCount>1) return
              const list = node('ul','')
              list.tabIndex = 0
              for (const name of names) list.append(node('li',name))
              group.append(list)
            }
            status.append(group)
          }
          const omit = node('button',tr('Exclude '+count+' and review again',count+'件を外して再確認'))
          omit.className = 'primary'
          omit.onclick = async () => {
            if (!canChange()) return
            omit.disabled = true
            await exclude(flagged.map(f=>f.index))
            if (dialog.open && !signal.aborted) open(true,true)
          }
          status.append(omit)
        }
        return
      }
      if (signal.aborted || !dialog.open || generation!==selected) return
      const count = plan.packets.length
      const tokens = plan.packets.reduce((sum,p)=>sum+p.tokens,0)
      const cost = estimate(tokens,count)
      plan.cost = dollars(cost)
      status.textContent = ''
      run.hidden = false
      if (retryPacket) run.textContent = tr('Resend only request ','この回だけ再送 ')+ '#'+plan.packets[0].index
      const metrics = node('dl','')
      for (const [label,value] of [[tr('Estimated total (USD)','概算合計（米ドル）'),plan.cost],[tr('Requests','送信回数'),number(count)],[tr('Records','対象資料'),number(plan.count)]]) {
        const cell = node('div','')
        cell.append(node('dt',label),node('dd',value))
        metrics.append(cell)
      }
      const pricing = node('details','')
      pricing.append(node('summary',tr('How we estimate the cost','概算料金の内訳')),
        node('p',tr('Estimated input tokens','推定入力トークン数')+' · '+number(tokens)+' / '+tr('Batch limit','1回の上限')+' · '+plan.limit/1e6+' MB'),
        node('p',tr('$0.10 per million input tokens and $0.50 per million output tokens, assuming '+number(outputBudget)+' output tokens per request.','100万トークンあたり入力0.10米ドル、出力0.50米ドル、1回の出力'+number(outputBudget)+'トークンで試算。')))
      $('liveCost').classList.add('estimate')
      const note = node('p',tr('Actual charges may vary.','実際の料金は変動します。'))
      $('liveCost').replaceChildren(metrics,note,pricing)
      if (count>1) {
        trial.hidden = false
        $('keepGoingRow').hidden = false
        trial.textContent = tr('Send just the first request','最初の1回だけ送信')+' · ~'+dollars(estimate(plan.packets[0].tokens,1))
        run.textContent = tr('Send to SubQ · '+count+' requests','SubQへ'+count+'回に分けて送信')
        note.prepend(tr('Each request is analyzed separately. ','分割した資料は送信ごとに個別に分析します。'))
        if (plan.packets.some(p=>p.only)) pricing.append(node('p',tr('A request with one file includes an excerpt from another selected file.','資料が1件だけの回には、選択した別の資料の抜粋も含めます。')))
      }
      const review = $('liveSources')
      review.hidden = false
      review.firstChild.textContent = tr('Review sources','送信する資料を確認')+' · '+plan.count.toLocaleString()
      if (plan.omitted.length) review.firstChild.append(' · '+number(plan.omitted.length)+tr(' empty omitted','件の空の資料を除外'))
      for (const packet of plan.packets) {
        const details = node('details','')
        const summary = node('summary',tr('Request ','送信 ')+packet.index+' · '+number(packet.tokens)+tr(' estimated tokens',' 推定トークン')+' · ~'+dollars(estimate(packet.tokens,1)))
        details.append(summary)
        details.ontoggle = async () => {
          details.replaceChildren(summary)
          if (!details.open) return
          const {sources} = JSON.parse(await packet.snapshot.text())
          if (!details.open || !details.isConnected) return
          let offset = 0
          function moreSources() {
            for (const {id,text} of sources.slice(offset,offset+30)) {
              details.append(node('b',id+' · '+items[id-1].name),node('blockquote',text))
            }
            offset += 30
            if (offset < sources.length) {
              const more = node('button',tr('Show more','さらに表示'))
              more.onclick = () => { more.remove(); moreSources() }
              details.append(more)
            }
          }
          moreSources()
        }
        review.append(details)
      }
      key.oninput()
    }
    trial.onclick = run.onclick = async event => {
      if (run.disabled || busy || !dialog.open || signal.aborted || (own && generation!==selected)) return
      busy = true
      syncGuard()
      run.disabled = true
      const credential = key.value.trim()
      key.value = ''
      $('liveReview').hidden = true
      const packets = own ? plan.packets : [null]
      const single = event.currentTarget === trial
      let stop = false, completed = continuation?.completed || 0
      const total = continuation?.total || packets.length
      const queue = continuation || {unsent:packets,failed:[],completed:0}
      const successful = new Set()
      const proceed = own && !single && packets.length>1 && $('keepGoing').checked
      let skipped = 0, waitMessage = ''
      let retries = own && $('retryLimit').checked ? 2 : 0
      const combined = continuation?.combined || {findings:[]}
      const context = continuation?.context || $('liveQuestion').textContent
      workspaceRun = own
      let timer, attempted = 0, phase, reason, current = packets[0]?.index
      if (own) {
        dialog.close()
        $('workResults').replaceChildren()
        if (!continuation) diagnostics.replaceChildren()
        pending = undefined
        workspaceResult = undefined
        const approved = single ? packets.slice(0,1) : packets
        const included = new Set(approved.flatMap(packet=>packet.ids))
        lock(true,included)
        appendFindings($('workResults'),combined.findings,items)
        $('overall').max = total
        $('runContext').textContent = context
        updateMeter = () => {
          $('overall').value = completed
          $('stage').textContent = (waitMessage ? tr('Waiting for capacity','利用枠を待機中') : phase==='receiving' ? tr('Receiving response','応答を受信中') : tr('Analyzing request','分析中'))+' '+current+' / '+total
          $('progressCount').textContent = number(completed)+tr(' completed','回完了')+' · '+tr('Findings ','発見 ')+number(combined.findings.length)+(skipped ? ' · '+skipped+tr(' skipped',' 回除外') : '')
          $('runEstimate').textContent = number(included.size)+tr(' records','件')+' · '+tr('Estimated cost ','概算 ')+(single ? dollars(estimate(packets[0].tokens,1)) : plan.cost)
          $('workNote').textContent = waitMessage || (stop || single ? tr('Stopping after this request. Keep this tab open.','この回で停止します。タブは開いたままにしてください。') : tr('Keep this tab open. We check quotes against the original text.','タブを開いたままお待ちください。引用を原文と照合します。'))
          $('stopLive').hidden = stop || (!waitMessage && (single || packets.length===1 || attempted>=packets.length))
          $('stopLive').textContent = waitMessage ? tr('Cancel wait','待機を中止') : tr('Stop after this request','この回で停止')
        }
        updateMeter()
        $('stopLive').onclick = () => { stop = true; updateMeter() }
        const started = performance.now()
        const tick = () => {
          const seconds = Math.floor((performance.now()-started)/1000)
          $('elapsed').textContent = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
        }
        tick()
        timer = setInterval(tick,1000)
      } else {
        inviteStatus = status.textContent = tr('Savant is comparing the records. You can close this panel while it runs.','Savantが資料を比較しています。実行中にこの画面を閉じても処理は続きます。')
      }
      $('lastLive').hidden = false
      saved = undefined
      refresh()
      try {
        for (let i=0; i<packets.length;) {
          const packet = packets[i]
          if (stop || (single && i)) break
          phase = 'preparing'
          reason = undefined
          let entry, slot, reported, rejected = false
          const body = own ? plan.template : jury ? {sample:'jury'} : {code:credential}
          if (jury) {
            spent = true
            try { localStorage.setItem(juryReceipt,'used') } catch {}
          }
          if (own) {
            body.messages[1].content = await packet.snapshot.text()
            if (stop) break
            if (settings.question.includes(credential) || body.messages[1].content.includes(JSON.stringify(credential).slice(1,-1))) {
              reason = tr('Remove the API key from the question or source text. This request was not sent.','問いや資料からAPIキーを除いてください。この回は送信していません。')
              throw Error('secret')
            }
            current = packet.index
            const deadline = Date.now()+600000
            while (!stop) {
              if (Date.now()>=deadline) {
                reason = tr('Still waiting for capacity. No further request was sent.','利用枠の待機時間を超えました。追加の送信はありません。')
                throw Error('capacity')
              }
              try { slot = await capacity.take(packet.tokens,600000) }
              catch {
                reason = tr('Cannot reserve capacity. Allow site storage and try again.','利用枠を確保できません。このサイトのデータ保存を許可してください。')
                throw Error('capacity')
              }
              if (slot.id) break
              const seconds = Math.ceil((slot.reason==='minute' ? 60000-Date.now()%60000 : slot.wait)/1000)
              waitMessage = slot.reason==='cooldown' || slot.reason==='minute'
                ? tr('Waiting for SubQ capacity. Checking again in '+seconds+'s.','SubQの利用枠を'+seconds+'秒後に再確認します。')
                : tr('Waiting for other requests in this browser to finish.','このブラウザで送信中の処理が完了するまで待っています。')
              updateMeter()
              await new Promise(resolve=>setTimeout(resolve,Math.min(slot.wait,1000)))
            }
            waitMessage = ''
            if (stop) {
              if (slot?.id) await capacity.finish(slot.id,packet.tokens,null,true)
              break
            }
            entry = node('li','')
            diagnostics.append(entry)
          }
          const started = performance.now()
          const startedAt = new Date().toLocaleTimeString()
          let http, transport, usageLine
          const log = outcome => {
            if (!entry) return
            entry.textContent = [startedAt,'#'+current,http,transport,outcome,usageLine,Math.round((performance.now()-started)/1000)+'s'].filter(Boolean).join(' · ')
          }
          phase = 'network'
          attempted = i+1
          stats.runs++
          log('sending')
          updateMeter?.()
          refresh()
          try {
            const reply = await fetch(own ? 'https://api.subq.ai/v1/chat/completions' : '/api/live',{
              method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
              headers:{'Content-Type':'application/json',...(own ? {Authorization:'Bearer '+credential} : {})},
              body:JSON.stringify(body),signal:AbortSignal.timeout(own ? 600000 : 120000),
            })
            http = 'HTTP '+reply.status
            if (!reply.ok) {
              phase = 'http'
              if (own && reply.status===429) {
                rejected = true
                const code = (await reply.json().catch(()=>null))?.error?.code
                const limited = !code || ['rate_limit_exceeded','model_rejected_request'].includes(code)
                if (limited) {
                  const wait = Math.max(60000,retryAfterMs(reply.headers.get('retry-after')))
                  const seconds = Math.ceil(wait/1000)
                  packet.issue = tr('SubQ rate limit. Wait at least '+seconds+' seconds after the rejection.','SubQの利用上限です。拒否されてから'+seconds+'秒以上お待ちください。')+' ('+http+')'
                  await capacity.pause(wait)
                  if (retries>0 && !stop && wait<600000) {
                    retries--
                    log('rate-limit · retry approved')
                    continue
                  }
                  reason = packet.issue
                } else {
                  reason = (code==='insufficient_credits' ? tr('Check your SubQ balance.','SubQの残高をご確認ください。') :
                    tr('SubQ rejected the request. Check your account and request size.','SubQがリクエストを拒否しました。アカウントと送信量をご確認ください。'))+' ('+http+')'
                }
                throw Error('http')
              }
              reason = jury && [409,410].includes(reply.status) ? tr('The live sample is fully booked or closed. Open the saved study below.','ライブ体験の受付は終了しました。下の保存済みデモをご覧ください。') :
                !jury && !own && [400,403,409].includes(reply.status) ? tr('Invalid or already used invite code.','招待コードを確認してください。使用済みのコードは使えません。') :
                own && [401,403].includes(reply.status) ? tr('SubQ rejected the key. Check your account access.','キーが拒否されました。SubQの利用権限をご確認ください。') :
                reply.status===429 ? tr('Rate limit reached. Wait before starting another run.','利用上限に達しました。時間を置いてください。') :
                reply.status===413 ? tr('Request too large. Use the smaller context budget.','送信容量を超えました。1回の上限を小さくしてください。') :
                tr('Request failed. Check service availability.','リクエストに失敗しました。サービスの稼働状況をご確認ください。')
              reason += ' ('+http+')'
              throw Error('http')
            }
            phase = 'receiving'
            updateMeter?.()
            let json
            if (own && reply.headers.get('content-type')?.toLowerCase().includes('text/event-stream')) {
              transport = 'SSE'
              log('receiving')
              // An early return at [DONE] otherwise shows a cancelled HTTP request in WebKit.
              const stream = reply.body
              const body = stream.values?.({preventCancel:true}) || streamChunks(stream)
              try { json = await readSavantStream({body}) }
              catch (error) {
                await stream.cancel().catch(()=>{})
                throw error
              }
            } else {
              transport = 'JSON'
              const raw = await reply.text()
              if (!raw.trim()) throw Error('empty')
              try { json = JSON.parse(raw) } catch { throw Error('format') }
            }
            const input = own ? json?.usage?.prompt_tokens : json?.input
            const output = own ? json?.usage?.completion_tokens : json?.output
            if ([input,output].every(n=>Number.isSafeInteger(n) && n>=0)) {
              reported = {prompt_tokens:input,completion_tokens:output}
              if (own) usageLine = 'in '+number(input)+' / out '+number(output)+' of '+number(body.max_tokens)
              stats.reports++
              stats.input += input
              stats.output += output
              combined.input = (combined.input||0)+input
              combined.output = (combined.output||0)+output
            }
            phase = 'checking'
            const data = own ? readLive(json,body,settings.field) : json
            if (own && generation !== selected) return
            if (own && data.findings.length) {
              const texts = new Map(JSON.parse(body.messages[1].content).sources.map(s=>[s.id,s.text]))
              for (const f of data.findings) {
                if (total>1) f.batch = current+' / '+total
                for (const ref of f.evidence) {
                  const text = texts.get(ref.id), at = text.indexOf(ref.quote)
                  ref.source = {name:items[ref.id-1].name,text:Array.from(text.slice(Math.max(0,at-220),at+ref.quote.length+220)).join('')}
                }
              }
            }
            combined.findings.push(...data.findings)
            i++
            successful.add(packet)
            completed++
            saved = {data:combined,items,own,context,completed,total}
            log(data.findings.length ? 'ok' : 'no-findings')
            status.textContent = ''
            if (own) appendFindings($('workResults'),data.findings,items)
            else render(saved)
            refresh()
          } catch (error) {
            const detail = error.message?.startsWith('verification:') ? error.message.slice(13) : ''
            const code = detail ? 'verification' : error.name==='TimeoutError' ? 'timeout' :
              ['declined','length','incomplete','empty','format','verification'].includes(error.message) ? error.message : phase
            const checks = {
              source:tr('A cited ID was not in this request.','引用された資料番号が今回の送信分にありません。'),
              insufficient:tr('The finding had fewer than two citations.','引用が2件未満でした。'),
              chain:tr('The chain did not cite 3–7 records.','引用した資料が3〜7件の範囲外でした。'),
              duplicate:tr('The same record was cited more than once.','同じ資料を重複して引用しています。'),
              short:tr('A quote was too short to verify.','引用が短すぎて確認できませんでした。'),
              ambiguous:tr('A quote occurs more than once in its source.','同じ引用文が資料内の複数箇所にありました。'),
              quote:tr('A quote did not match its cited source.','引用文が指定された資料の原文と一致しませんでした。'),
              shape:tr('The response did not follow the required finding format.','回答が指定の形式を満たしませんでした。'),
            }
            const check = Object.hasOwn(checks,detail) ? checks[detail] : ''
            log(check ? 'verification · '+detail : code)
            const issues = {
              network:tr('The browser could not reach SubQ. Check your connection.','SubQへの接続を確認できませんでした。通信環境をご確認ください。'),
              timeout:tr('The response timed out. Try a smaller selection.','応答が時間内に届きませんでした。資料を絞ってください。'),
              receiving:tr('The response ended unexpectedly.','応答が途中で途切れました。'),
              empty:tr('SubQ returned no answer.','SubQから回答が返りませんでした。'),
              declined:tr('Savant declined this request. Review the selected records.','Savantが回答を辞退しました。選択した資料をご確認ください。'),
              length:tr('The answer hit the output limit. No partial answer was used.','回答が出力上限に達しました。途中で切れた回答は使用していません。'),
              incomplete:tr('SubQ did not confirm a complete answer.','SubQの回答が完了していません。'),
              format:tr('The response was not valid findings JSON.','回答のデータ形式を読み取れませんでした。'),
              verification:tr('The finding or its citations failed the source checks. No unverified claims are shown.','回答の形式または引用を原文と照合できませんでした。未確認の結果は表示しません。'),
            }
            reason ||= check || issues[code] || tr('Could not process this response.','応答を処理できませんでした。')
            if (own) packet.issue = reason
            if (proceed && (code==='verification' || code==='length') && !stop) {
              i++
              skipped++
              continue
            }
            throw error
          } finally {
            if (slot?.id) await capacity.finish(slot.id,packet.tokens,reported,rejected)
          }
        }
      } catch {
        status.textContent = reason || tr('Could not prepare the request.','送信データを準備できませんでした。')
        if (!own) inviteStatus = status.textContent
        if (own && phase!=='preparing') status.textContent = ''
      } finally {
        busy = false
        if (own) {
          clearInterval(timer)
          updateMeter = undefined
          plan.template.messages[1].content = ''
          $('stopLive').hidden = true
          $('stopLive').onclick = null
          const {unsent,failed} = remainingLive(queue,packets,attempted,successful)
          if ((unsent.length || failed.length) && selected===generation) {
            pending = {settings,context,completed,total,combined,unsent,failed,template:plan.template,limit:plan.limit}
          }
          workspaceResult = saved = {data:combined,items,own,context,completed,total,issue:status.textContent}
          render(saved)
          lock(false)
          $('workResults').scrollIntoView({block:'start'})
        }
        syncGuard()
        notify(own,own ? !!pending?.failed.length || !!status.textContent : !saved)
        refresh()
        dialog.scrollTop = 0
      }
    }
  }
  $('juryTour').onclick = () => location.assign('/demo#tour')
  $('tryLive').onclick = () => open(false)
  $('ownKey').onclick = () => open(true)
  $('lastLive').onclick = () => {
    if (workspaceRun) {
      showWork()
      const target = busy ? $('workMeter') : $('workResults')
      target.scrollIntoView({block:'start'})
      return
    }
    $('juryTour').hidden = !juryLink || workspaceRun
    $('liveTitle').textContent = tr('Live analysis','ライブ分析')
    $('liveReview').hidden = true
    results.replaceChildren()
    status.textContent = saved ? '' : inviteStatus
    if (saved) render(saved)
    dialog.showModal()
  }
  $('closeLive').onclick = () => dialog.close()
  dialog.onclose = () => {
    check?.abort()
    key.value = ''
    key.oninput = null
    trial.onclick = run.onclick = null
    $('liveSources').replaceChildren()
    results.replaceChildren()
  }
  function canChange() {
    return !pending || confirm(tr('Changing sources clears these results and the remaining requests. Save any findings first. Change sources?', '資料を変更すると結果と再開用のデータが消えます。必要な結果は先に保存してください。資料を変更しますか？'))
  }
  return {usage,canChange,async updateSources() {
    if (!dialog.open || busy || $('liveReview').hidden) return
    await open(true,true)
    if (!key.value) key.focus({preventScroll:true})
  },clear() {
    generation++
    pending = undefined
    syncGuard()
    workspaceResult = undefined
    diagnostics.replaceChildren()
    $('workResults').replaceChildren()
    if (workspaceRun) {
      workspaceRun = false
      saved = undefined
      $('lastLive').hidden = true
    }
  }}
}

export function browserSource() {
  return `const outputBudget=${outputBudget},maxBytes=${maxBytes},contextBytes=${contextBytes},safeBytes=${safeBytes}
const size=${size},newlines=${newlines}
${batches}
${discoveryLimit}
${tokenCount}
${estimateTokens}
${prepareLive}
const baseRequest=${JSON.stringify(baseRequest)}
const examples=${JSON.stringify(examples)}
const sampleQuestion=${JSON.stringify(sampleQuestion)}
${liveBody}
const fixed=liveBody(examples,sampleQuestion,'Business Discovery','English')
${checkedFindings}
${spacingMatch}
${readLive}
${streamChunks}
${readSavantStream}
${remainingLive}
${quickPoolSource()}
${retryAfterMs}
${installLive}`
}

export const liveDialog = `<dialog id="liveDialog" translate="no" aria-labelledby="liveTitle">
  <div class="row"><h2 id="liveTitle" tabindex="-1" autofocus></h2><button id="closeLive"></button></div>
  <div id="liveReview" class="archiveStack">
    <label id="credentialField"><span id="liveLabel"></span>
      <input type="password" id="liveKey" aria-describedby="keyHint" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="none">
      <small class="warn" id="keyHint" hidden></small>
    </label>
    <strong id="liveQuestion"></strong>
    <p id="liveCopy"></p>
    <div class="sourceActions">
      <button id="pickLive" type="button" aria-haspopup="dialog" aria-controls="sourceDialog" hidden></button>
      <button id="editWorkspace" type="button" hidden></button>
    </div>
    <div id="liveCost"></div>
    <details id="liveSources"></details>
    <label id="retryLimitRow" class="liveOption" hidden><input type="checkbox" id="retryLimit"><span id="retryLimitLabel"></span></label>
    <label id="keepGoingRow" class="liveOption" hidden><input type="checkbox" id="keepGoing"><span id="keepGoingLabel"></span></label>
    <label class="liveOption"><input type="checkbox" id="alerts"><span id="alertLabel"></span></label>
    <small role="status" id="alertInfo"></small>
    <button id="sendLive" class="primary" disabled></button>
    <button id="sendFirst" hidden disabled></button>
  </div>
  <div id="liveStatus" role="status"></div>
  <div id="liveResults" class="archiveStack" aria-live="polite"></div>
  <button id="juryTour" type="button" hidden></button>
</dialog>`
