// Plain links that look like buttons: nothing of another site is loaded.
import type { Links } from '../links'
import { CupIcon, StarIcon } from '../icons'

const NEW_TAB = { target: '_blank', rel: 'noreferrer noopener' }

/** "Star on GitHub", with the number of stars at the time of the build, if it is known. */
export const StarLink = ({ label, href, stars, full }: NonNullable<Links['star']>) => (
  <a class="rb-btn is-plain is-m rb-star" href={href} aria-label={label + full} {...NEW_TAB}>
    <StarIcon />
    <span class="rb-btn-label">{label}</span>
    {stars && <span class="rb-star-count">{stars}</span>}
  </a>
)

export const CoffeeLink = ({ label, href }: NonNullable<Links['coffee']>) => (
  <a class="rb-btn is-coffee is-m" href={href} {...NEW_TAB}>
    <CupIcon />
    <span class="rb-btn-label">{label}</span>
  </a>
)
