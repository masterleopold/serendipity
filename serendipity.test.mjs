import { test, expect } from 'bun:test'
import { discover } from './serendipity.mjs'
const notes = [
  { path: 'a', text: 'one\ntwo' },
  { path: 'b', text: 'three' },
]
const entry = { path: 'a', quote: 'two' }
const result = {
  support: [entry, { path: 'b', quote: 'three' }],
  against: [],
  assessment: 'uncertain',
  experiment: 'test',
}
test('every independent check receives the original corpus including line breaks', async () => {
  const calls = []
  const output = await discover(notes, 2, (task, data) => {
    calls.push(JSON.parse(data))
    return calls.length === 1 ? { ideas: ['A', 'B', 'C'] } : result
  })
  expect(calls).toEqual([notes, notes, notes])
  expect(output).toContain('a:2')
})
test('rejects fabricated counterevidence', async () => {
  const replies = [
    { ideas: ['A'] },
    { ...result, against: [{ path: 'a', quote: 'invented' }] },
  ]
  await expect(discover(notes, 1, () => replies.shift())).rejects.toThrow(
    'Unverified',
  )
})
test('duplicate citations cannot establish a connection', async () => {
  const replies = [{ ideas: ['A'] }, { ...result, support: [entry, entry] }]
  expect(await discover(notes, 1, () => replies.shift())).toStartWith(
    'No hypotheses',
  )
})
import { render } from './report.mjs'
test('the offline report escapes untrusted text and preserves counterevidence', () => {
  const html = render(
    '<script>bad()</script>\n  − note:1  “<img>”\nAssessment · limits\nTest · try',
    2,
  )
  expect(html).not.toContain('<script>')
  expect(html).toContain('&lt;img&gt;')
  expect(html).toContain('class="against"')
  expect(html).toContain('<p>limits</p>')
  expect(html).toContain('<p>try</p>')
  expect(html).not.toContain('${')
  for (const [, name] of html.matchAll(/var\((--[\w-]+)\)/g))
    expect(html).toContain(name + ':')
})
import { checkExcerpt } from './scoring.mjs'
test('a real quotation omitted from the selected chunk receives no credit', () => {
  const e = { id: 3, quote: 'This sentence was not retrieved.' }
  const corpus = [{ id: 3, text: 'intro\n' + e.quote }]
  expect(checkExcerpt(e, corpus, [{ id: 3, text: 'intro' }]).line).toBe(0)
  expect(checkExcerpt(e, corpus, corpus).line).toBe(2)
  expect(checkExcerpt({ ...e, quote: 'intro' }, corpus, corpus).line).toBe(0)
})
test('business lens asks for rival explanations and English labels preserve original quotes', async () => {
  const prompts = []
  const output = await discover(
    notes,
    1,
    (task) => {
      prompts.push(task)
      return prompts.length === 1 ? { ideas: ['A'] } : result
    },
    'business',
  )
  expect(prompts[0]).toContain('business decision')
  expect(prompts[1]).toContain('rival explanation')
  expect(prompts[1]).toContain('Put explicit restrictions')
  const html = render(output, 2)
  expect(html).toContain('lang="en"')
  expect(html).toContain('Evidence and assessment')
  expect(html).toContain('How to test it')
  expect(html).toContain('“two”')
})

import { analyze, fto, recoveryStore } from './app.mjs'
for (const lens of ['business', 'drug', 'patent']) {
  test(
    lens + ' example validates citations offline and exports a labeled report',
    async () => {
      const data = await analyze({ lens, demo: true })
      expect(data.html).toContain('SCRIPTED EXAMPLE')
      expect(data.report).toContain('  − ')
      expect(data.report.match(/  \+ /g)).toHaveLength(2)
    },
  )
}
test('missing documents and invalid lenses fail locally', async () => {
  await expect(analyze({ lens: 'unknown', notes: [] })).rejects.toThrow()
  await expect(analyze({ lens: 'patent', notes: [] })).rejects.toThrow()
})
test('Parallax requires confirmation and routes checks to the free status tool', async () => {
  const vars = ['PARALLAX_CUSTOMER_ID', 'PARALLAX_BUYER_TOKEN']
  const original = vars.map((k) => process.env[k])
  try {
    for (const k of vars) process.env[k] = 'fixture'
    const calls = []
    const stub = async (url, init) => {
      calls.push(JSON.parse(init.body).params.name)
      return Response.json({
        result: { content: [{ text: JSON.stringify({ runId: 'fixture' }) }] },
      })
    }
    const body = {
      title: 'Test',
      inventionText: 'a'.repeat(60),
      requestId: 'example',
    }
    await expect(fto(body, stub)).rejects.toThrow()
    const result = await fto({ ...body, confirm: true }, stub)
    await fto(result, stub)
    expect(calls).toEqual(['start_fto_analysis', 'get_fto_analysis'])
  } finally {
    vars.forEach((k, i) => {
      if (original[i] === undefined) delete process.env[k]
      else process.env[k] = original[i]
    })
  }
})
test('plain-text Meter declines are shown without disclosing billing identifiers', async () => {
  const vars = ['PARALLAX_CUSTOMER_ID', 'PARALLAX_BUYER_TOKEN']
  const original = vars.map((k) => process.env[k])
  try {
    for (const k of vars) process.env[k] = 'fixture'
    await expect(
      fto({ runId: 'fixture' }, async () =>
        Response.json({
          result: {
            isError: true,
            content: [
              {
                text: 'Meter Public API request failed: 402 /api/v1/meter/authorize',
              },
            ],
          },
        }),
      ),
    ).rejects.toThrow('Meter declined authorization')
  } finally {
    vars.forEach((k, i) => {
      if (original[i] === undefined) delete process.env[k]
      else process.env[k] = original[i]
    })
  }
})

test('Parallax distinguishes postpaid exposure from a prepaid shortfall', async () => {
  const vars = ['PARALLAX_CUSTOMER_ID', 'PARALLAX_BUYER_TOKEN']
  const previous = vars.map((k) => process.env[k])
  try {
    for (const k of vars) process.env[k] = 'fixture'
    const failed = (meta) =>
      fto({ runId: 'fixture' }, async () =>
        Response.json({
          result: { isError: true, content: [{ text: '402' }], _meta: meta },
        }),
      )
    await expect(
      failed({
        creditLimitExceeded: {
          error: 'credit_limit_exceeded',
          requiredCredits: 5000,
          exposureCredits: 0,
          limitCredits: 500,
        },
      }),
    ).rejects.toThrow('Postpaid limit reached')
    await expect(
      failed({ paymentRequired: { error: 'payment_required' } }),
    ).rejects.toThrow('Insufficient prepaid credits')
  } finally {
    vars.forEach((k, i) => {
      if (previous[i] === undefined) delete process.env[k]
      else process.env[k] = previous[i]
    })
  }
})

import { batches, verifyExcerpts, maxBytes } from './vault.mjs'
test('the one GB boundary is enforced before any file reads', async () => {
  const file = { size: maxBytes }
  await expect(
    batches(
      [{ file }, { file: { size: 1 } }],
      new AbortController().signal,
    ).next(),
  ).rejects.toThrow('1 GB')
})
test('browsers read files for batches at no more than 300 parts per second', async () => {
  globalThis.WorkerGlobalScope = class {}
  try {
    const items = Array.from({ length: 61 }, (_, i) => ({
      path: i + '.md',
      file: new Blob(['note ' + i]),
    }))
    const started = performance.now()
    let notes = 0
    for await (const batch of batches(items, new AbortController().signal))
      notes += batch.length
    expect(notes).toBe(61)
    // 61 reads need 60 gaps of 3.3 ms.
    expect(performance.now() - started).toBeGreaterThanOrEqual(195)
  } finally {
    delete globalThis.WorkerGlobalScope
  }
})
test('a split note retains Unicode, byte limits and original line numbers', async () => {
  const text = '日本語🙂\n'.repeat(500) + 'Last sentence in this file.'
  const items = [
    { path: 'a.md', file: new Blob([text]) },
    { path: 'b.md', file: new Blob(['Additional unrelated notes.']) },
  ]
  const chunks = []
  for await (const batch of batches(items, new AbortController().signal, 600)) {
    expect(Buffer.byteLength(JSON.stringify(batch))).toBeLessThanOrEqual(600)
    chunks.push(...batch)
  }
  const parts = chunks.filter((n) => n.path === 'a.md')
  expect(parts.map((n) => n.text).join('')).toBe(text)
  const last = parts.at(-1)
  expect(
    verifyExcerpts([last], [{ index: 0, quote: 'sentence in this file.' }])[0]
      .line,
  ).toBe(501)
  expect(
    verifyExcerpts([last], [{ index: 0, quote: 'Unfounded claim.' }]),
  ).toEqual([])
})
test('multiple excerpts from one source cannot meet the two-source rule', async () => {
  const n = [
    { path: 'a', line: 17, text: 'one' },
    { path: 'a', line: 90, text: 'two' },
  ]
  const replies = [
    { ideas: ['idea'] },
    {
      ...result,
      support: [
        { path: 'a', quote: 'one' },
        { path: 'a', quote: 'two' },
      ],
    },
  ]
  expect(await discover(n, 1, () => replies.shift())).toStartWith(
    'No hypotheses',
  )
})

import { combine, leads, estimateRun, size } from './vault.mjs'

test('cross-batch leads exclude the current batch and preserve source quotes', () => {
  const groups = [[notes[0], notes[1]], [notes[1]]]
  expect(leads(groups, 0)).toEqual(['three'])
  expect(combine(groups)).toEqual({ notes, omitted: 0 })
  expect(combine(groups, size([notes[0]]) + 1)).toEqual({
    notes: [notes[0]],
    omitted: 1,
  })
})

test('estimates account for both passes, partial reuse and final verification', () => {
  const settings = {
    inputs: [{ tokens: 1000, cached: true }, { tokens: 2000 }],
    passes: 2,
    count: 5,
    rates: { input: 1, output: 3, outputTokens: 1000 },
    seconds: 90,
  }
  const plan = estimateRun(settings)
  expect(plan.calls).toBe(9)
  expect(plan.minutes).toBe(14)
  expect(plan.cost).toBe((plan.tokens + 27000) / 1e6)
  expect(
    estimateRun({
      ...settings,
      complete: true,
      inputs: settings.inputs.map((n) => ({
        ...n,
        cached: true,
        revisited: true,
      })),
    }).cost,
  ).toBe(0)
})

test('a bad opposing citation is dropped and its assessment withheld', async () => {
  const rejected = []
  const replies = [
    { ideas: ['invalid idea', 'valid idea'] },
    { ...result, against: [{ path: 'a', quote: 'not in file' }] },
    result,
  ]
  const report = await discover(
    notes,
    2,
    () => replies.shift(),
    'business',
    rejected,
  )
  expect(report).toContain('valid idea')
  expect(report).toContain('invalid idea')
  expect(report).toContain('Opposition 1 · Unverified quotation')
  expect(report).not.toContain('not in file')
  expect(rejected).toEqual([])
})
test('a review that ran out of output is marked unverified and the next review continues', async () => {
  const rejected = []
  const unverified = []
  const replies = [
    { ideas: ['long idea', 'valid idea'] },
    { lengthStop: true },
    result,
  ]
  const report = await discover(notes, 2, () => replies.shift(), 'business', rejected, [], [], unverified)
  expect(report).toContain('valid idea')
  expect(rejected).toEqual(['Review stopped at the output limit'])
  expect(unverified.map((u) => [u.idea, u.reason])).toEqual([['long idea', 'Review stopped at the output limit']])
})
test('decomposed file names resolve to the original path without accepting paraphrases', async () => {
  const source = [{ path: 'e\u0301', text: 'one\r\ntwo' }, notes[1]]
  const replies = [
    { ideas: ['idea'] },
    { ...result, support: [{ path: 'é', quote: 'two' }, result.support[1]] },
  ]
  expect(await discover(source, 1, () => replies.shift())).toContain(
    'e\u0301:2',
  )
})

import {
  createPool,
  complete,
  payload,
  parseReply,
  outputBudget,
} from './subq.mjs'
import { processBatches, resendable } from './vault.mjs'

test('a failed call is resent only when the server or connection failed', () => {
  const err = (message, extra = {}) => Object.assign(new Error(message), extra)
  for (const e of [
    err('SubQ HTTP 500. Review your settings and resume from saved progress.', { status: 400 }),
    err('Connection interrupted. Submission status unknown. Resume from the last checkpoint.', { status: 400 }),
    err('Savant returned an incomplete answer.', { status: 400 }),
    err('Invalid JSON from Savant. Retry from saved progress.', { status: 400 }),
    err('SubQ HTTP 429. Still rate-limited after four retries. Wait at least one minute and resume.'),
    err('Timed out waiting for capacity. This attempt was not sent.'),
  ]) expect([e.message, resendable(e)]).toEqual([e.message, true])
  for (const e of [
    err('Savant ran out of output or context space.', { lengthStop: { limit: 32768, output: 32768 } }),
    err('Response deadline reached', { status: 504 }),
    err('Timed out. Submission status unknown. A submitted call may still be billed.'),
    err('Request too large. Select fewer files.', { status: 413 }),
    err('Remove the API key from the submitted text. Nothing was sent.', { status: 400 }),
    err('Estimated context too large. Choose Conservative context or fewer files.', { status: 400 }),
    err('SubQ HTTP 401. Review your settings and resume from saved progress.', { status: 400 }),
    err('Savant declined this request. Review the source selection.', { status: 400 }),
    err('Sources changed. Reopen the folder.'),
  ]) expect([e.message, resendable(e)]).toEqual([e.message, false])
})

test('in-flight reservations survive the minute reset, then reconcile against actual usage', () => {
  let now = 120000
  const gate = createPool(':memory:', () => now)
  try {
    const a = gate.take(2400000)
    expect(gate.take(2200000).wait).toBeGreaterThan(0)
    now += 60000
    expect(gate.snapshot().used.input).toBe(0)
    expect(gate.take(2200000).wait).toBeGreaterThan(0)
    gate.finish(a.id, 2400000, {
      prompt_tokens: 1900000,
      completion_tokens: 8000,
    })
    const b = gate.take(2200000)
    expect(b.id).toBeDefined()
    expect(gate.snapshot().used.output).toBe(outputBudget)
    gate.finish(b.id, 2200000, {
      prompt_tokens: 2100000,
      completion_tokens: 9000,
    })
    expect(gate.snapshot().used.total).toBe(2109000)
    expect(gate.snapshot().used.active).toBe(0)
  } finally {
    gate.close()
  }
})
test('429 retries are bounded and a refused request releases reservations', async () => {
  let now = 120000,
    attempts = 0
  const gate = createPool(':memory:', () => now)
  try {
    const answer = await complete({
      key: 'fake',
      signal: new AbortController().signal,
      body: payload('plan', 'text', 'plan'),
      gate,
      delay: async (ms) => {
        now += ms
      },
      send: async () =>
        ++attempts < 3
          ? Response.json(
              { error: { code: 'rate_limit_exceeded' } },
              { status: 429 },
            )
          : Response.json({
              choices: [{ message: { content: '{"ideas":[]}' } }],
              usage: { prompt_tokens: 100, completion_tokens: 4 },
            }),
    })
    expect(answer.ideas).toEqual([])
    expect(attempts).toBe(3)
    expect(gate.snapshot().used.total).toBe(104)
    expect(gate.snapshot().used.active).toBe(0)
  } finally {
    gate.close()
  }
})
test('all Savant stages use strict JSON and handle missing content, refusals and length stops', () => {
  for (const stage of [
    'extract',
    'revisit',
    'review',
    'businessReview',
    'businessIds',
    'plan',
  ]) {
    const body = payload('task', 'text', stage, 'session')
    expect(body.response_format.json_schema.strict).toBe(true)
    expect(body.response_format.json_schema.schema.additionalProperties).toBe(
      false,
    )
    expect(body.prompt_cache_key).toBe('session')
  }
  expect(() =>
    parseReply({
      choices: [{ message: { content: null }, finish_reason: 'length' }],
    }),
  ).toThrow('context')
  expect(() =>
    parseReply({ choices: [{ message: { refusal: 'decline' } }] }),
  ).toThrow('declined')
  expect(() => parseReply({ choices: [] })).toThrow('no answer')
})
test('parallel work drains outstanding checkpoints and stops scheduling after a failure', async () => {
  let active = 0,
    peak = 0
  const saved = []
  await expect(
    processBatches([1, 2, 3, 4], 2, async (n) => {
      peak = Math.max(peak, ++active)
      await Bun.sleep(n === 2 ? 1 : 20)
      active--
      if (n === 2) throw Error('interrupted')
      saved.push(n)
    }),
  ).rejects.toThrow('interrupted')
  expect(saved).toEqual([1])
  expect(peak).toBe(2)
  expect(active).toBe(0)
})

test('local checks distinguish stale files, malformed UTF-8 and possible credentials before submission', async () => {
  const issues = new Map()
  const files = [
    {
      path: 'changed.md',
      file: {
        size: 5,
        slice() {
          throw Error('NotReadableError')
        },
      },
    },
    { path: 'encoding.md', file: new Blob([new Uint8Array([255])]) },
    { path: 'secret.md', file: new Blob(['password=example']) },
    { path: 'ok.md', file: new Blob(['結合']) },
  ]
  const found = []
  for await (const group of batches(
    files,
    new AbortController().signal,
    600,
    issues,
  ))
    found.push(...group)
  expect([...issues.values()]).toEqual([
    'Cannot read file. Reopen the folder to refresh access',
    'Invalid UTF-8',
    'Possible credential',
  ])
  expect(found.map((n) => n.path)).toEqual(['ok.md'])
})

test('two passes replay checked Japanese text after source access expires', async () => {
  const { checkedBatches } = await import('./vault.mjs')
  const signal = new AbortController().signal
  const items = ['結合', '原文'].map((path) => ({
    path,
    file: new Blob([path]),
  }))
  const snapshots = []
  for await (const batch of batches(items, signal))
    snapshots.push(new Blob([JSON.stringify(batch)]))
  items.length = 0
  for (let i = 0; i < 2; i++) {
    const got = []
    for await (const batch of checkedBatches(snapshots, signal))
      got.push(...batch)
    expect(got.map((n) => n.text)).toEqual(['結合', '原文'])
  }
})

