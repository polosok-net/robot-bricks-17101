// The picture of a recording's stamp, and the name a new recording gets from it.
import type { Stamp, STAMP_SHAPES } from '../audio/stamp'
import { t } from '../i18n'

/** Drawn on a 60 by 60 tile. */
const SHAPES: Record<(typeof STAMP_SHAPES)[number], string> = {
  moon: 'M38 13a18 18 0 1 0 9 26A15 15 0 0 1 38 13z',
  triangle: 'M30 14l17 30H13z',
  drop: 'M30 11c9 11 14 17 14 24a14 14 0 0 1-28 0c0-7 5-13 14-24z',
  star: 'M30 11l5.800 12.500 13.700 1.700-10.100 9.400 2.600 13.500L30 41.500l-12 6.600 2.600-13.500-10.100-9.400 13.700-1.700z',
  heart:
    'M30 47C18 38 12 31 12 23.500a9.500 9.500 0 0 1 18-4.300 9.500 9.500 0 0 1 18 4.300C48 31 42 38 30 47z',
  cloud: 'M19 43a9 9 0 0 1-1.500-17.900A13 13 0 0 1 42 23.500 10 10 0 0 1 42 43z',
  leaf: 'M14 46c-3-19 8-32 33-32 1 23-10 34-26 29l-4 5z',
  flower:
    'M30 12a7.500 7.500 0 0 1 7.300 9.200 7.500 7.500 0 1 1 2.300 14.100A7.500 7.500 0 1 1 30 44a7.500 7.500 0 1 1-9.600-8.700 7.500 7.500 0 1 1 2.300-14.100A7.500 7.500 0 0 1 30 12zM30 25.500a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
}

const COLORS: Record<Stamp['color'], string> = {
  lilac: 'var(--cat-sound)',
  orange: 'var(--stamp-orange)',
  sky: 'var(--cat-control)',
  lime: 'var(--cat-trigger)',
  sun: 'var(--look)',
  pink: 'var(--stamp-pink)',
}

export const StampPicture = ({ stamp }: { stamp: Stamp }) => (
  <svg
    class="stamp"
    viewBox="0 0 60 60"
    data-stamp={`${stamp.shape}-${stamp.color}`}
    aria-hidden="true"
  >
    <rect width="60" height="60" rx="16" fill={COLORS[stamp.color]} />
    <path d={SHAPES[stamp.shape]} fill="var(--on-tone)" fill-rule="evenodd" />
  </svg>
)

/** "Moon", or "Moon 2" when there is a Moon already. */
export function recordingName(stamp: Stamp, others: readonly { name: string }[]): string {
  const name = t(`stamp.${stamp.shape}`)
  const free = (s: string) => !others.some((r) => r.name === s)
  if (free(name)) return name
  let n = 2
  while (!free(t('sounds.again', { name, n }))) n++
  return t('sounds.again', { name, n })
}
