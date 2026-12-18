import { render } from 'preact'
import './styles/app.css'
import './ui/start/start.css'
import { connectSim, isSimRequested } from './state'
import { watchPage } from './ui/start/page'
import { Root } from './ui/start/Root'

watchPage()
render(<Root />, document.getElementById('app')!)

// ?sim=autoconnect connects to the simulated hub straight away (used by e2e tests).
if (isSimRequested() && new URLSearchParams(location.search).get('sim') === 'autoconnect') {
  void connectSim()
}
