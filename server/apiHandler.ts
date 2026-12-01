/**
 * Shared gym API used by Vite middleware (local) and the Vercel function.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { writeFile } from 'node:fs/promises'
import { join, normalize, sep } from 'node:path'
import {
  isResolvableVideoUrl,
  cacheResolvedIgMedia,
  publicOrProxyIgUrl,
  proxyInstagramMedia,
  lookupPostedBy,
  resolveSocialSlides,
  forgetResolvedSocial,
  sendJson,
} from './instagramResolve.ts'
import {
  canonicalSocialUrl,
  defaultSocialName,
  normalizeSocialHandle,
  postedByFromUrl,
  socialPlatform,
  youtubeVideoId,
} from '../src/lib/socialUrls.ts'
import { readLibraryFile, readRequestBody, writeLibraryFile } from './libraryStore.ts'
import { readCoachLibrary, writeCoachLibrary } from './coachLibraryStore.ts'
import { readRosterFile, rosterPeopleStamp, writeRosterFile } from './rosterStore.ts'
import {
  readRosterPhoto,
  readRosterPhotosFile,
  sendRosterPhotoFile,
  writeRosterPhotoBytes,
} from './rosterPhotoStore.ts'
import { readClipLoopsFile, writeClipLoopsFile } from './clipLoopsStore.ts'
import { readVideoAdjustmentsFile, writeVideoAdjustmentsFile } from './videoAdjustmentsStore.ts'
import { readFavoritesFile, writeFavoritesFile } from './favoritesStore.ts'
import {
  collagesForOwner,
  deleteCollage,
  readCollagesFile,
  upsertCollage,
  writeCollagesFile,
} from './collageStore.ts'
import {
  addCollageFeedPost,
  addFeedPostFromBody,
  addFeedPostFromUrl,
  addTextFeedPost,
  deleteFeedPost,
  findFeedPost,
  postsForClient,
  presentFeedPost,
  sendFeedFile,
  viewerMaySeeFeedPost,
  attachVideoToFeedPost,
  celebrateFeedPost,
  toggleFeedFist,
  toggleFeedHi5,
  toggleFeedLike,
  toggleFeedRepost,
} from './feedStore.ts'
import {
  mergeClassPlans,
  readClassPlans,
  writeClassPlans,
  type DiskClassPlan,
} from './classPlanStore.ts'
import {
  addCoachStillFromBody,
  deleteCoachStill,
  extrasForClient,
  readRequestBodyLimited as readCoachStillBody,
  sendCoachStillFile,
  writeCoachStillsFile,
} from './coachStillStore.ts'
import { readResearchFile, writeResearchFile } from './researchStore.ts'
import { readSocialFile, toggleFollowOnDisk, writeSocialFile } from './socialStore.ts'
import { readDiscussFile, writeDiscussFile } from './discussStore.ts'
import { readLearnNotesFile, writeLearnNotesFile } from './learnNotesStore.ts'
import { readCoachInterviewFile, writeCoachInterviewFile } from './coachInterviewStore.ts'
import {
  addIgStillFromBody,
  deleteIgStill,
  readRequestBodyLimited,
  sendIgStillFile,
  stillsForClient,
  updateIgStillMeta,
} from './igStillDisk.ts'
import { readShapeCopyFile, writeShapeCopyFile } from './shapeCopyStore.ts'
import { readStillCropFile, writeStillCropFile } from './stillCropStore.ts'
import {
  addAthleteVideoFromBody,
  addAthleteVideoFromUrl,
  athleteVideoClientUrl,
  deleteAthleteVideo,
  extForMime,
  fileClassVideosToAthletes,
  findAthleteVideo,
  getFolderToken,
  readRequestBuffer,
  renameAthleteVideo,
  sendAthleteVideoFile,
  videosForClient,
} from './athleteVideoDisk.ts'
import {
  cloudKeyForFile,
  r2Config,
  r2Enabled,
  signedR2PlaybackUrl,
} from './videoStorage.ts'
import { presignR2PutUrl } from './r2Client.ts'
import { readLessonsFile, writeLessonsFile } from './lessonStore.ts'
import { readCoachContentFile, writeCoachContentFile } from './coachContentStore.ts'
import { readCoachSystemsFile, writeCoachSystemsFile } from './coachSystemStore.ts'
import { addCoachMedia, readCoachMediaBuffer, sendCoachMediaFile } from './coachMediaDisk.ts'
import { isHomeGym, persistMode, readRevision } from './persist.ts'
import { sendContactsPage } from './contactsPage.ts'
import { readCoachClassesFile, writeCoachClassesFile } from './coachClassStore.ts'
import { readCoachHoursFile, writeCoachHoursFile } from './coachHoursStore.ts'
import { readTrainingEventsFile, writeTrainingEventsFile } from './trainingEventStore.ts'
import { readSkillPathsFile, writeSkillPathsFile } from './skillPathStore.ts'
import { readImproveNotesFile, writeImproveNotesFile } from './improveNotesStore.ts'
import { readDeskMessagesFile, writeDeskMessagesFile } from './deskMessagesStore.ts'
import { addNotice, markNoticesRead, noticesForClient, removeNotices } from './notifyStore.ts'
import { keyHelpersForClient, saveKeyHelperOverride } from './keyHelperStore.ts'
import { listCustomMapSkills, addCustomMapSkill, deleteCustomMapSkill } from './customMapSkillsStore.ts'
import { readChalkboardsFile, writeChalkboardsFile } from './chalkboardStore.ts'
import {
  addHighlight,
  addStoryFromBody,
  readStoryRequestBuffer,
  findStory,
  sendStoryFile,
  storiesForClient,
  viewerMaySeeStory,
} from './storyStore.ts'

import { handleAuthRoutes } from './auth/routes.ts'
import { gateApiRequest } from './auth/gate.ts'
import { handleShareCard } from './shareCard.ts'
import { handleShareLearn, handleShareLearnSection } from './shareLearn.ts'
import {
  getOrCreateGroupIntakeToken,
  getOrCreateIntakeToken,
  getOrCreateOpenIntakeToken,
  getOrCreateShareToken,
  handleShareIntake,
  handleShareIntakeSubmit,
  handleShareLibrary,
  handleShareFindAthlete,
  handleShareQuizSubmit,
  handleShareStillFile,
  handleShareStartLinks,
} from './shareLinks.ts'
import {
  handleShareFolder,
  handleShareFolderFile,
  handleShareFolderZip,
} from './shareFolder.ts'
import { authorizeRosterWrite, presentRosterForViewer } from './auth/rosterAccess.ts'
import { ensureParentDataRepair } from './auth/parentRepair.ts'
import {
  applyConsentPatch,
  athletesViewerMayConsent,
  canEditConsent,
  consentFieldsOf,
  parseConsentPatch,
} from './auth/consent.ts'
import { canAccessAthlete, canCoachAthlete, canEditAthlete, canParentAccessAthlete, canWriteCoachTools, isAdmin, parentLinkedFromRoster, type RosterAthlete } from './auth/permissions.ts'
import { writeAudit } from './auth/audit.ts'
import type { AuthUser } from './auth/types.ts'
import { appendHoldLog } from './holdLog.ts'
import { ensureSkillCardVideoSeeds } from './skillCardVideoSeeds.ts'

// One-time seed merge (idempotent): bundled skill-card videos land in
// data/skill-card-videos.json on boot.
ensureSkillCardVideoSeeds().catch((e) => console.error('[skill-card-video-seeds]', e))
import { readParentWellness, writeParentWellness } from './parentWellnessStore.ts'
import { patchStillTags, stillTagsForViewer } from './stillTags.ts'
import { handleCalendarApi } from './calendar/apiRoutes.ts'
import { handleMuseApi } from './museApi.ts'
import {
  createMuseKey,
  listMuseKeysFor,
  presentMuseKey,
  revokeMuseKey,
} from './auth/museKeys.ts'

/**
 * Muse-connection Bearer routes. These carry their own key auth in
 * handleMuseApi and never reach the session gate. Key management below
 * stays session-gated and admin-only.
 */
function isMuseBearerPath(path: string): boolean {
  return (
    path === '/api/muse/library' ||
    path === '/api/muse/library/items' ||
    path === '/api/muse/library/posted-by' ||
    path === '/api/muse/library/items/update' ||
    path === '/api/muse/philosophy' ||
    path === '/api/muse/coach-shapes' ||
    path === '/api/muse/roster/athletes' ||
    path === '/api/muse/classes' ||
    path === '/api/muse/athlete-notes' ||
    path === '/api/muse/homework-logs' ||
    path === '/api/muse/stories' ||
    path === '/api/muse/drills' ||
    path.startsWith('/api/muse/drills/') ||
    path === '/api/muse/skill-maps' ||
    path === '/api/muse/chalkboards' ||
    path.startsWith('/api/muse/chalkboards/') ||
    path === '/api/muse/lessons' ||
    path.startsWith('/api/muse/lessons/') ||
    path === '/api/muse/calendar/events' ||
    path.startsWith('/api/muse/progress/')
  )
}

const API_PATHS = new Set([
  '/api/admin/video-replace',
  '/api/admin/video-upload',
  '/api/admin/skill-card-videos',
  '/api/skill-card-videos',
  '/api/admin/proof-loops',
  '/api/proof-loops',
  '/api/admin/skill-card-hidden',
  '/api/skill-card-hidden',
  '/api/admin/skill-card-pinned',
  '/api/skill-card-pinned',
  '/api/auth/me',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/bootstrap',
  '/api/auth/accounts',
  '/api/auth/register',
  '/api/auth/delete-self',
  '/api/auth/password',
  '/api/auth/kiosk',
  '/api/auth/invite',
  '/api/auth/invites',
  '/api/auth/account-invite',
  '/api/auth/account-invites',
  '/api/auth/audit',
  '/api/auth/sessions',
  '/api/auth/devices',
  '/api/auth/unlock',
  '/api/auth/switch',
  '/api/auth/link',
  '/api/auth/linked',
  '/api/auth/verify',
  '/api/gyms',
  '/api/ig-resolve',
  '/api/ig-media',
  '/api/library',
  '/api/library/suggest',
  '/api/muse/keys',
  '/api/muse/keys/revoke',
  '/api/roster',
  '/api/roster-photos',
  '/api/roster-photo-file',
  '/api/revision',
  '/api/media-token',
  '/api/consent',
  '/api/parent-wellness',
  '/api/hold-logs',
  '/api/still-tags',
  '/api/contacts',
  '/api/contacts.csv',
  '/api/health',
  '/api/persist',
  '/api/ig-stills',
  '/api/ig-still-file',
  '/api/shape-copy',
  '/api/learn-notes',
  '/api/coach-interview',
  '/api/coach-stills',
  '/api/coach-still-file',
  '/api/still-crops',
  '/api/main-stills',
  '/api/athlete-videos',
  '/api/athlete-video-file',
  '/api/r2-upload-url',
  '/api/clip-loops',
  '/api/video-adjustments',
  '/api/favorites',
  '/api/collages',
  '/api/feed',
  '/api/feed-file',
  '/api/class-plans',
  '/api/notices',
  '/api/key-helpers',
  '/api/custom-map-skills',
  '/api/research',
  '/api/social',
  '/api/discuss',
  '/api/coach-library',
  '/api/lessons',
  '/api/quiz-results',
  '/api/coach-classes',
  '/api/coach-hours',
  '/api/training-events',
  '/api/skill-paths',
  '/api/improve-notes',
  '/api/desk-messages',
  '/api/chalkboards',
  '/api/coach-content',
  '/api/coach-systems',
  '/api/share/card',
  '/api/share/folder',
  '/api/share/folder-file',
  '/api/share/folder-zip',
  '/api/share/intake',
  '/api/share/intake-submit',
  '/api/share/gyms',
  '/api/share/library',
  '/api/share/start-links',
  '/api/share/find-athlete',
  '/api/athlete-videos/folder-token',
  '/api/athlete-videos/file-class',
  '/api/share-links/intake-token',
  '/api/share-links/intake-open-token',
  '/api/share-links/intake-group-token',
  '/api/share-links/library-token',
  '/api/share-links/parent-learn-token',
  '/api/share/learn',
  '/api/share/learn/section',
  '/api/coach-media-file',
  '/api/stories',
  '/api/story-file',
])

