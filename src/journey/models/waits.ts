// Wait-for-the-sensor model blocks that several packs offer under their own type and glyph:
// wait until the sensor sees a colour, until something is close, or until it gets loud.
// Each reaches the hub only through its RunContext. Pure, no DOM.
import { Color, SENSOR_COLORS, sensorColor } from '../../lwp3/constants'
import { isLoud, loudParam, nearSteps, stepsParam, type BlockDef } from '../../program/blocks'

/** How often a wait block reads the sensor, in ms. */
const POLL_MS = 100

/** Waits until the colour sensor sees the chosen colour. */
export const waitColorBlock = (
  type: string,
  iconId: string,
  def: number = Color.Red,
): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params: [
    {
      name: 'color',
      kind: 'color',
      default: def,
      min: 0,
      max: 10,
      step: 1,
      choices: SENSOR_COLORS,
    },
  ],
  isTrigger: false,
  sensorMode: 'color',
  run: async (ctx, p) => {
    const want = sensorColor(Number(p.color ?? def))
    for (;;) {
      if (ctx.sensor().color === want) return
      await ctx.sleep(POLL_MS)
    }
  },
})

/** Waits until something is as near as the chosen distance (sensor steps), or nearer. */
export const waitNearBlock = (type: string, iconId: string, def = 5): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params: [stepsParam(def)],
  isTrigger: false,
  sensorMode: 'distance',
  run: async (ctx, p) => {
    while ((nearSteps(ctx.sensor()) ?? Infinity) > Number(p.steps ?? def)) await ctx.sleep(POLL_MS)
  },
})

/** Waits until the microphone hears something louder than the chosen level. */
export const waitLoudBlock = (type: string, iconId: string): BlockDef => ({
  type,
  category: 'model',
  iconId,
  params: [loudParam()],
  isTrigger: false,
  usesMic: true,
  run: async (ctx, p) => {
    while (!isLoud(ctx.sensor(), Number(p.loud ?? 5))) await ctx.sleep(POLL_MS)
  },
})
