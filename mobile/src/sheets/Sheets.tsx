import { ScrollView, StyleSheet, View } from 'react-native'
import { moments } from '../data/format.ts'
import {
  act,
  answer,
  closeMail,
  get,
  set,
  snooze,
  useApp,
  type Sheet as Open,
} from '../data/store.ts'
import type { Action } from '../data/types.ts'
import { Sheet } from '../shell/Sheet.tsx'
import { useKept } from '../shell/kept.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { tick, yes } from '../ui/buzz.ts'

type Of<K extends Open['kind']> = Extract<Open, { kind: K }>

export function closeSheet() {
  const { sheet } = get()
  if (sheet?.kind === 'snooze') sheet.onCancel?.()
  set({ sheet: null })
}

/** All sheets, one at a time. */
export function Sheets() {
  const sheet = useApp((s) => s.sheet)
  const [kept, forget] = useKept(sheet)
  if (!kept) return null
  const title =
    kept.kind === 'snooze'
      ? 'Snooze until'
      : kept.kind === 'choose'
        ? kept.title
        : kept.thread.subject
  return (
    <Sheet key={title} open={!!sheet} title={title} onClose={closeSheet} onGone={forget}>
      <ScrollView bounces={false} style={styles.scroll} showsVerticalScrollIndicator={false}>
        {kept.kind === 'snooze' && <Snooze ids={kept.ids} />}
        {kept.kind === 'choose' && <Choose {...kept} />}
        {kept.kind === 'more' && <More {...kept} />}
      </ScrollView>
    </Sheet>
  )
}

function Snooze({ ids }: { ids: string[] }) {
  const pick = (at: number) => {
    set({ sheet: null })
    // An open mail goes back to its row first.
    if (get().open) closeMail(() => void snooze(ids, at))
    else void snooze(ids, at)
  }
  return (
    <Group color="inner">
      {moments().map((one) => (
        <Item
          key={one.label}
          icon={one.icon}
          title={one.label}
          end={one.says}
          onPress={() => pick(one.at)}
        />
      ))}
    </Group>
  )
}

function Choose({ options, value, pick }: Of<'choose'>) {
  const theme = useTheme()
  return (
    <Group color="inner">
      {options.map((one) => (
        <Item
          key={one.value}
          {...(one.icon ? { icon: one.icon } : {})}
          title={one.text}
          danger={!!one.danger}
          on={one.value === value}
          end={one.value === value ? <Icon name="check" color={theme.text} /> : ''}
          onPress={() => {
            pick(one.value)
            set({ sheet: null })
          }}
        />
      ))}
    </Group>
  )
}

function More({ thread }: Of<'more'>) {
  const { id, starred, role, messages, task } = thread
  const many = new Set(
    messages.flatMap((one) => [one.from, ...one.to, ...one.cc].map((who) => who.address)),
  )
  const leave = (action: Action) => () => {
    set({ sheet: null })
    closeMail(() => void act([id], action))
  }
  return (
    <View style={styles.parts}>
      <Group color="inner">
        {!!task && task.kind !== 'wait' && (
          <Item
            icon="done"
            title="Done, needs no answer"
            onPress={() => {
              yes()
              set({ sheet: null })
              void act([id], 'done')
            }}
          />
        )}
        {many.size > 2 && (
          <Item icon="people" title="Reply to all" onPress={() => answer(thread, 'all')} />
        )}
        <Item icon="forward" title="Forward" onPress={() => answer(thread, 'forward')} />
      </Group>
      <Group color="inner">
        <Item
          icon="star"
          title={starred ? 'Remove the star' : 'Star'}
          onPress={() => {
            tick()
            void act([id], starred ? 'unstar' : 'star', true)
            set({ sheet: null })
          }}
        />
        <Item icon="mail" title="Mark as unread" onPress={leave('unread')} />
        {role === 'junk' ? (
          <Item icon="inbox" title="Not spam" onPress={leave('inbox')} />
        ) : (
          <Item icon="spam" title="Move to Spam" onPress={leave('junk')} />
        )}
        {role !== 'trash' && (
          <Item danger icon="trash" title="Move to Trash" onPress={leave('trash')} />
        )}
      </Group>
    </View>
  )
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  parts: { gap: 12 },
})