test('local progress counts checked files across batches including blank notes', async () => {
  const items = ['a'.repeat(450), '', '結合'].map((text, i) => ({
    file: new Blob([text]),
    path: String(i),
  }))
  const progress = []
  const source = batches(
    items,
    new AbortController().signal,
    300,
    new Map(),
    (done, total) => progress.push([done, total]),
  )
  const groups = []
  for await (const group of source) groups.push(group)
  expect(groups.length).toBeGreaterThan(1)
  expect(progress).toEqual([
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 3],
  ])
})

test('a located prior statement limits originality and headings cannot earn strong evidence', async () => {
  const profiles = []
  const answers = [
    { ideas: ['A'] },
    {
      ...result,
      prior: [entry],
      title: 'Decision',
      originality: 'High',
      impact: 'Medium',
      feasibility: 'High',
      evidence: 'High',
      support: result.support.map((r) => ({
        ...r,
        kind: 'index',
        concept: 'Pricing',
      })),
    },
  ]
  await discover(notes, 1, () => answers.shift(), 'business', [], profiles)
  expect(profiles[0].originality).toBe('Low')
  expect(profiles[0].prior[0]).toContain('a:2')
  expect(profiles[0].evidence).toBe('Low')
  expect(profiles[0].concepts).toEqual(['Pricing', 'Pricing'])
})
test('unverified prior statements cannot appear in a comparison', async () => {
  const profiles = [],
    rejected = []
  const answers = [
    { ideas: ['A'] },
    { ...result, prior: [{ path: 'a', quote: 'absent' }] },
  ]
  await discover(
    notes,
    1,
    () => answers.shift(),
    'business',
    rejected,
    profiles,
  )
  expect(profiles[0].prior).toBeUndefined()
  expect(profiles[0].originality).toBe('Unknown')
  expect(profiles[0].sourceNote).toContain('Prior 1')
  expect(rejected).toEqual([])
})
test('interactive export keeps source markup inside the JSON payload', async () => {
  const { offlineExplorer } = await import('./vault.mjs')
  const html = await offlineExplorer('', '<img>', '</script><img>', [
    { title: '</script><img>' },
  ])
  expect(html).not.toContain('<img>')
  expect(html).toContain("script-src 'sha256-")
})

import { coverageSummary, emptyBatchRows, batchRanges } from './vault.mjs'

test('resume ranges preserve gaps when parallel batches finish out of order', () => {
  expect(batchRanges([])).toBe('none')
  expect(batchRanges(new Set([15, 11, 13, 14, 12, 9, 8, 1]))).toBe(
    '1, 8–9, 11–15',
  )
  expect(batchRanges([10, 16, 17, 18, 18])).toBe('10, 16–18')
})

test('resume distinguishes recovered batches from empty steps in both passes', () => {
  const inputs = [
    {},
    { emptyExtraction: true, recovered: true },
    { emptyExtraction: true, emptyReview: true },
  ]
  expect(emptyBatchRows([{}], 2, false)).toEqual([])
  const rows = emptyBatchRows(inputs, 2, false)
  expect(rows.slice(0, 3)).toEqual([
    'No verified excerpts in first pass · 2, 3',
    'No verified excerpts in second pass · 3',
    'Recovered in second pass · 2',
  ])
  expect(rows[3]).toContain(
    '0 retry calls. Enabling retry would request up to 3 retries',
  )
  expect(emptyBatchRows(inputs, 2, true).at(-1)).toContain(
    'include up to 3 retries',
  )
  expect(emptyBatchRows(inputs, 1, true).at(-1)).toContain(
    'include up to 2 retries',
  )
})
test('wrong excerpt indices recover only a unique exact passage with original line numbers', () => {
  const a = {
    path: 'a',
    line: 30,
    text: 'Header\nThis is a specific observation.',
  }
  const b = { path: 'b', line: 1, text: 'Another specific observation.' }
  const refs = [{ index: 1, quote: 'This is a specific observation.' }]
  expect(verifyExcerpts([a, b], refs)).toEqual([
    { path: 'a', line: 31, text: refs[0].quote },
  ])
  expect(verifyExcerpts([a, b, { ...a, path: 'c' }], refs)).toEqual([])
  expect(verifyExcerpts([a], [])).toEqual([])
  expect(() => verifyExcerpts([a], undefined)).toThrow('Invalid extraction')
})
test('empty batch eight does not block cross-batch review or create evidence', () => {
  const groups = Array.from({ length: 38 }, (_, i) =>
    i === 7 ? [] : [{ path: String(i), line: 1, text: 'Source ' + i }],
  )
  expect(leads(groups, 0)).toHaveLength(36)
  expect(leads(groups, 7)).toHaveLength(37)
  expect(combine(groups).notes).toHaveLength(37)
  expect(coverageSummary(groups, [])).toContain('no evidence')
  expect(
    coverageSummary(
      groups,
      groups.map((g, i) => (i === 7 ? [notes[0]] : g)),
    ),
  ).toContain('second pass for batches 8')
  expect(leads([[], []], 0)).toEqual([])
})

test('a bare 429 waits a full minute and stops after four retries with a shared cooldown', async () => {
  let now = 1,
    attempts = 0
  const gate = createPool(':memory:', () => now)
  try {
    await expect(
      complete({
        gate,
        signal: new AbortController().signal,
        key: 'fake',
        body: payload('task', 'text', 'plan'),
        delay: async (ms) => {
          now += ms
        },
        send: async () => {
          attempts++
          return new Response('', { status: 429 })
        },
      }),
    ).rejects.toThrow('after four retries')
    expect(attempts).toBe(5)
    expect(now).toBeGreaterThan(240000)
    expect(gate.take(500).wait).toBe(60000)
    expect(gate.snapshot().used.active).toBe(0)
  } finally {
    gate.close()
  }
})

test('monitor separates minute usage from active reservations without exposing identifiers', () => {
  let now = 59000
  const gate = createPool(':memory:', () => now)
  try {
    const { id } = gate.take(3200000)
    expect(gate.take(2000000).reason).toBe('inflight')
    now += 2000
    const view = gate.snapshot()
    expect(view.used.input).toBe(0)
    expect(view.reservations).toEqual([{ age: 2000, input: 3200000 }])
    expect(JSON.stringify(view)).not.toContain(id)
    gate.finish(id, 3200000)
    expect(gate.snapshot().reservations).toHaveLength(0)
  } finally {
    gate.close()
  }
})
test('queued calls report waiting, running and retry states without revealing the prompt', async () => {
  let now = 1000
  const gate = createPool(':memory:', () => now)
  const events = []
  let calls = 0
  try {
    const first = gate.take(3000000)
    gate.finish(first.id, 3000000)
    const next = gate.take(1499500)
    gate.finish(next.id, 1499500)
    await complete({
      key: 'fake',
      body: payload('task', 'content', 'plan'),
      signal: new AbortController().signal,
      gate,
      onState: (state, attempt) => {
        if (events.at(-1) !== state + attempt) events.push(state + attempt)
      },
      delay: async (ms) => {
        now += ms
      },
      send: async () =>
        ++calls === 1
          ? new Response('', { status: 429 })
          : Response.json({
              choices: [{ message: { content: '{"ideas":[]}' } }],
            }),
    })
    expect(events).toEqual(['minute0', 'running0', 'cooldown1', 'running1'])
  } finally {
    gate.close()
  }
})

test('language variants alone cannot corroborate a business claim and exclusions retain candidate numbers', async () => {
  const inputs = notes.map((n, i) => ({
    ...n,
    path: 'Resume/' + (i ? 'en' : 'ja') + '/same.md',
  }))
  const responses = [
    { ideas: ['A', 'B'] },
    {
      ...result,
      support: inputs.map((n) => ({
        path: n.path,
        quote: n.text.split('\n')[0],
      })),
    },
    { ...result, support: [{ path: 'x', quote: '' }] },
  ]
  const details = []
  await discover(
    inputs,
    2,
    () => responses.shift(),
    'business',
    [],
    [],
    details,
  )
  expect(details).toEqual([
    'Candidate 1 · Only language variants of one source',
    'Candidate 2 · Support 1 · Empty quotation · Fewer than two distinct supporting sources',
  ])
})

test('a passage cited on both sides appears once with a warning', async () => {
  const replies = [
    { ideas: ['A'] },
    { ...result, against: [entry, { path: 'a', quote: 'one' }] },
  ]
  const output = await discover(notes, 1, () => replies.shift(), 'business')
  expect(output).toContain('also cited against')
  expect(output).not.toContain('− a:2')
  expect(output).toContain('− a:1')
})

test('saved explorers retain profiles and remove repeated opposing passages once', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const report = 'A\n  + x:1  “abc”\n  − x:1  “abc”\n  − x:2  “def”'
  const profiles = [
    { title: '<img>', rationale: 'Impact is Medium because it is local.' },
  ]
  const parsed = readExplorer(
    await offlineExplorer('', 'A & B', report, profiles),
  )
  expect(parsed.caption).toBe('A & B')
  expect(parsed.profiles).toEqual(profiles)
  expect(parsed.report).not.toContain('− x:1')
  expect(parsed.report).toContain('− x:2')
  expect(parsed.report).toContain('shown once')
  expect(
    readExplorer(
      await offlineExplorer('', parsed.caption, parsed.report, profiles),
    ),
  ).toEqual(parsed)
  expect(() => readExplorer('<html>static</html>')).toThrow()
  expect(() =>
    readExplorer(
      '<script id="payload" type="application/json">["test",[null]]</script>',
    ),
  ).toThrow()
})

test('a timed out response releases capacity without resubmitting', async () => {
  let submitted = 0
  let released = 0
  await expect(
    complete({
      key: 'fake',
      body: payload('task', 'content', 'plan'),
      signal: new AbortController().signal,
      gate: { take: () => ({ id: 'slot' }), finish: () => released++ },
      retryTransient: true,
      send: async () => {
        submitted++
        throw new DOMException('timeout', 'TimeoutError')
      },
    }),
  ).rejects.toThrow('No automatic resend')
  expect(submitted).toBe(1)
  expect(released).toBe(1)
})

test('cancellation while waiting for a response remains a cancellation', async () => {
  const controller = new AbortController()
  await expect(
    complete({
      key: 'fake',
      body: payload('task', 'content', 'plan'),
      signal: controller.signal,
      gate: { take: () => ({ id: 'slot' }), finish: () => {} },
      send: async (_, init) => {
        controller.abort(new Error('user cancelled'))
        init.signal.throwIfAborted()
      },
    }),
  ).rejects.toThrow('user cancelled')
})

test('portable extractions require matching batches, paths, lines and original text', async () => {
  const { validateExtractions } = await import('./vault.mjs')
  const excerpt = { path: 'note.md', text: 'a verified excerpt', line: 4 }
  const snapshots = [
    new Blob([
      JSON.stringify([{ ...excerpt, line: 3, text: 'intro\n' + excerpt.text }]),
    ]),
    new Blob(['[]']),
  ]
  const check = (items, key = 'matching') =>
    validateExtractions(
      {
        format: 'serendipity-extractions-v1',
        collection: key,
        batches: [items, null],
      },
      'matching',
      snapshots,
      new AbortController().signal,
    )
  expect(await check([{ ...excerpt, extra: 'ignored' }])).toEqual([
    [0, [excerpt]],
  ])
  await expect(check([excerpt], 'changed')).rejects.toThrow('same field')
  for (const patch of [
    { path: 'other' },
    { line: 3 },
    { text: 'unverified quote' },
  ])
    await expect(check([{ ...excerpt, ...patch }])).rejects.toThrow('batch 1')
  await expect(check([])).rejects.toThrow('Invalid checkpoint')
})

test('second-pass imports require the same leads and verified local quotes', async () => {
  const { validateRevisits } = await import('./vault.mjs')
  const item = { path: 'a.md', line: 1, text: 'Original excerpt' }
  const snapshots = [new Blob([JSON.stringify([item])]), new Blob(['[]'])]
  const bundle = { format: 'serendipity-extractions-v1', collection: 'same' }
  const key = JSON.stringify(['cross', 'a', ['other lead']])
  const check = (groups, revisits) =>
    validateRevisits(
      { ...bundle, revisits },
      'same',
      snapshots,
      new AbortController().signal,
      groups,
      ['a', 'b'],
      JSON.stringify,
    )
  const checks = [{ key, items: [item] }, null]
  const groups = [[item], [{ text: 'other lead' }]]
  expect(await check(groups, checks)).toEqual({
    matches: [[key, [item]]],
    skipped: 0,
  })
  expect(await check(groups, undefined)).toEqual({ matches: [], skipped: 0 })
  for (const changed of [
    [],
    [[item], undefined],
    [[item], [{ text: 'different lead' }]],
  ])
    expect(await check(changed, checks)).toEqual({ matches: [], skipped: 1 })
  await expect(
    check(groups, [{ key, items: [{ ...item, line: 9 }] }, null]),
  ).rejects.toThrow('batch 1')
})

test('live settings accept up to 200 hypotheses and reject larger counts', async () => {
  for (const count of [8, 10, 20, 50, 100, 200]) {
    const ideas = Array.from({ length: count }, (_, i) => 'Idea ' + (i + 1))
    let calls = 0
    const report = await discover(notes, count, () =>
      ++calls === 1 ? { ideas } : result,
    )
    expect(calls).toBe(count + 1)
    expect(report).toContain('Idea ' + count)
    await expect(
      analyze({ lens: 'business', count, notes: [] }),
    ).rejects.toThrow('Choose at least two')
  }
  await expect(analyze({ lens: 'business', count: 201, notes })).rejects.toThrow(
    'Invalid analysis settings',
  )
})

import { comparisonCsv } from './vault.mjs'

test('comparison CSV preserves Unicode, quotes, commas and embedded line breaks', () => {
  expect(
    comparisonCsv([
      ['Hypothesis', '10 · 東京, "A"'],
      ['Test', 'a\nb'],
    ]),
  ).toBe('\uFEFF"Hypothesis","10 · 東京, ""A"""\r\n"Test","a\nb"\r\n')
})
test('comparison CSV treats formula-like source text as literals', () => {
  for (const value of ['=1+1', ' +2', '-3', '\t@name', '\n＝1', '\u200b=1']) {
    expect(comparisonCsv([[value]])).toBe('\uFEFF"\'' + value + '"\r\n')
  }
})

import { comparisonPassages, citationLabel, passageIndex } from './vault.mjs'

test('only exact passages in other selected hypotheses are marked as shared', () => {
  const ref = {
    sign: '+',
    kind: 'index',
    quote: 'Original title',
    path: 'book.md',
    num: '12',
  }
  const a = { index: 2, lines: [], citations: [ref, ref] }
  const b = { index: 9, lines: [], citations: [{ ...ref, sign: '−' }] }
  const c = {
    index: 3,
    lines: [],
    citations: [
      { ...ref, num: '13' },
      { ...ref, path: 'other.md' },
      { ...ref, quote: 'Other title' },
    ],
  }
  const show = comparisonPassages([b, c, a])
  expect(show(a, '+')).toContain(
    'Index or heading · “Original title” · book.md:12 · Also cited in 10',
  )
  expect(show(b, '−')).toContain('Also cited in 03')
  expect(show(a, '+', true)).toContain('目次または見出し · “Original title” · book.md:12 · 他の引用先 10（反証）')
  expect(show(b, '−', true)).toContain('他の引用先 03（裏付け）')
  expect(show(a, '−', true)).toBe('反証の引用なし')
  expect(show(c, '+')).not.toContain('Also cited')
  expect(comparisonPassages([a, c])(a, '+')).not.toContain('Also cited')
  expect(citationLabel({ ...ref, kind: 'indirect' })).toBe('Indirect evidence')
  expect(citationLabel({ ...ref, kind: 'constructor' })).toBe(
    'Supporting reference',
  )
})
test('a passage used on both sides retains its warning instead of a missing evidence message', () => {
  const card = {
    index: 0,
    lines: [
      '  A supporting passage was also cited against this claim. It is shown once.',
    ],
    citations: [],
  }
  expect(comparisonPassages([card])(card, '−')).toBe(card.lines[0].trim())
})

test('passage counts distinguish same-role reuse from opposing roles across favorites', () => {
  const ref = { path: 'book.md', num: '12', quote: 'Passage', sign: '+' }
  const other = { ...ref, num: '13' }
  const a = { index: 0, lines: [], citations: [ref, ref, other] }
  const b = { index: 2, lines: [], citations: [ref, { ...other, sign: '−' }] }
  const c = { index: 7, lines: [], citations: [ref] }
  const index = passageIndex([a, b, c])
  expect(index.counts(a)).toEqual({ total: 2, shared: 2, mixed: 1 })
  expect(index.counts(c)).toEqual({ total: 1, shared: 1, mixed: 0 })
  expect(passageIndex([a, c]).counts(a)).toEqual({
    total: 2,
    shared: 1,
    mixed: 0,
  })
  expect(comparisonPassages([a, b, c])(a, '+')).toContain('03 (opposing)')
  expect(comparisonPassages([a, b, c])(b, '−')).toContain('01 (supporting)')
  expect(passageIndex([]).counts({ citations: [] })).toEqual({
    total: 0,
    shared: 0,
    mixed: 0,
  })
})

test('shared passage list groups exact citations once and puts mixed roles first', () => {
  const same = { path: 'book.md', num: '1', quote: 'A', sign: '+' }
  const mixed = { ...same, num: '2' }
  const a = { index: 9, citations: [same, mixed, same] }
  const b = { index: 2, citations: [same, { ...mixed, sign: '−' }] }
  const c = { index: 4, citations: [same] }
  expect(passageIndex([a, b, c]).shared()).toEqual([
    {
      path: 'book.md',
      num: '2',
      quote: 'A',
      supporting: [9],
      opposing: [2],
      mixed: true,
    },
    {
      path: 'book.md',
      num: '1',
      quote: 'A',
      supporting: [9, 2, 4],
      opposing: [],
      mixed: false,
    },
  ])
  expect(passageIndex([a]).shared()).toEqual([])
})

