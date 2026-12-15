import { expect, test } from 'bun:test'
import { outputBudget } from './subq.mjs'
import { createHash } from 'node:crypto'
import { liveBody, prepareLive, readLive, remainingLive, serverSource } from './public-live.mjs'
import { contextBytes, maxBytes, safeBytes } from './vault.mjs'
import { searchCatalog, workspaceHTML } from './public-site.mjs'

const prepare = (items,budget='auto') => prepareLive(items,{
  budget,question:'Which records agree?',field:'Business Discovery',language:'English',
},new AbortController().signal)

test('BYOK shares local context budgets and preserves every record across requests', async () => {
  const items = Array.from({length:6},(_,i)=>({name:'private'+i,text:i+'a'.repeat(900000)}))
  const auto = await prepare(items)
  expect(auto.template.stream).toBe(true)
  expect(auto.template.max_tokens).toBe(outputBudget)
  expect(auto.limit).toBe(contextBytes)
  expect(auto.packets.length).toBe(1)
  const safe = await prepare(items,'safe')
  expect(safe.limit).toBe(safeBytes)
  expect(safe.packets.length).toBe(2)
  const ids = []
  for (const {snapshot,tokens} of safe.packets) {
    expect(snapshot.size).toBeLessThanOrEqual(safeBytes)
    expect(tokens).toBeGreaterThan(0)
    const raw = await snapshot.text()
    expect(raw).not.toContain('private')
    for (const {id,text} of JSON.parse(raw).sources) {
      expect(text===items[id-1].text).toBe(true)
      ids.push(id)
    }
  }
  expect(ids).toEqual([1,2,3,4,5,6])
})

test('review and live progress omit whitespace without renumbering citation IDs', async () => {
  const plan = await prepare([{text:'first'},{text:' \n '},{text:'third'},{text:''}])
  expect(plan.count).toBe(2)
  expect(plan.omitted).toEqual([1,3])
  const {sources} = JSON.parse(await plan.packets[0].snapshot.text())
  expect(sources.map(s=>s.id)).toEqual([1,3])
})

test('BYOK accepts more than 5,000 selected records and rejects totals above the local 1 GB limit before reading', async () => {
  const plan = await prepare(Array.from({length:5001},(_,i)=>({text:'record '+i})))
  expect(plan.count).toBe(5001)
  await expect(prepare([{file:{size:maxBytes}},{text:'x'}])).rejects.toThrow('1 GB')
})

test('BYOK checks the last batch for credentials before returning any sendable plan', async () => {
  await expect(prepare([{text:'x'.repeat(4000000)},{text:'password: example'}],'safe')).rejects.toThrow('flagged')
})

test('adaptive planning falls back to the local conservative budget for dense Unicode input', async () => {
  const plan = await prepare([{text:'é'.repeat(1600000)},{text:'ñ'.repeat(1600000)}])
  expect(plan.limit).toBe(safeBytes)
  expect(plan.packets.length).toBeGreaterThan(1)
})

test('large individual documents split into bounded comparisons with a distinct source', async () => {
  const plan = await prepare([{text:'a'.repeat(8000000)},{text:'another record'}])
  expect(plan.packets.length).toBeGreaterThan(1)
  let bytes = 0
  for (const {snapshot,ids} of plan.packets) {
    const {sources} = JSON.parse(await snapshot.text())
    expect(ids).toEqual(sources.map(s=>s.id))
    expect(new Set(sources.map(s=>s.id)).size).toBe(2)
    bytes += sources.find(s=>s.id===1).text.length
  }
  expect(bytes).toBe(8000000)
})

test('catalog search covers unselected files, ranks normalized phrases first and leaves selection unchanged', async () => {
  const items = [
    {name:'first.md',text:'customer retention',checked:true},
    {name:'second.md',text:'Email sent',checked:false},
    {name:'third.md',text:'ＡＩ retention',checked:false},
  ]
  const {hits} = await searchCatalog(items,'ai retention',()=>{},()=>false)
  expect(hits.map(h=>h.index)).toEqual([2,0])
  expect(items.map(item=>item.checked)).toEqual([true,false,false])
})

