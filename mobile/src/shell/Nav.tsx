import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  act,
  answer,
  closeMail,
  get,
  goTab,
  set,
  source,
  useApp,
  write,
  type State,
  type Tab,
} from '../data/store.ts'
import type { Action } from '../data/types.ts'
import { between, move } from '../theme/motion.ts'
import { EDGE, MAIN, NAV } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { Press } from '../ui/Press.tsx'
import { Swap } from '../ui/Swap.tsx'
import { Text } from '../ui/Text.tsx'
import { useCopied } from '../ui/useCopied.ts'
import { useSpring } from '../ui/useSpring.ts'
import { Fade } from './Fade.tsx'
import { spot, taken } from './stage.ts'

const TABS: { tab: Tab; icon: IconName; label: string }[] = [
  { tab: 'inbox', icon: 'inbox', label: 'Inbox' },
  { tab: 'needs', icon: 'needs', label: 'Needs you' },
  { tab: 'search', icon: 'search', label: 'Search' },
]
/** Room for an icon, and what a name takes on top of its own width. */
const ITEM = 48
const NAME = 12

/** Lists listen here to jump to their top when their tab is tapped again. */
export const tops = new Map<Tab, () => void>()

/** What lies below the row, down to the edge of the screen. */
export const useUnder = () => Math.max(useSafeAreaInsets().bottom, 8) + 2
/** Everything the row at the bottom covers. */
export const useNav = () => useUnder() + NAV

type Tool = { icon: IconName; label: string; run: () => void }

/**
 * The row at the bottom. On the left is what someone can go to or do, on the right the one thing
 * they most likely want: write, answer, or archive what is selected.
 */
export function Nav() {
  const theme = useTheme()
  const under = useUnder()
  const selecting = useApp((s) => s.selected.length > 0)
  const tabs = useSpring(selecting ? 0 : 1)
  const select = useSpring(selecting ? 1 : 0)
  // It makes room for the keyboard while that comes up, and is back when that is gone.
  const { progress } = useReanimatedKeyboardAnimation()
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: (NAV + under + 40) * progress.get() }],
  }))
  const main = useListMain()
  return (
    <Animated.View style={[styles.nav, { height: NAV + under }, lift]}>
      <Ground color={theme.page} />
      <Layer part={tabs} on={!selecting}>
        {TABS.map((one) => (
          <TabButton key={one.tab} {...one} />
        ))}
      </Layer>
      <Layer part={select} on={selecting}>
        <SelectTools />
      </Layer>
      <Main name="main" {...main} />
    </Animated.View>
  )
}

/** The same for an open mail. It is a part of its page and comes and goes with it. */
export function MailNav({ open }: { open: NonNullable<State['open']> }) {
  const theme = useTheme()
  const under = useUnder()
  const main = useMailMain(open)
  return (
    <View style={[styles.nav, { height: NAV + under }]}>
      <Ground color={theme.panel} />
      <View style={styles.layer}>
        <MailTools open={open} />
      </View>
      <Main name="reply" {...main} />
    </View>
  )
}

/** Lists dissolve just before they reach the row. */
function Ground({ color }: { color: string }) {
  return (
    <View style={styles.ground}>
      <Fade color={color} style={styles.fade} />
      <View style={[styles.solid, { backgroundColor: color }]} />
    </View>
  )
}

/** One set of buttons. They take turns in the same place. */
function Layer({
  part,
  on,
  children,
}: {
  part: SharedValue<number>
  on: boolean
  children: ReactNode
}) {
  const look = useAnimatedStyle(() => {
    const p = between(part.get(), 0.5, 1)
    return { opacity: p, transform: [{ translateY: 12 * (1 - p) }] }
  })
  return (
    <Animated.View
      aria-hidden={!on}
      importantForAccessibility={on ? 'auto' : 'no-hide-descendants'}
      style={[styles.layer, { pointerEvents: on ? 'auto' : 'none' }, look]}
    >
      {children}
    </Animated.View>
  )
}