import { filterSharedPassages } from './vault.mjs'

test('shared search combines terms across paths, quotes and both hypothesis roles without altering excerpts', () => {
  const first = {
    path: 'notes/東京.md',
    num: '12',
    quote: 'ＡＢＣ ガイド',
    supporting: [0],
    opposing: [1],
    mixed: true,
  }
  const second = { ...first, num: '20', opposing: [], mixed: false }
  const search = (query, mixed = false) =>
    filterSharedPassages(
      [first, second],
      query,
      mixed,
      (i) => ['01 · Buyer', '02 · Cost'][i],
    )
  expect(search('ＣＯＳＴ 東京.MD:12 abc buyer')).toEqual([first])
  expect(search('ｶﾞｲﾄﾞ', true)).toEqual([first])
  expect(search('   ')).toEqual([first, second])
  expect(search('東京.md:20', true)).toEqual([])
  expect(search('.*')).toEqual([])
  expect(first.quote).toBe('ＡＢＣ ガイド')
})

import { searchTerms } from './vault.mjs'
test('hypothesis search matches across fields without interpreting markup or patterns', () => {
  const fields = [
    'New York',
    '費用の見直し',
    'Sources/ＣＯＳＴ.md:7',
    null,
    undefined,
  ]
  expect(searchTerms('費用 cost.MD:7 YORK')(fields)).toBe(true)
  expect(searchTerms('   ')(fields)).toBe(true)
  expect(searchTerms('.*')(fields)).toBe(false)
  expect(searchTerms('cost missing')(fields)).toBe(false)
})

import { matchesRatings } from './vault.mjs'

test('rating filters combine axes and keep missing ratings out of minimum thresholds', () => {
  const profile = { evidence: 'Low', impact: 'High', feasibility: 'Medium' }
  expect(matchesRatings(profile, [])).toBe(true)
  expect(
    matchesRatings(profile, [
      ['impact', 'Medium+'],
      ['feasibility', 'Medium+'],
    ]),
  ).toBe(true)
  expect(
    matchesRatings(profile, [
      ['impact', 'Medium'],
      ['feasibility', 'Medium+'],
    ]),
  ).toBe(false)
  expect(matchesRatings(profile, [['evidence', 'Medium+']])).toBe(false)
  expect(matchesRatings(profile, [['originality', 'Unknown']])).toBe(true)
  expect(matchesRatings(profile, [['originality', 'Medium+']])).toBe(false)
  expect(matchesRatings({ impact: 'Unknown' }, [['impact', 'Medium+']])).toBe(
    false,
  )
})

test('only explicit favorites exports restore the comparison', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const report = 'First\n\nSecond'
  const full = await offlineExplorer('', 'Selected hypotheses', report, [])
  expect(readExplorer(full).restoreFavorites).toBe(false)
  const saved = await offlineExplorer('', 'Selection', report, [], true)
  expect(readExplorer(saved).restoreFavorites).toBe(true)
  expect(
    readExplorer(saved.replace(',true]', ',"true"]')).restoreFavorites,
  ).toBe(false)
})

test('full reports retain favorite indices and reject invalid selections', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const save = (indices, comparison = false) =>
    offlineExplorer('', 'All', 'First\n\nSecond', [], { indices, comparison })
  expect(readExplorer(await save([1])).restoreFavorites).toEqual({
    indices: [1],
    comparison: false,
  })
  for (const invalid of [[1, 1], [-1], [2], ['0'], [0.5]]) {
    const html = await save(invalid)
    expect(() => readExplorer(html)).toThrow('Invalid favorites')
  }
})

test('saved views retain valid panel state and ignore invalid view fields', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const base = { indices: [1], comparison: false }
  const read = async (view) =>
    readExplorer(
      await offlineExplorer('', 'All', 'First\n\nSecond', [], {
        ...base,
        ...view,
      }),
    ).restoreFavorites
  const view = { active: 1, sort: 5, detailOpen: false }
  expect(await read(view)).toEqual({ ...base, ...view })
  expect(await read({ active: 2, sort: -1, detailOpen: 'false' })).toEqual(base)
})

test('review notes round-trip as text with one bounded entry per hypothesis', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const save = (notes) =>
    offlineExplorer('', 'All', 'A\n\nB', [], {
      indices: [],
      comparison: false,
      notes,
    })
  const notes = ['</script><img>\nReview', '']
  const html = await save(notes)
  expect(html).not.toContain(notes[0])
  expect(readExplorer(html).restoreFavorites.notes).toEqual(notes)
  for (const invalid of [[''], [1, ''], ['', 'a'.repeat(4001)]]) {
    const report = await save(invalid)
    expect(() => readExplorer(report)).toThrow('Invalid review notes')
  }
})

test('missing notes ignore the suspended search and treat whitespace as blank', async () => {
  const { reviewNoteFilter } = await import('./vault.mjs')
  const notes = ['', '　\n ', '検証 ABC', 'Other']
  expect(notes.filter(reviewNoteFilter('missing', 'ABC'))).toEqual(
    notes.slice(0, 2),
  )
  expect(notes.filter(reviewNoteFilter('written', ''))).toEqual(notes.slice(2))
  expect(notes.filter(reviewNoteFilter('written', 'ａｂｃ 検証'))).toEqual([
    '検証 ABC',
  ])
  expect(notes.filter(reviewNoteFilter('', ''))).toEqual(notes)
})

test('note navigation follows the visible order, wraps once and skips the current card', async () => {
  const { nextUnnoted } = await import('./vault.mjs')
  const [a, b, c, d] = [0, 1, 2, 3].map((index) => ({ index }))
  const notes = ['', 'done', '　', '']
  expect(nextUnnoted([d, b, c, a], d, notes)).toBe(c)
  expect(nextUnnoted([d, b, c, a], a, notes)).toBe(d)
  expect(nextUnnoted([b, c], c, notes)).toBeUndefined()
  expect(nextUnnoted([], a, notes)).toBeUndefined()
})

test('review notes CSV keeps visible order and excludes other notes and source fields', async () => {
  const { reviewNotesCsv } = await import('./vault.mjs')
  const csv = reviewNotesCsv(
    [
      { index: 2, title: '=A1', claim: 'private claim' },
      { index: 0, title: '東京, "A"' },
    ],
    ['first\nsecond', 'hidden note', '+123'],
  )
  expect(csv).toBe(
    '\uFEFF"Hypothesis number","Hypothesis title","Review note"\r\n' +
      '"03","\'=A1","\'+123"\r\n' +
      '"01","東京, ""A""","first\nsecond"\r\n',
  )
})

test('source filters require both path and role on the same citation', async () => {
  const { matchesCitation } = await import('./vault.mjs')
  const refs = [
    { path: 'a/東京.md', sign: '+' },
    { path: 'b/東京.md', sign: '−' },
  ]
  expect(matchesCitation(refs, 'a/東京.md', '−')).toBe(false)
  expect(matchesCitation(refs, 'b/東京.md', '−')).toBe(true)
  expect(matchesCitation(refs, '東京.md', '')).toBe(false)
  expect(matchesCitation(refs, '', '+')).toBe(true)
  expect(matchesCitation([], '', '')).toBe(true)
  expect(matchesCitation([], '', '−')).toBe(false)
})

test('source counts deduplicate hypotheses within each role and show overlap', async () => {
  const { citationCounts } = await import('./vault.mjs')
  const plus = { path: 'one/a.md', sign: '+' }
  const minus = { ...plus, sign: '−' }
  const cards = [
    { citations: [plus, plus, minus, minus] },
    { citations: [plus, { ...minus, path: 'two/a.md' }] },
    { citations: [minus] },
    { citations: [] },
  ]
  expect(citationCounts(cards, plus.path)).toEqual({
    total: 3,
    supporting: 2,
    opposing: 2,
    both: 1,
  })
  expect(citationCounts(cards, '')).toEqual({
    total: 3,
    supporting: 2,
    opposing: 3,
    both: 2,
  })
})

test('exclusive citation roles apply within the selected path', async () => {
  const { matchesCitation } = await import('./vault.mjs')
  const plus = { path: 'a', sign: '+' }
  const minus = { path: 'b', sign: '−' }
  const refs = [plus, plus, minus]
  expect(matchesCitation(refs, '', 'both')).toBe(true)
  expect(matchesCitation(refs, 'a', 'both')).toBe(false)
  expect(matchesCitation(refs, 'a', 'support-only')).toBe(true)
  expect(matchesCitation(refs, 'b', 'opposition-only')).toBe(true)
  for (const role of ['opposition-only', 'support-only']) {
    expect(matchesCitation(refs, '', role)).toBe(false)
    expect(matchesCitation(refs, 'missing', role)).toBe(false)
    expect(matchesCitation([plus, { ...minus, path: 'a' }], 'a', role)).toBe(
      false,
    )
  }
})

test('business IDs select original lines and keep real source offsets', async () => {
  const prompts = []
  const profiles = []
  const report = await discover(
    [{ path: 'a', line: 12, text: '最初\r\n原文です。' }, notes[1]],
    1,
    (task, corpus, stage) => {
      prompts.push({ stage, corpus: JSON.parse(corpus) })
      if (stage === 'plan') return { ideas: ['Example'] }
      return {
        ...result,
        support: [
          { id: 2, kind: 'statement' },
          { id: 3, kind: 'statement' },
        ],
        prior: [{ id: 1 }],
        evidence: 'High',
      }
    },
    'business',
    [],
    profiles,
  )
  expect(prompts[1].stage).toBe('businessIds')
  expect(prompts[1].corpus[0].passages[1]).toEqual([2, '原文です。'])
  expect(report).toContain('a:13  “原文です。”')
  expect(profiles[0].prior).toEqual(['a:12  “最初”'])
  expect(profiles[0].evidence).toBe('High')
  const schema = payload('task', 'text', 'businessIds', 'session')
    .response_format.json_schema.schema
  expect(schema.properties.support.items.required).toEqual([
    'id',
    'kind',
    'concept',
  ])
  expect(schema.properties.against.items.required).toEqual(['id'])
})

test('five reviews keep partial findings separate from unsupported ideas without further requests', async () => {
  const idea = '<img src=x> unsupported'
  const good = {
    ...result,
    support: [
      { id: 1, concept: 'first' },
      { id: 3, concept: 'last' },
    ],
    evidence: 'High',
  }
  const prior = [
    {
      ideas: ['complete', 'bad support', 'bad opposition', idea, 'one source'],
    },
    good,
    { ...good, support: [good.support[0], { id: 999 }, good.support[1]] },
    { ...good, against: [{ id: 0 }] },
    { ...good, support: [{ id: 1 }, { id: 4 }] },
    { ...good, support: [{ id: 1 }, { id: 2 }] },
  ]
  const data = await analyze({
    lens: 'business',
    notes,
    count: 8,
    step: true,
    prior,
  })
  expect(data.profiles).toHaveLength(3)
  expect(data.profiles[1].concepts).toEqual(['first', 'last'])
  expect(data.profiles[1].evidence).toBe('Unknown')
  expect(data.profiles[2].sourceNote).toContain('Opposition 1')
  expect(data.unverified.map((item) => item.position)).toEqual([4, 5])
  expect(data.report).not.toContain(idea)
  expect(data.html).toContain('&lt;img src=x&gt; unsupported')
  expect(data.html).not.toContain(idea)
  expect(data.html).toContain('Ratings and assessment withheld')
  expect(data.html).toContain('Unverified ideas (2)')
})

test('a stalled response body reports a transport timeout without replay', async () => {
  let attempts = 0
  let options
  await expect(
    complete({
      key: 'fake',
      body: payload('task', 'content', 'plan'),
      signal: new AbortController().signal,
      retryTransient: true,
      gate: { take: () => ({ id: 'slot' }), finish: () => {} },
      send: async (_, init) => {
        attempts++
        options = init
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.error(
                Object.assign(new Error('idle'), { code: 'ETIMEDOUT' }),
              )
            },
          }),
        )
      },
    }),
  ).rejects.toMatchObject({ code: 'transport_timeout', reason: 'ETIMEDOUT' })
  expect(attempts).toBe(1)
  expect(options.timeout).toBe(false)
  expect(options.signal).toBeInstanceOf(AbortSignal)
})

test('a response deadline is distinct from an idle connection timeout', async () => {
  const controller = new AbortController()
  await expect(
    complete({
      key: 'fake',
      body: payload('task', 'content', 'plan'),
      signal: controller.signal,
      gate: { take: () => ({ id: 'slot' }), finish: () => {} },
      send: async (_, init) => {
        controller.abort(new DOMException('deadline', 'TimeoutError'))
        init.signal.throwIfAborted()
      },
    }),
  ).rejects.toMatchObject({ code: 'response_deadline', reason: 'AbortSignal' })
})

test('each response timeout holds capacity until one minute after its deadline', async () => {
  for (const minutes of [undefined, 30, 60, 120, 240]) {
    let now = 120000
    const gate = createPool(':memory:', () => now)
    try {
      await expect(
        complete({
          key: 'fake',
          body: payload('task', 'content', 'plan'),
          signal: new AbortController().signal,
          timeoutMinutes: minutes,
          gate,
          send: async () => {
            now += (minutes ?? 120) * 60000
            const active = gate.snapshot().used.active
            now += 60000
            const expired = gate.snapshot().used.active
            return Response.json({
              choices: [
                { message: { content: JSON.stringify({ active, expired }) } },
              ],
            })
          },
        }),
      ).resolves.toEqual({ active: 1, expired: 0 })
    } finally {
      gate.close()
    }
  }
})

test('unsupported response timeouts are rejected before reserving or sending', async () => {
  for (const timeoutMinutes of [0, 90, 241, '120', null]) {
    await expect(
      complete({
        timeoutMinutes,
        gate: {},
        send: async () => {
          throw Error('unexpected send')
        },
      }),
    ).rejects.toThrow('Invalid response timeout')
  }
})

test('recovery tokens isolate requests and prevent a second start', () => {
  const store = recoveryStore()
  const id = crypto.randomUUID()
  const job = store.start(id)
  expect(store.read(id)).toEqual({ state: 'running' })
  expect(store.read(crypto.randomUUID())).toEqual({ state: 'missing' })
  expect(() => store.start(id)).toThrow()
  job.finish({ checkpoint: 'sample' })
  expect(store.read(id)).toEqual({
    state: 'ready',
    result: { checkpoint: 'sample' },
  })
  store.discard(id)
  expect(store.read(id)).toEqual({ state: 'missing' })
})

test('cancelling a detached call prevents late completion from restoring it', () => {
  const store = recoveryStore()
  const id = crypto.randomUUID()
  const job = store.start(id)
  store.discard(id)
  expect(job.signal.aborted).toBe(true)
  job.finish([])
  expect(store.read(id)).toEqual({ state: 'missing' })
})

test('recover unique verbatim sources without counting one file twice', async () => {
  const a = 'one long original quotation'
  const b = 'another specific sentence'
  const shared = 'shared text in both notes'
  const review = (quote, path) => ({
    ...result,
    support: [
      { quote, path },
      { path: 'b', quote: b },
    ],
  })
  const data = await analyze({
    lens: 'business',
    notes: [
      { path: 'a', text: a + '\n' + shared },
      { path: 'b', text: b + '\n' + shared },
    ],
    step: true,
    count: 5,
    prior: [
      { ideas: ['unique', 'duplicate', 'ambiguous'] },
      review(a),
      review(b, 'a'),
      review(shared),
    ],
  })
  expect(data.profiles).toHaveLength(1)
  expect(data.report).toContain('a:1')
  expect(data.unverified.map((x) => x.position)).toEqual([2, 3])
  expect(data.unverified[1].verifiedSupport).toEqual(['b:1  “' + b + '”'])
})
test('Japanese reviews preserve the schema and request original quotes', async () => {
  for (const stage of ['plan', 'businessReview', 'businessIds']) {
    const japanese = payload('task', 'notes', stage, 'session', 'ja')
    expect(japanese.messages[0].content).toContain('natural Japanese')
    expect(japanese.messages[0].content).toContain(
      'verbatim quotations unchanged',
    )
    expect(japanese.response_format).toEqual(
      payload('task', 'notes', stage).response_format,
    )
  }
  const data = await analyze({ lens: 'business', demo: true, language: 'ja' })
  expect(data.report).toMatch(/[ぁ-ん]/)
  expect(data.html).toContain('lang="ja"')
  expect(data.html).toContain('根拠と評価')
})

test('pending ideas round-trip separately without embedding raw markup', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const pending = [
    {
      position: 2,
      idea: '</script><img src=x>',
      reason: 'Missing citation path',
      verifiedSupport: ['a:3  “original”'],
    },
  ]
  const report = 'verified\n  + b:2'
  const html = await offlineExplorer('', 'Test', report, [], false, pending)
  expect(html).not.toContain(pending[0].idea)
  const parsed = readExplorer(html)
  expect(parsed.pending).toEqual(pending)
  expect(parsed.report).toBe(report)
  expect(parsed.restoreFavorites).toBe(false)
  expect(
    readExplorer(await offlineExplorer('', 'Test', report, [])).pending,
  ).toEqual([])
  expect(() =>
    readExplorer(html.replace('["a:3  “original”"]', '[{}]')),
  ).toThrow('Invalid pending ideas')
})

test('manual passages stay separate from verified support and reject invalid roles', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const selections = [
    { role: 'against', excerpt: 'x.md:4 · </script><img src=x>' },
  ]
  const item = {
    position: 1,
    idea: 'A',
    reason: 'Missing citations',
    verifiedSupport: [],
    selections,
  }
  const html = await offlineExplorer('', 'Test', 'No hypotheses', [], false, [
    item,
  ])
  expect(html).not.toContain(selections[0].excerpt)
  const parsed = readExplorer(html)
  expect(parsed.pending[0]).toEqual(item)
  expect(parsed.profiles).toEqual([])
  expect(() =>
    readExplorer(html.replace('"role":"against"', '"role":"verified"')),
  ).toThrow('Invalid pending ideas')
})

