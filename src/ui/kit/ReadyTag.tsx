import { t } from '../../i18n'
import type { Readiness } from '../../journey/types'
import { CheckIcon, FlaskIcon } from '../icons'

/** A picture and a word: is this model ready, or still being tested? */
export const ReadyTag = ({ is }: { is: Readiness }) => (
  <span class={`rb-tag is-${is}`}>
    {is === 'ready' ? <CheckIcon /> : <FlaskIcon />}
    {t(`ready.${is}`)}
  </span>
)

/** The flask in a circle, in front of a sentence about testing. */
export const TestingMark = () => (
  <span class="rb-testing-mark">
    <FlaskIcon />
  </span>
)
