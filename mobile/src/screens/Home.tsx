import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { goScope, set, useApp } from '../data/store.ts'
import { Nav, Write } from '../shell/Nav.tsx'
import { Stay } from '../shell/Turn.tsx'
import { ACCOUNTS, SHEET } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { IconButton } from '../ui/Button.tsx'
import { Words, type Word } from '../ui/Words.tsx'
import { Inbox } from './Inbox.tsx'
import { Needs } from './Needs.tsx'
import { Search } from './Search.tsx'

const PAGES = [
  { id: 'inbox', draw: () => <Inbox /> },
  { id: 'needs', draw: () => <Needs /> },
  { id: 'search', draw: () => <Search /> },
]

/** The accounts stand on gray at the top and the pages at the bottom, with the white sheet in between. */
export function Home() {
  const theme = useTheme()
  const { top } = useSafeAreaInsets()
  const tab = useApp((s) => s.tab)
  return (
    <View style={[styles.fill, { backgroundColor: theme.page, paddingTop: top + 2 }]}>
      <Accounts />
      <View style={[styles.sheet, { backgroundColor: theme.sheet }]}>
        <Stay on={tab} pages={PAGES} />
        <Write />
      </View>
      <Nav />
    </View>
  )
}

function Accounts() {
  const accounts = useApp((s) => s.accounts)
  const scope = useApp((s) => s.scope)
  const words: Word[] = [
    { value: '0', text: 'All', icon: 'accounts' },
    ...accounts.map((one) => ({ value: String(one.id), text: one.email })),
  ]
  return (
    <View style={styles.accounts}>
      <Words
        look="line"
        ground="page"
        items={words}
        on={String(scope)}
        onPick={(value) => goScope(Number(value))}
        end={
          <IconButton
            icon="plus"
            label="Add account"
            color="dim"
            size={19}
            onPress={() => set({ sub: { kind: 'add' } })}
          />
        }
      />
      <IconButton
        icon="settings"
        label="Settings"
        color="dim"
        onPress={() => set({ settingsOpen: true })}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  accounts: { height: ACCOUNTS, flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
  sheet: {
    flex: 1,
    borderRadius: SHEET,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
})
