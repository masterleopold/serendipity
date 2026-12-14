// Only patent offices and Parallax need a same-origin relay. Keep every
// credential scoped to the selected service, even on the way to the worker.
export function fieldsFor(path, provider) {
  if (path === '/fto') return ['PARALLAX_CUSTOMER_ID', 'PARALLAX_BUYER_TOKEN']
  if (path !== '/research') return []
  switch (provider) {
    case 'EPO':
    case 'EPO CQL':
    case 'EPO claims':
    case 'EPO description':
    case 'EPO family':
      return ['EPO_KEY', 'EPO_SECRET']
    case 'JPO':
      return ['JPO_ACCESS_TOKEN', 'JPO_USERNAME', 'JPO_PASSWORD']
    case 'USPTO':
      return ['USPTO_API_KEY']
    case 'OpenAlex':
    case 'Citing works':
    case 'References':
      return ['OPENALEX_API_KEY']
    default:
      return []
  }
}

export function mountProviders(container) {
  const element = tag => document.createElement(tag)
  const details = element('details')
  const summary = element('summary')
  const description = element('p')
  const consent = element('input')
  const label = element('label')
  const clear = element('button')
  const consentText = document.createTextNode('')
  consent.type = 'checkbox'
  consent.autocomplete = 'off'
  label.append(consent, consentText)
  details.append(summary, description)
  const choice = element('select')
  choice.autocomplete = 'off'
  choice.add(new Option('', 'personal'))
  choice.add(new Option('', 'organization'))
  const choiceLabel = element('label')
  const choiceText = document.createTextNode('')
  choiceLabel.append(choiceText, choice)
  const personal = element('div')
  const organization = element('div')
  const accessNote = element('p')
  organization.append(accessNote)
  const inputs = {}
  const names = {
    OPENALEX_API_KEY: 'OpenAlex API key',
    EPO_KEY: 'EPO OPS consumer key',
    EPO_SECRET: 'EPO OPS consumer secret',
    JPO_ACCESS_TOKEN: 'JPO access token',
    JPO_USERNAME: 'JPO ID',
    JPO_PASSWORD: 'JPO password',
    USPTO_API_KEY: 'USPTO API key',
    PARALLAX_CUSTOMER_ID: 'Parallax customer ID',
    PARALLAX_BUYER_TOKEN: 'Parallax buyer token',
    patentCode: '',
    parallaxCode: '',
  }
  for (const [name, text] of Object.entries(names)) {
    const field = element('label')
    const input = inputs[name] = element('input')
    Object.assign(input, {
      type: 'password', autocomplete: 'off', autocapitalize: 'none',
      spellcheck: false, maxLength: 8192,
    })
    input.oninput = resetApproval
    field.append(text, input)
    if (name === 'OPENALEX_API_KEY') details.append(field)
    else if (name.endsWith('Code')) organization.append(field)
    else personal.append(field)
  }
  details.append(choiceLabel, personal, organization)
  function resetApproval() {
    consent.checked = false
    const paid = document.getElementById('approve')
    if (paid) paid.checked = false
  }
  function changeAccount() {
    resetApproval()
    personal.hidden = choice.value !== 'personal'
    organization.hidden = !personal.hidden
  }
  choice.onchange = changeAccount
  changeAccount()
  function labels() {
    const ja = document.documentElement.lang === 'ja'
    summary.textContent = ja ? '外部サービスの認証情報' : 'External services'
    choiceText.data = ja ? '特許庁とParallaxの接続方法' : 'Patent office and Parallax access'
    choice.options[0].textContent = ja ? '個人の認証情報' : 'Personal credentials'
    choice.options[1].textContent = ja ? '組織のアクセスコード' : 'Organization access code'
    inputs.patentCode.parentNode.firstChild.data = ja ? '特許庁用コード' : 'Patent office code'
    inputs.parallaxCode.parentNode.firstChild.data = ja ? 'Parallax用コード' : 'Parallax code'
    accessNote.textContent = ja
      ? '管理者から受け取ったコードはSerendipityのサーバーで照合します。必要なサービスのコードだけ入力してください。Parallaxの有料依頼は送信時に別途確認します。'
      : 'Enter the code from your administrator for the service you need. Only Serendipity verifies the code. Paid Parallax runs require a separate confirmation.'
    description.textContent = ja
      ? '使うサービスだけ入力してください。JPOはトークンかIDとパスワードのどちらかを使えます。入力内容はこのタブを閉じるか更新すると消えます。OpenAlexのキーは直接送信します。'
      : 'Fill in only the services you use. For JPO, use a token or an ID and password. Values clear on reload or close. Your OpenAlex key goes directly to OpenAlex.'
    consentText.data = ja
      ? 'Serendipityのサーバー経由で特許庁またはParallaxに検索語や依頼内容を送ります。個人アカウントの場合は認証情報も送ることに同意します。'
      : 'Send my query or request through Serendipity to the patent office or Parallax. Include my credentials if I use a personal account.'
    clear.textContent = ja ? '認証情報を消去' : 'Clear credentials'
  }
  labels()
  new MutationObserver(labels).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']})
  clear.type = 'button'
  clear.onclick = () => {
    for (const input of Object.values(inputs)) input.value = ''
    choice.value = 'personal'
    changeAccount()
  }
  details.append(label, clear)
  container.append(details)
  return {
    keys(path, body) {
      const names = fieldsFor(path, body?.provider)
      const keys = {}
      if (!names.length) return keys
      if (names[0] !== 'OPENALEX_API_KEY') {
        if (!consent.checked) return keys
        keys.relayApproved = true
        if (choice.value === 'organization') {
          const code = path === '/fto' ? inputs.parallaxCode : inputs.patentCode
          return {relayApproved: true, organization: true, accessCode: code.value}
        }
      }
      for (const name of names) {
        const value = inputs[name].value
        if (value) keys[name] = value
        if (name === 'JPO_ACCESS_TOKEN' && value) break
      }
      return keys
    },
  }
}