test('catalog search finds Japanese text across a UTF-8 block boundary and past the comparison limit', async () => {
  const file = new Blob(['x'.repeat(262143),'合言葉','x'.repeat(4000000),'追記'])
  const items = [{name:'note.md',file,bytes:file.size}]
  for (const query of ['合言葉','追記']) {
    const {hits} = await searchCatalog(items,query,()=>{},()=>false)
    expect(hits[0].excerpt).toContain(query)
  }
})

test('catalog search skips unreadable files and reports completion', async () => {
  const progress = []
  const items = [{name:'unreadable.md',file:{async text(){throw Error('unreadable')}},bytes:10},{name:'match.md',text:'example'}]
  const {skipped,hits} = await searchCatalog(items,'match',n=>progress.push(n),()=>false)
  expect(skipped).toBe(1)
  expect(hits.map(hit=>hit.index)).toEqual([1])
  expect(progress.at(-1)).toBe(2)
})

test('cancelling a scan discards partial hits before opening the next batch', async () => {
  let stopped = false
  const items = Array.from({length:32},()=>({name:'note.md',text:'example'}))
  items[0] = {name:'first.md',file:{async text(){stopped=true; return 'example'}},bytes:7}
  let opened = false
  items.push({name:'last.md',file:{async text(){opened=true;return 'example'}},bytes:7})
  expect(await searchCatalog(items,'example',()=>{},()=>stopped)).toBeUndefined()
  expect(opened).toBe(false)
})

test('catalog search reads few files at a time, paced, and reuses their text on the next search', async () => {
  let open = 0, peak = 0, reads = 0
  const file = text => ({size:text.length,async text(){
    reads++
    peak = Math.max(peak,++open)
    await new Promise(resolve=>setTimeout(resolve,1))
    open--
    return text
  }})
  const items = Array.from({length:60},(_,i)=>{
    const text = i===59 ? 'needle here' : 'hay '+i
    return {name:'n'+i+'.md',file:file(text),bytes:text.length}
  })
  const started = performance.now()
  const first = await searchCatalog(items,'needle',()=>{},()=>false)
  // 60 reads at 300 per second need at least 59 gaps of 3.3 ms.
  expect(performance.now()-started).toBeGreaterThanOrEqual(190)
  expect(peak).toBeLessThanOrEqual(4)
  expect(reads).toBe(60)
  expect(first.hits.map(hit=>hit.index)).toEqual([59])
  const second = await searchCatalog(items,'hay 3',()=>{},()=>false)
  expect(reads).toBe(60)
  expect(second.hits[0].index).toBe(3)
  expect(Object.keys(items[0])).not.toContain('cachedText')
  expect(JSON.stringify(items[0])).not.toContain('hay')
})

test('catalog search stops caching text at its memory budget', async () => {
  let reads = 0
  const big = 200000
  const items = Array.from({length:700},(_,i)=>({name:'n'+i+'.md',bytes:big,file:{async text(){ reads++; return 'x' }}}))
  await searchCatalog(items,'x',()=>{},()=>false)
  expect(reads).toBe(700)
  expect(items.filter(item=>item.cachedText!==undefined).length).toBe(640)
  await searchCatalog(items,'x',()=>{},()=>false)
  expect(reads).toBe(760)
})

test('the public workspace allows only its own generated script and keeps the API key server-side', () => {
  const html = workspaceHTML()
  const code = html.split('<script type="module">')[1].split('</script>')[0]
  expect(html).toContain("script-src 'sha256-"+createHash('sha256').update(code).digest('base64')+"'")
  expect(html).not.toMatch(/SUBQ_API_KEY|BLOB_READ_WRITE_TOKEN|LIVE_CODE_HASHES/)
  expect(html).toContain('https://api.subq.ai/v1/chat/completions')
})

test('the hosted workspace uses the local field controls, source review and inline analysis results', () => {
  const html = workspaceHTML()
  const workspace = html.split('<main id="workbench" hidden>')[1].split('</main>')[0]
  for (const id of ['fields','sources','selection','filter','analysis','approach','revisit','workMeter','workResults']) {
    expect(workspace).toContain('id="'+id+'"')
  }
  expect(workspace).not.toContain('id="liveKey"')
})