test('local passage checks distinguish moved, ambiguous and changed text without guessing paths', async () => {
  const { checkLocalPassages } = await import('./vault.mjs')
  const source = (text) => ({ path: 'notes/a.md', file: new Blob([text]) })
  const excerpt = 'notes/a.md:2 · first\nsecond'
  const check = (...files) =>
    checkLocalPassages(files, [excerpt]).then(([result]) => result)
  expect(await check(source('first\nsecond'))).toBe('Exact match · lines 1–2')
  expect(await check(source('x\ny\nfirst\nsecond'))).toBe(
    'Exact match outside the saved line · lines 3–4',
  )
  expect(await check(source('first\nsecond\nfirst\nsecond'))).toContain(
    'Multiple exact',
  )
  expect(await check(source('first\nSecond'))).toContain('No exact')
  expect(await check()).toContain('Select the original')
  expect(await check(source('a'), source('b'))).toContain('Multiple selected')
})
test('a passage split across a UTF-8 read boundary matches once', async () => {
  const { checkLocalPassages } = await import('./vault.mjs')
  const file = new Blob(['a'.repeat(1024 * 1024 - 1) + '資料\n本文'])
  expect(
    (await checkLocalPassages([{ file, path: 'x' }], ['x:2 · 資料\n本文']))[0],
  ).toBe('Exact match · lines 1–2')
})

test('bulk passage checks read each file once and isolate unavailable files in input order', async () => {
  const { checkLocalPassages } = await import('./vault.mjs')
  let reads = 0
  class CountedBlob extends Blob {
    slice(start, end) {
      reads++
      return super.slice(start, end)
    }
  }
  const items = [
    { path: 'a', file: new CountedBlob(['first\nsecond\nthird']) },
    { path: 'bad', file: new Blob([new Uint8Array([255])]) },
  ]
  const results = await checkLocalPassages(items, [
    'bad:1 · x',
    'a:3 · first',
    'missing:1 · absent',
    'a:2 · second',
    'a:1 · first',
    'a:1 · absent',
  ])
  expect(reads).toBe(1)
  expect(results).toEqual([
    'Unable to check this file. Reopen the folder.',
    'Exact match outside the saved line · lines 1–1',
    'Select the original file to check this passage.',
    'Exact match · lines 2–2',
    'Exact match · lines 1–1',
    'No exact match in the selected file.',
  ])
})
test('stopping between files prevents the next file from being read', async () => {
  const { checkLocalPassages } = await import('./vault.mjs')
  const controller = new AbortController()
  const progress = []
  const items = ['a', 'b'].map((path) => ({ path, file: new Blob(['text']) }))
  await expect(
    checkLocalPassages(
      items,
      ['a:1 · text', 'b:1 · text'],
      controller.signal,
      (n) => {
        progress.push(n)
        controller.abort()
      },
    ),
  ).rejects.toThrow()
  expect(progress).toEqual([1])
})

for (const lens of [
  'chances',
  'trends',
  'general',
  'connections',
  'contradictions',
  'blindspots',
  'research',
  'technology',
  'education',
]) {
  test(
    lens +
      ' keeps the Japanese example, original passages and metadata offline',
    async () => {
      const { offlineExplorer, readExplorer } = await import('./vault.mjs')
      const data = await analyze({ lens, demo: true, language: 'ja' })
      expect(data.report).toMatch(/[ぁ-ん]/)
      expect(data.report).toContain('Engineering/2025.md:1')
      expect(data.profiles[0].approach).toBe(lens)
      const html = await offlineExplorer(
        '',
        'Example',
        data.report,
        data.profiles,
      )
      expect(readExplorer(html).profiles).toEqual(data.profiles)
      expect(html.match(/<\/script>/gi)).toHaveLength(2)
    },
  )
}
test('timeline needs ordered years in the original statements from different files', async () => {
  const notes = [
    { path: 'a', text: 'In 2020 a project stopped.' },
    { path: 'b', text: 'In 2025 the constraint changed.' },
  ]
  const check = (earlierYear, laterYear) =>
    analyze({
      notes,
      lens: 'chances',
      count: 2,
      step: true,
      prior: [
        { ideas: ['Retry'] },
        {
          ...result,
          earlierYear,
          laterYear,
          support: [
            { id: 1, kind: 'statement' },
            { id: 2, kind: 'statement' },
          ],
        },
      ],
    })
  expect((await check('2020', '2025')).profiles).toHaveLength(1)
  for (const years of [
    ['2021', '2025'],
    ['2025', '2020'],
    ['2020', '2020'],
  ]) {
    const data = await check(...years)
    expect(data.profiles).toHaveLength(0)
    expect(data.unverified[0].verifiedSupport).toHaveLength(2)
  }
})
test('comparison controls preserve source lines and cap retrieval at eight files', async () => {
  const { compareInput } = await import('./vault.mjs')
  const notes = Array.from({ length: 12 }, (_, i) => ({
    path: String(i),
    line: 3,
    text: 'a'.repeat(1199) + '\n試験 ferry offline',
  }))
  for (const mode of ['keyword', 'tfidf']) {
    const ranked = compareInput(notes, '試験 ferry', mode)
    expect(ranked).toHaveLength(8)
    expect(ranked[0].line).toBe(4)
    expect(ranked[0].text).toBe('試験 ferry offline')
  }
  expect(compareInput(notes, '', 'digest')[0].text).toHaveLength(1200)
  expect(compareInput(notes, 'missing', 'keyword')).toHaveLength(0)
})
test('focused review requires a single candidate and rejects secret-like input before sending', async () => {
  await expect(
    analyze({ notes, lens: 'business', count: 2, revisit: 'old idea' }),
  ).rejects.toThrow('Invalid review')
  await expect(
    analyze({ notes, lens: 'business', revisit: 'secret=synthetic' }),
  ).rejects.toThrow('credential')
})

test('passage comparison separates omitted files, missing lines, and uncited text', async () => {
  const { trialEvidence, passageMatrix } = await import('./vault.mjs')
  const refs = trialEvidence(
    '  + a.md:7  “first”\n  − a.md:7  “first”\n  − b.md:3  “second”\n  + c.md:9  “third”',
  )
  const input = new Map([
    ['a.md', [{ line: 6, text: 'zero\nfirst' }]],
    ['b.md', [{ line: 4, text: 'second' }]],
  ])
  expect(
    passageMatrix(
      new Map([
        ['full', { refs, input: null }],
        ['keyword', { refs: new Map(), input }],
      ]),
    ),
  ).toEqual([
    ['a.md', '7', 'first', '+−', 'uncited'],
    ['b.md', '3', 'second', '−', 'missingText'],
    ['c.md', '9', 'third', '+', 'missingFile'],
  ])
})

test('a late passage survives full input but falls outside the opening excerpt', async () => {
  const { trialEvidence, passageMatrix, compareInput } =
    await import('./vault.mjs')
  const notes = [{ path: 'case', text: 'x'.repeat(1200) + '\nlate evidence' }]
  const [digest] = compareInput(notes, '', 'digest')
  const refs = trialEvidence('  + case:2  “late evidence”')
  expect(
    passageMatrix(
      new Map([
        ['digest', { input: new Map([['case', [digest]]]), refs: new Map() }],
        ['full', { input: null, refs }],
      ]),
    ),
  ).toEqual([['case', '2', 'late evidence', 'missingText', '+']])
})

test('frozen cases distinguish direct, indirect, and late evidence', async () => {
  const { evidenceCases, compareInput, scoreEvidence } =
    await import('./vault.mjs')
  const cases = evidenceCases()
  expect(cases.map((f) => f.name)).toEqual(['Cedar', 'Orchid', 'Harbor'])
  for (const f of cases) {
    expect(new Set(f.notes.map((n) => n.path)).size).toBe(20)
    expect(scoreEvidence(f, f.notes).available).toBe(4)
    expect(f.gold.filter((g) => g.sign === '−')).toHaveLength(1)
  }
  expect(
    cases.map((f) =>
      ['keyword', 'tfidf', 'digest'].map(
        (method) =>
          scoreEvidence(f, compareInput(f.notes, f.question, method)).available,
      ),
    ),
  ).toEqual([
    [1, 2, 3],
    [4, 4, 4],
    [1, 1, 1],
  ])
})

test('reference scoring requires the correct input, source, line, role and full sentence', async () => {
  const { evidenceCases, scoreEvidence, trialEvidence } =
    await import('./vault.mjs')
  const fixture = evidenceCases()[0]
  const line = (g) =>
    '  ' + g.sign + ' ' + g.path + ':' + g.line + '  “' + g.quote + '”'
  const report = fixture.gold.map(line).join('\n')
  const refs = trialEvidence(report + '\n' + report)
  expect(scoreEvidence(fixture, fixture.notes, refs).cited).toBe(4)
  expect(scoreEvidence(fixture, [], refs).cited).toBe(0)
  const g = fixture.gold[3]
  for (const edit of [
    { sign: '+' },
    { path: 'other' },
    { line: 1 },
    { quote: g.quote.slice(1) },
  ]) {
    expect(
      scoreEvidence(
        fixture,
        fixture.notes,
        trialEvidence(line({ ...g, ...edit })),
      ).cited,
    ).toBe(0)
  }
  const ambiguous = trialEvidence(report + '\n' + line({ ...g, sign: '+' }))
  expect(scoreEvidence(fixture, fixture.notes, ambiguous).cited).toBe(3)
})

test('archive variants share pinned evidence and export each method once per wording', async () => {
  const { archivePanel, archiveRows, querySets, withCoverage } =
    await import('./archive-coverage.mjs')
  const sets = querySets(['one', 'two', 'three']).map(
    ({ name, questions }) => ({
      name,
      results: questions.map((question, index) => ({
        question,
        title: 'Topic',
        bytes: [100, 20, 30, 40],
        passages: [
          {
            id: index,
            start: 1,
            end: 2,
            path: 'pep.rst',
            quote: '<script>test</script>',
            states: ['Present', 'Outside excerpt', 'File omitted', 'Present'],
          },
        ],
      })),
    }),
  )
  const rows = archiveRows(sets)
  expect(rows.length).toBe(37)
  expect(
    new Set(rows.slice(1).map((r) => [r[1], r[4], r[8]].join('/'))).size,
  ).toBe(36)
  const panel = archivePanel(sets)
  expect(panel).not.toContain('<script>test</script>')
  expect(panel).toContain('Download all 36 observations')
  const html = withCoverage('<header></header><main>Saved</main>', panel)
  expect(withCoverage(html, panel)).toBe(html)
  expect(html).toEndWith('<main>Saved</main>')
})

test('saved story includes six pinned sources and a single original Extracts report', async () => {
  const html = await Bun.file(
    import.meta.dir + '/docs/second-chances.html',
  ).text()
  const story = html.split('<div id="story"')[1].split('<div id="coverage"')[0]
  expect(story.match(/data-chapter="\d"/g)).toHaveLength(4)
  expect(story.match(/class="judgment"/g)).toHaveLength(3)
  expect(
    story.match(
      /github\.com\/python\/peps\/blob\/[a-f0-9]{40}\/peps\/pep-\d{4}\.rst#L\d+-L\d+/g,
    ),
  ).toHaveLength(6)
  expect(html.match(/<main id="digest"/g)).toHaveLength(1)
  expect(story).toContain("document.querySelector('#digest aside')")
})

test('full reports retain story decisions and position in original hypothesis order', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const story = {
    open: true,
    ending: false,
    chapter: 2,
    decisions: ['Supports', '', 'Challenges'],
  }
  const state = {
    indices: [1],
    comparison: false,
    sort: 3,
    notes: ['', 'review', ''],
    story,
  }
  const save = (payload) =>
    offlineExplorer('', 'All', 'A\n\nB\n\nC', [], payload)
  expect(readExplorer(await save(state)).restoreFavorites).toEqual(state)
  const summary = { ...story, ending: true, decisions: ['Unclear', '', ''] }
  expect(
    readExplorer(await save({ ...state, story: summary })).restoreFavorites
      .story,
  ).toEqual(summary)
  for (const plain of [true, false])
    expect(readExplorer(await save(plain)).restoreFavorites).toBe(plain)
})

test('imports reject malformed story state and unknown decision values', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const story = {
    open: true,
    ending: false,
    chapter: 0,
    decisions: ['Supports'],
  }
  for (const invalid of [
    null,
    { chapter: -1 },
    { chapter: 1 },
    { chapter: '0' },
    { open: 'true' },
    { ending: 1 },
    { decisions: [] },
    { decisions: ['<script>'] },
    { decisions: [{}] },
  ]) {
    const html = await offlineExplorer('', 'Review', 'A', [], {
      indices: [],
      comparison: false,
      story: invalid && { ...story, ...invalid },
    })
    expect(() => readExplorer(html)).toThrow('Invalid story decisions')
  }
})

test('cross-hypothesis map separates shared files, exact reuse and opposing roles', async () => {
  const { discoverySources } = await import('./vault.mjs')
  const ref = (path, num, quote, sign = '+') => ({ path, num, quote, sign })
  const a = ref('shared.md', '1', 'same')
  const b = ref('other.md', '1', 'text')
  const first = { index: 4, citations: [a, a, b, ref('only.md', '9', 'one')] }
  const second = {
    index: 1,
    citations: [
      { ...a, sign: '−' },
      { ...b, num: '2' },
    ],
  }
  const third = { index: 7, citations: [a, { ...a, quote: 'other' }] }
  const [mixed, different] = discoverySources([first, second, third])
  expect(mixed.path).toBe('shared.md')
  expect(mixed.repeated).toBe(1)
  expect(mixed.mixed).toBe(1)
  expect(mixed.pairs).toEqual([
    [1, 7],
    [4, 7],
  ])
  expect(different.repeated).toBe(0)
  expect(different.mixed).toBe(0)
  expect(different.pairs).toEqual([])
  const [same] = discoverySources([third, first])
  expect(same.mixed).toBe(0)
  expect(same.repeated).toBe(1)
  expect(same.pairs).toEqual([[4, 7]])
  expect(discoverySources([first])).toEqual([])
})

test('pair comparison keeps unique sources and counts shared files separately', async () => {
  const { discoverySources } = await import('./vault.mjs')
  const ref = { path: 'common.md', quote: 'common', num: '1', sign: '+' }
  const cards = [7, 2].map((index) => ({
    index,
    citations: [ref, { ...ref, path: index + '.md' }],
  }))
  const [shared, left, right] = discoverySources(cards, true)
  expect(shared.pairs).toEqual([[2, 7]])
  expect(shared.mixed).toBe(0)
  expect([...left.owners]).toEqual([7])
  expect([...right.owners]).toEqual([2])
  expect(discoverySources(cards)).toEqual([shared])
})

test('combined drafts round-trip by original pair and reject malformed entries', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const save = (drafts) =>
    offlineExplorer('', 'All', 'A\n\nB\n\nC', [], {
      indices: [2],
      comparison: false,
      drafts,
    })
  const draft = [0, 2, '案 </script>', 'Test', 'Counterexample']
  expect(readExplorer(await save([draft])).restoreFavorites.drafts).toEqual([
    draft,
  ])
  for (const invalid of [
    [draft, draft],
    [[0, 0, 'x', '', '']],
    [[2, 0, 'x', '', '']],
    [[1, 3, 'x', '', '']],
    [[0, 1, 'x', {}, '']],
    [[0, 1, 'x'.repeat(4001), '', '']],
    [[0, 1, '', '', '']],
  ]) {
    const html = await save(invalid)
    expect(() => readExplorer(html)).toThrow('Invalid drafts')
  }
})

test('pair synthesis checks both originals against sources at both stages', async () => {
  const { estimateRun, isSynthesis } = await import('./vault.mjs')
  for (const prefix of ['Synthesis: Compare', '統合仮説：比較']) {
    const focus = prefix + '\nA · First claim\nB · Second claim'
    expect(isSynthesis(focus)).toBe(true)
    expect(isSynthesis(prefix)).toBe(false)
    const requests = []
    const report = await discover(
      notes,
      1,
      (task, body) => {
        requests.push(task)
        expect(JSON.parse(body)).toEqual(
          requests.length === 1
            ? notes
            : [
                {
                  path: 'a',
                  passages: [
                    [1, 'one'],
                    [2, 'two'],
                  ],
                },
                { path: 'b', passages: [[3, 'three']] },
              ],
        )
        return requests.length === 1 ? { ideas: ['Combined'] } : result
      },
      'business',
      [],
      [],
      [],
      [],
      focus,
    )
    expect(requests).toHaveLength(2)
    for (const task of requests) {
      expect(task).toContain('First claim')
      expect(task).toContain('Second claim')
    }
    expect(requests[0]).toContain('neither makes alone')
    expect(requests[1]).toContain('explicit rejection condition')
    expect(report).toContain('Test · test')
  }
  const estimate = (count, synthesis) =>
    estimateRun({
      inputs: [{ tokens: 100 }],
      rates: { outputTokens: 100 },
      seconds: 1,
      count,
      questionTokens: 30,
      synthesis,
    })
  expect(estimate(1, true).tokens).toBe(estimate(1, false).tokens + 30)
  expect(estimate(0, true).tokens).toBe(estimate(0, false).tokens)
})

test('timeline counts distinct quotations and separates new opposition from line changes', async () => {
  const { citationTimeline } = await import('./vault.mjs')
  const ref = (path, num = '1', sign = '+', quote = 'text') => ({
    path,
    num,
    sign,
    quote,
  })
  const earlier = {
    citations: [ref('a'), ref('b'), ref('c'), ref('e'), ref('f', '1', '−')],
  }
  const now = {
    citations: [
      ref('a', '2'),
      ref('b', '1', '−'),
      ref('b', '1', '−'),
      ref('c'),
      ref('d'),
      ref('f'),
      ref('e', '1', '+', 'edited'),
    ],
  }
  const changes = citationTimeline(earlier, now)
  expect(changes.map((r) => [r.path, r.change])).toEqual([
    ['b', 'New opposition'],
    ['f', 'Role changed'],
    ['d', 'New support'],
    ['e', 'New support'],
    ['e', 'No longer cited'],
    ['a', 'Line references changed'],
    ['c', 'Unchanged citation'],
  ])
  expect(changes[0].now).toEqual(['−1'])
  expect(citationTimeline({ citations: [] }, { citations: [] })).toEqual([])
})

