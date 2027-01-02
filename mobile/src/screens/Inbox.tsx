import { useCallback, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { countOf, placeOf, type Box } from '../data/boxes.ts'
import {
  act,
  allBoxes,
  askEmpty,
  askMove,
  askSnooze,
  get,
  goView,
  reach,
  set,
  sync,
  useApp,
} from '../data/store.ts'
import { Edge } from '../shell/Fade.tsx'
import { Turn } from '../shell/Turn.tsx'
import { BOXES as HIGH } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { SIDE } from '../theme/space.ts'
import { Button, IconButton } from '../ui/Button.tsx'
import { Count } from '../ui/Count.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Press } from '../ui/Press.tsx'
import { Swap } from '../ui/Swap.tsx'
import { Text } from '../ui/Text.tsx'
import { Words } from '../ui/Words.tsx'
import { MailList } from './MailList.tsx'

export function Inbox() {
  const theme = useTheme()
  const view = useApp((s) => s.view)
  const sort = useApp((s) => s.sort)
  const scope = useApp((s) => s.scope)
  const rows = useApp((s) => s.rows)
  const [pulling, setPulling] = useState(false)
  const boxes = useBoxes()
  const place = placeOf(boxes, view, sort)
  const box = boxes[place]!
  const emptied = view === 'trash' || view === 'junk'
  const pull = useCallback(() => {
    setPulling(true)
    void sync().finally(() => setPulling(false))
  }, [])
  const some = !!rows?.length
  const header = useMemo(
    () =>
      emptied && some ? (
        <Clear
          text={view === 'trash' ? 'Empty the trash' : 'Delete all spam'}
          onPress={() => askEmpty(view)}
        />
      ) : undefined,
    [emptied, some, view],
  )
  return (
    <View style={styles.fill}>
      <Head boxes={boxes} />
      <Trouble />
      <View style={styles.list}>
        {/* Accounts stand next to each other too, so the mail comes from their side. */}
        <Turn id={`${scope} ${box.key}`} order={scope * 1000 + place}>
          <View style={[styles.fill, { backgroundColor: theme.sheet }]}>
            <MailList
              rows={rows}
              tab="inbox"
              plain={view === 'snoozed'}
              nothing={box.nothing}
              onEnd={more}
              {...(header ? { header } : {})}
            />
          </View>
        </Turn>
        <Edge color={theme.sheet} style={styles.edge} />
      </View>
    </View>
  )
}

export const isPut = (role?: string) => role === 'archive' || role === 'trash' || role === 'junk'

/** All mailboxes of the account that is open. */
function useBoxes() {
  const accounts = useApp((s) => s.accounts)
  const scope = useApp((s) => s.scope)
  const customs = useApp((s) => s.settings.customs)
  return useMemo(() => allBoxes({ accounts, scope }), [accounts, scope, customs])
}

function Clear({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <View style={styles.clear}>
      <Button look="quiet" icon="trash" text={text} onPress={onPress} />
    </View>
  )
}

/** One line when an account doesn’t let us in anymore, or nothing can be reached. */
function Trouble() {
  const theme = useTheme()
  const scope = useApp((s) => s.scope)
  const accounts = useApp((s) => s.accounts)
  const some = accounts.filter((one) => !scope || one.id === scope)
  const out = some.find((one) => one.state === 'auth')
  const off = !out && some.length > 0 && some.every((one) => one.state === 'offline')
  return (
    <Fold open={!!out || off}>
      <Press
        label={out ? `Sign in again to ${out.email}` : 'No connection'}
        onPress={() => out && set({ sub: { kind: 'account', id: out.id } })}
      >
        <View style={[styles.trouble, { backgroundColor: theme.inner }]}>
          <Icon name={out ? 'lock' : 'globe'} size={18} color={theme[out ? 'error' : 'dim']} />
          <Text kind="label" numberOfLines={1} style={styles.fill}>
            {out ? `Sign in again to ${out.email}` : 'No connection, this is from before'}
          </Text>
        </View>
      </Press>
    </Fold>
  )
}

/** The mailboxes. While mails are picked it says how many, and what one can do with them. */
function Head({ boxes }: { boxes: Box[] }) {
  const hidden = useApp((s) => s.settings.hidden)
  const view = useApp((s) => s.view)
  const sort = useApp((s) => s.sort)
  const counts = useApp((s) => s.counts)
  const selected = useApp((s) => s.selected)
  const unread = useApp((s) => !!s.rows?.some((row) => row.unread && s.selected.includes(row.id)))
  const chosen = selected.length
  const here = boxes[placeOf(boxes, view, sort)]!
  // One that is hidden still stands there while it is open.
  const shown = boxes.filter((one) => one === here || !hidden.includes(one.key))
  const more = () =>
    set({
      sheet: {
        kind: 'choose',
        title: `${chosen} picked`,
        value: '',
        options: [
          { value: 'move', text: 'Move to', icon: 'folder' },
          { value: 'star', text: 'Star', icon: 'star' },
          {
            value: unread ? 'read' : 'unread',
            text: unread ? 'Mark as read' : 'Mark as unread',
            icon: unread ? 'read' : 'mail',
          },
          ...(view === 'junk'
            ? []
            : [{ value: 'junk', text: 'Move to Spam', icon: 'spam' as const }]),
        ],
        pick: (what) => {
          if (what === 'move') return askMove(selected)
          void act(selected, what as 'star' | 'read' | 'unread' | 'junk')
        },
      },
    })
  return (
    <Swap id={chosen ? 'chosen' : 'boxes'} align="stretch">
      {chosen ? (
        <View style={styles.head}>
          <IconButton icon="close" label="Stop picking" onPress={() => set({ selected: [] })} />
          <View style={styles.chosen}>
            <Count value={chosen} kind="title" />
          </View>
          {isPut(view) ? (
            <IconButton
              icon="inbox"
              label="Move to the inbox"
              onPress={() => void act(selected, 'inbox')}
            />
          ) : (
            <IconButton
              icon="archive"
              label="Archive"
              onPress={() => void act(selected, 'archive')}
            />
          )}
          <IconButton
            icon="trash"
            label="Move to Trash"
            onPress={() => void act(selected, 'trash')}
          />
          <IconButton icon="clock" label="Snooze" onPress={() => askSnooze(selected)} />
          <IconButton icon="done" label="Pick all" onPress={all} />
          <IconButton icon="more" label="More" onPress={more} />
        </View>
      ) : (
        <View style={styles.head}>
          <Words
            look="card"
            ground="sheet"
            items={shown.map(({ key, name }) => ({
              value: key,
              text: name,
              number: countOf(key, counts),
            }))}
            on={here.key}
            onPick={(key) => {
              const to = boxes.find((one) => one.key === key)
              if (to) goView(to.view, to.sort)
            }}
          />
          <IconButton
            icon="more"
            label="All mailboxes"
            color="dim"
            onPress={() => set({ sheet: { kind: 'boxes' } })}
          />
        </View>
      )}
    </Swap>
  )
}

const more = () => void reach()
const all = () => set({ selected: get().rows?.map((one) => one.id) ?? [] })

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clear: { flexDirection: 'row', paddingHorizontal: SIDE - 2, paddingVertical: 8 },
  trouble: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: SIDE,
  },
  list: { flex: 1, overflow: 'hidden' },
  edge: { position: 'absolute', left: 0, right: 0, top: 0, height: 10 },
  head: { height: HIGH, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  chosen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 4 },
})