/** Only the page someone is on says its name. */
function TabButton({ tab, icon, label }: (typeof TABS)[number]) {
  const theme = useTheme()
  const here = useApp((s) => s.tab === tab)
  const waiting = useApp((s) => tab === 'needs' && s.counts.needs > 0)
  const part = useSpring(here ? 1 : 0)
  const pop = useSharedValue(1)
  useEffect(() => {
    if (here) pop.set(withSequence(withTiming(0.76, { duration: 90 }), withSpring(1, move.pop)))
  }, [here, pop])
  const [wide, setWide] = useState(56)
  const box = useAnimatedStyle(() => ({ width: ITEM + (wide + NAME) * Math.max(0, part.get()) }))
  const sign = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }))
  const off = useAnimatedStyle(() => ({ opacity: 1 - between(part.get(), 0.1, 0.8) }))
  const on = useAnimatedStyle(() => ({ opacity: between(part.get(), 0.1, 0.8) }))
  const name = useAnimatedStyle(() => {
    const p = between(part.get(), 0.5, 1)
    return { opacity: p, transform: [{ translateX: -8 * (1 - p) }] }
  })
  return (
    <Animated.View style={[styles.item, box]}>
      <Press
        role="tab"
        label={waiting ? `${label}, something waits` : label}
        state={{ selected: here }}
        onPress={() => {
          if (here) return tops.get(tab)?.()
          goTab(tab)
        }}
        radius={16}
        style={styles.grow}
      >
        <Animated.View style={[styles.sign, sign]}>
          <Animated.View style={off}>
            <Icon name={icon} size={24} color={theme.faint} />
          </Animated.View>
          <Animated.View style={[styles.over, on]}>
            <Icon name={icon} size={24} color={theme.text} />
          </Animated.View>
          {waiting && (
            <Animated.View style={[styles.dot, { backgroundColor: theme.accent }, off]} />
          )}
        </Animated.View>
        <Animated.View style={[styles.name, name]}>
          <Text
            kind="label"
            weight={600}
            numberOfLines={1}
            maxFontSizeMultiplier={1.1}
            onLayout={(event) => setWide(event.nativeEvent.layout.width)}
          >
            {label}
          </Text>
        </Animated.View>
      </Press>
    </Animated.View>
  )
}

function Tools({ tools }: { tools: Tool[] }) {
  const theme = useTheme()
  return tools.map((one, n) => (
    <Press
      key={n}
      label={one.label}
      radius={16}
      sink={0.84}
      style={[styles.item, { width: ITEM + 4 }]}
      onPress={() => {
        one.run()
      }}
    >
      <View style={styles.sign}>
        <Swap id={one.icon}>
          <Icon name={one.icon} size={24} color={theme.text} />
        </Swap>
      </View>
    </Press>
  ))
}

function SelectTools() {
  const selected = useApp((s) => s.selected)
  const unread = useApp((s) =>
    [...(s.rows ?? []), ...(s.found ?? [])].some(
      (row) => row.unread && s.selected.includes(row.id),
    ),
  )
  const run = (action: Action) => () => void act(selected, action)
  return (
    <Tools
      tools={[
        {
          icon: 'clock',
          label: 'Snooze',
          run: () => set({ sheet: { kind: 'snooze', ids: selected } }),
        },
        unread
          ? { icon: 'read', label: 'Mark as read', run: run('read') }
          : { icon: 'mail', label: 'Mark as unread', run: run('unread') },
        { icon: 'trash', label: 'Move to trash', run: run('trash') },
      ]}
    />
  )
}

const isPut = (role?: string) => role === 'archive' || role === 'trash' || role === 'junk'

function MailTools({ open }: { open: NonNullable<State['open']> }) {
  const put = isPut(open.row.role)
  const leave = (action: Action) => () => closeMail(() => void act([open.id], action))
  return (
    <Tools
      tools={[
        put
          ? { icon: 'inbox', label: 'Move to inbox', run: leave('inbox') }
          : { icon: 'archive', label: 'Archive', run: leave('archive') },
        {
          icon: 'clock',
          label: 'Snooze',
          run: () => set({ sheet: { kind: 'snooze', ids: [open.id] } }),
        },
        { icon: 'trash', label: 'Move to trash', run: leave('trash') },
      ]}
    />
  )
}

