import {expect, test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {examples, extract} from './app.mjs'
import {model} from './subq.mjs'
import {browserEngine, fullHTML} from './public-workspace.mjs'
import {hostedRoute} from './public-pages.mjs'

import {sampleReport} from './report-sample.mjs'
import {readExplorer} from './vault.mjs'

test('both fictional samples reopen with three hypotheses and ten citations', async () => {
  for (const language of ['en', 'ja']) {
    const {caption, profiles, report} = readExplorer(await sampleReport('', language))
    expect(caption).toContain(language === 'ja' ? '架空' : 'Fictional')
    expect(profiles).toHaveLength(3)
    expect(report.match(/^  [−+]/gm)).toHaveLength(10)
    expect(report.match(/^  −/gm)).toHaveLength(3)
  }
})

const script = await browserEngine()
function worker(send) {
  const self = {}
  Function('self','fetch','caches',script)(self,send,{has:async()=>false})
  return async (path,params,key='')=>{
    let result
    const port = {postMessage:r=>{result=r},close(){}}
    await self.onmessage({data:{path,body:JSON.stringify(params),key,keys:{}},ports:[port]})
    return {status:result.status,data:JSON.parse(result.body)}
  }
}

test('all full workspace examples render offline in both languages',async()=>{
  let calls = 0
  const request = worker(()=>{calls++;throw Error('Unexpected transfer')})
  expect(Object.keys(examples)).toHaveLength(16)
  for (const lens of Object.keys(examples)) {
    for (const language of ['en','ja']) {
      const {status,data} = await request('/run',{lens,demo:true,count:1,language})
      expect([lens,language,status]).toEqual([lens,language,200])
      expect(data.html).toContain('</html>')
    }
  }
  expect(calls).toBe(0)
})

test('no direct requests without authorization and keys stay scoped to the message',async()=>{
  const calls = []
  const request = worker(async(url,init)=>{
    calls.push([url,init.headers.Authorization,init.credentials,init.referrerPolicy])
    return Response.json({data:[{id:model}]})
  })
  const key = 'sample-key-for-test'
  expect((await request('/run',{lens:'business'},key)).status).toBe(400)
  expect((await request('/models',{})).status).toBe(400)
  expect((await request('/unknown',{},key)).status).toBe(400)
  expect(calls).toHaveLength(0)
  const keys = [key+'1',key+'2']
  const responses = await Promise.all(keys.map(k=>request('/models',{},k)))
  expect(responses.map(r=>r.data.savant)).toEqual([true,true])
  expect(calls).toEqual(keys.map(k=>['https://api.subq.ai/v1/models','Bearer '+k,'omit','no-referrer']))
})

test('home shortcuts keep their own English and Japanese labels after hosted links are inserted',()=>{
  const nav = fullHTML().split('id="exploreLinks"')[1].split('</nav>')[0]
  const shortcuts = [...nav.matchAll(/<a href="([^"]+)" data-ja="([^"]+)">([^<]+)<\/a>/g)]
  expect(shortcuts.map(([,href,ja,en])=>[href,ja,en])).toEqual([
    ['/film','動画を見る（1分53秒）','Watch 1:53'],
    ['/demo#gallery','18件のデモを見る','Explore 18 demos'],
    ['/app?demo=trials#lab','比較ラボ','Comparison Lab'],
    ['/app?demo=trials#samples','結果サンプル','Sample results'],
    ['/app?demo=trials#visuals','可視化ギャラリー','Visualizations'],
  ])
})

test('hosted app retains the local controls and points to public routes',()=>{
  const html = fullHTML()
  const local = readFileSync(import.meta.dir+'/index.html','utf8')
  const ids = source=>new Set([...source.matchAll(/\bid="([\w-]+)"/g)].map(m=>m[1]))
  const actual = ids(html)
  expect([...ids(local)].filter(id=>!actual.has(id))).toEqual([])
  expect(html).toContain("import {workspaceFetch as fetch, requestKey, arrangeWorkspace}")
  expect(html).toContain("Object.hasOwn(fields,exampleKey)")
  expect(html).toContain("!accepted || !(await requestKey())")
  expect(html).toContain("window.addEventListener('beforeunload', warn)")
  expect(html).toContain('Notification.requestPermission()')
  expect(html).toContain("const workspaceUrl = routes ? routes.workspace : online ? '/' : null")
  expect(html).toContain("const homeUrl = routes ? routes.home : online && '/'")
  expect(html).not.toContain("home.href = '/app'")
  expect(hostedRoute('/?demo=business')).toBe('/app?demo=business')
  expect(hostedRoute('/demo#example')).toBe('/methodology#example')
  expect(hostedRoute('/?benchmark')).toBe('/benchmark')
})

test('business extraction accepts an empty first pass and checks later excerpts against the original',async()=>{
  const notes = [{path:'sales.md',line:5,text:'Approval was delayed for a month.'}]
  for (const leads of [[],['Check the approval date']]) {
    const result = await extract({lens:'business',notes,consent:true,leads},undefined,undefined,{},async(task,body)=>{
      expect(task).toContain('business review')
      expect(task).toContain('multiple batches')
      expect(task).toContain('Return an empty list if irrelevant')
      if (leads.length) expect(JSON.parse(body).leads).toEqual(leads)
      return {indices:leads.length ? [1] : [],exceptions:[]}
    })
    expect(result).toEqual(leads.length ? notes : [])
  }
})

test('hosted landing uses full controls and reserves the quick flow for invite links', () => {
  const html = fullHTML()
  expect(html).toContain('id="startWorkspace"')
  expect(html).toContain('id="hostedReports"')
  expect(html).toContain('id="chooseFindings"')
  expect(html).toContain('href="/quick?invite=1"')
  expect(html).toContain("if (landing) buttons.forEach(b=>b.setAttribute('aria-pressed','false'))")
  expect(html).toContain("$('prompt').oninput = syncDraft")
  expect(html).toContain("$('startWorkspace').onclick = () => openWorkspace()")
  expect(html).not.toContain("!$('prompt').value.trim())$('openArchive').click()")
})

test('hosted workspace keeps the main question outside optional tools and preserves the selection guide', () => {
  const html = fullHTML()
  expect(html).toContain("else if (lens !== 'patent') $('scope').after(questionBox)")
  expect(html).not.toContain("target.value.trim()) $('contextLab').open = true")
  expect(html).toContain("$('selectedCount').dataset.count = picked.length")
  expect(html).toContain('aria-describedby="keyFeedback"')
  expect(html).toContain('id="editSources"')
  expect(html).toContain('id="moreExamples"')
})

test('parallel calls share wall time and an overdue response cannot freeze the ETA',()=>{
  for(const html of [readFileSync(import.meta.dir+'/index.html','utf8'),fullHTML()]){
    const source=html.slice(html.indexOf('function estimateRemaining('),html.indexOf('function paintMeter('))
    const estimate=Function('return '+source)()
    const run={active:new Map([[1,0],[2,10000]])}
    expect(estimate(run,2,90,20000)).toBe(80)
    expect(estimate(run,2,90,90000)).toBe('overdue')
    expect(estimate(run,2,90,149000)).toBe('overdue')
    expect(estimate({...run,waiting:true},2,90,149000)).toBe('waiting')
    run.active.delete(1)
    expect(estimate(run,1,90,95000)).toBe(5)
    expect(estimate(run,1,90,100000)).toBe('overdue')
    const css=html.match(/body\.analyzing #options\.running > #meter\s*\{([^}]+)\}/)[1]
    expect(css).toContain('background:transparent')
    expect(css).toContain('backdrop-filter:blur(16px)')
    expect(css).not.toMatch(/saturate|gradient/)
  }
})