function requestUrl(req: IncomingMessage): URL {
  const raw = req.url ?? '/'
  if (/^https?:\/\//i.test(raw)) return new URL(raw)
  const host = (typeof req.headers.host === 'string' && req.headers.host) || '127.0.0.1'
  const proto =
    (typeof req.headers['x-forwarded-proto'] === 'string' && req.headers['x-forwarded-proto']) ||
    'http'
  return new URL(raw, `${proto}://${host}`)
}

function apiPath(pathname: string): string {
  if (API_PATHS.has(pathname)) return pathname
  if (!pathname.startsWith('/api/')) {
    const prefixed = `/api${pathname.startsWith('/') ? pathname : `/${pathname}`}`
    if (API_PATHS.has(prefixed)) return prefixed
  }
  return pathname
}

async function rosterAthleteById(id: string): Promise<{
  athlete: RosterAthlete | null
  athletes: RosterAthlete[]
}> {
  const roster = await readRosterFile()
  const athletes = (Array.isArray(roster.athletes) ? roster.athletes : []).filter(
    (row): row is RosterAthlete => Boolean(row && typeof row === 'object' && typeof (row as RosterAthlete).id === 'string'),
  ) as RosterAthlete[]
  return { athlete: athletes.find((row) => row.id === id) ?? null, athletes }
}

async function denyUnlessAthleteAccess(
  res: ServerResponse,
  user: AuthUser,
  athleteId: string,
  write: boolean,
): Promise<boolean> {
  const { athlete, athletes } = await rosterAthleteById(athleteId)
  if (!athlete) {
    sendJson(res, 404, { error: 'Athlete not found' })
    return true
  }
  const ok = write
    ? await canEditAthlete(user, athlete, athletes)
    : await canAccessAthlete(user, athlete, athletes)
  if (!ok) {
    sendJson(res, 403, { error: 'You cannot access that athlete.' })
    return true
  }
  return false
}

/**
 * Class plans a non-coach viewer may receive: only the parts that
 * concern their own athletes. Coaches and admins get everything.
 * Class plans keep whole-class ('all') tasks plus the viewer's
 * athletes' tasks; lesson plans are personal and go only to the
 * athletes the lesson was for (who then see the whole list, exactly
 * as the lesson card showed it).
 */
async function classPlansForViewer(
  plans: DiskClassPlan[],
  viewer: AuthUser,
): Promise<DiskClassPlan[]> {
  if (canWriteCoachTools(viewer)) return plans
  let allowed: string[] = []
  if (viewer.role === 'athlete' && viewer.rosterProfileId) {
    allowed = [viewer.rosterProfileId]
  } else if (viewer.role === 'parent') {
    const { athletes } = await rosterAthleteById('')
    allowed = parentLinkedFromRoster(viewer, athletes)
  }
  const allowedSet = new Set(allowed)
  if (allowedSet.size === 0) return []
  const out: DiskClassPlan[] = []
  for (const plan of plans) {
    const isLesson = plan.offeringId.startsWith('lesson:')
    const owner =
      (plan.athleteIds ?? []).some((id) => allowedSet.has(id)) ||
      plan.tasks.some((t) => t.athleteIds.some((id) => id !== 'all' && allowedSet.has(id)))
    if (isLesson) {
      if (owner) out.push(plan)
      continue
    }
    const tasks = plan.tasks.filter(
      (t) => t.athleteIds.includes('all') || t.athleteIds.some((id) => allowedSet.has(id)),
    )
    if (tasks.length > 0) out.push({ ...plan, tasks })
  }
  return out
}

/** Words dropped from a video title when deriving tag words. */
const TITLE_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'this', 'that', 'your', 'you', 'are',
  'into', 'how', 'why', 'what', 'when', 'then', 'than', 'but', 'not', 'all',
  'can', 'just', 'like', 'get', 'got', 'one', 'two', 'new', 'best', 'top',
  'free', 'video', 'watch', 'here', 'more', 'part',
])

function titleTagWords(title: string, authorHandle: string | null): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const push = (raw: string) => {
    const word = raw.toLowerCase().replace(/[^a-z0-9-]/g, '')
    if (word.length < 3 || TITLE_STOPWORDS.has(word) || seen.has(word)) return
    seen.add(word)
    out.push(word)
  }
  if (authorHandle) push(authorHandle)
  for (const word of title.split(/[\s_]+/)) push(word)
  return out.slice(0, 12)
}

function fallbackFilingName(url: string, postedBy: string | null): string {
  if (postedBy) return `@${postedBy}`
  if (socialPlatform(canonicalSocialUrl(url))) return defaultSocialName(url)
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean)
    const last = parts[parts.length - 1]
    if (last) return decodeURIComponent(last).slice(0, 120)
  } catch {
    /* fall through to the raw URL */
  }
  return url.slice(0, 120)
}

/**
 * Best-effort name, tags and author for a video URL, to pre-fill the
 * share-player edit fields. YouTube gives a real title and author through
 * public oEmbed, no key needed. Instagram, TikTok and Facebook expose no
 * caption or title to a server fetch (the reel page is a login shell), so
 * the suggestion there is the resolved author handle only and the fields
 * stay editable for the coach to fill in. A failed lookup never throws:
 * the caller falls back to the URL-derived defaults.
 */
async function suggestLibraryFiling(rawUrl: string): Promise<{
  name: string
  keywords: string[]
  postedBy: string | null
  source: 'oembed' | 'resolved' | 'url'
}> {
  const url = (rawUrl ?? '').trim()
  if (!/^https?:\/\//i.test(url)) return { name: '', keywords: [], postedBy: null, source: 'url' }
  // YouTube: public oEmbed returns the title and author with no key.
  if (youtubeVideoId(url)) {
    try {
      const res = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
        { signal: AbortSignal.timeout(6000) },
      )
      if (res.ok) {
        const data = (await res.json()) as { title?: string; author_url?: string; author_name?: string }
        const handle = normalizeSocialHandle(
          data.author_url?.match(/youtube\.com\/@([A-Za-z0-9._-]+)/i)?.[1] ?? data.author_name ?? null,
        )
        const title = typeof data.title === 'string' ? data.title.trim().slice(0, 120) : ''
        if (title) {
          return { name: title, keywords: titleTagWords(title, handle), postedBy: handle, source: 'oembed' }
        }
        if (handle) {
          return { name: `@${handle}`, keywords: [handle.toLowerCase()], postedBy: handle, source: 'oembed' }
        }
      }
    } catch {
      /* fall through to the URL-derived fallback */
    }
  }
  const fromUrl = postedByFromUrl(url)
  let postedBy = fromUrl
  if (!postedBy) {
    try {
      postedBy = await Promise.race([
        lookupPostedBy(url),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
      ])
    } catch {
      postedBy = null
    }
  }
  return {
    name: fallbackFilingName(url, postedBy),
    keywords: postedBy ? [postedBy.toLowerCase()] : [],
    postedBy,
    source: fromUrl ? 'url' : postedBy ? 'resolved' : 'url',
  }
}

