import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Athlete } from '../../types'
import type { CoachClassOffering } from '../../lib/coachClasses'
import { closedDaysSummary, isClosedDay, loadClosedDays, loadOfferingsForCoach, loadUpcomingClosedDays, markClosedDay, markClosedDaysRange, subscribeCoachClasses, summarizeAttendance, unmarkClosedDay, WEEKDAYS } from '../../lib/coachClasses'
import { eventAthleteIds, fetchTodayEvents, hasCalendarApiToken, authorizeCalendarFromSession, matchCalendarEvent, setCalendarEventType, eventTypeLabel, isNonLessonEventType, subscribeCalendarRefresh, type CalendarEventType, type TodayCalendarEvent } from '../../lib/calendarClient'
import { EventAthletePicker } from '../calendar/EventAthletePicker'
import { EventTypePicker } from '../calendar/EventTypePicker'
import { classifySessionEvent } from '../../lib/sessionGlow'
import { formatDurationMinutes, formatEventDuration } from '../../lib/eventDuration'
import { LessonPlanCard } from './LessonPlanCard'
import { AthleteSearchField } from './AthleteSearchField'
import { ReuseChecklist } from './ReuseChecklist'
import { useDragList, DragGrip } from './useDragList'
import {
  getOrCreateClassPlan,
  setPlanNotes,
  addPlanTask,
  togglePlanTask,
  taskDoneFor,
  taskDoneForAll,
  taskAssignees,
  taskRepsDoneFor,
  removePlanTask,
  reorderPlanTask,
  carryOverTasks,
  previousPlanForOffering,
  copyPlanTasksFresh,
  copyChecklistForAthlete,
  stampPlanAthlete,
  tasksNotYetIn,
  pastTasksForAthlete,
  subscribeClassPlans,
  pullClassPlans,
  todayKey,
  lessonPlanDateKey,
  type ClassPlan,
} from '../../lib/classPlans'

type Props = {
  coach: Athlete
  athletes: Athlete[]
  onOpenChecklist: () => void
  onViewProfile?: (id: string) => void
}

function formatClosedDate(key: string): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

function athleteById(athletes: Athlete[], id: string): Athlete | undefined {
  return athletes.find((a) => a.id === id)
}

function formatBriefTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  let h = d.getHours()
  const m = String(d.getMinutes()).padStart(2, '0')
  const ampm = h >= 12 ? 'pm' : 'am'
  h = h % 12 || 12
  return `${h}:${m}${ampm}`
}

// Classes run an hour. Offerings carry no length of their own, so the
// brief shows the same hour the auto-start, day-done, and glow logic use.
const CLASS_MINUTES = 60

/**
 * Morning brief: what the coach is working with today, and a place to plan.
 *
 * Shows each class scheduled today with its predicted roster (standing
 * roster), plus today's lessons. The coach writes class notes and
 * per-athlete focus tasks. Tasks feed the athlete checklist and each
 * athlete's own view.
 */
