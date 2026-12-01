import { useEffect, useMemo, useRef, useState } from 'react'
import type { Athlete } from '../../types'
import { isCoachProfile, profileRole } from '../../lib/profileRole'
import { linkAthleteToCoach } from '../../lib/coachLink'
import { associateAthletesWithGym, homeGym } from '../../lib/gymScope'
import {
  WEEKDAYS,
  addClassNote,
  attendeeLabel,
  classLabel,
  coachFractionLabel,
  coachPresenceFraction,
  COACH_FRACTIONS,
  endClassMeeting,
  getActiveMeeting,
  getMeeting,
  hydrateCoachClasses,
  loadOfferingsForCoach,
  markClassAttendance,
  markCoachPresent,
  offeringHelperCoachIds,
  offeringLeadCoachId,
  priorOfferingAthleteIds,
  publishClassList,
  removeClassAttendance,
  removeOffering,
  resolveAttendeeAthletes,
  resolvePresentCoaches,
  rosterAthletes,
  classCoachesLabel,
  saveOffering,
  setCoachPresenceFraction,
  setOfferingCoachRoles,
  setOfferingExtras,
  setOfferingRoster,
  startClassMeeting,
  subscribeCoachClasses,
  toggleOfferingRoster,
  unmarkCoachPresent,
  type ClassMeeting,
  type CoachClassOffering,
  type Weekday,
} from '../../lib/coachClasses'
import { splitPersonName } from '../../lib/classStation'
import { AssignClassHomework } from './AssignClassHomework'
import { ClassRecapList } from './ClassRecapList'
import { EndClassPrompt } from './EndClassPrompt'
import { AthleteAvatar, AthleteName } from '../AthleteAvatar'
import { SessionClock } from './SessionClock'
import { ClassAthleteDesk } from './ClassAthleteDesk'
import { ChalkboardPanel } from './ChalkboardPanel'
import { ClassExtraPicker } from './ClassExtraPicker'
import type { ClassExtraExercise } from '../../types'
import { NoteAudiencePicker } from '../lesson/NoteAudiencePicker'
import type { NoteAudience } from '../../lib/noteAudience'
import { fileClassVideos } from '../../lib/athleteVideoStore'

/**
 * After a class ends, file every video saved under that class into each
 * attending athlete's folder. Fire-and-forget: never blocks the UI, and
 * the server dedupes so running it twice is harmless.
 */
async function fileEndedClassVideos(
  meeting: ClassMeeting,
  athletes: Athlete[],
): Promise<void> {
  try {
    if (!meeting.offeringId) return
    const people = resolveAttendeeAthletes(meeting, athletes)
    const ids = people.map((p) => p.id).filter(Boolean)
    if (ids.length === 0) return
    await fileClassVideos(meeting.offeringId, ids)
  } catch {
    /* filing is best-effort; the class videos stay under the class folder */
  }
}

type Props = {
  coach: Athlete
  athletes: Athlete[]
  onOpenStation: () => void
  onOpenShapeTest: () => void
  onOpenNamesTest?: () => void
  onOpenSkillPathGuide?: () => void
  onClose: () => void
  onAthletesChange: (next: Athlete[]) => void
  onViewProfile?: (id: string) => void
  /** Offering id to glow on the picker, guiding the coach to the right class. */
  highlightOfferingId?: string | null
  onCompareItem?: (payload: { src: string; name: string; itemId?: string }) => void
}

type Screen = 'pick' | 'roll' | 'live' | 'assign' | 'schedule'

