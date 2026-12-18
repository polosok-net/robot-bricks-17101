import type { ComponentChildren } from 'preact'
import { t } from '../../i18n'
import { FullscreenButton } from '../FullscreenButton'
import { BackIcon } from '../icons'
import { Button } from './Button'

/**
 * Every screen's top row: Back, the title, the screen's own buttons and full screen. With `logo`
 * the name of the app takes the row and the title goes under it; on phones the title alone.
 */
export function ScreenHeader(props: {
  title: ComponentChildren
  logo?: boolean
  /** The title goes in the middle, under the logo. */
  centred?: boolean
  onBack?: () => void
  /** Where Back goes, when "Back" does not say enough. */
  backLabel?: string
  /** With `logo`: a word beside the title, where there is room for it. */
  note?: ComponentChildren
  children?: ComponentChildren
}) {
  return (
    <header
      class={`rb-header ${props.logo ? 'with-logo' : ''} ${props.centred ? 'is-centred' : ''}`}
    >
      {props.logo && <Logo />}
      {props.onBack && (
        <Button
          label={props.backLabel ?? t('nav.back')}
          icon={<BackIcon />}
          iconOnly
          onClick={props.onBack}
        />
      )}
      <h1>{props.title}</h1>
      {props.note}
      <div class="rb-header-actions">
        {props.children}
        <FullscreenButton class="rb-btn icon-only" />
      </div>
    </header>
  )
}

/** The gear and the name. */
export function Logo() {
  return (
    <span class="rb-logo">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--motor)"
        stroke-width="3.2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="5.5" />
        <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7" />
      </svg>
      {t('appName')}
    </span>
  )
}
