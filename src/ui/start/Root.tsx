import { useRegisterSW } from 'virtual:pwa-register/preact'
import { App } from '../App'
import { page } from './page'
import { TryScreen } from './TryScreen'

export function Root() {
  if (page.value === 'app') return <App />
  return (
    <>
      {page.value === 'try' && <TryScreen />}
      <KeepOffline />
    </>
  )
}

/** Stores the app for later without the internet. In the app UpdateToast does it. */
function KeepOffline() {
  useRegisterSW()
  return null
}
