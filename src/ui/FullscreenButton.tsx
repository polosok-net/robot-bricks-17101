import { t } from '../i18n'
import { isFullscreen, isFullscreenSupported, toggleFullscreen } from './fullscreen'
import { ExitFullscreenIcon, FullscreenIcon } from './icons'

/** Absent where the browser has no full screen. `class` fits it to the row it stands in. */
export function FullscreenButton(props: { class?: string }) {
  if (!isFullscreenSupported()) return null
  const on = isFullscreen.value
  const label = t(on ? 'fullscreen.exit' : 'fullscreen.enter')
  return (
    <button
      class={props.class}
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={() => void toggleFullscreen()}
    >
      {on ? (
        <ExitFullscreenIcon width={26} height={26} />
      ) : (
        <FullscreenIcon width={26} height={26} />
      )}
    </button>
  )
}