/** Returns true when this request is a Shape Lab API call (response already written). */
export async function handleShapeLabApi(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<boolean> {
  const url = requestUrl(req)
  const path = apiPath(url.pathname)
  if (path === '/api/calendar' || path.startsWith('/api/calendar/')) {
    const sub = path.slice('/api/calendar'.length) || '/'
    return await handleCalendarApi(req, res, sub)
  }
  if (isMuseBearerPath(path)) {
    const handled = await handleMuseApi(req, res, path)
    if (handled) return true
  }
  if (!API_PATHS.has(path) && !path.startsWith('/api/coach-ed/')) return false

  if (path === '/api/health') {
    sendJson(res, 200, { ok: true, homeGym: isHomeGym(), mode: persistMode(), holdBuild: 'lace' })
    return true
  }
  if (path.startsWith('/api/auth')) {
    return handleAuthRoutes(req, res, path)
  }

  // Public shareable skill cards — no sign-in required. Only exposes
  // public card content (guide prose + reference videos); everything else
  // still goes through the gate below.
  if (path === '/api/share/card') {
    return handleShareCard(req, res, url)
  }

  // Public shareable athlete video folders — no sign-in required. The
  // unguessable folder token is the only secret; every request validates
  // it before serving anything. No upload, rename, or delete here.
  if (path === '/api/share/folder') {
    return handleShareFolder(req, res, url)
  }
  if (path === '/api/share/folder-file') {
    return handleShareFolderFile(req, res, url)
  }
  if (path === '/api/share/folder-zip') {
    return handleShareFolderZip(req, res, url)
  }

  // Public shareable intake + study library — no sign-in required. The
  // unguessable token is the only secret; every request validates it.
  if (path === '/api/share/intake') {
    await handleShareIntake(req, res, url)
    return true
  }
  if (path === '/api/share/intake-submit') {
    await handleShareIntakeSubmit(req, res, url)
    return true
  }
  // Public gym list for the invite setup page and the group intake form.
  // Names only: no roster, no accounts, nothing that identifies anyone.
  if (path === '/api/share/gyms') {
    const { listGyms } = await import('./gymStore.ts')
    const gyms = await listGyms()
    sendJson(res, 200, { gyms: gyms.map((g) => ({ id: g.id, name: g.name })) })
    return true
  }
  if (path === '/api/share/library') {
    await handleShareLibrary(req, res, url)
    return true
  }
  if (path === '/api/share/start-links') {
    await handleShareStartLinks(req, res, url)
    return true
  }
  if (path === '/api/share/learn') {
    await handleShareLearn(req, res, url)
    return true
  }
  if (path === '/api/share/learn/section') {
    await handleShareLearnSection(req, res, url)
    return true
  }
  if (path === '/api/share/find-athlete') {
    await handleShareFindAthlete(req, res, url)
    return true
  }
  if (path === '/api/share/quiz-submit') {
    await handleShareQuizSubmit(req, res, url)
    return true
  }
  if (path === '/api/share/still-file') {
    await handleShareStillFile(req, res, url)
    return true
  }
  if (path === '/api/share/still-direct') {
    const { handleShareStillDirect } = await import('./shareLinks.ts')
    await handleShareStillDirect(req, res, url)
    return true
  }

  const gate = await gateApiRequest(req, res, path)
  if (gate.handled) return true
  const viewer = gate.user

  if (path.startsWith('/api/coach-ed/')) {
    const { handleCoachEdApi } = await import('./coachEd/routes.ts')
    return handleCoachEdApi(req, res, path, viewer)
  }

  // Gyms. Shapelab admin manages them; a gym owner sees their own gym.
  if (path === '/api/gyms') {
    const { listGyms, createGym, updateGym, gymForAccount } = await import('./gymStore.ts')
    const shapelabAdmin = viewer.role === 'admin'
    if (req.method === 'GET') {
      if (shapelabAdmin) {
        sendJson(res, 200, { gyms: await listGyms() })
      } else if (viewer.role === 'gymOwner') {
        const own = await gymForAccount(viewer.accountId, viewer.gymId)
        sendJson(res, 200, { gyms: own ? [own] : [] })
      } else {
        sendJson(res, 403, { error: 'Only gym owners can view gyms.' })
      }
      return true
    }
    if (req.method === 'POST') {
      if (!shapelabAdmin) {
        sendJson(res, 403, { error: 'Only the Shapelab admin can create gyms.' })
        return true
      }
      let body: { name?: string } = {}
      try {
        body = JSON.parse(await readRequestBodyLimited(req)) as typeof body
      } catch {
        sendJson(res, 400, { error: 'Could not read that request.' })
        return true
      }
      try {
        const gym = await createGym({ name: body.name || '', createdByAccountId: viewer.accountId })
        sendJson(res, 200, { gym })
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : 'Could not create that gym.' })
      }
      return true
    }
    if (req.method === 'PATCH') {
      let body: { id?: string; name?: string; ownerAccountId?: string | null } = {}
      try {
        body = JSON.parse(await readRequestBodyLimited(req)) as typeof body
      } catch {
        sendJson(res, 400, { error: 'Could not read that request.' })
        return true
      }
      if (!body.id) {
        sendJson(res, 400, { error: 'Which gym?' })
        return true
      }
      const own =
        viewer.role === 'gymOwner'
          ? await gymForAccount(viewer.accountId, viewer.gymId)
          : null
      const isOwn = own?.id === body.id
      if (!shapelabAdmin && !isOwn) {
        sendJson(res, 403, { error: 'You can only edit your own gym.' })
        return true
      }
      // Only the Shapelab admin hands ownership to someone else.
      const patch: { name?: string; ownerAccountId?: string | null } = {}
      if (body.name !== undefined) patch.name = body.name
      if (body.ownerAccountId !== undefined && shapelabAdmin) {
        patch.ownerAccountId = body.ownerAccountId
      }
      try {
        const gym = await updateGym(body.id, patch)
        if (!gym) {
          sendJson(res, 404, { error: 'That gym is gone.' })
          return true
        }
        sendJson(res, 200, { gym })
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : 'Could not update that gym.' })
      }
      return true
    }
    sendJson(res, 405, { error: 'Use GET, POST, or PATCH' })
    return true
  }

  if (path === '/api/ig-stills') {
    if (req.method === 'GET') {
      sendJson(res, 200, { kind: 'shape-lab-ig-stills', ...(await stillsForClient()) })
      return true
    }
    if (req.method === 'POST') {
      const body = await readRequestBodyLimited(req)
      const saved = await addIgStillFromBody(JSON.parse(body))
      sendJson(res, 200, saved)
      return true
    }
    if (req.method === 'PATCH') {
      const id = url.searchParams.get('id') ?? ''
      const body = await readRequestBodyLimited(req)
      const saved = await updateIgStillMeta(id, JSON.parse(body))
      if (!saved) {
        sendJson(res, 404, { error: 'Still not found' })
        return true
      }
      sendJson(res, 200, saved)
      return true
    }
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? ''
      if (!(await deleteIgStill(id))) {
        sendJson(res, 404, { error: 'Still not found' })
        return true
      }
      sendJson(res, 200, { ok: true })
      return true
    }
    sendJson(res, 405, { error: 'Use GET, POST, PATCH, or DELETE' })
    return true
  }
  if (path === '/api/ig-still-file') {
    const id = url.searchParams.get('id') ?? ''
    if (!(await sendIgStillFile(id, res))) {
      sendJson(res, 404, { error: 'Still file not found' })
    }
    return true
  }
  if (path === '/api/admin/video-replace') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    const target = url.searchParams.get('target') ?? ''
    // Only allow replacing files inside public/videos/.
    const clean = normalize(target).replace(/\\/g, '/')
    if (!clean.startsWith('/videos/') || clean.includes('..') || clean.endsWith('/')) {
      sendJson(res, 400, { error: 'Invalid target path' })
      return true
    }
    const ext = clean.slice(clean.lastIndexOf('.')).toLowerCase()
    if (!['.mp4', '.mov', '.webm'].includes(ext)) {
      sendJson(res, 400, { error: 'Only mp4, mov, or webm files can be replaced' })
      return true
    }
    const chunks: Buffer[] = []
    let bytes = 0
    const MAX_VIDEO = 100 * 1024 * 1024
    try {
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > MAX_VIDEO) {
          sendJson(res, 413, { error: 'Video too large (max 100MB)' })
          return true
        }
        chunks.push(chunk)
      }
    } catch {
      sendJson(res, 400, { error: 'Failed to read upload' })
      return true
    }
    const data = Buffer.concat(chunks)
    if (data.length === 0) {
      sendJson(res, 400, { error: 'Empty upload' })
      return true
    }
    const dest = join(process.cwd(), 'public', clean)
    // Double-check the resolved path stays inside public/videos.
    const videosDir = join(process.cwd(), 'public', 'videos') + sep
    if (!dest.startsWith(videosDir)) {
      sendJson(res, 400, { error: 'Invalid target path' })
      return true
    }
    try {
      await writeFile(dest, data)
    } catch {
      sendJson(res, 500, { error: 'Could not save the video file' })
      return true
    }
    // The running server serves static files from dist/, not public/ — mirror
    // the trimmed file there too so it takes effect without a rebuild.
    try {
      const { mkdir } = await import('node:fs/promises')
      const { dirname } = await import('node:path')
      const distDest = join(process.cwd(), 'dist', clean)
      await mkdir(dirname(distDest), { recursive: true })
      await writeFile(distDest, data)
    } catch {
      /* dist mirror is best-effort; public/ is the source of truth */
    }
    sendJson(res, 200, { ok: true, path: clean, bytes: data.length })
    return true
  }
  if (path === '/api/admin/video-upload') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    const name = url.searchParams.get('name') ?? ''
    // Sanitize: basename only, safe chars, must have a video extension.
    const base = name.split('/').pop()?.split('\\').pop() ?? ''
    const safe = base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
    const ext = safe.slice(safe.lastIndexOf('.')).toLowerCase()
    if (!['.mp4', '.mov', '.webm'].includes(ext) || safe.length < 5) {
      sendJson(res, 400, { error: 'Upload an mp4, mov, or webm file' })
      return true
    }
    const chunks: Buffer[] = []
    let bytes = 0
    const MAX_VIDEO = 100 * 1024 * 1024
    try {
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > MAX_VIDEO) {
          sendJson(res, 413, { error: 'Video too large (max 100MB)' })
          return true
        }
        chunks.push(chunk)
      }
    } catch {
      sendJson(res, 400, { error: 'Failed to read upload' })
      return true
    }
    const data = Buffer.concat(chunks)
    if (data.length === 0) {
      sendJson(res, 400, { error: 'Empty upload' })
      return true
    }
    // Avoid collisions: append a timestamp if the name is taken.
    const { mkdir } = await import('node:fs/promises')
    const videosDir = join(process.cwd(), 'public', 'videos', 'uploads')
    await mkdir(videosDir, { recursive: true })
    let finalName = safe
    let dest = join(videosDir, finalName)
    const { existsSync } = await import('node:fs')
    if (existsSync(dest)) {
      const stem = safe.slice(0, safe.lastIndexOf('.'))
      finalName = `${stem}-${Date.now()}${ext}`
      dest = join(videosDir, finalName)
    }
    try {
      await writeFile(dest, data)
    } catch {
      sendJson(res, 500, { error: 'Could not save the video file' })
      return true
    }
    // Mirror to dist/ so the running server serves it immediately.
    try {
      const { dirname } = await import('node:path')
      const distDest = join(process.cwd(), 'dist', 'videos', 'uploads', finalName)
      await mkdir(dirname(distDest), { recursive: true })
      await writeFile(distDest, data)
    } catch {
      /* best-effort */
    }
    sendJson(res, 200, { ok: true, url: `/videos/uploads/${finalName}`, bytes: data.length })
    return true
  }
  if (path === '/api/skill-card-videos' || path === '/api/admin/skill-card-videos') {
    const { readFile, writeFile: wf } = await import('node:fs/promises')
    const storePath = join(process.cwd(), 'data', 'skill-card-videos.json')
    if (req.method === 'GET') {
      try {
        const raw = await readFile(storePath, 'utf8')
        sendJson(res, 200, JSON.parse(raw))
      } catch {
        sendJson(res, 200, {})
      }
      return true
    }
    if (req.method !== 'POST' || path !== '/api/admin/skill-card-videos') {
      sendJson(res, 405, { error: 'Use POST to the admin path' })
      return true
    }
    let body = ''
    try {
      for await (const chunk of req) {
        body += chunk
        if (body.length > 1024 * 1024) break
      }
    } catch {
      sendJson(res, 400, { error: 'Failed to read body' })
      return true
    }
    try {
      const parsed = JSON.parse(body)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('bad shape')
      }
      await wf(storePath, JSON.stringify(parsed, null, 2))
      sendJson(res, 200, { ok: true })
    } catch {
      sendJson(res, 400, { error: 'Invalid data' })
    }
    return true
  }
  if (path === '/api/proof-loops' || path === '/api/admin/proof-loops') {
    const { readFile, writeFile: wf } = await import('node:fs/promises')
    const storePath = join(process.cwd(), 'data', 'proof-loops.json')
    if (req.method === 'GET') {
      try {
        const raw = await readFile(storePath, 'utf8')
        sendJson(res, 200, JSON.parse(raw))
      } catch {
        sendJson(res, 200, {})
      }
      return true
    }
    if (req.method !== 'POST' || path !== '/api/admin/proof-loops') {
      sendJson(res, 405, { error: 'Use POST to the admin path' })
      return true
    }
    let body = ''
    try {
      for await (const chunk of req) {
        body += chunk
        if (body.length > 1024 * 1024) break
      }
    } catch {
      sendJson(res, 400, { error: 'Failed to read body' })
      return true
    }
    try {
      const parsed = JSON.parse(body)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('bad shape')
      }
      await wf(storePath, JSON.stringify(parsed, null, 2))
      sendJson(res, 200, { ok: true })
    } catch {
      sendJson(res, 400, { error: 'Invalid data' })
    }
    return true
  }
  if (path === '/api/skill-card-hidden' || path === '/api/admin/skill-card-hidden') {
    const { readFile, writeFile: wf } = await import('node:fs/promises')
    const storePath = join(process.cwd(), 'data', 'skill-card-hidden.json')
    if (req.method === 'GET') {
      try {
        const raw = await readFile(storePath, 'utf8')
        sendJson(res, 200, JSON.parse(raw))
      } catch {
        sendJson(res, 200, {})
      }
      return true
    }
    if (req.method !== 'POST' || path !== '/api/admin/skill-card-hidden') {
      sendJson(res, 405, { error: 'Use POST to the admin path' })
      return true
    }
    let body = ''
    try {
      for await (const chunk of req) {
        body += chunk
        if (body.length > 1024 * 1024) break
      }
    } catch {
      sendJson(res, 400, { error: 'Failed to read body' })
      return true
    }
    try {
      const parsed = JSON.parse(body)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('bad shape')
      }
      await wf(storePath, JSON.stringify(parsed, null, 2))
      sendJson(res, 200, { ok: true })
    } catch {
      sendJson(res, 400, { error: 'Invalid data' })
    }
    return true
  }
  if (path === '/api/skill-card-pinned' || path === '/api/admin/skill-card-pinned') {
    const { readFile, writeFile: wf } = await import('node:fs/promises')
    const storePath = join(process.cwd(), 'data', 'skill-card-pinned.json')
    if (req.method === 'GET') {
      try {
        const raw = await readFile(storePath, 'utf8')
        sendJson(res, 200, JSON.parse(raw))
      } catch {
        sendJson(res, 200, {})
      }
      return true
    }
    if (req.method !== 'POST' || path !== '/api/admin/skill-card-pinned') {
      sendJson(res, 405, { error: 'Use POST to the admin path' })
      return true
    }
    let body = ''
    try {
      for await (const chunk of req) {
        body += chunk
        if (body.length > 1024 * 1024) break
      }
    } catch {
      sendJson(res, 400, { error: 'Failed to read body' })
      return true
    }
    try {
      const parsed = JSON.parse(body)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('bad shape')
      }
      await wf(storePath, JSON.stringify(parsed, null, 2))
      sendJson(res, 200, { ok: true })
    } catch {
      sendJson(res, 400, { error: 'Invalid data' })
    }
    return true
  }
  if (path === '/api/persist') {
    const mode = persistMode()
    sendJson(res, 200, {
      mode,
      lasting: mode === 'blob' || mode === 'disk',
      homeGym: isHomeGym(),
      revision: await readRevision(),
    })
    return true
  }
  if (path === '/api/revision') {
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'public, max-age=5, s-maxage=5')
    res.end(JSON.stringify(await readRevision()))
    return true
  }
  if (path === '/api/media-token') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
      sendJson(res, 501, { error: 'direct' })
      return true
    }
    let body: { pathname?: string; contentType?: string } = {}
    try {
      const raw = await readRequestBody(req)
      body = raw ? (JSON.parse(raw) as typeof body) : {}
    } catch {
      sendJson(res, 400, { error: 'Could not start that upload.' })
      return true
    }
    const pathname = (body.pathname || '').trim()
    if (
      !pathname ||
      pathname.includes('..') ||
      !(
        pathname.startsWith('data/feed-blobs/') ||
        pathname.startsWith('data/roster-photos/') ||
        pathname.startsWith('data/athlete-video-blobs/') ||
        pathname.startsWith('data/library-blobs/')
      )
    ) {
      sendJson(res, 400, { error: 'That upload path is not allowed.' })
      return true
    }
    const photoMatch = pathname.match(/^data\/roster-photos\/([A-Za-z0-9_-]+)/)
    if (photoMatch?.[1] && (await denyUnlessAthleteAccess(res, viewer, photoMatch[1], true))) {
      return true
    }
    try {
      const { generateClientTokenFromReadWriteToken } = await import('@vercel/blob/client')
      const tokenOpts = {
        pathname,
        token: process.env.BLOB_READ_WRITE_TOKEN,
        allowedContentTypes: [
          'video/mp4',
          'video/webm',
          'video/quicktime',
          'image/jpeg',
          'image/png',
          'image/webp',
          'image/heic',
        ],
        maximumSizeInBytes: 80 * 1024 * 1024,
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: 31536000,
      }
      let token: string
      token = await generateClientTokenFromReadWriteToken(tokenOpts)
      sendJson(res, 200, { token, pathname })
    } catch (err) {
      sendJson(res, 400, {
        error: err instanceof Error ? err.message : 'Could not start that upload.',
      })
    }
    return true
  }
  if (path === '/api/contacts' || path === '/api/contacts.csv') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Use GET' })
      return true
    }
    await writeAudit('contacts.view', viewer, { detail: path })
    await sendContactsPage(req, res, path.endsWith('.csv') ? 'csv' : 'html')
    return true
  }
  if (path === '/api/roster-photo-file') {
    const photoId = url.searchParams.get('id') ?? ''
    if (await denyUnlessAthleteAccess(res, viewer, photoId, false)) return true
    await writeAudit('media.view', viewer, { athleteId: photoId, detail: 'roster-photo-file' })
    if (!(await sendRosterPhotoFile(photoId, res))) {
      sendJson(res, 404, { error: 'Photo not found' })
    }
    return true
  }
  if (path === '/api/roster-photos') {
    const photoId = url.searchParams.get('id') ?? ''
    if (req.method === 'GET') {
      if (photoId) {
        if (await denyUnlessAthleteAccess(res, viewer, photoId, false)) return true
        sendJson(res, 200, {
          kind: 'shape-lab-roster-photo',
          id: photoId,
          photo: (await readRosterPhoto(photoId)) ?? '',
        })
        return true
      }
      const index = await readRosterPhotosFile()
      const allowed: Record<string, unknown> = {}
      const photos = index.photos && typeof index.photos === 'object' ? index.photos : {}
      const roster = await readRosterFile()
      const athletes = (Array.isArray(roster.athletes) ? roster.athletes : []).filter(
        (row): row is RosterAthlete =>
          Boolean(row && typeof row === 'object' && typeof (row as RosterAthlete).id === 'string'),
      ) as RosterAthlete[]
      for (const id of Object.keys(photos)) {
        const athlete = athletes.find((row) => row.id === id)
        if (!athlete) continue
        if (await canAccessAthlete(viewer, athlete, athletes)) {
          allowed[id] = (photos as Record<string, unknown>)[id]
        }
      }
      sendJson(res, 200, { ...index, photos: allowed })
      return true
    }
    if (req.method === 'PUT') {
      const ct = String(req.headers['content-type'] || '').toLowerCase()
      if (photoId && (ct.startsWith('image/') || ct === 'application/octet-stream')) {
        if (await denyUnlessAthleteAccess(res, viewer, photoId, true)) return true
        const buf = await readRequestBuffer(req, 8 * 1024 * 1024)
        const saved = await writeRosterPhotoBytes(photoId, buf, ct.startsWith('image/') ? ct : 'image/jpeg')
        if (!saved) {
          sendJson(res, 400, { error: 'Could not save that photo.' })
          return true
        }
        sendJson(res, 200, { kind: 'shape-lab-roster-photo', id: photoId, ...saved })
        return true
      }
      sendJson(res, 403, { error: 'Bulk photo replace is limited to one authorized athlete at a time.' })
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/coach-interview') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readCoachInterviewFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      const saved = await writeCoachInterviewFile(JSON.parse(body))
      sendJson(res, 200, saved)
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/consent') {
    const { athletes } = await rosterAthleteById('')
    if (req.method === 'GET') {
      sendJson(res, 200, {
        kind: 'shape-lab-consent',
        athletes: athletesViewerMayConsent(viewer, athletes).map(consentFieldsOf),
      })
      return true
    }
    if (req.method === 'PATCH') {
      let body: Record<string, unknown> = {}
      try {
        const raw = await readRequestBody(req)
        body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
      } catch {
        sendJson(res, 400, { error: 'That consent update did not save. Try again.' })
        return true
      }
      const athleteId = typeof body.athleteId === 'string' ? body.athleteId.trim() : ''
      const athlete = athletes.find((row) => row.id === athleteId)
      if (!athlete) {
        sendJson(res, 404, { error: 'Athlete not found' })
        return true
      }
      if (!canEditConsent(viewer, athlete, athletes)) {
        sendJson(res, 403, {
          error: 'Only a parent, the athlete, or gym admin can change consent.',
        })
        return true
      }
      try {
        const roster = await readRosterFile()
        const nextAthletes = (Array.isArray(roster.athletes) ? roster.athletes : []).map((row) => {
          if (!row || typeof row !== 'object' || (row as RosterAthlete).id !== athleteId) return row
          return applyConsentPatch(row as RosterAthlete, parseConsentPatch(body))
        })
        const saved = await writeRosterFile({ ...roster, athletes: nextAthletes })
        const updated = (Array.isArray(saved.athletes) ? saved.athletes : []).find(
          (row) => row && typeof row === 'object' && (row as RosterAthlete).id === athleteId,
        ) as RosterAthlete | undefined
        await writeAudit('athlete.edit', viewer, { athleteId, detail: 'consent' })
        sendJson(res, 200, {
          ok: true,
          athlete: updated ? consentFieldsOf(updated) : consentFieldsOf(athlete),
        })
      } catch (err) {
        sendJson(res, 503, {
          error: err instanceof Error ? err.message : 'Could not save consent on this gym.',
        })
      }
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PATCH' })
    return true
  }
  if (path === '/api/parent-wellness') {
    const accountId =
      isAdmin(viewer) && typeof url.searchParams.get('accountId') === 'string'
        ? url.searchParams.get('accountId') || viewer.accountId
        : viewer.accountId
    if (req.method === 'GET') {
      if (viewer.role === 'parent') {
        sendJson(res, 200, { profile: await readParentWellness(viewer.accountId) })
        return true
      }
      if (isAdmin(viewer)) {
        sendJson(res, 200, { profile: await readParentWellness(accountId) })
        return true
      }
      sendJson(res, 403, { error: 'Parent wellness notes stay with that parent.' })
      return true
    }
    if (req.method === 'PUT') {
      if (viewer.role !== 'parent' && !isAdmin(viewer)) {
        sendJson(res, 403, { error: 'Parent wellness notes stay with that parent.' })
        return true
      }
      if (viewer.role === 'parent' && accountId !== viewer.accountId) {
        sendJson(res, 403, { error: 'Parent wellness notes stay with that parent.' })
        return true
      }
      try {
        const body = JSON.parse(await readRequestBody(req))
        const target = viewer.role === 'parent' ? viewer.accountId : accountId
        const profile = await writeParentWellness(target, body)
        await writeAudit('athlete.edit', viewer, { detail: 'parent-wellness' })
        sendJson(res, 200, { profile })
      } catch (err) {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Could not save wellness notes.',
        })
      }
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/still-tags') {
    const roster = await readRosterFile()
    const athletes = (Array.isArray(roster.athletes) ? roster.athletes : []).filter(
      (row): row is RosterAthlete =>
        Boolean(row && typeof row === 'object' && typeof (row as RosterAthlete).id === 'string'),
    )
    if (req.method === 'GET') {
      sendJson(res, 200, { stills: await stillTagsForViewer(viewer, athletes) })
      return true
    }
    if (req.method === 'PATCH') {
      try {
        const body = JSON.parse(await readRequestBody(req))
        const stills = await patchStillTags(viewer, body, athletes)
        await writeAudit('athlete.edit', viewer, { detail: 'still-tags' })
        sendJson(res, 200, { stills })
      } catch (err) {
        const status = (err as Error & { status?: number }).status ?? 400
        sendJson(res, status, {
          error: err instanceof Error ? err.message : 'Could not save that tag.',
        })
      }
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PATCH' })
    return true
  }
  if (path === '/api/hold-logs') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    let body: {
      athleteId?: string
      shapeId?: string
      shapeName?: string
      seconds?: number
      performedAt?: string
      source?: 'coach' | 'athlete' | 'parent'
      lessonId?: string
      classMeetingId?: string
      className?: string
      side?: 'left' | 'right'
      logId?: string
      loggedFrom?: 'lesson' | 'class' | 'profile' | 'today'
    } = {}
    try {
      body = JSON.parse(await readRequestBody(req)) as typeof body
    } catch {
      sendJson(res, 400, { error: 'Could not read that hold.' })
      return true
    }
    const athleteId = typeof body.athleteId === 'string' ? body.athleteId : ''
    if (!athleteId) {
      sendJson(res, 400, { error: 'Which athlete?' })
      return true
    }
    const seconds = Number(body.seconds)
    if (!Number.isFinite(seconds) || seconds < 0.2) {
      sendJson(res, 400, { error: 'Enter a hold time in seconds.' })
      return true
    }
    const { athlete, athletes } = await rosterAthleteById(athleteId)
    if (!athlete) {
      sendJson(res, 404, { error: 'Athlete not found' })
      return true
    }
    const source = body.source ?? (viewer.role === 'coach' || isAdmin(viewer) ? 'coach' : viewer.role === 'parent' ? 'parent' : 'athlete')
    if (source === 'coach') {
      if (!(await canCoachAthlete(viewer, athlete))) {
        sendJson(res, 403, { error: 'You cannot log a hold for that athlete.' })
        return true
      }
    } else if (source === 'parent') {
      if (!canParentAccessAthlete(viewer, athlete, athletes)) {
        sendJson(res, 403, { error: 'You cannot log a hold for that athlete.' })
        return true
      }
    } else if (viewer.rosterProfileId !== athleteId) {
      sendJson(res, 403, { error: 'You cannot log a hold for that athlete.' })
      return true
    }
    const saved = await appendHoldLog({
      athleteId,
      shapeId: body.shapeId,
      shapeName: body.shapeName,
      seconds,
      performedAt: body.performedAt,
      source,
      coachId: source === 'coach' ? viewer.rosterProfileId : undefined,
      coachName: source === 'coach' ? viewer.displayName : undefined,
      lessonId: body.lessonId,
      classMeetingId: body.classMeetingId,
      className: body.className,
      side: body.side,
      logId: body.logId,
      loggedFrom: body.loggedFrom,
    })
    if (!saved) {
      sendJson(res, 400, { error: 'Could not save that hold.' })
      return true
    }
    await writeAudit('athlete.edit', viewer, { athleteId, detail: 'hold-log' })
    sendJson(res, 200, { ok: true, log: saved })
    return true
  }
  if (path === '/api/roster') {
    if (req.method === 'GET') {
      // One-time parent-account repair (build 1270): the first roster read
      // after server start merges duplicate parent rows and re-points
      // parent accounts at their own par_ row, so the fix lands without
      // waiting for a roster edit.
      await ensureParentDataRepair()
      const roster = await readRosterFile()
      const presented = await presentRosterForViewer(viewer, roster)
      await writeAudit('roster.view', viewer, { detail: `athletes:${Array.isArray(presented.athletes) ? presented.athletes.length : 0}` })
      sendJson(res, 200, presented)
      return true
    }
    if (req.method === 'PUT') {
      await ensureParentDataRepair()
      try {
        const body = await readRequestBody(req)
        const incoming = JSON.parse(body) as { athletes?: unknown[] }
        const existing = await readRosterFile()
        const authorized = await authorizeRosterWrite(viewer, existing, incoming)
        const saved = await writeRosterFile(authorized)
        if (rosterPeopleStamp(existing.athletes) !== rosterPeopleStamp(saved.athletes)) {
          await writeAudit('roster.write', viewer, {
            detail: `athletes:${saved.athletes.length}`,
          })
        }
        sendJson(res, 200, {
          kind: 'shape-lab-roster',
          ok: true,
          athleteCount: saved.athletes.length,
          exportedAt: saved.exportedAt,
        })
      } catch (err) {
        sendJson(res, 503, {
          error:
            err instanceof Error
              ? err.message
              : 'Could not save the gym file on this link.',
        })
      }
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/coach-stills') {
    if (req.method === 'GET') {
      sendJson(res, 200, await extrasForClient())
      return true
    }
    if (req.method === 'POST') {
      try {
        const body = await readCoachStillBody(req)
        const saved = await addCoachStillFromBody(JSON.parse(body))
        sendJson(res, 200, saved)
      } catch (err) {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Could not save that still.',
        })
      }
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      const saved = await writeCoachStillsFile(JSON.parse(body))
      sendJson(res, 200, saved)
      return true
    }
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? ''
      const saved = await deleteCoachStill(id)
      if (!saved) {
        sendJson(res, 404, { error: 'Still not found' })
        return true
      }
      sendJson(res, 200, saved)
      return true
    }
    sendJson(res, 405, { error: 'Use GET, POST, PUT, or DELETE' })
    return true
  }
  if (path === '/api/coach-still-file') {
    const id = url.searchParams.get('id') ?? ''
    if (!(await sendCoachStillFile(id, res))) {
      sendJson(res, 404, { error: 'Still file not found' })
    }
    return true
  }
  if (path === '/api/learn-notes') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readLearnNotesFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      const saved = await writeLearnNotesFile(JSON.parse(body))
      sendJson(res, 200, saved)
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/shape-copy') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readShapeCopyFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      const saved = await writeShapeCopyFile(JSON.parse(body))
      sendJson(res, 200, saved)
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/still-crops') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readStillCropFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      const saved = await writeStillCropFile(JSON.parse(body))
      sendJson(res, 200, saved)
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/main-stills') {
    const { readMainStillFile, writeMainStillFile } = await import('./mainStillStore.ts')
    if (req.method === 'GET') {
      sendJson(res, 200, await readMainStillFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      const picks = (JSON.parse(body) as any)?.picks
      const saved = await writeMainStillFile(
        picks && typeof picks === 'object' ? picks : {},
      )
      sendJson(res, 200, saved)
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/r2-upload-url') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    let body: { id?: string; athleteId?: string; mime?: string } = {}
    try {
      const raw = await readRequestBody(req)
      body = raw ? (JSON.parse(raw) as typeof body) : {}
    } catch {
      sendJson(res, 400, { error: 'Could not make that upload link.' })
      return true
    }
    // Mirrors safeId in athleteVideoDisk.ts: short, path-safe identifiers only.
    const safeUploadId = (v: string | undefined): string | null => {
      const s = (v ?? '').trim()
      if (!s || s.length > 80) return null
      if (!/^[a-zA-Z0-9_-]+$/.test(s)) return null
      return s
    }
    const id = safeUploadId(body.id)
    const athleteId = safeUploadId(body.athleteId)
    const mime = (body.mime ?? '').trim()
    if (!id || !athleteId || !mime.includes('video')) {
      sendJson(res, 400, { error: 'Could not make that upload link.' })
      return true
    }
    if (await denyUnlessAthleteAccess(res, viewer, athleteId, true)) return true
    if (!r2Enabled()) {
      // The client treats 501 as "fall back to the Blob upload flow".
      sendJson(res, 501, { error: 'Cloud upload is not configured on this gym server.' })
      return true
    }
    const file = `${id}${extForMime(mime)}`
    const key = cloudKeyForFile(file)
    const uploadUrl = presignR2PutUrl(r2Config()!, key, 900)
    sendJson(res, 200, { uploadUrl, key, expiresIn: 900 })
    return true
  }
  if (path === '/api/athlete-videos') {
    if (req.method === 'GET') {
      const athleteId = url.searchParams.get('athleteId') ?? ''
      const classId = url.searchParams.get('classId') ?? ''
      if (athleteId) {
        if (await denyUnlessAthleteAccess(res, viewer, athleteId, false)) return true
      }
      const roster = await readRosterFile()
      const athletes = (Array.isArray(roster.athletes) ? roster.athletes : []).filter(
        (row): row is RosterAthlete =>
          Boolean(row && typeof row === 'object' && typeof (row as RosterAthlete).id === 'string'),
      ) as RosterAthlete[]
      const visible = []
      for (const video of await videosForClient(athleteId || undefined, classId || undefined)) {
        const owner = athletes.find((row) => row.id === video.athleteId)
        if (!owner) continue
        if (!(await canAccessAthlete(viewer, owner, athletes))) continue
        visible.push({
          ...video,
          publicUrl: undefined,
          cloudKey: undefined,
          url: athleteVideoClientUrl(video),
        })
      }
      sendJson(res, 200, { kind: 'shape-lab-athlete-videos', videos: visible })
      return true
    }
    if (req.method === 'POST') {
      const ct = String(req.headers['content-type'] || '').toLowerCase()
      if (ct.includes('application/json')) {
        let body: {
          id?: string
          athleteId?: string
          name?: string
          source?: string
          createdAt?: string
          durationSec?: number | null
          mime?: string
          url?: string
          cloudKey?: string
          sizeBytes?: number
          lessonId?: string
          skillId?: string
          skillLabel?: string
          classId?: string
          className?: string
        } = {}
        try {
          const raw = await readRequestBody(req)
          body = raw ? (JSON.parse(raw) as typeof body) : {}
        } catch {
          sendJson(res, 400, { error: 'Could not save that video.' })
          return true
        }
        const videoAthleteId = body.athleteId ?? url.searchParams.get('athleteId') ?? ''
        if (await denyUnlessAthleteAccess(res, viewer, videoAthleteId, true)) return true
        const saved = await addAthleteVideoFromUrl({
          id: body.id ?? url.searchParams.get('id') ?? '',
          athleteId: videoAthleteId,
          name: body.name ?? url.searchParams.get('name') ?? 'Clip',
          source: body.source ?? url.searchParams.get('source') ?? 'compare-replay',
          createdAt: body.createdAt,
          durationSec: body.durationSec,
          mime: body.mime ?? url.searchParams.get('mime') ?? 'video/webm',
          url: body.url ?? '',
          cloudKey: body.cloudKey,
          sizeBytes: body.sizeBytes,
          lessonId: body.lessonId,
          skillId: body.skillId,
          skillLabel: body.skillLabel,
          classId: body.classId,
          className: body.className,
        })
        if (!saved) {
          sendJson(res, 400, { error: 'Could not save that video.' })
          return true
        }
        sendJson(res, 200, { ...saved, url: athleteVideoClientUrl(saved), cloudKey: undefined })
        return true
      }
      const buf = await readRequestBuffer(req)
      const uploadAthleteId = url.searchParams.get('athleteId') ?? ''
      if (await denyUnlessAthleteAccess(res, viewer, uploadAthleteId, true)) return true
      const saved = await addAthleteVideoFromBody({
        id: url.searchParams.get('id') ?? '',
        athleteId: uploadAthleteId,
        name: url.searchParams.get('name') ?? 'Clip',
        source: url.searchParams.get('source') ?? 'compare-replay',
        createdAt: url.searchParams.get('createdAt') ?? undefined,
        durationSec: url.searchParams.get('durationSec')
          ? Number(url.searchParams.get('durationSec'))
          : null,
        mime: url.searchParams.get('mime') || req.headers['content-type'] || 'video/webm',
        buf,
        lessonId: url.searchParams.get('lessonId') ?? undefined,
        skillId: url.searchParams.get('skillId') ?? undefined,
        skillLabel: url.searchParams.get('skillLabel') ?? undefined,
        classId: url.searchParams.get('classId') ?? undefined,
        className: url.searchParams.get('className') ?? undefined,
      })
      if (!saved) {
        sendJson(res, 400, { error: 'Could not save that video.' })
        return true
      }
      sendJson(res, 200, {
        ...saved,
        url: athleteVideoClientUrl(saved),
        cloudKey: undefined,
      })
      return true
    }
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? ''
      const found = await findAthleteVideo(id)
      if (!found) {
        sendJson(res, 404, { error: 'Video not found' })
        return true
      }
      if (await denyUnlessAthleteAccess(res, viewer, found.athleteId, true)) return true
      if (!(await deleteAthleteVideo(id, found.athleteId))) {
        sendJson(res, 404, { error: 'Video not found' })
        return true
      }
      await writeAudit('media.delete', viewer, { athleteId: found.athleteId, detail: id })
      sendJson(res, 200, { ok: true })
      return true
    }
    if (req.method === 'PATCH') {
      let body: { id?: string; athleteId?: string; name?: string } = {}
      try {
        const raw = await readRequestBody(req)
        body = raw ? (JSON.parse(raw) as typeof body) : {}
      } catch {
        sendJson(res, 400, { error: 'Could not rename that video.' })
        return true
      }
      const id = body.id ?? url.searchParams.get('id') ?? ''
      const found = await findAthleteVideo(id)
      if (!found) {
        sendJson(res, 404, { error: 'Video not found' })
        return true
      }
      if (await denyUnlessAthleteAccess(res, viewer, found.athleteId, true)) return true
      const renamed = await renameAthleteVideo(id, found.athleteId, body.name ?? '')
      if (!renamed) {
        sendJson(res, 400, { error: 'Could not rename that video.' })
        return true
      }
      sendJson(res, 200, { ...renamed, url: athleteVideoClientUrl(renamed), cloudKey: undefined })
      return true
    }
    sendJson(res, 405, { error: 'Use GET, POST, PATCH, or DELETE' })
    return true
  }
  if (path === '/api/athlete-videos/folder-token') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    let body: { athleteId?: string } = {}
    try {
      const raw = await readRequestBody(req)
      body = raw ? (JSON.parse(raw) as typeof body) : {}
    } catch {
      sendJson(res, 400, { error: 'Could not make that link.' })
      return true
    }
    const athleteId = (body.athleteId ?? '').trim()
    if (await denyUnlessAthleteAccess(res, viewer, athleteId, true)) return true
    const token = await getFolderToken(athleteId)
    if (!token) {
      sendJson(res, 400, { error: 'Could not make that link.' })
      return true
    }
    await writeAudit('media.share', viewer, { athleteId, detail: 'folder-token' })
    sendJson(res, 200, { token, path: `/share/folder/${token}` })
    return true
  }
  if (path === '/api/share-links/intake-token') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    let body: { athleteId?: string } = {}
    try {
      const raw = await readRequestBody(req)
      body = raw ? (JSON.parse(raw) as typeof body) : {}
    } catch {
      sendJson(res, 400, { error: 'Could not make that link.' })
      return true
    }
    const athleteId = (body.athleteId ?? '').trim()
    if (!athleteId) {
      sendJson(res, 400, { error: 'Could not make that link.' })
      return true
    }
    const coachId = (viewer as any)?.rosterProfileId ?? (viewer as any)?.id ?? 'ath_ryan'
    const token = await getOrCreateIntakeToken(athleteId, coachId)
    sendJson(res, 200, { token, path: `/intake/${token}` })
    return true
  }
  if (path === '/api/share-links/intake-open-token') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    const coachId = (viewer as any)?.rosterProfileId ?? (viewer as any)?.id ?? 'ath_ryan'
    const token = await getOrCreateOpenIntakeToken(coachId)
    sendJson(res, 200, { token, path: `/intake/${token}` })
    return true
  }
  if (path === '/api/share-links/intake-group-token') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    let body: { groupId?: string } = {}
    try {
      const raw = await readRequestBody(req)
      body = raw ? (JSON.parse(raw) as typeof body) : {}
    } catch {
      sendJson(res, 400, { error: 'Could not make that link.' })
      return true
    }
    const groupId = (body.groupId ?? '').trim()
    if (!groupId) {
      sendJson(res, 400, { error: 'Could not make that link.' })
      return true
    }
    const coachId = (viewer as any)?.rosterProfileId ?? (viewer as any)?.id ?? 'ath_ryan'
    const token = await getOrCreateGroupIntakeToken(groupId, coachId)
    sendJson(res, 200, { token, path: `/intake/${token}` })
    return true
  }
  if (path === '/api/share-links/library-token') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    const coachId = (viewer as any)?.rosterProfileId ?? (viewer as any)?.id ?? 'ath_ryan'
    const token = await getOrCreateShareToken('library', coachId)
    sendJson(res, 200, { token, path: `/studylib/${token}` })
    return true
  }
  if (path === '/api/share-links/parent-learn-token') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    const coachId = (viewer as any)?.rosterProfileId ?? (viewer as any)?.id ?? 'ath_ryan'
    const token = await getOrCreateShareToken('parent-learn', coachId)
    sendJson(res, 200, { token, path: `/share/learn/${token}` })
    return true
  }
  if (path === '/api/athlete-videos/file-class') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    let body: { classId?: string; athleteIds?: string[] } = {}
    try {
      const raw = await readRequestBody(req)
      body = raw ? (JSON.parse(raw) as typeof body) : {}
    } catch {
      sendJson(res, 400, { error: 'Could not file those videos.' })
      return true
    }
    const classId = (body.classId ?? '').trim()
    const athleteIds = Array.isArray(body.athleteIds)
      ? body.athleteIds.filter((a): a is string => typeof a === 'string')
      : []
    if (!classId || athleteIds.length === 0) {
      sendJson(res, 200, { filed: 0 })
      return true
    }
    for (const athleteId of athleteIds) {
      if (await denyUnlessAthleteAccess(res, viewer, athleteId, true)) return true
    }
    const filed = await fileClassVideosToAthletes(classId, athleteIds)
    await writeAudit('media.file', viewer, { detail: classId })
    sendJson(res, 200, { filed })
    return true
  }
  if (path === '/api/athlete-video-file') {
    const id = url.searchParams.get('id') ?? ''
    const found = await findAthleteVideo(id)
    if (!found) {
      sendJson(res, 404, { error: 'Video file not found' })
      return true
    }
    if (await denyUnlessAthleteAccess(res, viewer, found.athleteId, false)) return true
    await writeAudit('media.view', viewer, { athleteId: found.athleteId, detail: id })
    // Cloud-stored rows stream straight from the bucket edge: 302 to a
    // short-lived presigned URL so the server never proxies video bytes.
    if (r2Enabled() && found.cloudKey) {
      const playback = signedR2PlaybackUrl(found, 900)
      if (playback) {
        res.writeHead(302, { Location: playback, 'Cache-Control': 'private, max-age=0' })
        res.end()
        return true
      }
    }
    if (!(await sendAthleteVideoFile(id, res))) {
      sendJson(res, 404, { error: 'Video file not found' })
    }
    return true
  }
  if (path === '/api/clip-loops') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readClipLoopsFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeClipLoopsFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/video-adjustments') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readVideoAdjustmentsFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeVideoAdjustmentsFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/favorites') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readFavoritesFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeFavoritesFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/collages') {
    if (req.method === 'GET') {
      const ownerId = url.searchParams.get('ownerId')
      sendJson(res, 200, {
        ...(await readCollagesFile()),
        collages: await collagesForOwner(ownerId),
      })
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeCollagesFile(JSON.parse(body)))
      return true
    }
    if (req.method === 'POST') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await upsertCollage(JSON.parse(body)))
      return true
    }
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? ''
      if (!(await deleteCollage(id))) {
        sendJson(res, 404, { error: 'Collage not found' })
        return true
      }
      sendJson(res, 200, { ok: true })
      return true
    }
    sendJson(res, 405, { error: 'Use GET, PUT, POST, or DELETE' })
    return true
  }
  if (path === '/api/feed') {
    if (req.method === 'GET') {
      const { athletes } = await rosterAthleteById('')
      sendJson(res, 200, { kind: 'shape-lab-feed', posts: await postsForClient(viewer, athletes) })
      return true
    }
    if (req.method === 'POST') {
      const ct = String(req.headers['content-type'] || '').toLowerCase()
      if (
        ct.includes('json') ||
        url.searchParams.get('kind') === 'collage' ||
        url.searchParams.get('kind') === 'text' ||
        url.searchParams.get('kind') === 'video' ||
        url.searchParams.get('kind') === 'like' ||
        url.searchParams.get('kind') === 'hi5' ||
        url.searchParams.get('kind') === 'fist' ||
        url.searchParams.get('kind') === 'repost' ||
        url.searchParams.get('kind') === 'celebrate' ||
        url.searchParams.get('kind') === 'attach'
      ) {
        let body: {
          kind?: string
          authorId?: string
          caption?: string
          taggedIds?: string[]
          createdAt?: string
          id?: string
          collage?: unknown
          channels?: unknown
          sharedById?: string
          sharedByName?: string
          url?: string
          mime?: string
          sizeBytes?: number
        } = {}
        try {
          const raw = await readRequestBody(req)
          body = raw ? (JSON.parse(raw) as typeof body) : {}
        } catch {
          sendJson(res, 400, { error: 'That post did not save. Try again.' })
          return true
        }
        const taggedIds = Array.isArray(body.taggedIds)
          ? body.taggedIds
          : (url.searchParams.get('taggedIds') ?? '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
        const kind = body.kind ?? url.searchParams.get('kind') ?? ''
        if (kind === 'like' || kind === 'hi5' || kind === 'fist' || kind === 'repost' || kind === 'celebrate') {
          const saved =
            kind === 'hi5'
              ? await toggleFeedHi5(
                  body.id ?? url.searchParams.get('id') ?? '',
                  body.authorId ?? url.searchParams.get('authorId') ?? '',
                )
              : kind === 'fist'
                ? await toggleFeedFist(
                    body.id ?? url.searchParams.get('id') ?? '',
                    body.authorId ?? url.searchParams.get('authorId') ?? '',
                  )
                : kind === 'repost'
                ? await toggleFeedRepost(
                    body.id ?? url.searchParams.get('id') ?? '',
                    body.authorId ?? url.searchParams.get('authorId') ?? '',
                  )
                : kind === 'celebrate'
                  ? await celebrateFeedPost(
                      body.id ?? url.searchParams.get('id') ?? '',
                      body.authorId ?? url.searchParams.get('authorId') ?? '',
                    )
              : await toggleFeedLike(
                  body.id ?? url.searchParams.get('id') ?? '',
                  body.authorId ?? url.searchParams.get('authorId') ?? '',
                )
          if (!saved) {
            sendJson(res, 400, {
              error:
                kind === 'hi5'
                  ? 'Could not high-five that post.'
                  : kind === 'fist'
                    ? 'Could not fist-bump that post.'
                    : kind === 'repost'
                      ? 'Could not add that to your profile.'
                      : 'Could not like that post.',
            })
            return true
          }
          sendJson(res, 200, presentFeedPost(saved))
          return true
        }
        if (kind === 'attach') {
          const saved = await attachVideoToFeedPost({
            postId: body.id ?? url.searchParams.get('id') ?? '',
            actorId: body.authorId ?? url.searchParams.get('authorId') ?? '',
            admin: url.searchParams.get('admin') === '1' || Boolean((body as { admin?: boolean }).admin),
            coach: url.searchParams.get('coach') === '1' || Boolean((body as { coach?: boolean }).coach),
            mime: body.mime ?? url.searchParams.get('mime') ?? 'video/mp4',
            url: body.url ?? url.searchParams.get('url') ?? '',
            sizeBytes: body.sizeBytes,
          })
          if (!saved) {
            sendJson(res, 400, { error: 'Could not attach that clip to the win.' })
            return true
          }
          sendJson(res, 200, presentFeedPost(saved))
          return true
        }
        if (kind === 'video') {
          const saved = await addFeedPostFromUrl({
            id: body.id ?? url.searchParams.get('id') ?? '',
            authorId: body.authorId ?? url.searchParams.get('authorId') ?? '',
            caption: body.caption ?? url.searchParams.get('caption') ?? '',
            taggedIds,
            createdAt: body.createdAt,
            mime: body.mime ?? url.searchParams.get('mime') ?? 'video/mp4',
            url: body.url ?? url.searchParams.get('url') ?? '',
            sizeBytes: body.sizeBytes,
            channels: body.channels ?? url.searchParams.get('channels'),
            sharedById: body.sharedById ?? url.searchParams.get('sharedById') ?? undefined,
            sharedByName: body.sharedByName ?? url.searchParams.get('sharedByName') ?? undefined,
          })
          if (!saved) {
            sendJson(res, 400, { error: 'Could not save that video win.' })
            return true
          }
          sendJson(res, 200, presentFeedPost(saved))
          return true
        }
        if (kind === 'text') {
          const saved = await addTextFeedPost({
            id: body.id ?? url.searchParams.get('id') ?? '',
            authorId: body.authorId ?? url.searchParams.get('authorId') ?? '',
            caption: body.caption ?? url.searchParams.get('caption') ?? '',
            taggedIds,
            createdAt: body.createdAt,
            channels: body.channels ?? url.searchParams.get('channels'),
            sharedById: body.sharedById ?? url.searchParams.get('sharedById') ?? undefined,
            sharedByName: body.sharedByName ?? url.searchParams.get('sharedByName') ?? undefined,
          })
          if (!saved) {
            sendJson(res, 400, { error: 'Write a caption to post without a video.' })
            return true
          }
          sendJson(res, 200, { ...saved, url: '' })
          return true
        }
        const saved = await addCollageFeedPost({
          id: body.id ?? url.searchParams.get('id') ?? '',
          authorId: body.authorId ?? url.searchParams.get('authorId') ?? '',
          caption: body.caption ?? url.searchParams.get('caption') ?? '',
          taggedIds,
          createdAt: body.createdAt,
          collage: body.collage,
          channels: body.channels ?? url.searchParams.get('channels'),
        })
        if (!saved) {
          sendJson(res, 400, { error: 'Could not share that collage.' })
          return true
        }
        sendJson(res, 200, { ...saved, url: '' })
        return true
      }
      const buf = await readRequestBuffer(req)
      if (url.searchParams.get('kind') === 'attach') {
        const saved = await attachVideoToFeedPost({
          postId: url.searchParams.get('id') ?? '',
          actorId: url.searchParams.get('authorId') ?? '',
          admin: url.searchParams.get('admin') === '1',
          coach: url.searchParams.get('coach') === '1',
          mime: url.searchParams.get('mime') || req.headers['content-type'] || 'video/webm',
          buf,
        })
        if (!saved) {
          sendJson(res, 400, { error: 'Could not attach that clip to the win.' })
          return true
        }
        sendJson(res, 200, presentFeedPost(saved))
        return true
      }
      const taggedRaw = url.searchParams.get('taggedIds') ?? ''
      const saved = await addFeedPostFromBody({
        id: url.searchParams.get('id') ?? '',
        authorId: url.searchParams.get('authorId') ?? '',
        caption: url.searchParams.get('caption') ?? '',
        taggedIds: taggedRaw ? taggedRaw.split(',').map((s) => s.trim()).filter(Boolean) : [],
        createdAt: url.searchParams.get('createdAt') ?? undefined,
        mime: url.searchParams.get('mime') || req.headers['content-type'] || 'video/webm',
        buf,
        channels: url.searchParams.get('channels'),
        sharedById: url.searchParams.get('sharedById') ?? undefined,
        sharedByName: url.searchParams.get('sharedByName') ?? undefined,
      })
      if (!saved) {
        sendJson(res, 400, { error: 'Could not save that post.' })
        return true
      }
      sendJson(res, 200, presentFeedPost(saved))
      return true
    }
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? ''
      const actorId = url.searchParams.get('actorId') ?? ''
      const admin = url.searchParams.get('admin') === '1'
      if (!(await deleteFeedPost(id, actorId || undefined, admin))) {
        sendJson(res, 404, { error: 'Post not found' })
        return true
      }
      sendJson(res, 200, { ok: true })
      return true
    }
    sendJson(res, 405, { error: 'Use GET, POST, or DELETE' })
    return true
  }
  if (path === '/api/research') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readResearchFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeResearchFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/social') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readSocialFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeSocialFile(JSON.parse(body)))
      return true
    }
    if (req.method === 'POST') {
      try {
        const raw = await readRequestBody(req)
        const body = raw ? (JSON.parse(raw) as { followerId?: string; followingId?: string }) : {}
        sendJson(
          res,
          200,
          await toggleFollowOnDisk(body.followerId ?? '', body.followingId ?? ''),
        )
      } catch (err) {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Could not update that follow.',
        })
      }
      return true
    }
    sendJson(res, 405, { error: 'Use GET, PUT, or POST' })
    return true
  }
  if (path === '/api/discuss') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readDiscussFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeDiscussFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/feed-file') {
    const id = url.searchParams.get('id') ?? ''
    const found = await findFeedPost(id)
    const { athletes } = await rosterAthleteById('')
    if (!found || !(await viewerMaySeeFeedPost(viewer, found, athletes))) {
      sendJson(res, 404, { error: 'Post video not found' })
      return true
    }
    if (!(await sendFeedFile(id, res))) {
      sendJson(res, 404, { error: 'Post video not found' })
    }
    return true
  }
  if (path === '/api/class-plans') {
    if (req.method === 'GET') {
      const stored = await readClassPlans()
      const plans = await classPlansForViewer(stored.plans, viewer)
      sendJson(res, 200, { kind: 'shape-lab-class-plans', plans })
      return true
    }
    if (req.method === 'PUT') {
      const body = JSON.parse(await readRequestBody(req))
      const incoming = Array.isArray(body.plans) ? body.plans : []
      const stored = await readClassPlans()
      const merged = mergeClassPlans(stored.plans, incoming)
      await writeClassPlans(merged)
      sendJson(res, 200, { kind: 'shape-lab-class-plans', plans: merged })
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/notices') {    if (req.method === 'GET') {
      sendJson(res, 200, { kind: 'shape-lab-notices', notices: await noticesForClient() })
      return true
    }
    if (req.method === 'POST') {
      const body = JSON.parse(await readRequestBody(req))
      const saved = await addNotice(body)
      if (!saved) {
        sendJson(res, 400, { error: 'Could not save that reminder.' })
        return true
      }
      sendJson(res, 200, saved)
      return true
    }
    if (req.method === 'PUT') {
      const body = JSON.parse(await readRequestBody(req)) as { ids?: string[] }
      sendJson(res, 200, { notices: await markNoticesRead(body.ids) })
      return true
    }
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? ''
      const target = (await noticesForClient()).find((n) => n.id === id)
      const mine =
        target != null &&
        (canWriteCoachTools(viewer) ||
          target.toId === viewer.rosterProfileId ||
          viewer.linkedAthleteIds.includes(target.toId))
      if (!target || !mine) {
        sendJson(res, 403, { error: 'That alert is not yours to remove.' })
        return true
      }
      sendJson(res, 200, { notices: await removeNotices([id]) })
      return true
    }
    sendJson(res, 405, { error: 'Use GET, POST, PUT, or DELETE' })
    return true
  }
  if (path === '/api/key-helpers') {
    if (req.method === 'GET') {
      sendJson(res, 200, { kind: 'shape-lab-key-helpers', helpers: await keyHelpersForClient() })
      return true
    }
    if (req.method === 'PUT') {
      const body = (JSON.parse(await readRequestBody(req)) ?? {}) as {
        target?: unknown
        combos?: unknown
        reset?: unknown
      }
      const saved = await saveKeyHelperOverride(body.target, body.combos, body.reset === true)
      if (!saved) {
        sendJson(res, 400, { error: 'Could not save those key helpers.' })
        return true
      }
      sendJson(res, 200, { kind: 'shape-lab-key-helpers', helpers: saved })
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/custom-map-skills') {
    if (req.method === 'GET') {
      sendJson(res, 200, { kind: 'shape-lab-custom-map-skills', skills: await listCustomMapSkills() })
      return true
    }
    if (req.method === 'POST') {
      const body = (JSON.parse(await readRequestBody(req)) ?? {}) as {
        name?: unknown
        rowIndex?: unknown
        family?: unknown
      }
      const skill = await addCustomMapSkill(
        typeof body.name === 'string' ? body.name : '',
        typeof body.rowIndex === 'number' ? body.rowIndex : -1,
        typeof body.family === 'string' ? (body.family as 'standing' | 'front' | 'cartwheel' | 'roundoff') : 'standing',
      )
      if (!skill) {
        sendJson(res, 400, { error: 'Name, level, and family are required.' })
        return true
      }
      sendJson(res, 201, { skill })
      return true
    }
    if (req.method === 'DELETE') {
      const body = (JSON.parse(await readRequestBody(req)) ?? {}) as { id?: unknown }
      const ok = typeof body.id === 'string' ? await deleteCustomMapSkill(body.id) : false
      if (!ok) {
        sendJson(res, 404, { error: 'Skill not found.' })
        return true
      }
      sendJson(res, 200, { ok: true })
      return true
    }
    sendJson(res, 405, { error: 'Use GET, POST, or DELETE' })
    return true
  }
  if (path === '/api/library/suggest') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Use GET' })
      return true
    }
    sendJson(res, 200, await suggestLibraryFiling(url.searchParams.get('url') ?? ''))
    return true
  }
  if (path === '/api/library') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readLibraryFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      const saved = await writeLibraryFile(JSON.parse(body))
      sendJson(res, 200, saved)
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  /**
   * Who may manage Muse connection keys. Owner/admin see and revoke every
   * key; coaches manage only keys their own account created. Keys are
   * stamped with the creator's account, and createMuseKey refuses any scope
   * the creator's role is not allowed to grant.
   */
  const museKeyManager = viewer
    ? {
        allowed:
          !viewer.kiosk &&
          (isAdmin(viewer) || viewer.role === 'coach'),
        privileged: isAdmin(viewer),
        accountId: viewer.accountId,
      }
    : null
  if (path === '/api/muse/keys') {
    if (!museKeyManager?.allowed) {
      sendJson(res, 403, { error: 'Muse connection keys are managed from a coach or owner login.' })
      return true
    }
    if (req.method === 'GET') {
      const keys = await listMuseKeysFor({
        accountId: museKeyManager.accountId,
        privileged: museKeyManager.privileged,
      })
      sendJson(res, 200, { keys: keys.map(presentMuseKey) })
      return true
    }
    if (req.method === 'POST') {
      let body: { label?: unknown; scopes?: unknown; athleteId?: unknown }
      try {
        body = JSON.parse(await readRequestBody(req))
      } catch {
        sendJson(res, 400, { error: 'Send JSON with label and scopes.' })
        return true
      }
      try {
        const { record, secret } = await createMuseKey({
          label: body.label,
          scopes: body.scopes,
          athleteId: body.athleteId,
          createdBy: { accountId: museKeyManager.accountId, role: viewer?.role ?? 'coach' },
        })
        sendJson(res, 201, { key: presentMuseKey(record), secret })
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not create key.'
        const status = message === 'This account cannot grant those permissions on a key.' ? 403 : 400
        sendJson(res, status, { error: message })
      }
      return true
    }
    sendJson(res, 405, { error: 'Use GET or POST' })
    return true
  }
  if (path === '/api/muse/keys/revoke') {
    if (!museKeyManager?.allowed) {
      sendJson(res, 403, { error: 'Muse connection keys are managed from a coach or owner login.' })
      return true
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST' })
      return true
    }
    let body: { id?: unknown }
    try {
      body = JSON.parse(await readRequestBody(req))
    } catch {
      sendJson(res, 400, { error: 'Send JSON with the key id.' })
      return true
    }
    const id = typeof body.id === 'string' ? body.id : ''
    if (
      !id ||
      !(await revokeMuseKey(id, {
        accountId: museKeyManager.accountId,
        privileged: museKeyManager.privileged,
      }))
    ) {
      sendJson(res, 404, { error: 'Key not found.' })
      return true
    }
    sendJson(res, 200, { revoked: true })
    return true
  }
  if (path === '/api/quiz-results') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Use GET' })
      return true
    }
    const athleteId = url.searchParams.get('athleteId') ?? ''
    const firstName = (url.searchParams.get('firstName') ?? '').trim().toLowerCase()
    const lastName = (url.searchParams.get('lastName') ?? '').trim().toLowerCase()
    if (!athleteId && !firstName) {
      sendJson(res, 400, { error: 'Send an athleteId.' })
      return true
    }
    const { readQuizResultsFile } = await import('./quizResultsStore.ts')
    const file = await readQuizResultsFile()
    const staff = canWriteCoachTools(viewer)
    const allowed = new Set(
      [...viewer.linkedAthleteIds, viewer.rosterProfileId].filter(
        (id): id is string => typeof id === 'string' && Boolean(id),
      ),
    )
    const results = (Array.isArray(file.results) ? file.results : []).filter((raw) => {
      if (!raw || typeof raw !== 'object') return false
      const r = raw as Record<string, unknown>
      const idMatch = athleteId !== '' && r.athleteId === athleteId
      // Records saved before athlete ids were stored match by name.
      const nameMatch =
        !r.athleteId &&
        firstName !== '' &&
        lastName !== '' &&
        typeof r.firstName === 'string' &&
        typeof r.lastName === 'string' &&
        r.firstName.toLowerCase() === firstName &&
        r.lastName.toLowerCase() === lastName
      if (!idMatch && !nameMatch) return false
      if (staff) return true
      // Anyone else only sees results tied to an athlete id linked to
      // their account. Name-only records stay staff-only: without an id
      // they cannot be tied to a linked athlete.
      return typeof r.athleteId === 'string' && allowed.has(r.athleteId)
    })
    sendJson(res, 200, { results })
    return true
  }
  if (path === '/api/lessons') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readLessonsFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeLessonsFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/coach-classes') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readCoachClassesFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeCoachClassesFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/coach-hours') {
    if (req.method === 'GET') {
      if (!canWriteCoachTools(viewer)) {
        sendJson(res, 403, { error: 'Coach hours are limited to coaches and gym admin.' })
        return true
      }
      sendJson(res, 200, await readCoachHoursFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeCoachHoursFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/skill-paths') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readSkillPathsFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeSkillPathsFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/improve-notes') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readImproveNotesFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeImproveNotesFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/desk-messages') {
    if (req.method === 'GET') {
      const file = await readDeskMessagesFile()
      sendJson(res, 200, { kind: file.kind, messages: file.messages })
      return true
    }
    if (req.method === 'PUT') {
      if (!isAdmin(viewer)) {
        sendJson(res, 403, { error: 'Desk messages are limited to gym admin.' })
        return true
      }
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeDeskMessagesFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/training-events') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readTrainingEventsFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeTrainingEventsFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/chalkboards') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readChalkboardsFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeChalkboardsFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/coach-content') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readCoachContentFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeCoachContentFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/coach-systems') {
    if (req.method === 'GET') {
      sendJson(res, 200, await readCoachSystemsFile())
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeCoachSystemsFile(JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/coach-media') {
    if (req.method === 'POST') {
      const id = url.searchParams.get('id') ?? ''
      const ownerId = url.searchParams.get('ownerId') ?? ''
      const name = url.searchParams.get('name') ?? 'Media'
      const mime = url.searchParams.get('mime') ?? req.headers['content-type'] ?? ''
      try {
        const buf = await readCoachMediaBuffer(req)
        const saved = await addCoachMedia({ id, ownerId, name, mime, buf })
        if (!saved) {
          sendJson(res, 400, { error: 'Could not save that file.' })
          return true
        }
        sendJson(res, 200, saved)
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : 'Upload failed.' })
      }
      return true
    }
    sendJson(res, 405, { error: 'Use POST' })
    return true
  }
  if (path === '/api/coach-media-file') {
    const id = url.searchParams.get('id') ?? ''
    if (!(await sendCoachMediaFile(id, res))) {
      sendJson(res, 404, { error: 'File not found' })
    }
    return true
  }
  if (path === '/api/stories') {
    if (req.method === 'GET') {
      const { athletes } = await rosterAthleteById('')
      sendJson(res, 200, await storiesForClient(viewer, athletes))
      return true
    }
    if (req.method === 'POST') {
      const kind = url.searchParams.get('kind') ?? ''
      if (kind === 'highlight') {
        try {
          const raw = await readRequestBody(req)
          const body = raw ? (JSON.parse(raw) as { id?: string; ownerId?: string; title?: string; storyIds?: string[] }) : {}
          const saved = await addHighlight({
            id: body.id ?? '',
            ownerId: body.ownerId ?? '',
            title: body.title ?? '',
            storyIds: Array.isArray(body.storyIds) ? body.storyIds : [],
          })
          if (!saved) {
            sendJson(res, 400, { error: 'Pick a story and a highlight name.' })
            return true
          }
          sendJson(res, 200, saved)
        } catch {
          sendJson(res, 400, { error: 'Could not save that highlight.' })
        }
        return true
      }
      try {
        const buf = await readStoryRequestBuffer(req)
        const saved = await addStoryFromBody({
          id: url.searchParams.get('id') ?? '',
          authorId: url.searchParams.get('authorId') ?? '',
          caption: url.searchParams.get('caption') ?? '',
          mime: url.searchParams.get('mime') || req.headers['content-type'] || 'video/webm',
          taggedIds: (url.searchParams.get('tagged') ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean),
          buf,
        })
        if (!saved) {
          sendJson(res, 400, { error: 'Could not post that story.' })
          return true
        }
        sendJson(res, 200, saved)
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : 'Could not post that story.' })
      }
      return true
    }
    sendJson(res, 405, { error: 'Use GET or POST' })
    return true
  }
  if (path === '/api/story-file') {
    const id = url.searchParams.get('id') ?? ''
    const found = await findStory(id)
    const { athletes } = await rosterAthleteById('')
    if (!found || !(await viewerMaySeeStory(viewer, found, athletes))) {
      sendJson(res, 404, { error: 'Story not found' })
      return true
    }
    if (!(await sendStoryFile(id, res))) {
      sendJson(res, 404, { error: 'Story not found' })
    }
    return true
  }
  if (path === '/api/coach-library') {
    const athleteId = url.searchParams.get('athleteId') ?? ''
    if (!athleteId) {
      sendJson(res, 400, { error: 'Missing athleteId' })
      return true
    }
    if (req.method === 'GET') {
      sendJson(res, 200, await readCoachLibrary(athleteId))
      return true
    }
    if (req.method === 'PUT') {
      const body = await readRequestBody(req)
      sendJson(res, 200, await writeCoachLibrary(athleteId, JSON.parse(body)))
      return true
    }
    sendJson(res, 405, { error: 'Use GET or PUT' })
    return true
  }
  if (path === '/api/ig-resolve') {
    const page = url.searchParams.get('url') ?? ''
    if (!isResolvableVideoUrl(page)) {
      sendJson(res, 400, {
        error: 'Paste a public Instagram, TikTok, or Facebook video URL.',
      })
      return true
    }
    if (url.searchParams.get('meta') === '1') {
      const postedBy = await lookupPostedBy(page)
      sendJson(res, 200, postedBy ? { postedBy } : {})
      return true
    }
    if (url.searchParams.get('fresh') === '1' || url.searchParams.get('retry') === '1') {
      forgetResolvedSocial(page)
    }
    const resolved = await resolveSocialSlides(page)
    if (!resolved) {
      sendJson(res, 422, {
        error:
          'Could not get a playable file for that video yet. Shape Lab will keep a copy once it loads.',
      })
      return true
    }
    const postedBy = resolved.postedBy ?? postedByFromUrl(page)
    const slides = await Promise.all(
      resolved.slides.map(async (slide) => ({
        url: await publicOrProxyIgUrl(slide.url, page),
        kind: slide.kind,
      })),
    )
    sendJson(res, 200, {
      videoUrl: slides.find((s) => s.kind === 'video')?.url ?? slides[0]?.url,
      slides,
      ...(postedBy ? { postedBy } : {}),
    })
    const firstVideo = resolved.slides.find((s) => s.kind === 'video') ?? resolved.slides[0]
    if (firstVideo?.url && persistMode() === 'blob') {
      void cacheResolvedIgMedia(firstVideo.url, page)
    }
    return true
  }
  const src = url.searchParams.get('src') ?? ''
  if (!src) {
    sendJson(res, 400, { error: 'Missing src' })
    return true
  }
  await proxyInstagramMedia(src, req, res)
  return true
}