test('history needs three unambiguous rising ratings and deduplicates new concepts', async () => {
  const { discoveryHistory } = await import('./vault.mjs')
  const card = (evidence, concepts, index = 0) => ({
    index,
    claim: 'claim ' + index,
    profile: { evidence },
    citations: concepts.map((concept) => ({ concept })),
  })
  const first = [card('Low', ['Air   flow'])]
  const middle = [card('Medium', [])]
  const last = [
    card('High', ['air flow', 'Heat', 'HEAT']),
    card('High', ['heat'], 1),
  ]
  const history = discoveryHistory([first, middle, last])
  expect(history.trends.map((t) => t.rising)).toEqual([true, false])
  expect(history.topics).toEqual([{ label: 'Heat', ids: new Set([0, 1]) }])
  for (const other of [
    [],
    [...middle, ...middle],
    [card('Unknown', [])],
    first,
  ]) {
    expect(discoveryHistory([first, other, last]).trends[0].rising).toBe(false)
  }
  expect(discoveryHistory([middle, last]).trends[0].rising).toBe(false)
})

test('wording and exact quotes suggest candidates but only confirmed claims change trends', async () => {
  const { similarClaims, discoveryHistory } = await import('./vault.mjs')
  const make = (claim, evidence, citations = []) => ({
    claim,
    profile: { evidence },
    citations,
  })
  const ref = { path: 'a.md', quote: '返品まで3日', num: '1' }
  const current = make('返品手続きの短縮で解約率が下がる', 'High', [ref])
  const previous = make('返品手続きの短縮で解約率が下がらない', 'Medium')
  const first = make('Earlier wording', 'Low', [{ ...ref, num: '4' }])
  const other = make('Other claim', 'High', [{ ...ref, path: 'b.md' }])
  const candidates = similarClaims(current, [first, previous, other])
  expect(candidates).toHaveLength(2)
  expect(candidates.find((c) => c.card === first).shared).toBe(1)
  expect(similarClaims(current, [previous])[0].wording).toBeGreaterThan(0.5)
  const reports = [[first], [previous], [current]]
  expect(discoveryHistory(reports).trends[0].rising).toBe(false)
  const links = [new Map([[current, first]]), new Map([[current, previous]])]
  expect(discoveryHistory(reports, links).trends[0].rising).toBe(true)
  links[1].delete(current)
  expect(discoveryHistory(reports, links).trends[0].rising).toBe(false)
})

test('semantic comparison requires consent and only sends claims, ratings and excerpts', async () => {
  const { reviewEvolution } = await import('./app.mjs')
  const { payload } = await import('./subq.mjs')
  const pair = ['A', 'B'].map((claim) => ({
    claim,
    rating: 'Low',
    draft: 'private',
    excerpts: [{ quote: 'example', role: '+', path: 'private' }],
  }))
  const request = { pair, consent: true, language: 'ja' }
  const response = {
    relation: 'narrower',
    assessment: '比較',
    rationale: '理由',
    question: '問い',
    references: [1, 2],
  }
  let calls = 0
  const mock = async (task, input, signal, usage, stage, options) => {
    calls++
    expect(input).not.toContain('private')
    expect(JSON.parse(input)[1].excerpts[0].id).toBe(2)
    expect(options.language).toBe('ja')
    expect(
      payload(task, input, stage, undefined, 'ja').response_format.json_schema
        .name,
    ).toBe('evolution')
    return response
  }
  const run = (data) => reviewEvolution(data, undefined, undefined, mock)
  await expect(run({ ...request, consent: false })).rejects.toThrow()
  await expect(run({ ...request, pair: [pair[0]] })).rejects.toThrow()
  await expect(
    run({
      ...request,
      pair: [pair[0], { ...pair[1], claim: 'password=test' }],
    }),
  ).rejects.toThrow()
  expect(calls).toBe(0)
  expect(await run(request)).toEqual(response)
  response.references = [3]
  await expect(run(request)).rejects.toThrow('Invalid comparison response')
})

test('full timelines preserve pair reviews and reject broken references', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const card = {
    title: 'First',
    claim: 'Old',
    evidence: 'Low',
    inferred: false,
    citations: [
      { path: 'a', num: '1', quote: 'one', sign: '+', concept: null },
    ],
  }
  const answer = {
    past: 0,
    current: 0,
    relation: 'equivalent',
    assessment: 'Same',
    rationale: 'Similar',
    question: 'Check?',
    references: [1, 2],
  }
  const item = {
    name: 'earlier.html',
    cards: [card],
    links: [[0, 0]],
    answers: [answer],
  }
  const save = (entry) =>
    offlineExplorer('', 'Timeline', 'New\n  + b:1  “two”', [], {
      indices: [],
      comparison: false,
      timeline: { selected: 0, entries: [entry] },
    })
  const state = readExplorer(await save(item)).restoreFavorites
  expect(state.timeline.entries).toEqual([item])
  for (const change of [
    { links: [[0, 1]] },
    {
      links: [
        [0, 0],
        [0, 0],
      ],
    },
    { answers: [answer, answer] },
    { answers: [{ ...answer, references: [3] }] },
    { answers: [{ ...answer, current: -1 }] },
    { cards: [{ ...card, citations: [null] }] },
  ]) {
    const html = await save({ ...item, ...change })
    expect(() => readExplorer(html)).toThrow('Invalid timeline')
  }
})

test('dashboard compares only the latest matched pair, ignoring line shifts and unknown ratings', async () => {
  const { discoveryHistory, discoveryDashboard } = await import('./vault.mjs')
  const ref = { path: 'a.md', num: '1', quote: 'text', sign: '−' }
  const card = (claim, evidence, citations = []) => ({
    claim,
    profile: { evidence },
    citations,
  })
  const prior = [card('first', 'Medium', [ref]), card('second', 'Unknown')]
  const now = [
    card('first', 'High', [{ ...ref, num: '5' }]),
    card('second', 'High', [ref, ref]),
    card('third', 'High', [ref]),
  ]
  const run = (reports, links) =>
    discoveryDashboard(discoveryHistory(reports, links).trends)
  const summary = run([[card('first', 'Low')], prior, now])
  expect(summary.matched).toBe(2)
  expect(summary.higher).toHaveLength(1)
  expect(summary.higher[0].rising).toBe(true)
  expect(summary.opposition.map((o) => o.card.claim)).toEqual(['second'])
  expect(run([prior, [now[0], now[0]]]).matched).toBe(0)
  expect(run([prior, [now[2]]], [new Map([[now[2], prior[0]]])]).matched).toBe(
    1,
  )
})

test('action queue respects overrides, unrated cards and completed work', async () => {
  const { actionQueue } = await import('./vault.mjs')
  const cards = ['Low', 'Medium', 'High', 'Unknown'].map((impact, index) => ({
    index,
    profile: { impact, feasibility: 'Medium' },
  }))
  const plans = cards.map(() => ({
    priority: '',
    status: 'Not started',
    action: '',
  }))
  expect(actionQueue(cards, plans).map((r) => r.card.index)).toEqual([
    2, 1, 3, 0,
  ])
  plans[0].priority = 'Prioritize'
  plans[2].status = 'Done'
  expect(actionQueue(cards, plans).map((r) => r.card.index)).toEqual([
    0, 1, 3, 2,
  ])
  expect(actionQueue(cards, plans)[0].suggested).toBe('On hold')
})
test('action plans preserve original IDs and reject invalid edits', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const plan = {
    priority: 'Normal',
    status: 'In progress',
    action: '次回 </script> 見直す',
  }
  const save = (plans) =>
    offlineExplorer('', 'Plan', 'One', [], {
      indices: [],
      comparison: false,
      plans,
    })
  expect(readExplorer(await save([plan])).restoreFavorites.plans).toEqual([
    plan,
  ])
  for (const invalid of [
    [],
    [null],
    [{ ...plan, status: 'Other' }],
    [{ ...plan, action: 'x'.repeat(4001) }],
    [{ ...plan, priority: 'High' }],
  ]) {
    const html = await save(invalid)
    expect(() => readExplorer(html)).toThrow('Invalid action plan')
  }
})

test('feedback requires consent, strips metadata and checks evidence IDs', async () => {
  const { reviewFeedback } = await import('./app.mjs')
  const feedback = {
    claim: 'Claim',
    observation: 'Actual result',
    draft: 'private',
    excerpts: [{ quote: 'one', role: '+', path: 'private' }],
  }
  const body = { consent: true, language: 'ja', feedback }
  const result = {
    verdict: 'revise',
    rationale: '理由',
    idea: '修正案',
    question: '問い',
    references: [1],
  }
  let n = 0
  const mock = async (task, input, signal, usage, stage, options) => {
    n++
    expect(stage).toBe('feedback')
    expect(options.language).toBe('ja')
    expect(JSON.parse(input)).toEqual({
      claim: 'Claim',
      observation: 'Actual result',
      excerpts: [{ id: 1, role: '+', quote: 'one' }],
    })
    return result
  }
  const run = (overrides) =>
    reviewFeedback({ ...body, ...overrides }, undefined, undefined, mock)
  await expect(run({ consent: false })).rejects.toThrow('Confirm')
  await expect(
    run({ feedback: { ...feedback, observation: 'password=test' } }),
  ).rejects.toThrow('sensitive')
  await expect(
    run({ feedback: { ...feedback, excerpts: [] } }),
  ).rejects.toThrow('Invalid')
  expect(n).toBe(0)
  expect(await run()).toEqual(result)
  for (const refs of [[2], [], [0], [1.5]]) {
    result.references = refs
    await expect(run()).rejects.toThrow('Invalid feedback response')
  }
  result.references = []
  result.verdict = 'uncertain'
  result.idea = ''
  expect(await run()).toEqual(result)
})
test('feedback and independent decisions survive full export with checked references', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const review = {
    observation: 'first',
    verdict: 'revise',
    rationale: 'why',
    idea: 'revision',
    question: 'next',
    references: [1],
  }
  const plan = {
    priority: '',
    action: '',
    status: 'Done',
    observation: 'second',
    verdict: 'reject',
    review,
  }
  const save = () =>
    offlineExplorer('', 'Test', 'Claim\n  + a.md:1  “one”', [], {
      indices: [],
      comparison: false,
      plans: [plan],
    })
  expect(readExplorer(await save()).restoreFavorites.plans).toEqual([plan])
  review.references = [2]
  const bad = await save()
  expect(() => readExplorer(bad)).toThrow('Invalid feedback')
})

test('consecutive reports expose temporary opposition and confirmed rewrites without bridging gaps', async () => {
  const { discoveryHistory, consecutiveChanges } = await import('./vault.mjs')
  const card = (claim, sign) => ({
    claim,
    profile: { evidence: 'Medium' },
    citations: [{ path: 'a.md', quote: 'same', num: 1, sign }],
  })
  const first = card('Claim', '+')
  const middle = card('Changed', '−')
  const last = card('Claim', '+')
  const reports = [[first], [middle], [last]]
  const changes = (links) =>
    consecutiveChanges(discoveryHistory(reports, links).trends[0].matches)
  expect(changes()).toEqual([null, null])
  const steps = changes([new Map(), new Map([[last, middle]])])
  expect(steps.map((s) => s.changed)).toEqual([true, true])
  expect(steps.map((s) => s.rows[0].now)).toEqual([['−1'], ['+1']])
  reports[1] = [first, first]
  expect(changes()).toEqual([null, null])
  reports[1] = [first]
  expect(changes()).toEqual([
    { changed: false, rows: [] },
    { changed: false, rows: [] },
  ])
})

test('trend classification uses only the latest three matched ratings and prioritizes a recent drop', async () => {
  const { classifyTrend } = await import('./vault.mjs')
  const card = (evidence) => ({
    profile: { evidence },
    citations: [{ sign: '+', quote: 'passage' }],
  })
  const low = card('Low'),
    mid = card('Medium'),
    high = card('High')
  const classify = (...cards) => classifyTrend(cards).category
  expect(classify(low, mid, high)).toBe('Emerging')
  expect(classify(low, low, mid)).toBe('Emerging')
  expect(classify(low, high, mid)).toBe('Weakened')
  expect(classify(high, high, mid)).toBe('Weakened')
  expect(classify(null, mid, mid, high)).toBe('Sustained support')
  expect(classify(low, low, low)).toBe('Other pattern')
  expect(
    classify(
      mid,
      { ...mid, citations: [{ sign: '−', quote: 'counter' }] },
      high,
    ),
  ).toBe('Other pattern')
  for (const gap of [null, undefined, card('Unknown')])
    expect(classify(low, gap, high)).toBe('Insufficient history')
  expect(classify(low, high)).toBe('Insufficient history')
})

test('recover horizontal spacing on one cited line, keep source spelling and reject ambiguity', async () => {
  const text = 'The  original\tstatement remains true'
  const quote = 'The original statement remains true'
  const review = {
    ...result,
    support: [
      { path: 'a', quote },
      { path: 'b', quote: 'different source here' },
    ],
  }
  const run = (content) =>
    analyze({
      lens: 'business',
      notes: [
        { path: 'a', text: content },
        { path: 'b', text: 'different source here' },
      ],
      step: true,
      count: 2,
      prior: [{ ideas: ['Idea'] }, review],
    })
  const recovered = await run('header\n' + text + '.')
  expect(recovered.report).toContain('a:2  “' + text + '”')
  expect(recovered.profiles[0].recoveredQuotes).toBe(1)
  for (const input of [
    text + '\n' + text,
    text.replace('remains', 'never remains'),
    text.replace('\t', '\n'),
  ]) {
    const data = await run(input)
    expect(data.profiles).toHaveLength(0)
    expect(data.unverified).toHaveLength(1)
  }
})

test('archive recovery keeps strict credit separate and requires the original span in one input', () => {
  const e = { id: 1, quote: 'One exact sentence with a soft break.' }
  const original = e.quote.replace('with a', 'with\n  a')
  const doc = (text) => [{ id: 1, text }]
  const docs = doc('Heading\n' + original)
  expect(checkExcerpt(e, docs, docs)).toEqual({
    ...e,
    line: 0,
    recovered: original,
    recoveredLine: 2,
  })
  for (const text of [
    original + '\n' + original,
    original.replace('with', 'without'),
    original.replace('\n', '\n\n'),
  ]) {
    expect(checkExcerpt(e, doc(text), doc(text))).toEqual({ ...e, line: 0 })
  }
  expect(checkExcerpt(e, docs, doc(e.quote))).toEqual({ ...e, line: 0 })
})

test('measured case totals count wrong roles, empty plans and experimental rechecks separately', async () => {
  const { measureCases, evidenceCases } = await import('./vault.mjs')
  const fixtures = evidenceCases()
  const run = {
    name: 'Cedar',
    method: 'full',
    report: fixtures[0].gold
      .map(
        (g) =>
          '  ' + g.sign + ' ' + g.path + ':' + g.line + '  “' + g.quote + '”',
      )
      .join('\n'),
  }
  const { groups, results } = measureCases(fixtures, [
    run,
    { ...run, name: 'Orchid', report: '' },
    { ...run, method: 'recheck', report: run.report.replace('−', '+') },
  ])
  const extra = measureCases(fixtures, [
    { ...run, method: 'scope', report: run.report.replace('+', '−') },
  ]).groups.get('scope')
  expect(extra.oppositionCited - extra.opposition).toBe(1)
  expect(groups.get('full').total).toBe(8)
  expect(groups.get('full').cited).toBe(4)
  expect(groups.get('full').opposition).toBe(1)
  expect(groups.get('recheck').opposition).toBe(0)
  expect(results[1].states.every((v) => v === 'Uncited')).toBe(true)
  expect(results[2].states.at(-1)).toBe('Role mismatch')
  expect(() => measureCases(fixtures, [run, run])).toThrow('Duplicate')
})

test('recorded comparisons cover the same twelve references per method', async () => {
  const { measureCases, evidenceCases } = await import('./vault.mjs')
  const runs = await Bun.file(
    new URL('./docs/evidence-runs.json', import.meta.url),
  ).json()
  const { groups } = measureCases(evidenceCases(), runs)
  expect(groups.size).toBe(8)
  for (const group of groups.values()) {
    expect(group.total).toBe(12)
    expect(group.oppositionTotal).toBe(3)
  }
})

test('separate constraint checks send indexed text and keep only source-matched candidates', async () => {
  const { constraintCandidates } = await import('./serendipity.mjs')
  const quote = 'Access expires at sunset.'
  const sources = [{ path: 'private-name.txt', text: 'Header\n' + quote }]
  const answer = await constraintCandidates(
    sources,
    'Can we stay?',
    async (task, corpus, signal, usage, stage) => {
      expect(stage).toBe('constraints')
      expect(task).toContain('Can we stay?')
      expect(JSON.parse(corpus)).toEqual([{ index: 0, text: sources[0].text }])
      return {
        excerpts: [
          { index: 0, quote },
          { index: 0, quote: 'Access expires tomorrow.' },
        ],
      }
    },
  )
  expect(answer).toEqual({
    returned: 2,
    excerpts: [
      { path: sources[0].path, line: 2, text: quote, status: 'uncertain' },
    ],
  })
  await expect(
    constraintCandidates(sources, 'password=synthetic', () => {
      throw Error('sent')
    }),
  ).rejects.toThrow('credential')
})

test('paired search results keep historical obstacles visible in controls', async () => {
  const { evidenceCases } = await import('./vault.mjs')
  const runs = await Bun.file(
    new URL('./docs/evidence-runs.json', import.meta.url),
  ).json()
  for (const f of evidenceCases()) {
    const row = runs.find((r) => r.name === f.name && r.method === 'full')
    const { path, line, quote } = f.gold.find((g) => g.sign === '−')
    expect(row.isolated.excerpts).toContainEqual({ path, line, text: quote })
    for (const e of row.control.excerpts) {
      expect(e.text).not.toBe(quote)
      expect(
        f.notes.find((n) => n.path === e.path).text.split('\n')[e.line - 1],
      ).toContain(e.text)
    }
  }
})

