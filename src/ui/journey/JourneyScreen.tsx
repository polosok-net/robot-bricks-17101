// The code screens: which one is open. "Free play" opens the general editor, an activity the
// editor with its own blocks and tips.
import type { ComponentChildren } from 'preact'
import { getMilestone, getPack } from '../../journey/packs'
import { ActivityScreen } from './Activity'
import { BuildCard } from './BuildCard'
import { goHome, route } from './nav'
import { PathScreen, toModels } from './PathScreen'
import { setupJourneys } from './setup'
import './journey.css'

export function JourneyScreen({
  freePlay,
}: {
  freePlay: (onBack: () => void) => ComponentChildren
}) {
  setupJourneys()
  const r = route.value
  if (r.at === 'free') return <>{freePlay(toModels)}</>
  const pack = r.at === 'chooser' ? null : getPack(r.model)
  if (!pack || r.at === 'chooser') {
    queueMicrotask(toModels)
    return null
  }
  if (r.at === 'path') return <PathScreen key={pack.id} pack={pack} />
  const m = getMilestone(pack, r.milestone)
  if (!m) {
    queueMicrotask(() => goHome(r.home))
    return null
  }
  const home = getPack(r.home) ?? pack
  if (r.at === 'build') return <BuildCard pack={pack} m={m} home={home} />
  return <ActivityScreen key={`${pack.id}/${m.id}`} pack={pack} m={m} home={home} />
}
