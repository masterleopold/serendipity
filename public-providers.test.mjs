import { createHash, randomBytes } from 'node:crypto'
import { test, expect } from 'bun:test'
import { providerRequest, relayPayload } from './public-providers.mjs'
import { providerSource } from './public-provider-build.mjs'
import { research } from './research-server.mjs'

const relay = (await import('data:text/javascript;base64,' +
  Buffer.from(providerSource()).toString('base64'))).default
const headers = {origin: 'https://serendipity.modelina.ai', 'content-type': 'application/json'}
const keys = {
  relayApproved: true, EPO_KEY: 'key', EPO_SECRET: 'secret', JPO_ACCESS_TOKEN: 'jp',
  USPTO_API_KEY: 'us', PARALLAX_CUSTOMER_ID: 'buyer', PARALLAX_BUYER_TOKEN: 'token',
}
const body = {provider: 'USPTO', query: '12345678', approved: true, notes: 'private'}
const fto = {title: 'example', requestId: 'abc', inventionText: 'description'.repeat(6), confirm: true}

async function invoke(payload, send, changes, handler = relay) {
  const original = globalThis.fetch
  const response = {
    setHeader(name, value) { this[name] = value },
    status(code) { this.code = code; return this },
    json(result) { this.result = result },
  }
  try {
    globalThis.fetch = send
    await handler({method: 'POST', headers, body: payload, ...changes}, response)
  } finally {
    globalThis.fetch = original
  }
  expect(response['Cache-Control']).toBe('private, no-store')
  return response
}

test('browser sends only necessary fields to the selected service', async () => {
  const send = async (url, options) => {
    expect(url).toBe('/api/providers')
    expect(options.redirect).toBe('error')
    expect(JSON.parse(options.body)).toEqual({
      path: '/research', body: {provider: 'USPTO', query: '12345678', approved: true},
      keys: {relayApproved: true, USPTO_API_KEY: 'us'},
    })
    return Response.json({history: []})
  }
  expect(await providerRequest('/research', body, keys, research, send)).toEqual({history: []})
  expect(() => relayPayload('/research', body, {...keys, relayApproved: false})).toThrow()
  expect(() => relayPayload('/fto', {...fto, confirm: false}, keys)).toThrow()
  expect(() => relayPayload('/fto', {...fto, title: 'api_key=value'}, keys)).toThrow()
  expect(() => relayPayload('/fto', {...fto, runId: {}}, keys)).toThrow()
  expect(relayPayload('/fto', {...fto, runId: 'status'}, keys).body).toEqual({runId: 'status'})
})

test('OpenAlex and the public HGNC object use direct CORS requests', async () => {
  const urls = []
  const send = async (url, options) => {
    expect(options.credentials).toBe('omit')
    expect(options.cache).toBe('no-store')
    urls.push(String(url))
    return urls.length === 1 ? Response.json({results: []}) : new Response('data')
  }
  await providerRequest('/research', {...body, provider: 'OpenAlex'},
    {OPENALEX_API_KEY: 'sample'}, research, send)
  await providerRequest('/research', {...body, provider: 'HGNC', query: 'complete'}, {}, research, send)
  expect(urls[0]).toBe('https://api.openalex.org/works?search=12345678&per_page=10&api_key=sample')
  expect(urls[1]).toContain('https://storage.googleapis.com/storage/v1/b/public-download-files/o/')
})

test('relay rejects unrelated origins, providers, missing credentials or consent before network use', async () => {
  const payload = {path: '/research', body, keys}
  let calls = 0
  const send = () => { calls++ }
  for (const changes of [{method: 'GET'}, {headers: {...headers, origin: 'https://example.org'}}, {headers: {}}])
    expect((await invoke(payload, send, changes)).code).toBeGreaterThanOrEqual(400)
  for (const changes of [
    {path: 'https://example.org'}, {body: {...body, approved: false}},
    {keys: {relayApproved: true}}, {keys: {...keys, relayApproved: false}},
    {path: '/fto', body: {...fto, confirm: false}},
    ...['OpenAlex', 'SubQ', 'Savant planner', 'https://example.org'].map(provider => ({body: {...body, provider}})),
  ]) expect((await invoke({...payload, ...changes}, send)).code).toBe(400)
  expect(calls).toBe(0)
})

test('patent APIs reuse local parsers without credential or session sharing', async () => {
  const calls = []
  const send = async (url, options) => {
    calls.push([url, options.headers])
    if (url.endsWith('token')) return Response.json({access_token: 'granted'})
    if (url.includes('ops.epo.org')) return new Response('<record/>')
    return Response.json({events: []})
  }
  for (const [provider, query] of [
    ['USPTO', '12345678'], ['EPO family', 'EP1234567'], ['JPO', '1234567890'], ['JPO', '1234567890'],
  ]) {
    const response = await invoke({path: '/research', body: {...body, provider, query},
      keys: {...keys, JPO_ACCESS_TOKEN: undefined, JPO_USERNAME: 'user', JPO_PASSWORD: 'pass'}}, send)
    expect(response.code).toBe(200)
    expect(response.result).toEqual(provider.startsWith('EPO') ? {xml: '<record/>'} : {history: {events: []}})
  }
  expect(calls[0][1]).toEqual({'X-API-KEY': 'us'})
  expect(calls[2][1].Authorization).toBe('Bearer granted')
  expect(calls.filter(([url]) => url.endsWith('/auth/token'))).toHaveLength(2)
})

