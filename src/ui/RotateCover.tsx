// The "turn your phone sideways" cover: phones are landscape only. It sits over the app, which
// stays mounted underneath, so the hub stays connected.
import { t } from '../i18n'
import { portraitBlocked } from './orientation'

export function RotateCover() {
  if (!portraitBlocked.value) return null
  return (
    <div
      class="rotate-cover"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="rotate-title"
      aria-describedby="rotate-text"
      data-testid="rotate-cover"
    >
      <RotatePhoneGlyph />
      <h2 id="rotate-title">{t('rotate.title')}</h2>
      <p id="rotate-text">{t('rotate.text')}</p>
      <small>{t('disclaimer')}</small>
    </div>
  )
}

/** A phone turning from upright to sideways, with a curved arrow. Our own drawing. */
function RotatePhoneGlyph() {
  return (
    <svg
      viewBox="0 0 120 120"
      width="160"
      height="160"
      fill="none"
      stroke="currentColor"
      stroke-width="5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path class="rotate-arrow" d="M96 34a46 46 0 0 0-40-20M56 14l9-8M56 14l9 9" />
      <g class="rotate-phone">
        <rect x="38" y="28" width="44" height="72" rx="8" />
        <path d="M54 38h12" />
        <circle cx="60" cy="90" r="3" fill="currentColor" stroke="none" />
      </g>
    </svg>
  )
}
