import { describe, it, mock, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

/**
 * Live calendar sync: the throttled sync, the refresh bus, and the poke
 * that keeps Today and the brief current while the app stays open.
 * fetch is stubbed; only the sync endpoint is exercised.
 */

const backing = new Map<string, string>()
const storageStub = {
  getItem: (key: string) => (backing.has(key) ? (backing.get(key) as string) : null),
  setItem: (key: string, value: string) => {
    backing.set(key, value)
  },
  removeItem: (key: string) => {
    backing.delete(key)
  },
}
;(globalThis as { localStorage?: unknown }).localStorage = storageStub
;(globalThis as { sessionStorage?: unknown }).sessionStorage = storageStub

mock.module('./authSession.ts', {
  cache: false,
  exports: {
    withCsrfHeaders: (headers?: HeadersInit) => new Headers(headers),
  },
} as Parameters<typeof mock.module>[1])

let syncCalls = 0
let syncStatus = 200
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input)
  if (url.includes('/api/calendar/sync')) {
    syncCalls += 1
    return new Response(syncStatus === 200 ? '{}' : JSON.stringify({ error: 'nope' }), {
      status: syncStatus,
    })
  }
  return new Response('{}', { status: 404 })
}) as typeof fetch

const {
  syncCalendarNow,
  syncCalendarThrottled,
  pokeCalendar,
  subscribeCalendarRefresh,
  resetCalendarSyncForTests,
} = await import('./calendarClient.ts')

describe('live calendar sync', () => {
  beforeEach(() => {
    syncCalls = 0
    syncStatus = 200
    resetCalendarSyncForTests()
  })

  it('notifies subscribers when a sync lands, and stops after unsubscribe', async () => {
    let notified = 0
    const unsub = subscribeCalendarRefresh(() => {
      notified += 1
    })
    await syncCalendarNow()
    assert.equal(syncCalls, 1)
    assert.equal(notified, 1)
    unsub()
    await syncCalendarNow()
    assert.equal(notified, 1)
  })

  it('throttles repeat syncs inside the gap', async () => {
    assert.equal(await syncCalendarThrottled(60_000), true)
    assert.equal(await syncCalendarThrottled(60_000), false)
    assert.equal(syncCalls, 1)
  })

  it('coalesces concurrent throttled syncs into one request', async () => {
    const [a, b] = await Promise.all([
      syncCalendarThrottled(60_000),
      syncCalendarThrottled(60_000),
    ])
    assert.equal(a, true)
    assert.equal(b, true)
    assert.equal(syncCalls, 1)
  })

  it('syncs again once the gap has passed', async () => {
    assert.equal(await syncCalendarThrottled(1), true)
    await new Promise((r) => setTimeout(r, 5))
    assert.equal(await syncCalendarThrottled(1), true)
    assert.equal(syncCalls, 2)
  })

  it('a failed sync does not notify and still backs off', async () => {
    syncStatus = 500
    let notified = 0
    const unsub = subscribeCalendarRefresh(() => {
      notified += 1
    })
    assert.equal(await syncCalendarThrottled(60_000), false)
    assert.equal(notified, 0)
    assert.equal(await syncCalendarThrottled(60_000), false)
    assert.equal(syncCalls, 1)
    unsub()
  })

  it('poke refetches even when the sync is throttled', async () => {
    assert.equal(await syncCalendarThrottled(60_000), true)
    let notified = 0
    const unsub = subscribeCalendarRefresh(() => {
      notified += 1
    })
    pokeCalendar()
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(syncCalls, 1)
    assert.equal(notified, 1)
    unsub()
  })

  it('poke syncs when one is due', async () => {
    let notified = 0
    const unsub = subscribeCalendarRefresh(() => {
      notified += 1
    })
    pokeCalendar()
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(syncCalls, 1)
    assert.equal(notified, 1)
    unsub()
  })
})