test('live analysis passes the selected discovery instructions with the question', () => {
  const request = liveBody([], 'Which idea?', 'Missing Questions', 'English', 'Find an overlooked question.')
  expect(request.messages.at(-1).content).toContain('Missing Questions. Find an overlooked question. Question: Which idea?')
})

test('structured output requires distinct modes to supply enough citations while permitting abstention', () => {
  const schema = field => liveBody([], '', field, 'English').response_format.json_schema.schema.properties.findings
  const regular = schema('Business Discovery')
  const chain = schema('Multi-hop Discovery')
  expect(regular.maxItems).toBe(1)
  expect(regular.minItems ?? 0).toBe(0)
  expect(regular.items.properties.prior.enum).toEqual([0])
  expect(regular.items.properties.evidence).toMatchObject({minItems:2,maxItems:2})
  expect(chain.items.properties.evidence).toMatchObject({minItems:3,maxItems:7})
  expect(schema('Patent Discovery')).toEqual(regular)
})

test('only the individual file picker filters extensions before selection', () => {
  const html = workspaceHTML()
  const inputs = Array.from(html.matchAll(/<input [^>]*type="file"[^>]*>/g), match => match[0])
  const picker = id => inputs.find(input => input.includes(`id="${id}"`))
  expect(picker('files')).toContain('multiple')
  expect(picker('files')).toContain('accept=".md,.txt,.ris,.json,.radar"')
  expect(picker('files')).not.toContain('webkitdirectory')
  for (const id of ['directory','obsidian']) {
    expect(picker(id)).toContain('webkitdirectory')
    expect(picker(id)).not.toMatch(/accept=|multiple/)
  }
})

test('a live connection needs exact quotes from at least two distinct sources', () => {
  const body = liveBody([{id:1,text:'Stock is late.'},{id:2,text:'Stock is low.'}],'Why?','Business','English')
  const reply = (id, quote) => ({choices:[{finish_reason:'stop',message:{content:JSON.stringify({findings:[{
    prior:0,claim:'Delivery risk',assessment:'Two records',test:'Check shipping',status:'uncertain',
    evidence:[{id:1,quote:'Stock is late.',role:'delay'},{id,quote,role:'availability'}],
  }]})}}]})
  expect(readLive(reply(2,'Stock is low.'),body).findings).toHaveLength(1)
  const fenced = reply(2,'Stock is low.')
  const message = fenced.choices[0].message
  message.content = '\x60\x60\x60json\n'+message.content+'\n\x60\x60\x60'
  expect(readLive(fenced,body).findings).toHaveLength(1)
  expect(()=>readLive(reply(1,'Stock is late.'),body)).toThrow()
  expect(()=>readLive(reply(2,'Stock was low.'),body)).toThrow('verification')
})

test('live response distinguishes empty, incomplete, declined and malformed outputs', () => {
  for (const [reason,content,refusal,expected] of [
    ['stop','',false,'empty'],['stop','{',false,'format'],['length','{',false,'length'],
    ['stop','{}',true,'declined'],['error','{}',false,'incomplete'],
  ]) {
    const data = {choices:[{finish_reason:reason,message:{content,refusal}}]}
    expect(()=>readLive(data,{})).toThrow(expected)
  }
})

test('the deployed handler reserves an invite once and sends only the fixed records',async () => {
  const code = 'a'.repeat(24)
  const calls = [], reserved = new Set()
  const put = async (path,value,options) => {
    expect(options.allowOverwrite).toBe(false)
    if (reserved.has(path)) throw Error('already exists')
    reserved.add(path)
  }
  const send = async (url,request) => {
    calls.push(JSON.parse(request.body))
    return new Response(null,{status:503})
  }
  const env = {SUBQ_API_KEY:'fixture',BLOB_READ_WRITE_TOKEN:'fixture',LIVE_CODE_HASHES:createHash('sha256').update(code).digest('hex')}
  const handler = Function('put','createHash','fetch','process',serverSource().replace(/^import .*$/gm,'').replace('export default','return'))(put,createHash,send,{env})
  const check = body=>handler({method:'POST',headers:{origin:'https://serendipity.modelina.ai','content-type':'application/json'},body},
    {setHeader(){},status:n=>({json:()=>n})})
  expect(await check({code,question:'custom'})).toBe(400)
  expect(await check({code:'b'.repeat(24)})).toBe(403)
  expect(await Promise.all([check({code}),check({code})])).toEqual([502,409])
  expect(calls).toHaveLength(1)
  expect(JSON.parse(calls[0].messages[1].content).sources).toHaveLength(4)
  expect(calls[0].stream).toBe(false)
  expect(calls[0].max_tokens).toBe(8192)
  expect(JSON.stringify(calls[0])).not.toContain(code)
})

