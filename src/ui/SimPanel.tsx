import { useState } from 'preact/hooks'
import { t } from '../i18n'
import { Color, Port } from '../lwp3/constants'
import type { ExternalDevice, SimHub } from '../sim/simHub'
import { Button, ColorButton, Slider } from './kit'

const DEVICES = [
  { device: 'none', label: 'sim.none' },
  { device: 'motor', label: 'sim.motor' },
  { device: 'colorDistance', label: 'sim.sensor' },
] as const satisfies readonly { device: ExternalDevice; label: string }[]

/** Developer controls for the simulated hub (only shown while one is connected). */
export function SimPanel({ sim }: { sim: SimHub }) {
  const [, force] = useState(0)

  return (
    <section class="rb-card sim-panel" data-testid="sim-panel">
      <h2>{t('sim.title')}</h2>
      <div class="sim-rows">
        {[Port.C, Port.D].map((port) => (
          <div class="hub-buttons" key={port}>
            <span>{t(port === Port.C ? 'sim.portC' : 'sim.portD')}</span>
            {DEVICES.map(({ device, label }) => (
              <Button
                key={device}
                label={t(label)}
                onClick={() => {
                  sim.setExternal(port, device)
                  force((n) => n + 1)
                }}
              />
            ))}
          </div>
        ))}
        <div class="hub-buttons">
          <button
            type="button"
            class="rb-btn is-plain"
            onPointerDown={() => sim.pressButton(true)}
            onPointerUp={() => sim.pressButton(false)}
            onPointerCancel={() => sim.pressButton(false)}
          >
            {t('sim.button')}
          </button>
          <Button label={t('sim.tap')} onClick={() => sim.tap()} />
        </div>
        <div class="hub-buttons">
          <span>{t('sim.color')}</span>
          {[Color.Red, Color.Yellow, Color.Green, Color.Blue, Color.White, Color.None].map((c) => (
            <ColorButton
              key={c}
              color={c}
              onClick={() => sim.setColor(c, c === Color.None ? 10 : 3)}
            />
          ))}
        </div>
        <Slider
          label={t('sim.tiltSide')}
          min={-45}
          max={45}
          start={0}
          onInput={(v) => sim.setTilt(v, sim.tilt.y)}
        />
        <Slider
          label={t('sim.tiltFront')}
          min={-45}
          max={45}
          start={0}
          onInput={(v) => sim.setTilt(sim.tilt.x, v)}
        />
        <Slider
          label={t('sim.distance')}
          min={0}
          max={10}
          start={3}
          onInput={(v) => sim.setColor(sim.color, v)}
        />
        <Slider
          label={t('sim.turnD')}
          min={-90}
          max={90}
          start={0}
          onInput={(v) => sim.turnByHand(Port.D, v)}
        />
      </div>
    </section>
  )
}
