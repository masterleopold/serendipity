import { limits, outputBudget, responseLimit } from './subq.mjs'

const minute = 60000

// IndexedDB serializes overlapping read/write transactions across workers and tabs.
// Do not admit a request until its reservation commits, even in a dedicated worker.
function transaction(update, readOnly) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('serendipity-savant-1.4', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('capacity')
    open.onerror = () => reject(Error('Cannot open request capacity storage. Check browser site data permissions.'))
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('capacity', readOnly ? 'readonly' : 'readwrite')
        const store = tx.objectStore('capacity')
        const request = store.get('reservations')
        let result
        tx.onabort = () => reject(Error('Cannot update request capacity. Check browser site data permissions.'))
        tx.oncomplete = () => resolve(result)
        request.onsuccess = () => {
          const state = request.result ?? { slots: [], until: 0 }
          result = update(state)
          if (!readOnly) store.put(state, 'reservations')
        }
      } catch (error) {
        reject(error)
      } finally {
        // Closing waits for this transaction and avoids stale connections on resume.
        db.close()
      }
    }
  })
}

function snapshot({ slots, until }, now) {
  const start = now - (now % minute)
  const used = { rpm: 0, input: 0, output: 0, total: 0, active: 0, inflight: 0 }
  const reservations = []
  const recent = []
  for (const slot of slots) {
    if (slot.started >= start) {
      used.rpm++
      used.input += slot.input
      used.output += slot.output
    }
    if (slot.expires > now) {
      reservations.push({ age: now - slot.started, input: slot.input })
      used.active++
      used.inflight += slot.input
    }
    if (slot.ratio && slot.started > now - 30 * minute) recent.push(slot)
  }
  used.total = used.input + used.output
  const samples = recent.sort((a, b) => b.started - a.started).slice(0, 8)
  const ratio = samples.reduce((sum, s) => sum + s.ratio, 0)
  return {
    used,
    reservations: reservations.sort((a, b) => b.age - a.age),
    limits,
    reset: start + minute,
    blocked: Math.max(0, until - now),
    factor: samples.length ? Math.min(1.3, Math.max(0.85, (ratio / samples.length) * 1.1)) : 1,
  }
}

function tokenCount(value, fallback) {
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback
}

export function createPool(clock = Date.now, transact = transaction) {
  return {
    snapshot: () => transact((state) => snapshot(state, clock()), true),
    take(estimate, deadline = responseLimit) {
      return transact((state) => {
        const now = clock()
        state.slots = state.slots.filter((slot) => slot.expires > now || slot.started >= now - 30 * minute)
        const { used, reset, blocked, factor } = snapshot(state, now)
        const input = Math.min(3990000, Math.ceil(estimate * factor))
        if (blocked) return { wait: blocked, reason: 'cooldown' }
        if (used.active >= limits.active) return { wait: 750, reason: 'slots' }
        if (used.inflight + input > limits.inflight) return { wait: 750, reason: 'inflight' }
        if (
          used.rpm >= limits.rpm ||
          used.input + input > limits.input ||
          used.output + outputBudget > limits.output ||
          used.total + input + outputBudget > limits.total
        ) return { wait: Math.min(1500, reset - now + 50), reason: 'minute' }
        const id = crypto.randomUUID()
        state.slots.push({ id, started: now, input, output: outputBudget, expires: now + deadline + minute })
        return { id }
      })
    },
    finish(id, estimate, usage, rejected = false) {
      return transact((state) => {
        if (rejected) {
          state.slots = state.slots.filter((slot) => slot.id !== id)
          return
        }
        const slot = state.slots.find((slot) => slot.id === id)
        if (!slot) return
        // Usage is external input. Persist only validated counters, never the object.
        const input = tokenCount(usage?.prompt_tokens, null)
        slot.expires = 0
        slot.input = input ?? slot.input
        slot.output = tokenCount(usage?.completion_tokens, slot.output)
        if (input && estimate > 10000) slot.ratio = input / estimate
      })
    },
    pause(ms) {
      return transact((state) => {
        state.until = Math.max(state.until, clock() + ms)
      })
    },
  }
}

let shared
export function pool() {
  return shared ??= createPool()
}

export function sleep(ms, value, { signal } = {}) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve(value)
    }, ms)
    function abort() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal?.addEventListener('abort', abort, { once: true })
  })
}

// Some WebKit versions expose getReader without an async iterator.
export async function* streamChunks(body) {
  const reader = body.getReader()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return
      yield value
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

// The single-script landing page shares the worker's reservations without loading the full engine.
export function quickPoolSource() {
  return `const capacity = (() => {
    const limits=${JSON.stringify(limits)},minute=${minute},responseLimit=${responseLimit}
    ${transaction}
    ${snapshot}
    ${tokenCount}
    ${createPool}
    return createPool()
  })()`
}
