/**
 * Scrubbable video player used on both sides of the Compare tab:
 * loop, A/B loop points, slow-motion, optional mirroring.
 * Line / Draw / Arrow stay on the picture; pause, scrub, speed, and A/B
 * sit in a separate bar so markup never steals those taps.
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { VideoMarkOverlay } from './VideoMarkOverlay'
import { DraggableStillOverlay } from '../DraggableStillOverlay'
import { FavoriteStar } from '../FavoriteStar'
import { ReplayLastOverlay } from './ReplayLastOverlay'
import { HudCircle, IconHide, IconShow } from './CompareHud'
import { useClipLoopsOptional, MAX_LOOP_PRESETS } from '../../lib/clipLoops'
import { useFavoritesOptional } from '../../lib/favorites'
import { reelObjectFit } from '../../lib/reelFit'

const SPEEDS = [0.25, 0.5, 1] as const

type Props = {
  src: string
  mirror?: boolean
  allowAbLoop?: boolean
  /** Start playback as soon as duration is known. */
  autoPlay?: boolean
  /** Loop/scrub only the last N seconds of the file (delay-cam buffer). */
  tailSeconds?: number
  fill?: boolean
  /** Fill players default to cover. Delay / Replay last on phone and laptop use contain. */
  objectFit?: 'cover' | 'contain'
  /** Reference / reel fill: 9:16 covers; square and landscape contain. */
  smartFit?: boolean
  /** Ghost still on this video (delay cam / replay). Off for the reference clip. */
  showStillOverlay?: boolean
  /** Gym URL used to persist A/B points for every section. */
  persistUrl?: string
  loopA?: number | null
  loopB?: number | null
  onAbChange?: (a: number | null, b: number | null) => void
  /** When true and a loop start is set, begin playback at the loop start
   *  instead of 0 (collages: no waiting through the preamble). */
  startAtLoop?: boolean
  markup?: boolean
  /** Original poster handle, shown on the picture (e.g. Instagram @name). */
  credit?: string | null
  creditHref?: string | null
  compact?: boolean
  /** Video only — no transport, markup, or padding. Used for collage cinema mode. */
  bare?: boolean
  /** When set, play only while true (doom-scroll / collage). */
  active?: boolean
  /** Simple visibility autoplay: play when >=60% on screen, pause otherwise.
   * Use instead of autoPlay for scrollable lists. */
  playWhenVisible?: boolean
  /** Transport overlays the picture (hide/show). Defaults on in fullscreen. */
  overlayChrome?: boolean
  /** Start with the transport HUD open. Chalkboard defaults this off. */
  startChromeOpen?: boolean
  /** Controlled chrome visibility. When set, toggles call onToggleChrome instead of internal state. */
  chromeOpen?: boolean
  /** Called when the user taps the video or the Show/Hide control (controlled mode). */
  onToggleChrome?: () => void
  /** Tapping the video itself toggles the chrome; markup tools hide with it. Used by fullscreen reels. */
  tapTogglesChrome?: boolean
  /** Start with sound on. The opener tap counts as interaction, so unmuted playback is allowed. */
  startUnmuted?: boolean
  /** Two-finger pinch-zoom on phones (Replay Last). */
  pinchZoom?: boolean
  /** Fired when the user scrubs (hold-drag or progress bar). The parent can
   * use this to drive a linked video directly, avoiding seeked-event lag.
   * Provides (oldTime, newTime) so the parent can compute the delta. */
  onScrub?: (oldTime: number, newTime: number) => void
  /** Scrub window currently looping — used to save that exact clip to Photos. */
  onWindowChange?: (start: number, end: number) => void
  /** Extra buttons in the overlay (Replay Last save / back). */
  overlayActions?: ReactNode
  /** Extra HUD circles stacked with Show / Hide on the overlay chrome. */
  hudCorner?: ReactNode
  /** Left/right chrome on the picture (carousel arrows), above the scrub bar. */
  pictureChrome?: ReactNode
  /** Phone player chrome for Compare Replay Last. */
  replayChrome?: boolean
  /** Markup stays off the page until a tool is picked — phone reel swipe. */
  markupSwipeSafe?: boolean
  onBack?: () => void
  onSavePhotos?: () => void
  onSaveInApp?: () => void
  savingPhotos?: boolean
  /** Shrink replay to the corner and show the reference full screen. */
  onMinimize?: () => void
  libraryBusy?: boolean
  libraryNotice?: string | null
  libraryError?: string | null
  onUseAsReference?: () => void
  onSaveToDrill?: () => void
  onSaveToCollection?: () => void
  onError?: () => void
  /** Called with the underlying <video> element when it mounts/changes.
   * Used by Compare to link playheads across panes. */
  onVideoElement?: (video: HTMLVideoElement | null) => void
  /** Quick vertical swipe on the video: 'next' for swipe up, 'prev' for
   * swipe down. Fires only when the hold never engaged (under 400ms), the
   * swipe is mostly vertical, and it started on the video itself. Used by
   * the Compare panes to step through the clip list. */
  onSwipeVertical?: (direction: 'next' | 'prev') => void
  /** Show a Flip (mirror) circle at the top of the markup tool stack. */
  flipActive?: boolean
  onFlip?: () => void
}

