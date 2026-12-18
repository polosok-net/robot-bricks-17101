// The block editor: a pannable, zoomable canvas of strips, a block tray, value pop-ups and
// Play / Stop, as cards on the Workshop table. Embeddable: a journey activity passes a restricted
// palette and its own toolbar content, and highlights elements through their data-tour attributes.
import {
  useComputed,
  useSignal,
  useSignalEffect,
  type ReadonlySignal,
  type Signal,
} from '@preact/signals'
import type { ComponentChildren, RefObject } from 'preact'
import { memo } from 'preact/compat'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { unlockAudio } from '../../audio/player'
import { t } from '../../i18n'
import { allBlockDefs, getBlockDef, type Category } from '../../program/blocks'
import { Runtime } from '../../program/runtime'
import { CounterView, PlayControlView } from './PlayControlView'
import type { Block, Params, Program, Strip } from '../../program/types'
import { hub, isSimRequested, simHub } from '../../state'
import { CloseIcon, LinkIcon, PlayIcon, StopIcon, TrashIcon } from '../icons'
import { Button } from '../kit'
import { BlockFace, blockAria, BadgeContent, mainParam } from './BlockView'
import { BlockGlyph, blockLabel, CategoryGlyph } from './blockIcons'
import { createEditorEnv } from './env'
import {
  BADGE_H,
  blockWidth,
  EMPTY_BODY,
  findDropTarget,
  layoutStrip,
  LOOP_L,
  LOOP_PAD,
  nextStripPosition,
  programBounds,
  TILE,
  withGap,
  type Box,
} from './layout'
import {
  addStrip,
  blocksLeft,
  changeStrip,
  cloneWithFreshIds,
  createBlock,
  deleteStrip,
  findBlock,
  fitsLimits,
  insertBlock,
  isTriggerType,
  moveStrip,
  raiseStrip,
  removeBlock,
  stepBlock,
  updateParams,
  type Found,
  type Limits,
  type Slot,
} from './model'
import { FullscreenButton } from '../FullscreenButton'
import { goConnect } from '../nav'
import { COMPACT_QUERY, useMedia } from '../media'
import { portraitBlocked } from '../orientation'
import { loadRecordings } from '../recording'
import { EditHistory } from './history'
import { HubLost } from './HubLost'
import { ParamPopup, type Anchor, type Moves } from './ParamPopup'
import './editor.css'

export interface EditorProps {
  /** The program being edited. The editor writes every change back to it. */
  program: Signal<Program>
  /** Block types offered in the tray (default: every registered block). */
  palette?: readonly string[]
  /**
   * How many blocks of a type may be on the canvas (premade blocks count too). A spent tray
   * block greys out until one is deleted. Absent: no limits (free play).
   */
  limits?: Limits
  /** Show every tray block in one row without category tabs (small activity palettes). */
  flatPalette?: boolean
  /** Content at the top left (for example a program menu or a back button). */
  toolbarStart?: ComponentChildren
  /** After Play and Stop: the last buttons of the stack on a phone. */
  toolbarEnd?: ComponentChildren
  onRun?: () => void
  /** Called after every edit made in the editor, an undo included. */
  onEdit?: (p: Program) => void
  /** The steps that can be undone. Whoever shows the Undo button passes it. */
  history: EditHistory
  /** A runtime to use; by default the editor makes its own. It stops when the editor closes. */
  runtime?: Runtime
  /** Tells when "connect the hub" shows (Play without a hub) and when it goes. */
  onNoHub?: (shown: boolean) => void
  /** Tells when something opens over the blocks (a value pop-up, the lost hub) and closes. */
  onPopup?: (open: boolean) => void
  /**
   * At the left of the canvas while it is open. The canvas only moves its left edge: the zoom and
   * the place of the blocks on it stay as they are.
   */
  aside?: ComponentChildren
  /** A menu over the canvas and the tray. Stop stays free. */
  overlay?: ComponentChildren
}

const CATEGORY_ORDER: Category[] = ['trigger', 'motor', 'light', 'sound', 'control', 'model']
const MIN_ZOOM = 0.4
const MAX_ZOOM = 2
const DRAG_START_PX = 8
const TOP_SPACE = 30
const SIDE_SPACE = 32
/** On a phone, Back and the stack of Play and Stop stand on the canvas. */
const BACK_SPACE = 76
const STACK_SPACE = 84
/** "Show all" never zooms out further than this: an 80 px tile stays 56 px, the touch target. */
const MIN_FIT_ZOOM = 0.7

interface View {
  x: number
  y: number
  z: number
}

interface DragView {
  source: 'palette' | 'block'
  block: Block
  /** The program without the dragged block (for a block from a strip). */
  base: Program | null
  width: number
  target: Slot | null
  overTrash: boolean
}

interface Gesture {
  pointerId: number
  kind: 'block' | 'strip' | 'palette' | 'pan' | 'trayScroll'
  startX: number
  startY: number
  lastX: number
  lastY: number
  started: boolean
  id: string
  /** Where on the block it was grabbed, in canvas units. */
  grab: { x: number; y: number }
  stripStart?: { x: number; y: number }
  stripEl?: HTMLElement | null
}

