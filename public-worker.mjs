import {workspaceResponse, recoveryStore} from './app.mjs'
import {savant, availableModels} from './serendipity.mjs'
import {pool} from './subq.mjs'
import {research} from './research-server.mjs'
import {providerRequest} from './public-providers.mjs'

const activity = new Map()
const local = recoveryStore()
const lifetime = 4 * 60 * 60 * 1000
const retained = 'serendipity-retained-v1'

// The random identifier stays in the local checkpoint. Never put it in a network request.
async function retainedAddress(id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Invalid recovery identifier.')
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id))
  return self.location.origin+'/retained/'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
}

async function expire() {
  if (!await caches.has(retained)) return
  const cache = await caches.open(retained)
  for (const request of await cache.keys()) {
    const response = await cache.match(request)
    if (Number(response?.headers.get('expires-at')) <= Date.now()) await cache.delete(request)
  }
}

const recovery = {
  async start(id) {
    const address = await retainedAddress(id)
    const cache = await caches.open(retained)
    if (await cache.match(address)) throw Error('Check saved progress before retrying.')
    const job = local.start(id)
    return {
      signal:job.signal,
      async finish(result) {
        if (job.signal.aborted) return
        job.finish(result)
        // Keep the checked response, never the API key, source request or headers.
        try {
          await cache.put(address,Response.json(result,{headers:{'expires-at':String(Date.now()+lifetime)}}))
          if (job.signal.aborted) await cache.delete(address)
        } catch {
          // The live tab can still save the response in its regular checkpoint.
        }
      },
    }
  },
  async read(id) {
    const live = local.read(id)
    if (live.state!=='missing') return live
    const address = await retainedAddress(id)
    const cache = await caches.open(retained)
    const response = await cache.match(address)
    if (Number(response?.headers.get('expires-at')) > Date.now()) {
      return {state:'ready',result:await response.json()}
    }
    if (response) await cache.delete(address)
    return live
  },
  async discard(id) {
    local.discard(id)
    const address = await retainedAddress(id)
    await (await caches.open(retained)).delete(address)
  },
}

const send = (url,init) => fetch(url,{...init,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'})

async function respond({path,body,key,keys,session},signal) {
  if (path==='/capacity') {
    const current = [...activity.values()].filter(r=>session && r.id===session).map(({state,attempt,received})=>
      received ? {state,attempt,idleSeconds:Math.max(0,Math.floor((Date.now()-received)/1000))} : {state,attempt})
    return Response.json({...await pool().snapshot(),current})
  }
  // Credentials belong only to this message. Concurrent tabs can have different accounts.
  const requireKey = () => {
    if (!key || !/^\S{12,512}$/.test(key)) throw Error('Enter your SubQ API key first.')
    return key
  }
  // A pasted key in a question or file must never become evidence or a retained response.
  if (key && typeof body==='string' && body.includes(JSON.stringify(key).slice(1,-1))) {
    return Response.json({error:'Remove the API key from the submitted text. Nothing was sent.'},{status:400})
  }
  return workspaceResponse(path,{signal,json:async()=>JSON.parse(body)},{
    activity, recovery,
    ask:(task,corpus,signal,usage,stage,options)=>savant(task,corpus,signal,usage,stage,{...options,apiKey:requireKey()}),
    models:signal=>availableModels(signal,requireKey()),
    search:params=>['SubQ','Savant planner'].includes(params.provider)
      ? research(params,send,{SUBQ_API_KEY:requireKey()})
      : providerRequest(path,params,keys,research),
    transfer:params=>providerRequest(path,params,keys,research),
  })
}

async function execute(event) {
  const [port] = event.ports
  if (!port) return
  const controller = new AbortController()
  port.onmessage = () => controller.abort()
  try {
    const response = await respond(event.data,controller.signal)
    port.postMessage({body:await response.text(),status:response.status,headers:[...response.headers]})
  } catch {
    port.postMessage({status:500,body:JSON.stringify({error:'Browser storage or processing failed. Check saved progress and SubQ usage before resending.'})})
  } finally { port.close() }
}

// The service worker only handles explicit messages. It never intercepts navigations or requests.
if ('registration' in self) {
  self.addEventListener('message',event=>event.waitUntil(execute(event)))
  self.addEventListener('activate',event=>event.waitUntil(expire().catch(()=>{})))
} else {
  self.onmessage = execute
  expire().catch(()=>{})
}
