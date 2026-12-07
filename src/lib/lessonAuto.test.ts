import { describe, it, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import type { LessonSession } from '../types.ts'
import type { TodayCalendarEvent } from './calendarClient.ts'

/**
 * Lesson auto-end sweep (src/lib/lessonAuto.ts checkLessonAutoEnd).
 *
 * Regression: auto-end used to look only at the newest live lesson, so a
 * stale calendar-linked lesson left live (app closed at its end time, or a
 * hand-started lesson piled on top of it) blocked every later lesson's
 * auto-start, because auto-start refuses while anything is live. Live
 * evidence: Tatum's Wed Nov 25 session stayed live 67 hours and blocked
 * Collins's Sat Nov 28 10:00 auto-start. The sweep ends every live
 * calendar-linked lesson past its calendar end; hand-started lessons with
 * no calendar end still end by hand.
 *
 * Importing lessonAuto pulls sessionGlow → coachClasses → storage →
 * shippedRefs, whose module calls Vite's import.meta.glob at load time and
 * cannot load outside the app bundle, so it is stubbed here (same as
 * trainingAuto.test). calendarClient is stubbed so the auto-start test can
 * feed a due lesson event; gymWritePace is stubbed so lesson saves never
 * touch the network. localStorage, window, and document are stubbed on
 * globalThis so the imported stores can load and persist (lessonStore's
 * flush binding listens on window/document).
 */

type StorageStub = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

const backing = new Map<string, string>()
const localStorageStub: StorageStub = {
  getItem: (key) => (backing.has(key) ? (backing.get(key) as string) : null),
  setItem: (key, value) => {
    backing.set(key, String(value))
  },
  removeItem: (key) => {
    backing.delete(key)
  },
}
;(globalThis as { localStorage?: StorageStub }).localStorage = localStorageStub
;(globalThis as { window?: unknown }).window = {
  localStorage: localStorageStub,
  addEventListener: () => {},
}
;(globalThis as { document?: unknown }).document = {
  addEventListener: () => {},
  visibilityState: 'visible',
}

mock.module('./shippedRefs.ts', {
  cache: false,
  // Node 24's runtime names this option `exports`; the bundled
  // @types/node still calls it `namedExports`, hence the cast.
  exports: {
    DEFAULT_REFERENCE_PATHS: {},
    SHIPPED_REFERENCE_IDS: [],
    pickReferencePhoto: () => null,
  },
} as Parameters<typeof mock.module>[1])

const dueEvents: TodayCalendarEvent[] = []
mock.module('./calendarClient.ts', {
  cache: false,
  exports: {
    fetchTodayEvents: async () => ({ events: dueEvents }),
    hasCalendarApiToken: () => true,
    authorizeCalendarFromSession: async () => {},
    eventAthleteIds: (ev: TodayCalendarEvent) =>
      ev.matchedAthleteId ? [ev.matchedAthleteId] : [],
  },
} as Parameters<typeof mock.module>[1])

mock.module('./gymWritePace.ts', {
  cache: false,
  exports: {
    GYM_WRITE_COOLDOWN_MS: 60_000,
    resetGymWritePaceForTests: () => {},
    shouldHoldGymWrite: () => false,
    gymWriteHoldRemainingMs: () => 0,
    noteGymWriteLimited: () => {},
    isStopWriteStatus: () => false,
    gymWriteFetch: async () => new Response('{}', { status: 200 }),
  },
} as Parameters<typeof mock.module>[1])

const { checkLessonAutoEnd, checkLessonAutoStart } = await import('./lessonAuto.ts')
const { loadLessonSessions, findLiveLesson } = await import('./lessonStore.ts')

const COACH = 'coa_ryan'
const SESSIONS_KEY = 'shape-lab.lessonSessions.v1'

function session(partial: Partial<LessonSession>): LessonSession {
  return {
    id: 'les_1',
    planId: null,
    athleteId: 'ath_1',
    athleteIds: ['ath_1'],
    coachId: COACH,
    startedAt: '2026-11-25T18:00:00',
    notes: [],
    holds: [],
    calendarEventId: null,
    calendarTitle: null,
    calendarStartAt: null,
    calendarEndAt: null,
    calendarNotes: null,
    ...partial,
  }
}

function seed(sessions: LessonSession[]) {
  backing.set(SESSIONS_KEY, JSON.stringify(sessions))
}

function endedAt(id: string): string | undefined {
  return loadLessonSessions().find((s) => s.id === id)?.endedAt
}

beforeEach(() => {
  backing.clear()
  dueEvents.length = 0
})

describe('checkLessonAutoEnd sweep', () => {
  it('ends every live calendar-linked lesson past its end', () => {
    seed([
      session({
        id: 'les_tatum',
        startedAt: '2026-11-25T18:00:00',
        calendarEventId: 'evt_tatum',
        calendarEndAt: '2026-11-25T19:00:00',
      }),
      session({
        id: 'les_makayla',
        startedAt: '2026-11-26T16:30:00',
        calendarEventId: 'evt_makayla',
        calendarEndAt: '2026-11-26T17:30:00',
      }),
    ])
    const ended = checkLessonAutoEnd(COACH, new Date('2026-11-28T10:00:00'))
    assert.ok(endedAt('les_tatum'))
    assert.ok(endedAt('les_makayla'))
    assert.equal(findLiveLesson(COACH), null)
    // Returns the most recently started of the ended lessons.
    assert.equal(ended, 'les_makayla')
  })

  it('ends the stale calendar lesson and leaves a newer hand-started lesson live', () => {
    seed([
      session({
        id: 'les_tatum',
        startedAt: '2026-11-25T18:00:00',
        calendarEventId: 'evt_tatum',
        calendarEndAt: '2026-11-25T19:00:00',
      }),
      session({
        id: 'les_manual',
        startedAt: '2026-11-28T09:30:00',
        calendarEndAt: null,
      }),
    ])
    const ended = checkLessonAutoEnd(COACH, new Date('2026-11-28T10:00:00'))
    assert.equal(ended, 'les_tatum')
    assert.ok(endedAt('les_tatum'))
    assert.equal(endedAt('les_manual'), undefined)
    assert.equal(findLiveLesson(COACH)?.id, 'les_manual')
  })

  it('leaves a live lesson alone before its calendar end', () => {
    seed([
      session({
        id: 'les_current',
        startedAt: '2026-11-28T09:30:00',
        calendarEventId: 'evt_current',
        calendarEndAt: '2026-11-28T10:30:00',
      }),
    ])
    const ended = checkLessonAutoEnd(COACH, new Date('2026-11-28T10:00:00'))
    assert.equal(ended, null)
    assert.equal(endedAt('les_current'), undefined)
    assert.equal(findLiveLesson(COACH)?.id, 'les_current')
  })

  it('never ends a hand-started lesson', () => {
    seed([
      session({
        id: 'les_manual',
        startedAt: '2026-11-25T18:00:00',
        calendarEndAt: null,
      }),
    ])
    const ended = checkLessonAutoEnd(COACH, new Date('2026-11-28T10:00:00'))
    assert.equal(ended, null)
    assert.equal(endedAt('les_manual'), undefined)
    assert.equal(findLiveLesson(COACH)?.id, 'les_manual')
  })

  it('skips a lesson whose calendar end cannot be parsed, and still sweeps the rest', () => {
    seed([
      session({
        id: 'les_broken',
        startedAt: '2026-11-25T18:00:00',
        calendarEventId: 'evt_broken',
        calendarEndAt: 'not-a-date',
      }),
      session({
        id: 'les_tatum',
        startedAt: '2026-11-26T18:00:00',
        calendarEventId: 'evt_tatum',
        calendarEndAt: '2026-11-26T19:00:00',
      }),
    ])
    const ended = checkLessonAutoEnd(COACH, new Date('2026-11-28T10:00:00'))
    assert.equal(ended, 'les_tatum')
    assert.ok(endedAt('les_tatum'))
    assert.equal(endedAt('les_broken'), undefined)
    assert.equal(findLiveLesson(COACH)?.id, 'les_broken')
  })

  it('auto-start is blocked by a stale live lesson until the sweep clears it', async () => {
    seed([
      session({
        id: 'les_tatum',
        athleteId: 'ath_tatum',
        athleteIds: ['ath_tatum'],
        startedAt: '2026-11-25T18:00:00',
        calendarEventId: 'evt_tatum',
        calendarEndAt: '2026-11-25T19:00:00',
      }),
    ])
    dueEvents.push({
      id: 'evt_collins',
      title: 'Collins Conrady private lesson',
      startAt: '2026-11-28T10:00:00',
      endAt: '2026-11-28T11:00:00',
      timeZone: 'America/Chicago',
      location: '2003 N Yellowood Ave',
      status: 'confirmed',
      matchedAthleteId: 'ath_collins',
      matchStatus: 'matched',
      providerCalendarId: 'cal_1',
      lessonLinks: [],
    })
    const now = new Date('2026-11-28T10:00:00')
    // Blocked: Tatum's stale session is still live.
    assert.equal(await checkLessonAutoStart(COACH, now), null)
    // The sweep ends the stale session...
    assert.equal(checkLessonAutoEnd(COACH, now), 'les_tatum')
    // ...and the due lesson can start.
    const start = await checkLessonAutoStart(COACH, now)
    assert.equal(start?.kind, 'start')
    assert.deepEqual(start?.athleteIds, ['ath_collins'])
    assert.equal(start?.calendar.eventId, 'evt_collins')
  })

  it('starts a lesson already in progress when the app opens mid-lesson', async () => {
    dueEvents.push({
      id: 'evt_ashley',
      title: 'Ashley Foegelle private lesson',
      startAt: '2026-11-28T10:00:00',
      endAt: '2026-11-28T11:00:00',
      timeZone: 'America/Chicago',
      location: 'TumbleSmart',
      status: 'confirmed',
      matchedAthleteId: 'ath_ashley',
      matchStatus: 'matched',
      providerCalendarId: 'cal_1',
      lessonLinks: [],
    })
    // App was closed at 10:00 and opened at 10:12: the lesson is in
    // progress and should start now, not wait for a tap.
    const start = await checkLessonAutoStart(COACH, new Date('2026-11-28T10:12:00'))
    assert.equal(start?.kind, 'start')
    assert.deepEqual(start?.athleteIds, ['ath_ashley'])
    assert.equal(start?.calendar.eventId, 'evt_ashley')
    // After the calendar end the window is closed: no late start.
    assert.equal(await checkLessonAutoStart(COACH, new Date('2026-11-28T11:05:00')), null)
  })
})
