import { registerRootComponent } from 'expo'
import { App } from './src/App.tsx'
import { lookInBackground } from './src/data/background.ts'

// Android may start the app only for this, without anything on the screen.
lookInBackground()

registerRootComponent(App)
