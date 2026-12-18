// Original, simple stroke icons drawn for Robot Bricks.
type P = { width?: number; height?: number; class?: string }
const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 2.2,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': true,
} as const

export const HubIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3" y="6" width="18" height="12" rx="4" />
    <circle cx="12" cy="12" r="2.5" />
  </svg>
)
export const SoundIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 10v4h4l5 4V6L8 10H4z" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
  </svg>
)
export const PlayIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8 5l11 7-11 7V5z" fill="currentColor" />
  </svg>
)
export const StopIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
  </svg>
)
export const MicIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
)
export const TurnIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M20 12a8 8 0 1 1-3-6.2" />
    <path d="M20 4v5h-5" />
  </svg>
)
export const TurnBackIcon = (p: P) => (
  <svg {...base} {...p} style={{ transform: 'scaleX(-1)' }}>
    <path d="M20 12a8 8 0 1 1-3-6.2" />
    <path d="M20 4v5h-5" />
  </svg>
)
type Dir = 'up' | 'down' | 'left' | 'right'
const ROT: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 }

export const ArrowIcon = ({ dir, ...p }: P & { dir: Dir }) => {
  const rot = ROT[dir]
  return (
    <svg {...base} {...p} style={{ transform: `rotate(${rot}deg)` }}>
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  )
}
export const SpinIcon = ({ dir, ...p }: P & { dir: 'left' | 'right' }) => (
  <svg {...base} {...p} style={{ transform: dir === 'left' ? 'scaleX(-1)' : undefined }}>
    <path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3" />
    <path d="M18 2v5h-5M6 22v-5h5" />
  </svg>
)
export const PowerIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3v8M6.3 7a8 8 0 1 0 11.4 0" />
  </svg>
)
export const FullscreenIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
  </svg>
)
export const ExitFullscreenIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />
  </svg>
)
export const BackIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
)
/** A hub and its radio waves: connect, connected. */
export const LinkIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="2.5" y="5" width="9" height="14" rx="2.2" />
    <path d="M15 9.5a4 4 0 0 1 0 5M18.3 7a8 8 0 0 1 0 10" />
  </svg>
)
/** Three code blocks: a program of your own. */
export const BlocksIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="2" y="4" width="9" height="7" rx="2" />
    <rect x="13" y="4" width="9" height="7" rx="2" />
    <rect x="7.5" y="14" width="9" height="7" rx="2" />
  </svg>
)
/** A grown-up and a child. */
export const GrownUpIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="9" cy="6.5" r="3" />
    <path d="M3 20v-3a6 6 0 0 1 12 0v3" />
    <circle cx="18" cy="12" r="2" />
    <path d="M18 16.5a3 3 0 0 1 3 3v.5" />
  </svg>
)
export const CloseIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)
export const CheckIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)
export const TrashIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5" />
  </svg>
)
/** An arrow into a tray: get an app. */
export const GetIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3v11M7.5 10l4.5 4.5 4.5-4.5M4 17v3h16v-3" />
  </svg>
)
export const CopyIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="8" y="8" width="12" height="12" rx="2.5" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </svg>
)
export const PasteIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="5" y="5" width="14" height="16" rx="2.5" />
    <path d="M9 3h6v4H9zM9 12h6M9 16h4" />
  </svg>
)
export const PenIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 20l1-4L16 5l3 3L8 19z" />
  </svg>
)
/** The colour and distance sensor. */
export const EyeIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z" />
    <circle cx="12" cy="12" r="2.6" />
  </svg>
)
export const StarIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z" />
  </svg>
)
export const TiltIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M3 17l18-6" />
    <circle cx="9" cy="10.5" r="3" />
    <path d="M19 4a8 8 0 0 1 2 4" />
  </svg>
)
/** A plug with no socket: nothing here. */
export const PlugIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8 3v5M16 3v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v3" />
  </svg>
)
/** Three sliders: the finer controls. */
export const MoreIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h9M19 18h1" />
    <circle cx="15" cy="6" r="2.2" />
    <circle cx="9" cy="12" r="2.2" />
    <circle cx="16" cy="18" r="2.2" />
  </svg>
)
/** Privacy. */
export const LockIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M7 11V8a5 5 0 0 1 10 0v3" />
    <rect x="5" y="11" width="14" height="10" rx="2.5" />
  </svg>
)
/** The building books. */
export const BookIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 6C9 4 5.5 4 3 5v14c2.500-1 6-1 9 1 3-2 6.500-2 9-1V5c-2.500-1-6-1-9 1zM12 6v14" />
  </svg>
)
/** Start again. */
export const ResetIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
  </svg>
)
/** First steps. */
export const StepsIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 21V4M5 4h12l-2.5 4L17 12H5" />
  </svg>
)
export const PlusIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
export const MinusIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 12h14" />
  </svg>
)
/** One step back. */
export const UndoIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
  </svg>
)
/** The stops of a model, one after the other. */
export const PathIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="5" cy="18" r="2" />
    <circle cx="19" cy="6" r="2" />
    <path d="M7 18h8a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h8" />
  </svg>
)
/** The child's own programs. */
export const FolderIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2h9A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />
  </svg>
)
/** Help: a question mark. */
export const HelpIcon = (p: P) => (
  <svg {...base} {...p} stroke-width={3}>
    <path d="M8 8.500a4 4 0 1 1 6 3.500c-1.300.8-2 1.600-2 3M12 19.500v.1" />
  </svg>
)
export const CodeIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4.5l-3 15" />
  </svg>
)
/** An iPad, a phone and a laptop. */
export const DeviceIcon = ({ kind, ...p }: P & { kind: 'tablet' | 'phone' | 'laptop' }) => (
  <svg {...base} {...p}>
    {kind === 'laptop' ? (
      <>
        <rect x="4.5" y="5" width="15" height="10.5" rx="2" />
        <path d="M2 19h20" />
      </>
    ) : (
      <>
        <rect
          x={kind === 'tablet' ? 5 : 7}
          y="2.5"
          width={kind === 'tablet' ? 14 : 10}
          height="19"
          rx="2.5"
        />
        <path d="M11 18.5h2" />
      </>
    )}
  </svg>
)
/** A flask: still being tested. */
export const FlaskIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M9 3h6M10 3v6l-5.5 9.5A1.8 1.8 0 0 0 6 21h12a1.8 1.8 0 0 0 1.5-2.5L14 9V3M7.5 15h9" />
  </svg>
)
export const HeartIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 20s-7.5-4.6-9-9.5C2 7 4.3 4.5 7.2 4.5c2 0 3.4 1.1 4.8 3 1.4-1.9 2.8-3 4.8-3C19.7 4.5 22 7 21 10.5 19.5 15.4 12 20 12 20z" />
  </svg>
)
export const CupIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 9h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6V9zM17 10.5h1.5a2.5 2.5 0 0 1 0 5H17" />
    <path d="M8.5 2.5c-.8 1 .8 2 0 3.5M12.5 2.5c-.8 1 .8 2 0 3.5" />
  </svg>
)
