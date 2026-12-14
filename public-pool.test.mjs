import { expect, test } from 'bun:test'
import { createPool as nativePool, limits, outputBudget, retryAfterMs } from './subq.mjs'
import { createPool, sleep, streamChunks } from './public-pool.mjs'

function fixture(start = 120000) {
  let now = start
  const state = { slots: [], until: 0 }
  const clock = () => now
  const tab = () => createPool(clock, async (update) => update(state))
  return { state, tab, clock, advance: (ms) => { now += ms } }
}

test('tabs share slots, honor the longest cooldown and clear rejected requests', async () => {
  const { tab, advance } = fixture()
  const first = tab(), second = tab()
  const reservations = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? first : second).take(500)))
  const accepted = reservations.filter((r) => r.id)
  expect(accepted).toHaveLength(limits.active)
  expect(reservations.at(-1)).toEqual({ wait: 750, reason: 'slots' })
  await first.pause(60000)
  await second.pause(1000)
  await first.finish(accepted[0].id, 500, undefined, true)
  expect((await second.snapshot()).used.rpm).toBe(limits.active - 1)
  advance(5000)
  expect(await tab().take(1000)).toEqual({ wait: 55000, reason: 'cooldown' })
  advance(55000)
  expect((await second.take(1000)).id).toBeDefined()
  expect((await first.snapshot()).used.active).toBe(limits.active)
})

test('browser capacity matches SQLite across resets, reconciliation, calibration and expiry', async () => {
  const { tab, clock, advance } = fixture(59000)
  const native = nativePool(':memory:', clock)
  const browser = tab()
  const compare = async () => expect(await browser.snapshot()).toEqual(native.snapshot())
  async function take(input, deadline) {
    const left = await browser.take(input, deadline)
    const right = native.take(input, deadline)
    if (!right.id) expect(left).toEqual(right)
    else expect(left.id).toBeDefined()
    await compare()
    return async (usage) => {
      await browser.finish(left.id, input, usage)
      native.finish(right.id, input, usage)
      await compare()
    }
  }
  try {
    const finish = await take(3200000)
    await take(2000000)
    advance(2000)
    await take(2000000)
    await finish({ prompt_tokens: 1900000, completion_tokens: 8000 })
    for (let i = 1; i <= 10; i++) {
      advance(1)
      await (await take(20000))({ prompt_tokens: i * 3000, completion_tokens: 200 })
    }
    await (await take(3000000))()
    await take(1000000)
    expect((await browser.take(1000000)).reason).toBe('minute')
    advance(30 * 60000)
    await take(1000, 240 * 60000)
    advance(240 * 60000)
    await compare()
    expect((await browser.snapshot()).used.active).toBe(1)
    advance(60000)
    await compare()
    expect((await browser.snapshot()).used.active).toBe(0)
  } finally {
    native.close()
  }
})

test('no prompt, external strings or reservation IDs reach the monitor', async () => {
  const { tab, state } = fixture()
  const gate = tab()
  const { id } = await gate.take(500)
  expect(JSON.stringify(await gate.snapshot())).not.toContain(id)
  await gate.finish(id, 500, { prompt_tokens: 'secret', completion_tokens: -1, extra: 'secret' })
  expect(JSON.stringify(state)).not.toContain('secret')
  expect((await gate.snapshot()).used.total).toBe(500 + outputBudget)
})

test('abort interrupts retry waits and an early stream exit releases the reader', async () => {
  const controller = new AbortController()
  const waiting = sleep(60000, undefined, { signal: controller.signal })
  controller.abort()
  await expect(waiting).rejects.toBe(controller.signal.reason)
  await expect(sleep(60000, undefined, { signal: controller.signal })).rejects.toBe(controller.signal.reason)
  await expect(sleep(0, 42)).resolves.toBe(42)
  let cancelled = false
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array([1])) },
    cancel() { cancelled = true },
  })
  for await (const chunk of streamChunks(stream)) {
    expect(chunk[0]).toBe(1)
    break
  }
  expect(stream.locked).toBe(false)
  expect(cancelled).toBe(true)
})

test('Retry-After accepts seconds or a future HTTP date without trusting invalid values', () => {
  const now = Date.UTC(2026,11,14)
  expect(retryAfterMs('120',now)).toBe(120000)
  expect(retryAfterMs(new Date(now+91000).toUTCString(),now)).toBe(91000)
  for (const header of [undefined,null,'','bad',new Date(now-1000).toUTCString(),'99999999999999999999999999'])
    expect(retryAfterMs(header,now)).toBe(0)
})

test('a quick request reserves room for the full output and waits for competing work', async () => {
  const {tab,advance} = fixture()
  const full=tab(), quick=tab()
  const reserved = await full.take(2500000)
  expect((await quick.take(2100000,600000)).reason).toBe('inflight')
  await full.finish(reserved.id,2500000,{prompt_tokens:2500000,completion_tokens:300})
  expect((await quick.take(2100000,600000)).reason).toBe('minute')
  advance(60000)
  const slot = await quick.take(2100000,600000)
  expect((await full.snapshot()).used.output).toBe(outputBudget)
  await quick.pause(90000)
  await quick.finish(slot.id,2100000,null,true)
  expect(await full.take(2100000)).toEqual({wait:90000,reason:'cooldown'})
})
