import {mountProviders} from './public-providers.mjs'

const byId = id => document.getElementById(id)
const tr = (en,ja) => document.documentElement.lang==='ja' ? ja : en
const credential = byId('personalKey')
const providers = mountProviders(byId('providerKeys'))
const active = new Set()
let worker, service, prompt

function labels() {
  if (!credential.isConnected) return
  byId('openArchive').textContent = tr('Archive · RIS, Zotero & history','アーカイブ · RIS・Zotero・履歴')
  byId('keyTitle').textContent = tr('SubQ API key','SubQのAPIキー')
  byId('keyInfo').textContent = tr('For live analysis only. Your key stays in this tab and goes directly to SubQ.','ライブ分析でのみ使用します。キーはこのタブで保持し、SubQに直接送信します。')
  byId('clearPersonalKey').textContent = tr('Clear key','キーを消去')
  byId('moreTitle').textContent = tr('More tools & examples','ツールとその他の実例')
  byId('startWorkspace').textContent = tr('Open workspace','ワークスペースを開く')
  byId('hostedReports').textContent = tr('Open saved results','保存した結果を開く')
  byId('hostedInvite').textContent = tr('Try Live · Invite code','ライブ体験 · 招待コード')
  byId('hostedHome').textContent = tr('Home','ホーム')
  byId('guidedLink').textContent = tr('Guided example','ガイド付きの例')
  byId('usageCoverage').textContent = tr('Includes quick and full workspaces on this site in this browser. Other browsers and apps may also use your quota.','このサイトの簡易版と全機能版で予約済みの枠を含みます。他のブラウザやアプリの使用量は含みません。')
  byId('allBenchmarks').textContent = tr('Benchmarks','ベンチマーク')
  byId('retainInfo').textContent = tr('Requires browser saving. A browser worker can finish the current request and keep its result on this device for up to 4 hours. Browser shutdown or suspension can interrupt it. Reopen the same files and check saved progress.','ブラウザ保存が必要です。実行中の送信はブラウザが処理を続け、結果をこの端末で最大4時間利用できます。ブラウザの終了や休止で中断することがあります。同じ資料を開いて保存済みの進捗を確認してください。')
}
labels()
new MutationObserver(labels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
byId('clearPersonalKey').onclick = () => { credential.value=''; credential.focus() }
window.addEventListener('pagehide',()=>{
  credential.value = ''
  for (const input of document.querySelectorAll('#requestedKey, #providerKeys input[type=password]')) input.value = ''
  for (const input of document.querySelectorAll('#approve, #consent, #providerKeys input[type=checkbox]')) input.checked = false
})
const valid = value => /^\S{12,512}$/.test(value)
export function requestKey() {
  if (valid(credential.value.trim())) return credential.value.trim()
  if (prompt) return prompt
  const dialog = byId('keyRequest')
  const field = byId('requestedKey')
  field.value = ''
  byId('keyRequestHeading').textContent = tr('Enter your SubQ key','SubQキーを入力')
  byId('keyRequestText').textContent = tr('Continue the approved request directly with SubQ. Your account may be charged. The key is cleared on reload.','確認した内容をSubQに直接送信します。ご自身のアカウントに料金が発生する場合があります。再読み込み時にキーは消去されます。')
  byId('acceptKey').textContent = tr('Send to SubQ','SubQに送信')
  field.placeholder = tr('Paste your SubQ API key','SubQ APIキーを貼り付け')
  field.setAttribute('aria-label',tr('SubQ API key','SubQ APIキー'))
  byId('cancelKey').textContent = tr('Cancel','キャンセル')
  const feedback = byId('keyFeedback')
  field.oninput = () => {
    const value = field.value.trim()
    const invalid = !valid(value)
    byId('acceptKey').disabled = invalid
    feedback.hidden = !value || !invalid
    field.setAttribute('aria-invalid', String(!feedback.hidden))
    feedback.textContent = feedback.hidden ? '' : tr('Check that you pasted the entire key without spaces.','空白が入っていないか、キー全体を貼り付けたかを確認してください。')
  }
  field.oninput()
  dialog.returnValue = ''
  dialog.showModal()
  prompt = new Promise(resolve=>{
    dialog.onclose = () => {
      const accepted = dialog.returnValue==='ok' && valid(field.value.trim())
      if (accepted) credential.value = field.value.trim()
      field.value=''
      prompt = undefined
      resolve(accepted ? credential.value : '')
    }
  })
  return prompt
}

async function engine(retain) {
  if (retain && navigator.serviceWorker) {
    // No fetch handler or page control. The random recovery secret travels only by MessagePort.
    service ??= navigator.serviceWorker.register('/workspace-engine.js',{scope:'/workspace-recovery/',updateViaCache:'none'}).catch(()=>null)
    const registration = await service
    const sw = registration?.active || registration?.installing || registration?.waiting
    if (sw && sw.state!=='activated' && sw.state!=='redundant') {
      await new Promise(resolve=>{
        const check=()=>{
          if (sw.state==='activated' || sw.state==='redundant') {
            sw.removeEventListener('statechange',check)
            resolve()
          }
        }
        sw.addEventListener('statechange',check)
      })
    }
    if (sw?.state==='activated') return sw
  }
  if (retain) throw Error(tr('Background processing unavailable. Uncheck the close-tab option and keep the tab open.','バックグラウンド処理を利用できません。タブ終了後の処理をオフにして、タブを開いたままにしてください。'))
  if (!worker) {
    worker = new Worker('/workspace-engine.js')
    worker.onerror = () => {
      for (const fail of active) fail()
      worker?.terminate()
      worker = undefined
    }
  }
  return worker
}

// Only this workspace's modules use the adapter. Unknown POSTs must never reach the host.
export async function workspaceFetch(path,init={}) {
  if (init.method!=='POST' && path!=='/capacity') return fetch(path,init)
  const {signal,body} = init
  const params = body && JSON.parse(body)
  const external = path==='/research' || path==='/fto'
  const own = external ? path==='/research' && ['SubQ','Savant planner'].includes(params.provider)
    : !['/capacity','/recover','/discard'].includes(path) && !(path==='/run' && params.demo===true)
  const key = own ? await requestKey() : ''
  if (own && !key) throw Error(tr('No request sent. Enter your SubQ API key to continue.','キー未入力のため送信していません。'))
  const retained = !!params?.recoveryId || path==='/recover' || path==='/discard'
  const target = await engine(retained || (path==='/capacity' && !!service))
  signal?.throwIfAborted()
  const message = {path,body,key,keys:external ? providers.keys(path,params) : {},session:new Headers(init.headers).get('X-Run-Session')}
  return new Promise((resolve,reject)=>{
    const {port1,port2} = new MessageChannel()
    const cleanup = () => {
      signal?.removeEventListener('abort',abort)
      active.delete(fail)
      port1.close()
    }
    const fail = () => {
      cleanup()
      reject(Error(tr('The browser worker stopped. Check saved progress before resending.','処理が中断しました。再送前に保存済みの進捗をご確認ください。')))
    }
    const abort = () => {
      port1.postMessage('abort')
      cleanup()
      reject(signal.reason)
    }
    if (target===worker) active.add(fail)
    signal?.addEventListener('abort',abort,{once:true})
    port1.onmessageerror = fail
    port1.onmessage = ({data}) => {
      cleanup()
      resolve(new Response(data.body,{status:data.status,headers:data.headers}))
    }
    try { target.postMessage(message,[port2]) } catch { fail() }
  })
}

// Keep the optional controls in one place without rebuilding their state on resize.
export function arrangeWorkspace() {
  const tools = byId('workspaceTools')
  const wide = matchMedia('(min-width:62rem)')
  const place = () => {
    const active = tools.contains(document.activeElement) && document.activeElement
    byId(wide.matches ? 'sources' : 'analysis').append(tools)
    if (active) active.focus({preventScroll:true})
  }
  place()
  wide.addEventListener('change',place)
  for (const id of ['externalResearch','priorSearch','contextLab','reconsiderPanel','challengePanel']) {
    tools.append(byId(id))
  }
  const button = byId('goToSources')
  const guide = byId('selectionGuide')
  const run = byId('run')
  const consent = byId('consent')
  const empty = byId('emptySources')
  const selected = byId('selectedCount')
  const selection = byId('selection')
  const edit = byId('editSources')
  const message = byId('guideMessage')
  byId('scope').after(guide,button)
  const showSelection = () => {
    selection.open = true
    selection.querySelector('summary').focus({preventScroll:true})
    selection.scrollIntoView({block:'start'})
  }
  button.onclick = () => byId('upload').click()
  button.setAttribute('aria-haspopup','dialog')
  edit.setAttribute('aria-controls','selection')
  edit.onclick = showSelection
  const render = () => {
    const min = byId('approach').value === 'chains' ? 3 : 2
    const count = Number(selected.dataset.count || 0)
    const hasFiles = empty.hidden
    const missing = count < min
    button.hidden = hasFiles && !missing
    guide.hidden = !hasFiles
    edit.textContent = count.toLocaleString('en') + tr(' selected · Edit','件を選択中 · 変更')
    const warning = hasFiles && missing ? tr('Select at least '+min+' files.',min+'件以上選択してください。') : ''
    if (message.textContent !== warning) message.textContent = warning
    const focused = byId('revisit').value.trim() !== ''
    byId('focusHint').textContent = focused ? tr('One focused hypothesis','仮説を1件に絞って分析') : ''
    byId('focusHint').hidden = !focused || missing
    byId('revisit').placeholder = byId('approach').value==='challenge'
      ? tr('Enter the assumption to challenge','検証したい前提を入力')
      : tr('Leave blank to explore your files','空欄のままでも資料のつながりを探せます')
    button.textContent = tr('Choose '+min+' or more files →','資料を'+min+'件以上選ぶ →')
    byId('toolsTitle').textContent = tr('Tools & connections','ツールと外部連携')
    byId('accountTitle').textContent = tr('API keys & external services','APIキーと外部サービス')

    if (!byId('options').hidden && !byId('options').classList.contains('running')) {
      const label = missing ? tr('Review file selection','資料の選択を確認') : tr('Review time & cost →','時間と費用を確認 →')
      run.translate = false
      if (run.textContent !== label) run.textContent = label
    }
  }
  for (const el of [edit,message,button,byId('toolsTitle')]) el.translate = false
  const observer = new MutationObserver(render)
  observer.observe(selected,{attributes:true,attributeFilter:['data-count']})
  observer.observe(byId('count'),{attributes:true,attributeFilter:['disabled']})
  observer.observe(empty,{attributes:true,attributeFilter:['hidden']})
  observer.observe(byId('options'),{attributes:true,attributeFilter:['hidden','class']})
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
  byId('approach').addEventListener('change',render)
  render()
  run.addEventListener('click', event => {
    if (byId('options').hidden) return
    if (!button.hidden) {
      event.stopImmediatePropagation()
      showSelection()
      return
    }
    if (consent.checked) return
    event.stopImmediatePropagation()
    consent.setCustomValidity(tr('Confirm sharing and possible charges to see the estimate.','見積もりに進むには、資料の共有と課金の可能性を確認してください。'))
    consent.focus()
    consent.reportValidity()
  }, true)
  consent.addEventListener('change',()=>consent.setCustomValidity(''))
}