/** The ids of these blocks and everything inside them. */
const blockIds = (blocks: readonly Block[]): string[] =>
  blocks.flatMap((b) => [b.id, ...blockIds(b.children ?? [])])

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** One press of an arrow key moves a strip by a square of the grid. */
const STRIP_STEP = 40
const ARROWS: Record<string, readonly [x: -1 | 0 | 1, y: -1 | 0 | 1]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export function Editor(props: EditorProps) {
  const { program, history } = props
  history.onEdit = props.onEdit
  const compact = useMedia(COMPACT_QUERY)
  const defaultZoom = compact ? 0.75 : 1

  const runtime = useMemo(
    () => props.runtime ?? new Runtime(hub, createEditorEnv()),
    [props.runtime],
  )
  useEffect(() => () => void runtime.stop(), [runtime])
  useEffect(() => void loadRecordings(), []) // for their pictures on the blocks

  const leftSpace = compact ? BACK_SPACE : SIDE_SPACE
  const rightSpace = compact ? STACK_SPACE : SIDE_SPACE
  const view = useSignal<View>({ x: 40, y: TOP_SPACE, z: defaultZoom })
  const drag = useSignal<DragView | null>(null)
  const stripDragTrash = useSignal(false)
  const draggingStrip = useSignal(false)
  const popup = useSignal<{ id: string } | null>(null)
  const toast = useSignal<Toast | null>(null)
  const ready = useSignal(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<HTMLDivElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  const trayRef = useRef<HTMLDivElement>(null)
  /** Where pop-ups may be: over the canvas and the tray only. */
  const popsRef = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; mx: number; my: number; v: View } | null>(null)

  const types = useMemo(() => {
    const all = allBlockDefs().map((d) => d.type)
    return props.palette ? props.palette.filter((x) => getBlockDef(x)) : all
  }, [props.palette, allBlockDefs().length])

  /** True when these blocks can still be added without going over a limit. */
  const fits = (adding: readonly Block[], base = program.value) =>
    !props.limits || fitsLimits(base, props.limits, adding)

  /** One step back with Undo. Edits of one `group` in one go make one step. */
  const edit = (next: Program, group?: string) => history.edit(next, group)

  // --- view ----------------------------------------------------------------

  useSignalEffect(() => {
    const v = view.value
    const w = worldRef.current
    const c = canvasRef.current
    if (w) w.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`
    if (c) {
      const cell = 40 * v.z
      c.style.backgroundSize = `${cell * 5}px ${cell * 5}px, ${cell * 5}px ${cell * 5}px, ${cell}px ${cell}px, ${cell}px ${cell}px`
      c.style.backgroundPosition = `${v.x}px ${v.y}px`
    }
  })

  const canvasSize = () => {
    const r = canvasRef.current?.getBoundingClientRect()
    return { w: r?.width ?? 800, h: r?.height ?? 600, left: r?.left ?? 0, top: r?.top ?? 0 }
  }

  const fit = (centre: boolean) => {
    const b = programBounds(program.value)
    const { w, h } = canvasSize()
    const availW = w - leftSpace - rightSpace
    const availH = h - TOP_SPACE - 16
    if (!b) {
      view.value = { x: leftSpace + 8, y: TOP_SPACE, z: defaultZoom }
      return
    }
    const bw = b.x1 - b.x0
    const bh = b.y1 - b.y0
    const z = clamp(Math.min(defaultZoom, availW / bw, availH / bh), MIN_FIT_ZOOM, MAX_ZOOM)
    const x =
      bw * z < availW && centre
        ? leftSpace + (availW - bw * z) / 2 - b.x0 * z
        : leftSpace - b.x0 * z
    const y = TOP_SPACE - b.y0 * z + (centre ? Math.max(0, (availH - bh * z) / 3) : 0)
    view.value = { x, y, z }
  }

  useEffect(() => {
    fit(false)
    const id = requestAnimationFrame(() => (ready.value = true))
    return () => cancelAnimationFrame(id)
  }, [compact])

  const zoomAt = (z: number, sx: number, sy: number, from = view.value) => {
    const nz = clamp(z, MIN_ZOOM, MAX_ZOOM)
    view.value = {
      z: nz,
      x: sx - ((sx - from.x) * nz) / from.z,
      y: sy - ((sy - from.y) * nz) / from.z,
    }
  }
  const zoomBy = (f: number) => {
    const { w, h } = canvasSize()
    zoomAt(view.value.z * f, w / 2, h / 2)
  }

  // Wheel: pan, or zoom with ctrl/cmd (and trackpad pinch, which arrives as ctrl+wheel).
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = c.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) {
        zoomAt(view.value.z * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top)
      } else {
        const v = view.value
        view.value = { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }
      }
    }
    c.addEventListener('wheel', onWheel, { passive: false })
    return () => c.removeEventListener('wheel', onWheel)
  }, [])

  const toWorld = (cx: number, cy: number) => {
    const { left, top } = canvasSize()
    const v = view.value
    return { x: (cx - left - v.x) / v.z, y: (cy - top - v.y) / v.z }
  }

  // --- running -------------------------------------------------------------

  /** Play was pressed without a hub. */
  const noHub = useSignal(false)
  /** The hub went away while the editor was open. It stays until a hub is back, or closed. */
  const lost = useSignal(false)
  const hadHub = useRef(false)
  useSignalEffect(() => {
    const s = hub.status.value
    if (s === 'connected') {
      hadHub.current = true
      noHub.value = false
      lost.value = false
    } else if (s === 'lost' && hadHub.current) lost.value = true
  })
  useSignalEffect(() => props.onNoHub?.(noHub.value))

  const play = (only?: Strip) => {
    void unlockAudio().catch(() => undefined)
    if (hub.status.value !== 'connected') {
      if (hadHub.current) lost.value = true
      else noHub.value = true
      return
    }
    const p = program.value
    // A tap on one start block leaves the other strips running.
    if (only) runtime.startStrip(p, only.id)
    else runtime.start(p)
    props.onRun?.()
  }
  const stop = () => void runtime.stop()

  // Edits reach a running program at once (the runtime decides what has to stop).
  useSignalEffect(() => runtime.update(program.value))

  // The "turn your phone sideways" cover hides the editor, so the program stops, as it does
  // when the page is hidden or the editor is left.
  useSignalEffect(() => {
    if (portraitBlocked.value && runtime.running.peek()) stop()
  })

  useSignalEffect(() => {
    const e = runtime.error.value
    if (e) toast.value = { text: e, onClose: () => (runtime.error.value = null) }
  })

  // --- dragging ------------------------------------------------------------

  const display = useComputed(() => {
    const p = program.value
    const d = drag.value
    if (!d) return p
    const base = d.base ?? p
    return d.target && !d.overTrash ? withGap(base, d.target, d.width) : base
  })

  const trayCanScroll = () => {
    const items = trayRef.current?.querySelector('.tray-items')
    return !!items && items.scrollWidth > items.clientWidth + 1
  }

  const overTray = (cx: number, cy: number) => {
    const r = trayRef.current?.getBoundingClientRect()
    return !!r && cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom
  }

  /**
   * Where something lands. A drop on the help panel or the header stays at the nearest edge of
   * the canvas, where the child can see it.
   */
  const toCanvas = (cx: number, cy: number) => {
    const { w, h, left, top } = canvasSize()
    return toWorld(clamp(cx, left, left + w), clamp(cy, top, top + h))
  }

  const placeGhost = (cx: number, cy: number, g: Gesture) => {
    const el = ghostRef.current
    const root = rootRef.current
    if (!el || !root) return
    const r = root.getBoundingClientRect()
    const z = view.value.z
    el.style.transform = `translate(${cx - r.left - g.grab.x * z}px, ${cy - r.top - g.grab.y * z}px) scale(${z})`
  }

  const startDrag = (g: Gesture) => {
    g.started = true
    popup.value = null
    if (g.kind !== 'palette') {
      const strip = program.value.strips.find((x) => x.id === g.id)
      const one = findBlock(program.value, g.id)?.block
      runtime.interruptBlocks(blockIds(strip ? strip.blocks : one ? [one] : []))
    }
    // From here to the drop is one step.
    if (g.kind === 'strip') {
      history.hold(raiseStrip(program.value, g.id))
      g.stripEl = worldRef.current?.querySelector<HTMLElement>(`[data-strip-id="${g.id}"]`)
      g.stripEl?.classList.add('lifted')
      draggingStrip.value = true
      return
    }
    history.hold(program.value)
    let block: Block
    let base: Program | null = null
    if (g.kind === 'palette') {
      block = createBlock(g.id)
    } else {
      const removed = removeBlock(program.value, g.id)
      if (!removed.block) return
      block = removed.block
      base = removed.program
    }
    drag.value = {
      source: g.kind === 'palette' ? 'palette' : 'block',
      block,
      base,
      width: blockWidth(block),
      target: null,
      overTrash: false,
    }
  }

  const updateDrag = (cx: number, cy: number, g: Gesture) => {
    if (g.kind === 'strip') {
      const p = toWorld(cx, cy)
      const x = p.x - g.grab.x
      const y = p.y - g.grab.y
      if (g.stripEl) g.stripEl.style.transform = `translate(${x}px, ${y}px)`
      const trash = overTray(cx, cy)
      if (trash !== stripDragTrash.value) stripDragTrash.value = trash
      g.stripEl?.classList.toggle('to-trash', trash)
      return
    }
    const d = drag.value
    if (!d) return
    placeGhost(cx, cy, g)
    const trash = overTray(cx, cy)
    const p = toWorld(cx, cy)
    const probe = { x: p.x - g.grab.x + Math.min(d.width, TILE) / 2, y: p.y - g.grab.y + TILE / 2 }
    let target: Slot | null = null
    if (!trash && !isTriggerType(d.block.type)) {
      target = findDropTarget(d.base ?? program.value, probe)
    }
    if (trash !== d.overTrash || !sameSlot(target, d.target)) {
      drag.value = { ...d, target, overTrash: trash }
    }
  }

  const endDrag = (cx: number, cy: number, g: Gesture, cancelled: boolean) => {
    if (g.kind === 'strip') {
      g.stripEl?.classList.remove('lifted', 'to-trash')
      draggingStrip.value = false
      stripDragTrash.value = false
      if (cancelled) {
        if (g.stripEl && g.stripStart)
          g.stripEl.style.transform = `translate(${g.stripStart.x}px, ${g.stripStart.y}px)`
        history.release()
        return
      }
      if (overTray(cx, cy)) {
        edit(deleteStrip(program.value, g.id))
        return
      }
      const p = toCanvas(cx, cy)
      edit(moveStrip(program.value, g.id, p.x - g.grab.x, p.y - g.grab.y))
      return
    }
    const d = drag.value
    drag.value = null
    const next = d && !cancelled ? dropped(d, cx, cy, g) : null
    if (next) edit(next)
    else history.release()
  }

  /** The program after this drop, or null when it changes nothing. */
  const dropped = (d: DragView, cx: number, cy: number, g: Gesture): Program | null => {
    if (d.overTrash) return d.base
    const base = d.base ?? program.value
    // A tray block never goes over its limit (the tray stops the drag; this is a last guard).
    if (d.source === 'palette' && !fits([d.block], base)) return null
    if (isTriggerType(d.block.type)) {
      const p = toCanvas(cx, cy)
      return addStrip(base, p.x - g.grab.x, p.y - g.grab.y, d.block)
    }
    // No target: a block from the tray vanishes, a block from a strip snaps back.
    return d.target && insertBlock(base, d.target, d.block)
  }

  // --- pointer handling (one handler for canvas, blocks and tray) ----------

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (popup.value) return
    const target = e.target as Element
    const src = target.closest<HTMLElement>('[data-drag]')
    const inCanvas = !!target.closest('.ed-canvas')
    const root = rootRef.current
    if (!root) return

    if (!src) {
      if (!inCanvas) return
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      root.setPointerCapture(e.pointerId)
      if (pointers.current.size === 2) {
        if (gesture.current?.started && gesture.current.kind !== 'pan') return
        gesture.current = null
        const [a, b] = [...pointers.current.values()] as [
          { x: number; y: number },
          { x: number; y: number },
        ]
        const { left, top } = canvasSize()
        pinch.current = {
          dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
          mx: (a.x + b.x) / 2 - left,
          my: (a.y + b.y) / 2 - top,
          v: view.value,
        }
        return
      }
      if (gesture.current) return
      gesture.current = {
        pointerId: e.pointerId,
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        started: false,
        id: '',
        grab: { x: 0, y: 0 },
      }
      return
    }

    if (gesture.current) return
    const kind = src.dataset.drag as Gesture['kind']
    const id =
      (kind === 'palette'
        ? src.dataset.type
        : kind === 'strip'
          ? src.dataset.stripId
          : src.dataset.blockId) ?? ''
    if (!id) return
    // A spent tray block (its limit is reached) cannot be picked up.
    if (kind === 'palette' && !fits([createBlock(id)])) return
    let grab = { x: TILE / 2, y: TILE / 2 }
    let stripStart: Gesture['stripStart']
    const p = toWorld(e.clientX, e.clientY)
    if (kind === 'block') {
      const hit = findBlock(program.value, id)
      const box = hit && layoutStrip(hit.strip).boxes.find((b) => b.id === id)
      if (hit && box) grab = { x: p.x - hit.strip.x - box.x, y: p.y - hit.strip.y - box.y }
    } else if (kind === 'strip') {
      const s = program.value.strips.find((x) => x.id === id)
      if (s) {
        grab = { x: p.x - s.x, y: p.y - s.y }
        stripStart = { x: s.x, y: s.y }
      }
    } else {
      const w = blockWidth(createBlock(id))
      grab = { x: Math.min(w, TILE) / 2, y: TILE / 2 }
    }
    root.setPointerCapture(e.pointerId)
    gesture.current = {
      pointerId: e.pointerId,
      kind,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      started: false,
      id,
      grab,
      stripStart,
    }
  }

  const onPointerMove = (e: PointerEvent) => {
    if (pointers.current.has(e.pointerId))
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pz = pinch.current
    if (pz && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()] as [
        { x: number; y: number },
        { x: number; y: number },
      ]
      const { left, top } = canvasSize()
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const mx = (a.x + b.x) / 2 - left
      const my = (a.y + b.y) / 2 - top
      const z = clamp(pz.v.z * (dist / pz.dist), MIN_ZOOM, MAX_ZOOM)
      // Zoom about the starting midpoint, then follow the midpoint (two-finger pan).
      view.value = {
        z,
        x: mx - ((pz.mx - pz.v.x) * z) / pz.v.z,
        y: my - ((pz.my - pz.v.y) * z) / pz.v.z,
      }
      return
    }
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    if (!g.started) {
      const dx = e.clientX - g.startX
      const dy = e.clientY - g.startY
      if (Math.hypot(dx, dy) < DRAG_START_PX) return
      // A sideways swipe on a tray block scrolls the tray; any other direction lifts the block.
      // A sideways finger swipe on a tray block scrolls the tray (when it can scroll).
      if (
        g.kind === 'palette' &&
        e.pointerType === 'touch' &&
        Math.abs(dx) > Math.abs(dy) * 1.5 &&
        trayCanScroll()
      )
        g.kind = 'trayScroll'
      if (g.kind === 'pan' || g.kind === 'trayScroll') g.started = true
      else startDrag(g)
    }
    if (g.kind === 'pan') {
      const v = view.value
      view.value = { ...v, x: v.x + e.clientX - g.lastX, y: v.y + e.clientY - g.lastY }
    } else if (g.kind === 'trayScroll') {
      const items = trayRef.current?.querySelector('.tray-items')
      if (items) items.scrollLeft -= e.clientX - g.lastX
      // Moving up out of the tray lifts the block after all.
      const top = trayRef.current?.getBoundingClientRect().top ?? 0
      if (e.clientY < top - 12) {
        g.kind = 'palette'
        startDrag(g)
        updateDrag(e.clientX, e.clientY, g)
      }
    } else {
      updateDrag(e.clientX, e.clientY, g)
    }
    g.lastX = e.clientX
    g.lastY = e.clientY
  }

  const finish = (e: PointerEvent, cancelled: boolean) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    if (g.started) {
      if (g.kind !== 'pan' && g.kind !== 'trayScroll') endDrag(e.clientX, e.clientY, g, cancelled)
      return
    }
    if (cancelled) return
    // A tap.
    if (g.kind === 'block') openPopup(g.id)
    else if (g.kind === 'strip') tapPill(g.id)
    else if (g.kind === 'palette') addFromTray(g.id)
  }

  const tapPill = (stripId: string) => {
    const s = program.value.strips.find((x) => x.id === stripId)
    const trig = s?.blocks[0]
    if (!s || !trig) return
    if (trig.type === 'start') play(s)
    else openPopup(trig.id)
  }

  /** Tap or Enter on a tray block: append it to the last strip (or start a strip). */
  const addFromTray = (type: string) => {
    const p = program.value
    const block = createBlock(type)
    const needsStart = !isTriggerType(type) && p.strips.length === 0
    if (!fits(needsStart ? [createBlock('start'), block] : [block])) return
    if (isTriggerType(type) || p.strips.length === 0) {
      const at = nextStripPosition(p)
      if (isTriggerType(type)) edit(addStrip(p, at.x, at.y, block))
      else {
        const withStart = addStrip(p, at.x, at.y, createBlock('start'))
        const s = withStart.strips[withStart.strips.length - 1]!
        edit(insertBlock(withStart, { stripId: s.id, parentId: null, index: 1 }, block))
      }
      return
    }
    const s = p.strips[p.strips.length - 1]!
    edit(insertBlock(p, { stripId: s.id, parentId: null, index: s.blocks.length }, block))
  }

  // --- pop-up --------------------------------------------------------------

  const openPopup = (id: string) => (popup.value = { id })
  /** The block to give the focus to once the program is drawn again. */
  const focusNext = useRef<string | null>(null)
  const closePopup = () => {
    focusNext.current = popup.value?.id ?? null
    popup.value = null
  }
  useLayoutEffect(() => {
    const id = focusNext.current
    if (!id) return
    focusNext.current = null
    rootRef.current
      ?.querySelector<HTMLElement>(`.ed-world [data-block-id="${id}"]`)
      ?.focus({ preventScroll: true })
  })
  useSignalEffect(() => props.onPopup?.(popup.value !== null || lost.value))

  /** Deletes a block; the one before it gets the focus. */
  const remove = (id: string) => {
    const hit = findBlock(program.value, id)
    popup.value = null
    focusNext.current = hit ? ((hit.list[hit.index - 1] ?? hit.parent)?.id ?? null) : null
    edit(removeBlock(program.value, id).program)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const el = (e.target as Element).closest<HTMLElement>('.ed-world [data-block-id]')
    if (!el || popup.value || history.dragging) return
    const id = el.dataset.blockId ?? ''
    const stripId = el.dataset.drag === 'strip' ? el.dataset.stripId : undefined
    const arrow = ARROWS[e.key]
    if (e.key === 'Enter' || e.key === ' ') {
      if (stripId) tapPill(stripId)
      else openPopup(id)
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      remove(id)
    } else if (arrow) {
      // A start block takes its whole strip along. Another block goes one place along its strip
      // (into and out of loops), or to the strip above or below.
      const p = program.value
      const s = stripId && p.strips.find((x) => x.id === stripId)
      const [x, y] = arrow
      focusNext.current = id
      edit(
        s
          ? moveStrip(p, s.id, s.x + x * STRIP_STEP, s.y + y * STRIP_STEP)
          : x
            ? stepBlock(p, id, x)
            : y
              ? changeStrip(p, id, y)
              : p,
        `move:${id}`,
      )
    } else return
    e.preventDefault()
  }

  const [rootSize, setRootSize] = useState({ w: 800, h: 600 })
  useEffect(() => {
    const el = popsRef.current ?? rootRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setRootSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const pop = popup.value
  const popHit = pop ? findBlock(program.value, pop.id) : null
  const popGone = !!pop && !popHit
  useLayoutEffect(() => {
    if (popGone) popup.value = null
  }, [popGone])

  const ctx = useMemo<StripCtx>(
    () => ({ active: runtime.activeBlockIds, activeStrips: runtime.activeStrips, popup }),
    [runtime],
  )

  const left = props.limits ? blocksLeft(program.value, props.limits) : null
  const d = drag.value
  const running = runtime.running.value
  const empty = program.value.strips.length === 0 && !d

  /** Where the block is on the canvas, which the pop-ups' own box lies over exactly. */
  const anchorOf = (hit: Found): Anchor | null => {
    const box = layoutStrip(hit.strip).boxes.find((b) => b.id === hit.block.id)
    if (!box) return null
    const v = view.value
    const edge = canvasRef.current?.clientLeft ?? 0
    return {
      x: edge + v.x + (hit.strip.x + box.x) * v.z,
      y: edge + v.y + (hit.strip.y + box.y) * v.z,
      w: box.w * v.z,
      h: box.h * v.z,
    }
  }

  /** The ways this block can go, for the buttons that move it without dragging. */
  const movesOf = (hit: Found): Moves | undefined => {
    if (isTriggerType(hit.block.type)) return undefined
    const p = program.value
    const { id } = hit.block
    const way = (next: Program) => (next === p ? undefined : () => edit(next))
    return {
      left: way(stepBlock(p, id, -1)),
      right: way(stepBlock(p, id, 1)),
      up: way(changeStrip(p, id, -1)),
      down: way(changeStrip(p, id, 1)),
    }
  }

  const popupView = pop && popHit && (
    <ParamPopup
      key={pop.id}
      block={popHit.block}
      anchor={anchorOf(popHit)}
      bounds={rootSize}
      sheet={compact}
      moves={movesOf(popHit)}
      onChange={(params: Params) =>
        edit(updateParams(program.value, pop.id, params), `${pop.id}:${Object.keys(params).join()}`)
      }
      onDelete={() => remove(pop.id)}
      onDuplicate={
        isTriggerType(popHit.block.type) || !fits([popHit.block])
          ? undefined
          : () => {
              const copy = cloneWithFreshIds(popHit.block)
              const slot = {
                stripId: popHit.strip.id,
                parentId: popHit.parent?.id ?? null,
                index: popHit.index + 1,
              }
              popup.value = null
              focusNext.current = copy.id
              edit(insertBlock(program.value, slot, copy))
            }
      }
      onClose={closePopup}
    />
  )

  return (
    <div
      ref={rootRef}
      class={`ed ${props.aside ? 'with-aside' : ''} ${compact ? 'compact' : ''} ${props.flatPalette ? 'flat-tray' : ''} ${ready.value ? 'ready' : ''} ${d || draggingStrip.value ? 'dragging' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => finish(e, false)}
      onPointerCancel={(e) => finish(e, true)}
      onKeyDown={onKeyDown}
      // Each of these starts something new: what changes now is a step of its own.
      onPointerDownCapture={() => history.seal()}
      onClickCapture={() => history.seal()}
      onKeyDownCapture={(e) => !e.repeat && history.seal()}
    >
      <div ref={canvasRef} class="ed-canvas" role="application" aria-label={t('editor.canvas')}>
        <div ref={worldRef} class="ed-world">
          {display.value.strips.map((s) => (
            <StripView key={s.id} strip={s} ctx={ctx} />
          ))}
        </div>
        {empty && (
          <div class="ed-empty" aria-live="polite">
            <span>{t('editor.emptyHint')}</span>
            <svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true">
              <path
                d="M12 4v15M6 13l6 6 6-6"
                fill="none"
                stroke="currentColor"
                stroke-width="2.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        )}
      </div>

      {props.aside && <div class="ed-aside">{props.aside}</div>}

      <div class="ed-top">
        <div class="ed-top-start">{props.toolbarStart}</div>
        <div class="ed-top-end">
          <button
            class="ed-stop"
            data-tour="stop"
            aria-label={t('editor.stop')}
            title={t('editor.stop')}
            disabled={!running}
            onClick={stop}
          >
            <StopIcon />
          </button>
          <button
            class={`ed-play ${running ? 'on' : ''}`}
            data-tour="play"
            aria-label={t('editor.play')}
            title={t('editor.play')}
            aria-pressed={running}
            onClick={() => play()}
          >
            <PlayIcon />
          </button>
          {props.toolbarEnd}
        </div>
      </div>

      <CounterView runtime={runtime} />
      <PlayControlView runtime={runtime} />

      <div class="ed-zoom">
        {isSimRequested() && simHub.value && hub.transportKind === 'sim' && (
          // With ?sim only, never for a visitor who tries the app without a hub. The simulated hub only: knock on it while a program runs (the sim panel is on
          // My hub, and leaving the editor stops the program).
          <button
            data-testid="sim-tap-code"
            aria-label={t('sim.tap')}
            title={t('sim.tap')}
            onClick={() => simHub.value?.tap()}
          >
            <BlockGlyph iconId="tap" size={32} />
          </button>
        )}
        <button
          aria-label={t('editor.zoomOut')}
          title={t('editor.zoomOut')}
          onClick={() => zoomBy(1 / 1.25)}
        >
          <ZoomGlyph minus />
        </button>
        <button
          aria-label={t('editor.zoomIn')}
          title={t('editor.zoomIn')}
          onClick={() => zoomBy(1.25)}
        >
          <ZoomGlyph />
        </button>
        <button aria-label={t('editor.fit')} title={t('editor.fit')} onClick={() => fit(true)}>
          <FitGlyph />
        </button>
        <FullscreenButton />
      </div>

      <Palette
        trayRef={trayRef}
        types={types}
        left={left}
        flat={!!props.flatPalette}
        trash={(!!d && d.source === 'block') || draggingStrip.value}
        trashHot={(!!d && d.overTrash && d.source === 'block') || stripDragTrash.value}
        onAdd={addFromTray}
      />

      <div ref={ghostRef} class="ed-ghost" aria-hidden="true">
        {d && <GhostView block={d.block} trash={d.overTrash} />}
      </div>

      <div ref={popsRef} class="ed-pops">
        {popupView}
        {props.overlay}
        {lost.value && <HubLost onClose={() => (lost.value = false)} />}
      </div>

      {noHub.value && !lost.value && <ConnectFirst onClose={() => (noHub.value = false)} />}
      <ToastView toast={toast} />
    </div>
  )
}

const sameSlot = (a: Slot | null, b: Slot | null) =>
  a === b ||
  (!!a && !!b && a.stripId === b.stripId && a.parentId === b.parentId && a.index === b.index)

// --- strips and blocks -------------------------------------------------------

interface StripCtx {
  active: ReadonlySignal<ReadonlySet<string>>
  activeStrips: ReadonlySignal<ReadonlySet<string>>
  popup: ReadonlySignal<{ id: string } | null>
}

const StripView = memo(function StripView({ strip, ctx }: { strip: Strip; ctx: StripCtx }) {
  const layout = useMemo(() => layoutStrip(strip), [strip])
  const live = useComputed(() => ctx.activeStrips.value.has(strip.id))
  const topCount = strip.blocks.length
  return (
    <div
      class={`strip ${live.value ? 'live' : ''}`}
      data-strip-id={strip.id}
      data-tour={`strip:${strip.id}`}
      style={{ transform: `translate(${strip.x}px, ${strip.y}px)` }}
    >
      {layout.boxes.map((b) => (
        <BlockNode key={b.id} box={b} stripId={strip.id} ctx={ctx} />
      ))}
      <div
        class="end-slot"
        data-tour={`slot:${strip.id}:${topCount}`}
        style={{ transform: `translate(${layout.width}px, 0px)` }}
        aria-hidden="true"
      />
    </div>
  )
})

function BlockNode({ box, stripId, ctx }: { box: Box; stripId: string; ctx?: StripCtx }) {
  const on = useComputed(() => !!ctx && ctx.active.value.has(box.id))
  const editing = useComputed(() => !!ctx && ctx.popup.value?.id === box.id)
  const pillLive = useComputed(
    () => !!ctx && box.kind === 'trigger' && ctx.activeStrips.value.has(stripId),
  )
  const style = {
    transform: `translate(${box.x}px, ${box.y}px)`,
    width: `${box.w}px`,
    height: `${box.h}px`,
  }
  if (box.kind === 'gap') {
    return <div class="blk-gap" style={style} aria-hidden="true" />
  }
  const def = getBlockDef(box.type)
  const cat = def?.category ?? 'model'
  const pd = mainParam(def)
  const raw = pd ? box.block.params[pd.name] : undefined
  const value = raw === undefined || typeof raw === 'object' ? pd?.default : raw
  const tour =
    box.depth === 0
      ? `slot:${stripId}:${box.index}`
      : `slot:${stripId}:${box.parentId}:${box.index}`
  const isPill = box.kind === 'trigger'
  const label = blockAria(box.block)
  return (
    <div
      class={`blk blk-${box.kind} cat-${cat} ${on.value || pillLive.value ? 'running' : ''} ${editing.value ? 'editing' : ''}`}
      style={style}
      data-drag={isPill ? 'strip' : 'block'}
      data-block-id={box.id}
      data-strip-id={isPill ? stripId : undefined}
      data-type={box.type}
      data-tour={tour}
      role="button"
      tabIndex={0}
      aria-label={isPill && box.type === 'start' ? `${label}. ${t('editor.runStrip')}` : label}
      title={isPill ? `${label}` : undefined}
    >
      <BlockFace block={box.block} kind={box.kind} w={box.w} h={box.h} />
      {box.kind === 'loop' && (box.block.children?.length ?? 0) === 0 && (
        <div
          class="loop-empty"
          data-tour={`slot:${stripId}:${box.id}:0`}
          style={{
            left: `${LOOP_L + 2}px`,
            top: `${LOOP_PAD + 6}px`,
            width: `${EMPTY_BODY - 8}px`,
            height: `${box.h - 2 * LOOP_PAD - 12}px`,
          }}
          aria-hidden="true"
        />
      )}
      {pd && value !== undefined && value !== '' && (
        <span
          class="blk-badge"
          style={{
            left: `${box.kind === 'loop' ? LOOP_L / 2 : box.w / 2}px`,
            top: `${box.h + 7}px`,
          }}
          aria-hidden="true"
        >
          <BadgeContent pd={pd} value={value} />
        </span>
      )}
    </div>
  )
}

function GhostView({ block, trash }: { block: Block; trash: boolean }) {
  const layout = useMemo(() => layoutStrip({ blocks: [block] }), [block])
  return (
    <div class={`ghost-inner ${trash ? 'trash' : ''}`} style={{ height: `${TILE + BADGE_H}px` }}>
      {layout.boxes.map((b) => (
        <BlockNode key={b.id} box={b} stripId="ghost" />
      ))}
    </div>
  )
}

// --- tray ----------------------------------------------------------------------

function Palette(props: {
  trayRef: RefObject<HTMLDivElement | null>
  types: readonly string[]
  /** Blocks still free to place, for limited types. */
  left: Readonly<Record<string, number>> | null
  flat: boolean
  trash: boolean
  trashHot: boolean
  onAdd: (type: string) => void
}) {
  const cats = props.flat
    ? []
    : CATEGORY_ORDER.filter((c) => props.types.some((x) => getBlockDef(x)?.category === c))
  const [cat, setCat] = useState<Category>(cats[0] ?? 'trigger')
  const current = cats.includes(cat) ? cat : (cats[0] ?? 'trigger')
  const shown = props.flat
    ? props.types
    : props.types.filter((x) => getBlockDef(x)?.category === current)
  return (
    <div
      ref={props.trayRef}
      class={`ed-tray ${props.trash ? 'trash' : ''} ${props.trashHot ? 'hot' : ''}`}
      aria-label={t('editor.palette')}
      role="region"
    >
      {cats.length > 1 && (
        <div class="tray-tabs" role="tablist">
          {cats.map((c) => (
            <button
              key={c}
              role="tab"
              class={`tray-tab cat-${c}`}
              aria-selected={c === current}
              aria-label={t(`category.${c}`)}
              title={t(`category.${c}`)}
              data-tour={`category:${c}`}
              onClick={() => setCat(c)}
            >
              <CategoryGlyph category={c} size={28} />
            </button>
          ))}
        </div>
      )}
      <div class="tray-items" role="list">
        {shown.map((type) => (
          <TrayItem key={type} type={type} left={props.left?.[type]} onAdd={props.onAdd} />
        ))}
      </div>
      <div class="tray-trash" aria-hidden={!props.trash}>
        <TrashIcon />
        <span>{t('editor.trash')}</span>
      </div>
    </div>
  )
}

function TrayItem({
  type,
  left,
  onAdd,
}: {
  type: string
  /** Blocks of this type still free to place; undefined: unlimited. */
  left?: number
  onAdd: (type: string) => void
}) {
  const block = useMemo(() => createBlock(type), [type])
  const kind = isTriggerType(type) ? 'trigger' : getBlockDef(type)?.hasChildren ? 'loop' : 'block'
  const w = kind === 'loop' ? LOOP_L + 44 + 22 : blockWidth(block)
  const spent = left === 0
  const name = blockLabel(type)
  const label =
    left === undefined
      ? name
      : spent
        ? t('editor.noneLeft', { label: name })
        : t('editor.blocksLeft', { label: name, n: left })
  return (
    <div class={`tray-item cat-${getBlockDef(type)?.category ?? 'model'}`} role="listitem">
      <div
        class={`tray-block ${spent ? 'spent' : ''}`}
        data-drag={spent ? undefined : 'palette'}
        data-type={type}
        data-tour={`palette:${type}`}
        data-left={left}
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-disabled={spent || undefined}
        title={label}
        style={{ '--w': `${w}px` } as Record<string, string>}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            if (!spent) onAdd(type)
          }
        }}
      >
        <div
          class={`blk blk-${kind} cat-${getBlockDef(type)?.category ?? 'model'}`}
          style={{ width: `${w}px`, height: `${TILE}px` }}
        >
          <BlockFace block={block} kind={kind} w={w} h={TILE} />
        </div>
        {left !== undefined && (
          <span class="tray-left" aria-hidden="true">
            {left}
          </span>
        )}
      </div>
    </div>
  )
}

