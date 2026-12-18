import { useEffect } from 'preact/hooks'
import { t } from '../i18n'
import { hub, loadKnownHub } from '../state'
import { isWebBluetoothAvailable } from '../transport/webBluetooth'
import { ConnectScreen } from './ConnectScreen'
import { watchFullscreen } from './fullscreen'
import { CodeScreen } from './editor/CodeScreen'
import { toCheck } from './gate'
import { GrownUpCheck } from './GrownUpCheck'
import { GrownUpsScreen } from './GrownUpsScreen'
import { HomeScreen } from './HomeScreen'
import { HubScreen } from './HubScreen'
import { route } from './journey/nav'
import { DialogHost, HubStatus } from './kit'
import { go, place, watchConnection } from './nav'
import { portraitBlocked, watchOrientation } from './orientation'
import { RotateCover } from './RotateCover'
import { SoundsScreen } from './SoundsScreen'
import { UpdateToast } from './UpdateToast'
import { WrongBrowserScreen } from './WrongBrowserScreen'

export function App() {
  useEffect(() => {
    if (isWebBluetoothAvailable()) void loadKnownHub()
    watchFullscreen()
    watchOrientation()
    return watchConnection()
  }, [])

  // A model that is being tested, before a grown-up has opened it: Home with the question over it.
  const asking = toCheck.value
  const code = place.value === 'code' && !asking
  const at = route.value.at
  // Free play and the activities fill the screen.
  const editor = code && (at === 'free' || at === 'activity')
  return (
    <>
      <div class={asking ? 'app is-checking' : 'app'} inert={portraitBlocked.value}>
        <main
          class={editor ? 'main-editor' : 'screen'}
          data-place={asking ? 'home' : place.value}
          inert={asking !== null}
        >
          <Screen />
        </main>
        <footer>
          {code && <HubStatus tiny />}
          <span class="disclaimer">{t('disclaimer')}</span>
        </footer>
        {asking && <GrownUpCheck key={asking.id} pack={asking} />}
        <UpdateToast />
        <DialogHost />
      </div>
      <RotateCover />
    </>
  )
}

/** Only the current screen is mounted: leaving one stops its sounds and programs. */
function Screen() {
  switch (toCheck.value ? 'home' : place.value) {
    case 'connect':
      return <Connect />
    case 'home':
      return <HomeScreen />
    case 'hub':
      if (hub.status.value !== 'connected') return <Connect onBack={() => go('home')} />
      return <HubScreen />
    case 'sounds':
      return <SoundsScreen />
    case 'grownups':
      return <GrownUpsScreen />
    case 'code':
      return <CodeScreen />
  }
}

const Connect = (p: { onBack?: () => void }) =>
  isWebBluetoothAvailable() ? <ConnectScreen {...p} /> : <WrongBrowserScreen {...p} />