function reply() {
  const { open } = get()
  if (!open) return
  void source
    .thread(open.id)
    .then((thread) => thread && answer(thread, thread.task?.kind === 'follow' ? 'nudge' : 'reply'))
}

function useListMain(): Tool {
  const selected = useApp((s) => s.selected)
  const put = useApp((s) => s.tab === 'inbox' && isPut(s.view))
  if (!selected.length) return { icon: 'write', label: 'Write', run: () => write() }
  return put
    ? { icon: 'inbox', label: 'To inbox', run: () => void act(selected, 'inbox') }
    : { icon: 'archive', label: 'Archive', run: () => void act(selected, 'archive') }
}

function useMailMain({ row }: NonNullable<State['open']>): Tool {
  const [copied, copy] = useCopied(row.code)
  // Nobody answers a mail with a code, they copy it.
  if (row.code)
    return copied
      ? { icon: 'check', label: 'Copied', run: copy }
      : { icon: 'copy', label: 'Copy code', run: copy }
  return { icon: 'reply', label: row.task?.kind === 'follow' ? 'Remind' : 'Reply', run: reply }
}

/** The page to write on starts out as this. */
export function MainFace({ icon, label }: { icon: IconName; label: string }) {
  const theme = useTheme()
  return (
    <View style={styles.face}>
      <Icon name={icon} size={20} color={theme.onPrimary} />
      <Text
        kind="label"
        weight={600}
        color="onPrimary"
        numberOfLines={1}
        maxFontSizeMultiplier={1.1}
      >
        {label}
      </Text>
    </View>
  )
}

/** `name` is how the page to write on finds it. */
function Main({ name, icon, label, run }: Tool & { name: string }) {
  const theme = useTheme()
  const [wide, setWide] = useState(108)
  const width = useSpring(wide)
  const box = useAnimatedStyle(() => ({ width: width.get(), opacity: 1 - taken.get() }))
  return (
    <>
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={styles.measure}
        // A little more than measured. Rounded down, the last letters would turn into dots.
        onLayout={(event) => setWide(Math.ceil(event.nativeEvent.layout.width) + 1)}
      >
        <MainFace icon={icon} label={label} />
      </View>
      <Animated.View ref={spot(name)} collapsable={false} style={[styles.main, box]}>
        <Press
          label={label === 'Write' ? 'Write a mail' : label}
          onPress={() => {
            run()
          }}
          radius={MAIN / 2}
          held={14}
          sink={0.95}
          color={theme.primary}
          ink={theme.onPrimary}
          style={styles.grow}
        >
          <Swap id={label} rise={10}>
            <View style={{ width: wide }}>
              <MainFace icon={icon} label={label} />
            </View>
          </Swap>
        </Press>
      </Animated.View>
    </>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  /** Above the lists, which take turns in being on top of each other. */
  nav: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 2 },
  ground: { position: 'absolute', left: 0, right: 0, top: -28, bottom: 0, pointerEvents: 'none' },
  fade: { height: 28 },
  solid: { flex: 1 },
  /** The first icon lines up with the title on top. */
  layer: {
    position: 'absolute',
    left: EDGE - 12,
    top: 0,
    height: NAV,
    flexDirection: 'row',
    alignItems: 'center',
  },
  item: { height: ITEM },
  sign: { width: ITEM, height: ITEM, alignItems: 'center', justifyContent: 'center' },
  over: { position: 'absolute' },
  dot: { position: 'absolute', right: 9, top: 9, width: 8, height: 8, borderRadius: 4 },
  name: {
    position: 'absolute',
    left: ITEM - 4,
    top: 0,
    height: ITEM,
    width: 140,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  main: { position: 'absolute', right: EDGE, top: (NAV - MAIN) / 2, height: MAIN },
  measure: { position: 'absolute', right: EDGE, top: 0, opacity: 0, pointerEvents: 'none' },
  face: {
    height: MAIN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingLeft: 17,
    paddingRight: 20,
  },
})
