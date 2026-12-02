import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Athlete } from '../../types'
import {
  authorizeCalendarApi,
  authorizeCalendarFromSession,
  eventAthleteIds,
  fetchTodayEvents,
  hasCalendarApiToken,
  matchCalendarEvent,
  setCalendarEventType,
  isNonLessonEventType,
  eventTypeLabel,
  subscribeCalendarRefresh,
  syncCalendarThrottled,
  type CalendarEventType,
  type TodayCalendarEvent,
} from '../../lib/calendarClient'
import { digitsOnlyPin } from '../../lib/athletePasscode'
import { getLessonSession, loadActiveLessonId } from '../../lib/lessonStore'
import { classifySessionEvent } from '../../lib/sessionGlow'
import { LessonPlanCard } from '../today/LessonPlanCard'
import { EventAthletePicker } from './EventAthletePicker'
import { EventTypePicker } from './EventTypePicker'
import { subscribeClassPlans, pullClassPlans, todayKey } from '../../lib/classPlans'

type Props = {
  coachId: string
  athletes: Athlete[]
  onStartLesson: (
    athleteIds: string[],
    planId?: string | null,
    calendar?: { eventId: string; title: string; startAt: string; endAt: string; notes?: string | null },
  ) => void
}

function formatTimeRange(startAt: string, endAt: string): string {
  const s = new Date(startAt)
  const e = new Date(endAt)
  const opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
  return `${s.toLocaleTimeString(undefined, opts)} – ${e.toLocaleTimeString(undefined, opts)}`
}

