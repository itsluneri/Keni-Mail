import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { useFonts } from 'expo-font'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect, useState, type ReactNode } from 'react'
import { BackHandler, Keyboard, Pressable, StyleSheet, View } from 'react-native'
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { SafeAreaProvider, useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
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
  type Tab,
} from './data/store.ts'
import type { Draft } from './data/types.ts'
import { AccountPage } from './screens/AccountPage.tsx'
import { AddAccount } from './screens/AddAccount.tsx'
import { Compose, closer } from './screens/Compose.tsx'
import { Inbox } from './screens/Inbox.tsx'
import { Mail } from './screens/Mail.tsx'
import { Needs } from './screens/Needs.tsx'
import { Search } from './screens/Search.tsx'
import { Settings } from './screens/Settings.tsx'
import { Sheets, closeSheet } from './sheets/Sheets.tsx'
import { Back } from './shell/Back'
import { MainFace, Nav } from './shell/Nav.tsx'
import { Grow } from './shell/Grow.tsx'
import { Menu } from './shell/Menu.tsx'
import { Slide } from './shell/Slide.tsx'
import { Toasts } from './shell/Toasts.tsx'
import { useKept } from './shell/kept.ts'
import { CORNER, letGo, mailPull, settingsPull, subPull } from './shell/pull.ts'
import { MENU, PASS, aside, depth, menu, over } from './shell/stage.ts'
import { fade, move } from './theme/motion.ts'
import { alpha } from './theme/palette.ts'
import { step } from './shell/step.ts'
import { ThemeProvider, useTheme } from './theme/theme.tsx'
import { useSpring } from './ui/useSpring.ts'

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
function nearest({ sheet, writing, open, sub, settingsOpen, menu, selected, tab, view }: State) {
  if (sheet) return closeSheet
  if (writing) return () => closer.current?.()
  if (sub)
    return () => {
      if (!step.current?.()) set({ sub: null })
    }
  if (settingsOpen) return () => set({ settingsOpen: false })
  if (open) return () => closeMail()
  if (menu) return () => set({ menu: false })
  if (selected.length) return () => set({ selected: [] })
  if (tab !== 'inbox') return () => goTab('inbox')
  if (view !== 'inbox') return () => goView('inbox')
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
  const { width } = useSafeAreaFrame()
  const somewhere = useApp((s) => !!nearest(s))
  const covered = useApp((s) => !!s.open || !!s.writing || !!s.sub || s.settingsOpen || s.menu)

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.page).catch(() => {})
  }, [theme.page])
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', back)
    return () => listener.remove()
  }, [])

  const behind = useAnimatedStyle(() => ({
    // The corners are there as soon as the page moves, nobody should see them being made.
    borderRadius: menu.get() > 0.001 ? CORNER : 0,
    transform: [
      {
        translateX:
          width * (MENU * menu.get() - PASS * Math.max(depth.get(), aside.get(), over.get())),
      },
    ],
  }))
  return (
    <View style={[styles.fill, styles.root, { backgroundColor: theme.page }]}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Back on={somewhere} onBack={back} />
      <Menu />
      <Animated.View
        aria-hidden={covered}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        style={[styles.fill, styles.root, { backgroundColor: theme.page }, behind]}
      >
        <Page tab="inbox">
          <Inbox />
        </Page>
        <Page tab="needs">
          <Needs />
        </Page>
        <Page tab="search">
          <Search />
        </Page>
        <Nav />
      </Animated.View>
      <OpenMail />
      <Aside />
      <Writing />
      <OpenSettings />
      <OpenSub />
      <Toasts />
      <Sheets />
    </View>
  )
}

const ORDER: Tab[] = ['inbox', 'needs', 'search']

/** One of the three pages. They pass each other sideways, in the order of their buttons. */
function Page({ tab, children }: { tab: Tab; children: ReactNode }) {
  const now = useApp((s) => s.tab)
  const here = now === tab
  const [seen, setSeen] = useState(here)
  if (here && !seen) setSeen(true)
  const side = Math.sign(ORDER.indexOf(tab) - ORDER.indexOf(now))
  const x = useSpring(side * 28, fade.slow)
  const shine = useSharedValue(here ? 1 : 0)
  useEffect(() => {
    // The old page is gone before the new one shows, so nothing shines through.
    shine.set(
      here ? withDelay(60, withTiming(1, { duration: 160 })) : withTiming(0, { duration: 60 }),
    )
  }, [here, shine])
  const look = useAnimatedStyle(() => ({
    opacity: shine.get(),
    transform: [{ translateX: x.get() }],
  }))
  return (
    <Animated.View
      aria-hidden={!here}
      importantForAccessibility={here ? 'auto' : 'no-hide-descendants'}
      style={[
        StyleSheet.absoluteFill,
        { pointerEvents: here ? 'auto' : 'none', zIndex: here ? 1 : 0 },
        look,
      ]}
    >
      {seen && children}
    </Animated.View>
  )
}