// --- toast and hints -----------------------------------------------------------

/** Play without a hub: above everything else, but clear of the first blocks and of Stop. */
function ConnectFirst({ onClose }: { onClose(): void }) {
  return (
    <div class="rb-card ed-note ed-connect" role="alert">
      <LinkIcon />
      <span>{t('editor.connectFirst')}</span>
      <Button label={t('editor.goConnect')} tone="go" onClick={goConnect} />
      <Button label={t('editor.dismiss')} icon={<CloseIcon />} iconOnly onClick={onClose} />
    </div>
  )
}

interface Toast {
  text: string
  onClose?: () => void
}

/** A problem while the program runs. It goes by itself. */
function ToastView({ toast }: { toast: Signal<Toast | null> }) {
  const tv = toast.value
  const close = () => {
    toast.value = null
    tv?.onClose?.()
  }
  useEffect(() => {
    if (!tv) return
    const id = setTimeout(close, 6000)
    return () => clearTimeout(id)
  }, [tv])
  if (!tv) return null
  return (
    <div class="rb-card ed-note" role="alert">
      <span>{tv.text}</span>
      <Button label={t('editor.dismiss')} icon={<CloseIcon />} iconOnly onClick={close} />
    </div>
  )
}

const ZoomGlyph = ({ minus }: { minus?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    width="26"
    height="26"
    fill="none"
    stroke="currentColor"
    stroke-width="2.6"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <path d={minus ? 'M6 12h12' : 'M6 12h12M12 6v12'} />
  </svg>
)
const FitGlyph = () => (
  <svg
    viewBox="0 0 24 24"
    width="26"
    height="26"
    fill="none"
    stroke="currentColor"
    stroke-width="2.4"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
    <rect x="9" y="9" width="6" height="6" rx="1" />
  </svg>
)