test('conflicting timing for the same quotation stays uncertain', async () => {
  const { constraintCandidates } = await import('./serendipity.mjs')
  const text = 'The opening hours are limited.'
  const data = await constraintCandidates(
    [{ path: 'hours', text }],
    'Can we open?',
    async () => ({
      excerpts: ['current', 'historical', 'current'].map((status) => ({
        index: 0,
        quote: text,
        status,
      })),
    }),
  )
  expect(data.excerpts).toEqual([
    { path: 'hours', line: 1, text, status: 'uncertain' },
  ])
})

test('dated searches separate the original stoppage from current restrictions in paired records', async () => {
  const { evidenceCases } = await import('./vault.mjs')
  const rows = await Bun.file(
    new URL('./docs/evidence-runs.json', import.meta.url),
  ).json()
  for (const f of evidenceCases()) {
    const row = rows.find((r) => r.name === f.name && r.method === 'full')
    const gold = f.gold.find((g) => g.sign === '−')
    expect(
      row.datedSearch.excerpts
        .filter((e) => e.status === 'current')
        .map((e) => e.text),
    ).toEqual([gold.quote])
    expect(
      row.datedControl.excerpts.filter((e) => e.status === 'current'),
    ).toHaveLength(0)
    for (const sample of [row.datedSearch, row.datedControl]) {
      expect(sample.excerpts.find((e) => e.status === 'historical')?.text).toBe(
        f.gold[0].quote,
      )
    }
  }
})

test('historical selections require dated metadata, excluding conflicting years and narrative dates', async () => {
  const { recordYear, radarDiff } = await import('./vault.mjs')
  expect(recordYear('---\ndate: 2021-06-10\n---\nIn 2024')).toBe(2021)
  expect(recordYear('作成日：2023年10月')).toBe(2023)
  expect(recordYear('Revised in 2012')).toBeNull()
  expect(recordYear('---\ncreated: 2015\npublished: 2024\n---')).toBeNull()
  const a = new Map([
    ['a', { hash: '1' }],
    ['b', { hash: '2' }],
  ])
  const b = new Map([
    ['a', { hash: '2' }],
    ['c', { hash: '3' }],
  ])
  expect(radarDiff(a, b).map((d) => d.type)).toEqual([
    'changed',
    'added',
    'removed',
  ])
})

test('local semantic and expanded retrieval preserve originals and reject unrelated queries', async () => {
  const { compareInput, estimateTokens } = await import('./vault.mjs')
  const input = Array.from({ length: 48 }, (_, i) => ({
    path: String(i),
    text: (i % 3 === 0 ? 'cobalt sail' : 'paper printing') + ' note ' + i,
    line: i + 1,
  }))
  for (const method of ['lsa', 'related', '128k', '1m']) {
    expect(compareInput(input, 'zebra', method)).toHaveLength(0)
    const result = compareInput(input, 'cobalt', method)
    expect(result.length).toBeGreaterThan(0)
    if (['lsa', 'related'].includes(method))
      expect(result.length).toBeLessThanOrEqual(20)
    for (const entry of result) expect(input).toContainEqual(entry)
    expect(estimateTokens(JSON.stringify(result))).toBeLessThan(128000)
  }
})
test('decision study distinguishes invalid indices, exact restrictions and missing evidence', async () => {
  const { decisionInput, evaluateDecision } =
    await import('./decision-study.mjs')
  const quote = decisionInput('full')[462].text.split('\n').at(-1)
  const r = evaluateDecision('full', {
    decision: 'blocked',
    excerpts: [
      { index: 462, quote },
      { index: 1, quote },
    ],
  })
  expect(r.opposition).toBe(true)
  expect(r.matched).toBe(1)
  expect(
    evaluateDecision('removed', { decision: 'unknown', excerpts: [] }).correct,
  ).toBe(true)
})
test('question-free and design examples render complete findings offline', async () => {
  for (const lens of ['discover', 'design'])
    for (const language of ['en', 'ja']) {
      const data = await analyze({ lens, demo: true, language })
      expect(data.profiles).toHaveLength(1)
      expect(data.report).toContain('  + ')
    }
})

test('published Birch measurements reproduce offline', async () => {
  const { variants, evaluateDecision } = await import('./decision-study.mjs')
  const rows = await Bun.file('docs/decision-runs.json').json()
  expect(rows.map((r) => r.method)).toEqual(variants)
  expect(rows[0].hash).toBe(rows[1].hash)
  expect(rows[2].score.available).toBe(3)
  for (const row of rows)
    expect(evaluateDecision(row.method, row.data)).toEqual(row.score)
})

test('cross-model controls use identical records and reproducible citation scores', async () => {
  const { evaluateDecision, decisionInput } =
    await import('./decision-study.mjs')
  const rows = await Bun.file('docs/decision-runs.json').json()
  expect(rows.filter((r) => r.peers).length).toBe(6)
  for (const r of rows.filter((r) => r.peers)) {
    expect(r.peers.map((p) => p.model)).toEqual([
      'gpt-6.3-astra',
      'claude-opus-5-5',
    ])
    for (const p of r.peers) {
      expect(p.hash).toBe(r.hash)
      expect(evaluateDecision(r.method, p.data)).toEqual(p.score)
    }
  }
  expect(decisionInput('strict')).toEqual(decisionInput('permit'))
  const ref = decisionInput('rare')[0].text
  expect(
    evaluateDecision('rare', {
      decision: 'blocked',
      excerpts: [{ index: 0, quote: ref + ' Commentary.' }],
    }).verified,
  ).toBe(0)
})

test('Japanese linkage scoring requires accurate citations in a single idea', async () => {
  const { fixture, score } = await import('./linkage-study.mjs')
  const notes = fixture()
  expect(fixture(120, true)).toEqual(notes.slice().reverse())
  const excerpts = notes
    .filter((n) => n.text.includes('K19') || n.text.includes('結露'))
    .map(({ index, text }) => ({ index, quote: text.split('\n').at(-1) }))
  const item = { claim: '検証する', excerpts }
  expect(score(notes, { ideas: [item, item] }).links).toEqual([0])
  expect(
    score(notes, { ideas: excerpts.map((e) => ({ ...item, excerpts: [e] })) })
      .links,
  ).toEqual([])
  const bad = { ...excerpts[0], quote: excerpts[0].quote + '補足' }
  const result = score(notes, {
    ideas: [{ ...item, excerpts: [bad, ...excerpts.slice(1)] }],
  })
  expect(result.exact).toBe(2)
  expect(result.links).toEqual([])
})

test('frequent evidence can be lost at a deduplication threshold', async () => {
  const { frequencyCheck } = await import('./linkage-study.mjs')
  expect(frequencyCheck().map((x) => x.available)).toEqual([3, 3, 2, 2])
})
test('split inputs reject a valid quote attached to a different batch', async () => {
  const { reduceExcerpts } = await import('./linkage-study.mjs')
  const notes = [
    { index: 1, text: 'first' },
    { index: 2, text: 'second' },
  ]
  const ref = { index: 2, quote: 'second' }
  expect(
    reduceExcerpts(notes, [{ excerpts: [ref] }, { excerpts: [] }]),
  ).toEqual([])
  expect(
    reduceExcerpts(notes, [{ excerpts: [] }, { excerpts: [ref] }]),
  ).toEqual([notes[1]])
})
test('ID restoration limits selection to the current batch and rejects invented IDs', async () => {
  const { restoreRecords } = await import('./linkage-study.mjs')
  const source = Array.from({ length: 6 }, (_, index) => ({
    index,
    text: String(index),
  }))
  expect(
    restoreRecords(source, [
      { indices: [2, 2, 4, -1] },
      { indices: [1, 5, 99] },
    ]),
  ).toEqual([source[2], source[5]])
})

test('all measured linkage rows reproduce and repeated quotations cannot inflate coverage', async () => {
  const { verifyRows } = await import('./linkage-study.mjs')
  const published = await Bun.file('docs/linkage-runs.json').json()
  expect(verifyRows(published)).toBe(16)
  const split = published.rows.find((r) => r.condition === 'split')
  expect(split.score.exact).toBe(9)
  expect(split.score.unique).toBe(3)
  expect(split.score.links).toEqual([])
  expect(published.rows.find((r) => r.condition === 'ids').score.links).toEqual(
    [0, 1, 2],
  )
})

test('Vault extraction restores repeated passages at the selected offset on both passes', async () => {
  const { extract } = await import('./app.mjs')
  const { validateExtractions } = await import('./vault.mjs')
  const line = '同じ文言が複数の行に登場する場合の記録です。'
  const notes = [
    { path: 'a.md', line: 20, text: '# A\r\n' + line + '\r\n' + line },
    { path: 'b.md', line: 1, text: line },
  ]
  for (const leads of [[], ['untrusted hint']]) {
    let calls = 0
    const result = await extract(
      { notes, lens: 'discover', consent: true, leads },
      undefined,
      undefined,
      {},
      async (task, body, signal, onUsage, stage) => {
        calls++
        expect(stage).toBe('selectEvidence')
        const data = JSON.parse(body)
        const sources = leads.length ? data.sources : data
        expect(sources[0].passages[2]).toEqual([2, line])
        return { indices: [2, 2, '1', 999, 3] }
      },
    )
    expect(calls).toBe(1)
    expect(result).toEqual([
      { path: 'a.md', line: 22, text: line },
      { path: 'b.md', line: 1, text: line },
    ])
    const imported = await validateExtractions(
      {
        format: 'serendipity-extractions-v1',
        collection: 'x',
        batches: [result, null],
      },
      'x',
      [new Blob([JSON.stringify(notes)]), new Blob(['[]'])],
      new AbortController().signal,
    )
    expect(imported).toEqual([[0, result]])
  }
})
test('Vault passage selection is bounded, preserves Unicode and fails closed on invalid IDs', async () => {
  const { batchCatalog, selectedExcerpts } = await import('./vault.mjs')
  const text = 'a'.repeat(299) + '😀' + 'b'.repeat(301)
  const { entries } = batchCatalog([
    { path: 'file', line: 3, text },
    ...Array(20).fill({ path: 'other', line: 1, text: 'some other note text' }),
  ])
  const refs = selectedExcerpts(
    entries,
    Array.from({ length: entries.size }, (_, i) => i + 1),
  )
  expect(refs.length).toBe(16)
  expect(refs.every((r) => r.text.length <= 300 && r.text.isWellFormed())).toBe(
    true,
  )
  expect(
    refs
      .filter((r) => r.path === 'file')
      .map((r) => r.text)
      .join(''),
  ).toBe(text)
  expect(selectedExcerpts(entries, [])).toEqual([])
  for (const ids of [null, [0, -1, 999, '1']])
    expect(() => selectedExcerpts(entries, ids)).toThrow('Invalid extraction')
})
test('batches without eligible single lines use the verified legacy extractor once', async () => {
  const { extract } = await import('./app.mjs')
  const notes = [{ path: 'a', line: 3, text: 'short one\nshort two' }]
  const result = await extract(
    { notes, lens: 'discover', consent: true },
    undefined,
    undefined,
    {},
    async (task, body, signal, onUsage, stage) => {
      expect(stage).toBe('extract')
      return { excerpts: [{ index: 0, quote: notes[0].text }] }
    },
  )
  expect(result).toEqual(notes)
})

test('catalog preview matches serialized numbered input without retaining source text', async () => {
  const { previewCatalog, batchCatalog, estimateTokens } =
    await import('./vault.mjs')
  const batch = [
    {
      path: 'フォルダ/"a".md',
      line: 2,
      text: '見出し\r\n日本語の長い文章を照合します。😀',
    },
    { path: 'b', line: 1, text: 'one\ntwo\n' + 'abc'.repeat(160) },
  ]
  const catalog = batchCatalog(batch)
  expect(previewCatalog(batch)).toEqual({
    count: catalog.entries.size,
    tokens: estimateTokens(catalog.corpus),
  })
  for (const text of [
    'short',
    'short\n'.repeat(100001),
    'あ'.repeat(3000001),
  ]) {
    const notes = [{ path: 'a', line: 1, text }]
    expect(previewCatalog(notes).reason).toBeTruthy()
    expect(batchCatalog(notes)).toBeNull()
  }
})
test('method preview counts pending batches once and honors saved revisits', async () => {
  const { extractionMethods } = await import('./vault.mjs')
  const inputs = [
    { cached: true, revisited: true },
    { cached: true },
    {},
    { reason: 'No eligible passages' },
  ]
  expect(extractionMethods(inputs, 2)).toEqual([
    { label: 'Restore by passage ID', batches: '2–3', count: 2 },
    { label: 'No eligible passages', batches: '4', count: 1 },
  ])
  expect(extractionMethods(inputs, 1)[0].batches).toBe('3')
})

test('dense batches restore IDs across pages, repeated lines, and file boundaries', async () => {
  const { batchCatalog, previewCatalog, selectedExcerpts, estimateTokens } =
    await import('./vault.mjs')
  const text = '同じ文章が何度も現れる確認用の行です。'
  const notes = [
    {
      path: 'a.md',
      line: 19,
      text: '\r\n' + ('  ' + text + '  \r\n').repeat(100001),
    },
    { path: 'b.md', line: 2, text: '要約\n\t' + text },
  ]
  const { entries, tokens, corpus } = batchCatalog(notes)
  expect(previewCatalog(notes)).toEqual({ count: 100002, tokens })
  expect(tokens).toBe(estimateTokens(corpus))
  const ids = [1, 4096, 4097, 100000, 100001, 100002]
  expect(selectedExcerpts(entries, ids)).toEqual(
    ids.map((id) =>
      id === 100002
        ? { path: 'b.md', line: 3, text }
        : { path: 'a.md', line: 19 + id, text },
    ),
  )
  const groups = JSON.parse(corpus)
  expect(groups[1].passages[0]).toEqual([4097, text])
  expect(groups.at(-1).passages.at(-1)).toEqual([100002, text])
})
test('oversized catalogs still fall back without truncating the input', async () => {
  const { batchCatalog, previewCatalog } = await import('./vault.mjs')
  const notes = [
    { path: 'a.md', line: 1, text: 'repeatable data\n'.repeat(300001) },
  ]
  expect(previewCatalog(notes).reason).toBe('Over 300,000 passages')
  expect(batchCatalog(notes)).toBeNull()
})

test('dense candidate list preserves a late source and a limiting passage without extra calls', async () => {
  const { extract } = await import('./app.mjs')
  const docs = [
    {
      path: 'log.md',
      line: 1,
      text: Array.from(
        { length: 20 },
        (_, i) => 'Customer queue report for week ' + (i + 1),
      ).join('\n'),
    },
    {
      path: 'test.md',
      line: 12,
      text: 'A second site tested the alternate queue.',
    },
    {
      path: 'log.md',
      line: 50,
      text: 'The second site is closed on Saturday.',
    },
    {
      path: 'unused.md',
      line: 1,
      text: 'This was not nominated by the model.',
    },
  ]
  let count = 0
  const batch = await extract(
    { notes: docs, lens: 'discover', consent: true },
    undefined,
    undefined,
    {},
    async () => {
      count++
      return {
        indices: Array.from({ length: 22 }, (_, i) => i + 1),
        exceptions: [22, 22, 999],
      }
    },
  )
  expect(count).toBe(1)
  expect(batch.length).toBe(16)
  expect(batch[0].line).toBe(1)
  expect(batch.slice(-2)).toEqual([docs[1], { ...docs[2], constraint: true }])
  expect(batch.some((n) => n.path === 'unused.md')).toBe(false)
  const responses = [
    { ideas: ['A'] },
    {
      ...result,
      support: [
        { id: 1, kind: 'statement', concept: 'queue' },
        { id: 15, kind: 'statement', concept: 'trial' },
      ],
      against: [{ id: 16 }],
    },
  ]
  const report = await discover(
    batch,
    1,
    () => responses.shift(),
    'discover',
    [],
  )
  expect(report).toContain('test.md:12')
  expect(report).toContain('− log.md:50')
})
test('translated files and copied wording do not displace distinct evidence', async () => {
  const { batchCatalog, selectedExcerpts } = await import('./vault.mjs')
  const notes = Array.from({ length: 18 }, (_, i) => ({
    path: i + '.md',
    line: 1,
    text: 'A unique statement number ' + i,
  }))
  notes[0].path = 'en/plan.md'
  notes[1].path = 'ja/plan.md'
  notes[2].text = notes[0].text.replaceAll(' ', '  ')
  const { entries } = batchCatalog(notes)
  const ids = notes.map((_, i) => i + 1)
  expect(selectedExcerpts(entries, ids)).toEqual([notes[0], ...notes.slice(3)])
  expect(selectedExcerpts(entries, [1, 2, 3])).toEqual(notes.slice(0, 3))
  expect(() => selectedExcerpts(entries, ids, 'invalid')).toThrow(
    'Invalid extraction',
  )
})
test('exceptions-only nominations survive exact lookup even without a matching primary ID', async () => {
  const { batchCatalog, selectedExcerpts } = await import('./vault.mjs')
  const notes = Array.from({ length: 24 }, (_, i) => ({
    path: i + '.md',
    line: 1,
    text: 'Distinct source number ' + i,
  }))
  const { entries } = batchCatalog(notes)
  const refs = selectedExcerpts(entries, [22, 21, 24, 20, 1], [23, 23, 777])
  expect(refs.length).toBe(6)
  expect(refs.at(-1)).toEqual({ ...notes[22], constraint: true })
  expect(
    selectedExcerpts(
      entries,
      Array.from({ length: 20 }, (_, i) => i + 1),
      [23],
    ).at(-1),
  ).toEqual({ ...notes[22], constraint: true })
})
test('constraint flags survive duplicate passages, verified checkpoints and full exports', async () => {
  const { combine, validateExtractions, offlineExplorer, readExplorer } =
    await import('./vault.mjs')
  const { render } = await import('./report.mjs')
  const ref = {
    path: 'rule.md',
    line: 1,
    text: 'Check ID before release <script>',
  }
  const flagged = { ...ref, constraint: true }
  expect(combine([[ref], [flagged]]).notes).toEqual([flagged])
  expect(ref.constraint).toBeUndefined()
  const other = { ...ref, path: 'other.md' }
  expect(
    combine(
      [[other, flagged]],
      new TextEncoder().encode(JSON.stringify([flagged])).length,
    ),
  ).toEqual({ notes: [flagged], omitted: 1 })
  expect(combine([[other, flagged]]).notes).toEqual([other, flagged])
  const result = await validateExtractions(
    {
      format: 'serendipity-extractions-v1',
      collection: 'x',
      batches: [[flagged]],
    },
    'x',
    [new Blob([JSON.stringify([ref])])],
    new AbortController().signal,
  )
  expect(result).toEqual([[0, [flagged]]])
  const html = render('claim', 1, new Date(), 'ja', [ref])
  expect(html).toContain('確認が必要な制約')
  expect(html).toContain('&lt;script&gt;')
  const saved = await offlineExplorer('', 'demo', 'claim', [], false, [], [ref])
  expect(readExplorer(saved).constraints).toEqual([ref])
  expect(() => readExplorer(saved.replace('"line":1', '"line":0'))).toThrow()
})
test('portable language is restricted to supported locales and leaves the payload intact', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const make = (language) =>
    offlineExplorer('', 'demo', 'claim', [], false, [], [], language)
  const ja = await make('ja')
  expect(ja).toContain('<html lang="ja">')
  expect(await make('ja" onclick="')).toContain('<html lang="en">')
  expect(readExplorer(ja)).toEqual(readExplorer(await make('en')))
})

