import '@fontsource-variable/inter/opsz.css'
import './styles/app.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { Broken } from './Broken.tsx'
import { bridge } from './engine.ts'
import { TWELVE_HOUR } from './format.ts'
import { begin, fail } from './store.ts'

document.documentElement.dataset['os'] = bridge.platform
if (TWELVE_HOUR) document.documentElement.style.setProperty('--time', '64px')

addEventListener('dragover', (event) => event.preventDefault())
addEventListener('drop', (event) => event.preventDefault())

createRoot(document.getElementById('root')!).render(
  <Broken>
    <App />
  </Broken>,
)
begin().catch(fail)
