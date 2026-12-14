import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {browserEngine, fullHTML} from './public-workspace.mjs'
import {workspaceHTML} from './public-site.mjs'
import {examples} from './app.mjs'

// Replace the worker transport before loading any application code. No real provider or credential.
function offline() {
  const send = self.fetch.bind(self)
  self.fetch = async (url, init) => {
    if (url !== 'https://api.subq.ai/v1/chat/completions' || init.headers.Authorization !== 'Bearer offline-fixture-only' ||
        init.credentials !== 'omit' || init.redirect !== 'error' || init.referrerPolicy !== 'no-referrer' ||
        init.body.includes('offline-fixture-only')) throw Error('Unexpected provider request')
    const corpus = JSON.parse(JSON.parse(init.body).messages[1].content)
    const name = corpus[0].path
    const status = await send('/attempt/'+encodeURIComponent(name))
    if (!status.ok) return status
    if (name==='timeout') throw new DOMException('fixture','TimeoutError')
    const result = {indices:[1], exceptions:[]}
    return Response.json({usage:{prompt_tokens:100,completion_tokens:50},choices:[{
      finish_reason:name==='length'?'length':'stop',message:{content:JSON.stringify(result)},
    }]})
  }
}

const worker = '('+offline+')();\n'+await browserEngine()
const html = fullHTML()
const samples = Object.fromEntries(Object.entries(examples).map(([k,v])=>[k,v.notes]))
const attempts = []
const server = Bun.serve({hostname:'127.0.0.1',port:0,async fetch(request) {
  const path = new URL(request.url).pathname
  const js = source=>new Response(source,{headers:{'content-type':'text/javascript','Content-Security-Policy':"connect-src 'self'"}})
  if (path==='/workspace-engine.js') return js(worker)
  if (path==='/examples') return Response.json({samples,connected:true,managed:true,recovery:true,answerLanguages:['en','ja']})
  if (path==='/app' || path==='/quick') return new Response(path==='/app'?html:workspaceHTML(),{headers:{'content-type':'text/html;charset=utf-8'}})
  if (/^\/[\w-]+\.mjs$/.test(path)) {
    const adapter = ['/archive-discovery.mjs','/research.mjs','/target-workspace.mjs'].includes(path)
    return js((adapter ? "import {workspaceFetch as fetch} from './public-client.mjs'\n" : '')+await Bun.file(import.meta.dir+path).text())
  }
  if (path.startsWith('/attempt/')) {
    const name = decodeURIComponent(path.slice(9))
    attempts.push(name)
    if (name==='recover') await Bun.sleep(900)
    if (name==='busy' && attempts.filter(n=>n===name).length===1)
      return Response.json({error:{code:'model_rejected_request'}},{status:429})
    return new Response('ok')
  }
  return new Response('',{status:404})
}})
const browser = await chromium.launch({executablePath:process.env.CHROMIUM})
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',error=>console.error(error.message))
  page.on('console',msg=>{if(msg.type()==='log') console.log(msg.text())})
  const app = new URL('/app?demo=business',server.url).href
  await page.goto(app)
  await page.waitForFunction(()=>!document.getElementById('run').disabled)
  const setup = async()=>page.evaluate(async()=>{
    const {workspaceFetch} = await import('/public-client.mjs')
    window.post = async (path,body)=>{
      const res=await workspaceFetch(path,{method:'POST',body:JSON.stringify(body)})
      return {status:res.status,data:await res.json()}
    }
    window.extract = (path,recoveryId)=>post('/extract',{lens:'business',consent:true,recoveryId,
      notes:[{path,line:1,text:'Original supporting passage for '+path}]})
  })
  await setup()
  await page.evaluate(()=>{document.getElementById('personalKey').value='offline-fixture-only'})
  if (!process.argv.includes('--small')) {
    const summary = await page.evaluate(async()=>{
      const {batches} = await import('/vault.mjs')
      const items = Array.from({length:23000},(_,i)=>{
        const path='note-'+i
        const size = Math.floor((i+1)*280000000/23000)-Math.floor(i*280000000/23000)
        const file=new Blob([(path+' synthetic original passage.\n'+('a'.repeat(99)+'\n').repeat(122)).slice(0,size)])
        return {path,file}
      })
      let files=0, bytes=0, count=0
      const paths=[]
      for await (const notes of batches(items,new AbortController().signal)) {
        for (const note of notes) {
          const item=items[files++]
          if (item.path!==note.path || note.text!==await item.file.text()) throw Error('Batch mismatch')
          bytes+=note.text.length
        }
        const result=await post('/extract',{lens:'business',consent:true,notes})
        if (result.status!==200 || result.data[0]?.path!==notes[0].path || result.data[0].text!==notes[0].text.split('\n')[0])
          throw Error('Extraction mismatch '+JSON.stringify(result).slice(0,200))
        paths.push(notes[0].path)
        if (++count%5===0) console.log('Verified batches',count,'records',files)
      }
      return {files,bytes,count,paths}
    })
    assert.deepEqual(attempts,summary.paths)
    assert.equal(new Set(attempts).size,38)
    assert.deepEqual([summary.files,summary.bytes,summary.count],[23000,280000000,38])
    console.log('Verified 38/38 unique sends, 23000 records, 280000000 bytes')
  }
  const start=attempts.length
  for (const [name,status,code] of [['length',422,'generation_length'],['timeout',504,'transport_timeout'],['busy',200]]) {
    const result=await page.evaluate(name=>extract(name),name)
    assert.equal(result.status,status,JSON.stringify(result))
    assert.equal(result.data.code,code)
  }
  assert.equal(await page.evaluate(async()=> (await post('/extract',{lens:'business',consent:true,notes:[{path:'test',line:1,text:'password: fake'}]})).status),400)
  const echoed=await page.evaluate(()=>post('/extract',{lens:'business',consent:true,
    notes:[{path:'copy',line:1,text:'An accidental paste of offline-fixture-only in notes.'}]}))
  assert.equal(echoed.status,400)
  assert(!JSON.stringify(echoed.data).includes('offline-fixture-only'))
  const id=crypto.randomUUID()
  await page.evaluate(id=>{void extract('recover',id)},id)
  for(let i=0;i<100 && attempts.at(-1)!=='recover';i++) await Bun.sleep(50)
  assert.equal(attempts.at(-1),'recover')
  await page.reload()
  await setup()
  assert.equal(await page.locator('#personalKey').inputValue(),'')
  const recovered=await page.evaluate(async id=>{
    for(let i=0;i<60;i++) {
      const {data}=await post('/recover',{id})
      if(data.state==='ready') return data.result
      await new Promise(resolve=>setTimeout(resolve,100))
    }
  },id)
  assert.equal(recovered?.[0].path,'recover')
  await page.evaluate(()=>{document.getElementById('personalKey').value='offline-fixture-only'})
  assert.equal((await page.evaluate(id=>extract('recover',id),id)).status,400)
  assert.deepEqual(attempts.slice(start),['length','timeout','busy','busy','recover'])
  const cache=await page.evaluate(async()=>{
    const cache=await caches.open('serendipity-retained-v1')
    const keys=await cache.keys()
    return Promise.all(keys.map(async k=>[k.url,await (await cache.match(k)).text()]))
  })
  assert.equal(cache.length,1)
  assert(!JSON.stringify(cache).includes(id))
  assert(!JSON.stringify(cache).includes('offline-fixture-only'))
  assert.equal((await page.evaluate(id=>post('/discard',{id}),id)).data.state,'missing')
  console.log('Verified limit, timeout, 429, secret block, reload, recovery and duplicate refusal')
  await page.locator('#run').evaluate(el=>el.click())
  await page.waitForFunction(()=>!document.getElementById('output').hidden)
  const download=page.waitForEvent('download')
  await page.locator('#interactive').evaluate(el=>el.click())
  const file=await download
  const buffer=Buffer.from(await Bun.file(await file.path()).arrayBuffer())
  assert(!buffer.includes('offline-fixture-only'))
  await page.reload()
  await page.locator('#reportFile').setInputFiles({name:file.suggestedFilename(),mimeType:'text/html',buffer})
  await page.waitForFunction(()=>!document.getElementById('saveCopy').hidden)
  assert((await page.locator('#savedResults').textContent()).length>100)
  console.log('Verified interactive report save and reopen',buffer.length)
  await page.addInitScript(()=>{
    window.alertsReceived=[]
    window.sent=[]
    window.Notification=class {
      static permission='granted'
      static async requestPermission(){return 'granted'}
      constructor(title,{body}) {alertsReceived.push([title,body])}
    }
    window.fetch=async(url,init)=>{
      if(url!=='https://api.subq.ai/v1/chat/completions' || init.body.includes('private-file') ||
          init.body.includes('offline-fixture-only') || init.headers.Authorization!=='Bearer offline-fixture-only')
        throw Error('Unexpected quick request')
      const {sources}=JSON.parse(JSON.parse(init.body).messages[1].content)
      sent.push(sources.map(s=>s.id))
      const evidence=sources.slice(0,2).map(s=>({id:s.id,quote:s.text.split('\n')[0],role:'Observation'}))
      if(sent.length===2) evidence[0].quote='Fabricated evidence'
      const findings=[{prior:0,claim:'Claim '+sources[0].id,status:'uncertain',test:'Inspect',assessment:'Check',evidence}]
      if (sent.length===1) {
        const chunk={usage:{prompt_tokens:100,completion_tokens:50},choices:[{finish_reason:'stop',delta:{content:JSON.stringify({findings})}}]}
        const response=new Response('data: '+JSON.stringify(chunk)+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}})
        Object.defineProperty(response.body,'values',{value:undefined})
        Object.defineProperty(response.body,Symbol.asyncIterator,{value:undefined})
        return response
      }
      return Response.json({usage:{prompt_tokens:100,completion_tokens:50},choices:[{
        finish_reason:sent.length===3?'length':'stop',message:{content:JSON.stringify({findings})},
      }]})
    }
  })
  await page.goto(new URL('/quick',server.url).href)
  await page.evaluate(()=>{
    document.getElementById('ownKey').click()
    document.getElementById('pickLive').click()
    const dt=new DataTransfer()
    for(let i=0;i<12;i++) dt.items.add(new File(['Observation '+i+'\n','a'.repeat(2400000)],'private-file-'+i+'.txt'))
    const files=document.getElementById('files')
    files.files=dt.files
    files.dispatchEvent(new Event('change'))
  })
  await page.locator('#sendFirst').waitFor()
  await page.locator('#liveKey').fill('offline-fixture-only')
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})))
  assert.equal(await page.locator('#liveKey').inputValue(),'')
  assert(await page.locator('#sendLive').isDisabled())
  await page.locator('#alerts').check()
  const guarded=()=>page.evaluate(()=>!dispatchEvent(new Event('beforeunload',{cancelable:true})))
  const submit=async(button,n)=>{
    await page.locator('#liveKey').fill('offline-fixture-only')
    await page.locator('#'+button).click()
    await page.waitForFunction(n=>alertsReceived.length===n,n)
    assert.equal(await page.locator('#liveKey').inputValue(),'')
  }
  await submit('sendFirst',1)
  assert(await guarded())
  await page.locator('#reviewNext').click()
  await page.locator('#keepGoing').check()
  await submit('sendLive',2)
  assert.equal(await page.locator('#workResults article').count(),2)
  assert(await guarded())
  await page.locator('#reviewFailed3').click()
  await submit('sendLive',3)
  await page.locator('#reviewFailed').click()
  await submit('sendLive',4)
  assert.equal(await guarded(),false)
  assert.equal(await page.locator('#workResults article').count(),4)
  const log=await page.locator('#diagnostics').textContent()
  assert.match(log,/verification · quote/)
  assert.match(log,/length/)
  assert(!/private-file|Fabricated|offline-fixture-only/.test(log))
  assert.deepEqual(await page.evaluate(()=>sent.map(ids=>ids[0])),[1,4,7,10,7,4])
  assert.deepEqual(await page.evaluate(()=>alertsReceived.map(a=>a[1])),[
    'Analysis paused.','Analysis needs attention.','Analysis needs attention.','Analysis complete.',
  ])
  await page.evaluate(()=>document.getElementById('ownKey').click())
  await page.locator('#sendFirst').waitFor()
  await page.locator('#liveKey').fill('a'.repeat(20))
  await page.locator('#sendFirst').click()
  await page.waitForFunction(()=>alertsReceived.length===5)
  assert.equal(await page.evaluate(()=>sent.length),6)
  assert.match(await page.locator('#workResults').textContent(),/This request was not sent/)
  console.log('Verified quick pause, invalid quote, length, retries, alerts and unload guard')
} finally {
  await browser.close()
  server.stop(true)
}
