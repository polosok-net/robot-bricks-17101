import { t } from '../../i18n'
import { hub } from '../../state'
import { LinkIcon } from '../icons'

const LOW_BATTERY = 20

/** Is the hub connected, and how full is its battery? `tiny` fits the line at the bottom. */
export function HubStatus({ tiny = false }: { tiny?: boolean }) {
  const status = hub.status.value
  const battery = hub.battery.value
  const on = status === 'connected'
  return (
    <div
      class={`rb-hub-status ${status} ${tiny ? 'tiny' : ''}`}
      data-testid="hub-status"
      data-status={status}
    >
      <LinkIcon />
      <span class={on ? 'rb-visually-hidden' : ''} role="status">
        {t(`status.${status}`)}
      </span>
      {on && battery !== null && (
        <span class="rb-battery">
          <BatteryGauge pct={battery} />
          <span aria-hidden="true">{battery}%</span>
        </span>
      )}
    </div>
  )
}

function BatteryGauge({ pct }: { pct: number }) {
  return (
    <svg
      viewBox="0 0 46 24"
      width="46"
      height="24"
      role="img"
      aria-label={t('status.battery', { pct })}
    >
      <rect
        x="1.5"
        y="2"
        width="38"
        height="20"
        rx="5"
        fill="var(--draw-body)"
        stroke="var(--text)"
        stroke-width="3"
      />
      <rect
        x="5"
        y="5.5"
        width={(31 * Math.max(0, Math.min(100, pct))) / 100}
        height="13"
        rx="2"
        fill={pct < LOW_BATTERY ? 'var(--stop)' : 'var(--good)'}
      />
      <rect x="41" y="8" width="4" height="8" rx="2" fill="var(--text)" />
    </svg>
  )
}