export function ClassSession({
  coach,
  athletes,
  onOpenStation,
  onOpenShapeTest,
  onOpenNamesTest,
  onOpenSkillPathGuide,
  onClose,
  onAthletesChange,
  onViewProfile,
  highlightOfferingId,
  onCompareItem,
}: Props) {
  const [offerings, setOfferings] = useState<CoachClassOffering[]>(() =>
    loadOfferingsForCoach(coach.id),
  )
  const [screen, setScreen] = useState<Screen>('pick')
  const [ended, setEnded] = useState<ClassMeeting | null>(null)
  const [endAsk, setEndAsk] = useState(false)
  const [tick, setTick] = useState(0)
  const startingRef = useRef(false)

  const refresh = () => {
    setOfferings(loadOfferingsForCoach(coach.id))
    setTick((n) => n + 1)
  }

  useEffect(() => subscribeCoachClasses(refresh), [])
  useEffect(() => {
    void hydrateCoachClasses().then(refresh)
  }, [])

  const live = getActiveMeeting(coach.id)
  void tick

  useEffect(() => {
    if (live && screen === 'pick') setScreen('roll')
  }, [live?.id, screen])

  const offeringFor = (id: string) => offerings.find((o) => o.id === id)

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#07110e] text-[var(--text)]">
      <header className="flex items-center justify-between gap-3 px-4 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
            {live ? 'Class is running' : screen === 'assign' ? 'Class ended' : 'Today · Class'}
          </p>
          <p className="text-sm text-white/60">
            {live && screen === 'roll'
              ? 'Tap your name if you are here'
              : live
              ? classLabel(offeringFor(live.offeringId) ?? { name: 'Class', weekday: 'Monday', time: '' })
              : screen === 'assign'
                ? 'Homework for who was here'
                : 'Which class are you running?'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold"
        >
          {live ? 'Keep class running' : 'Close'}
        </button>
      </header>

      {live && (
        <div className="mx-4 mb-2 rounded-xl border border-[var(--accent)]/50 bg-[#102820] px-3 py-2 text-sm text-[var(--accent)]">
          Live now · {classLabel(offeringFor(live.offeringId) ?? { name: 'Class', weekday: 'Monday', time: '' })}
          . This hour stays open until you tap End class.
        </div>
      )}

      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col overflow-y-auto px-4 pb-10">
        {live && onOpenSkillPathGuide && (
          <button
            type="button"
            onClick={onOpenSkillPathGuide}
            className="sl-skill-glow sl-left mt-2 w-full px-4 py-4"
          >
            <span className="block text-left text-sm font-bold text-white">Skill path guide</span>
            <span className="block text-left text-xs text-white/70">
              What each skill needs, what can bend, what to ask your coach
            </span>
          </button>
        )}
        {screen === 'schedule' && (
          <ScheduleEditor
            coachId={coach.id}
            offerings={offerings}
            athletes={athletes}
            onAthletesChange={onAthletesChange}
            onBack={() => {
              refresh()
              setScreen('pick')
            }}
            onChanged={refresh}
            onCompareItem={onCompareItem}
          />
        )}

        {screen === 'pick' && !live && (
          <div className="flex flex-col gap-4 pt-4">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">Start a class</h2>
              <p className="mt-2 text-sm text-white/65">
                Pick a class you teach. Other coaches’ hours stay on their
                desks. Search Profiles when you need someone new on the floor.
                Ending class asks whether to write Class nights, opening
                Start and End alone does not log anyone.
              </p>
            </div>
            {offerings.length === 0 ? (
              <QuickAddClass coachId={coach.id} athletes={athletes} onSaved={() => refresh()} />
            ) : (
              <div className="flex flex-col gap-2">
                {offerings.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      if (startingRef.current) return
                      startingRef.current = true
                      startClassMeeting(o)
                      setScreen('roll')
                      window.setTimeout(() => {
                        startingRef.current = false
                      }, 800)
                    }}
                    className={
                      o.id === highlightOfferingId
                        ? 'sl-offering-glow flex items-center gap-3 rounded-2xl px-4 py-4 text-left text-[var(--on-accent)]'
                        : 'flex items-center gap-3 rounded-2xl bg-gradient-to-br from-[#5cf0c8] via-[#2dd4a8] to-[#147a62] px-4 py-4 text-left text-[var(--on-accent)]'
                    }
                  >
                    <CoachPhotoStack offering={o} athletes={athletes} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xl font-bold">{o.name}</span>
                      <span className="text-sm font-medium opacity-80">
                        {o.weekday} {o.time}
                        {classCoachesLabel(o, athletes)
                          ? ` · ${classCoachesLabel(o, athletes)}`
                          : ''}
                        {o.rosterIds.length
                          ? ` · ${o.rosterIds.length} on roster`
                          : ' · add a roster'}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setScreen('schedule')}
              className="rounded-2xl border border-white/15 px-4 py-3 text-sm font-semibold"
            >
              {offerings.length ? 'Edit classes and rosters' : 'Add a class I teach'}
            </button>
            <ClassRecapList
              athletes={athletes}
              viewer={coach}
              classInSession={Boolean(live)}
              onAthletesChange={onAthletesChange}
              title="Ended recently"
            />
          </div>
        )}

        {screen === 'roll' && live && (
          <ClassRollCall
            meeting={getMeeting(live.id) ?? live}
            offering={offeringFor(live.offeringId)}
            athletes={athletes}
            coachId={coach.id}
            onAthletesChange={onAthletesChange}
            onChanged={refresh}
            onCoachDesk={() => setScreen('live')}
            onStation={onOpenStation}
            onShapeTest={onOpenShapeTest}
          />
        )}

        {screen === 'live' && live && (
          <LiveClass
            meeting={getMeeting(live.id) ?? live}
            offering={offeringFor(live.offeringId)}
            athletes={athletes}
            coach={coach}
            onStation={onOpenStation}
            onShapeTest={onOpenShapeTest}
            onNamesTest={onOpenNamesTest}
            onOpenRoll={() => setScreen('roll')}
            onChanged={refresh}
            onAthletesChange={onAthletesChange}
            onViewProfile={onViewProfile}
            onAskEnd={() => setEndAsk(true)}
            onCompareItem={onCompareItem}
          />
        )}

        {endAsk && live && (
          <EndClassPrompt
            count={live.attendees.length}
            onLog={() => {
              const done = endClassMeeting(live.id, { logAttendance: true })
              setEndAsk(false)
              setEnded(done)
              setScreen('assign')
              if (done) void fileEndedClassVideos(done, athletes)
            }}
            onSkip={() => {
              const done = endClassMeeting(live.id, { logAttendance: false })
              setEndAsk(false)
              setEnded(done)
              setScreen('assign')
              if (done) void fileEndedClassVideos(done, athletes)
            }}
            onStay={() => setEndAsk(false)}
          />
        )}

        {screen === 'assign' && ended && (
          <AssignClassHomework
            meeting={ended}
            offering={offeringFor(ended.offeringId)}
            athletes={athletes}
            coach={coach}
            onDone={onClose}
            onAthletesChange={onAthletesChange}
          />
        )}
      </div>
    </div>
  )
}