test('failed requests remain separate from unsent requests, including the final one', () => {
  const packets = Array.from({length:38},(_,i)=>({index:i+1}))
  let queue = {unsent:packets,failed:[]}
  queue = remainingLive(queue,packets,1,new Set())
  expect(queue.failed).toEqual([packets[0]])
  expect(queue.unsent).toEqual(packets.slice(1))
  queue = remainingLive(queue,queue.unsent,37,new Set(queue.unsent.slice(0,36)))
  expect(queue.unsent).toEqual([])
  expect(queue.failed).toEqual([packets[0],packets[37]])
  queue = remainingLive(queue,[packets[0]],1,new Set([packets[0]]))
  expect(queue.failed).toEqual([packets[37]])
  queue = remainingLive(queue,queue.failed,1,new Set())
  expect(queue.failed).toEqual([packets[37]])
  expect(remainingLive(queue,queue.failed,1,new Set(queue.failed))).toEqual({unsent:[],failed:[]})
})

test('stopping before transmission keeps every unsent packet available for review', () => {
  const queue = {unsent:[{index:2},{index:3}],failed:[{index:1}]}
  expect(remainingLive(queue,queue.unsent,0,new Set())).toEqual(queue)
  expect(remainingLive(queue,queue.unsent,1,new Set([queue.unsent[0]]))).toEqual({unsent:[{index:3}],failed:[{index:1}]})
})

test('request 2 can fail verification without losing later verified requests', () => {
  const packets = Array.from({length:38},(_,i)=>({index:i+1}))
  const queue = {unsent:packets,failed:[]}
  const successes = new Set(packets)
  successes.delete(packets[1])
  expect(remainingLive(queue,packets,38,successes)).toEqual({unsent:[],failed:[packets[1]]})
  expect(remainingLive(queue,packets,2,new Set([packets[0]]))).toEqual({unsent:packets.slice(2),failed:[packets[1]]})
})

test('only original, unambiguous text within the cited record can be restored', () => {
  const text='The customer\t  signed on Tuesday.'
  const answer=(quote,id=2,source=text,field='Business Discovery')=>{
    const body=liveBody([{id:1,text:'First observation.'},{id:2,text:source}],'',field,'Japanese')
    const findings=[{prior:0,claim:'Test',assessment:'Tentative',test:'Review',status:'uncertain',
      evidence:[{id:1,quote:'First observation.',role:'First'},{id,quote,role:'Second'}]}]
    return readLive({choices:[{finish_reason:'stop',message:{content:JSON.stringify({findings})}}]},body,field)
  }
  const quote='The customer signed on Tuesday.'
  expect(answer(quote,'2').findings[0].evidence[1]).toEqual({id:2,quote:text,role:'Second',restored:true})
  expect(()=>answer(quote,2,text+text)).toThrow('verification:ambiguous')
  expect(()=>answer(quote,2,text.replace('\t','\n'))).toThrow('verification:quote')
  expect(()=>answer(quote,2,text.replace('Tuesday','Monday'))).toThrow('verification:quote')
  expect(()=>answer(quote,3)).toThrow('verification:source')
  expect(()=>answer(quote,1)).toThrow('verification:duplicate')
  expect(()=>answer('too')).toThrow('verification:short')
  expect(()=>answer(quote,2,text,'Multi-hop Discovery')).toThrow('verification:chain')
})

test('the workspace checks minimum input requirements for chains and challenges',async()=>{
  const items=[{text:'First'},{text:'Second'}]
  const check=field=>prepareLive(items,{budget:'auto',field,question:'',language:'English'},new AbortController().signal)
  await expect(check('Multi-hop Discovery')).rejects.toThrow('chain')
  await expect(check('Assumption Challenge')).rejects.toThrow('assumption')
})

