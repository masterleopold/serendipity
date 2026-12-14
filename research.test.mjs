import { test, expect } from 'bun:test'
import { research } from './research-server.mjs'
import { compare } from './research.mjs'

const approved = { query: 'portable archive', approved: true }
test('unapproved, blank, unknown and unconfirmed paid queries make no calls', async () => {
  let calls = 0
  for (const change of [
    { approved: false },
    { query: ' ' },
    { provider: 'https://example.org' },
    { provider: 'SubQ' },
  ])
    await expect(
      research({ ...approved, provider: 'OpenAlex', ...change }, () => {
        calls++
      }),
    ).rejects.toThrow()
  expect(calls).toBe(0)
})
test('OpenAlex rebuilds ordered abstract and sends only the approved query', async () => {
  const result = await research(
    { ...approved, provider: 'OpenAlex', notes: 'private' },
    async (url) => {
      expect(url.searchParams.get('search')).toBe(approved.query)
      expect(url.href).not.toContain('private')
      return Response.json({
        results: [
          {
            id: 'https://openalex.org/W111',
            abstract_inverted_index: { two: [1], one: [0, 2] },
          },
        ],
      })
    },
    {},
  )
  expect(result.records[0].text).toBe('one two one')
})
test('Europe PMC retains article identity without a DOI', async () => {
  const result = await research(
    { ...approved, provider: 'Europe PMC' },
    async () =>
      Response.json({
        resultList: {
          result: [{ source: 'MED', id: '12', abstractText: 'abc' }],
        },
      }),
  )
  expect(result.records[0].url).toBe('https://europepmc.org/article/MED/12')
})
test('SubQ uses the last message and displays executed queries separately', async () => {
  const result = await research(
    {
      ...approved,
      provider: 'SubQ',
      acceptCharges: true,
      language: 'ja',
      files: ['private'],
    },
    async (url, opts) => {
      expect(opts.body).not.toContain('private')
      expect(JSON.parse(opts.body).tools[0].type).toBe('web_search_preview')
      return Response.json({
        output: [
          { type: 'message', content: [] },
          { type: 'web_search_call', action: { queries: ['a', 'b'] } },
          {
            type: 'message',
            content: [{ type: 'output_text', text: 'final' }],
          },
        ],
      })
    },
    { SUBQ_API_KEY: 'test' },
  )
  expect(result).toEqual({ answer: 'final', queries: ['a', 'b'] })
})
test('OPS authenticates separately and restricts family lookup to publication numbers', async () => {
  const env = { EPO_KEY: 'test', EPO_SECRET: 'test' }
  const calls = []
  const send = async (url, options) => {
    calls.push(url)
    if (calls.length === 1) return Response.json({ access_token: 'mock' })
    expect(options.headers.Authorization).toBe('Bearer mock')
    return new Response('<example/>')
  }
  await expect(
    research({ ...approved, provider: 'EPO family' }, send, env),
  ).rejects.toThrow()
  await research(
    { ...approved, query: 'EP1234567', provider: 'EPO family' },
    send,
    env,
  )
  expect(calls[1]).toEndWith('family/publication/epodoc/EP1234567/biblio')
})
test('history lookups reject paths and use separate credentials', async () => {
  for (const [provider, query, header] of [
    ['JPO', '1234567890', 'Authorization'],
    ['USPTO', '12345678', 'X-API-KEY'],
  ]) {
    const env = { JPO_ACCESS_TOKEN: 'jp', USPTO_API_KEY: 'us' }
    const send = async (url, options) => {
      expect(options.headers[header]).toBe(
        provider === 'JPO' ? 'Bearer jp' : 'us',
      )
      return Response.json({ events: [] })
    }
    await expect(
      research({ ...approved, provider, query: '../' + query }, send, env),
    ).rejects.toThrow()
    expect(
      (await research({ ...approved, provider, query }, send, env)).history
        .events,
    ).toEqual([])
  }
})
test('matching preserves exact first line and distinguishes missing evidence', () => {
  expect(
    compare('Intro\r\nA Portable archive', ['storage | portable', 'database']),
  ).toEqual([{ line: 2, quote: 'A Portable archive' }, null])
})

test('a patent revisit requires two distinct dated statements in chronological order', async () => {
  const { discover } = await import('./serendipity.mjs')
  const review = async (year) => {
    const notes = [
      { path: 'early.txt', text: 'In 2020 archival work stopped.' },
      { path: 'late.txt', text: 'In 2025 storage became available.' },
    ]
    const replies = [
      { ideas: ['Offline archive'] },
      {
        title: 'Offline archive',
        bridge: 'New storage addresses the archive problem.',
        question: 'Is the archive complete?',
        assessment: 'Review storage scope.',
        experiment: 'Check historical records.',
        earlierYear: '2020',
        laterYear: year,
        elements: [{name:'Storage',query:'archive storage',links:[
          {side:'support',index:1,relation:'direct',reason:'Storage became available.'},
        ]}],
        support: [
          { id: 1, kind: 'statement', concept: 'Obstacle' },
          { id: 2, kind: 'statement', concept: 'Change' },
        ],
        against: [],
        prior: [],
      },
    ]
    const profiles = []
    await discover(
      notes,
      1,
      async () => replies.shift(),
      'patent',
      [],
      profiles,
      [],
      [],
      'Offline archive',
    )
    return { profiles }
  }
  const {profiles} = await review('2025')
  expect(profiles).toHaveLength(1)
  expect(profiles[0].earlierYear).toBe('2020')
  expect(profiles[0].patentKeys).toEqual(['+ late.txt:1  “In 2025 storage became available.”'])
  expect((await review('2024')).profiles).toHaveLength(0)
})

import { patentAuth } from './patent-auth.mjs'
import { claimMap } from './claim-map.mjs'
test('sibling lookup isolates the selected service and never mixes incomplete credentials', () => {
  const read = (path) =>
    path === 'web/.env.local'
      ? {
          EPO_CONSUMER_KEY: 'k',
          EPO_CONSUMER_SECRET: 's',
          USPTO_API_KEY: 'u',
          OTHER: 'hidden',
        }
      : {
          JPO_IPDATA_ID: 'j',
          JPO_IPDATA_PASSWORD: 'p',
          JPO_BULK_PASSWORD: 'unused',
        }
  expect(patentAuth('EPO', {}, read)).toEqual({ EPO_KEY: 'k', EPO_SECRET: 's' })
  expect(patentAuth('JPO', {}, read)).toEqual({
    JPO_USERNAME: 'j',
    JPO_PASSWORD: 'p',
  })
  expect(patentAuth('USPTO', {}, read)).toEqual({ USPTO_API_KEY: 'u' })
  expect(patentAuth('EPO', { EPO_KEY: 'override' }, read)).toEqual({})
  expect(patentAuth('EPO', { SERENDIPITY_PARALLAX_AUTH: 'off' }, read)).toEqual(
    {},
  )
})
test('JPO password grant stays on the JPO host and quota responses are errors', async () => {
  const calls = []
  const send = async (url, opts) => {
    calls.push(url)
    if (calls.length === 1) return Response.json({ access_token: 'token' })
    expect(opts.headers.Authorization).toBe('Bearer token')
    return Response.json({ result: { statusCode: '203' } })
  }
  await expect(
    research({ approved: true, query: '2018227037', provider: 'JPO' }, send, {
      JPO_USERNAME: 'user',
      JPO_PASSWORD: 'pw',
    }),
  ).rejects.toThrow('203')
  expect(calls[0]).toBe('https://ip-data.jpo.go.jp/auth/token')
})
test('claim comparisons remove paths, invented quotes, duplicate and misattributed evidence', async () => {
  const item = {
    element: 0,
    document: 0,
    quote: 'An exact reference',
    rationale: 'example',
  }
  const input = {
    notes: [
      { path: 'private', text: 'title\nAn exact reference' },
      { text: 'Other records' },
    ],
    elements: ['reference'],
    method: 'tfidf',
    approved: true,
  }
  const result = await claimMap(input, async (task, corpus) => {
    expect(corpus).not.toContain('private')
    expect(corpus).not.toContain('Other records')
    return {
      matches: [
        { ...item, quote: 'Missing passage' },
        item,
        item,
        { ...item, document: 1 },
        { ...item, element: 5 },
      ],
    }
  })
  expect(result.matches).toEqual([{ ...item, line: 2 }])
  expect(result.excluded).toBe(4)
  expect(result.rejected.map(r => r.reason)).toEqual(['quotation','duplicate','invalid','invalid'])
  expect(result.rejected[2].document).toBeNull()
  await expect(claimMap({ ...input, approved: false })).rejects.toThrow()
})

import { checkedPatentStudy } from './replay.mjs'

test('patent replay separates missing input from unverified pairs across 16 conditions', async () => {
  const { runs } = checkedPatentStudy(
    await Bun.file(import.meta.dir + '/docs/patent-study-results.json').json(),
  )
  const rows = runs.flatMap((run) => run.summaries)
  expect(rows.filter((row) => !row.skipped)).toHaveLength(31)
  for (const [method, included, hits] of [
    ['full', 64, 63],
    ['tfidf', 47, 44],
  ]) {
    const selected = rows.filter((row) => row.method === method)
    expect(selected.reduce((n, row) => n + row.included, 0)).toBe(included)
    expect(selected.reduce((n, row) => n + row.hits, 0)).toBe(hits)
  }
  rows[0].input = []
  expect(() => checkedPatentStudy({ runs })).toThrow(
    'Inconsistent patent results',
  )
})

import { scoreLiterature } from './literature-study.mjs'

test('literature scoring separates retrieval, missing answers and mismatched findings', () => {
  const refs = [
    ['A', '0.78', '0.61', '0.99'],
    ['B', '0.98', '0.89', '1.08'],
  ]
  const quote = 'Relative risk 0.78 (95% confidence interval 0.61 to 0.99)'
  const notes = [{ path: 'A', text: quote }]
  const answer = { id: 0, direction: 'lower', quote }
  expect(scoreLiterature(notes, refs, [answer])).toEqual(['matched', 'outside'])
  expect(scoreLiterature(notes, refs, [])).toEqual(['missing', 'outside'])
  expect(
    scoreLiterature(notes, refs, [{ ...answer, direction: 'null' }]),
  ).toEqual(['direction', 'outside'])
  expect(
    scoreLiterature(notes, refs, [{ ...answer, quote: quote + '!' }]),
  ).toEqual(['unverified', 'outside'])
  expect(
    scoreLiterature(notes, [['A', '0.78', '0.60', '0.99']], [answer]),
  ).toEqual(['unverified'])
})

test('each recorded trial comparison has paired methods and traceable input membership', async () => {
  const { studies, rows } = await Bun.file(
    import.meta.dir + '/docs/literature-results.json',
  ).json()
  expect(rows.length).toBe(12)
  for (const [topic, study] of studies.entries())
    for (const index of study.queries.keys()) {
      const pair = rows.filter(
        (row) => row.topic === topic && row.index === index,
      )
      expect(pair.map((row) => row.method)).toEqual(['full', 'tfidf'])
      for (const row of pair) {
        expect(row.status.length).toBe(2)
        expect(row.input.length).toBeLessThanOrEqual(
          row.method === 'full' ? 14 : 8,
        )
        for (const [i, [id]] of study.refs.entries()) {
          expect(row.input.includes(id)).toBe(row.status[i] !== 'outside')
        }
      }
    }
})

import { literatureKeys } from './research.mjs'
test('literature identities match across databases despite DOI casing', () => {
  expect(literatureKeys({ doi: 'https://doi.org/10.1234/AB', pmid: '12' }))
    .toEqual(['doi:10.1234/ab', 'pmid:12'])
})
test('PubMed fetches only returned IDs and skips empty results', async () => {
  const urls = []
  const result = await research({ ...approved, provider: 'PubMed' }, async url => {
    urls.push(url)
    return urls.length === 1 ? Response.json({ esearchresult: { idlist: ['42'] } }) :
      new Response('<PubmedArticleSet/>')
  })
  expect(urls[1]).toEndWith('id=42')
  expect(result.articles).toBe('<PubmedArticleSet/>')
  expect(await research({ ...approved, provider: 'PubMed' },
    async () => Response.json({ esearchresult: { idlist: [] } }))).toEqual({ records: [] })
})
test('citation directions and body requests constrain identifiers', async () => {
  for (const [provider, filter] of [['Citing works','cites'],['References','cited_by']]) {
    let actual
    await research({ ...approved, provider, query: 'W123' }, async url => {
      actual = url.searchParams.get('filter')
      return Response.json({results: []})
    })
    expect(actual).toBe(filter + ':W123')
  }
  await expect(research({ ...approved, provider: 'PMC full text', query: '../foo' }))
    .rejects.toThrow('PMCID')
})
test('planning needs separate consent and never runs suggested queries', async () => {
  const body = { ...approved, provider: 'Savant planner', notes: 'private' }
  await expect(research(body)).rejects.toThrow('charges')
  let payload
  const result = await research({ ...body, acceptCharges: true }, async (_, options) => {
    payload = options.body
    return Response.json({ choices: [{ message: { content: '{"queries":["sleep quality"]}' } }] })
  }, { SUBQ_API_KEY: 'fixture' })
  expect(result.queries).toEqual(['sleep quality'])
  expect(payload).not.toContain('private')
})

test('reassessment scores source coverage separately from numeric evidence', async () => {
  const { scoreReassessment } = await import('./literature-study.mjs')
  const refs = [['42', '1.11', '0.80', '1.40'], ['43', '1.11', '0.80', '1.40']]
  const profile = {
    studyKeys: ['42:1  “1.11 (95% CI, 0.80 to 1.40)”', '43:1  “No difference”'],
    gap: 'Missing data',
  }
  expect(scoreReassessment(profile, refs)).toEqual({
    cited: [true, true], estimates: [true, false], fields: ['gap'],
  })
  expect(scoreReassessment(undefined, refs).cited).toEqual([false, false])
})

test('web search scopes public queries by discovery mode and excludes workspace data', async () => {
  for (const [lens, expected] of [['business', 'buyer demand'], ['patent', 'patent publications'], ['drug', 'human studies']]) {
    let request
    const response = await research({ ...approved, lens, provider: 'SubQ', acceptCharges: true, notes: 'PRIVATE_NOTE' },
      async (_, options) => {
        request = JSON.parse(options.body)
        return Response.json({
          output: [
            { type: 'web_search_call', status: 'completed', action: { query: 'public' } },
            { type: 'message', content: [{ type: 'output_text', text: 'lead' }] },
          ],
          usage: { input_tokens: 100, output_tokens: 5 },
        })
      }, { SUBQ_API_KEY: 'test' })
    expect(request.input).toContain(expected)
    expect(request.input).not.toContain('PRIVATE_NOTE')
    expect(response.tokens).toEqual({ input: 100, output: 5 })
    expect(response.queries).toEqual(['public'])
  }
})

test('a model answer without a completed web search cannot become a lead', async () => {
  await expect(research({ ...approved, provider: 'SubQ', acceptCharges: true },
    async () => Response.json({ output: [
      { type: 'web_search_call', status: 'failed' },
      { type: 'message', content: [{ type: 'output_text', text: 'unverified' }] },
    ] }), { SUBQ_API_KEY: 'test' })).rejects.toThrow('No completed web search')
})

test('link estimates include cache writes and avoid division by zero', async () => {
  const { linkMetrics } = await import('./replay.mjs')
  const rows = await Bun.file(import.meta.dir + '/docs/linkage-460.json').json()
  expect(new Set(rows.map(r => r.digest)).size).toBe(1)
  for (const [i, row] of rows.entries()) {
    const metrics = linkMetrics({ ...row, score: { links: [0, 1, 2] } })
    expect(metrics.usd).toBeCloseTo([0.010629, 0.944914, 1.350832][i], 6)
    expect(metrics.seconds).toBeCloseTo(row.ms / 3000)
    expect(linkMetrics({ ...row, score: { links: [] } }).perLink).toBeNull()
  }
})

test('public coverage ranks the best passage per document and preserves unmatched targets', async () => {
  const { coverage } = await import('./public-coverage.mjs')
  const notes = Array.from({length: 10}, (_, i) => ({path: String(i), text: 'match'}))
  notes.push({ path: 'missing', text: 'other' })
  const targets = ['0', '9', 'missing']
  const set = coverage(notes, targets, ['match'])
  expect(set.runs[0]).toEqual({query:'match', matched:10, ranks:[1,10,null]})
  expect(() => coverage(notes, ['unknown'], ['match'])).toThrow()
  const sets = await Bun.file(import.meta.dir + '/docs/public-coverage.json').json()
  expect(sets.map(s => s.size)).toEqual([100,37,497])
  expect(sets.map(s => s.runs[0].ranks.filter(n => n && n <= 8).length)).toEqual([1,1,0])
  expect(sets[2].runs[1].ranks).toEqual([1,7])
})

test('public release scoring separates citations from mere document coverage', async () => {
  const { checkMatches } = await import('./public-study.mjs')
  const quote = 'New utility: Advanced Paste'
  const notes = ['a','b','c'].map(path => ({path, text:quote}))
  const refs = ['a','b','c','d']
  const matches = [{document:0,quote},{document:1,quote},{document:2,quote:quote+'!'}]
  expect(checkMatches(notes,refs,matches,true)).toEqual(['matched','different','unverified','outside'])
  expect(checkMatches(notes,refs,[],false)).toEqual(['missing','missing','missing','outside'])
  expect(checkMatches(notes,refs,[{element:2,document:0,quote}],false)[0]).toBe('missing')
})

test('location decoding preserves source punctuation and rejects invalid and repeated IDs', async () => {
  const { numberedPassages, restoreLocations } = await import('./public-study.mjs')
  const passages = numberedPassages('Heading\r\n\nAdvanced Paste: “AI”\n', false)
  const hit = {document: 0, passage: 1}
  const result = restoreLocations([{passages}], {locations:[
    hit, hit, {...hit, document:1}, {...hit, passage:-1}, {...hit, passage:'1'}, null,
  ]}, false)
  expect(result.entries).toEqual([{document:0, quote:'Advanced Paste: “AI”'}])
  expect(result.rejected).toBe(5)
  expect(() => restoreLocations([], {}, true)).toThrow()
})

test('long sentences preserve a complete confidence interval across the window boundary', async () => {
  const { numberedPassages, restoreLocations } = await import('./public-study.mjs')
  const estimate = '0.98; 95% confidence interval [CI], 0.89 to 1.08'
  const text = 'a'.repeat(340) + estimate + 'b'.repeat(110)
  const passages = numberedPassages(text,true)
  expect(passages.every(p => text.includes(p) && p.length <= 350)).toBe(true)
  const {entries} = restoreLocations([{passages}], {locations:[
    {document:0,passage:1,direction:'null'}, {document:0,passage:1,direction:'invalid'},
  ]},true)
  expect(entries).toHaveLength(1)
  expect(entries[0].quote).toContain(estimate)
})

test('batch planning preserves document offsets and refuses an oversized single record', async () => {
  const { planBatches } = await import('./public-study.mjs')
  const notes = Array.from({length: 5},(_,i)=>({text:'record '+i+' '+ 'a'.repeat(2500)}))
  const batches = planBatches(notes,false,'feature',2100)
  expect(batches.length).toBeGreaterThan(1)
  expect(batches.flatMap(b=>b.decode({locations:Array.from({length:b.count},(_,document)=>({document,passage:0}))}).entries.map(e=>e.document))).toEqual([0,1,2,3,4])
  expect(()=>planBatches(notes,false,'feature',20)).toThrow('Single document')
})

test('cross-batch review rejects invalid indices and deduplicates repeated citations', async () => {
  const { selectEntries } = await import('./batch-study.mjs')
  const entries = [{document:7},{document:2}]
  expect(selectEntries(entries,{indices:[1,1,0]})).toEqual([entries[1],entries[0]])
  for (const id of [-1,2,0.5,'0']) expect(selectEntries(entries,{indices:[0,id]})).toBeNull()
  expect(selectEntries(entries,{})).toBeNull()
  expect(selectEntries(entries,{indices:[]})).toEqual([])
})

test('local product extraction keeps exact source text and document numbering', async () => {
  const { productCandidates } = await import('./batch-study.mjs')
  const notes = [{text:'No match'},{text:'Other line\n  New Advanced PASTE options!\n'}]
  expect(productCandidates(notes,'Advanced Paste')).toEqual([{document:1,quote:'  New Advanced PASTE options!'}])
})

test('automatic context respects explicit limits and scales for large literature collections', async () => {
  const { discoveryLimit, contextBytes, safeBytes } = await import('./vault.mjs')
  for (const lens of ['business','patent','drug']) {
    expect(discoveryLimit(lens,'auto',800000,100)).toBe(contextBytes)
    expect(discoveryLimit(lens,'safe',800000,100)).toBe(safeBytes)
  }
  expect(discoveryLimit('patent','auto',800000,100,'detailed')).toBe(contextBytes)
  expect(discoveryLimit('drug','auto',800000,19,'detailed')).toBe(contextBytes)
  expect(discoveryLimit('drug','auto',800000,100)).toBe(contextBytes)
  expect(discoveryLimit('drug','auto',800000,100,'detailed')).toBe(100000)
  expect(discoveryLimit('drug','auto',64000000,5000,'detailed')).toBe(1000000)
})

test('business filtering preserves line offsets and falls back for single-source or broad questions', async () => {
  const { matchingLines } = await import('./vault.mjs')
  const a = {path:'one.md',line:9,text:'Background\r\nAdvanced Paste release\r\nOther notes'}
  const b = {path:'two.md',line:1,text:'New advanced paste feature\nMore notes'}
  expect(matchingLines([a,b],'advanced paste')).toEqual([
    {path:a.path,line:10,text:'Advanced Paste release'},
    {path:b.path,line:1,text:'New advanced paste feature'},
  ])
  expect(matchingLines([a,a],'Advanced Paste')).toBeNull()
  expect(matchingLines([a,b],'Advanced Paste?')).toBeNull()
  expect(matchingLines([a,b],'')).toBeNull()
})

test('workflow coverage requires the original line and counts a reference only once', async () => {
  const { citationCoverage } = await import('./workflow-study.mjs')
  const source = [{path:'a',line:1,text:'First line\nAn exact claim in the second line'}]
  const report = ['  + a:2  “An exact claim”','  − a:2  “the second line”',
    '  + a:1  “An exact claim”','  + b:1  “Missing source”'].join('\n')
  expect(citationCoverage(source,['a','b'],report)).toEqual({citations:4,verified:2,cited:['a']})
})

test('focused patent exploration accepts two undated records while retaining source validation', async () => {
  const { analyze } = await import('./app.mjs')
  const notes = [
    {path:'one.txt',line:1,text:'The archive supports incremental updates.'},
    {path:'two.txt',line:1,text:'The index supports offline reading.'},
  ]
  const input = {lens:'patent',notes,patentTopic:'Offline archive',step:true}
  const review = {support:notes.map(n=>({path:n.path,quote:n.text})),against:[],
    assessment:'Limited evidence.',experiment:'Compare the original claims.'}
  const prior = [{ideas:['An offline archive']},review]
  const { discover } = await import('./serendipity.mjs')
  const stages = []
  const report = await discover(notes,1,async (task, corpus, stage)=>{
    expect(task).toContain(input.patentTopic)
    stages.push(stage)
    return prior.shift()
  },'patent',[],[],[],[],'',input.patentTopic)
  expect(stages).toEqual(['plan','patentReview'])
  expect(report).toContain('  + two.txt:1')
  for (const params of [{revisit:'Prior idea'},{count:2},{lens:'drug'},{patentTopic:'secret=synthetic'}])
    await expect(analyze({...input,...params})).rejects.toThrow()
})

test('unrated patent claims count once per accepted block including saved reports', async () => {
  const { acceptedCount } = await import('./vault.mjs')
  const block = 'Archive\n  + a:1  “First passage”\n  + b:1  “Other passage”'
  expect(acceptedCount({profiles:[],report:block+'\n\n'+block})).toBe(2)
  expect(acceptedCount({profiles:[],report:'No hypotheses supported by two distinct notes.'})).toBe(0)
})

test('patent charts use verified signed quotes, keep gaps and survive interactive export', async () => {
  const { discover } = await import('./serendipity.mjs')
  const { patentRows, offlineExplorer, readExplorer } = await import('./vault.mjs')
  const { payload } = await import('./subq.mjs')
  for (const stage of ['patentReview','patentTimelineIds','patentTimelineReview']) {
    const schema = payload('task','text',stage).response_format.json_schema.schema
    expect(schema.required).toContain('elements')
    expect(schema.properties.elements.items.properties.links.items.additionalProperties).toBe(false)
  }
  const notes = [
    {path:'a',line:7,text:'The archive uses a local index.'},
    {path:'b',line:1,text:'Updates are incremental.\nThe index needs a network.'},
  ]
  const support = notes.map(n=>({path:n.path,quote:n.text.split('\n')[0]}))
  const against = [{path:'b',quote:'The index needs a network.'}]
  const replies = [{ideas:['An offline index']},{
    support,against,assessment:'Check connectivity.',experiment:'Review original documents.',
    elements:[
      {name:'Local index',query:'local index',links:[
        {side:'support',index:0,relation:'direct',reason:'Index is local.'},
        {side:'support',index:0,relation:'direct',reason:'Duplicate.'},
      ]},
      {name:'Offline updates',query:'offline incremental updates',links:[
        {side:'support',index:1,relation:'related',reason:'No offline guarantee.'},
        {side:'against',index:0,relation:'challenge',conflict:'needs a network',reason:'Network is required.'},
        {side:'against',index:0,relation:'direct',reason:'Wrong side.'},
        {side:'support',index:42,relation:'direct',reason:'Invalid index.'},
      ]},
      {name:'Combined feature',query:'',links:[]},
    ],
  }]
  const profiles=[]
  const report=await discover(notes,1,async()=>replies.shift(),'patent',[],profiles)
  const {render}=await import('./report.mjs')
  const html=render(report,2,new Date(),'ja',[],profiles)
  expect(html).toContain('構成要件対比表')
  expect(html).toContain('直接の根拠 · a:7')
  expect(html).toContain('追加検索の候補 · offline incremental updates')
  const saved=readExplorer(await offlineExplorer('','Chart',report,profiles))
  const citations = [
    {path:'b',num:'2',sign:'−',quote:against[0].quote},
    {path:'a',num:'7',sign:'+',quote:support[0].quote},
    {path:'b',num:'1',sign:'+',quote:support[1].quote},
  ]
  const rows=patentRows(saved.profiles[0],citations)
  expect(rows.map(r=>r.direct)).toEqual([true,false,false])
  expect(rows[0].cells.get('a')).toHaveLength(1)
  expect(rows[1].cells.get('b').map(c=>c.relation)).toEqual(['related','challenge'])
  expect(rows[2].query).toBe('Combined feature')
  expect(patentRows(profiles[0],citations.slice(2))[0].direct).toBe(false)
})

test('rejected references cannot shift an element link to a surviving passage', async () => {
  const {patentChart}=await import('./serendipity.mjs')
  const chart=patentChart([{name:'Index',links:[
    {side:'support',index:0,relation:'direct',reason:'Rejected source'},
    {side:'support',index:1,relation:'related',reason:'Surviving source'},
  ]}],[{sourceIndex:1,located:'b:2  “An index”'}],[])
  expect(chart.patentRelations).toEqual(['related'])
})

test('excluded patent keeps only located passages and gaps through interactive export', async () => {
  const {discover} = await import('./serendipity.mjs')
  const {offlineExplorer,readExplorer,patentRows} = await import('./vault.mjs')
  const notes = [{path:'a',text:'An offline index supports incremental updates.'},
    {path:'b',text:'A cable is unavailable during transit.'}]
  const replies = [{ideas:['Different proposal']},{
    support:[{path:'a',quote:'fabricated'}, {path:'a',quote:notes[0].text}],
    against:[{path:'b',quote:notes[1].text}],
    elements:[{name:'Offline index',query:'offline index',links:[
      {side:'support',index:1,relation:'direct',reason:'Explicit index'}]},
      {name:'Cable',query:'transport cable',links:[
        {side:'support',index:1,relation:'unrelated',reason:'Index only'},
        {side:'against',index:0,relation:'challenge',conflict:'unavailable',reason:'Unavailable'}]}],
  }]
  const pending = []
  const report = await discover(notes,1,async()=>replies.shift(),'patent',[],[],[],pending,'','Original invention',true)
  const saved = readExplorer(await offlineExplorer('','Review',report,[],false,pending))
  expect(saved.pending[0].idea).toBe('Original invention')
  expect(JSON.stringify(saved.pending)).not.toContain('fabricated')
  const {chart,against} = saved.pending[0].patentEvidence
  expect(against).toHaveLength(1)
  const rows = patentRows(chart,notes.map((n,i)=>({path:n.path,num:1,quote:n.text,sign:i?'−':'+'})))
  expect(rows.map(r=>r.direct)).toEqual([true,false])
  expect(rows[1].query).toBe('transport cable')
  expect(chart.patentRelations).toEqual(['direct','unrelated','challenge'])
})

test('an unrelated citation cannot supply the second patent source', async () => {
  const {discover} = await import('./serendipity.mjs')
  const notes = [{path:'a',text:'The archive supports incremental updates.'},
    {path:'b',text:'The display has interchangeable cables.'}]
  const pending = []
  const replies = [{ideas:['Archive']},{support:notes.map(n=>({path:n.path,quote:n.text})),against:[],
    assessment:'Two records.',experiment:'Check.',elements:[{name:'Archive',links:[
      {side:'support',index:1,relation:'unrelated',reason:'Cable only'}]}]}]
  await discover(notes,1,async()=>replies.shift(),'patent',[],[],[],pending)
  expect(pending[0].reason).toContain('Unrelated')
})

test('fixed patent review retains located components even when the combination has no support', async () => {
  const {discover} = await import('./serendipity.mjs')
  const {patentRows,readExplorer,offlineExplorer} = await import('./vault.mjs')
  const {payload} = await import('./subq.mjs')
  const {chartSection} = await import('./report.mjs')
  const notes = [{path:'a',line:7,text:'Heading\nA ring supports the axle.'},
    {path:'b',line:1,text:'The plate contains a hinge.'}]
  const pending = []
  const stages = []
  const report = await discover(notes,1,async (task,body,stage)=>{
    stages.push(stage)
    if (stage==='patentParts') {
      expect(payload(task,body,stage).response_format.json_schema.schema.required).toContain('parts')
      expect(JSON.parse(body)[0].passages[1]).toEqual([2,'A ring supports the axle.'])
      return {parts:['Ring','Hinge'].map((name,i)=>({name,query:name,passages:[
        {id:i+2,relation:'direct',reason:'Explicit'},
        {id:100,relation:'direct',reason:'Invalid ID'},
      ]}))}
    }
    return {support:[],against:[],elements:[
      {scope:'component',name:'Ring',query:'axle ring',links:[]},
      {scope:'combination',name:'Ring and hinge',query:'hinged axle ring',links:[]},
    ]}
  },'patent',[],[],[],pending,'','Integrated ring and hinge',true)
  expect(stages).toEqual(['patentParts','patentReview'])
  const saved = readExplorer(await offlineExplorer('','Study',report,[],false,pending))
  expect(saved.pending[0].verifiedSupport).toEqual([])
  const chart = saved.pending[0].patentEvidence.chart
  expect(chart.patentPassages).toEqual(['a:8  “A ring supports the axle.”','b:1  “The plate contains a hinge.”'])
  const rows = patentRows(chart,[])
  expect(rows.filter(r=>r.direct).map(r=>r.name)).toEqual(['Ring','Hinge'])
  expect(rows.find(r=>r.combination)).toMatchObject({direct:false,query:'hinged axle ring'})
  expect(chartSection(chart,[],false)).toContain('No direct citation for the combination')
  chart.patentRows[0]='1'
  expect(patentRows(chart,[]).find(r=>r.combination).direct).toBe(false)
})

test('patent recheck locks criteria and revalidates history without sending old quotes in prompts', async () => {
  const {discover} = await import('./serendipity.mjs')
  const {patentRows,patentAssessment,offlineExplorer,readExplorer} = await import('./vault.mjs')
  const {chartSection} = await import('./report.mjs')
  const claim='Integrated hinge'
  const notes=[{path:'a',line:2,text:'The ring is attached.'},{path:'b',line:1,text:'A pivot.'}]
  const elements=['Ring','Pivot','Integrated'].map((name,i)=>({name,query:name,combination:i===2}))
  const links=[
    {row:0,path:'a',line:2,quote:notes[0].text,relation:'direct',reason:'Earlier'},
    {row:1,path:'b',line:1,quote:notes[1].text,relation:'related',reason:'Partial'},
    {row:2,path:'c',line:1,quote:'Removed evidence',relation:'direct',reason:'Missing source'},
  ]
  const pending=[]
  await discover(notes,1,async(task,body,stage)=>{
    expect(task+body).not.toContain('Removed evidence')
    expect(task).toContain('Ring')
    if(stage==='patentParts')return {parts:[{name:'Pivot',query:'New query',passages:[{id:2,relation:'direct',reason:'Pivot visible'}]}]}
    return {support:[],against:[],elements:[{name:'Invented fourth criterion',scope:'component',links:[]}]}
  },'patent',[],[],[],pending,'',claim,true,{claim,elements,links})
  const report='No hypotheses supported by two distinct notes.'
  const saved=readExplorer(await offlineExplorer('','Review',report,[],false,pending))
  const chart=saved.pending[0].patentEvidence.chart
  expect(chart.patentElements).toEqual(['Ring','Pivot','Integrated'])
  const result=patentAssessment(chart,patentRows(chart,[]))
  expect(result.links.map(l=>l.state)).toEqual(['Retained','Reclassified','Not found'])
  expect(result.verdict).toBe('Partially supported')
  expect(chartSection(chart,[],true)).toContain('原文未確認・判定対象外')
  expect(chartSection(chart,[],true)).toContain('部分的な裏付け')
  await expect(discover(notes,1,async()=>{throw Error('unexpected call')},'patent',[],[],[],[],'','Changed',true,{claim,elements,links})).rejects.toThrow('Invalid patent baseline')
})

test('patent evidence verdict requires direct coverage of every row and prioritizes challenges',async()=>{
  const {patentAssessment}=await import('./vault.mjs')
  const rows=[false,false,true].map(combination=>({combination,cells:new Map()}))
  const score=()=>patentAssessment({},rows).verdict
  const cite=(row,relation)=>rows[row].cells.set('a',[{citation:{path:'a',num:1,quote:'Passage'},relation,reason:'Reason'}])
  expect(score()).toBe('Unconfirmed')
  cite(0,'related')
  expect(score()).toBe('Unconfirmed')
  cite(0,'direct')
  cite(1,'direct')
  expect(score()).toBe('Partially supported')
  cite(2,'direct')
  expect(score()).toBe('Fully supported')
  cite(1,'challenge')
  expect(score()).toBe('Counterevidence found')
})

test('targeted patent review preserves other criteria without counting them as repeated', async () => {
  const {discover} = await import('./serendipity.mjs')
  const {patentRows,patentAssessment,offlineExplorer,readExplorer}=await import('./vault.mjs')
  const {chartSection}=await import('./report.mjs')
  const claim='Integrated hinge'
  const notes=[{path:'a',line:1,text:'The ring supports the hinge.\nA separate pivot is used.'}]
  const elements=['Ring','Pivot','Integrated'].map((name,i)=>({name,query:name,combination:i===2}))
  const links=notes[0].text.split('\n').map((quote,row)=>({row,path:'a',line:row+1,quote,reason:'Located',relation:'direct'}))
  const profiles=[],pending=[],rejected=[]
  const report=await discover(notes,1,async(task,body,stage)=>{
    expect(task).toContain('Ring')
    if(stage==='patentParts')return {parts:elements.slice(0,2).map((e,i)=>({...e,passages:[
      {id:i+1,relation:'direct',reason:'Explicit'},
    ]}))}
    expect(task).toContain('ONLY')
    expect(task).toContain('explicitly incompatible with the selected criterion itself')
    expect(task).not.toContain('Compare each distinguishing element')
    expect(task).not.toContain('Independently challenge this conjecture')
    return {elements:[],support:[],against:[],assessment:'Partial.',experiment:'Check the assembly.'}
  },'patent',rejected,profiles,[],pending,'',claim,true,{claim,elements,links,target:0})
  expect(rejected).toEqual([])
  expect(pending).toEqual([])
  expect(report).toContain(claim)
  const saved=readExplorer(await offlineExplorer('','Review',report,profiles))
  const chart=saved.profiles[0]
  expect(chart.patentPassages).toHaveLength(1)
  const assessment=patentAssessment(chart,patentRows(chart,[]))
  expect(assessment.verdict).toBe('Partially supported')
  expect(assessment.direct.size).toBe(2)
  expect(assessment.stability).toMatchObject({agreed:1,shared:1,union:1})
  expect(assessment.stability.consensus.map(l=>l.row)).toEqual([0])
  expect(chartSection(chart,[],false)).toContain('Only this criterion was rechecked · Ring')
})

test('stability compares consecutive observations and separates reclassification from agreement',async()=>{
  const {patentAssessment}=await import('./vault.mjs')
  const prior=['direct','related','direct','direct'].map((relation,i)=>JSON.stringify({
    row:0,path:'a',line:i+1,quote:'Excerpt',reason:'Earlier',relation,present:true,streak:i===3?0:1,
  }))
  const links=[1,2,4,5].map(num=>({citation:{path:'a',num,quote:'Excerpt',sign:'+'},relation:'direct',reason:'Current'}))
  const result=patentAssessment({patentHistory:prior},[{cells:new Map([['a',links]])}])
  expect(result.stability).toMatchObject({union:5,shared:2,agreed:1})
  expect(result.stability.consensus.map(l=>l.line)).toEqual([1])
})

test('patent context and unmatched conflict text cannot establish counterevidence', async()=>{
  const {patentChart}=await import('./serendipity.mjs')
  const {patentAssessment,patentRows}=await import('./vault.mjs')
  const {chartSection}=await import('./report.mjs')
  const ref=(quote,sourceIndex)=>({sourceIndex,quote,located:'record:'+(sourceIndex+1)+'  “'+quote+'”'})
  const context=[ref('A frame.',0),ref('An arch.',1)]
  const against=[ref('An open slot.',2)]
  const chart=patentChart([{name:'Support',links:[
    {side:'context',index:0,relation:'missing',reason:'No dimension.'},
    {side:'context',index:1,relation:'alternative',reason:'An arch <plate>.'},
    {side:'against',index:2,relation:'challenge',reason:'Closed.',conflict:'closed slot'},
  ]}],[],against,context)
  const result=patentAssessment(chart,patentRows(chart,[]))
  expect(result.verdict).toBe('Unconfirmed')
  expect(result.links.map(l=>l.relation)).toEqual(['missing','alternative','unverified'])
  expect(result.summary['Potential differences']).toHaveLength(1)
  expect(result.summary['Open questions']).toEqual(['Support'])
  const html=chartSection(chart,[],true)
  for (const label of ['記載不足','別構造','反証未確認','&lt;plate&gt;','An open slot.']) expect(html).toContain(label)
})

test('a recheck retains only contradictions with traceable conflict wording',async()=>{
  const {discover,patentChart}=await import('./serendipity.mjs')
  const {patentRows,patentAssessment}=await import('./vault.mjs')
  const claim='Integrated hinge'
  const notes=[{path:'a',line:1,text:'No pivot is allowed.'},{path:'b',line:1,text:'Ring.'}]
  const elements=['Pivot','Integrated'].map((name,i)=>({name,query:name,combination:i===1}))
  const quote=notes[0].text
  const chart=patentChart([{name:'Pivot',links:[{side:'against',index:0,relation:'challenge',
    reason:'Explicit exclusion',conflict:'No pivot'}]}],[],[{sourceIndex:0,quote,located:'a:1  “'+quote+'”'}])
  const rows=patentRows(chart,[{sign:'−',path:'a',num:1,quote}])
  const [link]=patentAssessment(chart,rows).links
  expect(link.conflict).toBe('No pivot')
  for (const conflict of [undefined,'','invented',link.conflict]) {
    const pending=[]
    await discover(notes,1,async(task,body,stage)=>stage==='patentParts'
      ? {parts:[{name:'Pivot',query:'Pivot',passages:[]}]}
      : {support:[],against:[],context:[],elements:[]},
    'patent',[],[],[],pending,'',claim,true,{claim,elements,links:[{...link,conflict}]})
    const saved=pending[0].patentEvidence.chart
    const result=patentAssessment(saved,patentRows(saved,[]))
    expect(result.verdict).toBe(conflict===link.conflict?'Counterevidence found':'Unconfirmed')
    expect(result.links[0].relation).toBe(conflict===link.conflict?'challenge':'unverified')
  }
})

test('fixed patent ratings distinguish omissions and alternatives from explicit contradictions',async()=>{
  const {fixedPatentRatings}=await import('./serendipity.mjs')
  const cases=[
    ['missing','The seat has a groove.','', 'missing'],
    ['alternative','A clip holds the plate.','', 'alternative'],
    ['challenge','The design excludes hinges.','excludes hinges','challenge'],
    ['challenge','A hinge is optional.','excludes hinges','unverified'],
    ['challenge','A hinge is optional.','','unverified'],
    ['missing','A slot.','slot','unverified'],
    ['related','A pivot.','','unverified'],
    ['direct','A joint.','','unverified'],
  ]
  const ratings=cases.slice(0,-1).map(([relation,,conflict],i)=>({id:i+1,relation,conflict,reason:'Source check'}))
  ratings.push({...ratings.at(-1)})
  const result=fixedPatentRatings(cases.map(([,quote])=>({quote})),ratings.reverse())
  expect(result.map(x=>JSON.parse(x).current)).toEqual(cases.map(c=>c[3]))
})

test('fixed patent rechecks lock only selected, located quotes and survive offline export',async()=>{
  const {discover}=await import('./serendipity.mjs')
  const {patentAssessment,patentRows,offlineExplorer,readExplorer}=await import('./vault.mjs')
  const {chartSection}=await import('./report.mjs')
  const claim='Frame'
  const notes=[{path:'p',line:1,text:'Ring.\nPivot.'}]
  const elements=['Ring','Pivot'].map(name=>({name,query:name,combination:false}))
  const links=['Ring.','Pivot.','Removed.'].map((quote,i)=>({row:i%2,path:'p',line:i+1,quote,reason:'Legacy',relation:'related'}))
  const pending=[]
  await discover(notes,1,async(task,body,stage)=>{
    if(stage==='patentParts')return {parts:[{name:'Ring',query:'Ring',passages:[]}]}
    expect(stage).toBe('patentPassageReview')
    expect(JSON.parse(body).fixedPassages).toEqual([{id:1,criterion:'Ring',conditions:['Ring'],path:'p',line:1,quote:'Ring.'}])
    expect(task).not.toContain('Ring.')
    expect(task).not.toContain('Removed.')
    expect(task).not.toContain('Legacy')
    return {support:[],against:[],elements:[],ratings:[{id:1,proofs:[],binding:'',alternative:'',context:'Ring.',reason:'<detail>',conflict:''}]}
  },'patent',[],[],[],pending,'',claim,true,{claim,elements,links:[...links,links[0]],target:0})
  const data=readExplorer(await offlineExplorer('','Review','No hypotheses supported by two distinct notes.',[],false,pending))
  const chart=data.pending[0].patentEvidence.chart
  const score=patentAssessment(chart,patentRows(chart,[]))
  expect(score.agreement).toEqual({total:1,compared:1,same:0})
  expect(score.verdict).toBe('Unconfirmed')
  expect(chartSection(chart,[],true)).toContain('関連情報 → 記載不足')
  expect(chartSection(chart,[],false)).toContain('&lt;detail&gt;')
})

test('long fixed-passage explanations preserve ratings without relaxing conflict validation', async()=>{
  const {fixedPatentRatings}=await import('./serendipity.mjs')
  const candidates=Array.from({length:3},()=>({quote:'No pivot allowed.'}))
  const ratings=['related','challenge','challenge'].map((relation,i)=>({
    id:i+1,relation,reason:'A'.repeat(2400),conflict:['','No pivot','missing phrase'][i],
  }))
  const result=fixedPatentRatings(candidates,ratings).map(s=>JSON.parse(s))
  expect(result.map(r=>r.current)).toEqual(['related','challenge','unverified'])
  expect(result[0].reason).toEqual('A'.repeat(499)+'…')
  expect(result[1].conflict).toBe('No pivot')
})

test('OPS preserves the publication kind for both document sections',async()=>{
  for(const section of ['description','claims']){
    const send=async url=>{
      if(url.endsWith('accesstoken'))return Response.json({access_token:'mock'})
      expect(url).toEndWith('/publication/docdb/CN.224810845.U/'+section)
      return new Response('<example/>')
    }
    const body={...approved,provider:'EPO '+section,query:'CN224810845U'}
    const env={EPO_KEY:'test',EPO_SECRET:'test'}
    await research(body,send,env)
    await expect(research({...body,query:'CN224810845U/other'},send,env)).rejects.toThrow()
  }
})

test('isolated audit sees only criterion and passage, never the previous rating or corpus',async()=>{
  const {auditPatentPassages}=await import('./serendipity.mjs')
  const result=await auditPatentPassages([{criterion:'Hinge',quote:'No hinge.',relation:'related',path:'private'}],
    async(task,body,stage)=>{
      expect(stage).toBe('patentAudit')
      expect(JSON.parse(body)).toEqual({fixedPassages:[{id:1,criterion:'Hinge',conditions:['Hinge'],quote:'No hinge.'}]})
      return {ratings:[{id:1,proofs:[],binding:'',alternative:'',context:'',conflict:'No hinge',reason:'Excluded'}]}
    })
  expect(result[0].current).toBe('challenge')
})

test('locked review reconstructs exact catalog lines and retains extracted passages beyond eight',async()=>{
  const {discover}=await import('./serendipity.mjs')
  const {patentRows}=await import('./vault.mjs')
  const notes=[{path:'patent',line:4,text:Array.from({length:10},(_,i)=>'Part '+i).join('\n')+'\n实用新型内容'}]
  const claim='Fold',elements=[{name:'Seat',query:'seat',combination:false},{name:'Combined',query:'fold',combination:true}]
  const profiles=[]
  const report=await discover(notes,1,async(task,body,stage)=>{
    if(stage==='patentParts')return {parts:[{name:'Seat',query:'seat',passages:Array.from({length:9},(_,i)=>({id:i+1,relation:'related',reason:'Part'}))}]}
    expect(stage).toBe('patentPassageReview')
    return {assessment:'Partial',experiment:'Check drawing',ratings:[],findings:[
      {criterion:2,passage:10,relation:'direct',reason:'Assembly'},
      {criterion:1,passage:11,relation:'direct',reason:'Heading only'},
      {criterion:1,passage:100,relation:'direct',reason:'Bad id'},
    ]}
  },'patent',[],profiles,[],[],'',claim,true,{claim,elements,links:[]})
  expect(report).toContain('patent:13  “Part 9”')
  expect(report).not.toContain('实用新型内容')
  expect(profiles[0].patentPassages).toHaveLength(9)
  expect(patentRows(profiles[0],[])[0].direct).toBe(false)
})

test('all twenty patent audit IDs are required and missing keys never shift other ratings',async()=>{
  const {payload}=await import('./subq.mjs')
  const {fixedPatentRatings}=await import('./serendipity.mjs')
  const fixedPassages=Array.from({length:20},(_,i)=>({id:i+1,criterion:'Joint',quote:'A ring.'}))
  for(const stage of ['patentAudit','patentPassageReview','patentFixedReview']){
    const request=payload('Review',JSON.stringify({fixedPassages}),stage)
    const schema=request.response_format.json_schema.schema.properties.ratings
    expect(schema.required).toEqual(fixedPassages.map(r=>'id'+r.id))
    expect(schema.additionalProperties).toBe(false)
  }
  const ratings={id20:{relation:'missing',reason:'Not stated',conflict:''}}
  const values=fixedPatentRatings(fixedPassages,ratings).map(x=>JSON.parse(x))
  expect(values.filter(r=>r.current==='unverified')).toHaveLength(19)
  expect(values.at(-1).current).toBe('missing')
})

test('one-piece construction alone does not establish merged load paths',async()=>{
  const {limitPatentEvidence,patentRows,patentAssessment}=await import('./vault.mjs')
  const {chartSection}=await import('./report.mjs')
  const name='Single-part load-path merger'
  const quote='连接架、安装筒、安装座与座管之间通过一体成型。'
  const line='CN:3  “'+quote+'”'
  const profile={lens:'patent',patentElements:[name],patentPassages:[line],patentKeys:['· '+line],
    patentRows:['0'],patentRelations:['direct'],patentReasons:['One piece.']}
  const score=patentAssessment(profile,patentRows(profile,[]))
  expect(score.verdict).toBe('Unconfirmed')
  expect(score.links[0]).toMatchObject({relation:'related',modelRelation:'direct',quote})
  expect(chartSection(profile,[],true)).toContain('荷重経路の統合を引用から確認できず')
  const history={patentHistory:[JSON.stringify({...score.links[0],relation:'direct'})]}
  expect(patentAssessment(history,patentRows({patentElements:[name]},[])).direct.size).toBe(0)
  for(const text of ['The crank transfers force to a wheel.', 'Both loads do not converge.', 'The housing is integrally formed.']){
    expect(limitPatentEvidence(name,text,{relation:'direct'}).relation).toBe('related')
  }
  for(const text of ['Both loads are transmitted through the same plate.', '两处载荷传递至同一构件。','両方の荷重が同一の部材に伝達される。']){
    expect(limitPatentEvidence(name,text,{relation:'direct'}).relation).toBe('direct')
    expect(limitPatentEvidence(name,text,{relation:'related'}).relation).toBe('related')
  }
  expect(limitPatentEvidence('One-piece housing',quote,{relation:'direct'}).relation).toBe('direct')
})

test('compound proof requires distinct condition IDs and a literal binding',async()=>{
  const {patentConditions,classifyFacts}=await import('./patent-facts.mjs')
  const conditions=patentConditions('Ring and hinge')
  expect(conditions).toEqual(['Ring','hinge'])
  expect(patentConditions('軸かつ歯車')).toEqual(['軸','歯車'])
  expect(patentConditions('Single-part load-path merger')).toHaveLength(3)
  const quote='Ring joined to hinge'
  const proofs=[{condition:1,span:'Ring'},{condition:2,span:'hinge'}]
  const rate=extra=>classifyFacts(conditions,quote,{proofs,binding:'',conflict:'',alternative:'',context:'',...extra})
  expect(rate({})).toBe('related')
  expect(rate({binding:'joined to'})).toBe('direct')
  expect(rate({binding:'separate'})).toBe('unverified')
  expect(rate({proofs:[proofs[0],proofs[0]]})).toBe('unverified')
  expect(rate({conflict:'not joined'})).toBe('unverified')
  expect(rate({proofs:[{condition:3,span:'Ring'}]})).toBe('unverified')
})

test('locked review derives coverage from exact facts in both passes',async()=>{
  const {discover}=await import('./serendipity.mjs')
  const {patentRows}=await import('./vault.mjs')
  const {chartSection}=await import('./report.mjs')
  const claim='Connector',name='Ring and hinge'
  const elements=[{name,query:'ring',combination:false},{name:claim,query:'joint',combination:true}]
  const notes=[{path:'p',line:1,text:'Ring on shaft.\nRing joined to hinge.'}]
  const partial={proofs:[{condition:1,span:'Ring'}],binding:'',alternative:'',context:'',conflict:'',reason:'Ring'}
  const profiles=[]
  await discover(notes,1,async(task,body,stage)=>{
    if (stage==='patentParts') return {parts:[{name,query:'ring',passages:[{id:1,...partial,relation:'direct'}]}]}
    expect(stage).toBe('patentPassageReview')
    return {assessment:'Joined',experiment:'Inspect',ratings:[],findings:[
      {...partial,criterion:1,passage:2,binding:'joined to',proofs:[...partial.proofs,{condition:2,span:'hinge'}]}
    ]}
  },'patent',[],profiles,[],[],'',claim,true,{claim,elements,links:[]})
  expect(profiles[0].patentRelations).toEqual(['direct','related'])
  expect(patentRows(profiles[0],[])[0].cells.get('p')[0].checks).toContain('hinge · —')
  expect(chartSection(profiles[0],[],false)).toContain('hinge · —')
})

test('frozen holdout replays independently and refuses mismatched inputs',async()=>{
  const {evaluatePatentRuns}=await import('./patent-evaluation.mjs')
  const score=evaluatePatentRuns()
  expect(score.same).toBe(20)
  expect(score.scores.map(s=>s.correct)).toEqual([19,19])
  const runs=structuredClone((await import('./docs/patent-holdout-results.json')).default)
  runs[1][0].quote='changed'
  expect(()=>evaluatePatentRuns(runs)).toThrow('Input mismatch')
})

test('separate variant disclosures recover partial evidence without inventing a binding',async()=>{
  const {fixedPatentRatings}=await import('./serendipity.mjs')
  const runs=(await import('./docs/patent-holdout-results.json')).default
  for (const run of runs) {
    const {conditions,quote,facts}=run[7]
    const replay=(text,fields)=>JSON.parse(fixedPatentRatings([{conditions,quote:text}],{id1:fields})[0])
    const recovered=replay(quote,facts)
    expect(recovered.current).toBe('related')
    expect(recovered.facts.proofs.map(p=>p.span)).toEqual(['a magnetic coupling','a flexible joint'])
    expect(replay(quote,{...recovered.facts,binding:quote}).current).toBe('related')
    expect(replay(quote.replace('has','does not have'),facts).current).toBe('unverified')
    expect(replay(quote,{...facts,conflict:'invented'}).current).toBe('unverified')
  }
})

test('locked extraction distinguishes missing answers from empty evidence arrays',async()=>{
  const {payload}=await import('./subq.mjs')
  const {discover}=await import('./serendipity.mjs')
  const claim='Assembly'
  const elements=['Ring','Seat',claim].map(name=>({name,query:name,combination:name===claim}))
  const run=parts=>discover([{path:'p',line:1,text:'Ring on shaft.'}],1,async(task,body,stage)=>{
    if (stage!=='patentParts') return {findings:[],ratings:[],assessment:'Check',experiment:'Check'}
    const schema=payload(task,body,stage).response_format.json_schema.schema.properties.parts
    expect(schema.required).toEqual(['id1','id2'])
    expect(schema.properties.id2.type).toBe('array')
    return {parts}
  },'patent',[],[],[],[],'',claim,true,{claim,elements,links:[]})
  await expect(run({id1:[]})).rejects.toThrow('Missing patent component response')
  await run({id1:[],id2:[]})
})

test('fixed ratings require a literal other subject before declaring unrelated',async()=>{
  const {fixedPatentRatings}=await import('./serendipity.mjs')
  const input=[{quote:'Cloth cover.',conditions:['Joint']}]
  const rate=otherSubject=>JSON.parse(fixedPatentRatings(input,{id1:{
    otherSubject,proofs:[],binding:'',context:'',alternative:'',conflict:'',reason:'Cover'
  }})[0]).current
  expect(rate('')).toBe('unverified')
  expect(rate('Fabric')).toBe('unverified')
  expect(rate('Cloth cover')).toBe('unrelated')
})

test('a matching property of another component cannot establish support',async()=>{
  const {fixedPatentRatings}=await import('./serendipity.mjs')
  const candidates=[{quote:'The beams are integrally formed.',conditions:['Integral bracket']}]
  const facts={binding:'',conflict:'',alternative:'',context:'',reason:'Different component',
    otherSubject:'beams',proofs:[{condition:1,span:'integrally formed'}]}
  const rate=entry=>JSON.parse(fixedPatentRatings(candidates,{id1:entry})[0]).current
  expect(rate(facts)).toBe('unverified')
  expect(rate({...facts,proofs:[]})).toBe('unrelated')
})

test('atlas separates located quotes, partial evidence, missing files and changed roles',async()=>{
  const {atlasStatus}=await import('./vault.mjs')
  const card={claim:'Test',profile:{}}
  const refs=['en/a','ja/a','b'].map(path=>({path,sign:'+',num:'1',quote:'A'}))
  expect(atlasStatus(card,refs.slice(0,2),[true,true])).toBe('insufficient')
  expect(atlasStatus(card,refs,[true,false,true])).toBe('unverified')
  expect(atlasStatus(card,refs,null)).toBe('saved')
  expect(atlasStatus(card,refs,[true,true,true])).toBe('verified')
  const contrary=[...refs,{...refs[2],sign:'−'}]
  expect(atlasStatus(card,contrary)).toBe('conflicting')
  expect(atlasStatus(card,contrary,null,{claim:'Test',citations:refs})).toBe('changed')
  expect(atlasStatus({...card,profile:{sourceNote:'Partial evidence'}},refs)).toBe('partial')
})

test('local comparators preserve paths and literal passages and cap results at eight',async()=>{
  const {compareInput}=await import('./vault.mjs')
  const notes=Array.from({length:70},(_,i)=>({path:String(i),line:1,text:i===69?'museum train storage':'storage ledger '+i}))
  for(const method of ['bm25','rerank','map-reduce']){
    const found=compareInput(notes,'museum train storage',method)
    expect(found[0]).toEqual(notes[69])
    expect(found.length).toBeLessThanOrEqual(8)
    expect(new Set(found.map(n=>n.path)).size).toBe(found.length)
    expect(compareInput(notes,'absent',method)).toHaveLength(0)
  }
})

test('public comparison preserves distinct query targets and reproducible hit counts',async()=>{
  const results=await Bun.file(import.meta.dir+'/docs/discovery-comparison.json').json()
  expect(results).toHaveLength(9)
  for(const r of results){
    expect(r.rows).toHaveLength(9)
    for(const row of r.rows){
      expect(row.paths.length).toBeLessThanOrEqual(8)
      expect(row.hits).toBe(r.targets.filter(id=>row.paths.includes(id)).length)
    }
  }
})

import {targetLeads} from './research.mjs'
import {radarArchive, readRadarArchive} from './vault.mjs'
test('screen merges identifiers across providers and preserves opposing passages',()=>{
  const result=targetLeads([
    {pmid:'12',provider:'PubMed',text:'ABC1 expression increased. DNA expression increased.'},
    {doi:'10.1/a',provider:'Crossref',text:'ABC1 inhibition failed.'},
    {doi:'10.1/A',pmid:'12',provider:'Europe PMC'},
    {url:'https://example.org',kind:'Registry',text:'ABC1 inhibitor study.'},
    {pmid:'34'},
  ])
  expect(result.unique).toBe(3)
  expect(result.missing).toBe(1)
  expect(result.candidates.map(t=>t.symbol)).toEqual(['ABC1'])
  expect(result.candidates[0].works).toBe(2)
  expect(result.candidates[0].passages.map(p=>p.signal)).toEqual(['mention','negative','registry'])
})
test('radar archives preserve multibyte paths and reject truncated content',async()=>{
  const archive=radarArchive([{path:'文書/a.md',file:new Blob(['前回'])}])
  expect(await (await readRadarArchive(archive)).get('文書/a.md').text()).toBe('前回')
  await expect(readRadarArchive(archive.slice(0,-1))).rejects.toThrow()
})

import {pairedPublicScores} from './public-study.mjs'
import {fixedDisagreements} from './patent-evaluation.mjs'
test('paired comparison rejects mixed input and duplicate output',()=>{
  const jobs=[{digest:'x',score:d=>d}]
  const pair=['A','B'].map(model=>({model,digest:'x',data:['matched']}))
  expect(pairedPublicScores(jobs,pair)[0].rows.length).toBe(2)
  expect(()=>pairedPublicScores(jobs,[...pair,pair[0]])).toThrow()
  expect(()=>pairedPublicScores(jobs,[pair[0],{...pair[1],digest:'y'}])).toThrow()
})
test('locked patent comparisons separate missing responses from opinion changes',async()=>{
  const {runs:[a,b]}=await Bun.file(import.meta.dir+'/docs/patent-40-64.json').json()
  const report=fixedDisagreements(a,{...b,fixed:b.fixed.toReversed()})
  expect(report.stable).toBe(15)
  expect(report.issues.filter(i=>i.issue==='incomplete')).toHaveLength(2)
  expect(()=>fixedDisagreements(a,{...b,fixed:b.fixed.slice(1)})).toThrow()
})

import {symbolAliases} from './research.mjs'
test('explicit alias groups keep literal quotes, negative wording and source provenance',()=>{
  const records=[
    {provider:'PubMed',pmcid:'PMC1',text:'ABC-1 expression increased.'},
    {provider:'PMC full text',pmcid:'PMC1',kind:'Article body',text:'ABC1 expression did not change.'},
    {provider:'Other',pmid:'2',text:'ABC1 expression increased.'},
  ]
  expect(targetLeads(records).candidates).toHaveLength(2)
  const report=targetLeads(records,symbolAliases('ABC1 ABC-1'))
  expect(report.unique).toBe(2)
  expect(report.bodies).toBe(1)
  expect(report.candidates).toHaveLength(1)
  expect(report.candidates[0].works).toBe(2)
  expect(report.candidates[0].passages[0]).toMatchObject({literal:'ABC1',signal:'negative',provider:'PMC full text'})
  expect(report.candidates[0].passages[1].sentence).toBe(records[0].text)
})
test('ambiguous mappings and malformed groups are rejected',()=>{
  expect(()=>symbolAliases('ABC1 ABC-1\nXYZ1 ABC-1')).toThrow()
  expect(()=>symbolAliases('ABC1')).toThrow()
  expect(()=>symbolAliases('ABC1 <script>')).toThrow()
})

import {publicationFlags,compareScreens} from './research.mjs'
test('standard identifiers merge resolver URLs and prefixed identifiers',()=>{
  expect(literatureKeys({doi:' DOI:10.1234/Mixed ',pmid:'https://pubmed.ncbi.nlm.nih.gov/123/',pmcid:'pmcid: pmc42',id:'nct12345678'}))
    .toEqual(['doi:10.1234/mixed','pmid:123','PMC42','NCT12345678'])
})
test('a retraction excludes every linked version while corrections remain visible',()=>{
  const text='ABC1 expression increased.'
  const report=targetLeads([
    {text,pmid:'1',doi:'10.1/A'}, {doi:'10.1/a',flags:publicationFlags(['RetractionIn'])},
    {text,pmid:'2',flags:publicationFlags(['ErratumIn'])},
    {text,pmid:'3',flags:publicationFlags(['Published Erratum'])},
  ])
  expect(report.publications.filter(p=>p.excluded)).toHaveLength(2)
  expect(report.candidates[0].works).toBe(1)
  expect(report.candidates[0].evidence.gaps).toContain('flagged')
})
test('opposing language in one publication is not a cross-publication conflict',()=>{
  const article={pmid:'42',url:'https://a',text:'ABC1 expression increased. ABC1 expression was not associated.'}
  const before={query:'demo',...targetLeads([article])}
  expect(before.candidates[0].evidence.mixed).toBe(false)
  const after={query:'demo',...targetLeads([article,{pmid:'43',url:'https://b',text:'ABC1 expression increased.'}])}
  expect(after.candidates[0].evidence.mixed).toBe(true)
  expect(compareScreens(before,after)[0].added).toEqual(['pmid:43'])
  expect(compareScreens(after,after)).toEqual([])
  expect(()=>compareScreens(before,{...after,query:'other'})).toThrow()
})

test('a notice identifies its original by PMID without sharing its citation identity',()=>{
  const result=targetLeads([
    {pmid:'11',text:'ABC1 expression increased.'},
    {pmid:'12',flags:['notice'],updates:[{key:'pmid:11',flag:'retracted'}]},
    {pmid:'13',text:'ABC1 expression increased.'},
  ])
  expect(result.publications[0].flags).toEqual(['retracted'])
  expect(result.unique).toBe(3)
  expect(result.candidates[0].works).toBe(1)
})

import {decisionReplay,distractors,retrievalAudit} from './discovery-study.mjs'
test('replay keeps matching decisions together and distinguishes missing permission',async()=>{
  const rows=await decisionReplay()
  expect(rows).toHaveLength(11)
  for(const [method,decision] of [['full','blocked'],['removed','unknown'],['permit','allowed']]){
    const peers=rows.find(r=>r.method===method).models
    expect(peers).toHaveLength(3)
    expect(peers.every(p=>p.decision===decision)).toBe(true)
  }
})
test('rare-line control keeps hidden clues but can no longer isolate them by document frequency',async()=>{
  const {rareLines}=await import('./decision-study.mjs')
  const {fixture,groups}=await import('./linkage-study.mjs')
  const notes=fixture(540).map(n=>({...n,path:String(n.index)}))
  const stories=groups.map(g=>({excerpts:g.map(quote=>({quote,index:notes.find(n=>n.text.includes(quote)).index}))}))
  const clean=retrievalAudit(notes,stories,rareLines)
  const noisy=retrievalAudit(distractors(notes),stories,rareLines)
  expect(clean.limited.complete).toBe(3)
  expect(noisy.rare.complete).toBe(3)
  expect(noisy.rare.documents).toBe(540)
  expect(noisy.limited.hits).toBe(0)
})
test('claim snapshots preserve selected paths only and reject references outside the archive',async()=>{
  const items=[{path:'a.md',file:new Blob(['a'])}]
  const claims=[{claim:'check',support:new Set(['a.md','private.md']),opposition:new Set()}]
  const snapshot=radarArchive(items,claims)
  const restored=[]
  await readRadarArchive(snapshot,restored)
  expect([...restored[0].paths]).toEqual(['a.md'])
  expect(await snapshot.text()).not.toContain('private.md')
  expect(await radarArchive(items).text()).not.toContain('check')
  await expect(readRadarArchive(new Blob(['Radar2\n{"index":[["a.md",1]],"links":[["test",["b.md"],[]]]}\na']))).rejects.toThrow()
})

import {noisyReplay} from './discovery-study.mjs'
test('rebuild challenge inputs and detect stale digests before showing results',async()=>{
  const records=await Bun.file(import.meta.dir+'/docs/discovery-noise.json').json()
  const runs=await noisyReplay(records)
  expect(runs[0].score.exact).toBe(9)
  expect(runs[0].score.links).toEqual([0,1,2])
  expect(runs.reduce((n,r)=>n+r.calls,0)).toBe(records.length)
  records.at(-1).digest='incorrect'
  await expect(noisyReplay(records)).rejects.toThrow('mismatch')
})

test('shuffled clues have 599 length-matched controls each and no stale shelf positions',async()=>{
  const {balancedArchive}=await import('./discovery-study.mjs')
  const {groups,score}=await import('./linkage-study.mjs')
  const seen = new Set()
  for(const seed of [17,43,101]){
    const notes=balancedArchive(groups,seed)
    const sizes=new Map()
    for(const {text} of notes){
      const key=[text.length,Buffer.byteLength(text),text.split('\n').length].join('/')
      sizes.set(key,(sizes.get(key)||0)+1)
    }
    expect([...sizes.values()]).toEqual(Array(9).fill(600))
    const ideas=groups.map(group=>({claim:'test',excerpts:group.map(quote=>{
      const matches=notes.filter(n=>n.text.includes(quote))
      expect(matches).toHaveLength(1)
      const {index}=matches[0]
      seen.add(index)
      return {index,quote}
    })}))
    expect(score(notes,{ideas}).links).toEqual([0,1,2])
    expect(notes).toEqual(balancedArchive(groups,seed))
  }
  expect(seen.size).toBe(27)
})

test('placement replay binds the task and corpus to the seed and stops on incomplete answers',async()=>{
  const {balancedReplay}=await import('./discovery-study.mjs')
  const {completeGroups}=await import('./linkage-study.mjs')
  const rows=await Bun.file(import.meta.dir+'/docs/discovery-balanced.json').json()
  const runs=await balancedReplay(rows)
  expect(runs.map(r=>r.name)).toEqual([17,43,101].slice(0,rows.length))
  for(const r of runs.slice(0,-1)) expect(completeGroups(r.result)).toBe(true)
  await expect(balancedReplay([{...rows[0],digest:'changed'}])).rejects.toThrow('digest mismatch')
  await expect(balancedReplay([{...rows[0],answer:{ideas:[]}}, {...rows[0],name:43}])).rejects.toThrow('trial order')
})

test('PowerToys replay separates source corrections from exact evidence and rejects period leakage',async()=>{
  const {validateForward,checkLater}=await import('./discovery-study.mjs')
  const replay=await Bun.file(import.meta.dir+'/docs/public-forward.json').json()
  validateForward(replay)
  const later=[{index:80,text:'same\nunique'},{index:81,text:'same'}]
  expect(checkLater(['same','unique','missing'].map(quote=>({index:90,quote})),later).map(e=>e.status))
    .toEqual(['Unverified','Source corrected','Unverified'])
  replay.runs[1].answer.excerpts[0].index=79
  expect(()=>validateForward(replay)).toThrow('period')
})

import { archive, blindPacket, evaluate, resolveLocations } from './integrity-study.mjs'
import { peerPrompt } from './integrity-peer.mjs'
test('blind judges see frozen criteria and only later records, never the first verdict',()=>{
  const records=Array.from({length:40},(_,i)=>({tag_name:'v'+i,published_at:new Date(2020,0,i+1).toISOString(),body:'\r\n  raw '+i+'  '}))
  const notes=archive(records.reverse())
  const p={claim:'A repeated pattern',confirm:'A visible event',falsify:'An opposite event',locations:['R1L2','R2L2'],verdict:'SECRET'}
  const packet=blindPacket(notes,p)
  expect(packet.records).toHaveLength(10)
  expect(peerPrompt({...packet,verdict:'SECRET'})).not.toContain('SECRET')
  expect(peerPrompt(packet)).not.toContain('R30L2')
  expect(resolveLocations(notes,['R1L2'])[0].quote).toBe('  raw 0  ')
  for(const bad of [{confirm:''},{falsify:p.confirm},{locations:['R31L2','R1L2']},{locations:['R1L2','R1L2']}]){
    expect(()=>blindPacket(notes,{...p,...bad})).toThrow()
  }
  const j={verdict:'mixed',reason:'both',support:['R31L2'],against:['R40L2']}
  expect(evaluate(packet,j)).toHaveLength(2)
  for(const bad of [{support:['R30L2']},{against:j.support},{against:[]},{verdict:'supported'}])
    expect(()=>evaluate(packet,{...j,...bad})).toThrow()
})

test('a later TypeScript patch cannot rescue the first patch and grouped IDs preserve conflicts',async()=>{
  const {assess,criterionAudit}=await import('./integrity-study.mjs')
  const records=[{tag:'v1.1.1',lines:{R31L1:'No specific changes for TypeScript 1.1.1 (Stable)'}},
    {tag:'v1.1.2',lines:{R32L1:'fixed issues query for Typescript 1.1.2 (Stable)'}}]
  expect(criterionAudit('TypeScript',records).status).toBe('unresolved')
  expect(criterionAudit('TypeScript',records.slice(1)).status).toBe('supported')
  const result=assess({records},{reason:'two',support:[],against:['R31L1; R32L1'],verdict:'mixed'})
  expect(result.verdict).toBe('inconsistent')
  expect(result.reported).toBe('mixed')
  expect(result.evidence).toHaveLength(2)
})
test('release tables distinguish empty cells from missing tables and complete hashes',async()=>{
  const {criterionAudit}=await import('./integrity-study.mjs')
  const audit=lines=>criterionAudit('PowerToys',[{lines}]).status
  const table={R31L1:'## Installer Hashes',R31L2:'|file|SHA256|',R31L3:'|---|---|'}
  expect(audit({})).toBe('unresolved')
  expect(audit({...table,R31L4:'|a||'})).toBe('supported')
  expect(audit({...table,R31L4:'|a|short|'})).toBe('unresolved')
  expect(audit({...table,R31L4:'|a|'+ 'a'.repeat(64)+'|'})).toBe('contradicted')
})

test('literal conditions require matching direction and collapse shared study identifiers',async()=>{
  const {conditionCheck}=await import('./vault.mjs')
  const p={confirmRule:'A change is recorded',rejectRule:'A reversal is recorded',confirmSpan:'recorded change',rejectSpan:'',ruleVerdict:'supported'}
  const refs=[{path:'a',quote:'PMID: 12345 recorded change',sign:'+'},{path:'b',quote:'PMID: 12345 different text',sign:'+'}]
  expect(conditionCheck(p,refs).families).toBe(1)
  expect(conditionCheck(p,refs).status).toBe('supported')
  expect(conditionCheck({...p,confirmSpan:'invented'},refs).status).toBe('inconsistent')
  expect(conditionCheck({...p,rejectRule:p.confirmRule},refs).status).toBe('missing')
  expect(conditionCheck({...p,ruleVerdict:'mixed'},refs).status).toBe('inconsistent')
  expect(conditionCheck({},refs).status).toBe('missing')
})

test('frozen public release replay rejects mutated grades and mismatched locks',async()=>{
  const {verifyScores}=await import('./release-benchmark.mjs')
  const [lock,scores]=await Promise.all(['release-lock','release-scores'].map(n=>Bun.file(import.meta.dir+'/docs/'+n+'.json').json()))
  expect(verifyScores(lock,scores).map(r=>r.hits)).toEqual([10,10])
  expect(()=>verifyScores({...lock,digest:'incorrect'},scores)).toThrow()
  scores.results[0].rows[0].actual='invalid'
  expect(()=>verifyScores(lock,scores)).toThrow()
})

test('all three discovery reports retain criteria through static and offline export',async()=>{
  const {discover}=await import('./serendipity.mjs')
  const {offlineExplorer,readExplorer}=await import('./vault.mjs')
  const {payload}=await import('./subq.mjs')
  const {render}=await import('./report.mjs')
  const notes=[{path:'a.md',text:'The first source confirms the observed change.'},{path:'b.md',text:'The second source documents a related change.'}]
  for(const lens of ['business','patent','drug']){
    const profiles=[]
    const report=await discover(notes,1,(t,b,s)=>{
      if(s==='plan')return {ideas:['The observed change']}
      const schema=payload(t,b,s).response_format.json_schema.schema
      for(const field of ['confirmRule','rejectRule','confirmSpan','rejectSpan','ruleVerdict'])
        expect(schema.required).toContain(field)
      return {support:notes.map(({path,text})=>({path,quote:text,kind:'statement',concept:'Evidence'})),
        against:[],prior:[],elements:[],context:[],title:'Change',assessment:'Check',experiment:'Read next',
        confirmRule:'An observed change',rejectRule:'A documented reversal',confirmSpan:'observed change',rejectSpan:'',ruleVerdict:'supported'}
    },lens,[],profiles)
    const saved=readExplorer(await offlineExplorer('','Check',report,profiles))
    expect(saved.profiles[0].checkedCount).toBe('2')
    expect(saved.profiles[0].rejectRule).toBe('A documented reversal')
    expect(render(report,2,new Date(),'en',[],profiles)).toContain('Condition and citation check · supported')
  }
})

test('semantic review strips source votes, requires consent and accounts for every citation',async()=>{
  const {reviewMeaning}=await import('./app.mjs')
  const pair={claim:'The result improved',confirm:'Result improved',reject:'Result declined',quotes:['First observation','Another observation'],verdict:'SECRET'}
  const input={pair,language:'en',consent:true}
  const rows=[{id:2,relation:'context',reason:'partial'},{id:1,relation:'supports',reason:'direct'}]
  const answer=await reviewMeaning(input,null,null,async(_,body)=>{
    expect(body).not.toContain('SECRET')
    return {rows}
  })
  expect(answer.rows.map(r=>r.id)).toEqual([1,2])
  await expect(reviewMeaning({...input,consent:false})).rejects.toThrow('Confirm')
  for(const bad of [rows.slice(1),[rows[0],rows[0]]]){
    await expect(reviewMeaning(input,null,null,async()=>({rows:bad}))).rejects.toThrow()
  }
})

test('impact depends on independent direct matches and invalidates stale reviews',async()=>{
  const {impactAssessment}=await import('./vault.mjs')
  const citations=['document A finds improvement','document B observes improvement'].map((quote,i)=>({quote,path:i+'.md',sign:'+'}))
  const p={confirmRule:'improvement observed',rejectRule:'decline observed',confirmSpan:'improvement',rejectSpan:'',ruleVerdict:'supported'}
  const rows=citations.map((c,i)=>({id:i+1,relation:'supports',reason:'direct'}))
  const key=JSON.stringify(['original',p.confirmRule,p.rejectRule,citations.map(c=>c.quote)])
  p.semantic=JSON.stringify({key,rows})
  expect(impactAssessment(p,citations,'original').status).toBe('review')
  expect(impactAssessment(p,citations,'original','1.md').status).toBe('hold')
  expect(impactAssessment(p,citations,'changed').status).toBe('unchecked')
  rows[1].relation='contradicts'
  p.semantic=JSON.stringify({key,rows})
  expect(impactAssessment(p,citations,'original').status).toBe('challenge')
})

test('cross-domain review binds fields to verified sources and rejects single-field evidence',async()=>{
  const {discover}=await import('./serendipity.mjs')
  const notes=[{path:'one.md',text:'Queue delays increased.'},{path:'two.md',text:'Preloading limits waiting.'}]
  for(const domains of [['Service','Engineering'],['Service','service']]){
    const profiles=[]
    await discover(notes,1,(_,body,stage)=>{
      if(stage==='plan')return {ideas:['Reduce queues']}
      expect(stage.startsWith('cross')).toBe(true)
      return {domains,bridge:'Prepare before demand',transferLimit:'Only when predictable',prior:[],against:[],
        support:notes.map(n=>({path:n.path,quote:n.text,kind:'statement',concept:'Delay'})),assessment:'Check',experiment:'Review'}
    },'connections',[],profiles)
    expect(profiles.length).toBe(domains[1]==='Engineering'?1:0)
  }
})

test('blind replay binds the reviewer to exact quotes without leaking release labels',async()=>{
  const {discoveryPacket,openPrompt}=await import('./blind-discovery.mjs')
  const {hashPacket}=await import('./integrity-study.mjs')
  const {lines,proposal,reviewDigest}=await Bun.file(import.meta.dir+'/docs/blind-results.json').json()
  const records=lines.map(({tag,id,quote})=>({tag,lines:{[id]:quote}}))
  const packet=discoveryPacket(records,proposal)
  expect(Object.keys(packet)).toEqual(['claim','confirm','reject','quotes'])
  expect(hashPacket(openPrompt(packet))).toBe(reviewDigest)
  for(const locations of [[...proposal.locations,proposal.locations[0]],['missing'],proposal.locations.slice(0,2)]){
    expect(()=>discoveryPacket(records,{...proposal,locations})).toThrow()
  }
  expect(()=>discoveryPacket(records,{...proposal,confirm:''})).toThrow()
  packet.quotes.reverse()
  expect(hashPacket(openPrompt(packet))).not.toBe(reviewDigest)
})

test('a follow-up cannot move to a different citation, review, fix or dependency',async()=>{
  const {checkFollowup}=await import('./blind-discovery.mjs')
  const read=name=>Bun.file(import.meta.dir+'/docs/blind-'+name+'.json').json()
  const proof=await read('followup')
  const study=await read('results')
  expect(()=>checkFollowup(study,proof)).not.toThrow()
  for(const overrides of [{parent:proof.commit},{source:'R6L11'},{version:'0.4.19'},{change:[]},{tags:proof.tags.toReversed()}]){
    expect(()=>checkFollowup(study,{...proof,...overrides})).toThrow()
  }
  expect(()=>checkFollowup({...study,reviewDigest:'stale'},proof)).toThrow()
  study.lines.find(l=>l.id===proof.source).quote+='!'
  expect(()=>checkFollowup(study,proof)).toThrow()
})

test('partition cuts preserve model rank and match literal clues across archive sizes',async()=>{
  const {replayBudget}=await import('./discovery-study.mjs')
  const {groups}=await import('./linkage-study.mjs')
  const stories=groups.map(g=>({excerpts:g.map(quote=>({quote}))}))
  const rows=await Bun.file(import.meta.dir+'/docs/discovery-noise.json').json()
  const [,merge]=await noisyReplay(rows)
  for(const n of [1,2,3]){
    const result=replayBudget(merge.partitions,stories,n)
    expect(result.map(g=>g.filter(r=>r.kept).length)).toEqual([n,n,n])
    for(const row of result.flat()){
      expect(rows[row.part].answer.indices[row.rank-1]).toBe(row.index)
      expect(row.kept).toBe(row.rank<=n)
    }
  }
  expect(()=>replayBudget(merge.partitions,stories,0)).toThrow()
  rows[1].answer.indices[0]=rows[1].answer.indices[1]
  await expect(noisyReplay(rows)).rejects.toThrow('Invalid partition IDs')
})

test('six-record alternatives cover every balanced subset and preserve ranked defaults',async()=>{
  const {shortlistAlternatives,replayBudget}=await import('./discovery-study.mjs')
  const [full,merged]=await noisyReplay(await Bun.file(import.meta.dir+'/docs/discovery-noise.json').json())
  const groups=replayBudget(merged.partitions,full.data.ideas,2)
  const options=shortlistAlternatives(groups)
  expect(new Set(options.map(o=>o.omit.join())).size).toBe(27)
  expect(options[0].kept).toEqual(groups.map(g=>g.map(r=>r.kept)))
  expect([0,1,2].map(n=>options.filter(o=>o.complete===n).length)).toEqual([6,18,3])
  for(const option of options){
    const chosen=groups.flat().filter((_,i)=>option.kept.flat()[i])
    expect([1,2,3].map(part=>chosen.filter(c=>c.part===part).length)).toEqual([2,2,2])
    const lines=merged.partitions.flat().filter(r=>chosen.some(c=>c.index===r.index)).flatMap(r=>r.lines)
    expect(full.data.ideas.filter(i=>i.excerpts.every(e=>lines.includes(e.quote))).length).toBe(option.complete)
  }
  groups[0][0]=groups[1][0]
  expect(()=>shortlistAlternatives(groups)).toThrow()
})

test('full-run replay rejects changed inputs, claims, usage and duplicated calls',async()=>{
  const {verifyFullRun}=await import('./linkage-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/linkage-runs.json').json()
  const row=verifyFullRun(data)
  expect(row.tokens).toBe(3815474)
  for(const field of ['calls','ms','tokens','cached','output']){
    row[field]++
    expect(()=>verifyFullRun(data)).toThrow('usage mismatch')
    row[field]--
  }
  const idea=row.data.ideas[0]
  const original=idea.claim
  idea.claim+='!'
  expect(()=>verifyFullRun(data)).toThrow('answer changed')
  idea.claim=original
  const digest=data.fullRun.digest
  data.fullRun.digest='unrelated'
  expect(()=>verifyFullRun(data)).toThrow('input or answer')
  data.fullRun.digest=digest
  data.rows.push(row)
  expect(()=>verifyFullRun(data)).toThrow('one recorded')
})

test('a post hoc expansion recovers the museum transfer missing from all original BM25 matches',async()=>{
  const {lexicalSearch}=await import('./vault.mjs')
  const {fixture}=await import('./linkage-study.mjs')
  const notes=fixture(17550).map(n=>({path:String(n.index),text:n.text}))
  const ranks=q=>{
    const results=lexicalSearch(notes,q,'bm25',notes.length)
    return [4876,10726,16576].map(position=>results.findIndex(r=>r.path===String(position-1))+1)
  }
  expect(ranks('地下展示 音声案内')).toEqual([1,2,0])
  expect(ranks('地下展示 音声案内 オフライン 再生')).toEqual([1,2,3])
  expect(lexicalSearch(notes.slice(0,10),'','keyword')).toEqual([])
})

test('matched partitions enforce early stopping and never score unsubmitted merges',async()=>{
  const {matchedReplay}=await import('./linkage-study.mjs')
  const {fixture,groups,selectTask,task,restoreRecords}=await import('./linkage-study.mjs')
  const {createHash}=await import('node:crypto')
  const notes=fixture(17550)
  const call=(id,input,data,merge=false)=>({id:'matched-'+id,ms:10,data,
    digest:createHash('sha256').update((merge?task:selectTask)+JSON.stringify(input)+(merge?'linkage':'selectRecords')).digest('hex'),
    usage:[{prompt_tokens:100,completion_tokens:20,total_tokens:120}]})
  const rows=[0,1,2].map(i=>{
    const part=notes.slice(5850*i,5850*(i+1))
    const indices=part.filter(n=>groups.flat().some(q=>n.text.includes(q))).map(n=>n.index)
    return call(i,part,{indices})
  })
  const selected=restoreRecords(notes,rows.map(r=>r.data))
  const ideas=groups.map(g=>({claim:'test',excerpts:g.map(quote=>({index:selected.find(n=>n.text.includes(quote)).index,quote}))}))
  rows.push(call('merge',selected,{ideas},true))
  const result=await matchedReplay(rows)
  expect(result.score.links).toEqual([0,1,2])
  expect(result.tokens).toBe(400)
  expect(result.hits).toEqual([3,3,3])
  await expect(matchedReplay(rows.slice(0,3))).rejects.toThrow('Missing matched step')
  rows[0].data.indices.pop()
  const stopped=await matchedReplay(rows.slice(0,1))
  expect(stopped.hits).toEqual([2])
  expect(stopped.score).toBeUndefined()
  await expect(matchedReplay(rows)).rejects.toThrow('continued')
  rows[0].data.indices.push(rows[0].data.indices[0])
  await expect(matchedReplay(rows)).rejects.toThrow('Invalid selected IDs')
  rows[0].digest='wrong'
  await expect(matchedReplay(rows)).rejects.toThrow('input mismatch')
})

test('released large split trial reproduces its three selections, usage and merged citations',async()=>{
  const {matchedReplay}=await import('./linkage-study.mjs')
  const calls=await Bun.file(import.meta.dir+'/docs/discovery-matched.json').json()
  const run=await matchedReplay(calls)
  expect(run.inputs).toEqual([1264601,1275585,1275606,2526])
  expect([run.ms,run.tokens,run.output,run.cached]).toEqual([110819,3818318,3892,0])
  expect(run.score.links).toEqual([0,1,2])
  expect([run.score.exact,run.score.unique,run.score.refs]).toEqual([9,9,9])
  calls[3].usage[0].total_tokens++
  await expect(matchedReplay(calls)).rejects.toThrow('usage mismatch')
})

test('unusual record selection ignores changing serial numbers and uses document frequency',async()=>{
  const {unusualRecords}=await import('./discovery-study.mjs')
  const notes=Array.from({length:30},(_,index)=>({index,text:'Inventory shelf '+index+' checked.\nNo changes.'}))
  notes[22].text+='\nTransfer playback at the next station.'
  expect(unusualRecords(notes,1)).toEqual([notes[22]])
  expect(unusualRecords(notes).length).toBe(12)
  expect(notes[0].index).toBe(0)
  expect(unusualRecords(notes.slice(0,10),2)).toEqual(notes.slice(0,2))
  expect(unusualRecords([])).toEqual([])
})

test('shortlist replays bind all three answers to the reduced model inputs', async()=>{
  const {balancedReplay}=await import('./discovery-study.mjs')
  const rows=await Bun.file(import.meta.dir+'/docs/discovery-shortlist.json').json()
  const runs=await balancedReplay(rows,true)
  expect(runs.map(r=>[r.name,r.result.links.length,r.result.exact])).toEqual([[17,3,9],[43,3,9],[101,3,9]])
  await expect(balancedReplay(rows)).rejects.toThrow('digest mismatch')
  await expect(balancedReplay(rows.slice(0,1),true)).rejects.toThrow('Missing shortlist')
})

test('PowerToys selection retains one cited release at 12 and all three at 53',async()=>{
  const {releaseRanking}=await import('./discovery-study.mjs')
  const forward=await Bun.file(import.meta.dir+'/docs/public-forward.json').json()
  const ranks=forward.runs[0].answer.excerpts.map(e=>forward.ranking.indexOf(e.index)+1)
  expect(ranks.sort((a,b)=>a-b)).toEqual([5,26,53])
  await expect(releaseRanking(forward,[])).rejects.toThrow('snapshot mismatch')
})

test('reduced PowerToys replay excludes unselected sources and prompt drift',async()=>{
  const {validateForward}=await import('./discovery-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/public-forward.json').json()
  const {reduced}=data
  expect(()=>validateForward({...data,reduced:{...reduced,task:'changed'}})).toThrow('Invalid reduced')
  reduced.answer.excerpts[0].index=data.ranking[12]
  expect(()=>validateForward(data)).toThrow('Invalid reduced')
})

test('release proxies separate same-line registration from menu mentions and deduplicate hotfix lines',async()=>{
  const {recurrenceChecks}=await import('./discovery-study.mjs')
  const fix='a (This was a hotfix for 0.8)'
  const rows=['context menu\nregistration','register context menus\nContext menu registration',
    fix+'\n '+fix,fix+'\nb '+fix,fix+'\nb (This was a hotfix for 0.7)']
  const result=recurrenceChecks(rows.map((text,index)=>({text,index,tag:'v0.9.1'})))
  expect(result.registration.map(n=>n.index)).toEqual([1])
  expect(result.menuMentions.map(n=>n.index)).toEqual([0])
  expect(result.hotfix.map(n=>n.index)).toEqual([3])
  expect(result.singleFix.map(n=>n.index)).toEqual([2,4])
  expect(result.hotfix[0].examples.map(n=>n.line)).toEqual([1,2])
})

test('public release verification follows displaced tags and fails on gaps or HTTP errors',async()=>{
  const {publicReleases}=await import('./discovery-study.mjs')
  const sources=[{tag:'v1'},{tag:'v2'}]
  const calls=[]
  const rows=await publicReleases(sources,async url=>{
    calls.push(url)
    return Response.json(calls.length===1
      ?[{tag_name:'v2'},...Array(99).fill({tag_name:'other'})]
      :[{tag_name:'v2'},{tag_name:'v1'}])
  })
  expect(calls.length).toBe(2)
  expect(calls[1]).toEndWith('&page=2')
  expect(rows.map(r=>r.tag_name)).toEqual(['v2','v1'])
  await expect(publicReleases(sources,async()=>Response.json([{tag_name:'v2'}]))).rejects.toThrow('v1')
  await expect(publicReleases(sources,async()=>new Response(null,{status:403}))).rejects.toThrow('HTTP 403')
})

test('PowerToys excerpts keep the original line and omit contributor profile suffixes',async()=>{
  const {recurrenceChecks}=await import('./discovery-study.mjs')
  for(const suffix of [' Thanks [@example](https://example.com)!',' by [@example](https://example.com).']){
    const text='Heading\nChanged the context menu.'+suffix
    const {menuMentions}=recurrenceChecks([{tag:'v1.2.0',index:0,text}])
    expect(menuMentions).toEqual([{index:0,line:2,quote:'Changed the context menu.'}])
  }
  const forward=await Bun.file(import.meta.dir+'/docs/public-forward.json').json()
  expect(JSON.stringify(forward.recurrence)).not.toContain('[@')
})

test('release scoring publishes only the first matching pull request URL',async()=>{
  const {gradeRelease}=await import('./release-benchmark.mjs')
  const url='https://github.com/cli/cli/pull/123'
  const notes=[{tag:'v1',lines:{R0L1:'change by @example in '+url+' and '+url+'4'}}]
  const [row]=gradeRelease(notes,'cli/cli',{release0:'R0L1'})
  expect(row.quote).toBe(url)
  expect(row.correct).toBe(true)
})

test('BM25 cutoff distinguishes a low-ranked citation from an unavailable passage',async()=>{
  const {compareInput,citationRanks}=await import('./vault.mjs')
  const notes=Array.from({length:12},(_,i)=>({path:String(i),line:1,text:'train audio'}))
  notes.push({path:'0',line:2,text:'separate detail'})
  const ranked=compareInput(notes,'train','bm25',Infinity)
  expect(ranked.slice(0,8)).toEqual(compareInput(notes,'train','bm25'))
  const refs=[{path:'0',num:1,quote:'train audio'},{path:'11',num:1,quote:'train audio'},
    {path:'0',num:2,quote:'separate detail'}]
  expect(citationRanks(ranked,refs)).toEqual([1,12,0])
  expect(citationRanks([],refs)).toEqual([0,0,0])
})

test('file expansion keeps the same BM25 ranking and restores only verified passages',async()=>{
  const {compareInput,citationRanks}=await import('./vault.mjs')
  const notes=[{path:'a',text:'rail'.padEnd(1199)+'\nunderground'},{path:'b',text:'museum'}]
  const ranked=compareInput(notes,'rail','bm25')
  const refs=[{path:'a',num:2,quote:'underground'},{path:'b',num:1,quote:'museum'},{path:'a',num:1,quote:'underground'}]
  expect(citationRanks(ranked,refs)).toEqual([0,0,0])
  expect(citationRanks(ranked,refs,notes)).toEqual([1,0,0])
})

test('wording checks group excerpts by path without joining gaps or interpreting denials',async()=>{
  const {wordingGaps}=await import('./vault.mjs')
  const notes=[{path:'a',text:'Ferry'},{path:'a',line:99,text:'No approved network'},
    {path:'b',line:4,text:'draft\nferry app'},{path:'b',line:78,text:'roved'},{path:'c',text:'approved'}]
  expect(await wordingGaps(notes,'ferry','Approved')).toEqual({scanned:3,
    matched:[{path:'a',subject:1,match:99}],missing:[{path:'b',subject:5,match:0}]})
  expect((await wordingGaps(notes,'unknown','approved')).missing).toHaveLength(0)
  expect((await wordingGaps(notes,'','approved')).matched).toHaveLength(2)
  expect(await wordingGaps(notes,'','approved',()=>false)).toBeNull()
})

test('replay of the Savant ferry check retains a revocation missed by literal lookup',async()=>{
  const {wordingGaps}=await import('./vault.mjs')
  const {constraintCandidates}=await import('./serendipity.mjs')
  const texts=[
  "On 4 May the port authority granted the ferry permission to operate its onboard wireless access point.",
  "On 5 May the port authority revoked that permission and prohibited onboard wireless operation on the ferry.",
  "On 6 May the ferry operator applied to restore permission. The application remains pending."
]
  const notes=texts.map((text,i)=>({path:String(i),text}))
  expect((await wordingGaps(notes,'ferry','approved')).missing).toHaveLength(3)
  const draft="Check whether the records establish the following point for this claim. Include paraphrases and explicit denials. Separate proposals from completed decisions. A missing phrase is not a denial.\nSubject · ferry\nPoint to check · approved\nClaim · The ferry is currently authorized to use onboard wireless."
  const saved=[
    {
      "index": 0,
      "quote": "On 4 May the port authority granted the ferry permission to operate its onboard wireless access point.",
      "status": "uncertain"
    },
    {
      "index": 1,
      "quote": "On 5 May the port authority revoked that permission and prohibited onboard wireless operation on the ferry.",
      "status": "opposes"
    },
    {
      "index": 2,
      "quote": "On 6 May the ferry operator applied to restore permission. The application remains pending.",
      "status": "uncertain"
    }
  ]
  const replay=await constraintCandidates(notes,draft,async(task,body,signal,usage,stage)=>{
    expect(stage).toBe('gap')
    expect(JSON.parse(body)).toEqual(texts.map((text,index)=>({index,text})))
    return {excerpts:saved}
  },true)
  expect(replay.excerpts.map(e=>[e.path,e.status])).toEqual([['0','uncertain'],['1','opposes'],['2','uncertain']])
})

test('dispatch joins require each of the three records and reject altered source quotes',async()=>{
  const {dispatch,overloads,gradeDispatch}=await import('./dispatch-study.mjs')
  for(const seed of [4391,91,43,103,7001]){
    const notes=dispatch(seed)
    const groups=overloads(notes)
    expect(groups).toHaveLength(1)
    const excerpts=groups[0].map(i=>({index:i,quote:notes[i].text}))
    const answer={ideas:[{claim:'Over capacity',excerpts}]}
    expect(gradeDispatch(notes,answer).correct).toBe(true)
    for(const {index} of excerpts){
      const partial=notes.filter(n=>n.index!==index)
      expect(overloads(partial)).toEqual([])
      expect(gradeDispatch(partial,answer).correct).toBe(false)
    }
    excerpts[0].quote+=' altered'
    expect(gradeDispatch(notes,answer).exact).toBe(false)
  }
})

test('dispatch replay keeps insufficient input separate from incomplete generation',async()=>{
  const {replayDispatch}=await import('./dispatch-study.mjs')
  const rows=await Bun.file(import.meta.dir+'/docs/dispatch.json').json()
  const results=replayDispatch(rows)
  expect(results.map(r=>r.recovered)).toEqual([true,false,null,null])
  expect(results[1].kept).toBe(0)
  expect(results[1].answer.ideas).toEqual([])
  expect(results[2].failure).toBe('length')
  rows[2].digest='changed'
  expect(()=>replayDispatch(rows)).toThrow('request mismatch')
})

test('large dispatch replay isolates local proof from the two length failures',async()=>{
  const {dispatchInput,dispatchProof,replayDispatch}=await import('./dispatch-study.mjs')
  const notes=dispatchInput('full',1024)
  const [proof]=dispatchProof(notes)
  expect(proof.sources.map(n=>n.index)).toEqual([958,1300,246])
  expect(proof.excess).toBe(1)
  expect(proof.withoutEach).toEqual([false,false,false])
  const rows=await Bun.file(import.meta.dir+'/docs/dispatch.json').json()
  expect(replayDispatch(rows).slice(2).map(r=>[r.budget,r.failure])).toEqual([[3000,'length'],[12000,'length']])
  rows[3].output=3000
  expect(()=>replayDispatch(rows)).toThrow('Invalid failed run')
})

test('the transfer case has a unique eligible museum independent of the scoring key',async()=>{
  const {transfer,groupedShortlist}=await import('./transfer-study.mjs')
  for(const seed of [73,147,512]){
    const {notes,key}=transfer(seed,1800)
    const valid=notes.filter(n=>n.text.includes('still loses')).flatMap(n=>{
      const name=n.text.split(' still')[0]
      const permission=notes.find(doc=>doc.text.startsWith(name+' permits '))
      return permission?[n.index,permission.index]:[]
    })
    const partners=notes.filter(n=>n.text.includes('Playback continued'))
    expect(valid).toHaveLength(2)
    expect(partners).toHaveLength(1)
    expect([...valid,partners[0].index].sort((a,b)=>a-b)).toEqual(key)
    const selected=groupedShortlist(notes)
    expect(selected).toHaveLength(12)
    expect(key.every(i=>selected.includes(notes[i]))).toBe(true)
  }
})

test('transfer replay distinguishes missing input, incomplete generation and exact recovery',async()=>{
  const {replayTransfer}=await import('./transfer-study.mjs')
  const rows=await Bun.file(import.meta.dir+'/docs/transfer.json').json()
  expect(replayTransfer(rows).map(r=>r.recovered)).toEqual([true,false,null,true])
  rows[3].answer.ideas[0].excerpts[0].quote+=' changed'
  expect(replayTransfer(rows)[3].recovered).toBe(false)
  rows[3].digest=rows[2].digest
  expect(()=>replayTransfer(rows)).toThrow('Invalid transfer')
})

test('lineage hides the header, references, URLs and email lines from the query', async () => {
  const { excerpt } = await import('./lineage-study.mjs')
  const input = 'PEP: 900\r\nReplaces: 612\r\n\r\nPEP 612\nuser@example.org\nhttps://example.org/pep-0612\nDetail'
  expect(excerpt(input)).toEqual({predecessor: 612, line: 2, text: 'PEP # Detail'})
  expect(excerpt(input.replace('Replaces: 612', 'Replaces: 612, 613')).predecessor).toBeNull()
  expect(excerpt('Title: Test\n\nReplaces: 601').predecessor).toBeNull()
})

test('lineage separates ranking coverage from model selection and rejects invalid answers', async () => {
  const { scoreLineage } = await import('./lineage-study.mjs')
  const { fingerprint } = await import('./dispatch-study.mjs')
  const data = await Bun.file(import.meta.dir + '/docs/lineage.json').json()
  expect(fingerprint(data.lock)).toBe('0628e6095a2eac12a11cefa93e2c82cd1554f7ebd9e5f830b18aa518ba3e368c')
  const scores = scoreLineage(data)
  expect(scores.map(s => [s.candidates, s.retained])).toEqual([[719,10],[74,9],[231,10]])
  expect(scores.map(s => s.hits)).toEqual([9,9,10])
  expect(scores[0].details.filter(d => d.rank === 1)).toHaveLength(4)
  const hidden = data.lock.pool.indexOf(665) + 1
  data.results[1].answer.q9 = hidden
  expect(() => scoreLineage(data)).toThrow('Unknown candidate')
  data.results[1].answer.q9 = 0
  expect(scoreLineage(data)[1].details[8].predicted).toBeNull()
  delete data.results[1].answer.q9
  expect(() => scoreLineage(data)).toThrow('Missing or mismatched result')
})

test('omitting a group removes translations and duplicates, keeping only remaining quote IDs', async () => {
  const { omissionStudy } = await import('./vault.mjs')
  const profile = {confirmRule:'Two direct observations', rejectRule:'Explicit correction'}
  const original = 'These two observations come from a single shared record.'
  const citations = [
    ['en/note.md',original], ['ja/note.md','Translation'], ['copy.md',original], ['extra.md','No correction'],
  ].map(([path,quote])=>({path,quote,sign:'+',num:1}))
  const study = omissionStudy(profile,'Test claim',citations)
  expect(study.groups.length).toBe(2)
  expect(study.sample(1).pair.quotes).toEqual(['No correction'])
  const answer = {supports:[1,2], contradicts:[], reason:'Two observations'}
  expect(()=>study.record(1,answer)).toThrow('first')
  study.record(0,answer)
  expect(()=>study.record(1,answer)).toThrow('Invalid')
  profile.omission = study.record(1,{...answer,supports:[],reason:'Missing observation'})
  expect(()=>study.record(1,answer)).toThrow('Already reviewed')
  expect(omissionStudy(profile,'Test claim',citations).results.get(1).status).toBe('unresolved')
  expect(omissionStudy(profile,'Changed claim',citations).results.size).toBe(0)
  expect(omissionStudy({...profile,rejectRule:'Changed'},'Test claim',citations).results.size).toBe(0)
  expect(omissionStudy(profile,'Test claim',citations.slice().reverse()).results.size).toBe(0)
  expect(()=>omissionStudy(profile,'Test claim',citations.slice(0,3)).sample(1)).toThrow('No remaining')
})

test('joint evidence verdict requires disjoint, in-range citation IDs and ignores a supplied label', async () => {
  const { jointVerdict } = await import('./vault.mjs')
  const check=(supports,contradicts)=>jointVerdict({supports,contradicts,reason:'Scope',status:'supported'},2)
  expect(check([2],[1]).status).toBe('mixed')
  expect(check([],[1]).status).toBe('contradicted')
  expect(check([],[]).status).toBe('unresolved')
  for (const invalid of [[1,1],[0],['1'],[3],[1.5],null])expect(()=>check(invalid,[])).toThrow()
  expect(()=>check([1],[1])).toThrow()
})

test('joint review checks consent and strips original judgments and omitted metadata', async () => {
  const { reviewMeaning } = await import('./app.mjs')
  const pair={claim:'Two issues',confirm:'Two events',reject:'A correction',quotes:['One issue']}
  const request={language:'ja',consent:true,pair:{...pair,omitted:'hidden',status:'supported',path:'private.md'}}
  let calls=0
  const run=body=>reviewMeaning(body,undefined,undefined,async(task,data,signal,usage,stage,options)=>{
    calls++
    expect(JSON.parse(data)).toEqual(pair)
    expect(stage).toBe('joint')
    expect(options.language).toBe('ja')
    expect(()=>options.onRetry()).toThrow()
    return {supports:[],contradicts:[],reason:'Only one'}
  },true)
  await expect(run({...request,consent:false})).rejects.toThrow()
  await expect(run({...request,pair:{...pair,quotes:[]}})).rejects.toThrow()
  await expect(run({...request,pair:{...pair,quotes:['password=sentinel']}})).rejects.toThrow()
  expect(calls).toBe(0)
  expect((await run(request)).status).toBe('unresolved')
  expect(calls).toBe(1)
})

test('PowerToys replay binds each omission to the exact request and verifies derived verdicts',async()=>{
  const { validateForward }=await import('./discovery-study.mjs')
  const forward=await Bun.file(import.meta.dir+'/docs/public-forward.json').json()
  validateForward(forward)
  expect(forward.joint.runs.map(r=>r.answer.status)).toEqual(['supported','unresolved','supported'])
  const changed=structuredClone(forward)
  changed.joint.runs[1].answer.status='supported'
  expect(()=>validateForward(changed)).toThrow('verdict mismatch')
  forward.runs[0].answer.excerpts[1].quote+=' edited'
  expect(()=>validateForward(forward)).toThrow('omission input mismatch')
})

test('a single lead uses only its own words and excludes the source group from rankings',async()=>{
  const {traceLead}=await import('./vault.mjs')
  const citations=[
    {path:'en/a',quote:'museum opening',sign:'+',num:2},
    {path:'ja/a',quote:'opening',sign:'+',num:1},
    {path:'b',quote:'storage is limited',sign:'+',num:3},
    {path:'c',quote:'carriage is too small',sign:'−',num:1}
  ]
  const notes=[
    {path:'en/a',text:'notes\nmuseum opening'},
    {path:'ja/a',text:'opening'},
    {path:'b',text:'museum\n'+'x'.repeat(1300)+'\nstorage is limited'},
    {path:'c',text:'carriage is too small'},
    {path:'extra',text:'museum inventory'},
  ]
  const result=traceLead(notes,citations,0)
  expect(result.count).toBe(2)
  expect(result.targets.map(t=>t.citation.path)).toEqual(['b','c'])
  expect(result.targets[0].rank).toBeGreaterThan(0)
  expect(result.targets[1].rank).toBe(0)
  expect(result.extra.map(r=>r.note.path)).toEqual(['extra'])
  expect(traceLead(notes.slice(1),citations,0)).toBeNull()
})

test('open proposal pilot keeps retrieval coverage separate from missing model answers',async()=>{
  const {replayPilot}=await import('./open-lineage.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/open-lineage.json').json()
  const {coverage,known,calls}=replayPilot(data)
  expect(coverage.map(r=>[r.records,r.available])).toEqual([[90,8],[96,10],[168,16]])
  expect(known.map(r=>r.available)).toEqual([17,33,36,37])
  expect(calls.filter(r=>r.status==='not run')).toHaveLength(11)
  expect(calls[0].status).toBe('length')
  expect(calls.every(r=>r.hits===null)).toBe(true)
  expect(()=>replayPilot({...data,attempt:{...data.attempt,status:'success'}})).toThrow()
})

test('proposal grading rejects pairs that cite records outside a shortlist',async()=>{
  const {gradePairs}=await import('./open-lineage.mjs')
  const {lock}=await Bun.file(import.meta.dir+'/docs/open-lineage.json').json()
  const request=lock.requests[2]
  const replacement=request.ids[0]
  const previous=lock.requests[0].ids.find(id=>!request.ids.includes(id))
  expect(()=>gradePairs(lock,request,{...request,answer:{pairs:[{replacement,previous}]}})).toThrow('Invalid pair')
})

test('following two leads can recover a quotation with no words in common',async()=>{
  const {traceLead}=await import('./vault.mjs')
  const citations=[
    {path:'start',num:1,quote:'railway'},
    {path:'end',num:1,quote:'underground museum'},
  ]
  const notes=[
    {path:'start',text:'railway'},
    {path:'transfer',text:'railway cache'},
    {path:'spare',text:'railway tracks'},
    {path:'end',text:'underground museum cache'}
  ]
  expect(traceLead(notes,citations,0).targets[0].rank).toBe(0)
  const route=traceLead(notes,citations,0,{},true)
  expect(route.targets[0].rank).toBe(3)
  expect(route.targets[0].via.path).toBe('transfer')
  expect(route.count).toBe(3)
})

test('follow-up ranking skips duplicate matches and handles empty input',async()=>{
  const {followLeads}=await import('./vault.mjs')
  expect(followLeads([],[])).toEqual([])
  const pool=['a','b','c','d','e'].map(path=>({path,text:'shared'}))
  const route=followLeads(pool,pool)
  expect(route.map(r=>r.note.path)).toEqual(['a','b','c','d','e'])
  expect(route.map(r=>r.via?.path)).toEqual([undefined,undefined,'a','b',undefined])
})

test('one-link trial scores only the frozen header direction, separately from later review',async()=>{
  const {replayOne}=await import('./open-lineage.mjs')
  const read=name=>Bun.file(import.meta.dir+'/docs/'+name+'.json').json()
  const pilot=await read('open-lineage')
  const setup=await read('one-link')
  const {rows,note}=replayOne(pilot,setup)
  expect(rows[0].links).toEqual([{replacement:292,previous:215,line:9}])
  expect(rows[0].retained).toEqual([0,0])
  expect(rows[3].links).toEqual([{replacement:12,previous:9,line:null}])
  expect(rows[3].hits).toBe(0)
  expect(note).toContain('officially deprecated and replaced')
  const changed=structuredClone(setup)
  changed.results[0].answer.previous=changed.results[0].answer.replacement
  expect(()=>replayOne(pilot,changed)).toThrow('Invalid pair')
  expect(()=>replayOne(pilot,{...setup,results:setup.results.slice(0,-1)})).toThrow()
})

test('follow-up search ranks are locked to the archive and independent of model scores',async()=>{
  const {replayOne}=await import('./open-lineage.mjs')
  const pilot=await Bun.file(import.meta.dir+'/docs/open-lineage.json').json()
  const setup=await Bun.file(import.meta.dir+'/docs/one-link.json').json()
  const {labels,paths,ranks}=replayOne(pilot,setup)
  const index=labels.findIndex(l=>l.replacement===443&&l.previous===245)
  expect(ranks[index]).toBe(452)
  expect(paths[index]).toEqual({rank:22,via:335})
  expect(paths.filter(p=>p.rank>0&&p.rank<=32)).toHaveLength(35)
  setup.paths[index].rank=1
  expect(()=>replayOne(pilot,setup)).toThrow('Invalid comparison inputs')
})

test('adaptive search fills 29 unique slots with fresh matches in rotation',async()=>{
  const {expand}=await import('./adaptive-study.mjs')
  const notes=Array.from({length:55},(_,i)=>({path:String(i+1),text:['first','second','third'][i%3]}))
  const ids=expand(notes,[1],{q1:'first',q2:'second',q3:'third'})
  expect(ids.slice(0,7)).toEqual([1,4,2,3,7,5,6])
  expect(ids.length).toBe(30)
  expect(new Set(ids).size).toBe(30)
  expect(()=>expand(notes,[1],{q1:'first',q2:'first',q3:'third'})).toThrow('Invalid queries')
  expect(()=>expand(notes,[1],{q1:'first',q2:'second',q3:'PEP 292'})).toThrow('Invalid queries')
  expect(()=>expand(notes,[1],{q1:'no',q2:'matches',q3:'anywhere'})).toThrow('Insufficient')
})

test('adaptive replay keeps the starting set, validates each answer and counts planning calls',async()=>{
  const {replayAdaptive}=await import('./adaptive-study.mjs')
  const pilot=await Bun.file(import.meta.dir+'/docs/open-lineage.json').json()
  const data=await Bun.file(import.meta.dir+'/docs/adaptive.json').json()
  const rows=replayAdaptive(pilot,data)
  expect(rows.map(row=>row.seed)).toEqual([17,43,101])
  expect(rows[0].trace.map(s=>s.count)).toEqual([32,61,90])
  expect(rows[0].trace.map(s=>s.available)).toEqual([0,1,3])
  expect(rows[0].input).toBe(7026+13294+19550)
  expect(rows[0].link).toEqual({replacement:12,previous:9,line:null})
  const changed=structuredClone(data)
  changed.trials[0].steps[1].ids[0]=changed.trials[0].steps[1].ids[1]
  expect(()=>replayAdaptive(pilot,changed)).toThrow()
  const final=data.trials[0].steps[2]
  final.answer.previous=pilot.lock.requests[0].ids.find(i=>!final.ids.includes(i))
  expect(()=>replayAdaptive(pilot,data)).toThrow()
})

test('body study repairs only a unique literal phrase within the supplied input', async () => {
  const {matchPassages,resolvePair} = await import('./body-study.mjs')
  const phrase = 'A distinct statement from the later proposal.'
  const first = 'An earlier proposal used another format.'
  const input = [{id:1,text:first},{id:2,text:'Other text'},{id:3,text:'Intro '+phrase}]
  const answer = {previous:1,replacement:2,oldQuote:first,newQuote:phrase}
  expect(matchPassages(input,answer)).toEqual([null,0])
  expect(resolvePair(input,answer)).toEqual({...answer,replacement:3})
  expect(answer.replacement).toBe(2)
  expect(resolvePair(input.slice(0,2),answer)).toEqual(answer)
  expect(resolvePair([...input,{id:4,text:phrase}],answer)).toEqual(answer)
  expect(resolvePair([...input.slice(0,2),{id:3,text:phrase+phrase}],answer)).toEqual(answer)
  expect(resolvePair(input,{...answer,newQuote:'A distinct'}).replacement).toBe(2)
  expect(resolvePair(input,{...answer,newQuote:first}).replacement).toBe(2)
  expect(resolvePair(input,{...answer,newQuote:phrase.toUpperCase()}).replacement).toBe(2)
})

test('729 body comparison keeps original IDs separate from the local correction and the header verdict', async () => {
  const {recordedBodies} = await import('./body-study.mjs')
  const rows = recordedBodies()
  expect(rows.map(r=>r.available)).toEqual([41,41,10,11])
  expect(rows.map(r=>r.rawMatches)).toEqual([1,2,2,2])
  expect(rows.map(r=>r.matched)).toEqual([2,2,2,2])
  expect(rows.map(r=>Boolean(r.original.line))).toEqual([false,false,false,true])
  expect(rows.map(r=>Boolean(r.link.line))).toEqual([true,false,false,true])
  expect(rows[0].original).toEqual({previous:722,replacement:640,line:null})
  expect(rows[0].link).toEqual({previous:722,replacement:723,line:15})
  expect(rows[0].moves).toEqual([{from:723,to:237,pep:640},null])
  expect(rows[0].matrix).toEqual([
    ['Phrase present','Phrase present'],['Phrase absent','Phrase absent'],
    ['File absent','File absent'],['Phrase absent','File absent']
  ])
  expect(rows[0].sources.map(s=>s.line)).toEqual([92,83])
})

test('body replay rejects a changed request, a duplicated correction and an out-of-input phrase', async () => {
  const {replayBodies} = await import('./body-study.mjs')
  const saved = await Bun.file(import.meta.dir+'/docs/body-study.json').json()
  for (const mutate of [
    data=>{data.plan[1].ids.reverse()},
    data=>{data.responses[0].digest=data.responses[2].digest},
    data=>{data.notes[0].sources[0].repeated=true},
    data=>{data.notes[0].coverage[2][0]=0},
    data=>{data.notes[0].raw[0]=0},
    data=>{data.notes[0].ids[0]=263},
    data=>{data.notes[0].coverage[1][1]=449}
  ]) {
    const data=structuredClone(saved)
    mutate(data)
    expect(()=>replayBodies(data)).toThrow()
  }
})

test('historical replay keeps the same eligible pool and scores only later replacements', async () => {
  const {recordedTime} = await import('./time-study.mjs')
  const {rows,pool,events,statuses} = recordedTime()
  expect(statuses.map(s=>s.pep)).toEqual(pool.map(s=>s.pep))
  expect(rows[2].choices[0].later.status).toBe('Withdrawn')
  expect(rows[2].choices[0].event).toBeNull()
  expect(pool.length).toBe(163)
  expect(events.map(e=>[e.previous,e.pep,e.status])).toEqual([[543,748,'Draft'],[601,765,'Final']])
  expect(rows.map(row=>row.choices.map(c=>c.pep))).toEqual([[533,406,400],[533,534,467],[536,568,312]])
  expect(rows.map(r=>r.hits)).toEqual([0,0,0])
  expect(rows.map(r=>r.input)).toEqual([1579053,58825,39189])
})

test('historical replay rejects a modified cutoff, missing choice or invalid reference', async () => {
  const {replayTime,checkPicks} = await import('./time-study.mjs')
  const saved = await Bun.file(import.meta.dir+'/docs/time-study.json').json()
  for (const mutate of [
    d=>{d.plan.future.links.pop()},
    d=>{d.statuses.reverse()},
    d=>{d.plan.pool[0].eligible=!d.plan.pool[0].eligible},
    d=>{d.responses[0].digest=d.responses[1].digest},
    d=>{delete d.responses[0].answer.third},
    d=>{d.responses[0].answer.first.passage++},
    d=>{d.responses[0].answer.first=d.responses[0].answer.second}
  ]) {
    const data=structuredClone(saved)
    mutate(data)
    expect(()=>replayTime(data)).toThrow()
  }
  const {answer,refs}=saved.responses[0]
  const input=refs.map(r=>({id:r.id,eligible:true,text:r.passage+'|'+r.sample}))
  expect(checkPicks(input,answer)).toHaveLength(3)
  input[0].eligible=false
  expect(()=>checkPicks(input,answer)).toThrow()
})

test('a query hint changes which passages survive two searches across the same archive', async () => {
  const {replaySearch,proposalNames} = await import('./deep-search.mjs')
  const [open,hinted] = replaySearch()
  const titles=proposalNames()
  expect(open.rounds[0].files.every(id=>titles[id]?.trim())).toBe(true)
  expect(titles[460]).toBe('Add binary interpolation and formatting')
  expect(open.rounds[0].files).toEqual(hinted.rounds[0].files)
  expect(open.rounds.map(r=>r.files.length)).toEqual([729,26,21])
  expect(hinted.rounds.map(r=>r.files.length)).toEqual([729,22,10])
  expect(open.rounds[2].kept).toEqual(['Absent','Absent'])
  expect(hinted.rounds[2].kept).toEqual(['Exact phrase','Exact phrase'])
  expect(open.rounds[2].result.checked).toEqual({previous:460,replacement:461,line:null})
  expect(hinted.rounds[2].result.checked).toEqual({previous:722,replacement:723,line:15})
  expect([open.total,hinted.total]).toEqual([116227,112092])
  for (const t of [open,hinted]) {
    const {result}=t.rounds[2]
    expect(result.backwards).toBe(false)
    expect(result.refs.filter(r=>r.line)).toHaveLength(2)
  }
})

test('search replay rejects the failed pilot IDs, injected files and missing stages', async () => {
  const {replaySearch,route} = await import('./deep-search.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/deep-search.json').json()
  expect(()=>route(data.trials[1].steps[1].ids,data.initial.hinted.answer)).toThrow()
  for(const mutate of [
    d=>{d.plan.hint=''},
    d=>{d.trials[0].steps.pop()},
    d=>{d.trials[1].steps[1].ids.unshift(800)},
    d=>{d.trials[0].steps[2].coverage[0]=0},
    d=>{d.trials[0].steps[2].score.after[1]=-1},
    d=>{d.trials[1].steps[1].response.answer=d.initial.hinted.answer}
  ]){
    const changed=structuredClone(data)
    mutate(changed)
    expect(()=>replaySearch(changed)).toThrow()
  }
})

test('surrounding text stays within one verified span in the original selection', async () => {
  const {citationContext}=await import('./vault.mjs')
  const ref={path:'A.md',num:'23',quote:'exact passage'}
  const note={path:'A.md',text:'earlier\nThe exact passage is here\nlater',line:22}
  expect(citationContext([note],ref)).toEqual({before:'earlier\nThe ',after:' is here\nlater',clippedStart:false,clippedEnd:false})
  expect(citationContext([note],ref,3)).toEqual({before:'he ',after:' is',clippedStart:true,clippedEnd:true})
  expect(citationContext([note],{...ref,num:22})).toBeNull()
  expect(citationContext([note],{...ref,path:'B.md'})).toBeNull()
  expect(citationContext([{...note,text:'earlier\nexact passage exact passage'}],ref)).toBeNull()
  expect(citationContext([note,{...note,text:'different\nOther exact passage'}],ref)).toBeNull()
  expect(citationContext([{...note,text:'earlier\n𠮷exact passage𠮷'}],ref,1).after).toBe('𠮷')
  expect(citationContext([note],{...ref,quote:'passage is here\nlater'}).after).toBe('')
})

test('report search compares all citations across queries including lost counterevidence', async () => {
  const {searchEvidence,searchCutoff}=await import('./vault.mjs')
  const notes=[
    {path:'a',text:'rail delay'},
    {path:'b',text:'rail support'},
    {path:'c',text:'museum project'},
  ]
  const ref=(path,quote,sign='+')=>({path,num:1,quote,sign})
  const cards=[
    {citations:[ref('a','delay','−'),ref('b','support')]},
    {citations:[ref('b','support'),ref('c','project')]},
    {citations:[]},
  ]
  const first=searchEvidence(notes,cards,'rail')
  expect(first.count).toBe(2)
  expect(searchCutoff(first.rows,8,'passage')).toEqual({complete:1,eligible:2,found:3,total:4,missing:0})
  const next=searchEvidence(notes,cards,'museum support')
  expect(next.rows[0][0]).toEqual({verified:true,file:0,passage:0})
  expect(next.rows[1].every(r=>r.passage>0)).toBe(true)
  expect(searchCutoff(next.rows,1,'file').complete).toBe(0)
  expect(searchCutoff(next.rows,8,'file').complete).toBe(1)
  expect(searchCutoff(first.rows,8,'passage').found).toBe(3)
})

test('report search distinguishes the ranked excerpt, other text and unavailable locations',async()=>{
  const {searchEvidence,searchCutoff}=await import('./vault.mjs')
  const notes=[{path:'資料',text:'列車 '+ ' '.repeat(1200)+'\n制約条件',line:14}]
  const cards=[{citations:[{path:'資料',num:15,quote:'制約条件'}]},
    {citations:[{path:'資料',num:14,quote:'制約条件'}]}]
  const result=searchEvidence(notes,cards,'列車')
  expect(result.rows).toEqual([[{verified:true,file:1,passage:0}],[{verified:false,file:0,passage:0}]])
  expect(searchCutoff(result.rows,8,'file')).toEqual({complete:1,eligible:2,found:1,total:2,missing:1})
  expect(searchCutoff(result.rows,8,'passage').found).toBe(0)
  expect(searchCutoff(searchEvidence(notes,cards,'unknown').rows,Infinity,'file').found).toBe(0)
})

test('citation routes cross multiple hypotheses, reroute after removal and keep isolated nodes out',async()=>{
  const {evidenceNetwork,citationRoute}=await import('./vault.mjs')
  const cards=[['ab','ac'],['ab','bd'],['ac','cd'],['bd','cd'],['elsewhere']].map((paths,index)=>({
    index,profile:{},citations:paths.map(path=>({path,num:1,sign:'+',quote:path}))
  }))
  const {frontier}=evidenceNetwork(cards)
  const path=omitted=>citationRoute(frontier,0,3,new Set(omitted))
  expect(path([]).steps.map(s=>s.path)).toEqual(['ab','bd'])
  expect(path(['ab']).steps.map(s=>s.path)).toEqual(['ac','cd'])
  expect(path(['ab','cd'])).toEqual({connected:false,steps:[],reached:[0,2]})
  expect(path([]).reached).toEqual([0,1,2,3])
  expect(citationRoute(frontier,0,0).steps).toEqual([])
})

test('network distinguishes same location from reused text, and supports a positive-only view',async()=>{
  const {evidenceNetwork,citationRoute}=await import('./vault.mjs')
  const ref=(num,sign)=>({path:'same',num,quote:'Words in the source',sign})
  const {frontier}=evidenceNetwork([[ref(1,'+')],[ref('1','−')],[ref(2,'−')]].map((citations,index)=>({index,profile:{},citations})))
  expect(citationRoute(frontier,0,1).steps[0].mixed).toBe(true)
  expect(citationRoute(frontier,0,2).steps[0].mixed).toBe(false)
  expect(citationRoute(frontier,0,1,new Set(),true).connected).toBe(false)
  expect(citationRoute(frontier,0,2,new Set(['same'])).reached).toEqual([0])
})

test('a hub shared by 200 hypotheses makes one direct hop and does not duplicate visits',async()=>{
  const {evidenceNetwork,citationRoute}=await import('./vault.mjs')
  const ref={path:'hub',num:1,quote:'Repeating',sign:'+'}
  const {frontier}=evidenceNetwork(Array.from({length:200},(_,index)=>({index,profile:{},citations:[ref,ref]})))
  const route=citationRoute(frontier,1,199)
  expect(route.reached.length).toBe(200)
  expect(route.steps.length).toBe(1)
  expect(route.steps[0].left.length).toBe(2)
})

test('a complete chain needs four distinct IDs in order and one verified quotation per ID',async()=>{
  const {gradeChain}=await import('./chain-study.mjs')
  const yes=[true,true,true,true]
  expect(gradeChain([241,314,345,566],yes).grounded).toBe(true)
  expect(gradeChain([241,314,345,426],yes).grounded).toBe(true)
  expect(gradeChain([566,345,314,241],yes).complete).toBe(false)
  expect(gradeChain([241,314,314,345],yes).complete).toBe(false)
  expect(gradeChain([241,314,345,566],[true,false,true,true]).grounded).toBe(false)
})

test('the truncated chain attempt is unscored and neither short arm was called',async()=>{
  const {replayChain}=await import('./chain-study.mjs')
  const rows=replayChain()
  expect(rows.map(r=>r.status)).toEqual(['length','not run','not run'])
  expect(rows.every(r=>r.score===null)).toBe(true)
  expect(rows[0].referencePaths).toEqual([[241,314,345,426],[241,314,345,566]])
  expect(rows[2].referencePaths).toEqual([[241,314,345,566]])
  const record=await Bun.file(import.meta.dir+'/docs/chain-study.json').json()
  record.runs.push(record.runs[0])
  expect(()=>replayChain(record)).toThrow()
})

test('minimum source removals match exhaustive cuts for every filter and omission in a shared network',async()=>{
  const {citationRoute,sourceCut,evidenceNetwork}=await import('./vault.mjs')
  const paths=[['hub','a','b'],['hub','a','c'],['b','d'],['c','d','hub'],['c','a']]
  const {frontier}=evidenceNetwork(paths.map((files,index)=>({index,profile:{},
    citations:files.map(path=>({path,num:1,sign:path==='hub'&&index===3?'−':'+',quote:path}))})))
  const subsets=Array.from({length:2**frontier.length},(_,mask)=>new Set(frontier.filter((_,i)=>mask&(1<<i)).map(f=>f.path))).sort((a,b)=>a.size-b.size)
  for(const supporting of [false,true])for(const omitted of subsets)for(const a of [0,1,2,3]){
    const connects=more=>citationRoute(frontier,a,4,new Set([...omitted,...more]),supporting).connected
    const files=sourceCut(frontier,a,4,omitted,supporting)
    expect(connects(files)).toBe(false)
    expect(files.length).toBe(subsets.find(s=>!connects(s)).size)
  }
  expect(sourceCut(frontier,0,0)).toEqual([])
})

test('a shared file survives search only if each side still has a verified citation in scope',async()=>{
  const {rankedNetwork,sourceCut}=await import('./vault.mjs')
  const cards=[0,1].map(index=>({index,profile:{},citations:[{path:'one',num:index+1,sign:'+',quote:'Line '+index}]}))
  const ranks=[1,0].map(passage=>[{verified:true,file:1,passage}])
  const cut=scope=>sourceCut(rankedNetwork(cards,ranks,1,scope),0,1)
  expect(cut('passage')).toEqual([])
  expect(cut('file')).toEqual(['one'])
  ranks[1][0].verified=false
  expect(cut('file')).toEqual([])
})

test('second-stage evidence preserves order and refuses unselected, repeated or invalid record IDs', async()=>{
  const {orderedRecords}=await import('./chain-study.mjs')
  const records=[1,2,3,4,5].map(id=>({id,text:'Document '+id}))
  const selected=records.slice(0,4)
  const restore=b=>orderedRecords(selected,{a:2,b,c:3,d:1},records)
  expect(restore(4).map(r=>r.id)).toEqual([2,4,3,1])
  for (const b of [0,1,5,'4',null]) expect(restore(b)).toEqual([])
})

test('earliest connected rank follows an indirect path before a later direct match and honors exclusions',async()=>{
  const {firstConnectedRank}=await import('./vault.mjs')
  const cards=[['x','z'],['x','y'],['y','z']].map((files,index)=>({index,
    citations:files.map(path=>({path,sign:index===2&&path==='y'?'−':'+'}))}))
  const rows=cards.map(c=>c.citations.map(ref=>({file:{x:2,y:12,z:30}[ref.path],passage:ref.path==='z'?30:0,verified:true})))
  const rank=(omit=[],positive=false,scope='file')=>firstConnectedRank(cards,rows,scope,0,2,new Set(omit),positive)
  expect(rank()).toBe(12)
  expect(rank(['y'])).toBe(30)
  expect(rank([],true)).toBe(30)
  expect(rank([],false,'passage')).toBe(30)
  expect(rank(['y','z'])).toBeNull()
  rows[2][0].verified=false
  expect(rank()).toBe(30)
})

test('split recording retains the failed opening selection and both separately grounded responses',async()=>{
  const {replaySplit}=await import('./chain-study.mjs')
  const record=replaySplit()
  const [full,short,similar]=record.runs
  expect(short.score).toBeNull()
  expect(short.check).toBeUndefined()
  expect(full.score.ids).toEqual([241,314,345,566])
  expect(full.score.ids).toEqual(similar.score.ids)
  expect(full.check.digest).toBe(similar.check.digest)
  expect(full.check.answer).not.toEqual(similar.check.answer)
  short.score=similar.score
  expect(()=>replaySplit(record)).toThrow()
})

test('search flags support without verified opposing quotes and calculates the exact recovery cutoff',async()=>{
  const {citationBalance}=await import('./vault.mjs')
  const refs=['+','−','−'].map(sign=>({sign}))
  const ranks=[2,9,12].map(file=>({file,passage:file,verified:true}))
  expect(citationBalance(refs,ranks,8,'file')).toEqual({oneSided:true,completeAt:12})
  expect(citationBalance(refs,ranks,9,'file').oneSided).toBe(false)
  expect(citationBalance(refs,ranks,1,'file').oneSided).toBe(false)
  ranks[2].passage=0
  expect(citationBalance(refs,ranks,8,'passage').completeAt).toBeNull()
  expect(citationBalance(refs,ranks,8,'file').completeAt).toBe(12)
  ranks[1].verified=ranks[2].verified=false
  expect(citationBalance(refs,ranks,8,'file')).toEqual({oneSided:false,completeAt:null})
  expect(citationBalance([],[],8,'file')).toEqual({oneSided:false,completeAt:null})
})

test('five-pair scoring counts a directed header once, only inside the current input',async()=>{
  const {scoreBreadth}=await import('./breadth-study.mjs')
  const {lock:{pool}}=await Bun.file(import.meta.dir+'/docs/open-lineage.json').json()
  const [a,b,c]=[241,314,345].map(n=>pool.indexOf(n)+1)
  const call={status:'answered',answer:{old1:a,new1:b,old2:a,new2:b,old3:b,new3:a,old4:b,new4:c,old5:0,new5:0}}
  const result=scoreBreadth([a,b],call)
  expect(result.matches).toBe(1)
  expect(result.picks.map(p=>p.state)).toEqual(['matched','duplicate','unconfirmed','invalid','abstained'])
  expect(scoreBreadth([a,b,c],call).matches).toBe(2)
  expect(scoreBreadth([a,b],{status:'length',usage:{output:16000}}).matches).toBeNull()
  expect(()=>scoreBreadth([a,b],{status:'length',usage:{output:15999}})).toThrow()
  expect(()=>scoreBreadth([a,b],{status:'answered',answer:{old1:a}})).toThrow()
})

test('a repeated match is one distinct link and a truncated answer supplies no slots',async()=>{
  const {breadthSummary,replayBreadth}=await import('./breadth-study.mjs')
  const first=replayBreadth()[0]
  const [full,short]=breadthSummary([first,first,{method:'neighbors',matches:null,picks:[]}])
  expect(full.slots).toBe(10)
  expect(full.matches).toBe(2)
  expect(full.distinct).toEqual(['431 → 615'])
  expect(short).toEqual({method:'neighbors',attempts:1,answered:0,slots:0,matches:null,distinct:null})
  const data=await Bun.file(import.meta.dir+'/docs/breadth.json').json()
  data.calls.pop()
  expect(()=>replayBreadth(data)).toThrow()
})

test('the cue selector keeps a late replacement phrase without exceeding its excerpt budget',async()=>{
  const {cueText}=await import('./breadth-study.mjs')
  const input='Intro. '+('detail. '.repeat(100))+'This replaces PEP ###. '+('Appendix. '.repeat(120))
  const result=cueText(input)
  expect(result.length).toBeLessThanOrEqual(600)
  expect(result).toContain('replaces PEP ###')
  expect(result.startsWith('Intro.')).toBe(true)
  expect(cueText('Short')).toBe('Short')
})

test('decision replay checks the assigned source, contiguous span, length and explicit abstention',async()=>{
  const {checkDecision,directRule}=await import('./switch-study.mjs')
  const answer={syntax:'unknown',syntaxStart:0,syntaxEnd:0,privateBuild:'yes',privateBuildStart:187,privateBuildEnd:189,indexUpload:'no',indexUploadStart:193,indexUploadEnd:195}
  const later=[187,188,189,193,195].map(n=>[n,String(n)])
  const states=data=>checkDecision(answer,data).map(r=>r.state)
  expect(states({later})).toEqual(['abstained','located','invalid'])
  expect(states({earlier:later})).toEqual(['abstained','invalid','invalid'])
  expect(directRule(checkDecision(answer,{later})[1])).toBe(true)
  expect(directRule({...checkDecision(answer,{later})[1],start:138,end:152})).toBe(false)
  expect(directRule({...checkDecision(answer,{later})[1],value:'no'})).toBe(false)
  answer.syntaxStart=1
  expect(states({later})[0]).toBe('invalid')
  answer.privateBuildEnd=203
  expect(states({later:Array.from({length:17},(_,i)=>[187+i,'x'])})[1]).toBe('invalid')
  delete answer.privateBuildStart
  expect(()=>checkDecision(answer,{later})).toThrow()
})

test('recording replay rejects altered selections and checks the ablation independently',async()=>{
  const {switchReport,checkDecision,directRule}=await import('./switch-study.mjs')
  const saved=await Bun.file(import.meta.dir+'/docs/switch.json').json()
  const data={earlier:[],later:[]}
  for (let i=1;i<601;i++){
    data.earlier.push([i,'line'])
    if(i<187||i>195)data.later.push([i,'line'])
  }
  const answer=checkDecision(saved.calls[3].answer,data)
  expect(answer.map(a=>a.value)).toEqual(['no','yes','unknown'])
  expect(answer.map(directRule)).toEqual([true,false,false])
  saved.calls[4].digest='changed'
  expect(()=>switchReport('.',saved)).toThrow('Changed recording')
})

import { concordance, dossiers, replayLifecycle, scorePaths, shortlist } from './lifecycle-study.mjs'
const historyPath = { identifier:'old_option', early:19, deprecated:2, removed:46, migration:'Check the new default.' }
const historyRows = ["What's new in Django", "Features deprecated in", "Features removed in"].map((title,i)=>({
  id:[19,2,46][i],version:['1.9','1.10','2.0'][i],title,heading:'Forms',text:'The old_option has changed.'
}))
const schedule = '.. _deprecation-removed-in-2.0:\nSee <deprecated-features-1.10>\nThe old_option will go away.'
test('three ordered releases with a matching schedule score once even when a path repeats',()=>{
  const paths=scorePaths(historyRows,{paths:[historyPath,historyPath]},schedule)
  expect(paths.map(p=>p.matched)).toEqual([true,false])
  expect(paths[0].timeline.line).toBe(3)
  const rows=[...historyRows,{id:55,version:'1.9',title:'Notes',heading:'Other',text:'Unrelated'}]
  expect(shortlist(rows).map(x=>x.id)).toEqual([19,2,46])
  expect(shortlist(rows,120)).toEqual([])
})
test('release checks reject unavailable evidence, reordered citations and unrelated schedules',()=>{
  const grade=(rows,ref,p=historyPath)=>scorePaths(rows,{paths:[p]},ref)[0]
  expect(grade(historyRows.slice(1),schedule).located).toBe(false)
  expect(grade(historyRows,schedule,{...historyPath,removed:19}).matched).toBe(false)
  expect(grade(historyRows,schedule.replace('1.10','1.9')).matched).toBe(false)
  expect(grade(historyRows,schedule.replace('2.0','3.0')).matched).toBe(false)
  expect(grade(historyRows,schedule.replace('old_option','old_option_2')).matched).toBe(false)
  expect(grade(historyRows,schedule,{...historyPath,identifier:'option'}).literal).toBe(false)
  expect(grade(historyRows.map(r=>({...r,version:'2.0'})),schedule).located).toBe(false)
})
test('the identifier index counts distinct paragraphs and omits one-off names',()=>{
  const records=historyRows.map(r=>({...r,heading:'FormField',text:r.text+' old_option'}))
  expect(concordance(records)).toEqual({old_option:[19,2,46],FormField:[19,2,46]})
  expect(concordance(records.slice(1))).toEqual({})
})
test('grouping keeps both incompatible senses of a shared name for the reader',()=>{
  const rows=[{...historyRows[1],id:32,text:'old_option now requires a list.'},...historyRows]
  expect(dossiers(rows).map(d=>d.deprecated.map(r=>r.id))).toEqual([[32,2]])
  expect(dossiers(rows.slice(1,-1))).toEqual([])
  expect(dossiers(rows.map(r=>r.version==='1.10'?{...r,version:'2.1'}:r))).toEqual([])
})
test('the recorded Django comparison distinguishes the argument deadline from the method deadline',()=>{
  const data=replayLifecycle()
  const mixed=data.indexed.results[0].paths.find(p=>p.identifier==='assertFormsetError')
  expect([mixed.literal,mixed.matched]).toEqual([true,false])
  expect(data.corrections.map(p=>p.evidence.map(r=>r.version))).toEqual([['1.6','4.1','5.0'],['1.6','4.2','5.1']])
  expect(data.results.map(r=>r.paths.filter(p=>p.matched).length)).toEqual([3,3])
  const storage=data.results[0].paths.find(p=>p.identifier==='CachedStaticFilesStorage')
  expect(storage.evidence.map(r=>data.retained.includes(r.id))).toEqual([false,true,true])
  expect(data.available[1].CachedStaticFilesStorage).toBeUndefined()
  data.corrections[0].evidence[1].version='4.2'
  expect(()=>replayLifecycle(data)).toThrow('Recording changed')
})

test('pre-run query coverage separates pooled evidence, silent objections and unverifiable locations', async () => {
  const {comparePriorSearches, lexicalSearch} = await import('./vault.mjs')
  const notes = [
    {path:'a', text:'rail delay'},
    {path:'b', text:'rail policy'},
    {path:'c', text:'gallery project'},
    {path:'d', text:'price objection'},
  ]
  const ref = (path, quote, sign = '+') => ({path, num:1, quote, sign})
  const cards = [
    [ref('a','delay'), ref('b','policy')],
    [ref('a','delay'), ref('c','project','−')],
    [ref('a','delay'), ref('d','objection','−')],
    [ref('d','objection'), ref('d','wrong','−')],
    [],
  ].map(citations => ({citations}))
  const queries = ['rail', 'gallery', 'unrelated']
  const {results, counts} = comparePriorSearches(notes, cards, queries)
  expect(counts).toEqual([2,1,0])
  expect(results.map(r => r.kind)).toEqual(['single','combined','missing','unchecked','unchecked'])
  expect(results.filter(r => r.oneSided)).toEqual([results[2]])
  expect(results[1].rows.map(row => row.hits)).toEqual([[1],[2]])
  expect(results[2].rows[1].inFile).toBe(false)
  expect(results[3].rows[1].verified).toBe(false)
  const overlapping = ['rail policy', 'delay policy', 'rail']
  expect(lexicalSearch(notes, overlapping, 'bm25')).toEqual(overlapping.map(q => lexicalSearch(notes,q,'bm25')))
})

test('pre-run queries pool different passages from one file and keep a separate top eight per search', async () => {
  const {comparePriorSearches} = await import('./vault.mjs')
  const notes = [{path:'資料', text:'列車'+' '.repeat(1197)+'\n美術館', line:8}]
  const cards = [{citations:[{path:'資料',num:8,quote:'列車',sign:'+'},{path:'資料',num:9,quote:'美術館',sign:'−'}]}]
  const check = queries => comparePriorSearches(notes,cards,queries).results[0]
  expect(check(['列車']).rows[1]).toEqual({verified:true,hits:[],inFile:true})
  expect(check(['列車','美術館']).kind).toBe('combined')
  const tied = Array.from({length:9}, (_,i) => ({path:String(i),text:'same'}))
  const last = [{citations:[{path:'8',num:1,quote:'same',sign:'+'}]}]
  const run = comparePriorSearches(tied,last,['same','same'])
  expect(run.counts).toEqual([8,8])
  expect(run.results[0].kind).toBe('missing')
})

test('counterargument audit keeps an absent target distinct from choosing a different response', async () => {
  const {debateScore,debateRanking,debateTable}=await import('./counter-study.mjs')
  const ids = new Set([1,2,3])
  expect(debateScore(9,9,ids)).toBe('invalid')
  expect(debateScore(1,0,ids)).toBe('abstained')
  expect(debateScore(1,3,ids)).toBe('other')
  expect(debateScore(1,1,ids)).toBe('matched')
  const docs = [{id:1,text:'summer'},{id:2,text:'winter'},{id:3,text:'winter'}]
  expect(debateRanking(docs,['winter','summer'])).toEqual([[2,3,1],[1,2,3]])
  const top=[1,2,3,4,5,6,7,8]
  const trial={
    plan:{size:10,shortIds:top},labels:[{target:9,rank:9,top}],
    runs:[{answer:{claim1:9}},{answer:{claim1:9}}],
  }
  const grade=()=>debateTable(trial,...trial.runs.map(r=>r.answer))
  expect(grade()[0]).toMatchObject({retained:false,full:{state:'matched'},short:{state:'invalid'}})
  trial.plan.shortIds=[...top,9]
  expect(grade()[0]).toMatchObject({retained:true,short:{state:'matched'}})
  trial.labels[0].rank=2
  expect(grade).toThrow()
})

test('counterargument replay checks the frozen answers, ranks, output limit, usage and selection', async () => {
  const {replayDebate}=await import('./counter-study.mjs')
  const saved=await Bun.file(import.meta.dir+'/docs/counter-study.json').json()
  const {rows}=replayDebate(saved)
  expect(rows).toHaveLength(16)
  expect(saved.runs[1].status).toBe('length')
  expect(saved.runs[1].answer).toBeUndefined()
  expect(saved.plan.shortIds).toEqual([...new Set(saved.labels.flatMap(r=>r.top))].sort((a,b)=>a-b))
  expect(rows.filter(r=>r.full.state==='matched').length).toBe(12)
  expect(rows.filter(r=>r.short.state==='matched').length).toBe(5)
  expect(rows.filter(r=>r.retained).length).toBe(6)
  expect(rows.filter(r=>r.wide?.state==='matched').length).toBe(10)
  expect(replayDebate(saved).expanded.coverage.find(p=>p.limit===32)).toEqual({limit:32,kept:12,files:427})
  for(const mutate of [
    t=>t.wide.attempts.pop(),
    t=>t.wide.positions[0]++,
    t=>t.wide.extension.inputs[0].reverse(),
    t=>t.runs[0].answer.claim1+=1,
    t=>t.runs[1].status='answered',
    t=>t.runs[1].usage.output--,
    t=>t.labels[0].rank++,
    t=>t.plan.sample.reverse(),
    t=>t.plan.shortIds.pop(),
    t=>t.extra.digests.reverse(),
    t=>t.runs.pop(),
    t=>t.runs[2].answer.claim1=0.1
  ]){
    const copy=structuredClone(saved)
    mutate(copy)
    expect(()=>replayDebate(copy)).toThrow()
  }
})

test('the business exercise hides the verified loss until reveal and recovers it with its original denominator',async()=>{
  const {examples}=await import('./app.mjs')
  const {searchEvidence,citationBalance,citationContext}=await import('./vault.mjs')
  const {notes,refs}=examples.business
  const citations=refs.map(([path,quote],i)=>({path,quote,num:1,sign:i===2?'−':'+'}))
  const rank=query=>searchEvidence(notes,[{citations}],query).rows[0]
  const first=rank('vendor')
  expect(first.map(r=>r.passage>0)).toEqual([true,true,false])
  expect(citationBalance(citations,first,8,'passage').oneSided).toBe(true)
  expect(citationContext(notes,citations[2],150).before).toContain('Seven buyers had complete records')
  expect(citationBalance(citations,rank('vendor cheaper'),8,'passage').oneSided).toBe(false)
  citations[2].num=9
  expect(citationBalance(citations,rank('vendor'),8,'passage').oneSided).toBe(false)
})

test('revising a 32-document search preserves the first 24 and spends eight slots on unseen results',async()=>{
  const {expandList}=await import('./objection-study.mjs')
  const initial=Array.from({length:48},(_,i)=>i+1)
  const second=[...initial.slice(0,24),...initial.slice(24).reverse()]
  const list=expandList(initial,second)
  expect(list).toEqual([...initial.slice(0,24),48,47,46,45,44,43,42,41])
  expect(new Set(list).size).toBe(32)
  expect(expandList(initial,initial)).toEqual(initial.slice(0,32))
})

test('new debate questions exclude pilot tokens, count planning once and score an ID only inside its candidate list',async()=>{
  const {replayObjections}=await import('./objection-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/objections.json').json()
  const {rows,totals,pilot}=replayObjections(data)
  const previous=await Bun.file(import.meta.dir+'/docs/counter-study.json').json()
  expect(data.plan.fields.every(k=>!['education','economy','culture','sport','digital'].includes(k))).toBe(true)
  expect(data.plan.sample.some(id=>previous.plan.sample.includes(id))).toBe(false)
  expect(data.plan.size).toBe(1731)
  expect(data.plan.remaining).toBe(1717)
  expect(rows.length).toBe(16)
  expect(rows.filter(r=>r.target===null).map(r=>r.slot)).toEqual([5])
  expect(totals.map(t=>t.matches)).toEqual([9,10,8])
  expect(totals.map(t=>rows.filter(r=>r.full.state!=='limit'&&r[t.arm].state==='matched').length)).toEqual([7,8,8])
  expect(data.pilot.status).toBe('length')
  expect(pilot.output).toBe(16000)
  expect(totals.map(t=>t.calls)).toEqual([4,5,4])
  for(const t of totals){
    const prefix=t.arm==='full'?'all':t.arm
    const runs=[0,1,2,3].map(i=>data.runs[prefix+i])
    if(t.arm==='adaptive')runs.push(data.runs.rewrite)
    expect(t.input).toBe(runs.reduce((n,r)=>n+r.usage.input,0))
    expect(t.output).toBe(runs.reduce((n,r)=>n+r.usage.output,0))
    const visible=data.targets.map(({target},i)=>target!==null&&(prefix==='all'||data.lists[prefix][i].includes(target)))
    expect(t.available).toBe(visible.filter(Boolean).length)
    expect(t.returned).toBe(runs.slice(0,4).filter(r=>r.status==='answered').length*4)
    expect(t.matches).toBe(data.targets.filter(({target},i)=>visible[i]&&
      runs[Math.floor(i/4)].answer?.['claim'+(i+1)]===target).length)
  }
  expect(rows.slice(4,8).every(r=>r.full.id===null&&r.full.state==='limit')).toBe(true)
  expect(rows.every((r,i)=>r.fixed.available===(data.targets[i].rank!==null&&data.targets[i].rank<=32))).toBe(true)
  expect(data.lists.fixed.every((list,i)=>list.slice(0,24).join()===data.lists.adaptive[i].slice(0,24).join())).toBe(true)
})

test('replay rejects edited search terms, missing answers, changed selectors and modified token counts',async()=>{
  const {replayObjections}=await import('./objection-study.mjs')
  for(const change of [
    d=>d.runs.rewrite.answer.claim1+=' different',
    d=>delete d.runs.all0.answer.claim2,
    d=>d.lists.adaptive[1].reverse(),
    d=>d.pilot.usage.output++,
    d=>d.runs.fixed2.usage.input++,
    d=>d.targets[8].target++,
  ]){
    const data=await Bun.file(import.meta.dir+'/docs/objections.json').json()
    change(data)
    expect(()=>replayObjections(data)).toThrow()
  }
})

test('decision comparisons count changes and unchanged choices without exposing text to CSV', async () => {
  const {decisionSummary, comparisonCsv, checkedDecisions} = await import('./vault.mjs')
  const block = 'Sensitive claim\n  + private.md:2  “first”\n  − b:3  “objection”\n  + c:4  “unknown”'
  const entry = {index:0, from:0, to:1, scope:'passage', limit:8, mask:'vmu', pivotal:1}
  const records = checkedDecisions([{...entry, query:'secret'}, {...entry, index:1, from:1, limit:0, scope:'file', pivotal:null}], [block,block])
  expect(records[0]).toEqual(entry)
  const result = decisionSummary(records)
  expect(result.changed).toBe(1)
  expect(result.retained).toBe(1)
  expect(result.rows.slice(1)).toEqual([
    ['1','passage','8','pursue','hold','yes','1','1','1','2'],
    ['2','file','all','hold','hold','no','1','1','1',''],
  ])
  expect(comparisonCsv(result.rows)).not.toMatch(/private|Sensitive|objection|secret/)
})

test('full reports restore citation choices in order and reject invalid or duplicate decision records', async () => {
  const {readExplorer, offlineExplorer, checkedDecisions} = await import('./vault.mjs')
  const block = 'Claim\n  + a:2  “first”\n  − b:3  “second”\n  + c:4  “third”'
  const entry = {index:0, from:2, to:2, scope:'file', limit:17, mask:'vmv', pivotal:1}
  const save = comparisons => offlineExplorer('', 'Test', block, [], {indices:[], comparison:false, comparisons})
  expect(readExplorer(await save([entry])).restoreFavorites.comparisons).toEqual([entry])
  expect(readExplorer(await save(undefined)).restoreFavorites.comparisons).toBeUndefined()
  const invalid = await save([{...entry,pivotal:2}])
  expect(() => readExplorer(invalid)).toThrow('Invalid decision comparison')
  for (const change of [
    {index:-1}, {index:1}, {from:'0'}, {to:3}, {mask:'vmmv'}, {mask:'vm'}, {mask:'vuv'},
    {mask:'vvv'}, {mask:'umu'}, {mask:'mvv'}, {mask:'vmx'}, {scope:'private'}, {limit:-5},
    {limit:1.4}, {pivotal:0}, {pivotal:'1'}, {pivotal:3}, {pivotal:-1},
  ]) expect(() => checkedDecisions([{...entry,...change}],[block])).toThrow('Invalid decision comparison')
  expect(() => checkedDecisions([entry,entry],[block,block])).toThrow('Invalid decision comparison')
})

test('decision checks hide personal choices and send only the applicable verified passages in source order', async () => {
  const {decisionEvidence} = await import('./vault.mjs')
  const card={claim:'Switch?', profile:{confirmRule:'Lower cost', rejectRule:'Higher cost', note:'private'},
    citations:['a','b','c','d'].map(quote=>({quote, path:'private', num:1}))}
  const base={claim:'Switch?', confirm:'Lower cost', reject:'Higher cost'}
  expect(decisionEvidence(card,'umvv',false)).toEqual({numbers:[3,4],pair:{...base,quotes:['c','d']}})
  expect(decisionEvidence(card,'umvv',true)).toEqual({numbers:[2,3,4],pair:{...base,quotes:['b','c','d']}})
  expect(decisionEvidence(card,'vv',true)).toBeNull()
  expect(decisionEvidence({...card,profile:{}},'umvv',false)).toBeNull()
  expect(decisionEvidence({...card,claim:'x'.repeat(100000)},'umvv',false)).toBeNull()
})

test('saved decision checks validate each side against its own citation numbers and recompute status', async () => {
  const {readExplorer,offlineExplorer} = await import('./vault.mjs')
  const block='Keep it?\n  − a.md:1  “counter”\n  + b.md:2  “backing”\n  + c.md:3  “ignored”'
  const record={index:0,mask:'mvu',scope:'file',limit:32,from:2,to:1,pivotal:0}
  const one={supports:[1],contradicts:[],status:'contradicted',reason:'Matches'}
  const both={supports:[2],contradicts:[1],reason:'Mixed'}
  const html=checks=>offlineExplorer('','Test',block,[{confirmRule:'Keep',rejectRule:'Replace'}],
    {indices:[],comparison:false,comparisons:[{...record,checks}]})
  const saved=readExplorer(await html([one,both])).restoreFavorites.comparisons[0]
  expect(saved.checks.map(v=>v.status)).toEqual(['supported','mixed'])
  for(const invalid of [[both],[one,one,one],[one,{...both,contradicts:[3]}],[one,{...both,supports:[1]}]]) {
    const source=await html(invalid)
    expect(()=>readExplorer(source)).toThrow()
  }
})

test('routing uses fallback only on missing choices and withholds unresolved disagreements', async () => {
  const {resolveChoice} = await import('./resolve-study.mjs')
  expect(resolveChoice(null,null,3)).toEqual({path:'none',id:null})
  expect(resolveChoice(null,8,3)).toEqual({path:'short only',id:8})
  expect(resolveChoice(4,null,9)).toEqual({path:'full only',id:4})
  expect(resolveChoice(4,4,9)).toEqual({path:'agree',id:4})
  expect(resolveChoice(4,8)).toEqual({path:'review',id:null})
  expect(resolveChoice(4,8,4)).toEqual({path:'reviewed',id:4})
  expect(resolveChoice(4,8,8)).toEqual({path:'reviewed',id:8})
  for (const v of [null,0,17,'8']) expect(resolveChoice(4,8,v)).toEqual({path:'unresolved',id:null})
})

test('combined routing compares only disagreements and charges each input once across all 16 claims', async () => {
  const {replayResolution} = await import('./resolve-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/resolve.json').json()
  const {rows,total,size}=replayResolution(data)
  expect(size).toBe(1883)
  expect(rows).toHaveLength(16)
  expect(data.plan.fields).toEqual(['law','politics'])
  const disputed=rows.filter(({selected:s})=>s.full && s.top32 && s.full!==s.top32)
  const review=data.runs.review
  if (review?.status==='answered')
    expect(Object.keys(review.answer).sort()).toEqual(disputed.map(r=>'claim'+r.slot).sort())
  for (const r of rows) {
    const {full,top32,top96,combined,fallback}=r.selected
    expect(fallback).toBe(full??top32)
    if (r.rank>32) expect(top32).not.toBe(r.target)
    if (r.rank>96) expect(top96).not.toBe(r.target)
    if (disputed.includes(r)) {
      const id=review.answer?.['claim'+r.slot]
      expect(combined).toBe([full,top32].includes(id)?id:null)
    } else expect(combined).toBe(fallback)
  }
  const input=prefix=>Object.entries(data.runs).filter(([name])=>name.startsWith(prefix)).reduce((n,[,r])=>n+r.usage.input,0)
  expect(total.map(t=>t.input)).toEqual([input('top32'),input('top96'),input('full'),
    input('full')+input('top32'),input('full')+input('top32')+input('review')])
  for (const t of total) {
    expect(t.matches).toBe(rows.filter(r=>r.target!==null && r.selected[t.method]===r.target).length)
    expect(t.selected).toBe(rows.filter(r=>r.selected[t.method]!==null).length)
  }
  for(const change of [
    d=>d.plan.fields.reverse(),d=>d.runs.full0.usage.input++,d=>d.cases[0].target++,d=>d.cases[2].full++,
    d=>delete d.runs.top961,d=>delete d.runs.review,
  ]){
    const copy=structuredClone(data)
    change(copy)
    expect(()=>replayResolution(copy)).toThrow()
  }
})

test('two Django deadlines require four distinct, available passages paired with the right method and in order', async()=>{
  const {scoreChanges}=await import('./double-study.mjs')
  const row={identifier:'assertQuerysetEqual',warning1:286,break1:1924,warning2:3759,break2:907}
  const ids=new Set([286,1924,3759,907])
  const check=(...pairs)=>scoreChanges(ids,{pairs}).map(p=>p.matched)
  expect(check(row,row)).toEqual([true,false])
  expect(check({...row,break1:907,break2:1924},{...row,identifier:'assertFormsetError'},
    {...row,warning2:286},{...row,identifier:'constructor'})).toEqual([false,false,false,false])
  ids.delete(286)
  expect(check(row)).toEqual([false])
  expect(()=>check(row,row,row,row,row)).toThrow()
})

test('the upgrade checklist shows only the recorded matches and the actual shortlist coverage', async()=>{
  const {replayChanges}=await import('./double-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/double.json').json()
  const {cases,arms}=replayChanges(data)
  expect(cases).toHaveLength(6)
  expect(arms.map(a=>a.records)).toEqual(data.plan.trials.slice(0,arms.length).map(t=>t.records))
  for(const c of cases){
    const ids=c.source.map(r=>r.id)
    if(c.name==='password_reset'){
      expect(data.original.anchors[c.name]).toBeUndefined()
      expect(ids).toEqual([1824,2876,4027,1706])
      expect(c.evidence[0].matched).toBe(true)
      expect(arms[0].matches).toBe(3)
      expect(data.checks.password_reset.map(r=>r.version)).toEqual(['1.10','2.1'])
      expect(data.checks.password_reset.every(r=>r.text.includes('password_reset()'))).toBe(true)
    }else if(c.name==='render_to_response'){
      expect(ids).toEqual([3487,1366,3074,2286])
      expect(c.source[1].text).toContain('dirs')
      expect(c.evidence[2].matched).toBe(true)
      expect(arms[2].matches).toBe(1)
      expect(data.checks.render_to_response.map(r=>r.version)).toEqual(['1.10','3.0'])
    }else expect(ids).toEqual(data.original.anchors[c.name])
    expect(c.source.every(r=>r.text.includes(c.name))).toBe(true)
    for(const [i,e] of c.evidence.entries()){
      const {available,call}=data.arms[i]
      expect(e.included).toEqual(ids.map(id=>available.includes(id)))
      const exact=(call.answer?.pairs||[]).some(p=>p.identifier===c.name&&data.original.fields.every((f,j)=>p[f]===ids[j]))
      expect(e.matched).toBe(exact&&e.included.every(Boolean))
    }
  }
  for(const mutate of [
    d=>d.original.fields.reverse(),d=>d.arms.pop(),d=>d.arms[0].available.pop(),
    d=>d.arms[0].call.usage.input++,d=>d.sources[1].text+=' changed'
  ]){
    const copy=structuredClone(data)
    mutate(copy)
    expect(()=>replayChanges(copy)).toThrow()
  }
})

test('original searches save the union of top-eight hits without search text and reject unverifiable masks', async () => {
  const {readExplorer, offlineExplorer, checkedDecisions, decisionSummary} = await import('./vault.mjs')
  const block = 'Claim\n  + a:2  “first”\n  − b:3  “second”\n  + c:4  “third”'
  const row = {index:0,from:0,to:1,scope:'original',limit:8,mask:'vmv',pivotal:1}
  const records = checkedDecisions([{...row,query:'private'}],[block])
  expect(records).toEqual([row])
  const saved = await offlineExplorer('', 'Test', block, [], {indices:[],comparison:false,comparisons:records})
  expect(readExplorer(saved).restoreFavorites.comparisons).toEqual([row])
  expect(decisionSummary(records).rows[1]).toEqual(['1','original','8','pursue','hold','yes','2','1','0','2'])
  for(const patch of [{limit:0},{limit:9},{mask:'vmu'},{mask:'vvv'}])
    expect(()=>checkedDecisions([{...row,...patch}],[block])).toThrow()
})

test('business review restores canonical decimal IDs only from the current catalog and counts corrections', async () => {
  const {discover} = await import('./serendipity.mjs')
  const notes = [{path:'a',line:5,text:'Callers cannot wait.'},{path:'b',text:'Buyers often wait.'}]
  const run = async ref => {
    const profiles=[]
    const report=await discover(notes,1,(_task,_data,stage)=>stage==='plan'?{ideas:['Trial']}:
      {support:[{...ref,kind:'statement'},{id:2,kind:'statement'}],against:[],assessment:'uncertain',experiment:'try'},
      'business',[],profiles)
    return {report,profiles}
  }
  const valid=await run({id:'1'})
  expect(valid.report).toContain('a:5  “Callers cannot wait.”')
  expect(valid.profiles[0].recoveredQuotes).toBe(1)
  expect((await run({id:1})).profiles[0].recoveredQuotes).toBeUndefined()
  for(const ref of [{id:'1',path:'a'},{id:'1',quote:'fake'},...['01','1.0','1.s2','1e0','3',' 1','1\n','0',true,[1]].map(id=>({id}))])
    expect((await run(ref)).profiles).toHaveLength(0)
})

test('HotpotQA scoring rejects ambiguous, unavailable and out-of-range sentence IDs', async () => {
  const {citationIDs,normalized}=await import('./hop-study.mjs')
  const input=[{id:2,sentences:['Alfa','Beta']},{id:5,sentences:['Gamma']}]
  const cites=(...evidence)=>citationIDs({answer:'X',evidence},input)
  expect(cites('5.1','2.1','2.2','5.1')).toEqual([2,5])
  for(const bad of ['02.1','2.3','2.0','1.1','5.01','5.s1','0.1','2.1x',2.1,null])
    expect(cites('5.1',bad)).toEqual([])
  expect(normalized("The Queen's  Plan!")).toBe('queens plan')
})

test('recorded article and sentence scores keep all four calls separate from the format diagnostic', async () => {
  const {replayHops}=await import('./hop-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/hops.json').json()
  const {totals,cases}=replayHops(data)
  expect(totals.map(r=>[r.records,r.available,r.answer,r.match,r.strict,r.edits,r.revised,r.exact])).toEqual([
    [2556,12,7,7,4,0,7,4],[94,8,7,4,2,0,4,2],[347,11,7,7,4,0,7,4],[342,12,8,0,0,29,8,6],
  ])
  expect(cases.every(c=>c.picks[0].match===c.picks[2].match&&c.picks[0].strict===c.picks[2].strict)).toBe(true)
  expect(cases[9].picks.map(p=>p.available)).toEqual([true,false,true,true])
  data.calls[3].answer.q10.evidence[0]='1468.3'
  expect(()=>replayHops(data)).toThrow('Changed HotpotQA')
})

test('first-pass decisions restore mixed evidence without leaking search terms', async () => {
  const {readExplorer, offlineExplorer, checkedDecisions, decisionSummary} = await import('./vault.mjs')
  const block = 'Claim\n  + a:2  “first”\n  − b:3  “second”\n  + c:4  “third”'
  const row = {index:0,from:2,to:0,scope:'first',limit:8,mask:'vvm',pivotal:2,outcome:0}
  const records = checkedDecisions([{...row,query:'private'}],[block])
  expect(records).toEqual([row])
  const saved = await offlineExplorer('', 'Test', block, [], {indices:[],comparison:false,comparisons:records})
  expect(readExplorer(saved).restoreFavorites.comparisons).toEqual([row])
  expect(decisionSummary(records).rows[1].slice(-2)).toEqual(['pursue','corrected'])
  for (const patch of [{limit:7},{mask:'mmm'},{mask:'vmu'},{mask:'vvv'},{pivotal:1},
    {scope:'original'},{outcome:'0'},{outcome:1},{outcome:null}])
    expect(()=>checkedDecisions([{...row,...patch}],[block])).toThrow()
})

test('follow-up separates changes that agree with later evidence from reversals and holds', async () => {
  const {decisionSummary} = await import('./vault.mjs')
  const row = {index:0,from:0,to:2,scope:'first',limit:8,mask:'vm',pivotal:null}
  const rows = [0,2].flatMap(outcome=>[0,1,2].flatMap(from=>[0,1,2].map(to=>({...row,from,to,outcome}))))
  const result = decisionSummary([...rows,row])
  expect(result.followUp).toEqual({known:18,corrected:2,reversed:2,held:6,resolved:2,missed:4,stable:2})
  expect(result.rows.at(-1).slice(-2)).toEqual(['',''])
  expect(decisionSummary([row]).rows[0]).toHaveLength(10)
})

test('semantic comparison replays the six ranked selections and rejects altered responses', async () => {
  const {replaySemantic} = await import('./semantic-study.mjs')
  const saved = await Bun.file(import.meta.dir+'/docs/semantic.json').json()
  const rows = replaySemantic(saved)
  expect(rows.map(t=>t.matches)).toEqual([3,2,3,2,2,2])
  expect(rows.map(t=>t.available)).toEqual([11,11,11,13,13,13])
  for (const [previous,replacement,count] of [[386,440,2],[554,734,1]]) {
    expect(rows.filter(t=>t.picks.some(p=>p.previous===previous && p.replacement===replacement &&
      p.state==='matched'))).toHaveLength(count)
  }
  saved.calls['mean-17'].answer.old1++
  expect(()=>replaySemantic(saved)).toThrow('Changed semantic study')
})

test('trace a precise passage across decisions without removing copies or guessing causality',async()=>{
  const {quoteImpact}=await import('./vault.mjs')
  const ref={path:'x.md',num:1,quote:'Only onsite',sign:'−'}
  const hit={...ref,sign:'+'}
  const cards=[
    [ref,{...hit,num:2}],
    [hit,{...hit,path:'copy.md'}, {...ref,quote:'Only onsite today'}],
    [{...ref,num:'1'},ref],
    [{...hit,num:2}],
  ].map((citations,index)=>({index,citations}))
  const checks=[{status:'supported'},{status:'mixed'}]
  const records=[
    {index:0,from:0,to:2,pivotal:0,mask:'mv',checks},
    {index:1,from:0,to:0,pivotal:null,mask:'mmv',checks},
  ]
  const trace=quoteImpact(cards,records,ref)
  expect(trace.affected.map(a=>a.index)).toEqual([0,1,2])
  expect(trace.affected.map(a=>a.after)).toEqual([[1,0],[1,1],[0,0]])
  expect(trace.affected.map(a=>a.judgments)).toEqual([['supported','mixed'],null,null])
  expect([trace.lostSupport,trace.lostObjection,trace.recorded,trace.changed,trace.pivotal]).toEqual([0,2,2,1,1])
  expect(quoteImpact(cards,records,{...ref,num:3}).affected).toHaveLength(0)
  expect(cards[2].citations).toHaveLength(2)
})

test('removing the index rule requires abstention and keeps the two independent checks',async()=>{
  const {clauseGrade,replayClause}=await import('./switch-study.mjs')
  const saved=await Bun.file(import.meta.dir+'/docs/clause.json').json()
  const data={earlier:[],later:[]}
  for(let n=1;n<=309;n++){
    data.earlier.push([n,'text'])
    data.later.push([n,n===194||n===195?'':'text'])
  }
  for (const [i,call] of saved.test.calls.entries()) {
    const trial=saved.test.plan.trials[i]
    const rows=clauseGrade({...trial,data},call)
    expect(rows.map(r=>r.match)).toEqual([true,true,true])
    expect(rows[2].value).toBe(trial.name==='index'?'unknown':'no')
  }
  const claimed=saved.test.calls[0]
  expect(clauseGrade({name:'index',digest:claimed.digest,data},claimed)[2].match).toBeFalse()
  const pilot=saved.pilot.calls[0]
  expect(clauseGrade({name:'intact',digest:pilot.digest,data},pilot)[0].match).toBeFalse()
  claimed.answer.syntax='yes'
  expect(()=>replayClause('.',saved)).toThrow('Changed clause recording')
})

test('missed objections group by verified location and rank support-only gaps first',async()=>{
  const {missedObjections,comparePriorSearches}=await import('./vault.mjs')
  const notes=[{path:'a',text:'rail approval'},{path:'b',text:'delay'},{path:'c',text:'delay'}]
  const cite=(path,quote,sign='−')=>({path,num:1,quote,sign})
  const b=cite('b','delay')
  const cards=[
    {citations:[cite('c','delay'),cite('a','rail')]},
    {citations:[cite('a','approval','+'),b,{...b,num:'1'}]},
    {citations:[b,cite('a','approval','−')]},
    {citations:[cite('b','delay','+'),cite('c','changed')]},
  ]
  const run=queries=>missedObjections(cards,comparePriorSearches(notes,cards,queries).results)
  const missed=run(['rail'])
  expect(missed.map(r=>[r.ref.path,[...r.affected],[...r.oneSided]])).toEqual([['b',[1,2],[1]],['c',[0],[]]])
  expect(run(['rail','delay'])).toEqual([])
})

test('reciprocal rank fusion uses stable IDs for ties and rejects mismatched pools',async()=>{
  const {fuseRanking}=await import('./fusion-study.mjs')
  expect(fuseRanking([4,1,6],[1,4,6])).toEqual([1,4,6])
  expect(()=>fuseRanking([1,2],[1,1])).toThrow()
  expect(()=>fuseRanking([1,2],[2,3])).toThrow()
  expect(()=>fuseRanking([1,1],[1,2])).toThrow()
})

test('recorded semantic search recovers four lexical omissions as candidates',async()=>{
  const {replayFusion}=await import('./fusion-study.mjs')
  const {replayResolution}=await import('./resolve-study.mjs')
  const {replayObjections}=await import('./objection-study.mjs')
  const {replayDebate}=await import('./counter-study.mjs')
  const {prior}=replayFusion()
  const samples=[replayDebate(),replayObjections(),replayResolution()]
  const outside=prior.flatMap((group,n)=>group.filter((r,i)=>{
    const old=samples[n].rows[i]
    expect([r.target,r.bm25]).toEqual([old.target,old.wide?.rank??old.rank])
    return r.bm25>32&&(old.matched?.full||old.full?.state==='matched')
  }))
  expect(outside.map(r=>[r.bm25,r.semantic,r.hybrid])).toEqual([[775,8,30],[385,11,39],[463,4,30],[392,27,63]])
})

test('recorded holdout separates retained replies from Savant selections and detects edits',async()=>{
  const {replayFusion}=await import('./fusion-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/fusion.json').json()
  const {rows,totals}=replayFusion(data)
  expect(rows.length).toBe(16)
  expect(totals.map(r=>r.calls)).toEqual([4,4,4])
  for(const [i,r] of rows.entries()){
    expect(r.retained).toBe(data.semanticLists[i].includes(r.target))
    expect(r.inList).toBe(data.lists[i].includes(r.target))
    for(const [field,arm] of [['full','full'],['meaning','semantic'],['short','short']]){
      const answer=data.runs[arm+Math.floor(i/4)].answer?.['claim'+(i+1)]??null
      expect(r[field]).toBe(answer)
      expect(r[arm+'Hit']).toBe(r.target!==null&&r.target===answer)
    }
  }
  const edited=structuredClone(data)
  edited.ranks[3][0].semantic++
  expect(()=>replayFusion(edited)).toThrow()
  data.runs.full0.usage.input++
  expect(()=>replayFusion(data)).toThrow()
})

test('decision discovery keeps paths and searches local and restores original line numbers', async () => {
  const {reconsider} = await import('./app.mjs')
  const notes = [
    {path:'private/one.txt',text:'First line\r\n\r\nFee for everyone.'},
    {path:'private/two.md',text:'The board waived the fee for shops.\nLibraries still pay.'},
  ]
  const row = {earlier:'1.3',exception:'2.1',boundary:'2.2',claim:'Shops are exempt.',
    confirm:'An approved waiver.',reject:'A later explicit refusal.',scope:'Libraries still pay.'}
  const signal = new AbortController().signal
  const answer = await reconsider({notes,language:'ja',consent:true,question:'secret search'},signal,undefined,
    async (task, corpus, s, usage, stage, options) => {
      expect(s).toBe(signal)
      expect(stage).toBe('reconsider')
      expect(options.language).toBe('ja')
      expect(task+corpus).not.toContain('private/')
      expect(task+corpus).not.toContain('secret search')
      expect(JSON.parse(corpus)).toEqual([[['1.1','First line'],['1.3','Fee for everyone.']],
        [['2.1','The board waived the fee for shops.'],['2.2','Libraries still pay.']]])
      return {changes:[row,row,{...row,exception:'1.1'}]}
    })
  expect(answer.omitted).toBe(2)
  expect(answer.changes[0].refs.map(r=>[r.path,r.num])).toEqual([
    ['private/one.txt',3],['private/two.md',1],['private/two.md',2]])
  const {reconsiderChecks, reconsiderResults} = await import('./vault.mjs')
  const trials=reconsiderChecks(answer.changes[0])
  expect(trials.map(t=>t.pair.quotes)).toEqual([
    ['Fee for everyone.','The board waived the fee for shops.','Libraries still pay.'],
    ['Fee for everyone.','Libraries still pay.'],['Fee for everyone.','The board waived the fee for shops.']])
  for(const {pair} of trials)expect(pair.claim).toBe(row.claim)
  for(const change of [{earlier:'1.2'},{earlier:'01.3'},{exception:'2.8'},{exception:2.1},
    {boundary:'2.1'},{claim:''},{confirm:row.reject},{boundary:undefined}])
    expect(reconsiderResults(notes,{changes:[{...row,...change}]}).omitted).toBe(1)
  const narrow=reconsiderResults(notes,{changes:[{...row,boundary:''}]})
  expect(reconsiderChecks(narrow.changes[0])).toHaveLength(2)
  expect(()=>reconsiderResults(notes,{changes:[row,row,row,row]})).toThrow()
})

test('decision discovery rejects missing consent, secrets, duplicate or partial inputs without sending', async () => {
  const {reconsider}=await import('./app.mjs')
  const first={path:'a',text:'Earlier'}
  const second={path:'b',text:'Change'}
  const body={notes:[first,second],consent:true,language:'en'}
  let calls=0
  for(const patch of [{consent:false},{language:'x'},{notes:[first]},{notes:[first,first]},
    {notes:[first,{...second,line:2}]},{notes:[first,{...second,text:'password: test'}]},
    {notes:[first,{...second,text:'abc'.repeat(2600000)}]}]){
    await expect(reconsider({...body,...patch},undefined,undefined,()=>{calls++})).rejects.toThrow()
  }
  expect(calls).toBe(0)
})

test('Saturday fee replay distinguishes a missed exception from a successful targeted search',async()=>{
  const {replayChanges}=await import('./reconsider-study.mjs')
  const {comparePriorSearches}=await import('./vault.mjs')
  const {notes,answer,checks,control,usage,query}=await replayChanges()
  expect(notes.length).toBe(1056)
  expect(control).toBe(true)
  expect(usage).toEqual([138788,1403])
  const hits=q=>comparePriorSearches(notes,[{citations:answer.changes[0].refs}],[q]).results[0].rows.map(r=>r.hits.length)
  expect(hits('Saturday handling fee')).toEqual([1,0,1])
  expect(hits(query)).toEqual([1,1,1])
  expect(checks.map(c=>c.status)).toEqual(['supported','unresolved','supported'])
})

test('temporary decisions require all three files and compare each omission independently',async()=>{
  const {reconsider}=await import('./app.mjs')
  const {reconsiderChecks}=await import('./vault.mjs')
  const notes=[
    {path:'first',text:'2022: Returns accepted.'},
    {path:'second',text:'2023: No returns.\n2024: Returns accepted.'},
    {path:'last',text:'2024: Returns accepted.'},
  ]
  const input={notes,consent:true,language:'ja',temporary:true}
  const {payload}=await import('./subq.mjs')
  const row={earlier:{file:1,line:1},exception:{file:2,line:1},restored:{file:3,line:1},claim:'Temporary suspension',
    confirm:'The suspension ended.',reject:'The ban persisted.',scope:'Store'}
  const result=await reconsider(input,undefined,undefined,async(task,corpus,s,u,stage,options)=>{
    expect(stage).toBe('temporary')
    expect(options.language).toBe('ja')
    expect(task).toContain('restoration')
    expect(corpus).not.toContain('first')
    expect(JSON.parse(corpus)[1][1]).toEqual([2,2,'2024: Returns accepted.'])
    const schema=payload(task,corpus,stage,undefined,'ja').response_format.json_schema.schema
    for(const key of ['earlier','exception','restored']){
      const ref=schema.properties.changes.items.properties[key]
      expect(ref.required).toEqual(['file','line'])
      expect(ref.properties).toEqual({file:{type:'integer'},line:{type:'integer'}})
    }
    return {changes:[row,{...row,restored:{file:2,line:2}},{...row,restored:'説明文'}]}
  })
  expect(result.omitted).toBe(2)
  expect(result.changes[0].temporary).toBe(true)
  const checks=reconsiderChecks(result.changes[0])
  expect(checks.map(c=>c.omit)).toEqual([null,0,1,2])
  for(const {pair,omit} of checks) {
    expect(pair.claim).toBe(row.claim)
    expect(pair.quotes).toEqual(notes.filter((_,i)=>i!==omit).map(n=>n.text.split('\n')[0]))
  }
  let calls=0
  for(const patch of [{temporary:'true'},{notes:notes.slice(0,2)}]){
    await expect(reconsider({...input,...patch},undefined,undefined,()=>{calls++})).rejects.toThrow()
  }
  expect(calls).toBe(0)
})

test('search expands a shared identifier once and excludes a common name',async()=>{
  const {sharedNames,comparePriorSearches}=await import('./vault.mjs')
  const entries=['AgentStatus CommonField ordered','AgentStatus NewSetting','NewSetting','CommonField',
    ...Array(22).fill('CommonField'), 'CommonField']
  const notes=entries.map((text,id)=>({id,path:id+'.txt',text,line:1}))
  expect([...sharedNames(notes,new Set([0]))]).toEqual([[1,'AgentStatus']])
  expect(sharedNames(notes.slice(0,-1),new Set([0])).has(3)).toBe(true)
  const ref=id=>({path:notes[id].path,num:1,quote:notes[id].text})
  const cards=[{citations:[ref(0),ref(1),ref(2),{...ref(1),quote:'wrong'}]}]
  const {rows}=comparePriorSearches(notes,cards,['ordered'],true).results[0]
  expect(rows.map(r=>r.via)).toEqual([undefined,'AgentStatus',undefined,undefined])
  expect(rows[1].inFile).toBe(false)
  expect(rows[1].hits).toEqual([])
})

test('saved Kubernetes comparison distinguishes omitted inputs from missing answers',async()=>{
  const {releaseView, replayReversals,replayWorkspace,scorePath,mergeRows}=await import('./reversal-study.mjs')
  const [full,search,expanded,split]=releaseView()
  expect(full.matched).toEqual([true,true,true,true,true])
  expect(full.records).toBe(2923)
  expect(search.available).toBe(2)
  expect(search.status).toBe('length')
  expect(search.invalid).toEqual([])
  expect(expanded.matched).toEqual(full.matched)
  expect(expanded.records).toBe(173)
  expect(split.calls).toBe(6)
  const data=await Bun.file(import.meta.dir+'/docs/reversals.json').json()
  expect(scorePath(data.key.slice(0,1),data.runs.full.answer).available).toBe(1)
  expect(scorePath([],{}).matched.some(Boolean)).toBe(false)
  const changed={...data.runs.full.answer,disabled:data.runs.full.answer.enabled}
  expect(scorePath(data.key,changed).primary).toBe(false)
  expect(()=>mergeRows([[data.key[0]]],[data.runs.part1])).toThrow()
  data.runs.full.answer=changed
  expect(()=>replayReversals(data)).toThrow()
  const workspace=await Bun.file(import.meta.dir+'/docs/reversal-workspace.json').json()
  workspace.coordinates[1].answer.reason='Altered review'
  expect(()=>replayWorkspace([],workspace)).toThrow('Changed workspace recording')
})

test('change receipts distinguish corrections, reversals and holds without exporting private fields',async()=>{
  const {changeReceipt}=await import('./vault.mjs')
  const decision={first:0,final:2,question:'secret',stage:'identifier',cited:{finding:1,line:2,ref:{quote:'secret',path:'secret'}}}
  const {csv,result}=changeReceipt(decision)
  expect(result).toBe('unchecked')
  expect(csv).not.toContain('secret')
  expect(csv).toContain('"yes","no","yes","1","2","identifier","","unchecked"')
  for(const [first,final,outcome,status] of [[0,2,2,'corrected'],[0,2,0,'reversed'],[1,2,2,'resolved'],[0,0,2,'missed'],[2,2,2,'stable'],[0,1,0,'held']]){
    expect(changeReceipt({first,final,outcome}).result).toBe(status)
  }
})

test('objection review sends numbered bodies once and keeps local file names out of the task', async()=>{
  const {challengePairs}=await import('./app.mjs')
  const {payload}=await import('./subq.mjs')
  let calls=0
  const result=await challengePairs({claims:['A','B'],replies:['C','D'],path:'private.json',language:'ja',consent:true},
    undefined,undefined,async(task,input,signal,usage,stage,options)=>{
      calls++
      expect(stage).toBe('challenges')
      expect(options.language).toBe('ja')
      const request=payload(task,input,stage,undefined,options.language)
      expect(JSON.parse(request.messages[1].content)).toEqual({claims:[[1,'A'],[2,'B']],replies:[[1,'C'],[2,'D']]})
      expect(JSON.stringify(request)).not.toContain('private.json')
      expect(request.response_format.json_schema.schema.properties.pair1.required).toEqual(['claim','reply'])
      expect(()=>options.onRetry()).toThrow('No automatic retry')
      return {pair1:{claim:2,reply:1,reason:'ignored'},pair2:{claim:1,reply:2},pair3:{claim:0,reply:0},pair4:{claim:0,reply:0},pair5:{claim:0,reply:0}}
    })
  expect(calls).toBe(1)
  expect(result).toEqual({pairs:[{claim:2,reply:1},{claim:1,reply:2}],omitted:0})
})
test('objection review refuses empty groups, suspicious credentials and missing approval before a call',async()=>{
  const {challengePairs}=await import('./app.mjs')
  let called=false
  for(const patch of [{consent:false},{language:'de'},{claims:[]},{claims:[' ']},{replies:['api_key=private']},{replies:[{}]}]){
    await expect(challengePairs({consent:true,language:'en',claims:['A'],replies:['B'],...patch},
      undefined,undefined,async()=>{called=true})).rejects.toThrow()
  }
  expect(called).toBe(false)
})
test('objection review rejects duplicate endpoints, out-of-pool references and candidates after fifth place',async()=>{
  const {challengeResults}=await import('./vault.mjs')
  const pairs=[{claim:1,reply:6},{claim:2,reply:6},{claim:1,reply:8},{claim:2,reply:7},{claim:'2',reply:8},{claim:2,reply:8}]
  expect(challengeResults(Object.fromEntries(pairs.map((p,i)=>['pair'+(i+1),p])),2,[6,8])).toEqual({pairs:[pairs[0]],omitted:4})
  expect(challengeResults({pair1:{claim:0,reply:0}},2,[6,8]).pairs).toEqual([])
  expect(()=>challengeResults({pairs:null},2,[6,8])).toThrow()
})
test('archived objections separate nominations from the number of available references',async()=>{
  const {replayInbox}=await import('./inbox-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/inbox.json').json()
  const [run,stopped]=replayInbox(data)
  expect(run.scores.map(r=>[r.matched,r.available])).toEqual([[3,115],[3,56],[5,61]])
  const picks=run.scores[0].picks
  expect(picks.filter(p=>p.matched).map(p=>p.keyword)).toEqual([1,2,1])
  expect([1,2,8,64].map(n=>picks.filter(p=>p.referenceRank>0 && p.referenceRank<=n).length)).toEqual([2,4,4,5])
  expect(stopped.scores[0].status).toBe('length')
  data.variants[0].scores[0].matched++
  expect(()=>replayInbox(data)).toThrow('Changed nomination recording')
})

test('spreading suggestions assigns each claim once and validates IDs in its own group',async()=>{
  const {groupClaims,challengeResults,challengeInput}=await import('./vault.mjs')
  for(const n of [5,6,31,129,999]) {
    const claims=Array.from({length:n},(_,i)=>'Item '+(i+1))
    const {groups,replies}=JSON.parse(challengeInput({claims,replies:['text'],spread:true}))
    expect(groups.flat()).toEqual(claims.map((text,i)=>[i+1,text]))
    expect(groups).toEqual(groupClaims(groups.flat()))
    const lengths=groups.map(g=>g.length)
    expect(Math.max(...lengths)-Math.min(...lengths)).toBeLessThanOrEqual(1)
    expect(replies).toEqual([[1,'text']])
    const picks=groups.map((g,i)=>({claim:g.at(-1)[0],reply:i+1}))
    const answer=Object.fromEntries(picks.map((p,i)=>['pair'+(i+1),p]))
    const accepted=data=>challengeResults(data,n,[1,2,3,4,5],true)
    expect(accepted(answer)).toEqual({pairs:picks,omitted:0})
    expect(accepted({...answer,pair1:answer.pair2})).toEqual({pairs:picks.slice(1),omitted:1})
    expect(accepted({...answer,pair1:{claim:0,reply:0}})).toEqual({pairs:picks.slice(1),omitted:0})
  }
})
test('a spread review needs five claims and sends all replies in one approved request',async()=>{
  const {challengePairs}=await import('./app.mjs')
  const input={claims:['A','B','C','D','E','F'],replies:['U','V'],language:'ja',consent:true,spread:true}
  let count=0
  const ask=async(task,text)=>{
    count++
    expect(task).toContain('five consecutive groups')
    expect(JSON.parse(text)).toEqual({groups:[[[1,'A'],[2,'B']],[[3,'C']],[[4,'D']],[[5,'E']],[[6,'F']]],replies:[[1,'U'],[2,'V']]})
    return {pair1:{claim:4,reply:1},pair2:{claim:3,reply:2},pair3:{claim:4,reply:1},pair4:{claim:0,reply:0},pair5:{claim:0,reply:0}}
  }
  for(const patch of [{spread:1},{spread:'false'},{claims:['A','B','C','D']}]){
    await expect(challengePairs({...input,...patch},undefined,undefined,ask)).rejects.toThrow()
  }
  expect(await challengePairs(input,undefined,undefined,ask)).toEqual({pairs:[{claim:3,reply:2},{claim:4,reply:1}],omitted:1})
  expect(count).toBe(1)
})
test('a shared search pool can recover a reference for a different claim without direct retrieval',async()=>{
  const {searchReach}=await import('./inbox-study.mjs')
  const trials=[{mode:'spread',picks:[{reply:3,matched:true},{reply:3,matched:true},{reply:2,matched:false}]}]
  const depth=searchReach([[1,2,3],[2,3,1],[2,1,3]],[2,3,0],trials,[1,2])
  expect(depth).toEqual([
    {depth:1,candidates:2,possible:2,direct:0,pooled:1,selected:1,unavailable:1},
    {depth:2,candidates:3,possible:2,direct:2,pooled:2,selected:1,unavailable:0},
  ])
})

test('claim order replay restores original IDs and distinguishes spread from pairing accuracy',async()=>{
  const {replayOrders}=await import('./inbox-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/claim-order.json').json()
  const {rows,metrics,coverage}=replayOrders(data)
  expect(rows).toHaveLength(9)
  expect(metrics.map(m=>[m.fifths,m.matches,m.unique])).toEqual([[6,11,10],[14,12,12],[14,13,12]])
  expect(rows[3].picks[0]).toMatchObject({claim:129,position:1})
  expect(rows[6].picks.at(-1)).toMatchObject({claim:4,position:90})
  expect(coverage.slice(0,2).map(c=>c.unavailable)).toEqual([3,0])
  data.rows[1].picks[0].claim++
  expect(()=>replayOrders(data)).toThrow('Changed presentation order recording')
})

test('A finding can supply a search term without supplying the answer',async()=>{
  const {changeLeads,uncitedLines}=await import('./vault.mjs')
  const refs=[{path:'old',num:2,quote:'StorePolicy waived'}]
  expect(changeLeads({claim:'「配送料」 StorePolicy',scope:'Check FEE_TYPE',refs})).toEqual(['配送料','StorePolicy','FEE_TYPE'])
  const notes=[{path:'old',text:'\r\nStorePolicy waived\r\nStorePolicy amended\r\n'},
    {path:'change',text:'StorePolicy expired\n\nStorePolicy outside'}, {path:'other',text:'storepolicy'}]
  const groups=[[{path:'change',line:1,text:'StorePolicy expired'},{path:'old',line:2,text:'StorePolicy waived\r\nStorePolicy'}]]
  const report=uncitedLines(notes,refs,' StorePolicy ',groups)
  expect(report.counts).toEqual({file:2,excerpt:1,outside:1,unknown:0})
  expect(report.rows.map(r=>[r.num,r.stage])).toEqual([[3,'file'],[1,'excerpt'],[3,'file'],[1,'outside']])
  expect(report.rows[0].quote).toBe('StorePolicy amended')
  expect(uncitedLines(notes,refs,'storepolicy').counts.unknown).toBe(4)
  expect(()=>uncitedLines(notes,refs,' ')).toThrow()
  const last=uncitedLines([{path:'new',line:7,text:'配送料\n'.repeat(11)}],[],'配送料',[],8)
  expect(last.total).toBe(11)
  expect(last.rows.map(r=>r.num)).toEqual([15,16,17])
})

test('The human review holds for missing or unclear support and flags counterevidence',async()=>{
  const {reviewChange}=await import('./vault.mjs')
  expect(reviewChange([])).toBe('pending')
  expect(reviewChange(['pending','supports'])).toBe('pending')
  expect(reviewChange(['supports','supports'],'pending')).toBe('pending')
  expect(reviewChange(['supports','supports'])).toBe('review')
  expect(reviewChange(['supports','unclear'])).toBe('hold')
  expect(reviewChange(['supports','supports'],'unclear')).toBe('hold')
  expect(reviewChange(['contradicts'],'unclear')).toBe('challenge')
  expect(reviewChange(['supports','unclear'],'contradicts')).toBe('challenge')
})

test('The Django lead survives a rejected cross-archive link and has a separate paired check',async()=>{
  const {replayBridge}=await import('./bridge-study.mjs')
  const {trials,trace,checks}=replayBridge()
  expect(trials.map(t=>[t.django.state,t.pep.state])).toEqual([['mismatch','matched'],['matched','ambiguous'],['absent','absent']])
  expect(trace.pivot).toBe('DEFAULT_FILE_STORAGE')
  expect(trace.found.map(r=>r.num)).toEqual([113,614,492])
  expect(trace.found.every(r=>r.present.join(',')==='all,linked')).toBe(true)
  expect(checks.map(c=>c.status)).toEqual(['unresolved','supported'])
  const changed=await Bun.file(import.meta.dir+'/docs/bridge.json').json()
  changed.checks[1].pair.quotes.pop()
  expect(()=>replayBridge(changed)).toThrow('Changed recording')
})

test('discovery comparison counts pairs once and distinguishes availability from selection',async()=>{
  const {compareDiscoveries,reviewReach}=await import('./vault.mjs')
  const a=[{picks:[[1,2],[2,3]]},{picks:[[1,2],[3,4]]}]
  const b=[{picks:[[2,3],[1,5]]}]
  expect(compareDiscoveries(a,b,new Set([2,3,5]))).toEqual({
    first:[[1,2],[3,4]],shared:[[2,3]],second:[[1,5]],absent:[[3,4]],
  })
  expect(compareDiscoveries(a,[]).absent).toEqual([])
  const votes=[
    {vote:'savant',rank:0,before:'yes',after:'no'},
    {vote:'bm25',rank:0,before:'no',after:'yes'},
    {vote:'both',rank:2,before:'',after:''},
    {vote:'shared',rank:1},
    {vote:'unsure',rank:0},
  ]
  expect(reviewReach(votes,1)).toEqual({accepted:3,outside:[1,3],changed:1})
  expect(reviewReach(votes,8)).toEqual({accepted:3,outside:[1],changed:1})
})

test('wider search remains distinct from same-input controls in the recorded comparison',async()=>{
  const {replayDelta}=await import('./inbox-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/discovery-delta.json').json()
  const comparisons=replayDelta(data)
  expect(comparisons.map(c=>{
    const {first,shared,second,absent}=c.orders[0]
    return [first.length,shared.length,second.length,absent.length]
  })).toEqual([[10,2,10,3],[8,4,8,0],[5,4,8,2],[6,3,6,4],[11,1,8,0],[9,3,6,0],[9,3,9,2]])
  expect(comparisons[1].orders[0].tokens).toEqual([483390,186108])
  expect(comparisons[2].orders[0].absent).toEqual([[53,216],[79,222]])
  for(const {orders} of comparisons){
    expect(orders).toHaveLength(4)
    for(const i of [0,1])expect(orders.slice(1).reduce((n,r)=>n+r.tokens[i],0)).toBe(orders[0].tokens[i])
  }
  data.files[0].answer.pair1.reply++
  expect(()=>replayDelta(data)).toThrow('Changed discovery recording')
})

test('blind checks send only one side and candidates in source order',async()=>{
  const {matchCounterparts}=await import('./app.mjs')
  const {payload}=await import('./subq.mjs')
  const test={consent:true,language:'ja',reverse:false,claims:['claim A','claim C'],replies:['red','blue','green'],votes:['red'],paths:['vault/hidden'],pairs:[{claim:1,reply:2}]}
  let calls=0
  const ask=async(task,corpus,signal,onUsage,stage,options)=>{
    calls++
    expect(stage).toBe('counterpart')
    expect(options.language).toBe('ja')
    expect(()=>options.onRetry()).toThrow('No automatic retry')
    expect(JSON.parse(corpus)).toEqual({claims:[[1,'claim A'],[2,'claim C']],replies:[[1,'red'],[2,'blue'],[3,'green']]})
    const body=payload(task,corpus,stage)
    expect(body.response_format.json_schema.schema.required).toEqual(['pick1','pick2','pick3','pick4','pick5'])
    expect(body.messages[2].content).toContain(calls===1?'For each row in claims':'Each row in replies')
    expect(JSON.stringify(body)).not.toContain('vault/hidden')
    return {pick1:2,pick2:0,pick3:1,pick4:0,pick5:0}
  }
  const run=(changes={})=>matchCounterparts({...test,...changes},undefined,undefined,ask)
  expect(await run()).toEqual({ids:[2,0]})
  expect(await run({reverse:true})).toEqual({ids:[2,0,1]})
  for(const bad of [{consent:false},{reverse:'yes'},{claims:[]},{replies:['password=bad']},{claims:Array(6).fill('x')},{reverse:true,replies:Array(6).fill('x')}]){
    await expect(run(bad)).rejects.toThrow()
  }
  expect(calls).toBe(2)
  for(const answer of [{pick1:1},{pick1:1,pick2:-1},{pick1:'2',pick2:2},{pick1:4,pick2:2}]){
    await expect(matchCounterparts(test,undefined,undefined,async()=>answer)).rejects.toThrow('Invalid counterpart')
  }
})

test('two-way agreement is separate from correctness, zero IDs and output limits',async()=>{
  const {matchSummary}=await import('./inbox-study.mjs')
  const wrong={claim:2,reply:4,target:7,available:false,forward:4,reverse:2,search:0}
  const right={claim:9,reply:7,target:7,available:true,forward:7,reverse:9,search:7}
  expect(matchSummary([wrong,right,{...right,forward:null},{...wrong,target:0,forward:0,reverse:null}])).toEqual({
    total:4,distinct:2,original:2,forward:2,reverse:3,both:2,confirmed:1,fullHits:1,searchHits:2,available:2,
  })
})

test('the two-way demo includes all valid nominations and preserves the wrong first pairing',async()=>{
  const {replayMirror,replayOrders}=await import('./inbox-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/reciprocal.json').json()
  const groups=replayMirror(data)
  expect(data.files.length).toBe(18)
  for(const {mode,rows,summary} of groups){
    expect(summary.total).toBe(14)
    expect(rows.map(r=>[r.claim,r.reply])).toEqual(replayOrders().rows.filter(r=>r.mode===mode).flatMap(r=>r.picks.map(p=>[p.claim,p.reply])))
  }
  expect(groups.map(({summary:s})=>[s.both,s.confirmed,s.fullHits,s.searchHits])).toEqual([[8,8,8,12],[4,4,4,13]])
  expect(data.rows.filter(r=>r.forward===null)).toHaveLength(10)
  expect(data.rows.filter(r=>r.forward===0)).toHaveLength(4)
  const r=groups[0].rows.find(r=>r.claim===105)
  expect([r.reply,r.forward,r.reverse,r.search,r.target,r.available]).toEqual([42,479,103,479,34,true])
  expect(data.plan.requests[2][2]).toBe(40)
  data.files[0].answer.pick1++
  expect(()=>replayMirror(data)).toThrow('Changed matching recording')
})

import { replayDeadlines, traceDeadline } from './deadline-study.mjs'

test('release evidence must be in the supplied pool and in chronological order', () => {
  const rows = [{ id: 617, minor: 12 }, { id: 269, minor: 10 }]
  const pair = { earlier: 269, later: 617 }
  expect(traceDeadline(rows, pair)).toEqual(pair)
  expect(traceDeadline(rows.slice(1), pair)).toBeNull()
  expect(traceDeadline(rows, { earlier: 617, later: 269 })).toBeNull()
  expect(traceDeadline(rows, { earlier: 269, later: 269 })).toBeNull()
})

test('the release replay separates model inputs, restored passages and runtime checks', async () => {
  const data = await Bun.file(import.meta.dir + '/docs/deadline.json').json()
  const { trials, runtimes } = replayDeadlines(data)
  expect(trials.map(t => t.count)).toEqual([4269, 90, 1284, 4269])
  expect(trials[0].pairs).toEqual({ earlier: 269, later: 617 })
  expect(data.experiment.restoredCounts).toEqual([5194, 88, 1483, 5194])
  const pair = data.experiment.sources.filter(s => [269, 617].includes(s.id))
  expect(pair.map(s => s.inPools[1])).toEqual([true, false])
  expect(pair.map(s => s.restored[1])).toEqual([false, false])
  expect(pair.every(s => s.restored[2] && s.inPools[2])).toBe(true)
  expect(data.experiment.named.map(rows => rows.length)).toEqual([3, 4])
  expect(runtimes).toHaveLength(7)
  expect(runtimes.at(-1).present.co_lnotab).toBe(true)
  runtimes.at(-1).present.co_lnotab = false
  expect(() => replayDeadlines(data)).toThrow('Changed deadline recording')
  runtimes.at(-1).present.co_lnotab = true
  data.experiment.runs.pop()
  expect(() => replayDeadlines(data)).toThrow('Changed deadline recording')
})

test('subject suggestions use source names and skip pairs already cited together', async () => {
  const { separateMentions } = await import('./vault.mjs')
  const refs = [{quote:'Use data.fetch_records now.'},{quote:'CachePolicy expires.'}]
  expect(separateMentions(refs)).toEqual(['data.fetch_records','CachePolicy'])
  expect(separateMentions([...refs,{quote:'CACHEPOLICY covers data.fetch_records.'}])).toEqual([])
  expect(separateMentions([{quote:'「対象地域」'},{quote:'「契約更新」'}])).toEqual(['対象地域','契約更新'])
  expect(separateMentions([{quote:'No ID here.'},{quote:'An ordinary sentence.'}])).toEqual([])
})

test('a local two-phrase search must find both on one uncited line and preserve origins', async () => {
  const { uncitedLines } = await import('./vault.mjs')
  const notes = [{path:'prior',text:'Foo + Bar\r\nFoo\r\nBar\r\nBar replaced FOO.'},
    {path:'outside',line:42,text:'Bar\nFoo\n'+ 'Foo BAR\n'.repeat(9)}]
  const refs = [{path:'prior',num:1}]
  const hits = [[{path:'prior',line:4,text:'Bar replaced FOO.'}]]
  const search = (word,offset=0) => uncitedLines(notes,refs,'Foo',hits,offset,word)
  expect(search('bAr').counts).toEqual({excerpt:1,file:0,outside:9,unknown:0})
  expect(search('Bar').rows[0]).toEqual({path:'prior',num:4,quote:'Bar replaced FOO.',stage:'excerpt'})
  expect(search('bar',8).rows.map(r=>r.num)).toEqual([51,52])
  for(const term of ['Foo','foo.bar','oo',' ','a\nb'])expect(()=>search(term)).toThrow()
})

test('a chronological pair is insufficient when removal was on schedule', async () => {
  const { restored } = (await import('./deadline-study.mjs')).replayDeadlines()
  expect(restored.run.answer).toEqual({ earlier: 113, later: 2704 })
  expect(restored.sources.map(r => r.id)).toEqual([113, 2663, 2704])
  expect(restored.removed).toBe(restored.due)
  expect(restored.late).toBe(false)
  expect(restored.counts).toEqual([5194, 88, 1483, 99, 1532])
  expect(restored.counts.map((_, i) => restored.sources.filter(s => s.present[i]).length)).toEqual([3, 1, 2, 2, 3])
})

test('adjacent context stays in the same release without cascading or skipping filtered text', async () => {
  const { withFollowingParagraphs } = await import('./deadline-study.mjs')
  const row = (minor, first, text) => ({ minor, first, last: first, text })
  const heading = row(13, 3, 'List:')
  const next = row(13, 5, 'Next:')
  const end = row(13, 7, 'Details')
  const wrong = row(12, 5, 'Other release')
  expect(withFollowingParagraphs([wrong, next, end, heading], [heading])).toEqual([next, heading])
  expect(withFollowingParagraphs([heading, end], [heading])).toEqual([heading])
  expect(withFollowingParagraphs([end, row(13, 9, 'After')], [end])).toEqual([end])
})

test('impact reads the archive once and requires a shared event address across distinct rules', async () => {
  const {reconsider} = await import('./app.mjs')
  const {impactResults} = await import('./vault.mjs')
  const {impactTask} = await import('./subq.mjs')
  const notes = ['First rule','Second rule','New status\nNew status','First   rule'].map((text,i)=>({path:'private/'+i,text}))
  const body = {notes,language:'ja',consent:true,impact:true}
  const first = {earlier:'1.1',exception:'3.1',claim:'Free delivery',confirm:'Free',reject:'Fee',scope:'Post',boundary:''}
  const second = {...first,earlier:'2.1',claim:'Longer loan'}
  let calls = 0
  const ask = async (task,corpus,s,u,stage,options) => {
    calls++
    expect(task).toBe(impactTask)
    expect(stage).toBe('reconsider')
    expect(options.language).toBe('ja')
    expect(corpus).not.toContain('private/')
    expect(JSON.parse(corpus)).toHaveLength(4)
    return {changes:[first,second,{...first,exception:'3.2'}]}
  }
  for(const patch of [{temporary:true},{impact:1},{consent:false}]){
    await expect(reconsider({...body,...patch},undefined,undefined,ask)).rejects.toThrow()
  }
  expect(calls).toBe(0)
  const hit = await reconsider(body,undefined,undefined,ask)
  expect(calls).toBe(1)
  expect(hit.impact).toBe(true)
  expect(hit.changes).toHaveLength(2)
  expect(hit.omitted).toBe(1)
  for (const patch of [{exception:'3.2'},{claim:first.claim},{exception:'3.99'},{earlier:'4.1'},{boundary:'1.1'}]){
    expect(impactResults(notes,{changes:[first,{...second,...patch}]})).toEqual({impact:true,changes:[],omitted:2})
  }
})

test('shared event replay verifies each request and excludes incomplete comparisons and text from CSV', async () => {
  const {replayImpact} = await import('./impact-study.mjs')
  const {impactSummary,reconsiderChecks} = await import('./vault.mjs')
  const {answer:{changes},checks,usage} = await replayImpact()
  expect(usage).toEqual([138760,1378])
  expect(changes.flatMap(reconsiderChecks).map(t=>t.pair.quotes.length)).toEqual([2,1,2,1])
  const progress=impactSummary(changes,checks.flat().slice(0,3))
  expect(progress.completed).toBe(1)
  expect(progress.changed).toBe(1)
  expect(progress.csv).toContain('"2","supported","",""')
  const final=impactSummary(changes,checks.flat())
  expect(final.changed).toBe(2)
  expect(final.csv).not.toMatch(/Larch|record-|partner/i)
  expect(impactSummary(changes,[checks[0][0],checks[0][0]]).changed).toBe(0)
})

test('screen confines opposing language and possible interventions to the named clause while preserving the source',()=>{
  const text='ABC1 was associated with the outcome; XYZ2 was not associated with it, whereas DEF3 inhibition failed.'
  const {candidates}=targetLeads([{pmid:'41',text}])
  expect(candidates.map(c=>[c.symbol,c.passages[0].signal,c.passages[0].direction])).toEqual([
    ['ABC1','mention','positive'],['DEF3','negative','unknown'],['XYZ2','negative','negative']
  ])
  expect(candidates.every(c=>c.passages[0].sentence===text)).toBe(true)
  expect(candidates.map(c=>c.evidence.interventionWording)).toEqual([0,1,0])
})

test('screen holds multiple symbols in one clause for review without assigning a shared direction',()=>{
  const {candidates}=targetLeads([{pmid:'41',text:'ABC1 expression increased relative to XYZ2 expression.'}])
  expect(candidates).toHaveLength(2)
  for(const c of candidates){
    expect(c.evidence).toMatchObject({publications:1,registries:0,ambiguous:1,positive:0,negative:0})
    expect(c.passages[0].signal).toBe('ambiguous')
  }
})

test('screen keeps registry and publication counts separate and does not count trial listings as outcomes',()=>{
  const records=[
    {pmid:'1',text:'ABC1 expression increased.'},
    {pmid:'1',kind:'Article body',text:'ABC1 inhibition failed.'},
    {id:'NCT12345678',kind:'Registry',text:'ABC1 inhibition failed.'},
    {id:'NCT12345678',kind:'Registry',text:'ABC1 was not associated.'}
  ]
  expect(targetLeads(records).candidates[0].evidence).toMatchObject({
    publications:1,registries:1,positive:1,negative:0,interventionWording:1,mixed:false
  })
})

test('screen holds coordinated symbols apart from an explicit null result and respects alias groups',()=>{
  const text='ABC1 and XYZ2 expression increased, but DEF3 was not significantly associated with the outcome.'
  const {candidates}=targetLeads([{pmid:'1',text}])
  expect(candidates.map(c=>[c.symbol,c.passages[0].signal])).toEqual([
    ['ABC1','ambiguous'],['DEF3','negative'],['XYZ2','ambiguous']
  ])
  const merged=targetLeads([{pmid:'2',text:'ABC1 and ABC-1 expression increased.'}],symbolAliases('ABC1 ABC-1'))
  expect(merged.candidates[0].evidence).toMatchObject({ambiguous:0,positive:1})
})

import {hgncIndex, literatureWindow, revealFollowup} from './targets.mjs'

const hgncHeader = 'hgnc_id\tsymbol\tstatus\talias_symbol\tprev_symbol'
test('HGNC preserves ambiguous aliases, previous names and approved collisions without merging',()=>{
  const index=hgncIndex([hgncHeader,'HGNC:1\tABC1\tApproved\t"ABC-1|XYZ2"\tOLD',
    'HGNC:2\tXYZ2\tApproved\tABC-1\t','HGNC:3\tDEF3\tWithdrawn\t\t'].join('\n'))
  expect(index.get('XYZ2').map(r=>r.type)).toEqual(['alias','approved'])
  expect(index.get('ABC-1').map(r=>r.id)).toEqual(['HGNC:1','HGNC:2'])
  expect(index.get('OLD')).toEqual([{id:'HGNC:1',symbol:'ABC1',type:'previous'}])
  expect(index.has('DEF3')).toBe(false)
  expect(()=>hgncIndex('not a table')).toThrow()
  expect(()=>hgncIndex(hgncHeader+'\nHGNC:1\tABC1\tApproved\t\t\nHGNC:1\tXYZ2\tApproved\t\t')).toThrow()
})

const datedPaper=(pmid,date,text='ABC1 expression increased.')=>({pmid,date,text,url:'https://example.org/'+pmid})
test('publication split hides later findings, avoids registry updates and rejects invalid dates and future records',()=>{
  const earlier=[datedPaper('1','2020-2-29')]
  const run=literatureWindow([...earlier,datedPaper('2','2022','DEF3 expression increased.'),
    datedPaper('3','2021-02-29'),datedPaper('4',undefined),datedPaper('5','2023-09-11'),
    {...datedPaper('6','2022'),kind:'Registry'},datedPaper('7','2022-1-1','ABC1 was not associated.'),
    datedPaper('8','2020-13'),datedPaper('9','2020-02-31')],2020,'2023-09-10')
  expect(run.before).toEqual(targetLeads(earlier))
  expect(run.counts).toMatchObject({registry:1,undated:4,future:1,overlap:0})
  expect(()=>revealFollowup(run,['DEF3'])).toThrow()
  expect(()=>revealFollowup(run,['ABC1','ABC1'])).toThrow()
  expect(()=>revealFollowup(run,[])).toThrow()
  expect(()=>literatureWindow(earlier,2023,'2023-09-10')).toThrow()
  const result=revealFollowup(run,['ABC1'])
  expect(result.chosen[0].later.evidence.negative).toBe(1)
  expect(result.chosen[0].later.passages[0].work).toBe('pmid:7')
  expect(JSON.stringify(result)).not.toContain('DEF3')
})

test('later duplicates linked transitively do not count again or change earlier rankings',()=>{
  const original=datedPaper('1','2012')
  const linked={...datedPaper('3','2022'),doi:'10.1/old'}
  const bridge={...datedPaper('1','2021'),doi:'10.1/old'}
  const run=literatureWindow([original,linked,bridge,datedPaper('4','2023','XYZ2 was associated.')],2020,'2024-10-10')
  expect(run.before).toEqual(targetLeads([original]))
  expect(run.counts.overlap).toBe(1)
  expect(revealFollowup(run,['ABC1']).chosen[0].later).toBeNull()
})

test('shortlist comparison uses publication frequency before the cutoff and excludes retracted follow-up',()=>{
  const run=literatureWindow([datedPaper('1','2019'),datedPaper('2','2020'),
    datedPaper('3','2018','XYZ2 expression increased.'),{...datedPaper('4','2021'),flags:['retracted']},
    datedPaper('5','2022','XYZ2 was unchanged.')],2020,'2024-10-10')
  const result=revealFollowup(run,['XYZ2'])
  expect(result.baseline.map(r=>r.symbol)).toEqual(['ABC1'])
  expect(result.baseline[0].later).toBeNull()
  expect(result.chosen[0].later.evidence.negative).toBe(1)
})

import {targetPrompt, targetScope, citedSymbol, noveltyLabel, discoveryCandidates, targetAtlas, reviewRecords} from './targets.mjs'

test('next literature pages escape query data and carry distinct cursors and offsets',async()=>{
  const seen=[]
  const send=async url=>{
    seen.push(new URL(url))
    return Response.json(url.includes('esearch') ? {esearchresult:{idlist:[]}} : {hitCount:210,nextCursorMark:'same',resultList:{result:[]}})
  }
  await research({...approved,provider:'PubMed',offset:100},send)
  const end=await research({...approved,provider:'Europe PMC',cursor:'same'},send)
  expect(seen[0].searchParams.get('retstart')).toBe('100')
  expect(seen[1].searchParams.get('cursorMark')).toBe('same')
  expect(end.nextCursor).toBeNull()
  await expect(research({...approved,provider:'Europe PMC',cursor:'bad&query=x'},send)).rejects.toThrow()
  await expect(research({...approved,provider:'PubMed',offset:-1},send)).rejects.toThrow()
  expect(seen).toHaveLength(2)
})

test('Open Targets sends only the Ensembl ID and rejects partial errors and mismatched target responses',async()=>{
  const query='ENSG00000000001'
  const body={provider:'Open Targets',query,approved:true,notes:'private'}
  const target={id:query,approvedSymbol:'ABC1',associatedDiseases:{count:1,rows:[{disease:{id:'EFO_1',name:'Example'}}]}}
  const hit=await research(body,async(url,opts)=>{
    expect(JSON.parse(opts.body).variables).toEqual({id:query})
    expect(opts.body).not.toContain('private')
    return Response.json({data:{target}})
  })
  expect(hit.diseases[0].id).toBe('EFO_1')
  for (const res of [{errors:[{}],data:{target}},{data:{target:{...target,id:'x'}}}])
    await expect(research(body,async()=>Response.json(res))).rejects.toThrow()
})

test('ChEMBL follows a unique human single-protein accession and rejects unrelated mechanisms',async()=>{
  const body={provider:'ChEMBL',approved:true,query:'P00001'}
  const target={target_chembl_id:'CHEMBL99',organism:'Homo sapiens',target_type:'SINGLE PROTEIN',target_components:[{accession:body.query}]}
  const response=async (targets,id)=>research(body,async url=>Response.json(url.includes('mechanism.json') ?
    {page_meta:{total_count:1},mechanisms:[{molecule_chembl_id:'CHEMBL1',target_chembl_id:id}]}:{targets}))
  expect((await response([target,{...target,target_type:'COMPLEX'}],'CHEMBL99')).mechanisms[0].id).toBe('CHEMBL1')
  expect((await response([target,target])).matches).toBe(2)
  expect((await response([{...target,organism:'other'}])).matches).toBe(0)
  await expect(response([target],'CHEMBL100')).rejects.toThrow()
})

test('beyond-query filter, publication branches and review import reject duplicated, flagged and registration-only shortcuts',()=>{
  const list=[datedPaper('1','2020','ABC1 expression increased. DEF3 expression increased.'),
    {...datedPaper('1','2020','ABC1 expression increased. DEF3 expression increased.'),kind:'Article body'},
    datedPaper('2','2021','ABC1 was unchanged. DEF3 was not associated.'),
    {...datedPaper('3','2019'),flags:['retracted']},
    {...datedPaper('4','2023'),kind:'Registry'},datedPaper('5','2019','No symbol.')]
  const screen=targetLeads(list)
  expect(discoveryCandidates(screen,'DEF3')).toEqual(['ABC1'])
  expect(targetAtlas(screen.candidates).map(g=>g.symbols)).toEqual([['ABC1','DEF3'],['ABC1','DEF3']])
  expect(reviewRecords(list,screen).map(r=>r.pmid)).toEqual(['1','2','5'])
  expect(reviewRecords(list,screen,'ABC1').map(r=>r.pmid)).toEqual(['1','2'])
  expect(reviewRecords(list,screen)[0].kind).toBe('Article body')
})

test('review metadata follows the publication across sources, report passages and input selection',()=>{
  const records=[
    {pmid:'1',provider:'PubMed',text:'VDR expression increased.'},
    {pmid:'1',provider:'Europe PMC',text:'VDR expression increased.',types:['Systematic Review']},
    {pmid:'2',provider:'Europe PMC',text:'VDR expression was unchanged.'},
  ]
  const report=targetLeads(records)
  const c=report.candidates.find(c=>c.symbol==='VDR')
  expect(c.evidence.reviews).toBe(1)
  expect(c.evidence.publications).toBe(2)
  expect(c.passages.filter(p=>p.review).map(p=>p.work)).toEqual(['pmid:1'])
  expect(reviewRecords(records,report,'VDR').filter(r=>r.review).map(r=>r.pmid)).toEqual(['1'])
})

test('novelty labels require documented assessment and do not promote a failed intervention to a novel finding',()=>{
  const item={verified:true,checked:true,reference:'paper1',reason:'prior search checked',prior:'none'}
  const evidence={publications:2}
  for(const key of ['verified','checked','reference','reason'])
    expect(noveltyLabel({...item,[key]:null},evidence)).toBe('unresolved')
  for(const key of ['ambiguous','interventionWording','registries'])
    expect(noveltyLabel(item,{...evidence,[key]:1})).toBe('unresolved')
  expect(noveltyLabel(item,evidence)).toBe('potential')
  expect(noveltyLabel(item,{...evidence,reviews:1})).toBe('unresolved')
  expect(noveltyLabel({...item,sameDisease:true},evidence)).toBe('established')
  expect(noveltyLabel({...item,overlooked:true},evidence)).toBe('overlooked')
  expect(noveltyLabel({...item,emerging:true},evidence)).toBe('emerging')
  expect(noveltyLabel({...item,otherDisease:true},evidence)).toBe('indication')
})

test('target selection checks symbol boundaries, list membership and distinct supporting papers',async()=>{
  const {discover}=await import('./serendipity.mjs')
  const question=targetPrompt('public topic',['ABC1'])
  expect(targetScope(question)).toEqual({topic:'public topic',symbols:['ABC1']})
  expect(()=>targetScope('Target Discovery · any drug\ntopic')).toThrow()
  expect(citedSymbol('ABC1',[{path:'a',quote:'ABC1'},{path:'a',quote:'ABC1'}])).toBe(false)
  const notes=[{path:'a',text:'ABC1 was  associated in group A.'},{path:'b',text:'ABC1 was associated in group B. ABC11 expression increased.'}]
  const run=async(idea,quote)=>{
    const errors=[],profiles=[]
    let calls=0
    const result=await discover(notes,1,async()=>++calls===1?{ideas:[idea]}:{
      assessment:'uncertain',experiment:'compare literature',against:[],
      support:[{path:'a',quote:'ABC1 was associated in group A.'},{path:'b',quote}]
    },'drug',errors,profiles,[],[],question)
    return {errors,calls,result,profiles}
  }
  expect((await run('Wrong candidate')).calls).toBe(1)
  expect((await run('ABC1 hypothesis','ABC11 expression increased.')).errors.join()).toContain('Missing exact symbol')
  const valid=await run('ABC1 hypothesis','ABC1 was associated in group B.')
  expect(valid.profiles).toHaveLength(1)
  expect(valid.result).toContain('ABC1 was  associated in group A.')
  expect((await run('ABC1 hypothesis','ABC1 was associated in group C.')).profiles).toHaveLength(0)
})

import { replayPapers, scorePaperRun, verifyPassage } from './paper-study.mjs'

test('trial replay separates input coverage, citations and exact estimates',()=>{
  const {rows,control}=replayPapers()
  expect(control).toEqual({queries:6,full:6,tfidf:4})
  const [trial,screen]=rows
  expect(trial.ids).toHaveLength(497)
  expect(screen.ids).toHaveLength(225)
  for(const row of [trial,screen]){
    expect(new Set(row.ids).size).toBe(row.ids.length)
    expect(row.arms).toHaveLength(4)
    for (const item of row.arms) {
      expect(item.score.estimates).toBeLessThanOrEqual(item.score.cited)
      expect(item.score.cited).toBeLessThanOrEqual(item.score.available)
    }
  }
  expect(trial.arms[0].score.papers.map(p=>p.rank)).toEqual([46,374])
  expect(trial.arms[1].score.papers.map(p=>p.rank)).toEqual([1,7])
  expect(trial.arms[1].score).toMatchObject({available:2,cited:0,estimates:0})
  expect(trial.arms[1].rejected).toEqual(['Fewer than two distinct supporting sources'])
  expect(trial.arms[1].interrupted).toEqual([trial.arms[1].calls[1].digest])
  expect(trial.arms[3].score.papers.map(p=>p.roles)).toEqual([['−'],['+']])
  expect(screen.arms[2].score).toMatchObject({available:3,cited:3})
  expect(trial.arms[2].score).toMatchObject({cited:2,estimates:0})
  expect(trial.arms[3].score).toMatchObject({cited:2,estimates:2})
  expect(screen.arms[0].score.papers.map(p=>p.rank)).toEqual([188,50,51])
  expect(screen.arms[1].score).toMatchObject({available:2,cited:2})
  expect(screen.arms[3].score.papers.map(p=>p.flags)).toEqual([['aim'],['review'],[]])
})

test('the paper comparison rejects duplicates and citations outside the actual selection',()=>{
  const [row]=replayPapers().rows
  const arm=row.arms[0], full=row.arms.at(-1)
  expect(()=>scorePaperRun(row,{...arm,order:[...arm.order,arm.order[0]]})).toThrow('Invalid paper order')
  expect(()=>scorePaperRun(row,{...arm,checked:full.checked})).toThrow('Invalid citation')
  expect(()=>scorePaperRun(row,{...arm,calls:[]})).toThrow('Incomplete run')
})

import { paperCoverage } from './target-workspace.mjs'
test('local ranking keeps one version per paper and checks for the actual sentence in that version',()=>{
  const entries=[
    {pmid:'11',text:'VDR expression increased.',url:'https://example.org/11'},
    {pmid:'11',text:'An unrelated body about joints.',kind:'Article body',url:'https://example.org/body'},
    {pmid:'22',text:'VDR expression was unchanged.',url:'https://example.org/22'},
    {pmid:'33',text:'Shoulder pain.',url:'https://example.org/33'},
  ]
  const report=targetLeads(entries)
  const lead=report.candidates.find(c=>c.symbol==='VDR')
  const first=paperCoverage(entries,report,lead,'joints',8)
  expect(first).toMatchObject({works:2,total:3,retained:1,passages:0})
  const next=paperCoverage(entries,report,lead,'joints VDR',8)
  expect(next).toMatchObject({works:2,total:3,retained:2,passages:1})
  expect(paperCoverage(entries,report,lead,'pain',1).retained).toBe(0)
})

test('the archived passage check binds both the exact text and the estimate to its paper',()=>{
  const quote='RR 0.80, 95% CI 0.70 to 0.90'
  const quoteHash=new Bun.CryptoHasher('sha256').update(JSON.stringify(quote)).digest('hex')
  const hit={offset:2,length:quote.length,pmid:'1',quoteHash,estimate:true}
  const refs=[['1','0.80','0.70','0.90']]
  expect(()=>verifyPassage('a '+quote,hit,refs)).not.toThrow()
  expect(()=>verifyPassage('a '+quote.replace('0.70','0.71'),hit,refs)).toThrow('Changed quotation')
  expect(()=>verifyPassage('a '+quote,{...hit,estimate:false},refs)).toThrow('Changed estimate')
})

import {sharedRegistrations} from './targets.mjs'
import {trialPlan,trialSet,scoreLinks} from './trial-links.mjs'
import {replayLinks} from './paper-study.mjs'

test('a shared registration is a review prompt across distinct included publications',()=>{
  const publications=[1,2,3,4].map(n=>({work:'w'+n,keys:['pmid:'+n],excluded:n===3}))
  const records=publications.map((p,i)=>({pmid:i+1,text:'Trial NCT01234567. Also nct01234567.',kind:i===3?'Registry':'Abstract'}))
  const links=sharedRegistrations([...records,records[0]],{publications})
  expect(links.map(l=>l.id)).toEqual(['NCT01234567'])
  expect(links[0].works.map(r=>r.work)).toEqual(['w1','w2'])
  expect(sharedRegistrations([records[0],records[0]],{publications})).toEqual([])
  expect(sharedRegistrations([{pmid:2,text:'NCT012345678'},records[0]],{publications})).toEqual([])
})

test('trial requests strip registration IDs and metadata before ranking or prompting',()=>{
  const queryString='TITLE_ABS:"insomnia" AND ABSTRACT:"clinicaltrials.gov" AND SRC:MED AND FIRST_PDATE:[2015-01-01 TO 2025-12-31]'
  const sample={pmid:'44000001',title:'Insomnia NCT01234567',abstractText:'Insomnia. NCT01234567 and nct01234567.'}
  const result=[sample,sample,{...sample,pmid:'44000002',abstractText:'More on insomnia. NCT02222222.'},
    {...sample,pmid:'44000003',abstractText:'NCT01111111 and NCT02222222.'},
    {pmid:'44000004',title:'Other',abstractText:'Another topic NCT01111111.'}]
  const papers=trialSet({request:{queryString},resultList:{result}},'sleep')
  expect(papers).toHaveLength(3)
  for(const arm of trialPlan(papers,'sleep').arms){
    expect(JSON.stringify(arm.body)).not.toMatch(/01234567|02222222|4400000|nct\d/i)
    expect(arm.body.messages[1].content).toContain('Insomnia')
  }
})

test('trial scoring checks both sources and locations and refuses double counting',()=>{
  const papers=[1,2,3,4].map(id=>({id,count:2,code:id===4?'NCT11111111':'NCT00000001'}))
  const p={a:1,b:2,sa:1,sb:2,reason:'shared clue'}
  const score=(...pairs)=>scoreLinks(papers,[1,2,3,4],pairs)
  expect(score(p,{...p,a:3,b:4})).toMatchObject({available:1,possible:1,matched:1,distinct:1})
  expect(score()).toMatchObject({matched:0,results:[]})
  for(const b of [1,5])expect(()=>score({...p,b})).toThrow()
  expect(()=>score(p,{...p,a:3})).toThrow()
  expect(()=>score({...p,sa:0})).toThrow()
  expect(()=>score({...p,sb:3})).toThrow()
  expect(()=>scoreLinks(papers,[1,3],[p])).toThrow()
})

test('public masked trial audit distinguishes held-out agreement and input overlap',()=>{
  const rows=replayLinks()
  expect(rows.map(r=>r.methods[0].ids.length)).toEqual([360,412,367])
  expect(rows.map(r=>r.methods[0].matched)).toEqual([5,5,4])
  expect(rows.map(r=>r.methods[0].available)).toEqual([44,43,47])
  expect(rows.map(r=>r.methods[1].matched)).toEqual([0,0,1])
  expect(rows[0].methods[2].previous.status).toBe('length')
  for(const {methods} of rows) {
    expect(methods).toHaveLength(5)
    expect(methods[0].missed).toBe(methods[0].matched)
    for(const m of methods){
      const seen=new Set()
      for(const result of m.results){
        const [a,b]=result.sources
        expect(result.match).toBe(a.code===b.code)
        expect(a.pmid).not.toBe(b.pmid)
        for(const paper of [a,b]){
          expect(m.ids).toContain(paper.id)
          expect(seen.has(paper.id)).toBe(false)
          seen.add(paper.id)
          expect(paper.title).not.toMatch(/NCT\d{8}/i)
        }
        expect(result.retained).toEqual(result.depth.map((n,k)=>!!n&&n<=methods[k+1].ids.length))
      }
    }
  }
})

import {directPairs, secondaryMarkers, widerRequest, trialHTML, trialSite} from './paper-study.mjs'

test('direct comparison uses numeric clues only in the numeric arm and cannot reuse a paper',()=>{
  const docs=['alpha 19','alpha 21','alpha 19','beta','beta'].map((text,i)=>({id:i+1,text}))
  const words=directPairs(docs)
  const numeric=directPairs(docs,true)
  expect(words.map(p=>[p.a,p.b])).toContainEqual([1,2])
  expect(numeric.map(p=>[p.a,p.b])).toContainEqual([1,3])
  expect(words).toHaveLength(2)
  expect(numeric).toHaveLength(2)
  expect(directPairs(docs.map(p=>({...p,code:'NCT00000001'})))).toEqual(words)
})

test('wider selection uses exactly the first 32 distinct search hits in full-request order',()=>{
  const input=Array.from({length:40},(_,i)=>({id:i+1,sentences:['redacted']}))
  const body={messages:[{content:'system'},{content:JSON.stringify(input)},{content:'task'}],model:'frozen'}
  const order=input.map(p=>p.id).reverse()
  const result=widerRequest(body,order)
  expect(result.ids).toEqual(input.slice(8).map(p=>p.id))
  expect(result.body.messages[1].content).toBe(JSON.stringify(input.slice(8)))
  expect(body.messages[1].content).toBe(JSON.stringify(input))
  expect(result.body.messages[2]).toEqual(body.messages[2])
  expect(()=>widerRequest(body,[40,...order])).toThrow()
  expect(()=>widerRequest(body,[41,...order])).toThrow()
})

test('the marker check requires the same non-NCT string in different records',()=>{
  const papers=['ISRCTN01234567 ISRCTN01234567','isrctn01234567','2019-123456-78','2019-123456-78','ISRCTN99999999 ISRCTN99999999']
  expect(secondaryMarkers(papers.map((s,i)=>({id:i+1,sentences:[s]})))).toEqual([[1,2],[3,4]])
})

test('matched full and wider pairs separate search exclusions from different choices',()=>{
  const rows=replayLinks()
  expect(rows.map(d=>d.methods[3].possible)).toEqual([9,10,12])
  expect(rows.map(d=>d.methods[3].matched)).toEqual([1,5,5])
  expect(rows.map(d=>d.local.map(m=>m.matched))).toEqual([[1,0],[4,4],[3,4]])
  const keys=group=>new Set(group.filter(p=>p.match).map(p=>p.sources.map(s=>s.pmid).sort().join('/')))
  const full=rows.flatMap(d=>d.methods[0].results)
  const wide=rows.flatMap(d=>d.methods[3].results)
  expect(full.filter(p=>p.match&&p.depth[1]>32)).toHaveLength(11)
  expect([...keys(full)].filter(key=>keys(wide).has(key))).toHaveLength(2)
  expect(full.filter(p=>p.sharedMarker)).toHaveLength(0)
  expect(wide.filter(p=>p.sharedMarker)).toHaveLength(1)
  for (const {local,methods} of rows) {
    expect(methods[3].ids).toHaveLength(32)
    for(const m of local){
      expect(new Set(m.results.flatMap(p=>[p.a,p.b])).size).toBe(10)
      expect(m.results.every(p=>p.match===(p.sources[0].code===p.sources[1].code))).toBe(true)
    }
  }
})

test('the static site stages only the replay and downloads and refuses existing directories',async()=>{
  const {mkdtemp,readdir,unlink,rmdir,readFile}=await import('node:fs/promises')
  const {tmpdir}=await import('node:os')
  const root=await mkdtemp(tmpdir()+'/serendipity-replay-')
  const directory=root+'/site'
  const files=['index.html','search-replay.mp4','trial-links.html']
  try {
    trialSite(directory)
    expect((await readdir(directory)).sort()).toEqual(files)
    const page=await readFile(directory+'/index.html','utf8')
    expect(page).toContain("media-src 'self'")
    expect(page).not.toMatch(/@font-face|font-src/)
    expect(page).not.toContain('id="movie"')
    expect(page).toContain('id="fileCopy"')
    expect(page).toMatch(/<video [^>]*preload="none"/)
    expect(page).not.toMatch(/<video [^>]*src=|<source |\bfetch\(/i)
    expect(page).toContain("clip.src='search-replay.mp4'")
    expect(page).toContain('id="tryScene"')
    expect(page).toContain('const openScene=drawTrials(')
    const scenes=page.split('const scenes=[')[1].split('\n]')[0]
    const jumps=Array.from(scenes.matchAll(/\[(\d+),'(\w+)',(\d+),/g),([,time,route,slot])=>[Number(time),route,Number(slot)])
    expect(jumps).toEqual([
      [0,'challenge',1],[5,'challenge',1],[9,'challenge',2],[12,'challenge',4],
      [15,'challenge',1],[19,'challenge',214],[25,'challenge',0],[35,'reviewLeads',5],[46,'libraryExample',1]
    ])
    for(const name of files.slice(1)){
      const bytes=await readFile(directory+'/'+name)
      expect(bytes.equals(await readFile(import.meta.dir+'/docs/'+name))).toBe(true)
    }
    expect(()=>trialSite(directory)).toThrow(/EEXIST/)
  } finally {
    for(const name of files)if(await Bun.file(directory+'/'+name).exists())await unlink(directory+'/'+name)
    if((await readdir(root)).includes('site'))await rmdir(directory)
    await rmdir(root)
  }
})

test('hosted evidence downloads match offline bytes without loading them in the tour',()=>{
  const files = new Map()
  const page = trialHTML({site:true, writeSource:(name, data)=>files.set(name,data)})
  const parse = html => JSON.parse(html.split('id="periods">')[1].split('</script>')[0]).visualFiles
  const hosted = parse(page)
  const offline = parse(trialHTML())
  expect(Object.keys(hosted)).toEqual(Object.keys(offline))
  expect(files.size).toBeGreaterThan(0)
  for (const [name, {sha256, data}] of Object.entries(offline)) {
    expect(hosted[name]).toEqual({sha256, href:'/evidence/'+name})
    expect(files.get(hosted[name].href.slice(1)).equals(Buffer.from(data,'base64'))).toBe(true)
  }
})

test('the self-contained viewer embeds the checked comparison and stays in sync with the app',async()=>{
  const html=trialHTML()
  expect(html).toBe(await Bun.file(import.meta.dir+'/docs/trial-links.html').text())
  expect(html).toMatch(/:is\(\.tourCard,\.tourRow\)\s*\{[^}]*background:var\(--glass-surface\)[^}]*backdrop-filter:var\(--composer-filter\)/)
  expect(html).not.toMatch(/\.tour(?:Card|Row)[^{]*\{[^}]*border-(?:inline-start|left):/)
  expect(html).toContain('id="tryScene"')
  expect(html).not.toContain('id="fileCopy"')
  expect(html).toContain("default-src 'none'; media-src blob:;")
  const video=html.split('id="movie">')[1].split('</script>')[0]
  expect(Buffer.from(video,'base64').equals(await Bun.file(import.meta.dir+'/docs/search-replay.mp4').bytes())).toBe(true)
  expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+stylesheet|@import |\bfetch\(/i)
  const embedded=JSON.parse(html.split('id="records">')[1].split('</script>')[0])
  expect(embedded).toEqual(JSON.parse(JSON.stringify(replayLinks())))
})

test('both video viewers offer the saved review without loading a separate JSON file',async()=>{
  const example=await Bun.file(import.meta.dir+'/docs/review-example.json').json()
  for(const site of [false,true]){
    const html=trialHTML({site})
    const {groups,exampleReview}=JSON.parse(html.split('id="periods">')[1].split('</script>')[0])
    expect(exampleReview).toEqual(example)
    const {notes,pairs,slot}=restoreReplayReview(groups.scope.followup,exampleReview)
    expect(replayReviewFile(groups.scope.followup,notes,pairs,slot)).toEqual(example)
    expect(html).toContain('id="continueReview"')
  }
})

import {trialPapers, maskedPapers, trialCorpus, checkTrialAnswer, trialEvidence} from './targets.mjs'
import {linkTrials,localTypography} from './app.mjs'

function trialPaper(id,text,extra={}) {
  return {pmid:String(id),url:'https://example.org/'+id,title:'Study '+id,text,...extra}
}

test('trial comparison keeps the longest abstract per work and skips bodies, notices, registries, reviews and retractions',()=>{
  const items=[
    trialPaper(1,'Brief.'),
    trialPaper(1,'A longer abstract. NCT-12345678.'),
    trialPaper(1,'Article body. Extra contents and references.',{kind:'Article body'}),
    trialPaper(2,'Trial.',{kind:'Registry'}),
    trialPaper(3,'Review article.',{types:['Systematic Review']}),
    trialPaper(4,'Notice.',{flags:['notice']}),
    trialPaper(5,'Retracted.',{flags:['retracted']}),
    trialPaper(6,'Original paper.'),
    trialPaper(7,''),
  ]
  const papers=trialPapers(items,targetLeads(items))
  expect(papers.map(p=>p.work)).toEqual(['pmid:1','pmid:6'])
  expect(papers[0].sentences).toEqual(['Study 1','A longer abstract.','NCT-12345678.'])
  expect(papers[0].codes).toEqual(['NCT12345678'])
})

test('only numbered masked titles and abstract sentences are sent, without metadata or notes',()=>{
  const items=[trialPaper(1,'Study NCT: 12345678 and ISRCTN12345678. PMID 12345. 2017-123456-12.'),
    trialPaper(2,'See https://example.org/original and 10.1234/example and mail@example.org. 同じ試験です。追跡報告です。')]
  const papers=trialPapers(items,targetLeads(items))
  const rows=maskedPapers(papers)
  const text=trialCorpus(rows.map(row=>({...row,query:'secret_query',url:'local'})))
  expect(text).not.toMatch(/NCT|ISRCTN|12345678|12345|2017-123456|example|secret_query|local|pmid/i)
  expect(text).toContain('1 Study 1')
  expect(text).toContain('同じ試験です。')
  expect(papers[1].sentences.at(-1)).toBe('追跡報告です。')
  expect(papers[0].sentences[1]).toContain('NCT: 12345678')
})

test('the paid comparison refuses invalid data and missing consent before calling Savant',async()=>{
  const rows=[{id:1,sentences:['1 One']},{id:2,sentences:['1 Two']}]
  const base={language:'en',consent:true,rows}
  let calls=0
  for(const change of [{consent:false},{language:'invalid'},{timeoutMinutes:5},{rows:rows.slice(0,1)},
    {rows:[rows[0],rows[0]]},{rows:Array(2001).fill(rows[0])},
    ...['1 NCT01234567','1 password: abc','2 Incorrect numbering','1 https://example.org','1 '+'x'.repeat(8000000)]
      .map(s=>({rows:[rows[0],{id:2,sentences:[s]}]}))]){
    await expect(linkTrials({...base,...change},undefined,undefined,()=>{calls++})).rejects.toThrow()
  }
  expect(calls).toBe(0)
})

test('trial pair validation preserves valid references, rejects reused papers and ignores invented quotes',()=>{
  const rows=Array.from({length:4},(_,i)=>({id:i+1,sentences:['1 Findings.']}))
  const good={a:1,b:2,sa:1,sb:1,reason:'Common detail'}
  const response=checkTrialAnswer({pairs:[{...good,sa:2},{...good,quote:'invented'},good,{...good,b:3},{...good,a:3,b:4}]},rows)
  expect(response).toEqual({pairs:[good,{...good,a:3,b:4}],excluded:3})
  expect(checkTrialAnswer({pairs:[{...good,b:1},{...good,b:'2'},{...good,b:0},{...good,reason:''}]},rows).excluded).toBe(4)
  expect(()=>checkTrialAnswer({pairs:Array(6).fill(good)},rows)).toThrow()
  expect(()=>checkTrialAnswer({},rows)).toThrow()
})

test('a missing or ambiguous registration cannot silently become a match',()=>{
  const list=['NCT12345678','nct 12345678','NCT12345678 NCT87654321','NCT87654321','No registration']
  const items=list.map((v,i)=>trialPaper(i+1,v))
  const papers=trialPapers(items,targetLeads(items))
  const pairs=[2,3,4,5].map(b=>({a:1,b,sa:2,sb:2,reason:'Hypothesis'}))
  const proof=trialEvidence(papers,pairs)
  expect(proof.map(p=>p.status)).toEqual(['shared','multiple','different','missing'])
  expect(proof[0].sources[1].excerpt).toBe(list[1])
  expect(proof[3].sources[1].codes).toEqual([])
})

test('Savant pair requests use the selected language, a bounded response and no automatic resend',async()=>{
  const {payload}=await import('./subq.mjs')
  const rows=[{id:1,sentences:['1 Study A']},{id:2,sentences:['1 Study B']}]
  let called=0
  const ask=async(task,text,signal,onUsage,stage,options)=>{
    called++
    const body=payload(task,text,stage,undefined,options.language)
    expect(body.response_format.json_schema.schema.properties.pairs.items.required).toEqual(['a','sa','b','sb','reason'])
    expect(body.max_tokens).toBe(10000)
    expect(body.messages[0].content).toContain('Japanese')
    expect(body.messages[1].content).toBe(JSON.stringify(rows))
    expect(()=>options.onRetry()).toThrow()
    return {pairs:[]}
  }
  expect(await linkTrials({language:'ja',consent:true,rows},undefined,undefined,ask)).toEqual({pairs:[],excluded:0})
  expect(called).toBe(1)
})

test('a 128-paper request filters the saved message once and keeps archive order',()=>{
  const rows=Array.from({length:132},(_,i)=>({id:i+1,sentences:['Clue '+i]}))
  const ids=rows.map(r=>r.id).reverse()
  const body={messages:[{content:'task'},{content:JSON.stringify(rows)}],model:'frozen'}
  const result=widerRequest(body,ids,128)
  expect(JSON.parse(result.body.messages[1].content)).toEqual(rows.slice(4))
  expect(result.ids).toEqual(rows.slice(4).map(r=>r.id))
  expect(JSON.parse(body.messages[1].content)).toEqual(rows)
  expect(()=>widerRequest(body,ids.slice(0,127),128)).toThrow()
  expect(()=>widerRequest(body,[132,...ids],128)).toThrow()
  expect(()=>widerRequest(body,ids,129)).toThrow()
})

test('the top 128 contain both papers of all 14 full matches but select two of them',()=>{
  const rows=replayLinks()
  const state=rows.map(({methods})=>{
    const [full,,,wide,deep]=methods
    expect(deep.ids).toHaveLength(128)
    expect(deep.ids.filter(id=>wide.ids.includes(id))).toEqual(wide.ids)
    expect(deep.results).toHaveLength(5)
    expect(deep.matched).toBe(5)
    for(const p of full.results){
      for(const s of p.sources){
        expect(deep.ids.includes(s.id)).toBe(s.ranks[1]<=128)
        expect(wide.ids.includes(s.id)).toBe(s.ranks[1]<=32)
      }
    }
    return full.results.filter(p=>p.match).map(({a,b})=>{
      expect(deep.ids).toContain(a)
      expect(deep.ids).toContain(b)
      return deep.results.some(p=>[a,b].includes(p.a)&&[a,b].includes(p.b))
    })
  })
  expect(state.flat()).toHaveLength(14)
  expect(state.flat().filter(Boolean)).toHaveLength(2)
  expect(rows.reduce((n,d)=>n+d.methods[4].usage.input,0)).toBe(195377)
})

test('three TF-IDF cutoffs together selected four of the full runs’ 14 matches',()=>{
  const rows=replayLinks()
  const keys=i=>new Set(rows.flatMap(({methods})=>methods[i].results.filter(p=>p.match)
    .map(p=>p.sources.map(s=>s.pmid).sort().join('/'))))
  const full=keys(0)
  const overlap=[2,3,4].map(i=>[...keys(i)].filter(k=>full.has(k)))
  expect(full.size).toBe(14)
  expect(overlap.map(g=>g.length)).toEqual([0,2,2])
  expect(new Set(overlap.flat()).size).toBe(4)
  const depth=rows.flatMap(r=>r.methods[0].results.filter(p=>p.match).map(p=>p.depth[1]))
  expect(Math.max(...depth)).toBe(123)
  expect(depth.filter(n=>n<=32)).toHaveLength(3)
  expect(depth.filter(n=>n<=8)).toHaveLength(0)
})

import {trialOrder,combineTrialRuns} from './targets.mjs'
import {neighbors as trialNeighbors} from './open-lineage.mjs'

test('the compact trial ranking follows cosine pair order including ties and skips unrelated text',()=>{
  const words=['blue thin','gold thick','blue thin','purple','gold thick','blue']
  const rows=words.map((s,i)=>({id:i+1,sentences:['1 '+s]}))
  const original=trialNeighbors(words.map((text,id)=>({text,id})),Infinity)
  expect(trialOrder(rows)).toEqual([...original])
  expect(trialOrder(rows)).not.toContain(3)
  expect(trialOrder([{sentences:['only']},{sentences:['only']}])).toEqual([])
  expect(trialOrder(['研究報告','途中経過','研究報告'].map(s=>({sentences:[s]})))).toEqual([2,0])
})

test('the same paper pair across differently numbered inputs preserves both source choices',()=>{
  const pair=(a,b,n)=>({sources:[{id:1,work:a,position:n},{id:2,work:b,position:n}],reason:'Reason '+n})
  const runs=[
    {scope:'32',works:['a','b','c','d'],pairs:[pair('a','b',1)]},
    {scope:'128',works:['b','a','c','d','e','f'],pairs:[pair('b','a',3),pair('c','d',4),pair('e','f',4)]},
  ]
  const {pairs,steps}=combineTrialRuns(runs)
  expect(pairs).toHaveLength(3)
  expect(pairs[0].alsoFound).toEqual([{scope:'128',...pair('b','a',3)}])
  expect(pairs.map(p=>p.availableBefore)).toEqual([false,true,false])
  expect(steps[1]).toMatchObject({added:2,newlyAvailable:1,repeated:1})
  expect(runs[0].pairs[0].alsoFound).toBeUndefined()
  expect(()=>combineTrialRuns([{works:['a'],pairs:[pair('a','x',1)]}])).toThrow()
})

test('separate earlier inputs cannot establish that a pair was available together',()=>{
  const {steps}=combineTrialRuns([{works:['a','b'],pairs:[]},{works:['c','d'],pairs:[]},
    {works:['a','c'],pairs:[{sources:[{work:'a'},{work:'c'}]}]}])
  expect(steps[2].newlyAvailable).toBe(1)
})

test('replaying 32, 128 and full abstracts counts unordered PMID pairs once with every call charged to the total',()=>{
  const rows=replayLinks()
  const seen=new Set()
  let input=0,matches=0
  const stages=[3,4,0].map((method,i)=>{
    let added=0
    for(const row of rows){
      const m=row.methods[method]
      input+=m.usage.input
      for(const pair of m.results){
        const id=pair.sources.map(s=>s.pmid).sort().join('/')
        if(seen.has(id))continue
        seen.add(id)
        if(pair.sources[0].code===pair.sources[1].code)added++
      }
    }
    expect(rows.reduce((sum,d)=>sum+d.sequence[i].matched,0)).toBe(added)
    matches+=added
    return [matches,seen.size,input]
  })
  expect(stages).toEqual([[11,11,50772],[23,23,246149],[33,34,806154]])
  expect(rows.map(d=>d.sequence[2].missingBefore)).toEqual([0,0,0])
})

test('registration census includes unproposed pairs and caps disjoint matches per topic',async()=>{
  const frozen=await Bun.file(import.meta.dir+'/docs/trial-links.json').json()
  const rows=replayLinks()
  const unique=new Set()
  const counts=rows[0].methods.map(()=>[0,0,0])
  for(const [topic,{coverage,methods}] of rows.entries()){
    const {index}=frozen[topic]
    const expected=[]
    for(const a of index)for(const b of index){
      if(a.id>=b.id||a.code!==b.code)continue
      expected.push([a.pmid,b.pmid].join('/'))
    }
    expect(coverage.links.map(l=>l.pmids.join('/')).sort()).toEqual(expected.sort())
    for(const p of coverage.links){
      unique.add([...p.pmids].sort().join('/'))
      const ids=p.pmids.map(id=>index.find(r=>r.pmid===id).id)
      for(const [i,m] of methods.entries()){
        expect(ids.every(id=>m.ids.includes(id))).toBe((i===1?p.bm25:p.similar)<=m.ids.length)
        expect(p.picks.includes(i)).toBe(m.results.some(r=>ids.includes(r.a)&&ids.includes(r.b)))
      }
    }
    coverage.counts.forEach(({available,ceiling,selected},i)=>{
      counts[i][0]+=available
      counts[i][1]+=ceiling
      counts[i][2]+=selected
    })
  }
  const links=rows.flatMap(r=>r.coverage.links)
  expect(unique.size).toBe(289)
  expect(links.filter(p=>!p.picks.length)).toHaveLength(251)
  expect(links.filter(p=>p.picks.length===1&&p.picks[0]===0)).toHaveLength(10)
  expect(counts).toEqual([[289,15,14],[1,1,1],[10,6,6],[45,15,11],[189,15,15]])
})

import {trialSelections} from './targets.mjs'

test('rank windows cover the top 128 without repeats and never send an incomplete block',()=>{
  const order=Array.from({length:150},(_,i)=>(i*7)%150)
  const selections=trialSelections(order,150)
  expect([...selections.keys()]).toEqual(['32','128','all','33-64','65-96','97-128'])
  expect(['32','33-64','65-96','97-128'].flatMap(k=>[...selections.get(k)])).toEqual([...selections.get('128')])
  expect(selections.get('all')).toBeNull()
  expect([...trialSelections(order.slice(0,63),150).keys()]).toEqual(['32','all'])
  expect([...trialSelections(order.slice(0,128),128).keys()]).toEqual(['32','all','33-64','65-96','97-128'])
  expect([...trialSelections([],2).keys()]).toEqual(['all'])
})

test('only a new pair joining separately reviewed papers receives the split flag',()=>{
  const pair=(a,b)=>({sources:[{work:a},{work:b}]})
  const {pairs,steps}=combineTrialRuns([
    {scope:'32',works:['a','b','c','d'],pairs:[pair('a','b')]},
    {scope:'33-64',works:['e','f','g'],pairs:[]},
    {scope:'all',works:['a','b','c','d','e','f','g','h'],pairs:[pair('b','a'),pair('c','e'),pair('f','g'),pair('d','h')]}
  ])
  expect(steps.map(s=>s.previouslySeparate)).toEqual([0,0,1])
  expect(steps[2]).toMatchObject({added:3,repeated:1,newlyAvailable:2})
  expect(pairs.map(p=>p.separate)).toEqual([false,true,false,false])
})

import {compareTrialBlocks,directTrialRanks} from './paper-study.mjs'

test('ranking exact neighbor pairs uses masked text before the hidden ID filter',()=>{
  const rows=['rare word','rare word','common phrase example','common phrase other'].map(text=>({text}))
  const index=['a','b','c','c'].map((code,i)=>({id:i+1,code}))
  expect(directTrialRanks(rows,index)).toEqual({'3-4':2})
  index[0].code='b'
  expect(directTrialRanks(rows,index)).toEqual({'1-2':1,'3-4':2})
})

test('the split comparison interleaves before scoring and distinguishes separated, omitted and repeated pairs',()=>{
  const pair=(a,b,match=true)=>({a,b,match})
  const ids=Array.from({length:128},(_,i)=>i+1)
  const responses=[[pair(2,1),pair(3,4,false),pair(5,6)],[],[pair(66,65),pair(68,67)],[pair(99,100)]]
  const blocks=responses.map((results,i)=>({ids:ids.slice(32*i,32*i+32),usage:{input:10,output:1},results}))
  const deep={ids,results:[pair(1,2),pair(4,40),pair(7,8)]}
  const methods=[{results:[pair(65,66),pair(2,1),pair(42,129)]},{results:[]},{results:[]},blocks[0],deep]
  const result=compareTrialBlocks(methods,blocks)
  expect(result.order.map(p=>p.block)).toEqual([0,2,3,0,2,0])
  expect(result).toMatchObject({input:40,output:4,firstFive:4,matched:5,shared:1})
  expect(result.deep.map(p=>p.state)).toEqual(['picked','apart','omitted'])
  expect(result.unique.map(p=>p.state)).toEqual(['picked','outside'])
  blocks[3].ids[0]=2
  expect(()=>compareTrialBlocks(methods,blocks)).toThrow('Different paper set')
})

test('the archived four disjoint calls cover the identical 128 papers and label every held-out pair',()=>{
  const rows=replayLinks()
  const links=rows.flatMap(r=>r.coverage.links)
  expect(links.filter(p=>p.picks.length||p.order)).toHaveLength(58)
  expect(links.filter(p=>p.picks.includes(4)&&p.order)).toHaveLength(8)
  expect(links.filter(p=>p.picks.join()==='0'&&p.order)).toHaveLength(7)
  expect(rows.map(({split:s})=>[s.matched,s.order.length,s.firstFive])).toEqual([[12,12,5],[17,17,5],[14,15,5]])
  expect(links.filter(p=>p.grouped==='apart')).toHaveLength(73)
  expect(links.filter(p=>p.grouped==='together')).toHaveLength(116)
  expect(links.filter(p=>p.grouped==='outside')).toHaveLength(100)
  expect(links.filter(p=>p.direct<=128&&p.direct)).toHaveLength(179)
  expect(rows.map(d=>d.split.deep.filter(p=>p.state==='apart').length)).toEqual([1,2,1])
  for(const {methods,split,coverage} of rows){
    expect(split.blocks.flatMap(b=>b.ids).sort((a,b)=>a-b)).toEqual(methods[4].ids)
    expect(split.blocks[0].digest).toBe(methods[3].digest)
    const candidates=split.order.map(({block,rank})=>split.blocks[block].results[rank])
    expect(candidates.slice(0,5).filter(p=>p.match).length).toBe(split.firstFive)
    expect(coverage.links.filter(p=>p.order)).toHaveLength(split.matched)
    for(const link of coverage.links.filter(p=>p.order)){
      expect(candidates[link.order-1].sources.map(s=>s.pmid).sort()).toEqual([...link.pmids].sort())
      expect(link.grouped).toBe('together')
    }
  }
})

import {trialPeriods,trialTask} from './targets.mjs'

test('a review update uses dated publications on opposite sides of the cutoff',()=>{
  const papers=['2022-12-31','2023','2024-02-29','2023-02-29',undefined,'2026-01','2024-13-01','2019'].map((date,i)=>
    ({date,work:String(i),sentences:['Title '+i,'Earlier article.'],codes:[]}))
  const eligible=trialPeriods(papers,2022,'2025-12-31')
  expect(eligible.map(p=>p.work)).toEqual(['0','1','2','7'])
  expect(eligible.map(p=>p.period)).toEqual(['earlier','later','later','earlier'])
  expect(papers[0].period).toBeUndefined()
  const rows=maskedPapers(eligible)
  expect(trialCorpus(rows)).not.toMatch(/2022|2023|date|work/)
  expect(trialTask(rows)).toMatch(/across publication periods/)
  expect(trialTask(maskedPapers(papers))).not.toMatch(/across publication periods/)
  const pair={a:2,b:3,sa:1,sb:1,reason:'Shared clue'}
  const result=checkTrialAnswer({pairs:[pair,{...pair,b:1}]},rows)
  expect(result).toEqual({pairs:[{...pair,b:1}],excluded:1,samePeriod:1})
  const proof=trialEvidence(eligible,result.pairs)
  expect(proof[0].sources.map(s=>s.date)).toEqual(['2023','2022-12-31'])
  expect(()=>trialPeriods(papers,2025,'2025-12-31')).toThrow()
})

test('the local comparison ignores same-period neighbors, even exact duplicates',()=>{
  const rows=['rare example','rare example','different term','different term','rare'].map((s,i)=>({
    id:i+1,period:i<2?'earlier':'later',sentences:['1 '+s]
  }))
  expect(trialOrder(rows)).toEqual([4,0,1])
  expect(()=>trialCorpus(rows.slice(0,2))).toThrow()
  expect(()=>trialCorpus([...rows,{id:6,sentences:['1 x']}])).toThrow()
  expect(()=>trialCorpus([...rows,{id:6,period:'injected',sentences:['1 x']}])).toThrow()
})

test('the approved update uses the larger output allowance and excludes a same-period reply',async()=>{
  const rows=['earlier','earlier','later'].map((period,i)=>({period,id:i+1,sentences:['1 title']}))
  const response=await linkTrials({language:'en',consent:true,rows},undefined,undefined,async(task,text,signal,onUsage,stage)=>{
    const body=(await import('./subq.mjs')).payload(task,text,stage)
    expect(body.max_tokens).toBe(32768)
    expect(task).toContain('across publication periods')
    expect(JSON.parse(text)).toEqual(rows)
    return {pairs:[{a:1,b:2,sa:1,sb:1,reason:'Bad period'}]}
  })
  expect(response).toEqual({pairs:[],excluded:1,samePeriod:1})
})

import {periodReplay,scorePeriods} from './period-study.mjs'
import {trialInput} from './targets.mjs'

test('grouping preserves order within each period and leaves the local source list intact',()=>{
  const papers=['later','earlier','later','earlier'].map((period,id)=>({period,id,sentences:['title']}))
  const ordered=trialInput(papers)
  expect(papers.map(p=>p.id)).toEqual([0,1,2,3])
  expect(ordered.map(p=>p.id)).toEqual([1,3,0,2])
  const rows=maskedPapers(ordered)
  expect(rows.map(p=>p.id)).toEqual([1,2,3,4])
  expect(trialTask(rows)).toContain('a <= 2 < b')
})

test('year comparison retains failed slots and distinguishes pair rank from paper cutoff',()=>{
  const {methods,earlier,later,coverage,attempts,registrations,changed}=periodReplay()
  expect(changed).toBe(12)
  expect(methods.map(m=>m.indexMatches)).toEqual([3,5,4])
  expect([earlier,later,coverage.length,registrations]).toEqual([641,495,102,56])
  expect([attempts.truncated.output,attempts.matched,attempts.samePeriod]).toEqual([10000,3,2])
  expect(methods.map(m=>[m.available,m.matched])).toEqual([[102,4],[49,5],[102,4]])
  const [full,short]=methods
  expect([full.samePeriod,full.excluded,short.excluded]).toEqual([1,1,0])
  const beyond=full.picks.filter(p=>p.match&&p.depth>128)
  expect(beyond).toHaveLength(1)
  expect(beyond[0].rank).toBe(136)
  expect(beyond[0].crossIndex).toBe(false)
  expect(beyond[0].registrationDepth).toBe(77)
  expect(periodReplay().registrationDepths.filter(n=>n<=128)).toHaveLength(36)
  expect(beyond[0].sources.map(p=>p.indexed)).toEqual(['2021-10-19','2022-08-09'])
  expect(beyond[0].sources.map(p=>[p.pmid,p.rank,p.code])).toEqual([
    ['34657160',77,'NCT02660385'],['35938348',192,'NCT02660385']
  ])
  expect(new Set([...full.picks,...short.picks].map(p=>p.key)).size).toBe(9)
})

test('a reordered input cannot inherit the score of a saved request',async()=>{
  const record=await Bun.file(import.meta.dir+'/docs/periods.json').json()
  record.lock.plan.arms[1].ids.reverse()
  expect(()=>scorePeriods(record)).toThrow('Changed request')
})

test('new requests mask additional registry clues while old results remain reproducible',()=>{
  const papers=['CRIS KCT0002848','actrn: 12610000495022'].map(s=>({sentences:[s]}))
  const text=trialCorpus(maskedPapers(papers))
  expect(text).not.toMatch(/KCT|ACTRN|0002848|12610000495022/i)
  expect(text.match(/\[masked\]/g)).toHaveLength(2)
  const prior=maskedPapers(papers,{recorded:true})
  expect(()=>trialCorpus(prior)).toThrow('paper contents')
  expect(trialCorpus(prior,{recorded:true})).toContain('KCT0002848')
})

import {groupInput,commonText,checkGroups,groupEvidence} from './trial-groups.mjs'
import {connectionQueue,readConnection,discoveryPortfolio as groupsForReview} from './vault.mjs'

test('the group mask removes dates, capitalized names, rare words, IDs and metadata before selection',async()=>{
  const papers=Array.from({length:10},(_,i)=>({pmid:i,path:'private',period:i<5?'earlier':'later',
    sentences:['1 June 2020 [private] NCT23456789 HeartSleep shared masked '+(i?'rare':'')]}))
  const rows=commonText(papers)
  expect(rows.every(r=>r.text==='shared masked')).toBe(true)
  const first={consent:true,language:'ja',grouped:true,rows}
  const answer={groups:[{ids:[1,2,6],reason:'same design'}]}
  const got=await linkTrials(first,null,null,async(task,text,signal,usage,stage)=>{
    expect(stage).toBe('trialGroups')
    expect(JSON.parse(text)).toEqual(rows.map((r,i)=>({id:i+1,...r})))
    return answer
  })
  expect(got.groups[0].ids).toEqual([1,2,6])
  for(const text of ['name 2024','BC','NCT01234000','a','']){
    expect(()=>groupInput([{...rows[0],text},...rows.slice(1)])).toThrow()
  }
  expect(()=>groupInput(rows.toReversed())).toThrow()
  await expect(linkTrials({...first,consent:false},null,null,()=>answer)).rejects.toThrow()
})

test('duplicates, one period and unknown paper IDs cannot fill a group slot',()=>{
  const rows=Array.from({length:8},(_,i)=>({work:String(i),period:i<4?'earlier':'later',codes:['NCT12345678']}))
  const groups=[[1,1,8],[1,2,3],[1,3,9],[1,2,5],[1,4,7]].map(ids=>({ids,reason:'same design'}))
  const result=checkGroups({groups},rows)
  expect(result.excluded).toBe(4)
  expect(result.rejected[1]).toEqual({slot:2,issue:'single',ids:[1,2,3]})
  expect(result.rejected[0].ids).toBeUndefined()
  expect(result.groups[0].slot).toBe(4)
  const shared=groupEvidence(result.groups,rows.slice(0,6),rows)[0]
  expect(shared.status).toBe('shared')
  expect(shared.others.map(p=>p.sent)).toEqual([true,true,true,false,false])
  rows[0].codes=['NCT11111111']
  expect(groupEvidence(result.groups,rows,rows)[0].status).toBe('different')
  rows[0].codes=[]
  expect(groupEvidence(result.groups,rows,rows)[0].status).toBe('unknown')
})

test('discovery finds an indirect question and refuses a triangle or a malformed watch file',()=>{
  const item=(...paths)=>({claim:'long enough',profile:{},citations:paths.map(path=>({path,quote:path+' words',sign:'+',num:'1'}))})
  const a=item('red'),b=item('red','blue'),c=item('blue')
  const first=connectionQueue(groupsForReview([a,b,c]))[0]
  expect(first.via).toEqual([0,2,'red','blue'])
  expect(first.index).toBe(1)
  expect(connectionQueue(groupsForReview([a,b,b])).every(r=>!r.via)).toBe(true)
  const packet=JSON.stringify({...b,version:'citation-watch-1'})
  expect(readConnection(packet).citations).toEqual(b.citations)
  expect(()=>readConnection(packet.replace('+','?'))).toThrow()
  expect(()=>readConnection('{}')).toThrow()
})

import {compareGroups,proposalDifferences} from './trial-groups.mjs'
import {groupReplay,score as scoreTrialGroups} from './group-study.mjs'

test('compare group membership across requests without relying on slot numbers',()=>{
  const members=['a','b','c'].map(work=>({work}))
  const runs=[
    {scope:'32',works:['a','b'],groups:[]},
    {scope:'128',works:['a','b','c'],groups:[{members:members.slice(0,2)}]},
    {scope:'all',works:['a','b','c'],groups:[{members:members.toReversed()}]},
  ]
  expect(compareGroups({members},runs).map(r=>[r.selected,r.count])).toEqual([[false,2],[false,3],[true,3]])
})

test('a pure subset earns no exact credit even when the missing paper was not sent',()=>{
  const rows=['earlier','earlier','later','later'].map(period=>({period,code:'same'}))
  const result=scoreTrialGroups({groups:[{ids:[1,2,3],reason:'trial'}]},[0,1,2],rows)
  expect([result.exact,result.partial,result.empty]).toEqual([0,1,4])
  expect(result.picks[0].missing[0]).toBe(rows[3])
})

test('frozen masked group calls retain every slot, including two invalid proposals and two empty slots',()=>{
  const {methods,total}=groupReplay()
  expect(total).toBe(22)
  expect(methods.map(m=>[m.available,m.exact,m.partial,m.mixed,m.excluded,m.empty]))
    .toEqual([[22,2,0,1,2,0],[3,1,0,2,0,2],[6,3,1,1,0,0]])
  const lead=methods[0].picks.find(p=>p.slot===5)
  expect(lead.members.map(p=>p.pmid)).toEqual(['31959226','40152243','41170529'])
  for(const p of lead.members){
    expect(p.present).toEqual([true,false,false])
    expect(p.code).toBe('NCT03589703')
  }
  expect(methods[0].rejected.every(g=>g.single)).toBe(true)
})

import {groupAudit} from './group-study.mjs'
import {localGroups} from './trial-groups.mjs'

test('local groups require reciprocal neighbors across both periods',()=>{
  const rows=['alpha','alpha','alpha','beta','beta','beta'].map((text,i)=>({text,period:i===2?'later':'earlier'}))
  const result=localGroups(rows)
  expect(result.count).toBe(1)
  expect(result.picks[0].ids).toEqual([0,1,2])
})

test('the cutoff counts complete registrations and preserves the four different answer lists',async()=>{
  const replay=groupReplay()
  const {local,census}=replay
  expect([local.count,local.exact,local.partial,local.mixed]).toEqual([102,1,2,2])
  expect(new Set(census.map(f=>f.code)).size).toBe(22)
  expect(census.filter(f=>f.slots.some(Boolean))).toHaveLength(5)
  const lead=census.find(f=>f.code==='NCT03589703')
  expect(lead.members.map(p=>p.rank)).toEqual([233,266,946])
  expect(lead.slots).toEqual([5,0,0,0])
  expect([128,945,946,1136].map(k=>census.filter(f=>f.depth<=k).length)).toEqual([3,15,16,22])
  expect(groupAudit(replay)).toBe(await Bun.file(new URL('./docs/trial-depth.csv',import.meta.url)).text())
})

import {registrationCoverage,decodePeriodGroups} from './trial-groups.mjs'

test('only unambiguous cross-period registrations count toward local selection coverage',()=>{
  const rows=['A','A','A','B','B','B','C','C','A,B',''].map((code,i)=>({
    work:String(i),codes:code?code.split(','):[],period:[2,7,8].includes(i)?'later':'earlier',
  }))
  const coverage=registrationCoverage([...rows,rows[2]],rows.slice(0,2))
  expect(coverage).toEqual([{code:'A',count:3,missing:[rows[2]]}])
  expect(registrationCoverage(rows,rows)[0].missing).toEqual([])
  expect(registrationCoverage([],[])).toEqual([])
})

test('separate period fields enforce membership and preserve abstentions and slot numbers',()=>{
  const rows=['earlier','earlier','later','later','later','earlier'].map(period=>({period}))
  const data={
    group1:{earlier:[1,2],later:[6],reason:'single period'},
    group2:{earlier:[3],later:[1,4],reason:'swapped'},
    group3:{earlier:[],later:[],reason:''},
    group4:{earlier:[1,2],later:[4],reason:'valid'},
    group5:{earlier:[1],later:[3,5],reason:'reused'}
  }
  const result=checkGroups(decodePeriodGroups(data,rows),rows)
  expect(result.rejected.map(r=>r.slot)).toEqual([1,2,5])
  expect(result).toMatchObject({excluded:3,empty:1,groups:[{slot:4,ids:[1,2,4],reason:'valid'}]})
  expect(()=>decodePeriodGroups({...data,group5:null},rows)).toThrow()
})

import {replayReplication} from './replication.mjs'

test('A disjoint sample keeps failed proposals and distinguishes unrun selections from zero',async()=>{
  const result=replayReplication()
  expect(result.total).toBe(13)
  expect(result.beyond).toEqual([])
  expect(result.failed.empty).toBe(4)
  expect(result.failed.papers.map(p=>p.code)).toEqual(Array(4).fill('NCT04152083'))
  expect(result.methods.map(m=>m.available)).toEqual([13,1,3])
  expect(result.methods.slice(1).every(m=>m.notRun&&!('exact' in m))).toBe(true)
  const [full]=result.methods
  expect(full).toMatchObject({exact:0,partial:1,mixed:1,excluded:3,empty:0})
  expect(full.rejected.map(r=>r.misplaced)).toEqual([[145],[254],[212]])
  expect(full.picks[0].missing.map(p=>p.pmid)).toEqual(['33910942'])
  expect(full.picks[0].members.map(p=>p.rank)).toContain(355)
  expect(result.local).toMatchObject({exact:0,partial:1,mixed:4})
  expect(groupAudit(result)).toBe(await Bun.file(new URL('./docs/replication-depth.csv',import.meta.url)).text())
})

import {nextPaper,rankNeighbors} from './similarity.mjs'
import {followupReplay,followupAudit} from './next-paper.mjs'

test('An extra paper maximizes mean similarity over every member without using registration metadata',()=>{
  const docs=['blue','red','red green','blue red','red','violet'].map((text,i)=>({text,code:i===3?'different':'same'}))
  const seeds=[0,1,2]
  const pairs=rankNeighbors(docs,false,new Set(seeds))
  const scores=docs.map((_,i)=>pairs.filter(p=>p.i===i).reduce((n,p)=>n+p.score,0)/seeds.length)
  const choice=nextPaper(docs)(seeds)
  expect(choice.i).toBe(3)
  expect(choice.score).toBeCloseTo(Math.max(...scores),12)
  expect(nextPaper(docs.map(({text})=>({text})))([2,0,1])).toEqual(choice)
})

test('Suggestions exclude members, abstain without overlap and break ties in collection order',()=>{
  const choose=nextPaper(['blue','blue','green','blue'].map(text=>({text})))
  expect(choose([0]).i).toBe(1)
  expect(choose([0,1]).i).toBe(3)
  expect(choose([2])).toBeNull()
  expect(choose([0,1,2,3])).toBeNull()
  expect(()=>choose([1,1])).toThrow()
  expect(()=>choose([4])).toThrow()
})

test('Every valid archived proposal gets one check without rewriting the original group or score',async()=>{
  const {groups,replication}=followupReplay()
  const effects={}
  for(const study of [groups,replication])for(const method of [...study.methods,study.local]){
    for(const p of method.picks){
      const f=p.followup
      expect(p.members.some(q=>q.pmid===f.pmid)).toBe(false)
      const codes=new Set(p.members.map(q=>q.code))
      const remains=p.missing.filter(q=>q.pmid!==f.pmid)
      const verdict=codes.size>1?'mixed':!codes.has(f.code)?(p.missing.length?'different':'lost'):remains.length?'closer':'completed'
      expect(f.effect).toBe(verdict)
      effects[f.effect]=(effects[f.effect]||0)+1
    }
  }
  expect(effects).toEqual({mixed:11,lost:7,closer:3,completed:1,different:1})
  expect(replication.methods[0].exact).toBe(0)
  expect(replication.methods[0].picks[0].followup.pmid).toBe('33910942')
  expect(groups.methods[0].exact).toBe(2)
  expect(followupAudit()).toBe(await Bun.file(new URL('./docs/next-paper.csv',import.meta.url)).text())
})

import {paperSearch} from './similarity.mjs'
import {seedReplay,seedAudit} from './seed-study.mjs'

test('Starting from one paper omits itself, retains ties and skips zero overlap',()=>{
  const search=paperSearch(['blue','blue','blue','blue green','orange'].map(text=>({text})))
  expect(search([0]).results.map(r=>[r.i,r.rank])).toEqual([[1,1],[2,1],[3,3]])
  expect(search([4]).results).toEqual([])
  expect(search([0,1]).flagged).toBe(false)
  expect(search([0,3]).flagged).toBe(true)
  expect(search([0,3]).results).toEqual(search([3,0]).results)
})

test('All 35 registrations retain every starting paper, including failed reverse searches',async()=>{
  const {groups,replication}=seedReplay()
  for(const [study,n,n8,n128,hits,flags] of [[groups,83,34,69,50,16],[replication,58,15,58,28,10]]){
    const rows=study.census.flatMap(f=>f.seeds)
    expect(rows).toHaveLength(n)
    expect(rows.filter(r=>r.depth&&r.depth<=8)).toHaveLength(n8)
    expect(rows.filter(r=>r.depth&&r.depth<=128)).toHaveLength(n128)
    expect(rows.filter(r=>r.first===r.pmid)).toHaveLength(hits)
    expect(study.census.filter(f=>f.flag)).toHaveLength(flags)
    for(const f of study.census){
      expect(f.seeds.map(r=>r.pmid)).toEqual(f.members.map(r=>r.pmid))
      expect(f.seeds.every(r=>r.ranks.length===f.members.length-1)).toBe(true)
    }
  }
  const lead=groups.census.find(f=>f.code==='NCT03589703')
  expect(lead.depth).toBe(946)
  expect(lead.seeds.map(r=>[r.pmid,r.depth,r.rank])).toEqual([
    ['40152243',3,1],['31959226',64,2],['41170529',51,7]
  ])
  expect(seedAudit()).toBe(await Bun.file(new URL('./docs/seed-ranks.csv',import.meta.url)).text())
})

import {tripleLists} from './trial-groups.mjs'
import {measureTriples,tripleAudit} from './seed-study.mjs'

test('Triples require both periods, deduplicate permutations and ignore registration labels',()=>{
  const rows=['red','red','red','blue'].map((text,i)=>({text,period:i===1?'later':'earlier'}))
  const lists=tripleLists(rows)
  for(const {ranked} of lists){
    expect(ranked).toHaveLength(1)
    expect(ranked[0].ids).toEqual([0,1,2])
    expect(ranked[0].picked).toBe(true)
  }
  expect(tripleLists(rows.map((r,i)=>({...r,code:i})))).toEqual(lists)
  expect(tripleLists(rows.map(r=>({...r,period:'earlier'}))).every(a=>!a.ranked.length)).toBe(true)
})

test('Unseeded retrieval reproduces all six rankings and 105 registration checks',async()=>{
  const measured=measureTriples()
  expect(measured).toEqual(Object.values(seedReplay()).map(s=>s.triplets))
  expect(measured.map(list=>list.map(a=>[a.count,a.exact,a.hits.NCT03589703||0]))).toEqual([
    [[657,5,0],[2014,7,496],[19036,10,2110]],
    [[319,3,0],[952,3,0],[8968,3,0]]
  ])
  for(const a of measured.flat()){
    expect(a.exact+a.partial+a.mixed).toBe(a.count)
    expect(new Set(a.selection).size).toBe(128)
    expect(new Set(a.picks.flatMap(p=>p.ids)).size).toBe(15)
    expect(a.picks.some(p=>p.status==='exact')).toBe(false)
  }
  expect(tripleAudit().trim().split('\n')).toHaveLength(106)
  expect(tripleAudit()).toBe(await Bun.file(new URL('./docs/triple-search.csv',import.meta.url)).text())
})

import {registrationHint,missingRegistrationChecks,referencePairs} from './trial-groups.mjs'
import {referenceAudit,referenceIndex} from './seed-study.mjs'

test('Missing registration suggestions are never accepted as observations',()=>{
  const [a,b]=['NCT12345678','NCT87654321']
  const works=[[],[a],[a],[b],[b],[a,b]].map((codes,i)=>({work:'paper'+i,codes}))
  const [target,x,y,z,w,multiple]=works
  for(const refs of [[x],[x,x],[x,z],[x,multiple],[x,y,target],[x,y,{work:'extra',codes:[]}]]){
    expect(registrationHint(target.work,refs)).toBeNull()
  }
  expect(registrationHint(target.work,[x,y])).toBe(a)
  const before=JSON.stringify(works)
  const hints=missingRegistrationChecks([target,x,y],works,[[3,4]])
  expect(hints).toEqual([{work:'paper0',group:a,near:b,conflict:true,neighborWorks:['paper3','paper4'],decision:'pending'}])
  expect(missingRegistrationChecks([multiple,z,w],works,[])).toEqual([])
  expect(JSON.stringify(works)).toBe(before)
  expect(referencePairs(['rare','rare','rare','rare','other'].map(text=>({text})))).toEqual([[],[],[],[],[]])
})

test('Withholding one registration preserves all abstentions and jointly wrong proposals',async()=>{
  const {groups,replication}=seedReplay()
  const [first,second]=[groups,replication].map(s=>s.methods[0])
  expect(first.review.group).toEqual({hit:6,wrong:1,skip:4})
  expect(first.review.near).toEqual({hit:7,wrong:1,skip:3})
  expect(second.review.group).toEqual({hit:3,wrong:0,skip:3})
  expect(second.review.near).toEqual({hit:0,wrong:1,skip:5})
  expect(groups.reference).toEqual({hit:58,wrong:34,skip:1044,eligible:83,covered:32})
  expect(replication.reference).toEqual({hit:48,wrong:23,skip:741,eligible:58,covered:19})
  expect(replication.methods[1].review).toBeUndefined()
  expect(second.exact).toBe(0)
  const miss=first.picks.flatMap(p=>p.checks).find(r=>r.pmid==='33087100')
  expect([miss.hint,miss.near,miss.code]).toEqual(['NCT02323412','NCT02323412','NCT03704363'])
  for(const s of [groups,replication])for(const m of [...s.methods,s.local]){
    for(const p of m.picks)for(const row of p.checks){
      expect(row.refs).not.toContain(row.pmid)
      const nums=new Set(p.members.filter(q=>q.pmid!==row.pmid).map(q=>q.code))
      expect(row.hint).toBe(nums.size===1?[...nums][0]:null)
    }
  }
  expect(referenceIndex()).toEqual(await Bun.file(new URL('./docs/reference-pairs.json',import.meta.url)).json())
  const csv=referenceAudit()
  expect(csv.trim().split('\n')).toHaveLength(2040)
  expect(csv).toBe(await Bun.file(new URL('./docs/reference-check.csv',import.meta.url)).text())
})

import {registryInput,registryAnswer} from './trial-groups.mjs'
import {registryScores,advance,replayRegistry,registryAudit} from './registry-study.mjs'

test('Registry questions send only masked fields and require explicit consent',async()=>{
  const rows={questions:[{id:'Q1',text:'trial report',pmid:'67890'}],
    records:[{id:2,text:'trial data',title:'private'},{id:9,text:'trial outcome',code:'NCT00000000'}]}
  const request={registry:true,language:'ja',consent:true,rows}
  let calls=0
  const ask=async(task,corpus,signal,usage,stage,options)=>{
    calls++
    expect(stage).toBe('reviewSources')
    expect(options.language).toBe('ja')
    expect(corpus).not.toMatch(/private|NCT|pmid|67890/)
    expect(()=>options.onRetry()).toThrow()
    return {Q1:{a:9,b:2,reason:'Shared details'}}
  }
  for(const invalid of [[],[{id:2,text:'trial report'}],rows.records.concat(rows.records),
    [rows.records[0],{id:3,text:'nct code'}],[rows.records[0],{id:3,text:'pmid'}],
    [rows.records[0],{id:3,text:'test 12345'}]]){
    await expect(linkTrials({...request,rows:{...rows,records:invalid}},null,null,ask)).rejects.toThrow()
  }
  expect(()=>registryInput({...rows,questions:[{id:'Q2',text:'report'}]})).toThrow()
  await expect(linkTrials({...request,consent:false},null,null,ask)).rejects.toThrow()
  expect(calls).toBe(0)
  expect(await linkTrials(request,null,null,ask)).toEqual({suggestions:[{id:'Q1',refs:[9,2],reason:'Shared details'}]})
  expect(calls).toBe(1)
})

test('Registry lookup rejects same-paper, out-of-pool and incomplete pairs',()=>{
  const input={questions:[{id:'Q1'}],records:[{id:2},{id:9}]}
  for(const [a,b,reason] of [[2,2,'test'],[1,9,'test'],[0,2,'test'],[9,2,' '],['2',9,'test']]){
    expect(registryAnswer({Q1:{a,b,reason}},input)).toEqual([{id:'Q1',invalid:true}])
  }
  expect(registryAnswer({},input)[0].invalid).toBe(true)
  expect(registryAnswer({Q1:{a:0,b:0,reason:'None'}},input)[0].refs).toEqual([])
})

test('PubMed replay preserves misses, controls and the two hits outside the shortlist',async()=>{
  const rows=replayRegistry()
  expect(rows).toHaveLength(15)
  expect(rows.filter(r=>r.eligible)).toHaveLength(10)
  expect(rows.filter(r=>r.union>=2)).toHaveLength(6)
  const hits=i=>rows.filter(r=>r.methods[i].outcome==='hit').map(r=>r.id)
  expect(hits(0)).toEqual(['Q7','Q9','Q12'])
  expect(hits(1)).toEqual(['Q7','Q8','Q11','Q15'])
  expect(hits(2)).toEqual(['Q7','Q8'])
  expect(rows.filter(r=>r.methods[1].outcome==='hit'&&r.union<2).map(r=>r.id)).toEqual(['Q11','Q15'])
  expect(rows.some(r=>r.methods.some(m=>m.outcome==='wrong'))).toBe(false)
  expect(registryAudit(rows)+'\n').toBe(await Bun.file(import.meta.dir+'/docs/registry-review.csv').text())
  const data=await Bun.file(import.meta.dir+'/docs/registry-review.json').json()
  const {plan,runs}=data
  expect(advance(plan,{})).toBe(false)
  expect(advance(plan,Object.fromEntries(plan.near.map(([a,b],i)=>['Q'+(i+1),{a,b,reason:'local'}])))).toBe(false)
  expect(registryScores(plan,runs[0].answer,true)[10].outcome).toBe('invalid')
  const control=registryScores(plan,{Q1:runs[0].answer.Q11})
  expect(control[0].outcome).toBe('wrong')
  runs[1].answer.Q11=runs[0].answer.Q11
  expect(()=>replayRegistry(data)).toThrow('Invalid response')
  delete runs[0].answer.Q7
  expect(()=>replayRegistry(data)).toThrow('Invalid registration study')
})

import {firstRepeatedPair} from './trial-groups.mjs'
import {registryReview,repeatAudit} from './registry-study.mjs'

test('The first repeated number needs two distinct papers inside eight positions',()=>{
  const ref=(work,n=1)=>({work,code:'NCT'+String(n).padStart(8,'0')})
  const seven=Array.from({length:7},(_,i)=>ref(String(i),i+1))
  expect(firstRepeatedPair([...seven,ref('0')])).toEqual([])
  expect(firstRepeatedPair([...seven,ref('7',8),ref('8')])).toEqual([])
  expect(firstRepeatedPair([...seven,ref('7')])).toEqual([ref('0'),ref('7')])
  expect(firstRepeatedPair([ref('a'),ref('b',2),ref('c',2),ref('d')])).toEqual([ref('b',2),ref('c',2)])
  expect(firstRepeatedPair([{work:'a'},{work:'b'}])).toEqual([])
})

test('Repeated registration checks retain controls and both observed responses',async()=>{
  const rows=registryReview()
  expect(rows).toHaveLength(15)
  expect(rows.filter(r=>r.local.outcome==='hit')).toHaveLength(5)
  expect(rows.filter(r=>r.local.outcome==='wrong')).toHaveLength(4)
  expect(rows[10].matching).toEqual([1,17,116])
  expect(rows[14].matching).toEqual([2,10])
  expect(rows[10].methods[1].refs.map(p=>p.rank)).toEqual([17,1])
  for(const row of rows){
    expect(row.second).toHaveLength(2)
    for(const arm of [...row.methods,...row.second,row.local]){
      for(const ref of arm.refs){
        expect(ref.title.length).toBeGreaterThan(0)
        expect(ref.rank).toBeGreaterThan(0)
        expect(ref.rank).toBeLessThanOrEqual(980)
      }
    }
  }
  expect(repeatAudit(rows)+'\n').toBe(await Bun.file(import.meta.dir+'/docs/registry-repeat.csv').text())
  const data=await Bun.file(import.meta.dir+'/docs/registry-repeat.json').json()
  data.details[0].matching=[8,9]
  expect(()=>registryReview(data)).toThrow('Changed repeat archive')
  data.runs.reverse()
  expect(()=>registryReview(data)).toThrow('Repeat request changed')
  data.runs.pop()
  expect(()=>registryReview(data)).toThrow('Missing repeated conditions')
})

import {trialShortlists} from './trial-groups.mjs'
import {crossReplay,crossCSV,crossScores} from './registry-cross.mjs'

test('Trial-aware retrieval pairs distinct works without reading the question label',()=>{
  const q=[{id:'Q1',text:'reports diary trial'}]
  const records=Array.from({length:14},(_,i)=>({id:i+1,work:String(i),code:'NCT0000000'+Math.floor(i/2),text:'reports diary trial'}))
  const order=[records.map(r=>r.id)]
  expect(trialShortlists(q,records,order)).toEqual([[1,2,3,4,5,6,7,8]])
  const subset=records.slice(0,4)
  subset[1].work=subset[0].work
  expect(trialShortlists([{...q[0],code:subset[0].code}],subset,[[1,2,3,4]])).toEqual([[3,4]])
  subset[3].code='invalid'
  expect(trialShortlists(q,subset,[[1,2,3,4]])).toEqual([[]])
})

test('New trial sample forbids reusing IDs or scoring a pair outside its shortlist',async()=>{
  const frozen=await Bun.file(import.meta.dir+'/docs/registry-cross.json').json()
  const {study,runs,prior}=frozen
  const papers=new Set(prior.papers)
  const codes=new Set(prior.codes)
  expect(study.arms.map(a=>a.size)).toEqual([990,115,92])
  expect(study.excluded).toBe(277)
  for(const p of [...study.donors,...study.targets]){
    expect(papers.has(p.pmid)||codes.has(p.code)).toBe(false)
  }
  const rows=crossReplay(frozen)
  expect(rows.filter(r=>r.eligible)).toHaveLength(10)
  expect(rows.filter(r=>r.own[0]>=2)).toHaveLength(5)
  expect(rows.filter(r=>r.own[1]>=2)).toHaveLength(10)
  expect(rows.filter(r=>r.counts[0]>=2)).toHaveLength(6)
  expect(rows.filter(r=>r.counts[1]>=2)).toHaveLength(10)
  expect(rows.filter(r=>r.methods[4].outcome==='wrong')).toHaveLength(9)
  expect(crossCSV(rows)+'\n').toBe(await Bun.file(import.meta.dir+'/docs/registry-cross.csv').text())
  expect(()=>crossScores(study,runs.slice(0,2))).toThrow('Missing arm')
  const ids=new Set(study.paired.flat())
  const a=study.donors.findIndex((_,i)=>!ids.has(i+1))+1
  expect([0,2].every(i=>rows.every(r=>r.methods[i].outcome==='unavailable'))).toBe(true)
  expect(rows.filter(r=>r.methods[1].outcome==='hit')).toHaveLength(2)
  expect(rows.filter(r=>r.methods[1].outcome==='wrong')).toHaveLength(1)
  runs[2]={...runs[1],started:runs[2].started,digest:study.arms[2].digest,answer:{...runs[1].answer,Q1:{a,b:study.paired[0][0],reason:'Wrong pool'}}}
  expect(()=>crossReplay(frozen)).toThrow('Invalid ID')
  prior.codes.pop()
  expect(()=>crossReplay(frozen)).toThrow('Changed plan')
})

test('Local coverage keeps every unused question registration, including cases without any pair',async()=>{
  const {study}=await Bun.file(import.meta.dir+'/docs/registry-cross.json').json()
  const text=await Bun.file(import.meta.dir+'/docs/registry-coverage.csv').text()
  const rows=text.trim().split('\n').slice(1).map(line=>line.split(','))
  expect(rows).toHaveLength(320)
  expect(new Set(rows.map(r=>r[0])).size).toBe(320)
  expect(rows.some(([,code])=>study.targets.some(t=>t.code===code))).toBe(false)
  expect(rows.every(([,code,n])=>study.donors.filter(d=>d.code===code).length===Number(n))).toBe(true)
  expect([2,3,4].map(i=>rows.filter(r=>Number(r[i])>=2).length)).toEqual([21,14,17])
  expect(rows.filter(r=>Number(r[2])>=2&&Number(r[3])<2&&Number(r[4])<2)).toHaveLength(4)
  expect(rows.filter(r=>r[5]&&r[5]!==r[1])).toHaveLength(306)
})

import {groupContributions} from './trial-groups.mjs'
import {reconstructionState} from './vault.mjs'

test('full-only membership requires every distinct record with an unambiguous registration',()=>{
  const members=['earlier','later','later'].map((period,i)=>({period,work:String(i),codes:['A']}))
  const eligible=[...members,members[0],{...members[1],work:'4',codes:['A','B']}]
  const works=members.map(p=>p.work)
  const full={scope:'all',works,groups:[{slot:4,members}]}
  expect(groupContributions(eligible,[full])).toEqual([])
  expect(groupContributions(eligible,[{...full,scope:'top'}])).toEqual([])
  for(const group of [members.slice(1),[members[0],members[1],members[1]],[...members,eligible.at(-1)]]){
    const [row]=groupContributions(eligible,[full,{scope:'top',works,groups:[{slot:4,members:group}]}])[0].rows
    expect(row.outcome).toBe('fullOnly')
    expect(row.full.slot).toBe(4)
    expect(row.other).toEqual({count:3,scope:'top',slot:null})
  }
})

test('method comparisons reconcile every proposal with the frozen census, skipping unrun methods',()=>{
  for(const result of [groupReplay(),replayReplication()]){
    const available=[...result.methods,result.local].filter(m=>!m.notRun)
    expect(result.contributions.length).toBe(available.length-1)
    for(const {scope,counts,rows} of result.contributions){
      const method=[...result.methods,result.local].findIndex(m=>m.method===scope)
      expect(rows.length).toBe(result.total)
      expect(counts.fullOnly+counts.both).toBe(result.methods[0].exact)
      expect(counts.otherOnly+counts.both).toBe(available.find(m=>m.method===scope).exact)
      for(const row of rows){
        const {slots}=result.census.find(f=>f.code===row.code)
        expect([row.full.slot||0,row.other.slot||0]).toEqual([slots[0],slots[method]])
      }
    }
  }
})

test('reopening requires original steps with independent dates and visible opposition',()=>{
  const a={sign:'+',review:'agree',active:true,year:2017,group:1}
  const b={...a,year:2019,group:2}
  const c={...b,sign:'−',group:3}
  expect(reconstructionState([a,b],true)).toEqual([])
  expect(reconstructionState([b,a],true)).toEqual(['order'])
  expect(reconstructionState([a,{...b,year:null}],true)).toContain('undated')
  expect(reconstructionState([a,a,b],true)).toContain('duplicate')
  expect(reconstructionState([{...a,active:false},a,b],true)).toContain('missing')
  expect(reconstructionState([a,b,{...c,active:false}],true)).toEqual(['hidden'])
  expect(reconstructionState([a,b,c],true)).toEqual(['opposition'])
  expect(reconstructionState([a,{...b,review:'challenge'}],false)).toEqual(['disputed'])
  expect(reconstructionState([a,{...b,review:''}],false)).toEqual(['pending'])
})

test('cumulative publication windows exclude the current year, overlapping works and later-only statements',()=>{
  const rows=[datedPaper('1','2019'),datedPaper('2','2021'),datedPaper('3','2023'),datedPaper('4','2025'),datedPaper('5','2026')]
  const history=today=>revealFollowup(literatureWindow([...rows,rows[1]],2020,today),['ABC1']).chosen[0].history
  expect(history('2026-01-01').map(h=>[h.through,h.total,h.works.length])).toEqual([[2021,1,1],[2023,2,2],[2025,3,3]])
  expect(history('2025-12-31').map(h=>h.through)).toEqual([2021,2023])
  expect(history('2021-05-02')).toEqual([])
  expect(history('2026-01-01')[0].passages.map(p=>p.date)).toEqual(['2021'])
})

import {blindReplay,blindAudit} from './registration-blind.mjs'
import blindArchive from './docs/registration-blind.json'

test('blind review has a fixed plan, masked openings and distinct missing-result states',async()=>{
  const result=blindReplay()
  expect(blindAudit(result)).toBe(await Bun.file(import.meta.dir+'/docs/registration-blind.csv').text())
  expect(blindArchive.study.index.length).toBe(990)
  expect(result.methods.map(m=>m.size)).toEqual([990,128,128])
  expect(result.contributions.length).toBe(result.status.filter(s=>s==='answered').length)
  for(const method of [...result.methods,result.local]){
    if(method.notRun){expect(method.exact).toBeUndefined();continue}
    expect(method.exact+method.partial+method.mixed+method.empty+method.excluded).toBe(5)
    for(const {members} of method.picks)for(const member of members){
      expect(result.excerpts[member.pmid]).toMatch(/^[a-z ]+$/)
      expect(result.excerpts[member.pmid].split(' ').length).toBeLessThanOrEqual(36)
    }
  }
  expect(()=>blindReplay({...blindArchive,attempts:[]})).toThrow()
  expect(()=>blindReplay({...blindArchive,study:{...blindArchive.study,arms:[]}})).toThrow()
})

import {registrationAccess} from './trial-groups.mjs'
import {thirdReplay,thirdAudit} from './registry-third.mjs'
import thirdArchive from './docs/registry-third.json'

test('Search depth separates identical citations from alternate papers and excludes duplicates',()=>{
  const sources=['a','a','b','c','d'].map((work,id)=>({id,work,code:id===4?'other':'target'}))
  const result=registrationAccess('target',sources,[0,1,4,2],[0,3],[[0,1,0,4],[0,2],[3,0]])
  expect(result).toEqual({available:3,secondRank:4,inputs:[
    {count:1,exactPair:false},{count:2,exactPair:false},{count:2,exactPair:true},
  ]})
  expect(registrationAccess('target',sources,[0,1],[],[[0]])).toEqual({
    available:3,secondRank:null,inputs:[{count:1,exactPair:null}],
  })
})

test('Fresh PubMed replay checks eligibility, pooled inputs and missing measurements',()=>{
  const data=thirdReplay()
  expect(data.methods.map(m=>m.size)).toEqual([1099,64,59,2,2])
  expect(data.rows.filter(r=>r.available>=2).length).toBe(6)
  expect(data.rows.filter(r=>r.available<2).length).toBe(3)
  expect(thirdAudit(data).split('\n').length).toBe(46)
  for(const row of data.rows){
    for(const m of row.methods)if(m.outcome==='hit')expect(m.count).toBeGreaterThanOrEqual(2)
    expect(row.methods[0].count).toBe(row.available)
    expect(row.secondRank).toBe(row.matching.map(r=>r.rank).sort((a,b)=>a-b)[1]??null)
  }
  for(const m of data.methods){
    if(['answered','local'].includes(m.status))expect(m.hit+m.wrong+m.withheld+m.invalid).toBe(9)
    else expect([m.hit,m.wrong,m.withheld,m.invalid]).toEqual([null,null,null,null])
  }
  expect(()=>thirdReplay({...thirdArchive,time:'invalid'})).toThrow()
  expect(()=>thirdReplay({...thirdArchive,details:{}})).toThrow()
  expect(()=>thirdReplay({...thirdArchive,prior:{papers:[],codes:[]}})).toThrow()
})

import {possibleRegistrations} from './trial-groups.mjs'

test('Registration preflight counts distinct works and only valid shared numbers',()=>{
  const paper={code:'NCT00000001',work:'a'}
  expect(possibleRegistrations([paper,paper,{code:'NCT00000002',work:'b'}])).toBe(0)
  expect(possibleRegistrations([paper,{...paper,work:'b'},{...paper,work:'c'},
    {code:'missing',work:'a'},{code:'missing',work:'b'}])).toBe(1)
})

test('A pooled input can borrow the second match from a different question',()=>{
  const q=thirdReplay().rows[4]
  expect(q.secondRank).toBe(29)
  expect(q.methods[1].own).toBe(1)
  expect(q.methods[1].count).toBe(2)
  expect(q.matching.some(r=>r.near.join()==='Q9')).toBe(true)
})

test('the three-paper view uses the actual selection membership and recorded proposal',async()=>{
  const {plan}=await Bun.file(import.meta.dir+'/docs/trial-groups.json').json()
  const {rank}=await Bun.file(import.meta.dir+'/docs/trial-local.json').json()
  const {groups}=JSON.parse(trialHTML().split('id="periods">')[1].split('</script>')[0])
  expect(groups.rankInputs.map(a=>new Set(a).size)).toEqual([1136,128,128])
  const proposal=groups.methods[0].picks.find(p=>p.slot===5)
  expect(proposal.status).toBe('exact')
  expect(proposal.members.map(p=>p.pmid).sort()).toEqual(['31959226','40152243','41170529'])
  expect(proposal.members.every(p=>p.code==='NCT03589703')).toBe(true)
  for(const [i,arm] of plan.arms.entries()){
    expect(groups.rankInputs[i]).toEqual(arm.ids.map(n=>rank[n]).sort((a,b)=>a-b))
    expect(proposal.members.filter(p=>groups.rankInputs[i].includes(p.rank)).length).toBe(i===0?3:0)
  }
  expect(groups.rankInputs[1]).not.toEqual(groups.rankInputs[2])
  expect(groups.methods.map(m=>m.exact)).toEqual([2,1,3])
})

import {pairSearch,triplesByWords,wordReplay,wordTable,explanationAudit} from './word-audit.mjs'
import {paperReviewCsv,replayReviewCsv,replayReviewFile,restoreReplayReview,sharedWordSearch,rankFromPair,pairSearchReceipt,reasonWords} from './trial-groups.mjs'

test('shared words rank only new papers, count once and break ties in input order',()=>{
  const rows=['a b c','a b c','a b b','a b','a c','a'].map(text=>({text}))
  const {terms,search}=sharedWordSearch(rows,[0,1])
  const ranked=rankFromPair(rows.length,[0,1],terms,search)
  expect(ranked.map(r=>r.id)).toEqual([4,2,3])
  expect(ranked[0].score).toBeCloseTo(Math.log(2))
  expect(ranked[1].words).toEqual(['b'])
  expect(rankFromPair(rows.length,[0,1],['a'],search)).toEqual([])
})

test('The two demo searches and the unseeded run find opposite third papers on the same masked input',()=>{
  const {queries,methods,total}=seedReplay().groups.scope.followup
  const full=methods[0]
  expect([total,full.size,full.usage.input]).toEqual([16,1201,280245])
  expect(methods.map(m=>[m.size,m.exact])).toEqual([[1201,3],[128,0],[128,0]])
  const cases=queries.proposals.slice(3).map(({slot,pair:{reference,seeds,terms}})=>{
    const rest=reference.filter(i=>!seeds.includes(i))
    expect(rest).toHaveLength(1)
    const pmid=queries.pmids[rest[0]]
    const hits=queries.postings[terms[0]]
    const proposal=full.picks.find(p=>p.slot===slot)
    return [slot,terms[0],hits.length,pmid,hits.includes(rest[0]),proposal.members.some(m=>m.pmid===pmid)]
  })
  expect(cases).toEqual([[4,'statistics',15,'38685464',false,true],[5,'revascularization',10,'35697255',true,false]])
})

test('the explanation replay keeps every slot, including mismatched pairs and rejected groups',()=>{
  const rows=explanationAudit()
  expect(rows.length).toBe(25)
  for (const size of [1136,812,350,1201,321]) {
    expect(rows.filter(r=>r.size===size).map(r=>r.slot)).toEqual([1,2,3,4,5])
  }
  const other=rows.filter(r=>r.size!==1201)
  expect(other.filter(r=>r.status==='excluded').length).toBe(6)
  expect(other.filter(r=>r.status==='empty').length).toBe(2)
  expect(other.filter(r=>r.same===false).length).toBe(3)
  expect(other.filter(r=>r.original).map(r=>r.original)).toEqual(['NCT01352247','NCT03589703','NCT02128555','NCT04261309'])
  expect(other.filter(r=>r.explanation?.exact).map(r=>r.explanation.exact)).toEqual(['NCT01352247'])
  expect(rows.some(r=>r.control?.exact)).toBe(false)
  for(const r of rows.filter(r=>r.pair)){
    expect(Boolean(r.original)).toBe(r.status==='exact')
    for(const result of [r.control,r.explanation]){
      expect(result.matches).toEqual(expect.arrayContaining(r.pair))
      expect(result.matches.toSorted()).toEqual([...r.proposed.filter(id=>!result.dropped.includes(id)),...result.added].toSorted())
    }
  }
  expect(()=>explanationAudit([])).toThrow('Changed explanation index')
})

test('the compact explanation index reproduces the full interactive search on all five examples',()=>{
  const study=seedReplay().groups.scope.followup
  const rows=explanationAudit().filter(r=>r.size===1201)
  for(const pick of study.methods[0].picks){
    const row=rows[pick.slot-1]
    const receipt=pairSearchReceipt(study,pick,{first:[],words:[]})
    expect(row.pair).toEqual(receipt.starting)
    expect(row.explanation.words).toEqual(receipt.explanation.words)
    expect(row.explanation.matches).toEqual(receipt.explanation.hits)
  }
  expect(rows[4].explanation.added).toEqual(['35697255'])
  expect(rows[4].explanation.dropped).toEqual(['39225258'])
  expect(rows[4].explanation.exact).toBe('NCT02642419')
})

test('explanation clues use whole words, the shared frequency order and the highest ranked outsider',()=>{
  const terms=['art','one','two','three','four']
  const search=w=>w==='two'?[0,1,3]:[0,1,2,3]
  const ranked=[{id:2},{id:3},{id:4}]
  expect(reasonWords('Three, TWO-one. One fourth four part.',[2],terms,search,ranked)).toEqual({
    words:['one','two','three'],hits:[0,1,3],records:[
      {id:2,proposed:true,present:['one','three']},
      {id:3,proposed:false,present:['one','two','three']},
    ],
  })
  expect(reasonWords('party',[],terms,search,[])).toEqual({words:[],hits:[],records:[]})
})

test('all five explanation searches include two different kinds of misleading lexical overlap',()=>{
  const study=seedReplay().groups.scope.followup
  const rows=study.methods[0].picks.map(p=>pairSearchReceipt(study,p,{first:['trial'],words:[]}))
  expect(rows.map(r=>[r.explanation.hits.length,r.matching.filter(id=>r.explanation.hits.includes(id)).length])).toEqual([
    [8,4],[3,3],[3,2],[6,3],[3,3],
  ])
  const {words,records,hits}=rows[4].explanation
  expect(words).toEqual(['antiplatelet','rivaroxaban','monotherapy'])
  expect(records).toEqual([
    {pmid:'39225258',proposed:true,present:['antiplatelet','monotherapy']},
    {pmid:'35697255',proposed:false,present:words},
  ])
  expect(hits.toSorted()).toEqual(rows[4].matching.toSorted())
  expect(rows[0].matching).toContain('40023509')
  expect(rows[0].explanation.hits).not.toContain('40023509')
  expect(rows[2].matching).not.toContain('31898518')
  expect(rows[2].explanation.hits).toContain('31898518')
})

test('review export keeps the first search after refinement and identifies the omitted paper',()=>{
  const {queries,methods}=seedReplay().groups.scope.followup
  const pick=methods[0].picks[4]
  const row=pairSearchReceipt({queries,methods},pick,{first:['revascularization'],words:[]})
  expect(row.firstHits).toHaveLength(10)
  expect(row.firstHits).toContain('35697255')
  expect(row.currentHits).toEqual([])
  expect(row.registration).toBe('NCT02642419')
  expect(row.starting.sort()).toEqual(['35704345','40802193'])
  expect(row.matching.sort()).toEqual(['35697255',...row.starting])
  expect(row.missedBySavant).toEqual(['35697255'])
  expect(row.outsideRegistration).toEqual(['39225258'])
})

test('review export distinguishes a paper missed by the first search from a Savant omission',()=>{
  const {queries,methods}=seedReplay().groups.scope.followup
  const pick=methods[0].picks[3]
  const words=queries.proposals[3].pair.example
  const row=pairSearchReceipt({queries,methods},pick,{first:['statistics'],words})
  expect(row.firstHits).toHaveLength(15)
  expect(row.firstHits).not.toContain('38685464')
  expect(row.currentHits.sort()).toEqual(row.matching.sort())
  expect(row.shortlists).toEqual([
    {method:'fusion128',size:128,omitted:['38685464']},
    {method:'top',size:128,omitted:['38685464']},
  ])
  expect(row.matching).toContain('38685464')
  expect(row.missedBySavant).toEqual([])
  expect(row.outsideRegistration).toEqual([])
})

test('two starting papers recover the withheld members at different depths',()=>{
  const {queries}=seedReplay().groups.scope.followup
  const depths=queries.proposals.map(({pair:{seeds,terms,reference}})=>{
    const ranked=rankFromPair(queries.pmids.length,seeds,terms,w=>queries.postings[w])
    expect(ranked.some(r=>seeds.includes(r.id))).toBe(false)
    return ranked.flatMap((r,i)=>reference.includes(r.id)?[i+1]:[])
  })
  expect(depths).toEqual([[1,2,4],[6],[],[13],[1]])
})

test('Shared words count each masked paper once and keep only exact cross-period triples',()=>{
  const rows=['a a b c d','b c a d','a b c d','a d'].map((text,i)=>({text,period:i===2?'later':'earlier'}))
  const {terms,search}=sharedWordSearch(rows,[0,1,2])
  expect(terms).toEqual(['b','c','a','d'])
  expect(search('a')).toEqual([0,1,2,3])
  expect(search('a','b')).toEqual([0,1,2])
  expect(triplesByWords(rows).groups.get('0,1,2')).toBe(5)
  expect(triplesByWords(rows.map(r=>({...r,period:'earlier'}))).distinct).toBe(0)
  expect(sharedWordSearch([...rows,{text:'z'}],[0,4]).terms).toEqual([])
})
test('Shared words replay the post-hoc query against the locked input',async()=>{
  const data=wordReplay()
  const doc=name=>Bun.file(new URL('./docs/'+name,import.meta.url))
  expect(data.digest).toBe((await doc('trial-groups.json').json()).plan.arms[0].digest)
  const hits=w=>data.hits.find(h=>h.term===w).ids
  expect(hits('acupressure').filter(id=>hits('point').includes(id))).toEqual([185,663,757])
  expect(data.examples.map(e=>e.id)).toEqual([185,663,757])
  expect(data.samples.map(s=>[s.pairs,s.queries,s.distinct])).toEqual([[1788886,79161,70897],[1092981,42898,37862]])
  expect(wordTable(data)+'\n').toBe(await doc('word-audit.csv').text())
  expect(()=>wordReplay({...data,hits:[]})).toThrow('Changed word audit')
})

import {pairVotes} from './trial-groups.mjs'
import {fiveChoices} from './seed-study.mjs'
function allVotes(rows){
  const it=pairVotes(rows)
  let step=it.next()
  while(!step.done)step=it.next()
  return step.value
}
test('Two-word votes prefer repeated exact sets, enforce periods, and break ties by input ID',()=>{
  const texts=['a a b c z t','a b c z t','z a b c t','b a c t','z d e','d e','d e','f g','f g','f g']
  const rows=texts.map((text,i)=>({text,period:[2,3,5].includes(i)?'later':'earlier'}))
  const result=allVotes(rows)
  expect(result.picks).toEqual([{slot:1,ids:[1,2,3,4],votes:6},{slot:2,ids:[5,6,7],votes:1}])
  expect(result.count).toBe(3)
  expect(result.queries).toBe(11)
  const tied=['f g','f g','f g','k l','k l','k l'].map((text,i)=>({text,period:rows[i].period}))
  expect(allVotes(tied).picks.map(r=>r.ids)).toEqual([[1,2,3],[4,5,6]])
})
test('Two-word votes account for disjoint slots, suppress reused papers and cap proposals at five',()=>{
  const rows=Array.from({length:18},(_,i)=>({text:'x'+Math.floor(i/3)+' y'+Math.floor(i/3)+' t',period:i%2?'later':'earlier'}))
  const picks=allVotes(rows).picks
  expect(picks.length).toBe(5)
  expect(new Set(picks.flatMap(p=>p.ids)).size).toBe(15)
})
test('Two-word votes keep bit 31 and order across 32-paper blocks through paper 2000',()=>{
  const ids=[1,31,32,33,64,65,1984,2000]
  const rows=Array.from({length:2000},(_,i)=>({
    text:ids.includes(i+1)?'a b c a':i%2?'a':'b',period:i===31?'later':'earlier',
  }))
  expect(allVotes(rows)).toEqual({pairs:3,queries:3,count:1,picks:[{slot:1,ids,votes:3}]})
})
test('Two-word search yields after 8192 pairs and can stop before returning results',()=>{
  const text=Array.from({length:130},(_,i)=>'w'+i).join(' ')
  const job=pairVotes(['earlier','earlier','later'].map(period=>({period,text})))
  expect(job.next()).toEqual({done:false,value:{completed:8192,pairs:8385}})
  expect(job.return().done).toBe(true)
  expect(job.next().value).toBeUndefined()
})
test('Two-word votes recover the archived ranking using anonymous term counts only',async()=>{
  const data=fiveChoices()
  expect(data).toEqual(await Bun.file(new URL('./docs/five-choices.json',import.meta.url)).json())
  expect(data.map(s=>s.picks.filter(p=>p.status==='exact').map(p=>p.members[0].code))).toEqual([['NCT02333656','NCT01352247'],[]])
},30000)
test('Two-word votes discard incomplete rankings when the browser limit is reached',()=>{
  const rows=['earlier','later','earlier'].map(period=>({period,text:'aa bb'}))
  expect(pairVotes(rows,1).next()).toEqual({done:true,value:{tooLarge:true}})
})

import {dependencyRows,compareWatch,readWatch} from './vault.mjs'
import {compareMethods,holdout,holdoutTable,minimumPool,prefixCoverage,replaySummary} from './discovery-check.mjs'
import {shortlist as reciprocalNeighbors} from './scope-study.mjs'
import {splitPapers} from './trial-groups.mjs'

test('removal freezes linked copies and still signals a lost objection',()=>{
  const links=[1,1,2,3].map(group=>({group,active:true,sign:group===3?'−':'+',review:'agree'}))
  const rows=dependencyRows(links,false)
  expect(rows.map(r=>r.support)).toEqual([1,1,2])
  expect(rows[0].flags).toEqual(['thin','opposition'])
  expect(rows[2].flags).toEqual(['hidden'])
  expect(links.every(r=>r.active)).toBe(true)
  expect(dependencyRows([],true)).toEqual([])
})

test('Radars match unique claims only and prioritize new objections over reconsideration',()=>{
  const cite={path:'one',quote:'Earlier observation',sign:'+',num:'2'}
  const entry={version:'citation-watch-1',claim:'A test',citations:[cite],before:1,decision:2,condition:'new observation'}
  const file=row=>JSON.stringify({version:'citation-watch-2',rows:[row]})
  const saved=readWatch(file(entry))
  const now={claim:'A  test',citations:[cite,{...cite,path:'two'}]}
  const state=(rows,current)=>compareWatch(rows,current)[0].status
  expect(state(saved,[now])).toBe('revisit')
  expect(state(saved,[now,now])).toBe('ambiguous')
  expect(state([...saved,...saved],[now])).toBe('ambiguous')
  expect(state(saved,[{...now,claim:'a test'}])).toBe('new')
  expect(state(saved,[{...now,citations:[...now.citations,{...cite,path:'three',sign:'−'}]}])).toBe('check')
  expect(readWatch(JSON.stringify(entry))[0].claim).toBe(entry.claim)
  for(const x of [{condition:7},{before:4},{decision:-1},{citations:[{...cite,num:'2.5'}]}]){
    expect(()=>readWatch(file({...entry,...x}))).toThrow()
  }
})

test('three collections preserve negative results and distinguish skipped calls',()=>{
  const {local,fresh}=compareMethods()
  expect(local.slice(0,3).map(ms=>ms.map(m=>m.exact))).toEqual([[0,0,0,1,0],[2,0,0,0,0],[0,0,0,0,0]])
  expect(fresh.sources.reduce((n,r)=>n+r.count,0)).toBe(804)
  expect(fresh.total).toBe(3)
  expect(fresh.methods.map(m=>m.available)).toEqual([3,0,1])
  expect(fresh.methods[0]).toMatchObject({size:350,exact:0,partial:0,mixed:4,excluded:1})
  expect(fresh.methods.slice(1).every(m=>m.notRun&&m.exact===undefined)).toBe(true)
  for(const method of local.flat()){
    const papers=method.picks.flatMap(p=>p.members.map(m=>m.pmid))
    expect(new Set(papers).size).toBe(papers.length)
    expect(method.picks.length+method.excluded+method.empty).toBe(5)
  }
})

test('invalid graphs fail and split search cannot consult withheld identifiers',()=>{
  expect(()=>reciprocalNeighbors([[0,0,0,0,0,0,0,0]],['earlier'])).toThrow()
  const rows=Array.from({length:200},(_,i)=>({period:i<100?'earlier':'later',text:'shared notes '+String.fromCharCode(97+i%20)+'group'}))
  const ids=splitPapers(rows)
  expect(ids.length).toBe(128)
  expect(new Set(ids).size).toBe(128)
  expect(splitPapers(rows.map((r,i)=>({...r,code:String(i)})))).toEqual(ids)
})

import {contributionUnion} from './trial-groups.mjs'
test('an exact family in several comparisons is counted once for each contributing method',()=>{
  const comparison=(scope,slot)=>({rows:[{code:'NCT00000001',full:{scope:'all',slot:4},other:{scope,slot}}]})
  expect(contributionUnion([comparison('32',null),comparison('split',2)])).toEqual([
    {code:'NCT00000001',matches:[{scope:'all',slot:4},{scope:'split',slot:2}]},
  ])
  expect(contributionUnion([])).toEqual([])
})

import {traceFamily} from './seed-study.mjs'
import {registrationChecks} from './recheck.mjs'

test('a family trace separates incomplete inputs from missed recommendations',()=>{
  const family={code:'A',members:['1','2','3'].map(pmid=>({pmid}))}
  const run=(pool,status)=>({method:'test',pool,picks:status?[{slot:1,status,members:[{code:'A'}]}]:[]})
  const all=['1','2','3']
  const traces=traceFamily(family,[run(all,'exact'),run(all,'partial'),run(all,'mixed'),run(all),run(['2']),{...run(['1']),notRun:true}])
  expect(traces.map(r=>r.state)).toEqual(['exact','partial','mixed','unselected','absent','skipped'])
  expect(traces[4].missed).toEqual(['1','3'])
  expect(()=>traceFamily(family,[run(['1'],'exact')])).toThrow()
})

test('PubMed registration checks read abstracts only and recognize book records',()=>{
  const book='<PubmedBookArticle><PMID Version="1">2</PMID><Abstract><AbstractText>NCT00000002</AbstractText></Abstract></PubmedBookArticle>'
  const article='<PubmedArticle><PMID>1</PMID><Abstract>Unknown</Abstract><Reference>NCT00000001</Reference></PubmedArticle>'
  const refs=[{pmid:'1',code:'NCT00000001'},{pmid:'2',code:'NCT00000002'}]
  const actual=registrationChecks(book+article,refs)
  expect(actual.map(r=>r.same)).toEqual([false,true])
  expect(actual[1].tag).toBe('PubmedBookArticle')
  expect(()=>registrationChecks(article+article,refs)).toThrow()
  expect(()=>registrationChecks(book,refs)).toThrow()
  expect(()=>registrationChecks(book+article.replace('>1<','>4<'),refs)).toThrow()
})

test('locked followup preserves disjoint scoring, coverage and stopping decisions',()=>{
  const {groups,replication}=seedReplay()
  const {fresh,followup:study,local}=groups.scope
  expect(study.total).toBe(16)
  expect(study.crosscheck).toEqual({checked:62,total:62,chapters:['42616951']})
  expect(study.sources.reduce((sum,r)=>sum+r.count,0)).toBe(1961)
  expect(local[3].map(m=>m.exact)).toEqual([0,0,0,1,0,3,3])
  const full=study.methods[0]
  expect(full.size).toBe(1201)
  expect(study.methods.slice(1).every(m=>!!m.notRun===!(full.exact||full.partial))).toBe(true)
  expect(!!study.removal).toBe(!!full.exact)
  const prior=new Set([groups,replication,fresh].flatMap(s=>s.census.map(f=>f.code)))
  for(const f of study.census){
    expect(prior.has(f.code)).toBe(false)
    expect(f.trace.length).toBe(10)
    expect(f.trace[0].missed).toEqual([])
  }
  for(const m of [...study.methods,...local[3]]){
    const rows=study.census.map(f=>f.trace.find(r=>r.method===m.method))
    expect(rows.filter(r=>r.state==='exact').length).toBe(m.exact||0)
    if(study.methods.includes(m))expect(rows.filter(r=>!r.missed.length).length).toBe(m.available)
  }
})

import {comparePaperSearch,registrationTraces} from './trial-groups.mjs'
test('workspace trace separates omitted records, ambiguous identifiers and incomplete proposals',()=>{
  const family=['earlier','later','later','later'].map((period,i)=>({period,work:String(i),codes:['A']}))
  const works=family.map(p=>p.work)
  const other={work:'5',period:'later',codes:['B']}
  const unknown={...other,work:'6',codes:[],suggestion:'A'}
  const run=(scope,members,list=works)=>({scope,works:list,groups:members?[{slot:3,members}]:[]})
  const [ref]=registrationTraces([...family,family[0],other,unknown],[
    run('full',family),run('short',family.slice(0,3),works.slice(0,3)),
    run('part',family.slice(0,3)),run('miss'),run('other',[...family,other],[...works,'5']),
    run('no-code',[...family,unknown],[...works,'6']),
  ])
  expect(ref.works).toEqual(works)
  expect(ref.trace.map(r=>r.state)).toEqual(['exact','absent','partial','unselected','mixed','unknown'])
  expect(ref.trace[1].missed).toEqual(['3'])
  expect(ref.trace[4].slots).toEqual([3])
})

test('the second look accounts for every displayed member and exposes both mixed slots',()=>{
  const {groups,replication}=seedReplay()
  const scope=groups.scope
  const s=scope.followup
  expect(s.methods[0].picks.map(p=>p.status)).toEqual(['exact','exact','mixed','exact','mixed'])
  const exact=s.methods[0].picks.filter(p=>p.status==='exact')
  expect(exact.map(p=>s.census.find(f=>f.code===p.members[0].code).trace.slice(0,3)
    .map(r=>p.members.length-r.missed.length))).toEqual([[5,0,4],[3,0,0],[3,2,2]])
  for(const study of [groups,replication,scope.fresh,s]){
    for(const f of study.census){
      const known=new Set(f.members.map(p=>p.pmid))
      expect(new Set(f.trace.map(r=>r.method)).size).toBe(f.trace.length)
      for(const r of f.trace){
        expect(r.missed.every(id=>known.has(id))&&r.slots.every(n=>n>=1&&n<=5)).toBe(true)
        if(r.state==='exact')expect(r.missed).toEqual([])
      }
    }
  }
})

test('an interrupted omission request stays unscored and outside the ten-method score',()=>{
  const {groups}=seedReplay()
  const {methods,removal:r,census}=groups.scope.followup
  expect(r.omitted).toBe('40023509')
  expect(r.code).toBe('NCT03851653')
  expect([r.remaining,r.total]).toEqual([4,16])
  expect(r.status).toBe('submission-unknown')
  expect(r.exact).toBeUndefined()
  expect(r.picks).toBeUndefined()
  expect(census.filter(f=>f.trace.some(t=>t.state==='exact'))).toHaveLength(8)
  expect(census.filter(f=>f.trace.slice(1).some(t=>t.state==='exact'))).toHaveLength(5)
  expect(methods.map(m=>m.exact)).toEqual([3,0,0])
})

import {firstPosition,unionDepth,endpointRanks} from './discovery-check.mjs'
import {registrationDepths} from './trial-groups.mjs'

test('a pooled cutoff counts each paper once and never promotes a missing rank',()=>{
  const rows=[{dense:null,tfidf:3},{dense:1,tfidf:2},{dense:null,tfidf:null}]
  expect(rows.map(firstPosition)).toEqual([3,1,null])
  expect(unionDepth(rows)).toEqual([0,1,1,2])
  const graph=Array.from({length:10},(_,i)=>Array.from({length:9},(_,j)=>j).filter(j=>i!==j).slice(0,8))
  const ranks=endpointRanks(graph,Array(10).fill('earlier'))
  expect(ranks[9]).toBeNull()
  expect(ranks.slice(0,3)).toEqual([1,2,3])
  graph[0][1]=graph[0][0]
  expect(()=>endpointRanks(graph,Array(10))).toThrow('Bad neighbor list')
})

test('local depth needs distinct works in both periods and ranks for every member',()=>{
  const paper=(work,period='earlier',codes=['a'])=>({work,period,codes})
  const papers=[paper('1'),paper('2'),paper('3','later'),paper('4','later',['a','b'])]
  expect(registrationDepths([...papers.slice(0,2),paper('2','later'),papers[3]],[0,1])).toEqual([])
  expect(registrationDepths([paper('1'),paper('2'),paper('3')],[0,1,2])).toEqual([])
  expect(registrationDepths(papers,[2,3,1])).toEqual([{code:'a',positions:[null,3,1],complete:null}])
  expect(registrationDepths(papers,[2,3,1,0])).toEqual([{code:'a',positions:[4,3,1],complete:4}])
})

test('pooled input budgets and group thresholds across all four samples',()=>{
  const {groups,replication}=seedReplay()
  const all=[groups,replication,groups.scope.fresh,groups.scope.followup]
  expect(all.map(s=>s.unionSize[128])).toEqual([314,289,237,291])
  for(const s of all){
    const n=s.methods[0].size
    expect(s.unionSize).toHaveLength(n+1)
    expect(s.unionSize[n]).toBe(n)
    expect(s.unionSize.every((size,k)=>size>=k&&size<=4*k&&(!k||size>=s.unionSize[k-1]))).toBe(true)
    for(const f of s.census)for(const p of f.members){
      expect(p.firstPosition).toBe(Math.min(...Object.values(p.positions).filter(Number.isInteger)))
      expect(p.positions.tfidf<=128).toBe(p.present[s.methods.findIndex(m=>m.method==='top')])
    }
  }
  const focus=(s,code)=>{
    const f=s.census.find(f=>f.code===code)
    expect(f.trace[0].state).toBe('exact')
    const k=Math.max(...f.members.map(p=>p.firstPosition))
    return [k,s.unionSize[k]]
  }
  expect(focus(groups,'NCT03589703')).toEqual([844,1096])
  expect(focus(all[3],'NCT03851653')).toEqual([130,296])
  expect(focus(all[3],'NCT01927367')).toEqual([327,708])
  expect(focus(all[3],'NCT03117881')).toEqual([717,1076])
  const complete=k=>all[3].census.filter(f=>f.members.every(p=>p.firstPosition<=k))
  expect(complete(128)).toHaveLength(4)
  expect(complete(128).filter(f=>f.trace[0].state==='exact')).toHaveLength(0)
  expect(complete(512)).toHaveLength(12)
  expect(all[3].unionSize[512]).toBe(911)
})

import {sameRecordBudget,marginalGroups} from './trial-groups.mjs'

test('four ranked prefixes reproduce the saved tradeoffs and their complete registration sets',async()=>{
  const {positions,followup}=compareMethods()
  const map=positions[3]
  const pools=prefixCoverage(map,followup)
  expect(pools).toEqual(await Bun.file(import.meta.dir+'/docs/prefix-coverage.json').json())
  const exact=followup.methods[0].picks.filter(p=>p.status==='exact').map(p=>p.members[0].code)
  for(const p of pools){
    const selected=new Set([...map].filter(([,r])=>Object.entries(p.cuts).some(([m,k])=>r[m]!=null&&r[m]<=k)).map(([id])=>id))
    expect(selected.size).toBe(p.used)
    expect(Object.values(p.cuts).reduce((a,b)=>a+b,0)).toBe(p.total)
    const codes=followup.census.filter(g=>g.members.every(r=>selected.has(r.pmid))).map(g=>g.code)
    expect(codes).toEqual(p.codes)
    expect(codes.length).toBe(p.covered)
    expect(codes.filter(c=>exact.includes(c)).length).toBe(p.matched)
  }
  const maxima=n=>['covered','matched'].map(key=>Math.max(...pools.filter(p=>p.used<=n).map(p=>p[key])))
  expect([128,129,130,383,384,729,730,1052,1053].map(maxima)).toEqual([
    [4,0],[4,0],[5,1],[8,1],[8,2],[12,2],[12,3],[15,3],[16,3],
  ])
  expect(pools.find(p=>p.matched===3).covered).toBe(9)
})

test('prefix pruning agrees with every pair of cutoffs including unranked and shared records',()=>{
  const ids=['x','a','b','y','c','d','z','e']
  const census=[['a','b'],['c','d'],['x','y','e']].map((group,i)=>({code:i,members:group.map(pmid=>({pmid}))}))
  const methods=[{picks:[{status:'exact',members:[{code:1}]}]}]
  for(let shift=0;shift<ids.length;shift++){
    const map=new Map(ids.map((id,i)=>[id,{a:i+1,b:(i+shift)%ids.length||null}]))
    const pools=prefixCoverage(map,{census,methods})
    for(let cap=0;cap<=ids.length;cap++){
      const best=[-1,-1]
      for(let a=0;a<=ids.length;a++)for(let b=0;b<ids.length;b++){
        const hits=new Set([...map].filter(([,v])=>v.a<=a||v.b!=null&&v.b<=b).map(([id])=>id))
        if(hits.size>cap)continue
        const groups=census.filter(g=>g.members.every(r=>hits.has(r.pmid)))
        best[0]=Math.max(best[0],groups.length)
        if(groups.includes(census[1]))best[1]=Math.max(best[1],groups.length)
      }
      expect([0,1].map(n=>Math.max(-1,...pools.filter(p=>p.used<=cap&&p.matched>=n).map(p=>p.covered)))).toEqual(best)
    }
  }
})

test('Independent prefixes count overlaps once and exclude unranked rows',()=>{
  const ranked=[{a:1,b:1},{a:2,b:null},{a:null,b:2},{a:null,b:null}]
  expect(minimumPool(ranked,[ranked[1],ranked[2]])).toEqual({used:3,total:4,cuts:{a:2,b:2}})
  expect(minimumPool(ranked,[ranked[3]])).toBeNull()
  expect(minimumPool(ranked,[ranked[0]])?.total).toBe(1)
})

test('The smallest archived pools retain each full-input match without inventing targets for zero matches',()=>{
  const {groups,replication}=seedReplay()
  const {fresh,followup}=groups.scope
  expect([groups,replication,fresh,followup].map(s=>s.minimumPools.map(p=>p.used))).toEqual([
    [25,854,854],[],[],[130,717,327,730],
  ])
  const best=followup.minimumPools.at(-1)
  expect(best.cuts).toEqual({tfidf:130,bm25:717,dense:0,hybrid:0})
  expect(best.total-best.used).toBe(117)
  const members=followup.methods[0].picks.filter(p=>p.status==='exact').flatMap(p=>p.members)
  expect(best.pmids.slice().sort()).toEqual(members.map(p=>p.pmid).sort())
  expect(members.every(p=>p.positions.tfidf<=130||(p.positions.bm25??Infinity)<=717)).toBe(true)
})

test('291 records give TF-IDF three additional groups, including one of the three exact full matches',()=>{
  const {groups}=seedReplay()
  const {cap,exact,rows}=sameRecordBudget(groups.scope.followup,128)
  expect(cap).toBe(291)
  expect(exact).toHaveLength(3)
  expect(rows.map(r=>[r.method,r.used,r.complete.length,r.overlap.length])).toEqual([
    ['union',291,4,0],['tfidf',291,7,1],['bm25',291,0,0],['dense',291,1,0],['hybrid',291,1,0]
  ])
  expect(rows[1].overlap).toEqual(['NCT03851653'])
  expect(rows[1].gained).toEqual(['NCT02752737','NCT03851653','NCT01962571'])
  expect(rows[1].lost).toEqual([])
  expect(rows[4].gained).toEqual(['NCT03917992'])
  expect(rows[4].lost).toEqual(rows[0].complete)
})

test('a shared allowance preserves unranked tails and zero full matches',()=>{
  const {groups}=seedReplay()
  const {cap,exact,rows}=sameRecordBudget(groups.scope.fresh,350)
  expect(cap).toBe(350)
  expect(exact).toEqual([])
  expect(rows.map(r=>r.used)).toEqual([350,350,319,325,323])
  expect(rows.map(r=>r.complete.length)).toEqual([3,3,2,2,2])
  expect(rows.slice(2).map(r=>r.lost)).toEqual(Array(3).fill(['NCT02968589']))
})

test('increasing the allowance cannot remove an accessible group or duplicate a paper',()=>{
  const {groups,replication}=seedReplay()
  for(const s of [groups,replication,groups.scope.fresh,groups.scope.followup]){
    const n=s.methods[0].size
    let previous=[]
    let valid=true
    for(let k=1;k<=n;k++){
      const {cap,rows}=sameRecordBudget(s,k)
      for(const [i,r] of rows.entries()){
        const full=s.census.filter((f,j)=>f.members.length===r.retained[j]).map(f=>f.code)
        valid&&=r.used<=cap&&r.used>0&&full.join()===r.complete.join()&&
          (!previous[i]||previous[i].complete.every(id=>r.complete.includes(id)))&&
          rows[0].complete.length+r.gained.length-r.lost.length===r.complete.length
      }
      previous=rows
    }
    expect(valid).toBe(true)
  }
})

test('three shared words can isolate a group when every pair keeps an extra paper',()=>{
  const rows=['alpha beta gamma','alpha beta gamma','alpha beta','alpha gamma','beta gamma'].map(text=>({text}))
  const search=sharedWordSearch(rows,[0,1])
  expect(search.narrow()).toEqual({best:['alpha','beta','gamma'],tested:3,exact:[0,0,1]})
  expect(search.search(...search.narrow().best)).toEqual([0,1])
  expect(sharedWordSearch(rows.slice(0,2),[0,1]).narrow().best).toEqual(['alpha'])
  expect(sharedWordSearch(rows,[2,3,4]).narrow().best).toEqual([])
  const paper=[{sentences:['1 alpha [beta] gamma']}]
  expect(commonText(paper)[0].text).toBe('')
  expect(commonText(paper,1)[0].text).toBe('alpha gamma')
})

test('extended graph proposals keep the frozen five and identify later exact sets by PMID',async()=>{
  const {local}=compareMethods()
  const sets=[...local.map(ms=>ms.filter(m=>m.depth)),holdout().depth]
  expect(sets.map(ms=>ms.map(m=>m.depth.count))).toEqual([[80,92,96],[37,52,32],[30,34,34],[64,98,73],[25,32,28]])
  for(const ms of local)for(const m of ms.filter(m=>m.depth)){
    const prefix=m.depth.exact.filter(h=>h.slot<=5)
    expect(prefix).toEqual(m.picks.filter(p=>p.status==='exact').map(p=>({
      slot:p.slot,code:p.members[0].code,pmids:p.members.map(r=>r.pmid)
    })))
  }
  const {index}=await Bun.file(import.meta.dir+'/docs/second-look.json').json()
  const hits=sets[3].flatMap(m=>m.depth.exact.map(h=>({...h,method:m.method})))
  expect(hits.map(h=>[h.method,h.slot,h.code])).toEqual([['bm25',34,'NCT03851653'],['hybrid',11,'NCT02315911']])
  for(const hit of hits)expect(hit.pmids.toSorted()).toEqual(index.filter(r=>r.code===hit.code).map(r=>r.pmid).sort())
})

test('the comparison maps all five slots through the actual input order of each saved request',async()=>{
  const {methods}=seedReplay().groups.scope.followup
  const data=await Bun.file(import.meta.dir+'/docs/second-look.json').json()
  expect(methods.map(m=>m.method)).toEqual(['all','fusion128','top'])
  for(const [i,m] of methods.entries()){
    const plan=data.lock.plans[i]
    const input=plan.ids.map(id=>data.index[id])
    const {pmids,split,answer}=m.request
    expect(pmids).toEqual(input.map(r=>r.pmid))
    expect(input.every((r,j)=>r.period===(j<split?'earlier':'later'))).toBe(true)
    expect(answer).toEqual(data.records[plan.method].run.answer)
    for(const p of m.picks){
      const group=answer['group'+p.slot]
      expect([...group.earlier,...group.later].map(id=>pmids[id-1])).toEqual(p.members.map(r=>r.pmid))
    }
    expect(m.picks.length+m.rejected.length+m.empty).toBe(5)
    const counts=methods[0].picks.map(p=>p.members.filter(r=>{
      const rank=r.positions[i===1?'hybrid':'tfidf']
      const present=pmids.includes(r.pmid)
      expect(present).toBe(i===0||(rank??Infinity)<=m.size)
      return present
    }).length)
    expect(counts).toEqual([[5,3,3,3,3],[0,0,2,2,1],[4,0,2,2,3]][i])
  }
})

test('the opening map can locate every saved input and count complete groups separately from exact answers',()=>{
  const {methods,queries,census}=seedReplay().groups.scope.followup
  const positions=new Map(queries.pmids.map((id,i)=>[id,i]))
  expect(positions.size).toBe(methods[0].size)
  for(const run of methods){
    const ids=new Set(run.request.pmids)
    expect(ids.size).toBe(run.size)
    expect([...ids].every(id=>positions.has(id))).toBe(true)
    const complete=census.filter(g=>g.members.every(r=>ids.has(r.pmid)))
    expect(complete.length).toBe(run.available)
    const matched=complete.filter(g=>run.picks.some(p=>p.members.length===g.members.length&&
      g.members.every(r=>p.members.some(m=>m.pmid===r.pmid))))
    expect(matched.length).toBe(run.exact)
  }
})

test('the local query replay keeps false links and withheld evidence visible',()=>{
  const {methods,queries}=seedReplay().groups.scope.followup
  expect(queries.proposals.length).toBe(5)
  for(const p of methods[0].picks){
    const q=queries.proposals.find(r=>r.slot===p.slot)
    for(const member of p.members){
      expect(member.positions.tfidf).toBeGreaterThan(0)
      expect(q.terms.every(t=>t.ids.includes(member.pmid))).toBe(true)
    }
    if(p.slot===4)expect(q.exact.slice(0,2)).toEqual([0,0])
    if(p.slot===5){
      expect(q.exact[1]).toBeGreaterThan(0)
      expect(new Set(p.members.map(m=>m.code)).size).toBe(2)
    }
  }
})

test('Radar carries optional Atlas decisions and rejects unknown values',async()=>{
  const claims=[{claim:'Review',support:['a.md'],opposition:[],decision:'Challenges'}]
  const rows=[{path:'a.md',file:new Blob(['a'])}]
  const restored=[]
  await readRadarArchive(radarArchive(rows,claims),restored)
  expect(restored[0].decision).toBe('Challenges')
  claims[0].decision='invalid'
  await expect(readRadarArchive(radarArchive(rows,claims))).rejects.toThrow('assessment')
})

test('the disjoint holdout preserves all five slots and exposes overlapping recoveries',async()=>{
  const study=holdout()
  expect(study.checked).toBe(12)
  expect(study.total).toBe(12)
  expect(study.families).toHaveLength(4)
  expect(study.rows.map(r=>r.exact)).toEqual([2,1,1,1,0,0,0,0,1,1])
  for(const r of study.rows)expect(r.exact+r.partial+r.mixed+r.excluded+r.empty).toBe(5)
  expect(study.families.find(f=>f.code==='NCT04261309').recovered).toEqual(['all','bm25'])
  expect(holdoutTable(study)).toBe(await Bun.file(import.meta.dir+'/docs/holdout.csv').text())
  expect(()=>holdout({})).toThrow('Changed holdout archive')
})

test('a missing local typeface preserves the original HTML and never serves arbitrary files',async()=>{
  const fallback=await localTypography(import.meta.dir+'/docs')
  const file=Bun.file(import.meta.dir+'/index.html')
  expect(await fallback.page(file)).toBe(file)
  for(const path of ['/fonts/TTNormsPro-Md.woff2','/fonts/holdout.json','/fonts/../app.mjs']){
    expect(fallback.font(path).status).toBe(404)
  }
})

test('two starting records can produce equally short lists with different third records',()=>{
  const rows=['one two three','one two three','one three','two'].map(text=>({text}))
  const results=pairSearch(rows,[0,1],[0,1,2],Object.create(null))
  expect(results.tested).toBe(7)
  expect(results.distinct).toBe(2)
  expect(results.exact).toEqual([2,1,0])
  expect(results.example).toEqual(['one'])
})

test('moving each cutoff reproduces the saved input and all proposal and census ranks',()=>{
  const {methods,orders,queries,census,rankedCounts}=seedReplay().groups.scope.followup
  for(const [method,key] of [['top','tfidf'],['fusion128','hybrid']]){
    const pmids=orders[method].map(i=>queries.pmids[i])
    const run=methods.find(m=>m.method===method)
    expect(pmids.length).toBe(rankedCounts[key])
    expect(new Set(pmids).size).toBe(pmids.length)
    expect(pmids.slice(0,run.size).sort()).toEqual(run.request.pmids.toSorted())
    for(const group of [...census,...methods[0].picks]){
      for(const paper of group.members)expect(pmids.indexOf(paper.pmid)+1).toBe(paper.positions[key]??0)
    }
    expect(census.filter(g=>g.members.every(p=>pmids.slice(0,run.size).includes(p.pmid))).length).toBe(run.available)
  }
})

test('the pair replay preserves both a full match and a searchable correction',()=>{
  const {queries,methods}=seedReplay().groups.scope.followup
  for(const {slot,pair} of queries.proposals){
    const n=pair.terms.length
    expect(pair.tested).toBe(n+n*(n-1)/2+n*(n-1)*(n-2)/6)
    const {members}=methods[0].picks.find(p=>p.slot===slot)
    expect(pair.seeds.map(id=>queries.pmids[id])).toEqual(members.toSorted((a,b)=>a.positions.tfidf-b.positions.tfidf).slice(0,2).map(m=>m.pmid))
    const [first,...rest]=pair.example
    expect(queries.postings[first].filter(id=>rest.every(w=>queries.postings[w].includes(id)))).toEqual(pair.reference)
  }
  const lead=queries.proposals[3].pair
  expect([lead.tested,lead.distinct,lead.exact]).toEqual([19649,178,[0,0,3]])
  expect(queries.proposals[4].pair.reference.map(id=>queries.pmids[id])).toContain('35697255')
  expect(methods[0].picks[4].members.map(m=>m.pmid)).not.toContain('35697255')
})

test('a two-paper search distinguishes input gaps, separate proposals and records added by a joint proposal',()=>{
  const one=['NCT12345678'],two=['NCT23456789']
  const records=[one,one,one,two,[],[...one,...two]].map((codes,i)=>({work:'w'+i,codes}))
  const ids=records.map(p=>p.work)
  const runs=[
    {scope:'32',works:['w0','w2'],groups:[]},
    {scope:'local',works:ids,groups:[{slot:1,members:[records[0],records[2]]}]},
    {scope:'all',works:ids,groups:[{slot:2,members:records.slice(0,3)}]},
  ]
  const r=comparePaperSearch(records,['w0','w1'],['w1','w0','w3','w4','w5'],runs)
  expect(r.status).toBe('shared')
  expect(r.reference).toEqual(['w0','w1','w2'])
  expect(r.missing).toEqual(['w2'])
  expect(r.unclear).toEqual(['w4','w5'])
  expect(r.other).toEqual(['w3'])
  expect(r.comparisons[0].missingSeeds).toEqual(['w1'])
  expect(r.comparisons[0].outsideInput).toEqual(['w1','w3','w4','w5'])
  expect(r.comparisons[1].missingSeeds).toEqual([])
  expect(r.comparisons[1].outsideGroup).toBeNull()
  expect(r.comparisons[2].additional).toEqual(['w2'])
  expect(r.comparisons[2].outsideGroup).toEqual(['w3','w4','w5'])
  expect(r.comparisons[2].slot).toBe(2)
})

test('different, missing and ambiguous starting IDs never establish a reference set',()=>{
  const works=[['x'],['y'],[],['x','y']].map((codes,i)=>({work:String(i),codes}))
  for(const [other,status] of [['1','different'],['2','unknown'],['3','unknown']]){
    const r=comparePaperSearch(works,['0',other],['0','1','2','3'],[])
    expect(r.status).toBe(status)
    expect(r.reference).toEqual([])
    expect(r.code).toBeNull()
    expect(r.other).toEqual([])
  }
  for(const ids of [['0','0'],['0','5'],['1','2']]){
    expect(()=>comparePaperSearch(works,ids,['0','1'],[])).toThrow('Invalid paper search')
  }
})

test('the workspace comparison finds both the extra paper and the omitted one in saved proposal 05',async()=>{
  const {index}=await Bun.file(import.meta.dir+'/docs/second-look.json').json()
  const records=index.map(p=>({work:p.pmid,codes:[p.code]}))
  const {queries,methods}=seedReplay().groups.scope.followup
  const {pair}=queries.proposals[4]
  const hits=queries.postings.revascularization.filter(i=>queries.postings.percutaneous.includes(i))
  const works=ids=>ids.map(i=>queries.pmids[i])
  const groups=methods[0].picks.map(({slot,members})=>({slot,members:members.map(p=>({work:p.pmid}))}))
  const r=comparePaperSearch(records,works(pair.seeds),works(hits),[{scope:'all',works:queries.pmids,groups}])
  expect(r.code).toBe('NCT02642419')
  expect(r.missing).toEqual([])
  expect(r.other).toEqual([])
  expect(r.comparisons[0].slot).toBe(5)
  expect(r.comparisons[0].additional).toEqual(['39225258'])
  expect(r.comparisons[0].outsideGroup).toEqual(['35697255'])
})

test('the replay and public archive ship the current navigation and reading styles', async () => {
  const {demoTemplate, renderReplay} = await import('./replay.mjs')
  const {groups} = await import('./linkage-study.mjs')
  const {css, navigation} = await demoTemplate()
  const replay = await Bun.file(import.meta.dir + '/docs/replay.html').text()
  const archive = await Bun.file(import.meta.dir + '/docs/second-chances.html').text()
  for (const page of [replay, archive]) {
    expect(page.includes(css)).toBe(true)
    expect(page.includes(navigation)).toBe(true)
    expect(page).toContain('class="dotWave"')
  }
  // The saved response stays in its original language when the English view changes.
  const start = replay.indexOf('})({"publicResults":') + 3
  const data = JSON.parse(replay.slice(start, replay.lastIndexOf(',function fixture(')))
  expect(data.groups).toEqual(groups)
  expect(replay === await renderReplay(data)).toBe(true)
})

test('hosted and offline trial chapters share demo navigation without linking to missing routes',async()=>{
  const {demoTemplate}=await import('./replay.mjs')
  const {css,navigation}=demoTemplate()
  for(const html of [trialHTML(),trialHTML({site:true}),trialHTML({site:true,workspacePort:47185})]){
    expect(html.includes(css)).toBe(true)
    expect(html.includes(navigation)).toBe(true)
    const viewer=html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'))
    expect(()=>new Function(viewer)).not.toThrow()
    expect(html).toContain('<header class="demoHeader"></header>')
    expect(html).not.toContain('id="showTools"')
    const routes=JSON.parse(html.split('const routes=')[1].split('\n')[0])
    expect(routes.samples).toBe('#samples')
    if(routes.workspace){
      expect(routes.study).toBe('http://127.0.0.1:47185/study')
      expect(routes.benchmark).toBe('http://127.0.0.1:47185/benchmark')
    }else expect(routes).toEqual({demo:'#gallery',samples:'#samples'})
  }
})

test('the hosted video replay can reference the four app weights relative to its own directory', async () => {
  const {webfontCss} = await import('./app.mjs')
  const html = trialHTML({site:true, fonts:webfontCss('fonts/')})
  expect(html).toContain("media-src 'self'; font-src 'self';")
  for (const [face, weight] of [['Normal',450], ['Md',500], ['DmBd',600], ['Bd',700]]) {
    expect(html).toContain('url("fonts/TTNormsPro-' + face + '.woff2") format("woff2");font-style:normal;font-weight:' + weight + ';')
  }
})

test('the archive and demo serve the same local webfonts under the same policy', async () => {
  const {mkdtemp, unlink, rmdir} = await import('node:fs/promises')
  const {tmpdir} = await import('node:os')
  const directory = await mkdtemp(tmpdir() + '/serendipity-font-')
  const file = directory + '/TTNormsPro-Normal.woff2'
  try {
    await Bun.write(file, 'test font')
    const typography = await localTypography(directory)
    const movie = trialHTML({site:true, fonts:typography.styles})
    expect(movie).toContain("media-src 'self'; font-src 'self';")
    expect(movie).toContain('url("/fonts/TTNormsPro-Normal.woff2")')
    expect(movie).not.toContain('TTNormsPro-Md.woff2')
    const pages = [
      ['/demo', 'Discovery Replay'],
      ['/study', 'Public archive'],
      ['/atlas', 'Discovery Atlas'],
      ['/challenge', 'Before the question'],
      ['/between', 'Between releases'],
      ['/deadline', 'Python release check'],
      ['/silent-change', 'Django'],
    ]
    for (const [path, title] of pages) {
      const response = await typography.replay(path)
      expect(response.headers.get('Content-Security-Policy')).toContain("font-src 'self'")
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      const html = await response.text()
      expect(html).toContain(title)
      expect(html).toContain('@font-face{font-family:"TT Norms Pro";src:url("/fonts/TTNormsPro-Normal.woff2")')
      expect(html).toContain('font-weight:450;font-display:swap')
      if (path === '/demo' || path === '/study') expect(html).toContain('All benchmarks')
      else expect(html).toContain('href="/benchmark"')
      expect(html).not.toContain('<a hidden class="backLink"')
    }
    const report = Bun.file(import.meta.dir + '/docs/four-modes-ja.html')
    const offline = await report.text()
    const served = await typography.page(report, true)
    expect(offline).toContain('<a hidden class="backLink"')
    expect(served).toContain('<a class="backLink"')
    expect(served).toContain("font-src 'self'")
    expect(served.match(/script-src [^;]+;/)?.[0]).toBe(offline.match(/script-src [^;]+;/)?.[0])
  } finally {
    await unlink(file)
    await rmdir(directory)
  }
})

test('the offline summary distinguishes complete inputs, exact proposals and mixed registrations', () => {
  const data = seedReplay()
  const report = replaySummary(data)
  const scores = report.split('\n').filter(line => /^(Full |Hybrid |TF-IDF )\s*\d/.test(line))
  expect(scores.map(line => line.trim().split(/\s+/))).toEqual([
    ['Full','1201','280245','16/16','3','2','0','0','0'],
    ['Hybrid','128','31728','0/16','0','1','1','2','1'],
    ['TF-IDF','128','32881','4/16','0','2','1','2','0'],
  ])
  expect(report).toContain('38685464 / NCT01927367 / 611 / 701')
  expect(report).toContain('05 mixed')
  expect(report).toContain('39225258 / NCT03718559')
  expect(report).toContain('contains 730 records')
  expect(report).toContain('Combined 20/58 | Full Savant added 4 groups.')
})

test('adding one method to the others counts each exact registration once', () => {
  const data = seedReplay()
  const base = marginalGroups(data)
  expect(base.samples.map(s => [s.without, s.combined])).toEqual([[5,6],[2,2],[0,0],[5,8],[4,4]])
  expect([base.total, base.added, base.shared, base.other, base.missed, base.extra]).toEqual([58,4,3,13,38,0])
  const rows = base.samples.flatMap(s => s.rows)
  expect(new Set(rows.map(r => r.code)).size).toBe(base.total)
  expect(rows.filter(r => r.state === 'added').map(r => r.code).sort()).toEqual([
    'NCT01927367', 'NCT03117881', 'NCT03589703', 'NCT03851653',
  ])
  expect(base.samples[1].methods).not.toContain('top')
  expect(base.samples[2].methods).not.toContain('fusion128')
  const {local, holdout} = data.groups.scope
  for (const [i, sample] of base.samples.entries()) {
    for (const m of (i === 4 ? holdout.depth : local[i]).filter(m => m.depth)) {
      const codes = m.depth.exact.filter(e => e.slot <= 5).map(e => e.code).sort()
      expect(sample.rows.filter(r => r.hits.includes(m.method)).map(r => r.code).sort()).toEqual(codes)
    }
  }
  const change = limit => marginalGroups(data,'all',limit).samples[3].rows.find(r => r.code === 'NCT03851653')
  expect(change(33).state).toBe('added')
  expect(change(34).hits).toEqual(['all','bm25'])
  const deep = marginalGroups(data, 'all', base.max)
  expect([deep.extra, deep.added, deep.shared, deep.missed]).toEqual([732,3,4,36])
  const other = marginalGroups(data, 'bm25', base.max)
  expect(other.samples.map(s => s.combined)).toEqual(deep.samples.map(s => s.combined))
  expect(other.added).toBeGreaterThan(0)
})

test('proposal differences ignore trial labels, duplicate sources, reordered sets and single-source overlaps', () => {
  const full = {scope:'all', slot:1, ids:['a','b','c']}
  const alternatives = [
    {scope:'same', slot:2, ids:['c','a','b']},
    {scope:'all', slot:3, ids:['a','b','x']},
    {scope:'other', slot:1, ids:['a','a','d','e']},
  ]
  for (const proposal of alternatives) expect(proposalDifferences([full,proposal])).toEqual([])
  const subset = {scope:'local', slot:1, ids:['c','a','b','f']}
  expect(proposalDifferences([full,subset])).toEqual([{
    shared:['a','b','c'], left:{scope:'all',slot:1,only:[]}, right:{scope:'local',slot:1,only:['f']},
  }])
})

test('the fifth saved proposal shares two papers with local TF-IDF and changes the third', () => {
  const {followup, local} = seedReplay().groups.scope
  const proposals = [...followup.methods, ...local[3]].flatMap(m => m.picks.map(p => ({
    scope:m.method, slot:p.slot, ids:p.members.map(r => r.pmid),
  })))
  const conflicts = proposalDifferences(proposals).filter(d => d.left.scope === 'all')
  expect(conflicts.some(d => d.left.slot === 4)).toBe(false)
  const fifth = conflicts.filter(d => d.left.slot === 5)
  expect(fifth.map(d => d.right.scope)).toEqual(['local','hybrid'])
  expect(fifth[0].shared.toSorted()).toEqual(['35704345','40802193'])
  expect(fifth[0].left.only).toEqual(['39225258'])
  expect(fifth[0].right.only).toEqual(['35697255'])
  expect(fifth[1].right.only.toSorted()).toEqual(['35697255','36493580'])
})

test('paper review CSV keeps input membership and one row per paper per proposal',()=>{
  const a={work:'pmid:123',url:'https://example.org/123',codes:[]}
  const b={work:'pmid:456',url:'https://example.org/456',codes:['NCT12345678','NCT87654321']}
  const group={slot:2,status:'unknown',decision:'pending',note:'=1+2, "要確認"',members:[a],others:[b],followup:{...b,decision:'keep'}}
  const first={scope:'32',works:[a.work],groups:[group]}
  const second={scope:'all',works:[a.work,b.work],groups:[{...group,others:[]}]}
  const csv=paperReviewCsv([first,second])
  expect(csv.startsWith('\uFEFF"run"')).toBe(true)
  const lines=csv.trim().split('\r\n')
  expect(lines.length).toBe(5)
  expect(lines[1]).toContain(`"'=1+2, ""要確認""","proposed","yes","pmid:123"`)
  expect(lines[2]).toContain('"same_registration","no","pmid:456"')
  expect(lines[2]).toContain('"https://clinicaltrials.gov/study/NCT12345678 https://clinicaltrials.gov/study/NCT87654321","keep"')
  expect(lines[4]).toContain('"followup","yes","pmid:456"')
})

test('the review sheet excludes unopened proposals and preserves both sides of proposal 05',()=>{
  const study=seedReplay().groups.scope.followup
  const state=new Map([[1,{revealed:false}],[5,{revealed:true,decision:'separate',note:'second review'}]])
  const csv=replayReviewCsv(study,state)
  expect(csv.trim().split('\r\n').length).toBe(5)
  expect(csv).not.toContain('NCT03851653')
  expect(csv).toContain('"mixed","separate","second review","proposed","yes","39225258","https://pubmed.ncbi.nlm.nih.gov/39225258/","NCT03718559"')
  expect(csv).toContain('"same_registration","yes","35697255","https://pubmed.ncbi.nlm.nih.gov/35697255/","NCT02642419"')
  state.set(4,{revealed:true,decision:'check',note:''})
  expect(replayReviewCsv(study,state).trim().split('\r\n').length).toBe(8)
})

test('the published review sheet reproduces the two decisions in the demo video',async()=>{
  const notes=new Map([
    [4,{revealed:true,decision:'pending',note:''}],
    [5,{revealed:true,decision:'separate',note:'Two IDs. Review separately.'}],
  ])
  const csv=replayReviewCsv(seedReplay().groups.scope.followup,notes)
  expect(csv).toContain('registration_check')
  expect(csv).toContain('reference_set_matched')
  expect(csv).toContain('reference_set_differs')
  expect(Buffer.from(csv)).toEqual(await Bun.file(import.meta.dir+'/docs/review-example.csv').bytes())
})

test('the video review reopens proposal 05, retains both searches and reproduces the published CSV',async()=>{
  const study=seedReplay().groups.scope.followup
  const file=await Bun.file(import.meta.dir+'/docs/review-example.json').json()
  const {notes,pairs,slot}=restoreReplayReview(study,file)
  expect(slot).toBe(5)
  expect(pairs.get(4).first).toEqual(['statistics'])
  expect(pairs.get(5).first).toEqual(['revascularization'])
  expect(pairs.get(5).words).toEqual(['antiplatelet','rivaroxaban','monotherapy'])
  expect(notes.get(5).decision).toBe('separate')
  expect(replayReviewFile(study,notes,pairs,slot)).toEqual(file)
  expect(Buffer.from(replayReviewCsv(study,notes))).toEqual(await Bun.file(import.meta.dir+'/docs/review-example.csv').bytes())
  delete file.activeSlot
  expect(restoreReplayReview(study,file).slot).toBe(4)
})

test('a cleared pair search, custom proposal terms and notes survive a JSON round trip',()=>{
  const study=seedReplay().groups.scope.followup
  const notes=new Map([[4,{revealed:true,words:new Set(['cluster']),decision:'discuss',note:'Check later'}]])
  const pairs=new Map([[4,{first:['statistics'],words:[],expanded:false}]])
  const copy=JSON.parse(JSON.stringify(replayReviewFile(study,notes,pairs,4)))
  expect(restoreReplayReview(study,copy)).toEqual({notes,pairs,slot:4})
  copy.searches=[]
  expect(restoreReplayReview(study,copy).pairs.size).toBe(0)
})

test('mismatched records, invalid reviewer choices and altered search results cannot replace a review',async()=>{
  const study=seedReplay().groups.scope.followup
  const original=await Bun.file(import.meta.dir+'/docs/review-example.json').json()
  for(const edit of [
    f=>f.maskedInput='other', f=>f.schema='future', f=>f.activeSlot=2,
    f=>f.reviewed[0].members[0].registration='different',
    f=>f.reviewed[0].decision='unknown',f=>f.reviewed[0].note={},
    f=>f.reviewed[0].search.terms=[], f=>f.reviewed[1]=f.reviewed[0],
    f=>f.searches[1].current=['unknown'],f=>f.searches[1].currentHits.pop(),
    f=>f.searches[0].first=[],f=>f.searches[1].first=['trial','trial'],
    f=>f.searches[0].slot=1,f=>f.searches[0].shortlists[0].omitted=[],
  ]){
    const file=structuredClone(original)
    edit(file)
    expect(()=>restoreReplayReview(study,file)).toThrow()
  }
})

import {archiveRequest,checkedFindings,searchPairs,discoveryGap,importReferences,exportRis,restoreArchive} from './archive-discovery.mjs'
import {discoverArchive} from './app.mjs'

const notebooks=[
  {id:1,name:'A',text:'Ledger lookup takes time.'},
  {id:2,name:'B',text:'Ledger lookup needs indexing.'},
  {id:3,name:'C',text:'Portable shelves use colour codes.'},
]
const newFinding={prior:0,claim:'Use colour codes.',status:'uncertain',assessment:'Check speed.',test:'Measure latency.',
  evidence:[{id:1,quote:'lookup takes time',role:'issue'},{id:3,quote:'colour codes',role:'analogy'}]}
const studyRequest={mode:'discover',language:'en',consent:true,records:notebooks}

test('archive discovery uses all records, with no seed, hidden paths or extra request',async()=>{
  let calls=0
  const ask=async(task,corpus,signal,usage,stage,options)=>{
    calls++
    expect(stage).toBe('archive')
    expect(options.retryTransient).toBe(false)
    expect(JSON.parse(corpus)).toEqual({sources:notebooks.map(({id,text})=>({id,text})),claims:[]})
    return {findings:[newFinding]}
  }
  for(const input of [{consent:false},{language:'xx'},{mode:'invent'},{records:[...notebooks,{id:4,text:'password=example'}]}]){
    await expect(discoverArchive({...studyRequest,...input},null,null,ask)).rejects.toThrow()
  }
  expect(await discoverArchive(studyRequest,null,null,ask)).toEqual([newFinding])
  expect(calls).toBe(1)
})
test('omission removes only the chosen text and rejects citations to it, even with a genuine quote',()=>{
  const req=archiveRequest({...studyRequest,mode:'omit',omit:1,claims:[newFinding.claim]})
  expect(req.corpus).not.toContain('takes time')
  expect(req.corpus).not.toContain('analogy')
  expect(req.sources.map(r=>r.id)).toEqual([2,3])
  expect(()=>checkedFindings({findings:[{...newFinding,prior:1}]},req)).toThrow()
  expect(()=>checkedFindings({findings:[]},req)).toThrow()
  expect(checkedFindings({findings:[{...newFinding,prior:1,evidence:[]}]},req)).toHaveLength(1)
})
test('returns only unique, exact and independently anchored quotations',()=>{
  const req=archiveRequest(studyRequest)
  const [a,b]=newFinding.evidence
  for(const evidence of [[a],[a,a],[a,{...b,id:2}],[a,{...b,quote:'color codes'}]]){
    expect(()=>checkedFindings({findings:[{...newFinding,evidence}]},req)).toThrow()
  }
  req.sources[0].text+=' lookup takes time'
  expect(()=>checkedFindings({findings:[newFinding]},req)).toThrow()
})
test('local discovery gap counts co-citations once and respects the rank cutoff',()=>{
  const pairs=searchPairs(notebooks)
  expect(pairs.map(p=>p.ids)).toEqual([[1,2]])
  expect(discoveryGap([newFinding,newFinding],pairs,1)).toHaveLength(2)
  const both=discoveryGap([newFinding],[{ids:[1,3],words:['colour']}],1)
  expect(both).toHaveLength(1)
  expect(both[0].claim).toBe(newFinding.claim)
  expect(discoveryGap([newFinding],pairs,0)[0].words).toBeUndefined()
})
test('Zotero CSL and multiline RIS round trip as individual references',()=>{
  const input=[{title:'Study',author:[{family:'Li',given:'A'},{literal:'Team'}],DOI:'10.1/example',type:'article-journal',abstract:'First sentence.',issued:{'date-parts':[[2016]]}}]
  const records=importReferences('zotero.json',JSON.stringify(input))
  expect(importReferences('library.ris',exportRis(records))).toEqual(records)
  const text='TY  - JOUR\nTI  - Paper\nAB  - one\n  two\nER  -\n'
  expect(importReferences('data.ris',text+text).map(r=>r.meta.abstract)).toEqual(['one two','one two'])
  expect(()=>importReferences('broken.ris',text.slice(0,-7))).toThrow()
  expect(()=>importReferences('private.json','{}')).toThrow()
})
test('saved discovery replay binds prior claims, source IDs and each historical archive size',async()=>{
  const data=await Bun.file(import.meta.dir+'/docs/working-archive.json').json()
  const {history}=restoreArchive(data)
  expect(history.map(run=>run.mode)).toEqual(['discover','contradict','omit','alternative','conditions','refresh'])
  expect(history.at(-1).size).toBe(5)
  expect(history.at(-1).findings[0].evidence.some(e=>e.id===5)).toBe(true)
  data.records[0].text='Different record.'
  expect(()=>restoreArchive(data)).toThrow()
})

test('the shortlist challenge counts unique sets and shows each of the three successes',async()=>{
  const {discoveryChallenge}=await import('./paper-study.mjs')
  const {expandShortlist}=await import('./trial-groups.mjs')
  const db=discoveryChallenge(seedReplay().groups.scope.followup)
  expect([db.attempts,db.distinct,db.counts,db.maximum]).toEqual([3144,2073,[119,2,766],1])
  for(const [slot,start,next,mode] of [[1,'tfidf','bm25','grow'],[2,'bm25','bm25','later'],[4,'bm25','hybrid','grow']]){
    const {selected}=expandShortlist(db,start,next,mode,96)
    expect(selected.size).toBe(128)
    expect(db.goals.filter(g=>g.ids.every(i=>selected.has(i))).map(g=>g.slot)).toEqual([slot])
  }
  expect(expandShortlist(db,'tfidf','bm25','grow',1,1201).selected.size).toBe(1201)
})

test('proposal 05 keeps the incorrect suggestion and validates each correction',async()=>{
  const study=seedReplay().groups.scope.followup
  const file=await Bun.file(import.meta.dir+'/docs/review-example.json').json()
  const {notes,pairs}=restoreReplayReview(study,file)
  const proposed=study.methods[0].picks.find(p=>p.slot===5).members.map(p=>p.pmid)
  const kept=proposed.filter(id=>id!=='39225258')
  notes.get(5).edits=[kept,[...kept,'35697255']]
  const saved=JSON.parse(JSON.stringify(replayReviewFile(study,notes,pairs,5)))
  expect(restoreReplayReview(study,saved).notes.get(5).edits).toEqual(notes.get(5).edits)
  const csv=replayReviewCsv(study,notes)
  expect(csv).toMatch(/39225258[^\r\n]*"separate","2"/)
  expect(csv).toMatch(/35697255[^\r\n]*"included","2"/)
  expect(csv).toContain('registration_check')
  expect(csv).toContain('reference_set_matched')
  notes.get(5).edits.pop()
  expect(replayReviewCsv(study,notes)).toContain('reference_set_differs')
  saved.reviewed.find(r=>r.slot===5).edits[0].push('unknown')
  expect(()=>restoreReplayReview(study,saved)).toThrow()
})

test('all five discovery prompts keep the collection intact and changes require a new citation',async()=>{
  const {livingChanges}=await import('./archive-discovery.mjs')
  const prompts=['all','hidden','conflict','transfer','revisit','missing'].map(lens=>archiveRequest({...studyRequest,lens}))
  expect(new Set(prompts.map(p=>p.corpus)).size).toBe(1)
  expect(new Set(prompts.map(p=>p.task)).size).toBe(6)
  expect(()=>archiveRequest({...studyRequest,lens:'constructor'})).toThrow()
  const old={size:2,findings:[newFinding]}
  const fresh={...newFinding,prior:1,status:'contradicted'}
  const changes=livingChanges({findings:[fresh,{...fresh,evidence:[fresh.evidence[0]]},newFinding]},old)
  expect(changes.map(c=>c.kind)).toEqual(['contradicted','unconfirmed','new'])
  expect(changes[0].added).toEqual([3])
})

test('a Zotero review can be resumed offline with masked IDs and separate revisions',async()=>{
  const {prepareLibrary,libraryCsv,reviewedReferences}=await import('./archive-discovery.mjs')
  const file=await Bun.file(import.meta.dir+'/docs/library-example.json').json()
  const {records,library}=restoreArchive(file)
  const {corpus,papers}=prepareLibrary(records,library.cutoff)
  expect(corpus).not.toMatch(/NCT|\d{8}/i)
  expect(library.groups.map(g=>new Set(g.ids.map(i=>papers[i-1].codes[0])).size)).toEqual([1,1])
  const ids=library.groups[0].ids
  library.edits.push({group:0,decision:'hold',ids,note:'check first'},
    {group:0,decision:'split',ids:ids.slice(1),note:'=formula'})
  expect(restoreArchive({...file,library}).library).toEqual(library)
  expect(libraryCsv(records,library)).toContain("'=formula")
  const ris=exportRis(reviewedReferences(records,library))
  expect(ris).toContain('N1  - Serendipity group 1 / split / separated')
  expect(ris).toContain('NCT22222222')
  library.edits[0].ids=[0]
  expect(()=>restoreArchive({...file,library})).toThrow()
})

test('the new collection regrades the three arms with query generation billed to adaptive search',async()=>{
  const {horizonResults}=await import('./paper-study.mjs')
  const data=await Bun.file(import.meta.dir+'/docs/horizon.json').json()
  const {size,eligible,results}=horizonResults(data)
  expect([size,eligible]).toEqual([1002,8])
  expect(results.map(r=>[r.covered,r.exact,r.partial,r.mixed,r.excluded,r.empty])).toEqual([
    [8,1,1,0,3,0],[2,0,3,0,1,1],[2,0,3,2,0,0]
  ])
  expect(results[2].input).toBe(data.runs[2].usage.input+data.runs[3].usage.input)
  expect(results[0].codes).toEqual(['NCT01944761'])
  data.runs[1].scores.exact++
  expect(()=>horizonResults(data)).toThrow('Score drift')
})

test('sample results keep every saved proposal, comparison and synthetic example in both languages',async()=>{
  const {sampleTables}=await import('./trial-groups.mjs')
  const {trialStudies}=await import('./paper-study.mjs')
  const periods=trialStudies()
  const en=sampleTables(periods,english=>english)
  const ja=sampleTables(periods,(_,japanese)=>japanese)
  expect(en.map(t=>t.rows.length)).toEqual([3,17,3,3,6,6])
  expect(en.map(t=>t.name)).toEqual(ja.map(t=>t.name))
  for(const item of [...en,...ja]){
    expect(item.rows.every(row=>row.length===item.headers.length && row.every(value=>value!=null))).toBe(true)
    expect(item.bars?.every(([,n,total])=>n>=0&&n<=total)??true).toBe(true)
  }
  expect(en[0].rows.map(r=>r[3])).toEqual(periods.challenge.counts)
  expect(en[1].rows.find(r=>r[2]==='39225258')?.slice(0,2)).toEqual(['05','Mixed'])
  expect(en[2].bars.map(b=>b[1])).toEqual([3,0,0])
  expect(ja[3].bars.map(b=>b[1])).toEqual([1,0,0])
  expect(en[4].rows.at(-1)[1]).toBe('Contradicted')
  expect(en[5].rows.map(r=>r[1])).toEqual(periods.librarySample.proposals.flat().map(p=>p.title))
})

test('visual samples have stable links, bilingual titles and complete chart data',async()=>{
  const {trialStudies}=await import('./paper-study.mjs')
  const {visualizations:charts,challenge}=trialStudies()
  expect(new Set(charts.map(c=>c.slug)).size).toBe(50)
  expect(charts).toHaveLength(50)
  expect(charts.filter(c=>c.source[0].startsWith('Illustrative')).map(c=>c.slug))
    .toEqual(['planner','review-loop','target-atlas'])
  for(const {slug,shape,title,caption,columns,rows,positions,size,route} of charts){
    expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/)
    expect(['matrix','field','bars','arcs','network','scatter']).toContain(shape)
    expect([...title,...caption].every(s=>typeof s==='string'&&s.length>0)).toBe(true)
    expect(title[0]).not.toMatch(/[ぁ-んァ-ヶ一-龯]/)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every(row=>row.length===columns.length+1&&row.slice(1).every(n=>
      Number.isFinite(n)||(slug==='ranks'&&n===null)))).toBe(true)
    if(route)expect(route).toMatch(/^(#\w+$|\/(?!\/))/)
    if(shape==='field'){
      expect(positions.length).toBe(rows.length)
      expect(positions.flat().every(i=>Number.isInteger(i)&&i>=0&&i<size)).toBe(true)
    }
  }
  const lookup=id=>charts.find(c=>c.slug===id)
  expect(lookup('challenge').positions).toEqual(challenge.goals.map(g=>g.ids))
  expect(lookup('network').rows.map(r=>r.slice(1))).toEqual([[1,1,-1],[1,1,-1],[1,1,-1],[0,1,1]])
  expect(lookup('story').rows.map(r=>r.slice(1))).toEqual([[4,9],[6,6],[7,7],[9,9],[6,9]])
  expect(lookup('ranks').rows.flat().filter(v=>v===null)).toHaveLength(2)
  expect(lookup('timeline').rows.at(-1).slice(1)).toEqual([1,1,1,0,1])
})

test('gallery provenance distinguishes source data, local counts and illustrative values',async()=>{
  const {trialStudies}=await import('./paper-study.mjs')
  const {createHash}=await import('node:crypto')
  const {visualizations,visualFiles}=trialStudies()
  const get=id=>visualizations.find(x=>x.slug===id).provenance
  for(const [kind,total] of [['real',35],['synthetic',12],['illustrative',3]]){
    expect(visualizations.filter(x=>x.provenance.kind===kind)).toHaveLength(total)
  }
  const receipts=await Bun.file(import.meta.dir+'/docs/visual-run-times.json').json()
  const used=new Set()
  for(const {provenance:{kind,files,model,entries}} of visualizations){
    expect(files.length===0).toBe(kind==='illustrative')
    expect(Boolean(model)).toBe(entries.length>0)
    for(const file of files)expect(Object.hasOwn(visualFiles,file)).toBe(true)
    for(const r of entries){
      expect(r.input===null||(Number.isInteger(r.input)&&r.input>0)).toBe(true)
      if(r.started)expect(new Date(r.started).toISOString()).toBe(r.started)
      if(r.receipt){
        expect(receipts[r.receipt]).toBe(r.started)
        expect(files).toContain('visual-run-times.json')
        used.add(r.receipt)
      }
    }
  }
  expect(used.size).toBe(Object.keys(receipts).length)
  for(const [name,{sha256,data}] of Object.entries(visualFiles)){
    expect(name).toMatch(/^[a-z0-9-]+\.(html|json)$/)
    const bytes=await Bun.file(import.meta.dir+'/docs/'+name).bytes()
    expect(Buffer.from(data,'base64').equals(bytes)).toBe(true)
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha256)
  }
  expect(get('challenge').entries).toHaveLength(1)
  expect(get('challenge').entries[0].input).toBe(280245)
  expect(get('challenge').entries[0].started).toBe('2026-12-13T12:45:43.159Z')
  expect(get('atlas').entries[0].input).toBe(3815474)
  expect(get('library').model).toBeNull()
  expect(get('patent-claims').entries).toHaveLength(23)
  expect(get('deadline').entries[0].started).not.toBe(get('deadline').entries[3].started)
})

test('the 22 paired shortlists really cover all eleven papers and replay the pilot input',async()=>{
  const {trialStudies}=await import('./paper-study.mjs')
  const {expandShortlist}=await import('./trial-groups.mjs')
  const {challenge:c}=trialStudies()
  const data=await Bun.file(import.meta.dir+'/docs/comparison-runs.json').json()
  const choose=p=>expandShortlist(c,p.start,p.expand,p.mode,p.k).selected
  expect(c.distinct*(c.distinct-1)/2).toBe(2147628)
  expect(c.pairs).toHaveLength(22)
  const fourth=c.goals.find(g=>g.slot===4)
  const unions=c.pairs.map(({a,b,size})=>{
    const lists=[choose(a),choose(b)]
    const union=new Set([...lists[0],...lists[1]])
    expect(union.size).toBe(size)
    expect(c.goals.flatMap(g=>g.ids).every(id=>union.has(id))).toBe(true)
    expect(lists.map(l=>fourth.ids.filter(id=>l.has(id)).length).sort()).toEqual([1,2])
    return [...union].sort((i,j)=>i-j)
  })
  expect(unions[0].length).toBe(214)
  expect(unions[0]).toEqual(data.lock.plans.pilot)
})

test('the comparison counts auxiliary calls and checks registrations against the full index',async()=>{
  const {comparisonStudy,contextStudy}=await import('./context-study.mjs')
  const {rows,eligible,weights,coverage,blend}=comparisonStudy()
  const alternatives=coverage.filter(r=>!['all','pilot'].includes(r.name))
  expect(alternatives).toHaveLength(8)
  expect(alternatives.every(r=>r.counts.every((n,i)=>n<[5,3,3][i]))).toBe(true)
  expect(blend).toEqual(Array(2).fill({slots:5,exact:4,mixed:1}))
  const row=name=>rows.find(r=>r.name===name)
  const exact=name=>row(name).result.picks.filter(p=>p.status==='exact').map(p=>p.members[0].code)
  expect(eligible).toBe(16)
  expect(weights.length).toBe(1201)
  expect(exact('all')).toHaveLength(3)
  expect(exact('pilot').sort()).toEqual(exact('all').slice(1).sort())
  expect(new Set([...exact('all'),...exact('hops')]).size).toBe(5)
  expect(row('pilot').input).toBe(56080)
  const pilot=row('pilot').result
  expect(pilot.byPaper.picks.filter(p=>p.status==='exact').map(p=>p.members[0].code).sort())
    .toEqual([...exact('all'),'NCT02642419'].sort())
  expect(pilot.errors.map(e=>e.paper.pmid)).toEqual(['35807913','35704345','33454584'])
  expect(pilot.exact).toBe(2)
  expect(pilot.byPaper.exact).toBe(4)
  expect(row('adaptive').input).toBe(49417)
  expect(row('reduce').input).toBe(285408)
  expect(row('reduce').steps.map(s=>s.status)).toEqual(['answered','answered','answered','length','answered'])
  const large=contextStudy()
  const full=large.rows.find(r=>r.name==='full')
  expect([large.size,large.eligible,full.input,full.result.available]).toEqual([11822,81,3137537,81])
  expect(full.result.rejected[0].issue).toBe('single')
  const reverse=large.rows.find(r=>r.name==='reverse')
  expect([reverse.count,reverse.input,reverse.result.available]).toEqual([full.count,full.input,81])
  expect([full.result.exact,reverse.result.exact]).toEqual([0,0])
  expect([full.result.mixed,reverse.result.mixed]).toEqual([1,1])
  expect(row('dense').steps[0].interrupted.digest).toHaveLength(64)
  expect(row('dense').result.exact).toBe(1)
  expect(row('combined').steps[0].interrupted.digest).toHaveLength(64)
  expect(row('combined').count).toBe(201)
  expect(exact('combined')).toEqual(exact('dense'))
  expect(row('combined').result.mixed).toBe(4)
  expect(large.rows.find(r=>r.name==='rare').result.available).toBe(0)
  for(const {result:r} of [...rows,...large.rows]){
    if(!r)continue
    expect(r.exact+r.partial+r.empty+r.mixed+r.excluded).toBe(5)
    expect(r.exact).toBeLessThanOrEqual(r.available)
  }
})

test('saved decisions must use known values and align with the saved findings',async()=>{
  const a=await Bun.file(import.meta.dir+'/docs/working-archive.json').json()
  a.history.at(-1).decisions=['hold']
  expect(restoreArchive(a).history.at(-1).decisions).toEqual(['hold'])
  for(const decisions of [[],['bogus'],['hold','hold'],'hold']){
    a.history.at(-1).decisions=decisions
    expect(()=>restoreArchive(a)).toThrow()
  }
})
