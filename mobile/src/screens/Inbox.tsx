import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { set, sync, useApp, type Option, type State } from '../data/store.ts'
import type { View as Box } from '../data/types.ts'
import { Big, Top, useTop } from '../shell/Top.tsx'
import { useTheme } from '../theme/theme.tsx'
import { Round } from '../ui/Button.tsx'
import type { IconName } from '../ui/Icon.tsx'
import { MailList, type Nothing } from './MailList.tsx'

export const BOXES: Record<Box, { name: string; icon: IconName; nothing: Nothing }> = {
  inbox: {
    name: 'Inbox',
    icon: 'inbox',
    nothing: { title: 'Your inbox is empty', text: 'Pull down to look for new mail.' },
  },
  starred: {
    name: 'Starred',
    icon: 'star',
    nothing: { title: 'No starred mail', text: 'Star a mail to find it here.' },
  },
  snoozed: {
    name: 'Snoozed',
    icon: 'clock',
    nothing: { title: 'No snoozed mail', text: 'Snooze a mail to hide it until later.' },
  },
  sent: { name: 'Sent', icon: 'sent', nothing: { title: 'No sent mail', text: '' } },
  drafts: {
    name: 'Drafts',
    icon: 'draft',
    nothing: { title: 'No drafts', text: 'Unsent mail is saved here.' },
  },
  archive: { name: 'Archive', icon: 'archive', nothing: { title: 'No archived mail', text: '' } },
  junk: {
    name: 'Spam',
    icon: 'spam',
    nothing: { title: 'No spam', text: 'Suspicious mail lands here.' },
  },
  trash: { name: 'Trash', icon: 'trash', nothing: { title: 'Trash is empty', text: '' } },
}

const SORTS: Option[] = [
  { value: 'all', text: 'All mail' },
  { value: 'unread', text: 'Unread' },
  { value: 'important', text: 'Important' },
  { value: 'news', text: 'News' },
  { value: 'notifications', text: 'Notifications' },
  { value: 'other', text: 'Other' },
]

export function Inbox() {
  const theme = useTheme()
  const top = useTop()
  const view = useApp((s) => s.view)
  const all = useApp((s) => s.rows)
  const sort = useApp((s) => s.sort)
  const scope = useApp((s) => s.scope)
  const unread = useApp((s) => s.counts.unread)
  const chosen = useApp((s) => (s.tab === 'inbox' ? s.selected.length : 0))
  const [pulling, setPulling] = useState(false)
  const y = useSharedValue(0)
  const rows = useMemo(
    () =>
      all?.filter((one) =>
        sort === 'all' ? true : sort === 'unread' ? one.unread : one.category === sort,
      ) ?? null,
    [all, sort],
  )
  const kind = SORTS.find((one) => one.value === sort)?.text ?? ''
  const title = sort === 'all' ? BOXES[view].name : kind
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <MailList
        rows={rows}
        page={`${view} ${scope} ${sort}`}
        tab="inbox"
        y={y}
        top={top}
        plain={view === 'snoozed'}
        nothing={
          sort === 'all'
            ? BOXES[view].nothing
            : sort === 'unread'
              ? { title: 'All read', text: '' }
              : { title: 'Nothing here', text: '' }
        }
        header={
          <Big
            title={title}
            chosen={chosen}
            number={view === 'inbox' && sort === 'all' ? unread : 0}
          />
        }
        refreshing={pulling}
        onRefresh={() => {
          setPulling(true)
          void sync().finally(() => setPulling(false))
        }}
      />
      <Top
        title={title}
        chosen={chosen}
        y={y}
        left={
          <Round
            icon={chosen ? 'close' : 'menu'}
            label={chosen ? 'Stop selecting' : 'Mailboxes and accounts'}
            onPress={() => set(chosen ? { selected: [] } : { menu: true })}
          />
        }
        right={
          chosen ? (
            <Round
              icon="done"
              label="Select all"
              disabled={chosen >= (rows?.length ?? 0)}
              onPress={() => set({ selected: rows?.map((one) => one.id) ?? [] })}
            />
          ) : (
            <Round
              icon="filter"
              label="What to show"
              on={sort !== 'all'}
              onPress={() =>
                set({
                  sheet: {
                    kind: 'choose',
                    title: 'Show',
                    options: SORTS,
                    value: sort,
                    pick: (value) => set({ sort: value as State['sort'], selected: [] }),
                  },
                })
              }
            />
          )
        }
      />
    </View>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