test('input ablations keep complete chains distinct from missing conditions', async () => {
  const { ablate } = await import('./replay.mjs')
  const run = (name) =>
    Object.fromEntries(
      ablate(name, ['full', 'hybrid', 'iterative']).map((r) => [r.method, r]),
    )
  const base = run('base')
  expect(base.full.links).toBe(3)
  expect(base.oracle.records).toBe(9)
  expect(run('reverse').full.links).toBe(3)
  expect(run('decoys').full.passages).toBe(9)
  expect(run('repeat').rare.links).toBe(2)
  expect(run('absent').oracle.links).toBe(2)
  expect(run('absent').full.passages).toBe(8)
})

test('fusion and query expansion use distinct, bounded, original passages', async () => {
  const { compareInput } = await import('./vault.mjs')
  const notes = Array.from({ length: 25 }, (_, i) => ({
    path: i + '.md',
    line: 1,
    text: 'lending ' + i + ' offline tablet access.',
  }))
  for (const method of ['hybrid', 'iterative']) {
    const output = compareInput(notes, 'lending', method)
    expect(output.length).toBe(8)
    expect(new Set(output.map((n) => n.path)).size).toBe(8)
    for (const n of output) expect(notes).toContainEqual(n)
    expect(compareInput(notes, 'nonexistent', method)).toEqual([])
  }
})

test('each discovery lens requests its own follow-up without treating a proposed pilot as proof', async () => {
  const { discover } = await import('./serendipity.mjs')
  for (const [lens, instruction] of [
    ['discover', 'the overlooked question tested'],
    ['blindspots', 'the decision that must be reconsidered'],
    ['chances', 'unresolved blockers'],
  ]) {
    const prompts = []
    await discover(
      [
        { path: 'a', text: 'a' },
        { path: 'b', text: 'b' },
      ],
      1,
      async (prompt) => {
        prompts.push(prompt)
        return prompts.length === 1
          ? { ideas: ['test idea'] }
          : { support: [], against: [] }
      },
      lens,
      [],
    )
    expect(prompts[1]).toContain(instruction)
  }
})

test('a review changing topics is held for inspection while shared evidence alone remains valid', async () => {
  const { discover, displacedReview } = await import('./serendipity.mjs')
  const previous = 'Washable coating reduces library barcode errors'
  const current = 'Can theatre pickups follow seat order?'
  expect(displacedReview(current, previous, [])).toBe(false)
  expect(displacedReview(current, 'Library', [previous])).toBe(false)
  expect(displacedReview(current, 'Theatre seat order', [previous])).toBe(false)
  expect(displacedReview(current, previous, [previous])).toBe(true)
  const notes = [
    { path: 'a.md', text: 'Library barcode errors increase in fog.' },
    { path: 'b.md', text: 'A washable coating reduces fog.' },
  ]
  const review = {
    title: previous,
    support: notes.map((n) => ({
      path: n.path,
      quote: n.text,
      kind: 'statement',
    })),
    against: [],
    assessment: 'Limitations',
    experiment: 'Compare errors',
  }
  const pending = [],
    profiles = []
  const responses = [
    { ideas: [previous, current, 'Test another library barcode coating'] },
    review,
    review,
    review,
  ]
  const report = await discover(
    notes,
    3,
    async () => responses.shift(),
    'discover',
    [],
    profiles,
    [],
    pending,
  )
  expect(profiles).toHaveLength(2)
  expect(pending).toHaveLength(1)
  expect(pending[0].position).toBe(2)
  expect(pending[0].reason).toContain('different candidate')
  expect(report).not.toContain(current)
  expect(report).toContain('Test another')
})

test('recorded product counts separate exact quotes from distinct connections', async () => {
  const { scoreProduct } = await import('./linkage-study.mjs')
  const saved = await Bun.file(
    import.meta.dir + '/docs/linkage-runs.json',
  ).json()
  const result = scoreProduct(saved.product.report)
  expect(result.exact).toBe(9)
  expect(result.links).toEqual([0, 2])
  expect(result.repeated).toEqual([[1, 2]])
  expect(scoreProduct('').ideas).toBe(0)
  expect(
    scoreProduct(saved.product.report.replace(':12  “', ':1  “')).exact,
  ).toBe(8)
})

import { evidenceNetwork } from './vault.mjs'
import {
  conditions,
  stressFixture,
  scoreStress,
  stressInput,
  packet,
} from './stress.mjs'

test('integrity distinguishes shared citations, identifiers and chronology', () => {
  const cite = { path: 'Archive-1/a', quote: 'A7 in 2020', sign: '+' }
  const other = { path: 'Archive-2/a', quote: 'B1 in 2024', sign: '+' }
  const card = { index: 0, profile: {}, claim: 'A8', citations: [cite, other] }
  const { sets, frontier } = evidenceNetwork([
    card,
    {
      ...card,
      index: 1,
      profile: { earlierYear: 2024, laterYear: 2020 },
      citations: [cite, other, { ...cite, sign: '−' }],
    },
  ])
  expect(frontier[0].mixed).toBe(true)
  expect(sets[0].archives.size).toBe(2)
  expect(sets.map((s) => s.status)).toEqual([
    'Check identifiers',
    'Check chronology',
  ])
})
test('stress controls enforce abstention and original source identity', () => {
  for (const name of conditions) {
    const sample = stressFixture(name)
    const input = stressInput(sample, 'full')
    const excerpts = sample.facts.map((quote) => ({
      quote,
      index: input.find((n) => n.text.split('\n').includes(quote)).index,
    }))
    const ideas =
      sample.expected === 'UNKNOWN'
        ? []
        : [{ claim: sample.expected, excerpts }]
    expect(scoreStress(sample, input, { ideas }).verified).toBe(true)
    expect(
      scoreStress(sample, input, {
        ideas: [{ claim: 'ALLOW', excerpts: excerpts.slice(1) }],
      }).verified,
    ).toBe(false)
    if (ideas.length) {
      excerpts[0].index = -1
      expect(scoreStress(sample, input, { ideas }).verified).toBe(false)
    }
  }
  const sample = stressFixture(conditions[0])
  expect(packet(sample, 'full').hash).not.toEqual(
    packet(sample, 'keyword').hash,
  )
})
test('new discovery modes retain a verified demo in both languages', async () => {
  for (const lens of ['chains', 'challenge'])
    for (const language of ['ja', 'en']) {
      const result = await analyze({ demo: true, count: 1, lens, language })
      expect(result.profiles.length).toBe(1)
    }
})

import { compareStress } from './stress.mjs'
test('comparisons reject mismatched packets and keep missing costs unknown', () => {
  const s = stressFixture('Negative control'),
    task = packet(s, 'full')
  const row = { hash: task.hash, model: 'fixture', ideas: [], ms: 40 }
  expect(
    compareStress(s, task, [row, { ...row, ms: 60, usd: 0 }])[0],
  ).toMatchObject({ meanMs: 50, verified: 2, usd: null })
  expect(() => compareStress(s, task, [{ ...row, hash: 'other' }])).toThrow()
})

import { chainGap, constraintCandidates } from './serendipity.mjs'
import { pollRetained } from './vault.mjs'

test('connected paths require literal adjacent anchors and an applicability role', () => {
  const refs = [
    'request for East',
    'East assigned A7',
    'A7 needs Jade',
    'Jade authorized',
  ].map((quote, i) => ({
    quote,
    path: i + '.md',
    concept: ['observation', 'mechanism', 'condition', 'solution'][i],
  }))
  const links = ['East', 'A7', 'Jade']
  expect(chainGap(refs, links)).toBe('')
  expect(chainGap(refs.slice(1), links.slice(1))).toContain('observation')
  expect(chainGap(refs, ['East', 'A8', 'Jade'])).toContain(
    'mechanism → condition',
  )
  expect(chainGap(refs, undefined)).toContain('Missing links')
  expect(
    chainGap(
      refs.map((r) => ({ ...r, quote: r.quote.replace('A7', 'A71') })),
      links,
    ),
  ).toContain('Missing link')
  expect(
    chainGap(
      refs.map((r) =>
        r.concept === 'condition' ? { ...r, concept: 'alternative' } : r,
      ),
      links,
    ),
  ).toContain('condition')
  const ja = refs.map((r, i) => ({
    ...r,
    quote: ['東港の依頼', '東港でA7を指定', 'A7は許可が必要', '許可を得た'][i],
  }))
  expect(chainGap(ja, ['東港', 'A7', '許可'])).toBe('')
  for (const stage of ['chainIds', 'chainReview'])
    expect(
      payload('check', '[]', stage).response_format.json_schema.schema.required,
    ).toContain('anchors')
})
test('gap checks reject misplaced quotes and retain uncertainty when roles conflict', async () => {
  const text = 'A7 requires a current permit.'
  const data = await constraintCandidates(
    [
      { path: 'private.md', text },
      { path: 'other.md', text: 'Not a rule.' },
    ],
    'What links A7 to the permit?',
    (task, body, s, u, stage) => {
      expect(stage).toBe('gap')
      expect(body).not.toContain('private.md')
      return {
        excerpts: [
          { index: 1, quote: text, status: 'supports' },
          { index: 0, quote: text, status: 'supports' },
          { index: 0, quote: text, status: 'opposes' },
          { index: 0, quote: 'A new condition', status: 'supports' },
        ],
      }
    },
    true,
  )
  expect(data.excerpts).toEqual([
    { path: 'private.md', text, line: 1, status: 'uncertain' },
  ])
})
test('local recovery keeps empty batches, stops on missing, times out and respects cancellation', async () => {
  const controller = new AbortController()
  const run = (fn) => pollRetained(fn, controller.signal, async () => {})
  const jobs = [{ state: 'running' }, { state: 'ready', result: [] }]
  expect(await run(() => jobs.shift())).toEqual([])
  let calls = 0
  expect(
    await run(() => {
      calls++
      return { state: 'missing' }
    }),
  ).toBeUndefined()
  expect(calls).toBe(1)
  expect(
    await run(() => {
      calls++
      throw new TypeError('offline')
    }),
  ).toBeUndefined()
  expect(calls).toBe(8)
  controller.abort()
  await expect(
    run(() => {
      calls++
    }),
  ).rejects.toThrow()
  expect(calls).toBe(8)
})

import { auditStress } from './stress.mjs'
test('saved stress packets distinguish incomplete chains and undecidable transport failures', async () => {
  const baseline = await Bun.file('docs/stress-savant-dec12.json').json()
  const paired = await Bun.file('docs/stress-paired-dec12.json').json()
  const rows = auditStress(baseline)
  expect(rows).toHaveLength(60)
  expect(rows.filter((r) => r.failed)).toHaveLength(2)
  expect(
    rows.filter((r) => r.correct && !r.verified).map((r) => r.key),
  ).toEqual(['1000000-2'])
  expect(rows.filter((r) => !r.failed && !r.correct).map((r) => r.key)).toEqual(
    ['32000-7', '512000-7', '2000000-7'],
  )
  expect(auditStress(paired).filter((r) => r.verified)).toHaveLength(14)
  baseline.rows[0].hash = 'tampered'
  expect(() => auditStress(baseline)).toThrow('Input mismatch')
}, 30000)

test('unverified assumptions carry a focused question without promoting it to evidence', async () => {
  const { offlineExplorer, readExplorer } = await import('./vault.mjs')
  const question = 'Does the permit cover A7? </script><img src=x>'
  const pending = [],
    profiles = []
  const report = await discover(
    notes,
    1,
    (task, body, stage) =>
      stage === 'plan'
        ? { ideas: ['Check A7'] }
        : { question, support: [], against: [] },
    'chains',
    [],
    profiles,
    [],
    pending,
  )
  expect(profiles).toHaveLength(0)
  expect(pending[0].followUp).toBe(question)
  expect(pending[0].verifiedSupport).toEqual([])
  const html = await offlineExplorer(
    '',
    'Test',
    report,
    profiles,
    false,
    pending,
  )
  expect(html).not.toContain(question)
  expect(readExplorer(html).pending[0].followUp).toBe(question)
})

test('drug comparisons keep only spans from each verified passage', async () => {
  const profiles = []
  const stages = []
  await discover(notes, 1, (_, __, stage) => {
    stages.push(stage)
    if (stage === 'plan') return { ideas: ['Example'] }
    return {
      ...result,
      support: [{ ...entry, population: 'one', outcome: 'two' }, result.support[1]],
      against: [entry, { path: 'a', quote: 'one', adjustment: 'one', design: 5 }],
    }
  }, 'drug', [], profiles)
  expect(stages).toEqual(['plan', 'drugReview'])
  expect(profiles[0]).toEqual({
    lens: 'drug',
    studyKeys: ['a:2  “two”', 'b:1  “three”', 'a:1  “one”'],
    population: ['', '', ''],
    design: ['', '', ''],
    outcome: ['two', '', ''],
    adjustment: ['', '', 'one'],
    cohort: ['', '', ''],
    year: ['', '', ''],
  })
})

test('drug reassessment retains the question and verifies cohort and date fields', async () => {
  const profiles = []
  const records = [
    { path: 'a', text: '2010 Registry A' },
    { path: 'b', text: '2024 Registry A' },
  ]
  const question = 'Does the earlier finding hold?'
  await discover(records, 1, (task, _, stage) => {
    expect(task).toContain(question)
    if (stage === 'plan') return { ideas: ['Review'] }
    return {
      ...result, gap: 'Independent cohort missing', nextQuery: 'registry replication',
      disagreement: 'Unclear', reassessment: 'Same registry',
      support: records.map(({ path, text }) => ({
        path, quote: text, year: '2010', cohort: 'Registry A',
      })),
    }
  }, 'drug', [], profiles, [], [], question)
  expect(profiles[0]).toMatchObject({
    originalQuestion: question, cohort: ['Registry A', 'Registry A'],
    year: ['2010', ''], gap: 'Independent cohort missing', nextQuery: 'registry replication',
  })
})

import { discoveryPortfolio, passageCoverage } from './vault.mjs'
test('portfolio detects transitive overlaps, opposing roles and similar claims', () => {
  const cards = [
    [['a', 'NCT01234567', '+'], ['b','NCT01234567 PMID:1234','+']],
    [['c', 'PMID:1234', '−']],
    [['d', 'NCT01234568', '+']],
  ].map((refs, index) => ({
    index, claim: index < 2 ? 'The same decision' : 'Another topic',
    profile: {}, citations: refs.map(([path, quote, sign]) => ({ path, quote, sign })),
  }))
  const rows = discoveryPortfolio(cards)
  expect(rows[0].support.size).toBe(1)
  expect(rows[0].conflicts).toEqual([1])
  expect(rows[0].cluster).toBe(rows[1].cluster)
  expect(rows[2].conflicts).toEqual([])
})
test('local coverage requires the exact source, line and passage', () => {
  const refs = [1,2,3].map(num => ({ path:'a', num:String(num), quote:'two' }))
  expect(passageCoverage(notes, refs)).toEqual([false,true,false])
  expect(passageCoverage([{ path:'a', text:'two', line:3 }], refs)).toEqual([false,false,true])
})
test('three to seven connected roles retain mandatory anchors', () => {
  const roles = ['observation','mechanism','condition','constraint','alternative','solution','outcome']
  const refs = roles.map((concept,i) => ({ concept,path:String(i),quote:'Link'+i+' to Link'+(i+1) }))
  for (const n of [3,7]) expect(chainGap(refs.slice(0,n),roles.slice(1,n).map((_,i) => 'Link'+(i+1)))).toBe('')
  expect(chainGap(refs.slice(0,2),['Link1'])).toContain('roles')
})

test('paired evidence distinguishes retrieval loss, missed citations and no-call controls', async () => {
  const { pairedEvidence, checkedPatentStudy } = await import('./replay.mjs')
  const patents = checkedPatentStudy(await Bun.file('docs/patent-study-results.json').json())
  const literature = await Bun.file('docs/literature-results.json').json()
  const pairs = [...pairedEvidence(patents), ...pairedEvidence(literature)]
  expect(pairs).toHaveLength(22)
  const counts = {}
  for (const outcome of pairs.flatMap(p => p.outcomes))
    counts[outcome] = (counts[outcome] || 0) + 1
  expect(counts).toEqual({ both: 53, outside: 14, present: 4, ranked: 1, skipped: 4 })
  literature.rows.reverse()
  expect(pairedEvidence(literature)).toEqual(pairs.slice(16))
  literature.rows[0] = literature.rows[1]
  expect(() => pairedEvidence(literature)).toThrow()
})

