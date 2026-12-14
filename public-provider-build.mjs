import { readFileSync } from 'node:fs'
import { fieldsFor, relayPayload } from './public-providers.mjs'

// Evaluate only in the deployed function. A missing hash or an incomplete
// credential pair disables organization access for the selected service.
function organizationRequest({path, body, keys}, env) {
  const hash = path === '/fto' ? env.PARALLAX_ACCESS_SHA256 : env.PATENT_ACCESS_SHA256
  if (!/^[a-f0-9]{64}$/i.test(hash) ||
      !timingSafeEqual(createHash('sha256').update(keys.accessCode).digest(), Buffer.from(hash, 'hex')))
    throw Error('Access denied')
  const scoped = {relayApproved: true}
  for (const name of fieldsFor(path, body.provider)) {
    if (env[name] === keys.accessCode) throw Error('Access denied')
    scoped[name] = env[name]
  }
  return relayPayload(path, body, scoped)
}

async function providers(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  const reject = (code, error) => res.status(code).json({error})
  if (req.method !== 'POST') return reject(405, 'POST required')
  if (req.headers.origin !== 'https://serendipity.modelina.ai' ||
      !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''))
    return reject(403, 'Invalid origin or content type')
  let request
  try {
    const {path, body, keys} = req.body
    request = relayPayload(path, body, keys)
  } catch {
    return reject(400, 'Invalid request or missing approval')
  }
  if (request.keys.organization) {
    try {
      request = organizationRequest(request, process.env)
    } catch {
      return reject(403, 'Organization access unavailable. Check the code or contact your administrator.')
    }
  }
  try {
    const {path, body, keys} = request
    const data = path === '/fto'
      ? await fto(body, fetch, {
          customerLocalId: keys.PARALLAX_CUSTOMER_ID,
          buyerToken: keys.PARALLAX_BUYER_TOKEN,
        })
      : await research(body, fetch, keys)
    if (req.body.keys.organization) {
      const serialized = JSON.stringify(data)
      for (const name of fieldsFor(path, body.provider))
        if (keys[name] && serialized.includes(JSON.stringify(keys[name]).slice(1, -1)))
          throw Error('Unexpected credential in service response')
    }
    return res.status(200).json(data)
  } catch (error) {
    // A parser or HTTP client may include sensitive response fragments in errors.
    if (error.message === 'Parallax run not found') return reject(404, 'Parallax run not found. Check the run ID and account.')
    if (/^(?:EPO(?: CQL| claims| description| family)?|USPTO|JPO|Parallax) HTTP 429$/.test(error.message))
      return reject(429, error.message + '. Rate limit reached. Wait before trying again.')
    const safe = /^(?:(?:EPO(?: CQL| claims| description| family)?|USPTO|JPO|Parallax) HTTP \d{3}|JP · 10 digits|US · 8 digits|EP1234567|(?:JPO|OPS) authorization failed|Insufficient prepaid credits\. Check your Meter balance before retrying\.|Postpaid limit reached\. This request needs \d+ credits\. Current exposure: \d+ of \d+\. Check outstanding invoices or ask the service operator to review the limit\.)$/
    return reject(502, safe.test(error.message) ? error.message :
      'Service unavailable. No automatic retry. Check status before resubmitting.')
  }
}

export function providerSource() {
  function section(file, start, end) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    const from = source.indexOf(start)
    const to = source.indexOf(end, from + start.length)
    if (from < 0 || to < 0) throw Error('Missing section in ' + file + ': ' + start)
    return source.slice(from, to)
  }
  // Reuse the local validators and response parsers, excluding local credential
  // lookup, process-wide JPO sessions, SubQ and unrelated search services.
  const search = section('research-server.mjs', 'export async function research(', "    case 'HGNC':")
    .replace('env = process.env', 'env')
    .replace("patentAuth(provider?.split?.(' ')[0], env)", 'env')
  const patents = section('research-server.mjs', "    case 'EPO':", "    case 'SubQ':")
    .replace(/        if \(\s+env === process\.env[\s\S]+?else \{/, '        {')
    .replace(/          if \(env === process\.env\)[\s\S]+?\n            }/, '')
  const parallax = section('app.mjs', 'export async function fto(', 'export async function extract(')
    .replace('send = fetch,', 'send, auth,')
    .replace('  const auth = credentials()', '')
  const source = `
${fieldsFor}
${relayPayload}
${search}
${patents}
    default: throw Error('Unsupported service')
  }
}
${parallax}

`
  if (/process\.|jpoSession|patentAuth|loadKey|credentials\(|subq\.ai/.test(source))
    throw Error('Unexpected credential lookup in relay')
  return `import {createHash, timingSafeEqual} from 'node:crypto'
${source}
${organizationRequest}
export default ${providers}
`
}
