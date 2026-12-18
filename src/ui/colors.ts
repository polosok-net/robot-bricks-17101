// Screen colours for the hub's LWP3 colour indexes, shared by the dashboard and the editor.
import { t, type MessageKey } from '../i18n'
import { Color, type ColorId } from '../lwp3/constants'

export const COLOR_CSS: Record<number, string> = {
  [Color.Black]: '#1e1e24',
  [Color.Pink]: '#ff8fc7',
  [Color.Purple]: '#8a4fff',
  [Color.Blue]: '#2f6bff',
  [Color.LightBlue]: '#7ec8ff',
  [Color.Cyan]: '#2ee6e6',
  [Color.Green]: '#35c759',
  [Color.Yellow]: '#ffd60a',
  [Color.Orange]: '#ff9f0a',
  [Color.Red]: '#ff3b30',
  [Color.White]: '#ffffff',
  [Color.None]: 'transparent',
}

export const colorName = (c: number) => t(`color.${c}` as MessageKey)

/** The colours the hub light (and the colour sensor) know, in rainbow order. */
export const LED_COLORS: ColorId[] = [
  Color.Red,
  Color.Orange,
  Color.Yellow,
  Color.Green,
  Color.Cyan,
  Color.LightBlue,
  Color.Blue,
  Color.Purple,
  Color.Pink,
  Color.White,
  Color.Black,
]

/** One distinct shape per LWP3 colour, so colours are told apart without seeing hue. */
export const COLOR_SHAPES: Record<number, string> = {
  0: 'M12 5l7 7-7 7-7-7z', // black: diamond
  1: 'M12 19s-7-4.3-7-9a3.8 3.8 0 0 1 7-2 3.8 3.8 0 0 1 7 2c0 4.7-7 9-7 9z', // pink: heart
  2: 'M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z', // purple: star
  3: 'M6 6h12v12H6z', // blue: square
  4: 'M12 4l8 14H4z', // light blue: triangle
  5: 'M8 4h8l4 8-4 8H8l-4-8z', // cyan: hexagon
  6: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', // green: circle
  7: 'M12 3l2 6h6l-5 4 2 7-5-4-5 4 2-7-5-4h6z', // yellow: sun-star
  8: 'M5 9h14v6H5z', // orange: bar
  9: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z', // red: plus
  10: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z', // white: ring
}