test('model comparisons reject stale or duplicate results and isolate common requests', async () => {
  const { compare } = await import('./model-comparison.mjs')
  const a = { id: 'a-full', digest: 'a', saved: [true,false], score: data => data }
  const b = { ...a, id: 'b-full', digest: 'b' }
  const first = { id: a.id, digest: a.digest, model: 'gpt-6.3-astra', data: [false,true] }
  const second = { ...first, model: 'claude-opus-5-5', data: [true,false] }
  const { summary } = await compare([a,b], [first, second, { ...first, id: b.id, digest: b.digest }])
  expect(summary[0].paired).toEqual({ both: 0, savant: 2, other: 2, neither: 0 })
  expect(summary[0].threeModelSubset).toEqual({ both: 0, savant: 1, other: 1, neither: 0 })
  expect(summary[1].paired).toBeNull()
  for (const replies of [[first, first], [{ ...first, digest: 'b' }], [{ ...first, model: 'unknown' }]])
    await expect(compare([a,b], replies)).rejects.toThrow()
})

import {offlineExplorer,readExplorer,studyCaution as caution,conditionCheck as compareStudyConditions} from './vault.mjs'
import {reviewMarker as articleMarker} from './targets.mjs'

test('a study aim and a tagged review stay visible without becoming separate primary findings',async()=>{
  const source=[
    {path:'External/a.txt',text:'In this study, we analysed the correlation between two variables.'},
    {path:'External/b.txt',text:articleMarker+'\nThe review reports higher counts.'},
  ]
  const support=source.map(({path,text})=>({path,quote:text.split('\n').at(-1)}))
  const profiles=[]
  const report=await discover(source,1,(_,__,stage)=>stage==='plan'?{ideas:['Two reports']}:
    {...result,support,confirmRule:'Higher counts',rejectRule:'No change',confirmSpan:'higher counts',rejectSpan:'',ruleVerdict:'supported'},
    'drug',[],profiles)
  const p=profiles[0]
  const refs=support.map((r,i)=>({...r,sign:'+',num:String(i+1)}))
  expect(refs.map(r=>caution(p,r))).toEqual(['aim','review'])
  const checked=compareStudyConditions(p,refs)
  expect(checked.families).toBe(0)
  expect(checked.positive).toHaveLength(0)
  expect(checked.status).not.toBe('supported')
  expect(caution(p,{...refs[1],path:'elsewhere'})).toBe('')
  expect(caution({lens:'business'},refs[0])).toBe('')
  expect(caution(p,{quote:'We analysed the records and found higher counts.'})).toBe('')
  expect(render(report,2,new Date(),'en',[],profiles)).toContain('Possible aim or method')
  const html=await offlineExplorer('','Two reports',report,profiles)
  expect(readExplorer(html).profiles[0].reviewKeys).toEqual(p.reviewKeys)
})

import {readSavantStream} from './subq.mjs'

test('Savant stream ignores reasoning and survives arbitrary UTF-8 and CRLF boundaries',async()=>{
  const chunk=(delta,finish_reason=null)=>'data: '+JSON.stringify({choices:[{index:0,delta,finish_reason}]})+'\r\n\r\n'
  const done='data: [DONE]\r\n'
  const raw=': ping\r\n'+chunk({reasoning:'private'})+chunk({content:'{"text":"日'})+chunk({content:'本語"}'},'stop')
  const bytes=new TextEncoder().encode(raw+'data: {"choices":[],"usage":{"prompt_tokens":9}}\r\n'+done)
  const data=await readSavantStream({body:Array.from(bytes,b=>Uint8Array.of(b))})
  expect(data.usage.prompt_tokens).toBe(9)
  expect(parseReply(data)).toEqual({text:'日本語'})
  expect(JSON.stringify(data)).not.toContain('private')
  for(const part of [raw,chunk({content:'{}'})+done,raw+chunk({content:'extra'})+done,'data: {"error":true}\n'+done])
    await expect(readSavantStream(new Response(part))).rejects.toThrow()
  for(const finish of ['length','refusal','content_filter']){
    const data=await readSavantStream(new Response(chunk({content:'{}',refusal:finish==='refusal'},finish)+done))
    expect(()=>parseReply(data)).toThrow()
  }
})

test('an interrupted response cannot trigger a second submission or return partial JSON',async()=>{
  const gate=createPool(':memory:')
  let attempts=0
  try{
    await expect(complete({key:'fake',signal:new AbortController().signal,
      body:{...payload('plan','text','plan'),stream:true},gate,
      send:async()=>{
        attempts++
        return new Response('data: {"choices":[{"delta":{"content":"{}"},"finish_reason":"stop"}]}\n',
          {headers:{'Content-Type':'text/event-stream'}})
      }})).rejects.toThrow('Connection interrupted')
    expect(attempts).toBe(1)
  }finally{gate.close()}
})

test('stream progress is metadata only and usage survives a successful response',async()=>{
  const gate=createPool(':memory:'), states=[]
  let usage
  try{
    const output=await complete({key:'fake',body:{...payload('plan','text','plan'),stream:true},
      signal:new AbortController().signal,gate,onState:(...state)=>states.push(state),onUsage:value=>{usage=value},
      send:async()=>new Response('data: {"choices":[{"delta":{"content":"{}","reasoning":"secret"},"finish_reason":"stop"}]}\n'+
        'data: {"choices":[],"usage":{"prompt_tokens":57,"completion_tokens":9}}\ndata: [DONE]\n',
        {headers:{'content-type':'text/event-stream; charset=utf-8'}})})
    expect(output).toEqual({})
    expect(states.at(-1)).toEqual(['receiving',0])
    expect(JSON.stringify(states)).not.toContain('secret')
    expect(usage.completion_tokens).toBe(9)
  }finally{gate.close()}
})

import { lexicalSearch, previewLocalSearch, searchBands } from './vault.mjs'

test('local preview reproduces BM25, deduplicates overlapping hits and returns no passage text', async () => {
  const docs = Array.from({length:12}, (_,i) => ({path:i+'.md',text: i < 10 ? 'private apple' : i === 10 ? '私的な図書館' : 'none'}))
  const items = docs.map(n => ({path:n.path,file:new Blob([n.text])}))
  items.push({path:'blank.md',file:new Blob(['  '])})
  const queries = ['apple','apple private','図書']
  const result = await previewLocalSearch(items, queries, undefined, new AbortController().signal)
  expect(result.skipped).toBe(1)
  expect(result.batchCount).toBe(1)
  const bands = searchBands(result.files,8)
  expect(bands.map(b => b.length)).toEqual([9,2,1])
  const paths = lexicalSearch(docs,queries,'bm25').flat().map(n=>n.path)
  expect(new Set(bands[0].map(n=>n.path))).toEqual(new Set(paths))
  expect(bands[1][0].hits[1].rank).toBe(9)
  expect(bands[2][0].path).toBe('11.md')
  expect(searchBands(result.files,Infinity).map(b=>b.length)).toEqual([11,0,1])
  expect(JSON.stringify(result)).not.toContain('private')
})

test('split files count once at their best batch rank, with the original passage line', async () => {
  const items = [{path:'long.md',file:new Blob(['a\n'.repeat(600)+'final'])},{path:'other.md',file:new Blob(['final'])}]
  const { files, batchCount } = await previewLocalSearch(items,['final'],300,new AbortController().signal)
  expect(batchCount).toBeGreaterThan(1)
  expect(files.length).toBe(2)
  expect(files.find(n=>n.path==='long.md').hits[0].line).toBe(601)
})

test('local preview stops on invalid queries, credentials and cancellation', async () => {
  const items = ['plain','secret = test'].map((text,i)=>({path:i+'.md',file:new Blob([text])}))
  const controller = new AbortController()
  const run = q => previewLocalSearch(items,q,undefined,controller.signal)
  await expect(run(['?'])).rejects.toThrow('Enter a search')
  await expect(run(['plain'])).rejects.toThrow('Possible credential')
  controller.abort(new Error('cancelled'))
  await expect(run(['plain'])).rejects.toThrow('cancelled')
})

import { hypothesisPlan } from './vault.mjs'

test('50 hypotheses use ten bounded plans with the whole source set and a resumable estimate',()=>{
  const plan = hypothesisPlan(50)
  const settings = {inputs:[{tokens:952904}], passes:1, count:50, planningCalls:plan.rounds,
    rates:{input:1,output:2,outputTokens:8000},seconds:90}
  expect(estimateRun(settings).calls).toBe(60)
  expect(estimateRun(settings).tokens).toBeGreaterThan(60 * (952904 + 500))
  expect(estimateRun({...settings,savedSteps:10}).tokens).toBe(50 * (952904 + 500))
  expect(estimateRun({...settings,savedSteps:3}).calls).toBe(57)
  const rows=Array.from({length:23},(_,i)=>({path:String(i),text:'x'}))
  for (let i=0;i<10;i++) {
    const {notes,count,previousIdeas=[]}=plan.request(rows,i)
    expect(count).toBe(5)
    expect(previousIdeas.length).toBe(i*5)
    expect(new Set(notes)).toEqual(new Set(rows))
    plan.collect({checkpoint:{ideas: Array.from({length:8},(_,k)=>i+'-'+k)}},i)
  }
  expect(plan.ideas.size).toBe(50)
  expect(plan.reviews).toBe(50)
  expect(plan.rounds).toBe(10)
  expect(hypothesisPlan(8).request(rows,1).count).toBe(3)
  expect(hypothesisPlan(200).rounds).toBe(40)
  for(const count of [1,2,3,5]) expect(hypothesisPlan(count).rounds).toBe(1)
})

test('replayed pages preserve earlier ideas and stop on an exhausted page',()=>{
  for (const last of [{report:'No ideas'},{checkpoint:{ideas:[' A ','B']}}]) {
    const plan=hypothesisPlan(50)
    plan.collect({checkpoint:{ideas:['A','B',' A ']}},0)
    plan.collect(last,1)
    expect(plan.rounds).toBe(2)
    expect([...plan.ideas]).toEqual(['A','B'])
    expect(plan.reviews).toBe(2)
  }
  expect(()=>hypothesisPlan(10).collect({checkpoint:{}},0)).toThrow('Invalid planning')
})

test('a later plan page stopped by reasoning closes planning with the ideas so far',()=>{
  const plan=hypothesisPlan(200)
  const stop={limit:32768,output:32768,reasoning:32766}
  expect(plan.exhausted(stop,0)).toBe(null)
  plan.collect({checkpoint:{ideas:['A','B','C','D','E']}},0)
  expect(plan.exhausted({...stop,output:20000},1)).toBe(null)
  expect(plan.exhausted(undefined,1)).toBe(null)
  const saved=plan.exhausted(stop,1)
  plan.collect(saved,1)
  expect(plan.rounds).toBe(2)
  expect(plan.reviews).toBe(5)
  // A reload replays the saved empty page and reaches the same review order.
  const replay=hypothesisPlan(200)
  replay.collect({checkpoint:{ideas:['A','B','C','D','E']}},0)
  replay.collect(JSON.parse(JSON.stringify(saved)),1)
  expect([replay.rounds,replay.reviews]).toEqual([2,5])
})

test('large plans conserve reasoning space without changing source checks or removing evidence', () => {
  const corpus = JSON.stringify(notes)
  for (const count of [5, 50, 200]) {
    const plan = payload('Find connections', corpus, 'plan', 'session', 'ja', count)
    expect(plan.reasoning_effort).toBe('low')
    expect(plan.max_tokens).toBe(outputBudget)
    expect(plan.messages[1].content).toBe(corpus)
    expect(plan.messages[2].content).toContain('one short sentence')
    expect(plan.response_format.json_schema.name).toBe('plan')
    expect(payload('Review',corpus,'businessReview','session','ja',count))
      .toEqual(payload('Review',corpus,'businessReview','session','ja'))
  }
  expect(payload('Plan',corpus,'plan').reasoning_effort).toBe('high')
  const large = 'x'.repeat(500_000)
  expect(payload('Plan',large,'plan').reasoning_effort).toBe('low')
  expect(payload('Review',large,'businessReview').reasoning_effort).toBe('high')
})

test('a length stop preserves usage but never accepts a partial plan or retries', async () => {
  const gate = createPool(':memory:')
  const usage = {prompt_tokens:953017,completion_tokens:32768}
  let attempts = 0, recorded
  try {
    const run = complete({
      gate, key:'fake', signal:new AbortController().signal, retryTransient:true,
      body:{...payload('Plan','[]','plan',undefined,'ja',50),stream:true},
      onUsage:value=>{recorded=value},
      send:async () => {
        attempts++
        const stop = {choices:[{delta:{content:'{"ideas":["discard"]}'},finish_reason:'length'}],usage}
        return new Response('data: '+JSON.stringify(stop)+'\ndata: [DONE]\n',
          {headers:{'content-type':'text/event-stream'}})
      },
    })
    await expect(run).rejects.toMatchObject({code:'generation_length',limit:32768})
    expect(recorded).toEqual(usage)
    expect(attempts).toBe(1)
  } finally { gate.close() }
})

test('new batches cannot bypass a sleeping reservation and cancelled waiters release their turn', async () => {
  for (const cancel of [false, true]) {
    let busy = true
    const waiters = new Map()
    const sent = []
    const gate = {
      take: () => busy ? { wait: 750, reason: 'inflight' } : { id: crypto.randomUUID() },
      finish() {},
    }
    const first = new AbortController()
    function run(id, signal = new AbortController().signal) {
      return complete({
        key: 'fake',
        body: payload('task', 'content', 'plan'),
        gate,
        signal,
        delay: () => new Promise(resolve => waiters.set(id, resolve)),
        send: async () => {
          sent.push(id)
          return Response.json({ choices: [{ message: { content: '{"ideas":[]}' } }] })
        },
      })
    }
    const pending = run('first', first.signal)
    busy = false
    const later = run('later')
    expect(sent).toEqual([])
    if (cancel) first.abort()
    waiters.get('first')()
    if (cancel) await expect(pending).rejects.toBe(first.signal.reason)
    else await pending
    waiters.get('later')()
    await later
    expect(sent).toEqual(cancel ? ['later'] : ['first', 'later'])
  }
})

test('saved findings map shows partial and complete exports without treating text as HTML', async () => {
  const {savedEvidence} = await import('./vault.mjs')
  const ref = '1 · test/<img src=x>.md\n<script>bad()</script>\nQuote role'
  const legacy = 'Business · Question\n2 / 38 completed\nNotice\n\n3 / 38\nClaim\nAssessment\nHow to test it\nTest\n\n'+ref
  const {html} = savedEvidence(legacy)
  expect(html).toContain('Batch 3 / 38')
  expect(html).toContain('2 / 38 completed')
  expect(html).not.toContain('<script>')
  expect(html).not.toContain('<img')
  const current = 'Demo\n1 / 1 回完了\n注意\n\n\n提案\ncontradicted\n説明\n検証方法\n手順\n\n'+ref+'\n\n'+ref+'\n\n送信履歴\nprivate'
  const {body} = savedEvidence(current.replaceAll('\n','\r\n'),true)
  expect(body).toContain('反証あり')
  expect(body).not.toContain('private')
  expect(body.match(/class="mapQuote"/g)).toHaveLength(2)
  expect(savedEvidence(legacy+'\n\n4 / 38\nIdea\nuncertain\nContext\nHow to test it\nTry\n\n'+ref).body).toContain('Finding 2')
  expect(() => savedEvidence('A note')).toThrow()
  expect(() => savedEvidence(legacy.split(ref)[0])).toThrow()
})

test('structured validation plans are readable without dropping unknown fields or trusting HTML', async () => {
  const {displayPlan} = await import('./vault.mjs')
  const plan = '{"design":"Compare <img>","rejection":"No change"}'
  expect(displayPlan(plan, true)).toBe('検証の設計\nCompare <img>\n\n仮説を棄却する条件\nNo change')
  const html = render('Claim\nTest · ' + plan, 1)
  expect(html).toContain('Study design<br>Compare &lt;img&gt;<br><br>Rejection criteria<br>No change')
  for (const raw of ['Plain text', '{broken', '{"design":"a","other":"b"}', '{"design":42}'])
    expect(displayPlan(raw, false)).toBe(raw)
})

test('legacy structured assessments and named plans render as readable escaped text', async () => {
  const {displayPlan, displayAssessment} = await import('./vault.mjs')
  const assessment = JSON.stringify({rationale:'Check <img>', evidence:'Low', confirmRule:'Observed', rejectRule:'Absent'})
  const plan = JSON.stringify({name:'Review', description:'Compare <script>', confirmRule:'Matches', rejectRule:'Differs'})
  const legacy = JSON.stringify({rationale:'impact=Medium（A）、evidence=Low（B）'})
  expect(displayAssessment(legacy, true)).toBe('期待される効果 · 中（A）\n根拠 · 低（B）')
  expect(displayAssessment(legacy, false)).toBe('impact=Medium（A）、evidence=Low（B）')
  expect(displayAssessment(assessment, true)).toContain('支持する条件 · Observed')
  expect(displayPlan(plan, true)).toContain('棄却する条件\nDiffers')
  expect(displayAssessment('{"rationale":[]}', true)).toBe('{"rationale":[]}')
  const html = render('Claim\nAssessment · ' + assessment + '\nTest · ' + plan, 1)
  expect(html).toContain('Check &lt;img&gt;')
  expect(html).toContain('Compare &lt;script&gt;')
  expect(html).not.toContain('Check <img>')
  expect(html).not.toContain('Compare <script>')
  expect(html).not.toContain('"rationale"')
})

test('report search keeps assessment and plan labels in both languages', async () => {
  const {reportSearchText, searchTerms} = await import('./vault.mjs')
  const lines = [
    'Assessment · {"rationale":"A","confirmRule":"Support"}',
    'Test · {"design":"Study","rejection":"Reject"}',
  ]
  const fields = reportSearchText(lines)
  expect(searchTerms('Confirmation criteria 検証の設計')(fields)).toBe(true)
  expect(searchTerms('支持する条件 Rejection criteria')(fields)).toBe(true)
  expect(searchTerms('支持する条件 missing')(fields)).toBe(false)
})