function OpenMail() {
  const open = useApp((s) => s.open)
  const [kept, forget] = useKept(open)
  if (!kept) return null
  return (
    <Slide
      key={kept.id}
      open={!!open}
      part={depth}
      pull={mailPull}
      onBack={() => closeMail()}
      onGone={() => {
        forget()
        mailClosed()
      }}
    >
      <Mail open={kept} />
    </Slide>
  )
}

function Writing() {
  const writing = useApp((s) => s.writing)
  const [kept, forget] = useKept(writing)
  useEffect(() => {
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
      <Slide
        open={open}
        part={depth}
        pull={mailPull}
        onBack={() => closer.current?.()}
        onGone={onGone}
      >
        <Compose start={draft} />
      </Slide>
    )
  const face = from === 'reply' ? 'Reply' : 'Write'
  return (
    <Grow
      open={open}
      from={from}
      color={theme.primary}
      face={<MainFace icon={from === 'reply' ? 'reply' : 'write'} label={face} />}
      onGone={onGone}
    >
      <Compose start={draft} />
    </Grow>
  )
}

/** While the menu is open the page beside it is one big button to come back, and can be pulled back. */
function Aside() {
  const { width } = useSafeAreaFrame()
  const theme = useTheme()
  const open = useApp((s) => s.menu)
  useEffect(() => {
    menu.set(withSpring(open ? 1 : 0, move.normal))
  }, [open])
  const pull = usePanGesture({
    enabled: open,
    activeOffsetX: [-10, 10],
    onUpdate: ({ translationX }) => {
      'worklet'
      menu.set(Math.min(1.02, Math.max(0, 1 + translationX / (width * MENU))))
    },
    onDeactivate: ({ translationX, velocityX }) => {
      'worklet'
      if (translationX < -width * 0.25 || velocityX < -500) scheduleOnRN(set, { menu: false })
      else menu.set(withSpring(1, move.normal))
    },
  })
  const look = useAnimatedStyle(() => ({
    opacity: menu.get(),
    borderRadius: CORNER,
    transform: [{ translateX: width * MENU * menu.get() }],
  }))
  return (
    <GestureDetector gesture={pull}>
      <Animated.View
        aria-hidden={!open}
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: alpha(theme.panel, 0.55) },
          { pointerEvents: open ? 'auto' : 'none' },
          look,
        ]}
      >
        <Pressable
          accessibilityLabel="Back to the mail"
          style={styles.fill}
          onPress={() => set({ menu: false })}
        />
      </Animated.View>
    </GestureDetector>
  )
}

/** The menu a page was opened from is closed behind it. */
function useMenuGone(open: boolean) {
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => set({ menu: false }), 380)
    return () => clearTimeout(timer)
  }, [open])
}

function OpenSub() {
  const theme = useTheme()
  const sub = useApp((s) => s.sub)
  const [kept, forget] = useKept(sub)
  useMenuGone(!!sub)
  useEffect(() => {
    if (!sub) Keyboard.dismiss()
  }, [sub])
  if (!kept) return null
  return (
    <Slide
      open={!!sub}
      part={over}
      pull={subPull}
      onBack={() => (step.current?.() ? letGo(subPull) : set({ sub: null }))}
      onGone={forget}
    >
      <View style={[styles.fill, { backgroundColor: theme.page }]}>
        {kept.kind === 'add' ? <AddAccount /> : <AccountPage id={kept.id} />}
      </View>
    </Slide>
  )
}

function OpenSettings() {
  const open = useApp((s) => s.settingsOpen)
  const covered = useApp((s) => !!s.sub)
  const [kept, forget] = useKept(open || null)
  useMenuGone(open)
  if (!kept) return null
  return (
    <Slide
      open={open}
      part={aside}
      pull={settingsPull}
      under={over}
      covered={covered}
      onBack={() => set({ settingsOpen: false })}
      onGone={forget}
    >
      <Settings />
    </Slide>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  root: { overflow: 'hidden' },
})