test('distinguish abstention from a claim with missing citations even on a complete response', () => {
  const body = liveBody([{id:1,text:'First observation.'},{id:2,text:'Second observation.'}], '', 'Business Discovery', 'English')
  const read = findings => readLive({choices:[{finish_reason:'stop',message:{content:JSON.stringify({findings})}}]},body)
  expect(read([]).findings).toEqual([])
  for (const evidence of [[],[{id:1,quote:'First observation.',role:'First'}]]) {
    expect(()=>read([{prior:0,claim:'Example',assessment:'Example',test:'Check',status:'uncertain',evidence}])).toThrow('verification:insufficient')
  }
})

test('retrying a later failure leaves earlier failures and unsent work untouched', () => {
  const packets = Array.from({length:38},(_,i)=>({index:i+1}))
  const verified = new Set(packets.slice(0,31))
  verified.delete(packets[1])
  verified.delete(packets[30])
  const queue = remainingLive({unsent:packets,failed:[]},packets,31,verified)
  expect(queue.failed).toEqual([packets[1],packets[30]])
  const later = [queue.failed[1]]
  expect(remainingLive(queue,later,1,new Set(later))).toEqual({unsent:packets.slice(31),failed:[packets[1]]})
})

test('a length stop after a citation failure preserves results and separate retry targets', () => {
  const packets = Array.from({length:38},(_,i)=>({index:i+1}))
  const [first,second,third,fourth] = packets
  second.issue = 'verification'
  fourth.issue = 'length'
  const start = remainingLive({unsent:packets,failed:[]},packets,2,new Set([first]))
  const paused = remainingLive(start,start.unsent,2,new Set([third]))
  expect(paused).toEqual({unsent:packets.slice(4),failed:[second,fourth]})
  const retried = remainingLive(paused,[fourth],1,new Set([fourth]))
  expect(retried).toEqual({unsent:packets.slice(4),failed:[second]})
  const rest = remainingLive(retried,retried.unsent,34,new Set(retried.unsent))
  expect(rest).toEqual({unsent:[],failed:[second]})
  expect(remainingLive(rest,[second],1,new Set([second]))).toEqual({unsent:[],failed:[]})
})

test('jury samples share five invite reservations across simultaneous attempts and expire', async () => {
  const codes = Array.from('abcdef',letter=>letter.repeat(24))
  const hashes = codes.map(code=>createHash('sha256').update(code).digest('hex'))
  const env = {SUBQ_API_KEY:'fixture',BLOB_READ_WRITE_TOKEN:'fixture',LIVE_CODE_HASHES:hashes.join(',')}
  const used = new Set()
  const put = async (path,value,options) => {
    if (used.has(path)) throw Error('already exists')
    expect(options.allowOverwrite).toBe(false)
    used.add(path)
  }
  const calls = []
  const send = async (url,request) => {
    calls.push(JSON.parse(request.body))
    return new Response(null,{status:503})
  }
  const clock = {parse:Date.parse,now:()=>Date.parse('2026-12-15T00:00:00Z')}
  const handler = Function('put','createHash','fetch','process','Date',serverSource().replace(/^import .*$/gm,'').replace('export default','return'))(put,createHash,send,{env},clock)
  const check = body=>handler({method:'POST',headers:{origin:'https://serendipity.modelina.ai','content-type':'application/json'},body},
    {setHeader(){},status:n=>({json:()=>n})})
  const sample = {sample:'jury'}
  expect(await check({...sample,question:'custom'})).toBe(400)
  expect(await check({sample:'unknown'})).toBe(400)
  const statuses = await Promise.all(Array.from({length:9},()=>check(sample)))
  expect(statuses.filter(n=>n===502)).toHaveLength(5)
  expect(statuses.filter(n=>n===409)).toHaveLength(4)
  expect(calls).toHaveLength(5)
  expect(JSON.parse(calls[0].messages[1].content).sources).toHaveLength(4)
  expect(await check({code:codes[1]})).toBe(409)
  clock.now = ()=>Date.parse('2027-01-01T08:00:00Z')
  expect(await check(sample)).toBe(410)
  expect(await check({code:codes[0]})).toBe(502)
})
