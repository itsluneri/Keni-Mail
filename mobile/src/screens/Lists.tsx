import { useEffect, useState } from 'react'
import { FlatList, Linking, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ago } from '../data/format.ts'
import { fails, say, set, source, useApp } from '../data/store.ts'
import type { Lister } from '../data/types.ts'
import { useLanded } from '../shell/landed.ts'
import { Big, Top } from '../shell/Top.tsx'
import { SEAM } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button, IconButton } from '../ui/Button.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { Brand } from '../ui/Logo.tsx'
import { Sketch } from '../ui/Sketch.tsx'
import { Empty } from './MailList.tsx'

/** Everybody who sends newsletters, with one button to be done with them. */
export function Lists() {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const landed = useLanded()
  const scope = useApp((s) => s.scope)
  const changed = useApp((s) => s.version)
  const [lists, setLists] = useState<Lister[] | null>(null)
  useEffect(() => {
    if (!landed) return
    let stale = false
    void source.lists(scope).then((all) => !stale && setLists(all), fails)
    return () => {
      stale = true
    }
  }, [scope, changed, landed])
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Top
        ground="page"
        left={<IconButton icon="back" label="Back" onPress={() => set({ sub: null })} />}
      />
      <FlatList
        data={lists ?? []}
        keyExtractor={(one) => `${one.accountId} ${one.address}`}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.page, { paddingBottom: bottom + 32 }]}
        ListHeaderComponent={<Big title="Newsletters" />}
        ListEmptyComponent={
          lists ? <Empty title="No newsletters" text="Nobody sends you any." /> : <Sketch />
        }
        renderItem={({ item }) => <One list={item} />}
      />
    </View>
  )
}

function One({ list }: { list: Lister }) {
  const [busy, setBusy] = useState(false)
  const leave = async () => {
    setBusy(true)
    try {
      const url = await source.leaveList(list)
      if (url) await Linking.openURL(url)
      else say(`You left ${list.name}`)
    } catch (error) {
      fails(error)
    }
    setBusy(false)
  }
  return (
    <Group color="sheet">
      <Item
        {...(list.site
          ? { sign: <Brand site={list.site} size={26} /> }
          : { icon: 'news' as const })}
        title={list.name}
        text={`${ago(list.last)} ago`}
        end={
          list.left ? (
            'Left'
          ) : (
            <Button
              text={busy ? 'Leaving' : 'Unsubscribe'}
              disabled={busy}
              onPress={() => void leave()}
            />
          )
        }
      />
    </Group>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: 12, gap: SEAM + 4, flexGrow: 1 },
})