// Run this check on both sides. Never serialize the workspace or forward
// arbitrary fields, even if a caller supplies them alongside a valid request.
export function relayPayload(path, body, keys) {
  const names = fieldsFor(path, body?.provider)
  if (!names.length || names[0] === 'OPENALEX_API_KEY') throw Error('Unsupported service')
  if (keys?.relayApproved !== true) throw Error('Allow relay access in External services.')
  const credentials = {relayApproved: true}
  if ('organization' in keys || 'accessCode' in keys) {
    if (keys.organization !== true || typeof keys.accessCode !== 'string' ||
        !/^[A-Za-z0-9_-]{32,128}$/.test(keys.accessCode) ||
        Object.keys(keys).some(name => !['relayApproved', 'organization', 'accessCode'].includes(name)) ||
        JSON.stringify(body).includes(keys.accessCode))
      throw Error('Check the organization access code in External services.')
    credentials.organization = true
    credentials.accessCode = keys.accessCode
  } else {
    for (const name of names) {
      const value = keys[name]
      if (name === 'JPO_ACCESS_TOKEN' && !value) continue
      if (typeof value !== 'string' || !value.trim() || value.length > 8192 || /[\x00-\x1f\x7f]/.test(value))
        throw Error('Check ' + name + ' in External services.')
      credentials[name] = value
      if (name === 'JPO_ACCESS_TOKEN') break
    }
  }
  const secret = /PRIVATE KEY-----|(?:api[_-]?key|password|secret)\s*[:=]|\bsk-[\w-]{20,}/i
  if (path === '/research') {
    const {provider, query, approved} = body
    if (approved !== true || typeof query !== 'string' || !query.trim() ||
        query.length > 300 || secret.test(query)) throw Error('Check and approve a public query.')
    return {path, body: {provider, query, approved}, keys: credentials}
  }
  const {runId, title, inventionText, requestId, confirm} = body
  const validId = value => typeof value === 'string' && /^[\w.:-]{1,256}$/.test(value)
  if (runId != null) {
    if (!validId(runId) || (credentials.organization && confirm != null)) throw Error('Check the run ID.')
    return {path, body: {runId}, keys: credentials}
  }
  if (confirm !== true || !validId(requestId) || typeof title !== 'string' ||
      !title.trim() || title.length > 300 || typeof inventionText !== 'string' ||
      inventionText.trim().length < 50 || inventionText.length > 50000 ||
      secret.test(title) || secret.test(inventionText))
    throw Error('Review the product description and confirm the paid run.')
  return {path, body: {title, inventionText, requestId, confirm}, keys: credentials}
}

export async function providerRequest(path, body, keys, research, send = fetch) {
  if (path === '/research' && !['EPO_KEY','JPO_ACCESS_TOKEN','USPTO_API_KEY'].includes(fieldsFor(path, body.provider)[0])) {
    const direct = (url, options) => {
      // GCS exposes CORS for this same public object on its JSON media endpoint.
      if (body.provider === 'HGNC')
        url = 'https://storage.googleapis.com/storage/v1/b/public-download-files/o/hgnc%2Ftsv%2Ftsv%2Fhgnc_complete_set.txt?alt=media'
      return send(url, {...options, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'})
    }
    return research(body, direct, {OPENALEX_API_KEY: keys?.OPENALEX_API_KEY})
  }
  const payload = relayPayload(path, body, keys)
  const response = await send('/api/providers', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'same-origin',
    signal: AbortSignal.timeout(120000), body: JSON.stringify(payload),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Service unavailable. Check status before retrying.')
  return result
}