function ClassRollCall({
  meeting,
  offering,
  athletes,
  coachId,
  onAthletesChange,
  onChanged,
  onCoachDesk,
  onStation,
  onShapeTest,
}: {
  meeting: ClassMeeting
  offering?: CoachClassOffering
  athletes: Athlete[]
  coachId: string
  onAthletesChange?: (next: Athlete[]) => void
  onChanged: () => void
  onCoachDesk: () => void
  onStation: () => void
  onShapeTest: () => void
}) {
  const [query, setQuery] = useState('')
  const present = resolveAttendeeAthletes(meeting, athletes)
  const presentIds = new Set(present.map((a) => a.id))
  const priorIds = priorOfferingAthleteIds(offering?.id)
  const rosterIds = new Set(offering?.rosterIds ?? [])
  const coaches = athletes.filter((a) => isCoachProfile(a))
  const presentCoaches = resolvePresentCoaches(meeting, athletes)
  const presentCoachIds = new Set(presentCoaches.map((a) => a.id))
  const kids = athletes.filter((a) => profileRole(a) === 'athlete' || !a.role)
  const coachGym = homeGym(athletes.find((a) => a.id === coachId) ?? null)
  const q = query.trim().toLowerCase()
  const matches = kids.filter((a) => !q || a.name.toLowerCase().includes(q))
  const coachMatches = coaches.filter((a) => !q || a.name.toLowerCase().includes(q))

  const checkIn = (a: Athlete) => {
    if (presentIds.has(a.id)) return
    const parts = splitPersonName(a.name)
    markClassAttendance({
      meetingId: meeting.id,
      athleteId: a.id,
      firstName: a.firstName || parts.firstName,
      lastName: a.lastName || parts.lastName,
      source: rosterIds.has(a.id) ? 'roster' : 'manual',
      logged: false,
    })
    // Being marked present associates the athlete with the gym.
    onAthletesChange?.(
      associateAthletesWithGym(
        linkAthleteToCoach(a.id, coachId),
        [a.id],
        offering?.gymName ?? coachGym,
      ),
    )
    onChanged()
  }

  const checkInCoach = (a: Athlete) => {
    if (presentCoachIds.has(a.id)) return
    markCoachPresent(meeting.id, a.id, 1)
    onChanged()
  }

  const setCoachFraction = (coachId: string, fraction: number) => {
    setCoachPresenceFraction(meeting.id, coachId, fraction)
    onChanged()
  }

  const removeCoach = (coachId: string) => {
    unmarkCoachPresent(meeting.id, coachId)
    onChanged()
  }

  const section = (title: string, rows: Athlete[]) => {
    if (rows.length === 0) return null
    return (
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-white/45">{title}</p>
        <ul className="mt-2 grid gap-2">
          {rows.map((a) => {
            const here = presentIds.has(a.id)
            if (here) {
              return (
                <li key={a.id}>
                  <div className="flex w-full items-center gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[#102820] px-4 py-4 text-left text-[var(--accent)]">
                    <AthleteAvatar athlete={a} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xl font-bold">{a.name}</span>
                      <span className="text-sm font-medium opacity-80">
                        Here tonight
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        removeClassAttendance(meeting.id, a.id)
                        onChanged()
                      }}
                      className="shrink-0 rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold text-white"
                      aria-label={`Undo check-in for ${a.name}`}
                    >
                      Undo
                    </button>
                  </div>
                </li>
              )
            }
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => checkIn(a)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-gradient-to-br from-[#5cf0c8] via-[#2dd4a8] to-[#147a62] px-4 py-4 text-left text-[var(--on-accent)]"
                >
                  <AthleteAvatar athlete={a} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xl font-bold">{a.name}</span>
                    <span className="text-sm font-medium opacity-80">
                      {"That's me"}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  const familiar = matches.filter((a) => priorIds.includes(a.id) && !presentIds.has(a.id))
  const rosterOnly = matches.filter(
    (a) => rosterIds.has(a.id) && !priorIds.includes(a.id) && !presentIds.has(a.id),
  )
  const rest = matches.filter(
    (a) => !priorIds.includes(a.id) && !rosterIds.has(a.id) && !presentIds.has(a.id),
  )
  const here = matches.filter((a) => presentIds.has(a.id))

  return (
    <div className="flex flex-col gap-5 pt-2">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
          Roll call
        </p>
        <h2 className="text-3xl font-bold tracking-tight">
          {offering ? offering.name : 'Class'}
        </h2>
        <p className="mt-2 text-sm text-white/65">
          Tap your name. The coach does not have to pick who is here.
          Names you have used in this class sit at the top.
        </p>
      </div>
      <input
        className="h-14 rounded-2xl border border-white/10 bg-black/30 px-4 text-lg"
        placeholder="Find your name…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {section('Here tonight', here)}
      {section('Been in this class', familiar)}
      {section('On the roster', rosterOnly)}
      {q && section('Other names', rest)}
      {!q && rest.length > 0 && (
        <p className="text-xs text-white/45">
          Type a few letters if you do not see your name. New tonight? Use New
          athlete · shape test.
        </p>
      )}
      {coachMatches.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-white/45">
            Coaches
          </p>
          <p className="mt-1 text-xs text-white/45">
            Mark which coaches are here. Coaches are not auto-selected when
            logging holds.
          </p>
          <ul className="mt-2 grid gap-2">
            {coachMatches.map((a) => {
              const here = presentCoachIds.has(a.id)
              const fraction = coachPresenceFraction(meeting, a.id)
              return (
                <li key={a.id}>
                  <div
                    className={`rounded-2xl px-4 py-3 ${
                      here
                        ? 'border border-[var(--accent)]/40 bg-[#102820]'
                        : 'bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <AthleteAvatar athlete={a} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-bold">{a.name}</span>
                        <span className="text-sm font-medium opacity-80">
                          {here ? coachFractionLabel(fraction) : 'Coach'}
                        </span>
                      </span>
                      {here ? (
                        <button
                          type="button"
                          onClick={() => removeCoach(a.id)}
                          className="shrink-0 rounded-full px-2 py-1 text-xs text-white/55"
                          aria-label={`Remove ${a.name}`}
                        >
                          ✕
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => checkInCoach(a)}
                          className="shrink-0 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold"
                        >
                          Here
                        </button>
                      )}
                    </div>
                    {here && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {COACH_FRACTIONS.map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setCoachFraction(a.id, f)}
                            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                              fraction === f
                                ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                                : 'bg-white/10 text-white/70'
                            }`}
                          >
                            {coachFractionLabel(f)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={onStation}
          className="rounded-2xl bg-[var(--accent)] px-4 py-4 text-left font-bold text-[var(--on-accent)]"
        >
          New athlete · shape test
          <span className="mt-1 block text-sm font-medium opacity-80">
            Also marks you here while class is open
          </span>
        </button>
        <button
          type="button"
          onClick={onShapeTest}
          className="rounded-2xl bg-white/10 px-4 py-4 text-left font-bold"
        >
          Shape test
          <span className="mt-1 block text-sm font-medium text-white/65">
            Pick your name, that is roll too
          </span>
        </button>
      </div>
      <button
        type="button"
        onClick={onCoachDesk}
        className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold"
      >
        Coach desk · {present.length} checked in
      </button>
    </div>
  )
}

function LiveClass({
  meeting,
  offering,
  athletes,
  coach,
  onStation,
  onShapeTest,
  onNamesTest,
  onOpenRoll,
  onChanged,
  onAthletesChange,
  onViewProfile,
  onAskEnd,
  onCompareItem,
}: {
  meeting: ClassMeeting
  offering?: CoachClassOffering
  athletes: Athlete[]
  coach: Athlete
  onStation: () => void
  onShapeTest: () => void
  onNamesTest?: () => void
  onOpenRoll: () => void
  onChanged: () => void
  onAthletesChange: (next: Athlete[]) => void
  onViewProfile?: (id: string) => void
  onAskEnd: () => void
  onCompareItem?: (payload: { src: string; name: string; itemId?: string }) => void
}) {
  const [pickId, setPickId] = useState('')
  const [classNote, setClassNote] = useState('')
  const [classAudience, setClassAudience] = useState<NoteAudience>('athlete')
  const pool = useMemo(() => {
    const roster = rosterAthletes(offering, athletes)
    if (roster.length > 0) return roster
    return athletes.filter((a) => profileRole(a) === 'athlete' || !a.role)
  }, [athletes, offering])
  const present = resolveAttendeeAthletes(meeting, athletes)
  const extras = athletes.filter(
    (a) =>
      (profileRole(a) === 'athlete' || !a.role) &&
      !present.some((p) => p.id === a.id) &&
      !pool.some((p) => p.id === a.id),
  )

  return (
    <div className="flex flex-col gap-4 pt-2">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
          Running
        </p>
        <h2 className="text-3xl font-bold tracking-tight">
          {offering ? classLabel(offering) : 'Class'}
        </h2>
        <p className="mt-2 text-sm text-white/65">
          {meeting.attendees.length} checked in
          {(meeting.coachPresence?.length ?? 0) > 0 &&
            ` · ${meeting.coachPresence!.length} coach${meeting.coachPresence!.length === 1 ? '' : 'es'}`}
          . Leave the iPad on roll call
          so they tap their name. Shape test and New athlete · shape test
          also mark roll while this class is open. Roster is not auto-checked.
        </p>
        <button
          type="button"
          onClick={onOpenRoll}
          className="mt-3 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]"
        >
          Leave iPad for roll call
        </button>
      </div>

      {onNamesTest && (
        <button type="button" onClick={onNamesTest} className="sl-names-glow sl-left px-4 py-4">
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#6ec8d6]">
            Coach tool
          </span>
          <span className="mt-1 block text-xl font-black">Names test</span>
          <span className="mt-1 block text-sm font-medium text-white/65">
            Every kid in this hour. Goes until you get them all right, hardest names first.
          </span>
        </button>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={onStation}
          className="rounded-2xl bg-[var(--accent)] px-4 py-4 text-left font-bold text-[var(--on-accent)]"
        >
          Class station
          <span className="mt-1 block text-sm font-medium opacity-80">
            New name, parent phone, test
          </span>
        </button>
        <button
          type="button"
          onClick={onShapeTest}
          className="rounded-2xl bg-white/10 px-4 py-4 text-left font-bold"
        >
          Shape test
          <span className="mt-1 block text-sm font-medium text-white/65">
            Who takes it is marked here
          </span>
        </button>
      </div>

      <div className="flex gap-2">
        <select
          className="h-12 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3"
          value={pickId}
          onChange={(e) => setPickId(e.target.value)}
        >
          <option value="">Add someone who is here…</option>
          {[...pool, ...extras]
            .filter((a) => !present.some((p) => p.id === a.id))
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
                {offering?.rosterIds.includes(a.id) ? '' : ' · not on roster'}
              </option>
            ))}
        </select>
        <button
          type="button"
          disabled={!pickId}
          onClick={() => {
            const a = athletes.find((row) => row.id === pickId)
            if (!a) return
            const parts = splitPersonName(a.name)
            markClassAttendance({
              meetingId: meeting.id,
              athleteId: a.id,
              firstName: a.firstName || parts.firstName,
              lastName: a.lastName || parts.lastName,
              source: offering?.rosterIds.includes(a.id) ? 'roster' : 'manual',
            })
            onAthletesChange?.(linkAthleteToCoach(a.id, coach.id))
            if (offering && !offering.rosterIds.includes(a.id)) {
              toggleOfferingRoster(offering.id, a.id)
            }
            setPickId('')
            onChanged()
          }}
          className="rounded-xl bg-white/10 px-3 text-sm font-semibold disabled:opacity-40"
        >
          Add
        </button>
      </div>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-white/45">
          Here tonight
        </p>
        {meeting.attendees.length === 0 ? (
          <p className="mt-2 text-sm text-white/55">Nobody on this class list yet.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {meeting.attendees.map((row, i) => (
              <li
                key={`${row.athleteId ?? row.firstName}-${i}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {row.athleteId ? (
                    <AthleteName
                      athlete={athletes.find((a) => a.id === row.athleteId) ?? {
                        name: attendeeLabel(row, athletes),
                      }}
                    />
                  ) : (
                    <span className="font-semibold">{attendeeLabel(row, athletes)}</span>
                  )}
                  <span className="ml-1 shrink-0 text-xs text-white/45">
                    {row.athleteId ? 'Profile' : 'Name only'}
                  </span>
                </span>
                <span className="flex shrink-0 gap-2">
                  {row.athleteId && onViewProfile && (
                    <button
                      type="button"
                      className="text-xs text-[var(--accent)] underline"
                      onClick={() => onViewProfile(row.athleteId!)}
                    >
                      View
                    </button>
                  )}
                  {row.athleteId && (
                    <button
                      type="button"
                      className="text-xs text-[var(--bad)] underline"
                      onClick={() => {
                        removeClassAttendance(meeting.id, row.athleteId!)
                        onChanged()
                      }}
                    >
                      Remove
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {(() => {
        const presentCoaches = resolvePresentCoaches(meeting, athletes)
        if (presentCoaches.length === 0) return null
        return (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/45">
              Coaches here
            </p>
            <ul className="mt-2 space-y-2">
              {presentCoaches.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <AthleteName athlete={a} />
                    <span className="ml-1 shrink-0 text-xs text-white/45">
                      {coachFractionLabel(coachPresenceFraction(meeting, a.id))}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="shrink-0 text-xs text-[var(--bad)] underline"
                    onClick={() => {
                      unmarkCoachPresent(meeting.id, a.id)
                      onChanged()
                    }}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )
      })()}

      <ClassAthleteDesk
        athletes={athletes}
        present={present}
        coach={coach}
        className={offering ? classLabel(offering) : 'Class'}
        meetingId={meeting.id}
        onAthletesChange={onAthletesChange}
      />

      <ChalkboardPanel viewer={coach} offeringId={offering?.id} onCompareItem={onCompareItem} />

      {/* Class clock with arcade switches, clock, hold contest, or rep counter. */}
      <SessionClock
        athletes={athletes}
        present={present}
        signedIn={coach}
        coach
        className={offering ? classLabel(offering) : undefined}
        meetingId={meeting.id}
      />

      <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
          Class notes
        </p>
        <p className="mt-1 text-xs text-white/55">
          For the hour. Shows on the class recap.
        </p>
        {(meeting.notes ?? []).slice(0, 4).map((note) => (
          <p key={note.id} className="mt-2 rounded-lg bg-black/25 px-3 py-2 text-sm">
            {note.text}
          </p>
        ))}
        <NoteAudiencePicker value={classAudience} onChange={setClassAudience} />
        <textarea
          value={classNote}
          onChange={(e) => setClassNote(e.target.value)}
          rows={2}
          placeholder="Note for this class…"
          className="mt-2 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={!classNote.trim()}
          onClick={() => {
            addClassNote(meeting.id, classNote.trim(), {
              authorId: coach.id,
              authorName: coach.name,
              audience: classAudience,
            })
            setClassNote('')
            onChanged()
          }}
          className="mt-2 h-11 rounded-xl bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-40"
        >
          Save class note
        </button>
      </div>

      <button
        type="button"
        onClick={onAskEnd}
        className="mt-2 h-14 rounded-2xl border-2 border-[var(--bad)] bg-[#2a1518] text-lg font-bold text-[var(--bad)]"
      >
        End class · assign homework
      </button>
    </div>
  )
}

function QuickAddClass({
  coachId,
  athletes,
  onSaved,
}: {
  coachId: string
  athletes: Athlete[]
  onSaved: () => void
}) {
  const [name, setName] = useState('Connections')
  const [weekday, setWeekday] = useState<Weekday>('Monday')
  const [time, setTime] = useState('5pm')
  const kids = athletes.filter((a) => profileRole(a) === 'athlete' || !a.role)
  const coaches = athletes.filter((a) => isCoachProfile(a))
  const [roster, setRoster] = useState<string[]>([])
  const [leadCoachId, setLeadCoachId] = useState(coachId)
  const [helperCoachIds, setHelperCoachIds] = useState<string[]>([])
  const [extras, setExtras] = useState<ClassExtraExercise[]>([])
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
      <p className="text-sm text-white/70">
        Name the class, then tap who is usually in it. Tonight you only pick from that list.
      </p>
      <input
        className="h-14 rounded-2xl border border-white/10 bg-black/30 px-4 text-lg"
        placeholder="Class type, Connections, Elevate, Reps w/ Logan"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-2">
        <select
          className="h-12 rounded-xl border border-white/10 bg-black/30 px-3"
          value={weekday}
          onChange={(e) => setWeekday(e.target.value as Weekday)}
        >
          {WEEKDAYS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <input
          className="h-12 rounded-xl border border-white/10 bg-black/30 px-3"
          placeholder="5pm"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
      </div>
      <CoachRolePicker
        coaches={coaches}
        leadId={leadCoachId}
        helperIds={helperCoachIds}
        onChange={(lead, helpers) => {
          setLeadCoachId(lead)
          setHelperCoachIds(helpers)
        }}
      />
      <RosterPicker athletes={kids} selected={roster} onChange={setRoster} />
      <ClassExtraPicker extras={extras} onChange={setExtras} />
      <button
        type="button"
        disabled={!name.trim()}
        onClick={() => {
          saveOffering({
            coachId: leadCoachId || coachId,
            leadCoachId: leadCoachId || coachId,
            helperCoachIds,
            coachIds: [leadCoachId || coachId, ...helperCoachIds],
            name: name.trim(),
            weekday,
            time: time.trim() || '5pm',
            rosterIds: roster,
            extraExercises: extras,
          })
          onSaved()
        }}
        className="h-14 rounded-2xl bg-[var(--accent)] text-lg font-bold text-[var(--on-accent)] disabled:opacity-40"
      >
        Save this class
      </button>
    </div>
  )
}

function CoachPhotoStack({
  offering,
  athletes,
}: {
  offering: CoachClassOffering
  athletes: Athlete[]
}) {
  const lead = athletes.find((a) => a.id === offeringLeadCoachId(offering))
  const helpers = offeringHelperCoachIds(offering)
    .map((id) => athletes.find((a) => a.id === id))
    .filter((a): a is Athlete => Boolean(a))
  if (!lead && helpers.length === 0) return null
  return (
    <span className="flex shrink-0 items-end">
      {lead && (
        <AthleteAvatar athlete={lead} size="md" className="ring-2 ring-[#06281f]" />
      )}
      {helpers.map((helper) => (
        <AthleteAvatar
          key={helper.id}
          athlete={helper}
          size="sm"
          className="-ml-2 ring-2 ring-[#06281f]"
        />
      ))}
    </span>
  )
}

function CoachRolePicker({
  coaches,
  leadId,
  helperIds,
  onChange,
}: {
  coaches: Athlete[]
  leadId: string
  helperIds: string[]
  onChange: (leadId: string, helperIds: string[]) => void
}) {
  const setRole = (id: string, role: 'off' | 'lead' | 'help') => {
    if (role === 'lead') {
      const helpers = [leadId, ...helperIds].filter((x) => x && x !== id)
      onChange(id, helpers)
      return
    }
    if (role === 'help') {
      const nextLead = leadId === id ? helperIds[0] || '' : leadId
      const helpers = [...new Set([...(leadId === id ? [] : helperIds), id])].filter(
        (x) => x && x !== nextLead,
      )
      onChange(nextLead || id, nextLead ? helpers : helpers.filter((x) => x !== id))
      return
    }
    const helpers = helperIds.filter((x) => x !== id)
    if (leadId === id) {
      onChange(helpers[0] || '', helpers.slice(1))
      return
    }
    onChange(leadId, helpers)
  }

  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/45">
        Who is running · who is helping
      </p>
      <p className="mt-1 text-xs text-white/50">
        The coach running the hour shows first. Helpers stay on the class with them.
      </p>
      {coaches.length === 0 ? (
        <p className="mt-1 text-sm text-white/55">No coach profiles yet.</p>
      ) : (
        <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
          {coaches.map((a) => {
            const role = leadId === a.id ? 'lead' : helperIds.includes(a.id) ? 'help' : 'off'
            return (
              <li
                key={a.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-black/30 px-3 py-2"
              >
                <AthleteName athlete={a} />
                <span className="flex shrink-0 gap-1">
                  {(
                    [
                      ['off', 'Off'],
                      ['lead', 'Running'],
                      ['help', 'Helping'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRole(a.id, value)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                        role === value
                          ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                          : 'bg-white/10 text-white/70'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function RemoveClassAsk({
  offering,
  onKeep,
  onRemove,
}: {
  offering: CoachClassOffering
  onKeep: () => void
  onRemove: () => void
}) {
  return (
    <div className="fixed inset-0 z-[420] flex items-end justify-center bg-black/70 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#102018] p-5 shadow-2xl">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--bad)]">
          Remove class
        </p>
        <h3 className="mt-1 text-lg font-semibold">
          Are you sure you want to remove {classLabel(offering)}?
        </h3>
        <p className="mt-2 text-sm text-white/65">
          It comes off every phone and iPad on this gym link. The roster for
          this hour is removed with it.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onKeep}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
          >
            Keep class
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="rounded-lg border border-[var(--bad)] px-4 py-2 text-sm font-semibold text-[var(--bad)]"
          >
            Yes, remove
          </button>
        </div>
      </div>
    </div>
  )
}

function RosterPicker({
  athletes,
  selected,
  onChange,
  label = 'Class roster',
  onText = 'On roster',
  offText = 'Add',
}: {
  athletes: Athlete[]
  selected: string[]
  onChange: (next: string[]) => void
  label?: string
  onText?: string
  offText?: string
}) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/45">
        {label}
      </p>
      {athletes.length === 0 ? (
        <p className="mt-1 text-sm text-white/55">No profiles yet.</p>
      ) : (
        <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
          {athletes.map((a) => {
            const on = selected.includes(a.id)
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() =>
                    onChange(on ? selected.filter((id) => id !== a.id) : [...selected, a.id])
                  }
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                    on ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-black/30 text-white/80'
                  }`}
                >
                  <AthleteName athlete={a} />
                  <span className="text-xs">{on ? onText : offText}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function ScheduleEditor({
  coachId,
  offerings,
  athletes,
  onAthletesChange,
  onBack,
  onChanged,
  onCompareItem,
}: {
  coachId: string
  offerings: CoachClassOffering[]
  athletes: Athlete[]
  onAthletesChange: (next: Athlete[]) => void
  onBack: () => void
  onChanged: () => void
  onCompareItem?: (payload: { src: string; name: string; itemId?: string }) => void
}) {
  const [name, setName] = useState('')
  const [weekday, setWeekday] = useState<Weekday>('Monday')
  const [time, setTime] = useState('5pm')
  const [editId, setEditId] = useState<string | null>(null)
  const [pendingRemove, setPendingRemove] = useState<CoachClassOffering | null>(null)
  const [saveNote, setSaveNote] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const kids = athletes.filter((a) => profileRole(a) === 'athlete' || !a.role)
  const coaches = athletes.filter((a) => isCoachProfile(a))
  const editing = offerings.find((o) => o.id === editId) ?? null

  return (
    <div className="flex flex-col gap-4 pt-4">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Classes I teach</h2>
        <p className="mt-2 text-sm text-white/65">
          Listed Sunday through Saturday, morning to night. Every add or
          edit saves to the gym link. Use Save this list to every device
          after you change it on a phone or iPad so the other screens
          match. Same class name (Connections) can have more than one time.
        </p>
      </div>
      <input
        className="h-14 rounded-2xl border border-white/10 bg-black/30 px-4 text-lg"
        placeholder="Class type, Connections, Elevate, Reps w/ Logan"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-2">
        <select
          className="h-12 rounded-xl border border-white/10 bg-black/30 px-3"
          value={weekday}
          onChange={(e) => setWeekday(e.target.value as Weekday)}
        >
          {WEEKDAYS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <input
          className="h-12 rounded-xl border border-white/10 bg-black/30 px-3"
          placeholder="5pm"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
      </div>
      <button
        type="button"
        disabled={!name.trim()}
        onClick={() => {
          saveOffering({ coachId, name: name.trim(), weekday, time: time.trim() || '5pm' })
          setName('')
          onChanged()
        }}
        className="h-14 rounded-2xl bg-[var(--accent)] text-lg font-bold text-[var(--on-accent)] disabled:opacity-40"
      >
        Save class
      </button>
      <button
        type="button"
        disabled={saving || offerings.length === 0}
        onClick={() => {
          setSaving(true)
          setSaveNote(null)
          void publishClassList().then((ok) => {
            setSaving(false)
            setSaveNote(
              ok
                ? 'Saved to the gym. Phone, iPad, and laptop will show this list.'
                : 'Could not reach the gym file. Try again on this same link.',
            )
          })
        }}
        className="h-12 rounded-2xl border border-[var(--accent)]/50 bg-[#102820] text-sm font-semibold text-[var(--accent)] disabled:opacity-40"
      >
        {saving ? 'Saving to every device…' : 'Save this list to every device'}
      </button>
      {saveNote && <p className="text-sm text-[var(--accent)]">{saveNote}</p>}
      <ul className="space-y-3">
        {offerings.map((o) => (
          <li key={o.id} className="rounded-xl border border-white/10 bg-white/5 px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <CoachPhotoStack offering={o} athletes={athletes} />
                <span className="font-semibold">{classLabel(o)}</span>
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="text-xs underline"
                  onClick={() => setEditId(editId === o.id ? null : o.id)}
                >
                  {editId === o.id ? 'Done' : 'Edit'}
                </button>
                <button
                  type="button"
                  className="text-xs text-[var(--bad)] underline"
                  onClick={() => setPendingRemove(o)}
                >
                  Remove
                </button>
              </div>
            </div>
            <p className="mt-1 text-xs text-white/50">
              {classCoachesLabel(o, athletes)
                ? `${classCoachesLabel(o, athletes)} · `
                : ''}
              {o.rosterIds.length} athlete{o.rosterIds.length === 1 ? '' : 's'} on this class
              {o.extraExercises?.length
                ? ` · also ${o.extraExercises.map((ex) => ex.label).join(', ')}`
                : ''}
            </p>
            {editing?.id === o.id && (
              <div className="mt-2 flex flex-col gap-3">
                <CoachRolePicker
                  coaches={coaches}
                  leadId={offeringLeadCoachId(o) || coachId}
                  helperIds={offeringHelperCoachIds(o)}
                  onChange={(lead, helpers) => {
                    setOfferingCoachRoles(o.id, {
                      leadCoachId: lead || coachId,
                      helperCoachIds: helpers,
                    })
                    onChanged()
                  }}
                />
                <RosterPicker
                  athletes={kids}
                  selected={o.rosterIds}
                  onChange={(next) => {
                    setOfferingRoster(o.id, next)
                    // Joining a class roster associates the athlete with the gym.
                    const coachGym = homeGym(athletes.find((a) => a.id === coachId) ?? null)
                    onAthletesChange(
                      associateAthletesWithGym(athletes, next, o.gymName ?? coachGym),
                    )
                    onChanged()
                  }}
                />
                <ClassExtraPicker
                  extras={o.extraExercises ?? []}
                  onChange={(next) => {
                    setOfferingExtras(o.id, next)
                    onChanged()
                  }}
                />
                <ChalkboardPanel
                  viewer={athletes.find((a) => a.id === coachId) ?? null}
                  offeringId={o.id}
                  embed
                  onCompareItem={onCompareItem}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onBack} className="self-start text-sm text-white/50 underline">
        Back to start class
      </button>
      {pendingRemove && (
        <RemoveClassAsk
          offering={pendingRemove}
          onKeep={() => setPendingRemove(null)}
          onRemove={() => {
            removeOffering(pendingRemove.id)
            setPendingRemove(null)
            if (editId === pendingRemove.id) setEditId(null)
            onChanged()
          }}
        />
      )}
    </div>
  )
}