export function TodayCalendarSection({ coachId, athletes, onStartLesson }: Props) {
  const [events, setEvents] = useState<TodayCalendarEvent[]>([])
  const [loadError, setLoadError] = useState(false)
  const [pickEventId, setPickEventId] = useState<string | null>(null)
  const [pickSelected, setPickSelected] = useState<string[]>([])
  const [saveSeries, setSaveSeries] = useState(false)
  const [saveTitle, setSaveTitle] = useState(false)
  const [needsAuth, setNeedsAuth] = useState(false)
  const [passcode, setPasscode] = useState('')
  const [openEventId, setOpenEventId] = useState<string | null>(null)
  const [plansTick, setPlansTick] = useState(0)
  const [taskInputs, setTaskInputs] = useState<Record<string, string>>({})
  const eventsRef = useRef<TodayCalendarEvent[]>([])
  const dateKey = todayKey()

  useEffect(() => subscribeClassPlans(() => setPlansTick((n) => n + 1)), [])
  useEffect(() => {
    void pullClassPlans()
  }, [])

  const roster = useMemo(
    () =>
      athletes.filter((a) => {
        if (a.id === coachId) return false
        const role = a.role
        return role !== 'coach' && role !== 'gym_owner' && role !== 'parent'
      }),
    [athletes, coachId],
  )

  const refresh = useCallback(async () => {
    try {
      setLoadError(false)
      if (!hasCalendarApiToken()) {
        const ok = await authorizeCalendarFromSession()
        if (!ok) {
          const { unauthorized } = await fetchTodayEvents()
          if (unauthorized) {
            setNeedsAuth(true)
            return
          }
        }
      }
      await syncCalendarThrottled()
      const { events: rows, unauthorized } = await fetchTodayEvents()
      if (unauthorized) {
        const ok = await authorizeCalendarFromSession()
        if (ok) {
          const retry = await fetchTodayEvents()
          setNeedsAuth(false)
          eventsRef.current = retry.events
          setEvents(retry.events)
          return
        }
        setNeedsAuth(true)
        eventsRef.current = []
        setEvents([])
        return
      }
      setNeedsAuth(false)
      eventsRef.current = rows
      setEvents(rows)
    } catch {
      // A background refresh that fails keeps the events already on
      // screen. Only a first load with nothing to show reports an error.
      if (eventsRef.current.length === 0) {
        setLoadError(true)
        setEvents([])
      }
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Refetch whenever a calendar sync lands, so new lessons appear on
  // their own while the app stays open.
  useEffect(() => subscribeCalendarRefresh(() => {
    void refresh()
  }), [refresh])

  const changeEventType = useCallback(
    (ev: TodayCalendarEvent, t: CalendarEventType | null) => {
      void setCalendarEventType(ev.id, t).then(() => {
        void refresh()
      })
    },
    [refresh],
  )

  const activeLessonId = loadActiveLessonId()

  const athleteName = (id: string | null) =>
    roster.find((a) => a.id === id)?.name?.trim() || 'Athlete'

  const renderActions = (ev: TodayCalendarEvent) => {
    // School, camp, and clinic events are not lessons: no athlete prompt
    // and no Start. Their type is set from the event detail.
    if (isNonLessonEventType(classifySessionEvent(ev))) return null
    const linked = ev.lessonLinks?.[0]
    const linkedSession = linked ? getLessonSession(linked.lessonId) : null
    const activeForEvent =
      linked && activeLessonId === linked.lessonId && linkedSession && !linkedSession.endedAt

    if (ev.matchStatus === 'ambiguous' || ev.matchStatus === 'needs_athlete') {
      return (
        <button
          type="button"
          className="rounded-md border border-[var(--panel-border)] px-2.5 py-1 text-xs font-semibold"
          onClick={() => setPickEventId(ev.id)}
        >
          Select athlete
        </button>
      )
    }

    const linkedIds = eventAthleteIds(ev)
    if (linkedIds.length > 0) {
      if (activeForEvent) {
        return (
          <button
            type="button"
            className="rounded-md bg-[var(--accent-dim)] px-2.5 py-1 text-xs font-semibold text-white"
            onClick={() =>
              onStartLesson(linkedIds, null, {
                eventId: ev.id,
                title: ev.title,
                startAt: ev.startAt,
                endAt: ev.endAt,
                notes: ev.notes ?? null,
              })
            }
          >
            Resume lesson
          </button>
        )
      }
      if (linkedSession?.endedAt) {
        return <span className="text-xs text-[var(--muted)]">Lesson completed</span>
      }
      return (
        <div className="flex gap-1.5">
          <button
            type="button"
            className="rounded-md border border-[var(--panel-border)] px-2 py-1 text-xs"
            onClick={() => setPickEventId(ev.id)}
            title="Change which athlete this event is linked to"
          >
            Change
          </button>
          <button
            type="button"
            className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-[#06281f]"
            onClick={() =>
              onStartLesson(eventAthleteIds(ev), null, {
                eventId: ev.id,
                title: ev.title,
                startAt: ev.startAt,
                endAt: ev.endAt,
                notes: ev.notes ?? null,
              })
            }
          >
            Start lesson
          </button>
        </div>
      )
    }

    return (
      <button
        type="button"
        className="rounded-md border border-[var(--panel-border)] px-2.5 py-1 text-xs"
        onClick={() => setPickEventId(ev.id)}
      >
        Open event
      </button>
    )
  }

  const pickEvent = events.find((e) => e.id === pickEventId) ?? null

  // Seed the match dialog with whoever is already on the event.
  useEffect(() => {
    if (!pickEventId) return
    const ev = events.find((e) => e.id === pickEventId)
    setPickSelected(ev ? eventAthleteIds(ev) : [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickEventId])

  return (
    <section className="min-w-0 max-w-full overflow-x-hidden rounded-xl border border-[var(--panel-border)] bg-[var(--panel)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-wider text-[var(--muted)]">Schedule</p>
          <h3 className="text-lg font-semibold">Today from calendar</h3>
        </div>
        <button
          type="button"
          className="text-xs text-[var(--muted)] underline"
          onClick={() => void refresh()}
        >
          Refresh
        </button>
      </div>
      {needsAuth && (
        <div className="mt-3 flex flex-col gap-2 rounded-lg bg-[#121820] p-3 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            Coach passcode to load calendar
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoComplete="off"
              value={passcode}
              onChange={(e) => setPasscode(digitsOnlyPin(e.target.value))}
              className="rounded-lg border border-[var(--panel-border)] bg-[#0d1218] px-3 py-2"
            />
          </label>
          <button
            type="button"
            disabled={passcode.length < 4}
            onClick={() => {
              void authorizeCalendarApi(coachId, passcode).then((ok) => {
                if (!ok) return
                setPasscode('')
                setNeedsAuth(false)
                void refresh()
              })
            }}
            className="rounded-lg bg-[var(--accent-dim)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Unlock
          </button>
        </div>
      )}
      {loadError && (
        <p className="mt-2 text-sm text-[var(--muted)]">
          Calendar could not load. Your lesson roster still works below.
        </p>
      )}
      {!loadError && !needsAuth && events.length === 0 && (
        <p className="mt-2 text-sm text-[var(--muted)]">
          No events for today. Connect iCloud under More → Profiles → Calendar connections.
        </p>
      )}
      <ul className="mt-3 flex flex-col gap-2">
        {events.map((ev) => {
          const open = openEventId === ev.id
          const linkedIds = eventAthleteIds(ev)
          const matchLine =
            isNonLessonEventType(classifySessionEvent(ev))
              ? eventTypeLabel(classifySessionEvent(ev))
              : linkedIds.length > 0
                ? linkedIds.map((id) => athleteName(id)).join(', ')
                : ev.matchStatus === 'ambiguous'
                  ? 'Multiple athletes possible'
                  : ev.matchStatus === 'needs_athlete'
                    ? 'Needs athlete'
                    : 'Coaching event'
          return (
            <li key={ev.id} className="rounded-lg bg-[#121820] px-3 py-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => setOpenEventId((cur) => (cur === ev.id ? null : ev.id))}
                >
                  <p className="text-xs text-[var(--muted)]">{formatTimeRange(ev.startAt, ev.endAt)}</p>
                  <p className="font-medium">{ev.title || 'Untitled'}</p>
                  <p className="text-xs text-[var(--muted)]">{matchLine}</p>
                </button>
                {renderActions(ev)}
              </div>
              {open && (
                <div className="mt-2 space-y-1 border-t border-white/10 pt-2 text-xs text-[var(--muted)]">
                  {ev.location ? <p>Where · {ev.location}</p> : null}
                  {ev.notes?.trim() ? (
                    <p className="whitespace-pre-wrap text-[var(--text)]/85">{ev.notes.trim()}</p>
                  ) : (
                    <p>No notes on this event.</p>
                  )}
                  {!ev.id.startsWith('shapelab-class:') && (
                    <div className="pt-1">
                      <EventTypePicker
                        value={ev.eventType ?? null}
                        onChange={(t) => changeEventType(ev, t)}
                      />
                    </div>
                  )}
                  {classifySessionEvent(ev) === 'lesson' && (
                    <LessonPlanCard
                      event={ev}
                      athlete={ev.matchedAthleteId ? (athletes.find((a) => a.id === ev.matchedAthleteId) ?? null) : null}
                      athletes={linkedIds.map((id) => athletes.find((a) => a.id === id)).filter((a): a is Athlete => Boolean(a))}
                      coachId={coachId}
                      dateKey={dateKey}
                      open={true}
                      onToggle={() => {}}
                      taskInput={taskInputs[`lesson:${ev.id}`] ?? ''}
                      onTaskInput={(v) => setTaskInputs((s) => ({ ...s, [`lesson:${ev.id}`]: v }))}
                      plansTick={plansTick}
                      hideHeader={true}
                    />
                  )}
                </div>
              )}
              {!open && (ev.notes?.trim() || ev.location) ? (
                <button
                  type="button"
                  className="mt-1 text-[10px] font-semibold text-[var(--accent)]"
                  onClick={() => setOpenEventId(ev.id)}
                >
                  Details
                </button>
              ) : null}
            </li>
          )
        })}
      </ul>

      {pickEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
        >
          <div className="max-h-[80vh] w-full max-w-md overflow-auto rounded-xl border border-[var(--panel-border)] bg-[var(--panel)] p-4">
            <h4 className="font-semibold">{pickEvent.title}</h4>
            <p className="text-sm text-[var(--muted)]">
              Match this event to its athletes, up to 3. Add everyone before you plan, so each athlete gets a checklist.
            </p>
            <div className="mt-3">
              <EventAthletePicker
                athletes={roster}
                selectedIds={pickSelected}
                onChange={setPickSelected}
              />
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={saveTitle}
                onChange={(e) => setSaveTitle(e.target.checked)}
              />
              Use this match for future events with the same title
            </label>
            <label className="mt-1 flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={saveSeries}
                onChange={(e) => setSaveSeries(e.target.checked)}
              />
              Use for this recurring series
            </label>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={pickSelected.length === 0}
                onClick={() => {
                  void matchCalendarEvent(pickEvent.id, pickSelected, {
                    saveSeries: saveSeries,
                    saveTitle: saveTitle,
                  }).then(() => {
                    setPickEventId(null)
                    void refresh()
                    // Do NOT auto-start the lesson here. The coach just
                    // wanted to link the athletes to the event; starting
                    // is a separate action via the Start lesson button.
                  })
                }}
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[#06281f] disabled:opacity-40"
              >
                Done
              </button>
              <button
                type="button"
                className="text-sm text-[var(--muted)] underline"
                onClick={() => setPickEventId(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