export function MorningBrief({ coach, athletes, onOpenChecklist, onViewProfile }: Props) {
  const [events, setEvents] = useState<TodayCalendarEvent[]>([])
  const [plansTick, setPlansTick] = useState(0)
  const [openOfferingId, setOpenOfferingId] = useState<string | null>(null)
  const [taskInputs, setTaskInputs] = useState<Record<string, string>>({})
  const [taskAthlete, setTaskAthlete] = useState<Record<string, string[]>>({})
  // Athlete picker for a lesson row: change or select who the event is
  // linked to, without opening the calendar event.
  const [pickEvent, setPickEvent] = useState<TodayCalendarEvent | null>(null)
  const [pickSelected, setPickSelected] = useState<string[]>([])
  const [saveTitle, setSaveTitle] = useState(false)
  const [saveSeries, setSaveSeries] = useState(false)
  // Days with no classes: re-read when the coach marks or un-marks one.
  const [closedTick, setClosedTick] = useState(0)
  // The closed-days manager stays tucked away: one quiet line at the
  // bottom of the brief, the full manager only after tapping it.
  const [closedManagerOpen, setClosedManagerOpen] = useState(false)
  const [rangeStart, setRangeStart] = useState(todayKey())
  const [rangeEnd, setRangeEnd] = useState(todayKey())
  const dateKey = todayKey()

  useEffect(() => subscribeClassPlans(() => setPlansTick((n) => n + 1)), [])
  useEffect(() => subscribeCoachClasses(() => setClosedTick((n) => n + 1)), [])
  // Pull fresh plans when the brief opens.
  useEffect(() => {
    void pullClassPlans()
  }, [])

  const refreshEvents = useCallback(async () => {
    try {
      if (!hasCalendarApiToken()) await authorizeCalendarFromSession()
      const { events } = await fetchTodayEvents()
      setEvents(events)
    } catch {
      /* calendar optional */
    }
  }, [])

  useEffect(() => {
    void refreshEvents()
  }, [refreshEvents])

  // Refetch whenever a calendar sync lands, so new lessons appear in
  // the brief on their own while the app stays open.
  useEffect(() => subscribeCalendarRefresh(() => {
    void refreshEvents()
  }), [refreshEvents])

  const openPicker = (ev: TodayCalendarEvent) => {
    setPickEvent(ev)
    setPickSelected(eventAthleteIds(ev))
    setSaveTitle(false)
    setSaveSeries(false)
  }

  // Opening a class or lesson plan grows the page below the tap point,
  // and the viewport can jump while the layout settles. There is no
  // scroll call in this flow, the jump is the browser re-laying out a
  // taller page, so pin the scroll position across the toggle: the
  // tapped row stays put and the plan opens underneath it.
  const scrollYRef = useRef(0)
  const restoreScrollRef = useRef(false)
  const toggleOffering = useCallback((id: string) => {
    scrollYRef.current = window.scrollY
    restoreScrollRef.current = true
    setOpenOfferingId((cur) => (cur === id ? null : id))
  }, [])
  useLayoutEffect(() => {
    if (!restoreScrollRef.current) return
    restoreScrollRef.current = false
    window.scrollTo(0, scrollYRef.current)
  }, [openOfferingId])

  // Classes on the weekly schedule for today, before the closed-day
  // filter. A marked day still counts as a class day for the "No classes
  // today" state, so the brief can say so and offer the undo.
  const todaysOfferings = useMemo(() => {
    const weekday = WEEKDAYS[new Date().getDay()]
    return loadOfferingsForCoach(coach.id)
      .filter((o) => o.weekday === weekday)
      .sort((a, b) => a.time.localeCompare(b.time))
  }, [coach.id, closedTick])

  const closedToday = useMemo(
    () => todaysOfferings.length > 0 && isClosedDay(loadClosedDays(), new Date()),
    [todaysOfferings, closedTick],
  )

  const offerings = useMemo(
    () => (closedToday ? [] : todaysOfferings),
    [todaysOfferings, closedToday],
  )

  const upcomingClosed = useMemo(() => loadUpcomingClosedDays(), [closedTick])

  const lessons = useMemo(() => {
    return events
      .filter((ev) => classifySessionEvent(ev) === 'lesson')
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
  }, [events])

  // School, camp, and clinic events are not lessons: they show with their
  // type and never ask for an athlete or a plan.
  const otherSessions = useMemo(() => {
    return events
      .filter((ev) => isNonLessonEventType(classifySessionEvent(ev)))
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
  }, [events])

  const changeEventType = (ev: TodayCalendarEvent, t: CalendarEventType | null) => {
    void setCalendarEventType(ev.id, t).then(() => {
      void refreshEvents()
    })
  }

  const totalAthletes = useMemo(() => {
    const ids = new Set<string>()
    for (const o of offerings) {
      const { lastWeek, regulars } = summarizeAttendance(o.id, athletes)
      for (const a of [...lastWeek, ...regulars]) ids.add(a.id)
    }
    let unmatchedLessons = 0
    for (const l of lessons) {
      const linked = eventAthleteIds(l)
      if (linked.length > 0) for (const id of linked) ids.add(id)
      else unmatchedLessons += 1
    }
    // An unmatched lesson still means someone is coming — count them even
    // though we don't know who yet.
    return ids.size + unmatchedLessons
  }, [offerings, lessons, athletes])

  // After the last class/lesson ends, the day is done and the brief goes away.
  // Re-check every minute so it disappears on its own without a refresh.
  const [nowTick, setNowTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setNowTick((n) => n + 1), 60000)
    return () => window.clearInterval(id)
  }, [])
  const dayDone = useMemo(() => {
    void nowTick
    const now = new Date()
    let lastEnd: Date | null = null
    for (const o of offerings) {
      // Offering times look like "5pm", "4pm", "6:30pm".
      const match = o.time.match(/(\d+)(?::(\d+))?\s*(am|pm)/i)
      if (!match) continue
      let h = Number(match[1])
      const m = match[2] ? Number(match[2]) : 0
      const ampm = match[3].toLowerCase()
      if (ampm === 'pm' && h < 12) h += 12
      if (ampm === 'am' && h === 12) h = 0
      // Classes run an hour.
      const end = new Date(now)
      end.setHours(h + 1, m, 0, 0)
      if (!lastEnd || end > lastEnd) lastEnd = end
    }
    for (const l of lessons) {
      const end = new Date(l.endAt)
      if (!Number.isNaN(end.getTime()) && (!lastEnd || end > lastEnd)) lastEnd = end
    }
    for (const s of otherSessions) {
      const end = new Date(s.endAt)
      if (!Number.isNaN(end.getTime()) && (!lastEnd || end > lastEnd)) lastEnd = end
    }
    return lastEnd !== null && now > lastEnd
  }, [offerings, lessons, otherSessions, nowTick])

  // A closed day with nothing else still renders, so the coach can see
  // the "No classes today" state and undo it from here.
  if (!closedToday && offerings.length === 0 && lessons.length === 0 && otherSessions.length === 0) return null
  if (dayDone) return null

  return (
    <section id="morning-brief" className="min-w-0 overflow-x-clip rounded-2xl border border-[var(--accent)]/30 bg-[var(--panel)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            Morning brief
          </p>
          <h2 className="mt-0.5 text-xl font-semibold text-[var(--text)]">
            Today you're coaching {totalAthletes} athlete{totalAthletes === 1 ? '' : 's'}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {closedToday && 'No classes today. '}
            {offerings.length > 0 &&
              `${offerings.length} class${offerings.length === 1 ? '' : 'es'}`}
            {offerings.length > 0 && lessons.length > 0 && ' · '}
            {lessons.length > 0 &&
              `${lessons.length} lesson${lessons.length === 1 ? '' : 's'}`}
            {(offerings.length > 0 || lessons.length > 0) && otherSessions.length > 0 && ' · '}
            {otherSessions.length > 0 &&
              `${otherSessions.length} school, camp, or clinic`}
            {offerings.length > 0
              ? '. Tap a class to plan what each athlete should focus on.'
              : lessons.length > 0
                ? '. Tap a lesson to plan it.'
                : '.'}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {closedToday ? (
            <>
              <span className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)]">
                No classes today
              </span>
              <button
                type="button"
                onClick={() => unmarkClosedDay(dateKey)}
                className="rounded-xl border border-[var(--panel-border)] px-3 py-2 text-sm font-semibold text-[var(--text)]"
              >
                Undo
              </button>
            </>
          ) : (
            todaysOfferings.length > 0 && (
              <button
                type="button"
                onClick={() => markClosedDay(dateKey)}
                className="rounded-xl border border-[var(--panel-border)] px-3 py-2 text-sm font-semibold text-[var(--text)]"
              >
                No classes today
              </button>
            )
          )}
          <button
            type="button"
            onClick={onOpenChecklist}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
          >
            Athlete checklist
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3">
        {offerings.map((offering) => {
          const earlierPlans = offerings
            .filter((o) => o.time < offering.time)
            .map((o) => {
              const p = getOrCreateClassPlan(dateKey, o.id, coach.id)
              return { plan: p, offering: o }
            })
            .filter(({ plan }) => plan.tasks.some((t) => !taskDoneForAll(t, plan, athletes)))
          return (
            <ClassPlanCard
              key={offering.id}
              offering={offering}
              athletes={athletes}
              coachId={coach.id}
              dateKey={dateKey}
              open={openOfferingId === offering.id}
              onToggle={() => toggleOffering(offering.id)}
              taskInput={taskInputs[offering.id] ?? ''}
              onTaskInput={(v) => setTaskInputs((s) => ({ ...s, [offering.id]: v }))}
              taskAthleteIds={taskAthlete[offering.id] ?? ['all']}
              onTaskAthletes={(v) => setTaskAthlete((s) => ({ ...s, [offering.id]: v }))}
              plansTick={plansTick}
              earlierPlans={earlierPlans}
            />
          )
        })}

        {lessons.length > 0 && (
          <div className="min-w-0 rounded-xl border border-[var(--panel-border)] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Lessons today
            </p>
            <div className="mt-2 min-w-0 space-y-2">
              {lessons.map((ev, i) => {
                const athlete = ev.matchedAthleteId
                  ? athleteById(athletes, ev.matchedAthleteId)
                  : null
                const eventAthletes = eventAthleteIds(ev)
                  .map((id) => athleteById(athletes, id))
                  .filter((a): a is Athlete => Boolean(a))
                const planKey = `lesson:${ev.id}`
                return (
                  <LessonPlanCard
                    key={ev.id || i}
                    event={ev}
                    athlete={athlete ?? null}
                    athletes={eventAthletes}
                    coachId={coach.id}
                    dateKey={lessonPlanDateKey(ev)}
                    open={openOfferingId === planKey}
                    onToggle={() => toggleOffering(planKey)}
                    taskInput={taskInputs[planKey] ?? ''}
                    onTaskInput={(v) => setTaskInputs((s) => ({ ...s, [planKey]: v }))}
                    plansTick={plansTick}
                    onViewProfile={onViewProfile}
                    onChangeAthlete={() => openPicker(ev)}
                    onChangeType={(t) => changeEventType(ev, t)}
                  />
                )
              })}
            </div>
          </div>
        )}
        {otherSessions.length > 0 && (
          <div className="min-w-0 rounded-xl border border-[var(--panel-border)] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              School, camp, and clinic today
            </p>
            <div className="mt-2 min-w-0 space-y-2">
              {otherSessions.map((ev) => {
                const duration = formatEventDuration(ev.startAt, ev.endAt)
                return (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg bg-[#121820] px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-[var(--text)]">
                      {formatBriefTime(ev.startAt)}
                      {duration ? ` · ${duration}` : ''} · {ev.title || 'Untitled'}
                    </p>
                    <p className="text-xs text-[var(--muted)]">
                      {eventTypeLabel(ev.eventType)}
                    </p>
                  </div>
                  <EventTypePicker
                    value={ev.eventType ?? null}
                    onChange={(t) => changeEventType(ev, t)}
                  />
                </div>
                )
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setClosedManagerOpen((v) => !v)}
          aria-expanded={closedManagerOpen}
          className="w-full py-2 text-left text-xs text-[var(--muted)]"
        >
          {closedDaysSummary(upcomingClosed)}
          {closedManagerOpen ? ' · Hide' : upcomingClosed.length > 0 ? ' · Manage' : ''}
        </button>
        {closedManagerOpen && (
          <div className="min-w-0 rounded-xl border border-[var(--panel-border)] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Days with no classes
            </p>
            {upcomingClosed.length > 0 ? (
              <div className="mt-2 space-y-1.5">
                {upcomingClosed.map((d) => (
                  <div
                    key={d}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#121820] px-3 py-2"
                  >
                    <span className="text-sm text-[var(--text)]">{formatClosedDate(d)}</span>
                    <button
                      type="button"
                      onClick={() => unmarkClosedDay(d)}
                      className="shrink-0 text-xs text-[var(--muted)] underline"
                      aria-label={`Remove ${formatClosedDate(d)} from days with no classes`}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-sm text-[var(--muted)]">
                No days marked. Mark a holiday break so classes do not start.
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="text-xs text-[var(--muted)]">
                From
                <input
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="ml-1.5 rounded-lg border border-[var(--panel-border)] bg-[#0d1218] px-2 py-1.5 text-sm text-[var(--text)]"
                />
              </label>
              <label className="text-xs text-[var(--muted)]">
                To
                <input
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="ml-1.5 rounded-lg border border-[var(--panel-border)] bg-[#0d1218] px-2 py-1.5 text-sm text-[var(--text)]"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const start = rangeStart <= rangeEnd ? rangeStart : rangeEnd
                  const end = rangeStart <= rangeEnd ? rangeEnd : rangeStart
                  if (markClosedDaysRange(start, end) > 0) {
                    setRangeStart(dateKey)
                    setRangeEnd(dateKey)
                  }
                }}
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-[var(--on-accent)]"
              >
                Mark closed
              </button>
            </div>
          </div>
        )}
      </div>

      {pickEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog">
          <div className="max-h-[80vh] w-full max-w-md overflow-auto rounded-xl border border-[var(--panel-border)] bg-[var(--panel)] p-4">
            <h4 className="font-semibold">{pickEvent.title}</h4>
            <p className="text-sm text-[var(--muted)]">
              Match this event to its athletes, up to 3. Add everyone before you plan, so each athlete gets a checklist.
            </p>
            <div className="mt-3">
              <EventAthletePicker
                athletes={athletes}
                selectedIds={pickSelected}
                onChange={setPickSelected}
              />
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={saveTitle} onChange={(e) => setSaveTitle(e.target.checked)} />
              Use this match for future events with the same title
            </label>
            <label className="mt-1 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={saveSeries} onChange={(e) => setSaveSeries(e.target.checked)} />
              Use for this recurring series
            </label>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={pickSelected.length === 0}
                onClick={() => {
                  void matchCalendarEvent(pickEvent.id, pickSelected, {
                    saveSeries,
                    saveTitle,
                  }).then(() => {
                    setPickEvent(null)
                    void refreshEvents()
                    // Do NOT auto-start here. Linking just attaches the
                    // profiles; the clock starts the lesson at its time.
                  })
                }}
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[#06281f] disabled:opacity-40"
              >
                Done
              </button>
              <button type="button" className="text-sm text-[var(--muted)] underline" onClick={() => setPickEvent(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function ClassPlanCard({
  offering,
  athletes,
  coachId,
  dateKey,
  open,
  onToggle,
  taskInput,
  onTaskInput,
  taskAthleteIds,
  onTaskAthletes,
  plansTick,
  earlierPlans,
}: {
  offering: CoachClassOffering
  athletes: Athlete[]
  coachId: string
  dateKey: string
  open: boolean
  onToggle: () => void
  taskInput: string
  onTaskInput: (v: string) => void
  taskAthleteIds: string[]
  onTaskAthletes: (v: string[]) => void
  plansTick: number
  earlierPlans: { plan: ClassPlan; offering: CoachClassOffering }[]
}) {
  // Re-read the plan when plans change.
  const plan: ClassPlan = useMemo(
    () => getOrCreateClassPlan(dateKey, offering.id, coachId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dateKey, offering.id, coachId, plansTick],
  )
  const { lastWeek, regulars } = useMemo(
    () => summarizeAttendance(offering.id, athletes),
    [offering.id, athletes],
  )
  // Task picker options: last week's crew plus regulars, no duplicates.
  // Plus any athlete the coach added by hand for today: stamped on the
  // plan, so the chip survives closing the card and syncs to the
  // checklist iPad like any other plan edit.
  const expected = useMemo(() => {
    const seen = new Set<string>()
    const out: Athlete[] = []
    for (const a of [...lastWeek, ...regulars]) {
      if (!seen.has(a.id)) {
        seen.add(a.id)
        out.push(a)
      }
    }
    for (const id of plan.athleteIds ?? []) {
      const a = athleteById(athletes, id)
      if (a && !seen.has(a.id)) {
        seen.add(a.id)
        out.push(a)
      }
    }
    return out
  }, [lastWeek, regulars, plan.athleteIds, athletes])

  // The most recent earlier checklist for this same class, offered as a
  // starting template so the coach trims it instead of rewriting it.
  const prevPlan = useMemo(
    () => previousPlanForOffering(offering.id, plan.date),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offering.id, plan.date, plansTick, plan.tasks],
  )
  const prevCopyCount = prevPlan ? tasksNotYetIn(prevPlan, plan) : 0
  const prevDateLabel = prevPlan
    ? new Date(`${prevPlan.date}T12:00:00`).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })
    : ''

  // When exactly one athlete is picked in the task writer, offer that
  // athlete's own checklist from a past session instead of the whole
  // class's — her last lesson, or any class she has attended.
  const soloAthlete =
    taskAthleteIds.length === 1 && taskAthleteIds[0] !== 'all'
      ? athleteById(athletes, taskAthleteIds[0])
      : undefined

  const [repsInput, setRepsInput] = useState('')
  const [addAthleteOpen, setAddAthleteOpen] = useState(false)
  const [addAthleteQuery, setAddAthleteQuery] = useState('')

  const { handleProps, rowStyle } = useDragList((from, to) => {
    const task = plan.tasks[from]
    if (task) reorderPlanTask(plan.id, task.id, to)
  })

  const addTask = () => {
    if (!taskInput.trim()) return
    const reps = parseInt(repsInput, 10)
    addPlanTask(plan.id, taskAthleteIds, taskInput, Number.isFinite(reps) && reps > 0 ? reps : undefined)
    onTaskInput('')
    setRepsInput('')
    onTaskAthletes(['all'])
  }

  const toggleAthleteChip = (id: string) => {
    if (id === 'all') {
      onTaskAthletes(['all'])
      return
    }
    const withoutAll = taskAthleteIds.filter((x) => x !== 'all')
    if (withoutAll.includes(id)) {
      const next = withoutAll.filter((x) => x !== id)
      onTaskAthletes(next.length > 0 ? next : ['all'])
    } else {
      onTaskAthletes([...withoutAll, id])
    }
  }

  // Incomplete tasks in earlier classes today that touch athletes expected here.
  const carryable = useMemo(() => {
    const expectedIds = new Set(expected.map((a) => a.id))
    const out: { plan: ClassPlan; offering: CoachClassOffering; count: number }[] = []
    for (const { plan: ep, offering: eo } of earlierPlans) {
      const n = ep.tasks.filter((t) => {
        if (!t.athleteIds.some((id) => id === 'all' || expectedIds.has(id))) return false
        // Incomplete if any expected athlete it applies to has not
        // checked it off yet.
        const owed = [...expectedIds].some(
          (id) => (t.athleteIds.includes(id) || t.athleteIds.includes('all')) && !taskDoneFor(t, id),
        )
        if (!owed) return false
        return !plan.tasks.some(
          (mine) => mine.carriedFromPlanId === ep.id && mine.text === t.text,
        )
      }).length
      if (n > 0) out.push({ plan: ep, offering: eo, count: n })
    }
    return out
  }, [earlierPlans, expected, plan.tasks])

  const nameList = (list: Athlete[]) =>
    list
      .slice(0, 6)
      .map((a) => a.firstName || a.name)
      .join(', ') + (list.length > 6 ? ` +${list.length - 6} more` : '')

  return (
    <div className="min-w-0 rounded-xl border border-[var(--panel-border)]">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 p-4 text-left"
      >
        <div className="min-w-0">
          <p className="font-semibold text-[var(--text)]">
            {offering.time} · {formatDurationMinutes(CLASS_MINUTES)} · {offering.name}
          </p>
          {lastWeek.length > 0 && (
            <p className="mt-1 text-sm text-[var(--text)]">
              <span className="text-[var(--muted)]">Last week: </span>
              {nameList(lastWeek)}
            </p>
          )}
          {regulars.length > 0 && (
            <p className="mt-0.5 text-sm text-[var(--text)]">
              <span className="text-[var(--muted)]">Usually here: </span>
              {nameList(regulars)}
            </p>
          )}
          {lastWeek.length === 0 && regulars.length === 0 && (
            <p className="mt-1 text-sm text-[var(--muted)]">
              No attendance history yet
            </p>
          )}
          {plan.tasks.length > 0 && (
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              {plan.tasks.filter((t) => !taskDoneForAll(t, plan, athletes)).length} tasks open
            </p>
          )}
        </div>
        <span className="shrink-0 text-[var(--muted)]">{open ? '▾' : '▸'}</span>
      </button>

      {open && (
        <div className="border-t border-[var(--panel-border)] p-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Class notes
            <textarea
              value={plan.notes}
              onChange={(e) => setPlanNotes(plan.id, e.target.value)}
              rows={2}
              placeholder="What should this class focus on overall?"
              className="mt-1.5 block w-full rounded-lg border border-[var(--panel-border)] bg-[#0d1218] px-3 py-2 text-sm text-[var(--text)]"
            />
          </label>

          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Athlete tasks
          </p>
          {carryable.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {carryable.map(({ plan: ep, offering: eo, count }) => (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => {
                    carryOverTasks(ep.id, plan.id, expected.map((a) => a.id))
                  }}
                  className="w-full rounded-xl border border-amber-300/30 bg-amber-300/5 px-3 py-2 text-left text-sm text-[var(--text)]"
                >
                  <span className="font-semibold text-amber-200">
                    Carry over {count} task{count === 1 ? '' : 's'}
                  </span>{' '}
                  from {eo.time} · {eo.name}
                </button>
              ))}
            </div>
          )}
          {prevPlan && prevCopyCount > 0 && (
            <button
              type="button"
              onClick={() => copyPlanTasksFresh(prevPlan.id, plan.id)}
              className="mt-2 w-full rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-3 py-2 text-left text-sm text-[var(--text)]"
            >
              <span className="font-semibold">Use last week's checklist</span>{' '}
              <span className="text-[var(--muted)]">
                Copy {prevCopyCount} task{prevCopyCount === 1 ? '' : 's'} from {prevDateLabel},
                then trim what changed.
              </span>
            </button>
          )}
          {plan.tasks.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {plan.tasks.map((task, i) => {
                const names = task.athleteIds.includes('all')
                  ? ['Everyone']
                  : task.athleteIds.map(
                      (id) => athleteById(athletes, id)?.firstName || athleteById(athletes, id)?.name || 'Athlete',
                    )
                // Coach view: checked when every assigned athlete has
                // checked it off. Reps show only for a single-athlete
                // task, where one count is meaningful.
                const done = taskDoneForAll(task, plan, athletes)
                const assignees = taskAssignees(task, plan, athletes)
                const reps = assignees.length === 1 ? taskRepsDoneFor(task, assignees[0]) : null
                return (
                  <li
                    key={task.id}
                    style={rowStyle(i)}
                    className="flex items-center gap-2 rounded-lg border border-[var(--panel-border)] px-3 py-2"
                  >
                    <DragGrip {...handleProps(i)} />
                    <button
                      type="button"
                      onClick={() => togglePlanTask(plan.id, task.id)}
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                        done
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                          : 'border-[var(--panel-border)]'
                      }`}
                      aria-label={done ? 'Mark not done' : 'Mark done'}
                    >
                      {done ? '✓' : ''}
                    </button>
                    <span
                      className={`min-w-0 flex-1 break-words text-sm ${
                        done ? 'text-[var(--muted)] line-through' : 'text-[var(--text)]'
                      }`}
                    >
                      <span className="mr-1.5 rounded bg-white/10 px-1.5 py-0.5 text-xs">
                        {names.slice(0, 3).join(', ')}
                        {names.length > 3 ? ` +${names.length - 3}` : ''}
                      </span>
                      {task.text}
                      {task.repsTarget ? (
                        <span className="ml-1.5 text-xs text-[var(--muted)]">
                          {reps === null ? `${task.repsTarget} reps` : `${reps}/${task.repsTarget} reps`}
                        </span>
                      ) : null}
                      {task.carriedFromPlanId && (
                        <span className="ml-1.5 text-xs italic text-[var(--muted)]">
                          carried over
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => removePlanTask(plan.id, task.id)}
                      className="shrink-0 text-xs text-[var(--muted)] hover:text-[var(--bad)]"
                      aria-label="Remove task"
                    >
                      ✕
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="mt-2 flex flex-col gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => toggleAthleteChip('all')}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  taskAthleteIds.includes('all')
                    ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border border-[var(--panel-border)] text-[var(--muted)]'
                }`}
              >
                Everyone
              </button>
              {expected.map((a) => {
                const on = taskAthleteIds.includes(a.id)
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => toggleAthleteChip(a.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                      on
                        ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                        : 'border border-[var(--panel-border)] text-[var(--muted)]'
                    }`}
                  >
                    {a.firstName || a.name}
                  </button>
                )
              })}
              {!addAthleteOpen ? (
                <button
                  type="button"
                  onClick={() => setAddAthleteOpen(true)}
                  className="rounded-full border border-dashed border-[var(--panel-border)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)]"
                >
                  + Add athlete
                </button>
              ) : (
                <span className="min-w-44 flex-1">
                  <AthleteSearchField
                    athletes={athletes}
                    query={addAthleteQuery}
                    onQuery={setAddAthleteQuery}
                    excludeIds={expected.map((a) => a.id)}
                    placeholder="Add an athlete who will be there"
                    emptyText="No names match that search."
                    onPick={(a) => {
                      stampPlanAthlete(plan.id, a.id)
                      onTaskAthletes([a.id])
                      setAddAthleteQuery('')
                      setAddAthleteOpen(false)
                    }}
                  />
                </span>
              )}
            </div>
            <div className="flex min-w-0 gap-2">
              <input
                value={taskInput}
                onChange={(e) => onTaskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addTask()
                }}
                placeholder="Add a focus task, e.g. hollow holds"
                className="min-w-0 flex-1 rounded-lg border border-[var(--panel-border)] bg-[#0d1218] px-3 py-2 text-sm text-[var(--text)]"
              />
              <input
                value={repsInput}
                onChange={(e) => setRepsInput(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="Reps"
                inputMode="numeric"
                className="w-16 shrink-0 rounded-lg border border-[var(--panel-border)] bg-[#0d1218] px-2 py-2 text-center text-sm text-[var(--text)]"
                aria-label="Rep count (optional)"
              />
              <button
                type="button"
                onClick={addTask}
                className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
              >
                Add
              </button>
            </div>
            <PastTaskChips
              athleteIds={taskAthleteIds}
              onPick={(text, reps) => {
                onTaskInput(text)
                setRepsInput(reps ? String(reps) : '')
              }}
            />
            {soloAthlete && (
              <ReuseChecklist
                athlete={soloAthlete}
                beforeDate={plan.date}
                target={plan}
                refreshKey={plansTick}
                onPick={(src) => copyChecklistForAthlete(src.id, plan.id, soloAthlete.id)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Previously-written tasks for the selected athletes, for quick re-assignment.
 * Tapping one fills the text and reps inputs so the coach can edit before adding.
 */
function PastTaskChips({
  athleteIds,
  onPick,
}: {
  athleteIds: string[]
  onPick: (text: string, repsTarget?: number) => void
}) {
  const past = useMemo(() => {
    const ids = athleteIds.filter((id) => id !== 'all')
    if (ids.length === 0) return []
    const seen = new Map<string, { text: string; repsTarget?: number }>()
    for (const id of ids) {
      for (const t of pastTasksForAthlete(id, 8)) {
        const key = t.text.toLowerCase()
        if (!seen.has(key)) seen.set(key, t)
      }
    }
    return [...seen.values()].slice(0, 8)
  }, [athleteIds])

  if (past.length === 0) return null

  return (
    <div className="mt-1.5">
      <p className="text-[11px] text-[var(--muted)]">Used before, tap to reuse:</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {past.map((t, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onPick(t.text, t.repsTarget)}
            className="rounded-full border border-[var(--panel-border)] px-2.5 py-1 text-xs text-[var(--muted)] hover:text-[var(--text)]"
          >
            {t.text}
            {t.repsTarget ? ` · ${t.repsTarget}` : ''}
          </button>
        ))}
      </div>
    </div>
  )
}