test('Parallax start and status use fixed operations and suppress upstream error data', async () => {
  const calls = []
  const send = async (url, options) => {
    calls.push([url, JSON.parse(options.body).params])
    return Response.json({result: {content: [{text: '{"runId":"id"}'}]}})
  }
  for (const data of [fto, {runId: 'id'}]) {
    const response = await invoke({path: '/fto', body: data, keys}, send)
    expect(response.result).toEqual({runId: 'id'})
  }
  expect(calls[0][0]).toBe('https://parallax.modelina.ai/api/mcp/fto')
  expect(calls[0][1].name).toBe('start_fto_analysis')
  expect(calls[1][1]).toEqual({name: 'get_fto_analysis', arguments: {runId: 'id'}})
  const error = await invoke({path: '/fto', body: fto, keys}, () => { throw Error('sensitive') })
  expect(error.code).toBe(502)
  expect(error.result.error).not.toContain('sensitive')
})

// Use an isolated module so these cases cannot read or mutate real credentials.
async function organizationRelay(env) {
  const source = providerSource().replace('process.env', JSON.stringify(env))
  return (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))).default
}
const digest = code => createHash('sha256').update(code).digest('hex')
const patentCode = randomBytes(32).toString('hex')
const parallaxCode = randomBytes(32).toString('base64url')
const server = {
  PATENT_ACCESS_SHA256: digest(patentCode), PARALLAX_ACCESS_SHA256: digest(parallaxCode),
  USPTO_API_KEY: 'server-only-uspto', PARALLAX_CUSTOMER_ID: 'server-only-buyer',
  PARALLAX_BUYER_TOKEN: 'server-only-token',
}
const organizationKeys = accessCode => ({organization: true, relayApproved: true, accessCode})

test('organization access is opt-in, isolated by scope and fails closed', async () => {
  const request = {path: '/research', body, keys: organizationKeys(patentCode)}
  let calls = 0
  const send = () => { calls++ }
  for (const env of [
    {}, {USPTO_API_KEY: 'server-only-uspto'},
    {...server, PATENT_ACCESS_SHA256: 'malformed'},
    {...server, USPTO_API_KEY: undefined}, {...server, USPTO_API_KEY: patentCode},
  ]) expect((await invoke(request, send, {}, await organizationRelay(env))).code).toBe(403)
  const handler = await organizationRelay(server)
  for (const change of [
    {keys: {relayApproved: true}},
    {keys: {relayApproved: true, accessCode: patentCode}},
    {keys: {...request.keys, relayApproved: false}},
    {keys: {...request.keys, USPTO_API_KEY: 'mixed'}},
    {keys: organizationKeys('short')}, {keys: organizationKeys(parallaxCode)},
    {body: {...body, approved: false}}, {body: {...body, query: patentCode}},
    {path: '/fto', body: fto},
    {path: '/fto', body: {runId: 'abc'}},
    {path: '/fto', body: {...fto, confirm: false}, keys: organizationKeys(parallaxCode)},
    {path: '/fto', body: {...fto, runId: 'abc'}, keys: organizationKeys(parallaxCode)},
  ]) expect((await invoke({...request, ...change}, send, {}, handler)).code).toBeGreaterThanOrEqual(400)
  expect(calls).toBe(0)
})

test('only scoped organization credentials reach providers, no secrets return to the browser', async () => {
  const handler = await organizationRelay(server)
  const calls = []
  const send = async (url, options) => {
    calls.push(options)
    if (url.includes('uspto')) return Response.json({events: []})
    return Response.json({result: {content: [{text: '{"runId":"abc"}'}]}})
  }
  const request = {path: '/research', body, keys: organizationKeys(patentCode)}
  for (const payload of [request, {...request, keys},
    ...[fto, {runId: 'abc'}].map(body => ({path: '/fto', body, keys: organizationKeys(parallaxCode)})),
  ]) {
    const res = await invoke(payload, send, {}, handler)
    expect(res.code).toBe(200)
    for (const secret of [patentCode, parallaxCode, ...Object.values(server)]) {
      expect(JSON.stringify(res.result)).not.toContain(secret)
      expect(providerSource()).not.toContain(secret)
    }
  }
  expect(calls[0].headers).toEqual({'X-API-KEY': server.USPTO_API_KEY})
  expect(calls[1].headers).toEqual({'X-API-KEY': keys.USPTO_API_KEY})
  expect(calls[2].headers['x-parallax-buyer-token']).toBe(server.PARALLAX_BUYER_TOKEN)
  expect(JSON.parse(calls[2].body).params.name).toBe('start_fto_analysis')
  expect(JSON.parse(calls[3].body).params).toEqual({name: 'get_fto_analysis', arguments: {runId: 'abc'}})
  for (const secret of [patentCode, parallaxCode, digest(patentCode), digest(parallaxCode)])
    expect(JSON.stringify(calls)).not.toContain(secret)
  const leaked = await invoke(request, () => Response.json({key: server.USPTO_API_KEY}), {}, handler)
  expect(leaked.code).toBe(502)
  expect(JSON.stringify(leaked.result)).not.toContain(server.USPTO_API_KEY)
})

test('provider errors distinguish unknown runs and rate limits without returning service text', async () => {
  const missing = await invoke({path:'/fto', body:{runId:'id'}, keys}, async () =>
    Response.json({result:{isError:true,content:[{text:'not_found: no such run for this customer'}]}}))
  expect(missing.code).toBe(404)
  const limited = await invoke({path:'/research', body, keys}, async () => new Response('private', {status:429}))
  expect(limited.code).toBe(429)
  expect(limited.result.error).not.toContain('private')
})
