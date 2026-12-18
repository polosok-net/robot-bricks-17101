// Built-in sounds (CC0, see ASSETS-LICENSES.md). Files live in public/sounds/.
export const BUILT_IN_SOUNDS = [
  'beep',
  'robot',
  'power-up',
  'power-down',
  'laser',
  'zap',
  'engine',
  'boom',
  'bump',
  'bell',
  'yay',
  'oops',
] as const

export type BuiltInSound = (typeof BUILT_IN_SOUNDS)[number]

export const soundUrl = (id: BuiltInSound) => `${import.meta.env.BASE_URL}sounds/${id}.mp3`
