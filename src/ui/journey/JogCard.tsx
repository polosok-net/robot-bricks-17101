// Sets a motor by hand before an activity: hold a button to move it, let go to stop.
import { useRef } from 'preact/hooks'
import { t } from '../../i18n'
import type { JogCalibration } from '../../journey/types'
import { setMotorZero } from '../../journey/zero'
import { PORT_IDS } from '../../program/blocks'
import { hub } from '../../state'
import { ArrowIcon, CheckIcon } from '../icons'
import { Button, HoldButton, useModal } from '../kit'
import { goConnect } from '../nav'

export function JogCard({ cal, onDone }: { cal: JogCalibration; onDone(): void }) {
  const ref = useRef<HTMLDivElement>(null)
  useModal(ref, undefined)
  const connected = hub.status.value === 'connected'
  const port = PORT_IDS[cal.port] ?? 0
  const motor = () => {
    const dev = hub.ports.peek().get(port)
    return hub.status.peek() === 'connected' && dev?.kind === 'motor' ? dev : null
  }
  const moving = useRef(false)

  const jog = (speed: number, label: string, dir: 'left' | 'right' | 'up' | 'down') => (
    <HoldButton
      class="jr-jog"
      label={label}
      onStart={() => {
        if (!motor()) return
        moving.current = true
        void hub.run(port, speed).catch(() => false)
      }}
      onStop={() => {
        if (!moving.current) return
        moving.current = false
        if (motor()) void hub.brake(port).catch(() => false)
      }}
    >
      <ArrowIcon dir={dir} />
      <span>{label}</span>
    </HoldButton>
  )

  const across = cal.arrows === 'horizontal'
  return (
    <div class="jr-over jr-jog-back">
      <div
        ref={ref}
        class="rb-card jr-jog-card"
        role="dialog"
        aria-modal="true"
        aria-label={t(cal.titleKey)}
      >
        <h2>{t(cal.titleKey)}</h2>
        <p>{t(cal.textKey)}</p>
        <p>{t(connected ? 'calibrate.hold' : 'calibrate.connect')}</p>
        {connected && (
          <div class="jr-jogs">
            {jog(cal.upSpeed, t(cal.upKey), across ? 'left' : 'up')}
            {jog(-cal.upSpeed, t(cal.downKey), across ? 'right' : 'down')}
          </div>
        )}
        <div class="rb-dialog-actions">
          {!connected && (
            <Button label={t('calibrate.goConnect')} tone="go" onClick={() => goConnect()} />
          )}
          <Button
            label={t(connected ? 'calibrate.ready' : 'calibrate.skip')}
            icon={connected && <CheckIcon />}
            tone={connected ? 'go' : 'plain'}
            onClick={() => {
              const dev = motor()
              if (cal.setsZero && dev) setMotorZero(cal.port, dev.position)
              onDone()
            }}
          />
        </div>
      </div>
    </div>
  )
}