function fmt(t: number): string {
  if (!Number.isFinite(t)) return '0.00'
  return t.toFixed(2)
}

export function VideoWorkbench(props: Props) {
  // Remount on source change so all per-video state resets cleanly
  return <VideoWorkbenchInner key={props.src} {...props} />
}

function VideoWorkbenchInner({
  src,
  mirror = false,
  allowAbLoop = true,
  autoPlay = false,
  tailSeconds,
  fill = false,
  objectFit = 'cover',
  smartFit = false,
  showStillOverlay = false,
  persistUrl,
  loopA,
  loopB,
  onAbChange,
  startAtLoop = false,
  markup = true,
  credit = null,
  creditHref = null,
  compact = false,
  bare = false,
  active,
  overlayChrome,
  startChromeOpen,
  chromeOpen: controlledChromeOpen,
  onToggleChrome: onToggleChromeProp,
  tapTogglesChrome = false,
  startUnmuted = false,
  pinchZoom = false,
  onScrub,
  onWindowChange,
  overlayActions,
  hudCorner,
  pictureChrome,
  replayChrome = false,
  markupSwipeSafe = false,
  onBack,
  onSavePhotos,
  onSaveInApp,
  savingPhotos = false,
  onMinimize,
  libraryBusy = false,
  libraryNotice = null,
  libraryError = null,
  onUseAsReference,
  onSaveToDrill,
  onSaveToCollection,
  onError,
  playWhenVisible = false,
  onVideoElement,
  onSwipeVertical,
  flipActive = false,
  onFlip,
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  // Report the underlying <video> element so parents (Compare link) can
  // drive it directly. Re-runs when the inner remounts on src change.
  useEffect(() => {
    const v = videoRef.current
    // React's `muted` prop doesn't reliably set the DOM property — iOS
    // requires the property for autoplay. Set it explicitly on mount.
    if (v) {
      v.muted = true
      v.defaultMuted = true
    }
    onVideoElement?.(v)
    return () => onVideoElement?.(null)
  }, [onVideoElement])
  const fixingDurationRef = useRef(false)
  /** Seek-to-loop-start happens once per video (component remounts per src). */
  const soughtStartRef = useRef(false)
  const clipLoops = useClipLoopsOptional()
  const favorites = useFavoritesOptional()
  const loopSet = persistUrl && clipLoops ? clipLoops.getSet(persistUrl) : null
  const stored = persistUrl && clipLoops ? clipLoops.getActive(persistUrl) : null
  const presets = loopSet?.presets ?? []
  const orderedPresets = persistUrl && favorites
    ? [...presets].sort((a, b) => {
        const af = favorites.isLoopFavorite(persistUrl, a.id) ? 0 : 1
        const bf = favorites.isLoopFavorite(persistUrl, b.id) ? 0 : 1
        return af - bf
      })
    : presets
  const activeLoopId = loopSet?.activeId ?? null
  const [duration, setDuration] = useState(0)
  const [autoFit, setAutoFit] = useState<'cover' | 'contain'>(objectFit)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  // Reset zoom when the fit mode changes — a stuck zoom can make "fit"
  // look like it's still cropping.
  const prevFitRef = useRef(objectFit)
  useEffect(() => {
    if (prevFitRef.current !== objectFit) {
      prevFitRef.current = objectFit
      setZoom({ scale: 1, x: 0, y: 0 })
    }
  }, [objectFit])
  const [muted, setMuted] = useState(!startUnmuted)
  // Keep the video element's muted flag in sync with state.
  useEffect(() => {
    const v = videoRef.current
    if (v) v.muted = muted
  }, [muted])
  const [speed, setSpeed] = useState<number>(1)
  const [loop, setLoop] = useState(true)
  const [pointA, setPointA] = useState<number | null>(() => loopA ?? stored?.a ?? null)
  const [pointB, setPointB] = useState<number | null>(() => loopB ?? stored?.b ?? null)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [loopNotice, setLoopNotice] = useState<string | null>(null)
  const overlay = overlayChrome ?? (fill || replayChrome)
  const [innerChromeOpen, setInnerChromeOpen] = useState(
    () => startChromeOpen ?? (Boolean(compact && fill) || Boolean(replayChrome)),
  )
  const chromeOpen = controlledChromeOpen ?? innerChromeOpen
  const toggleChrome = useCallback(() => {
    if (onToggleChromeProp) onToggleChromeProp()
    else setInnerChromeOpen((open) => !open)
  }, [onToggleChromeProp])
  // Tap-the-video toggles the whole chrome (reels). A real tap is short with
  // almost no movement; anything on a button / input / link / draw surface is
  // left alone, and swipes (reel scroll, scrub) exceed the movement budget.
  const tapStartRef = useRef<{ x: number; y: number; t: number } | null>(null)
  // Gesture recognizer for fullscreen reels:
  // - Single tap: show/hide controls only (no play/pause on tap).
  // - Tap and hold: pauses the video; while held, drag horizontally to scrub
  //   the paused video; release resumes playback (if it was playing).
  const gestureRef = useRef<{
    x: number
    y: number
    t: number
    holdTimer: ReturnType<typeof setTimeout> | null
    holding: boolean
    wasPlaying: boolean
    scrubAnchorX: number
    scrubAnchorT: number
    lastX: number
    pointerId: number
    /** True when the pointer went down on the video element itself. */
    onVideo: boolean
  } | null>(null)

  const scrubBarWasPlayingRef = useRef(false)
  const HOLD_MS = 400
  /** Minimum vertical travel (px) for a swipe to count as clip navigation. */
  const SWIPE_MIN_DY = 48

  const onGestureDown = useCallback(
    (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('button, a, input, select, textarea')) return
      // Kill iOS long-press magnifier / text selection.
      // NOTE: no setPointerCapture here — capturing on touch-down can stop
      // iOS from ever starting a native scroll, making swipes feel stuck.
      // Capture happens only once the hold engages (see below).
      e.preventDefault()
      const v = videoRef.current
      const g = {
        x: e.clientX,
        y: e.clientY,
        t: Date.now(),
        holdTimer: null as ReturnType<typeof setTimeout> | null,
        holding: false,
        wasPlaying: v ? !v.paused : false,
        scrubAnchorX: e.clientX,
        scrubAnchorT: v ? v.currentTime : 0,
        lastX: e.clientX,
        pointerId: e.pointerId,
        onVideo: target?.closest('video') != null,
      }
      gestureRef.current = g
      // Hold threshold: pause the video and enter scrub mode.
      g.holdTimer = setTimeout(() => {
        const gg = gestureRef.current
        if (!gg || gg.pointerId !== e.pointerId) return
        gg.holding = true
        // Now that we're committed to scrub mode, capture so drags keep
        // firing even if the finger drifts off the frame.
        try {
          frameRef.current?.setPointerCapture(gg.pointerId)
        } catch {
          /* noop */
        }
        const vv = videoRef.current
        if (vv) {
          // Pause first, then anchor: scrubbing a playing video fights
          // playback, and anchoring to the touch-down x (not where the
          // thumb drifted during the 400ms) makes the first drag jump.
          if (!vv.paused) {
            vv.pause()
            setPlaying(false)
          }
          gg.scrubAnchorX = gg.lastX
          gg.scrubAnchorT = vv.currentTime
        }
      }, HOLD_MS)
      if (tapTogglesChrome) tapStartRef.current = { x: e.clientX, y: e.clientY, t: Date.now() }
    },
    [tapTogglesChrome],
  )

  // Coalesced seeking: iOS drops/queues rapid currentTime sets, so the
  // picture lags behind the thumb. Keep only the latest target and apply
  // it once per frame, preferring fastSeek for scrubbing.
  const scrubSeekRef = useRef<{ raf: number; target: number | null }>({
    raf: 0,
    target: null,
  })
  const queueScrubSeek = useCallback((t: number) => {
    const q = scrubSeekRef.current
    q.target = t
    if (q.raf) return
    q.raf = requestAnimationFrame(() => {
      q.raf = 0
      const v = videoRef.current
      if (!v || q.target == null) return
      const target = q.target
      q.target = null
      if (Math.abs(v.currentTime - target) < 0.01) return
      const fast = (v as HTMLVideoElement & { fastSeek?: (t: number) => void }).fastSeek
      if (typeof fast === 'function') fast.call(v, target)
      else v.currentTime = target
    })
  }, [])

  const onGestureMove = useCallback((e: PointerEvent) => {
    const g = gestureRef.current
    if (!g || e.pointerId !== g.pointerId) return
    g.lastX = e.clientX
    const moved = Math.hypot(e.clientX - g.x, e.clientY - g.y)
    if (!g.holding) {
      // Before the hold engages, a real swipe cancels it (it's a scroll, not a hold).
      if (g.holdTimer && moved > 14) {
        clearTimeout(g.holdTimer)
        g.holdTimer = null
      }
      return
    }
    // Holding: horizontal drag scrubs the paused video.
    const v = videoRef.current
    const frame = frameRef.current
    if (v && v.duration && frame) {
      const w = frame.clientWidth || 1
      const t = g.scrubAnchorT + ((e.clientX - g.scrubAnchorX) / w) * v.duration
      const clamped = Math.max(0, Math.min(v.duration, t))
      const oldTime = v.currentTime
      queueScrubSeek(clamped)
      // Notify parent so a linked video can follow directly (no seeked lag).
      onScrubRef.current?.(oldTime, clamped)
    }
    e.preventDefault()
  }, [queueScrubSeek])

  const onGestureUp = useCallback(
    (e: PointerEvent) => {
      const g = gestureRef.current
      if (g && e.pointerId !== g.pointerId) return
      gestureRef.current = null
      if (g?.holdTimer) clearTimeout(g.holdTimer)
      try {
        if (g && frameRef.current?.hasPointerCapture(g.pointerId)) {
          frameRef.current.releasePointerCapture(g.pointerId)
        }
      } catch {
        /* noop */
      }
      const target = e.target as HTMLElement | null
      if (g?.holding) {
        // Release after hold/scrub: resume playback if it was playing.
        if (g.wasPlaying) {
          const v = videoRef.current
          if (v) {
            void v.play()
            setPlaying(true)
          }
        }
        tapStartRef.current = null
        return
      }
      // Quick vertical swipe on the video: step to the next/previous clip.
      // Only when the hold never engaged (under HOLD_MS), the swipe is
      // mostly vertical, and it started on the video itself. A hold-then-
      // drag is a scrub, a slow drag is nothing, a tap toggles chrome.
      if (onSwipeVertical && g && g.onVideo && Date.now() - g.t < HOLD_MS) {
        const dx = e.clientX - g.x
        const dy = e.clientY - g.y
        if (Math.abs(dy) >= SWIPE_MIN_DY && Math.abs(dy) > Math.abs(dx) * 1.5) {
          tapStartRef.current = null
          onSwipeVertical(dy < 0 ? 'next' : 'prev')
          return
        }
      }
      // Single tap: show/hide controls only.
      if (
        tapTogglesChrome &&
        g &&
        Math.hypot(e.clientX - g.x, e.clientY - g.y) <= 14 &&
        Date.now() - g.t <= 500
      ) {
        if (!target?.closest('button, a, input, select, textarea') && target?.closest('video')) {
          toggleChrome()
        }
      }
      tapStartRef.current = null
    },
    [tapTogglesChrome, toggleChrome, onSwipeVertical],
  )

  // pointercancel = the browser hijacked the gesture (finger still down).
  // Never resume here; only a real pointerup means the finger lifted.
  const onGestureCancel = useCallback((e: PointerEvent) => {
    const g = gestureRef.current
    if (g && e.pointerId !== g.pointerId) return
    gestureRef.current = null
    if (g?.holdTimer) clearTimeout(g.holdTimer)
    try {
      if (g && frameRef.current?.hasPointerCapture(g.pointerId)) {
        frameRef.current.releasePointerCapture(g.pointerId)
      }
    } catch {
      /* noop */
    }
    tapStartRef.current = null
  }, [])

  // While holding to scrub, kill the browser's scroll takeover at the touch
  // level so it can never fire pointercancel mid-scrub (React's touch
  // listeners are passive, so this needs a manual non-passive binding).
  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const onTouchMove = (e: TouchEvent) => {
      if (gestureRef.current?.holding) e.preventDefault()
    }
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', onTouchMove)
  }, [])

  const onTapDown = onGestureDown
  const onTapUp = onGestureUp
  const frameRef = useRef<HTMLDivElement | null>(null)
  const pinchRef = useRef<{
    dist: number
    scale: number
    x: number
    y: number
    tx: number
    ty: number
  } | null>(null)
  const panRef = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null)
  const [zoom, setZoom] = useState({ scale: 1, x: 0, y: 0 })
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const zoomed = zoom.scale > 1.02 || zoom.scale < 0.98
  // Ref for the scrub callback so the gesture handler (stable useCallback)
  // always calls the latest version without re-subscribing.
  const onScrubRef = useRef(onScrub)
  onScrubRef.current = onScrub

  useEffect(() => {
    const v = videoRef.current
    if (v) v.playbackRate = speed
  }, [speed])

  useEffect(() => {
    if (loopA != null) setPointA(loopA)
    if (loopB != null) setPointB(loopB)
  }, [loopA, loopB])

  useEffect(() => {
    if (loopA != null || loopB != null || !stored) return
    setPointA((p) => p ?? stored.a)
    setPointB((p) => p ?? stored.b)
  }, [stored, loopA, loopB])

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (playWhenVisible) {
      // Visibility owns playback; skip the kick autoplay.
      v.muted = muted
      const wantPlayRef = { current: false }
      const tryPlay = () => {
        // Never resume while the coach is holding the screen to scrub.
        if (gestureRef.current?.holding) return
        if (wantPlayRef.current && v.paused) v.play().catch(() => {})
      }
      const io = new IntersectionObserver(
        ([entry]) => {
          wantPlayRef.current = entry.isIntersecting && entry.intersectionRatio >= 0.6
          if (wantPlayRef.current) tryPlay()
          else if (!v.paused) v.pause()
        },
        { threshold: [0, 0.6, 1] },
      )
      io.observe(v)
      // If play() fails because the video isn't ready, retry when it can play.
      v.addEventListener('canplay', tryPlay)
      return () => {
        io.disconnect()
        v.removeEventListener('canplay', tryPlay)
      }
    }
    const shouldPlay = active === true || (active === undefined && autoPlay)
    if (!shouldPlay) {
      if (active === false) v.pause()
      return
    }
    v.muted = muted
    v.playsInline = true
    v.setAttribute('playsinline', 'true')
    v.setAttribute('webkit-playsinline', 'true')
    const kick = () => {
      if (gestureRef.current?.holding) return
      void v.play().catch(() => {})
    }
    kick()
    v.addEventListener('canplay', kick)
    v.addEventListener('loadeddata', kick)
    return () => {
      v.removeEventListener('canplay', kick)
      v.removeEventListener('loadeddata', kick)
    }
  }, [active, autoPlay, src])

  // Smooth slider + A/B loop enforcement via rAF
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const v = videoRef.current
      if (v && !fixingDurationRef.current) {
        if (pointA !== null && pointB !== null && pointB > pointA && v.currentTime >= pointB) {
          v.currentTime = pointA
        }
        setTime(v.currentTime)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [pointA, pointB])

  const onLoadedMetadata = () => {
    const v = videoRef.current
    if (!v) return
    if (smartFit && v.videoWidth > 0 && v.videoHeight > 0) {
      setAutoFit(reelObjectFit(v.videoWidth, v.videoHeight))
    }
    if (Number.isFinite(v.duration)) {
      setDuration(v.duration)
      if (!soughtStartRef.current) {
        soughtStartRef.current = true
        if (startAtLoop && pointA != null && v.currentTime < pointA - 0.25) {
          v.currentTime = pointA
        }
      }
      return
    }
    // MediaRecorder webm blobs report Infinity until seeked past the end
    fixingDurationRef.current = true
    v.currentTime = 1e7
  }

  const onDurationChange = () => {
    const v = videoRef.current
    if (!v || !Number.isFinite(v.duration)) return
    setDuration(v.duration)
    if (fixingDurationRef.current) {
      fixingDurationRef.current = false
      soughtStartRef.current = true
      const loopStart = startAtLoop ? pointA : null
      const start =
        loopStart != null
          ? loopStart
          : tailSeconds && v.duration > tailSeconds
            ? v.duration - tailSeconds
            : 0
      v.currentTime = start
    }
  }

  // Jump to the last N seconds once we know duration (MediaRecorder webm).
  useEffect(() => {
    const v = videoRef.current
    if (!v || duration <= 0) return
    const start =
      tailSeconds && duration > tailSeconds + 0.05 ? duration - tailSeconds : 0
    if (tailSeconds && duration > tailSeconds + 0.05) {
      setPointA(start)
      setPointB(duration)
    }
    v.currentTime = start
    setTime(start)
    if (autoPlay && active !== false) {
      void v.play().catch(() => {})
    }
  }, [duration, tailSeconds, autoPlay, active])

  useEffect(() => {
    if (!onWindowChange || duration <= 0) return
    if (pointA !== null && pointB !== null && pointB > pointA) {
      onWindowChange(pointA, pointB)
    } else {
      onWindowChange(0, duration)
    }
  }, [duration, pointA, pointB, onWindowChange])

  useEffect(() => {
    if (!pinchZoom) return
    const node = frameRef.current
    if (!node) return

    const distOf = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    const midOf = (a: Touch, b: Touch) => ({
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
    })

    const onStart = (e: TouchEvent) => {
      const z = zoomRef.current
      if (e.touches.length === 2) {
        panRef.current = null
        const a = e.touches[0]!
        const b = e.touches[1]!
        const mid = midOf(a, b)
        pinchRef.current = {
          dist: Math.max(24, distOf(a, b)),
          scale: z.scale,
          x: mid.x,
          y: mid.y,
          tx: z.x,
          ty: z.y,
        }
      } else if (e.touches.length === 1 && z.scale > 1.02) {
        pinchRef.current = null
        panRef.current = {
          x: e.touches[0]!.clientX,
          y: e.touches[0]!.clientY,
          tx: z.x,
          ty: z.y,
        }
      }
    }

    const onMove = (e: TouchEvent) => {
      if (e.touches.length >= 2 && pinchRef.current) {
        e.preventDefault()
        const a = e.touches[0]!
        const b = e.touches[1]!
        const p = pinchRef.current
        // Allow zooming out to 0.5 so the full video can fit in the panel.
        const nextScale = Math.min(4, Math.max(0.5, p.scale * (distOf(a, b) / p.dist)))
        const mid = midOf(a, b)
        const dx = mid.x - p.x
        const dy = mid.y - p.y
        setZoom({
          scale: nextScale,
          x: nextScale <= 1.02 ? 0 : p.tx + dx,
          y: nextScale <= 1.02 ? 0 : p.ty + dy,
        })
        return
      }
      if (e.touches.length === 1 && panRef.current && zoomRef.current.scale > 1.02) {
        e.preventDefault()
        const t = e.touches[0]!
        setZoom((z) => ({
          ...z,
          x: panRef.current!.tx + (t.clientX - panRef.current!.x),
          y: panRef.current!.ty + (t.clientY - panRef.current!.y),
        }))
      }
    }

    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchRef.current = null
      if (e.touches.length === 0) {
        panRef.current = null
        // Snap back to 1.0 when close (from either direction).
        setZoom((z) => (z.scale >= 0.95 && z.scale <= 1.05 ? { scale: 1, x: 0, y: 0 } : z))
      }
    }

    node.addEventListener('touchstart', onStart, { passive: true, capture: true })
    node.addEventListener('touchmove', onMove, { passive: false, capture: true })
    node.addEventListener('touchend', onEnd, { capture: true })
    node.addEventListener('touchcancel', onEnd, { capture: true })
    return () => {
      node.removeEventListener('touchstart', onStart, true)
      node.removeEventListener('touchmove', onMove, true)
      node.removeEventListener('touchend', onEnd, true)
      node.removeEventListener('touchcancel', onEnd, true)
    }
  }, [pinchZoom])

  const windowStart =
    tailSeconds && Number.isFinite(duration) && duration > tailSeconds + 0.05
      ? duration - tailSeconds
      : 0
  const windowLen = Math.max(0.01, (Number.isFinite(duration) ? duration : 0) - windowStart)

  const seek = (t: number) => {
    const v = videoRef.current
    if (!v) return
    const lo = windowStart
    const hi = duration || 0
    const clamped = Math.min(Math.max(t, lo), hi)
    const oldTime = v.currentTime
    v.currentTime = clamped
    setTime(v.currentTime)
    // Notify parent so a linked video can follow.
    onScrubRef.current?.(oldTime, clamped)
  }

  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      void v.play()
      setPlaying(true)
    } else {
      v.pause()
      setPlaying(false)
    }
  }

  const publishAb = (a: number | null, b: number | null) => {
    setPointA(a)
    setPointB(b)
    onAbChange?.(a, b)
  }

  const markA = () => publishAb(videoRef.current?.currentTime ?? null, pointB)
  const markB = () => publishAb(pointA, videoRef.current?.currentTime ?? null)
  const clearAb = () => {
    setPointA(null)
    setPointB(null)
    onAbChange?.(null, null)
    if (persistUrl && clipLoops) clipLoops.selectPreset(persistUrl, null)
  }

  const applyPreset = (id: string) => {
    if (!persistUrl || !clipLoops) return
    const preset = presets.find((p) => p.id === id)
    if (!preset) return
    clipLoops.selectPreset(persistUrl, id)
    setPointA(preset.a)
    setPointB(preset.b)
    onAbChange?.(preset.a, preset.b)
    const v = videoRef.current
    if (v) {
      v.currentTime = preset.a
      setTime(preset.a)
    }
  }

  const saveLoop = () => {
    if (!persistUrl || !clipLoops) return
    if (pointA === null || pointB === null || !(pointB > pointA)) {
      setLoopNotice('Set A then B first, then save that section.')
      return
    }
    if (presets.length >= MAX_LOOP_PRESETS) {
      setLoopNotice(`This clip already has ${MAX_LOOP_PRESETS} saved loops. Delete one to add another.`)
      return
    }
    const saved = clipLoops.saveNewPreset(persistUrl, pointA, pointB)
    setLoopNotice(
      saved
        ? `Saved ${saved.name}. Tap a name to switch loops.`
        : `This clip already has ${MAX_LOOP_PRESETS} saved loops.`,
    )
  }

  const commitRename = () => {
    if (!persistUrl || !clipLoops || !renameId) return
    clipLoops.renamePreset(persistUrl, renameId, renameDraft)
    setRenameId(null)
  }

  const loopingAb = pointA !== null && pointB !== null && pointB > pointA

  const btn = fill || overlay
    ? 'rounded-md border border-white/30 bg-white/10 px-2.5 py-1.5 text-sm text-white hover:bg-white/18'
    : 'rounded-md border border-[var(--panel-border)] px-2.5 py-1 text-sm hover:bg-[#243040]'

  const abOn = (on: boolean) =>
    on
      ? fill || overlay
        ? 'rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-sm font-semibold text-[var(--on-accent)]'
        : 'rounded-md bg-[var(--accent-dim)] px-2.5 py-1 text-sm font-semibold text-white'
      : btn

  const speedBtn = (s: number) =>
    speed === s
      ? fill || overlay
        ? 'rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-black'
        : 'rounded-md bg-[var(--accent-dim)] px-2 py-1 text-xs font-semibold text-white'
      : fill || overlay
        ? 'rounded-md border border-white/30 px-2.5 py-1.5 text-xs text-white/80 hover:text-white'
        : 'rounded-md border border-[var(--panel-border)] px-2 py-1 text-xs text-[var(--muted)] hover:text-[var(--text)]'

  const transport = (
    <div
      className="pointer-events-auto relative z-[30]"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      <div id="tour-player-scrub">
      <input
        type="range"
        min={0}
        max={windowLen}
        step={0.01}
        value={Math.min(Math.max(0, time - windowStart), windowLen)}
        onChange={(e) => seek(windowStart + Number(e.target.value))}
        onPointerDown={(e) => {
          e.stopPropagation()
          const v = videoRef.current
          scrubBarWasPlayingRef.current = v ? !v.paused : false
          if (v && !v.paused) {
            v.pause()
            setPlaying(false)
          }
        }}
        onPointerUp={(e) => {
          e.stopPropagation()
          if (scrubBarWasPlayingRef.current) {
            const v = videoRef.current
            if (v) {
              void v.play()
              setPlaying(true)
            }
            scrubBarWasPlayingRef.current = false
          }
        }}
        className="w-full accent-[var(--accent)]"
        aria-label="Scrub video"
      />
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
        <button type="button" onClick={togglePlay} className={btn}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          className={btn}
          aria-label={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? '🔇' : '🔊'}
        </button>
        {allowAbLoop && (
          <>
            <div id="tour-player-ab" className="contents">
            <button
              type="button"
              onClick={markA}
              className={abOn(pointA !== null)}
              title="Loop start, set at the current time"
            >
              A{pointA !== null ? ` ${fmt(pointA)}` : ''}
            </button>
            <button
              type="button"
              onClick={markB}
              className={abOn(pointB !== null)}
              title="Loop end, set at the current time"
            >
              B{pointB !== null ? ` ${fmt(pointB)}` : ''}
            </button>
            </div>
            {(pointA !== null || pointB !== null) && (
              <button type="button" onClick={clearAb} className={btn}>
                Clear A/B
              </button>
            )}
            {persistUrl && (
              <button
                type="button"
                onClick={saveLoop}
                className={btn}
                title="Keep this A/B as another saved loop on this clip"
              >
                Save loop
              </button>
            )}
            {persistUrl && activeLoopId && loopingAb && (
              <button
                type="button"
                onClick={() => {
                  if (pointA === null || pointB === null || !(pointB > pointA)) return
                  clipLoops?.updateActive(persistUrl, pointA, pointB)
                  setLoopNotice('Updated the selected loop. Other saved loops are unchanged.')
                }}
                className={btn}
                title="Write the current A/B into the selected saved loop"
              >
                Update loop
              </button>
            )}
          </>
        )}
        <span className={`tabular-nums text-xs ${fill || overlay ? 'text-white/70' : 'text-[var(--muted)]'}`}>
          {fmt(Math.max(0, time - windowStart))}s / {fmt(windowLen)}s
          {loopingAb && !tailSeconds ? ` · loop ${fmt(pointA!)}–${fmt(pointB!)}` : ''}
        </span>
        <span id="tour-player-speed" className="ml-auto flex items-center gap-1">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              className={speedBtn(s)}
            >
              {s}x
            </button>
          ))}
        </span>
      </div>
      {persistUrl && allowAbLoop && presets.length > 0 && (
        <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className={`text-[10px] font-semibold uppercase tracking-wider ${fill ? 'text-white/50' : 'text-[var(--muted)]'}`}>
            Saved loops
          </span>
          {orderedPresets.map((p) =>
            renameId === p.id ? (
              <input
                key={p.id}
                value={renameDraft}
                autoFocus
                onChange={(e) => setRenameDraft(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename()
                  if (e.key === 'Escape') setRenameId(null)
                }}
                className={`w-28 rounded-md px-1.5 py-0.5 text-xs ${
                  fill
                    ? 'border border-white/30 bg-white/10 text-white'
                    : 'border border-[var(--panel-border)] bg-[#0d1218]'
                }`}
                aria-label="Rename loop"
              />
            ) : (
              <span
                key={p.id}
                className={`inline-flex shrink-0 items-center overflow-hidden rounded-md ${
                  activeLoopId === p.id
                    ? fill
                      ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'bg-[var(--accent-dim)] text-white'
                    : fill
                      ? 'border border-white/30 text-white/80'
                      : 'border border-[var(--panel-border)] text-[var(--muted)]'
                }`}
              >
                {persistUrl && favorites && (
                  <FavoriteStar
                    compact
                    fill={fill && activeLoopId !== p.id}
                    on={favorites.isLoopFavorite(persistUrl, p.id)}
                    onClick={() => favorites.toggleLoopFavorite(persistUrl, p.id)}
                    className={activeLoopId === p.id ? 'text-[var(--on-accent)]' : ''}
                    label={
                      favorites.isLoopFavorite(persistUrl, p.id)
                        ? `Unfavorite loop ${p.name}`
                        : `Favorite loop ${p.name}`
                    }
                  />
                )}
                <button
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-2 py-0.5 text-xs ${
                    activeLoopId === p.id
                      ? 'font-semibold'
                      : fill
                        ? 'hover:text-white'
                        : 'hover:text-[var(--text)]'
                  }`}
                  title={`${fmt(p.a)}s–${fmt(p.b)}s`}
                >
                  {p.name}
                </button>
              </span>
            ),
          )}
          {activeLoopId && persistUrl && (
            <>
              <button
                type="button"
                onClick={() => {
                  const p = presets.find((x) => x.id === activeLoopId)
                  if (!p) return
                  setRenameId(p.id)
                  setRenameDraft(p.name)
                }}
                className={`text-[11px] ${fill ? 'text-white/50 hover:text-white' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}
              >
                Rename
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = presets.find((p) => p.id !== activeLoopId)
                  if (persistUrl && activeLoopId) {
                    favorites?.unfavoriteLoop(persistUrl, activeLoopId)
                    clipLoops?.removePreset(persistUrl, activeLoopId)
                  }
                  if (next) {
                    setPointA(next.a)
                    setPointB(next.b)
                    onAbChange?.(next.a, next.b)
                  } else {
                    setPointA(null)
                    setPointB(null)
                    onAbChange?.(null, null)
                  }
                }}
                className={`text-[11px] ${fill ? 'text-white/50 hover:text-white' : 'text-[var(--muted)] hover:text-[var(--bad)]'}`}
                title="Delete the selected saved loop. Other loops stay."
              >
                Delete loop
              </button>
            </>
          )}
        </div>
      )}
      {loopNotice && (
        <p className={`mt-1 text-[11px] ${fill ? 'text-white/70' : 'text-[var(--muted)]'}`}>{loopNotice}</p>
      )}
    </div>
  )

  return (
    <div className={`flex min-h-0 flex-col ${fill ? 'h-full gap-0' : overlay ? 'gap-0' : 'gap-2'}`}>
      <div
        ref={frameRef}
        onPointerDown={onTapDown}
        onPointerMove={onGestureMove}
        onPointerUp={onTapUp}
        onPointerCancel={onGestureCancel}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative min-h-0 overflow-hidden bg-black select-none [-webkit-touch-callout:none] [-webkit-user-select:none] ${bare ? '[touch-action:pan-x_pan-y]' : onSwipeVertical ? '[touch-action:none]' : '[touch-action:pan-y]'} ${
          fill ? 'h-full w-full flex-1' : overlay ? 'rounded-lg' : 'rounded-lg border border-[var(--panel-border)]'
        }`}
      >
        <video
          ref={videoRef}
          src={src}
          loop={loop && !loopingAb}
          muted={muted}
          playsInline
          autoPlay={autoPlay}
          preload="auto"
          onLoadedMetadata={onLoadedMetadata}
          onDurationChange={onDurationChange}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => onError?.()}
          style={
            pinchZoom
              ? {
                  transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})${
                    mirror ? ' scaleX(-1)' : ''
                  }`,
                  transformOrigin: 'center center',
                }
              : undefined
          }
          className={`${
            fill
              ? `absolute inset-0 block h-full w-full ${(smartFit ? autoFit : objectFit) === 'contain' ? 'object-contain' : 'object-cover'}`
              : overlay
                ? `block min-h-[16rem] max-h-[min(70vh,36rem)] w-full ${objectFit === 'contain' ? 'object-contain' : 'object-cover'}`
                : 'max-h-[420px] w-full object-contain'
          } ${pinchZoom ? '' : mirror ? 'scale-x-[-1]' : ''}`}
        />
        {showStillOverlay && !fill && <DraggableStillOverlay />}
        {markup && !bare && !zoomed && (
          <VideoMarkOverlay
            videoRef={videoRef}
            mirror={mirror}
            pinchPassthrough={pinchZoom}
            hud
            flipActive={flipActive}
            onFlip={onFlip}
            toolsHidden={tapTogglesChrome && !chromeOpen}
            surfaceDisabled={tapTogglesChrome && !chromeOpen}
            hudOffsetClass={
              tapTogglesChrome
                ? 'left-1.5 top-[6.75rem]'
                : replayChrome
                  ? 'left-1.5 top-14'
                  : 'left-1.5 top-2'
            }
            swipeSafe={markupSwipeSafe}
          />
        )}
        {credit && !bare && (
          creditHref ? (
            <a
              href={creditHref}
              target="_blank"
              rel="noreferrer"
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto absolute bottom-2 left-2 z-20 max-w-[80%] truncate rounded-md bg-black/70 px-2 py-1 text-[11px] font-semibold text-white no-underline shadow-sm"
              title={`Originally posted by @${credit.replace(/^@/, '')}`}
            >
              @{credit.replace(/^@/, '')}
            </a>
          ) : (
            <span
              className="pointer-events-none absolute bottom-2 left-2 z-20 max-w-[80%] truncate rounded-md bg-black/70 px-2 py-1 text-[11px] font-semibold text-white shadow-sm"
              title={`Originally posted by @${credit.replace(/^@/, '')}`}
            >
              @{credit.replace(/^@/, '')}
            </span>
          )
        )}
        {replayChrome && onBack && onSavePhotos ? (
          <ReplayLastOverlay
            src={src}
            duration={duration}
            windowStart={windowStart}
            windowLen={windowLen}
            time={time}
            playing={playing}
            speed={speed}
            pointA={pointA}
            pointB={pointB}
            chromeOpen={chromeOpen}
            saving={savingPhotos}
            onSeek={seek}
            onTogglePlay={togglePlay}
            onMarkA={markA}
            onMarkB={markB}
            onClearAb={clearAb}
            onSpeed={setSpeed}
            onBack={onBack}
            onSave={onSavePhotos}
            onSaveInApp={onSaveInApp}
            onToggleChrome={toggleChrome}
            onMinimize={onMinimize}
            libraryBusy={libraryBusy}
            libraryNotice={libraryNotice}
            libraryError={libraryError}
            onUseAsReference={onUseAsReference}
            onSaveToDrill={onSaveToDrill}
            onSaveToCollection={onSaveToCollection}
          />
        ) : (
          <>
            {!bare && overlay && chromeOpen && (
              <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-[40] bg-gradient-to-t from-black/90 via-black/75 to-transparent px-2 pb-2 pt-8 text-white">
                {overlayActions ? <div className="mb-2 flex flex-wrap gap-1.5">{overlayActions}</div> : null}
                {transport}
              </div>
            )}
            {!bare && overlay && !chromeOpen && overlayActions ? (
              <div className="pointer-events-auto absolute bottom-2 left-2 z-[35] flex flex-wrap gap-1.5">
                {overlayActions}
              </div>
            ) : null}
            {!bare && overlay && (!tapTogglesChrome || chromeOpen) && (
              <div className="pointer-events-auto absolute right-2 top-2 z-[35] flex flex-col items-center gap-3">
                {hudCorner}
                {!tapTogglesChrome && (
                  <HudCircle
                    label={chromeOpen ? 'Hide' : 'Show'}
                    onClick={toggleChrome}
                  >
                    {chromeOpen ? <IconHide /> : <IconShow />}
                  </HudCircle>
                )}
              </div>
            )}
          </>
        )}
        {pictureChrome ? (
          <div className="pointer-events-none absolute inset-0 z-[55]">{pictureChrome}</div>
        ) : null}
      </div>

      {!bare && !overlay && (
        <div className={fill ? 'shrink-0 bg-black px-2 py-1.5 text-white' : ''}>
          {transport}
        </div>
      )}

      {!fill && !compact && !overlay && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
            Loop
          </label>
        </div>
      )}
    </div>
  )
}
