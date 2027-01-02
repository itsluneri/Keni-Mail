import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { useFonts } from 'expo-font'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect, useState } from 'react'
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import {
  closeMail,
  get,
  goTab,
  goView,
  listen,
  loadSettings,
  mailClosed,
  refresh,
  set,
  useApp,
  type State,
} from './data/store.ts'
import type { Draft } from './data/types.ts'
import { AccountPage } from './screens/AccountPage.tsx'
import { AddAccount } from './screens/AddAccount.tsx'
import { BoxesPage } from './screens/BoxesPage.tsx'
import { Compose, closer } from './screens/Compose.tsx'
import { Hello } from './screens/Hello.tsx'
import { Home } from './screens/Home.tsx'
import { Lists } from './screens/Lists.tsx'
import { Mail } from './screens/Mail.tsx'
import { Scan } from './screens/Scan'
import { Settings } from './screens/Settings.tsx'
import { Viewer } from './screens/Viewer.tsx'
import { Synced } from './screens/Synced.tsx'
import { Sheets, closeSheet } from './sheets/Sheets.tsx'
import { Back } from './shell/Back'
import { BackArrow } from './shell/Arrow.tsx'
import { MainFace } from './shell/Nav.tsx'
import { Grow } from './shell/Grow.tsx'
import { Slide } from './shell/Slide.tsx'
import { Toasts } from './shell/Toasts.tsx'
import { leaving } from './shell/stage.ts'
import { useKept } from './shell/kept.ts'
import { step } from './shell/step.ts'
import { ThemeProvider, useTheme } from './theme/theme.tsx'

void SplashScreen.preventAutoHideAsync().catch(() => {})

export function App() {
  const [fonts, failed] = useFonts({
    Inter400: Inter_400Regular,
    Inter500: Inter_500Medium,
    Inter600: Inter_600SemiBold,
  })
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    void loadSettings().finally(() => setSettled(true))
    void refresh().then(listen)
  }, [])
  const ready = settled && (fonts || !!failed)
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {})
  }, [ready])
  if (!ready) return null
  return (
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <ThemeProvider>
            <Stage />
          </ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

/** What Back does, nearest thing first. With null there is nothing to go back to. */
function nearest({ sheet, looking, writing, open, sub, settingsOpen, selected, ...at }: State) {
  if (sheet) return closeSheet
  if (looking) return () => set({ looking: null })
  if (writing) return () => closer.current?.()
  if (sub)
    return () => {
      if (!step.current?.()) set({ sub: null })
    }
  if (settingsOpen) return () => set({ settingsOpen: false })
  if (open) return () => closeMail()
  if (selected.length) return () => set({ selected: [] })
  if (at.tab !== 'inbox') return () => goTab('inbox')
  if (at.view !== 'inbox' || at.sort !== 'all') return () => goView('inbox')
  return null
}

let last = 0
/** False lets Android close the app. */
function back() {
  const go = nearest(get())
  // Some phones tell us twice, the old way and the new one.
  if (Date.now() - last < 60) return true
  last = Date.now()
  go?.()
  return !!go
}

function Stage() {
  const theme = useTheme()
  const somewhere = useApp((s) => !!nearest(s))
  const empty = useApp((s) => s.ready && !s.accounts.length)
  const sky = useApp((s) => s.ready && !s.accounts.length && !s.sub)
  const covered = useApp((s) => !!s.open || !!s.writing || !!s.sub || s.settingsOpen)

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.page).catch(() => {})
  }, [theme.page])
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', back)
    return () => listener.remove()
  }, [])

  return (
    <View style={[styles.fill, styles.root, { backgroundColor: theme.page }]}>
      {/* The first page has the night sky at the top. */}
      <StatusBar style={theme.dark || sky ? 'light' : 'dark'} />
      <Back on={somewhere} onBack={back} />
      <View
        aria-hidden={covered}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        style={styles.fill}
      >
        {empty ? <Hello /> : <Home />}
      </View>
      <OpenMail />
      <Writing />
      <OpenSettings />
      <OpenSub />
      <Viewer />
      <Toasts />
      <BackArrow />
      <Sheets />
    </View>
  )
}

function OpenMail() {
  const open = useApp((s) => s.open)
  const [kept, forget] = useKept(open)
  if (!kept) return null
  return (
    <Slide
      open={!!open}
      ground="sheet"
      onBack={() => closeMail()}
      onGone={() => {
        forget()
        mailClosed()
      }}
    >
      <Mail key={kept.id} open={kept} />
    </Slide>
  )
}

function Writing() {
  const writing = useApp((s) => s.writing)
  const [kept, forget] = useKept(writing)
  useEffect(() => {
    leaving.set(writing ? 0 : 1)
    if (!writing) Keyboard.dismiss()
  }, [writing])
  if (!kept) return null
  return <Paper key={kept.id} draft={kept} open={!!writing} onGone={forget} />
}

function Paper({ draft, open, onGone }: { draft: Draft; open: boolean; onGone: () => void }) {
  const theme = useTheme()
  const now = useApp((s) => s.from)
  const [from] = useState(now)
  // A draft is a mail like any other, it comes in from the side.
  if (from === 'list')
    return (
      <Slide open={open} ground="sheet" onBack={() => closer.current?.()} onGone={onGone}>
        <Compose start={draft} />
      </Slide>
    )
  const reply = from === 'reply'
  return (
    <Grow
      open={open}
      from={from}
      color={theme.fill}
      face={(wide) => (
        <MainFace
          icon={reply ? 'reply' : 'write'}
          label={wide ? (reply ? 'Reply' : 'Write') : undefined}
        />
      )}
      onBack={() => closer.current?.()}
      onGone={onGone}
    >
      <Compose start={draft} />
    </Grow>
  )
}

function OpenSettings() {
  const open = useApp((s) => s.settingsOpen)
  const covered = useApp((s) => !!s.sub)
  const [kept, forget] = useKept(open || null)
  if (!kept) return null
  return (
    <Slide
      open={open}
      covered={covered}
      onBack={() => set({ settingsOpen: false })}
      onGone={forget}
    >
      <Settings />
    </Slide>
  )
}

function OpenSub() {
  const sub = useApp((s) => s.sub)
  const [kept, forget] = useKept(sub)
  useEffect(() => {
    if (!sub) Keyboard.dismiss()
  }, [sub])
  if (!kept) return null
  return (
    <Slide
      open={!!sub}
      onBack={() => {
        if (step.current?.()) return false
        set({ sub: null })
      }}
      onGone={forget}
    >
      {kept.kind === 'add' ? (
        <AddAccount />
      ) : kept.kind === 'boxes' ? (
        <BoxesPage />
      ) : kept.kind === 'lists' ? (
        <Lists />
      ) : kept.kind === 'scan' ? (
        <Scan />
      ) : kept.kind === 'synced' ? (
        <Synced fresh={kept.fresh} />
      ) : (
        <AccountPage id={kept.id} />
      )}
    </Slide>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  root: { overflow: 'hidden' },
})
