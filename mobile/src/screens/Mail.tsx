import { useEffect, useMemo, useState } from 'react'
import { Linking, ScrollView, StyleSheet, View } from 'react-native'
import { isToday, long, short, when } from '../data/format.ts'
import { nameOf } from '../data/people.ts'
import { codeIn } from '../data/sense.ts'
import {
  act,
  answer,
  askSnooze,
  closeMail,
  fails,
  openRow,
  say,
  set,
  snooze,
  source,
  star,
  useApp,
  type State,
} from '../data/store.ts'
import type { Action, Message, Thread, ThreadRow } from '../data/types.ts'
import { titleOf } from '../data/verdict.ts'
import { MainFace, useUnder } from '../shell/Nav.tsx'
import { useLanded } from '../shell/landed.ts'
import { Top } from '../shell/Top.tsx'
import { spot } from '../shell/stage.ts'
import { tintOf } from '../theme/palette.ts'
import { ANSWER, CARD, SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Arrow } from '../ui/Arrow.tsx'
import { Button, IconButton } from '../ui/Button.tsx'
import { CodeCard } from '../ui/Code.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Brand } from '../ui/Logo.tsx'
import { Press } from '../ui/Press.tsx'
import { Lines } from '../ui/Sketch.tsx'
import { Text } from '../ui/Text.tsx'
import { tick } from '../ui/buzz.ts'
import { useCopied } from '../ui/useCopied.ts'
import { Body } from './Body.tsx'
import { Files } from './Files.tsx'
import { Invite } from './Invite.tsx'
import { isPut } from './Inbox.tsx'

type Open = NonNullable<State['open']>

export function Mail({ open }: { open: Open }) {
  const { id, row } = open
  const theme = useTheme()
  const [thread, setThread] = useState<Thread | null>(null)
  const changed = useApp((s) => s.version)

  useEffect(() => {
    let stale = false
    void source.thread(id).then((found) => !stale && found && setThread(found))
    return () => {
      stale = true
    }
  }, [id, changed])

  const last = thread?.messages.at(-1)
  const code = last && !last.mine ? codeIn(row.subject, last.text) : ''
  // What was tapped counts right away, until the mail itself says the same.
  const [put, setPut] = useState<boolean | null>(null)
  const known = thread?.starred ?? row.starred
  if (put === known) setPut(null)
  const starred = put ?? known
  const role = thread?.role ?? row.role
  const leave = (action: Action) => () => closeMail(() => void act([id], action))
  return (
    <View style={[styles.fill, { backgroundColor: theme.sheet }]}>
      <Top
        left={<IconButton icon="back" label="Back" onPress={() => closeMail()} />}
        right={
          <>
            {isPut(role) ? (
              <IconButton icon="inbox" label="Move to the inbox" onPress={leave('inbox')} />
            ) : (
              <IconButton icon="archive" label="Archive" onPress={leave('archive')} />
            )}
            {role !== 'trash' && (
              <IconButton icon="trash" label="Move to Trash" onPress={leave('trash')} />
            )}
            <IconButton
              icon="clock"
              label="Snooze"
              onPress={() =>
                askSnooze(
                  [id],
                  undefined,
                  thread?.snoozed ? () => closeMail(() => void snooze([id], 0)) : undefined,
                )
              }
            />
            <IconButton
              icon="more"
              label="More"
              onPress={() => thread && set({ sheet: { kind: 'more', thread } })}
            />
          </>
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <View style={styles.subject}>
          <View style={styles.fill}>
            <Text kind="title" accessibilityRole="header" selectable>
              {row.subject}
            </Text>
            {(thread?.label || !!thread?.snoozed) && (
              <View style={styles.signs}>
                {thread.label && <Chip name={thread.label.name} tint={thread.label.tint} />}
                {!!thread.snoozed && <Chip name={`Back ${when(thread.snoozed)}`} tint="gray" />}
              </View>
            )}
          </View>
          <IconButton
            icon="star"
            label={starred ? 'Remove the star' : 'Star'}
            color={starred ? 'gold' : 'off'}
            onPress={() => {
              tick()
              setPut(!starred)
              star(id, !starred)
            }}
          />
        </View>
        {thread && last ? (
          <>
            {!!code && last.verdict === 'ok' && (
              <View style={styles.code}>
                <CodeCard code={code} />
              </View>
            )}
            <Parts thread={thread} />
            <Related row={row} />
          </>
        ) : (
          <Lines />
        )}
      </ScrollView>
      <Answers open={open} thread={thread} />
    </View>
  )
}

function Chip({ name, tint }: { name: string; tint: Parameters<typeof tintOf>[0] }) {
  const { ground, word } = tintOf(tint, useTheme().dark)
  return (
    <View style={[styles.chip, { backgroundColor: ground }]}>
      <Text kind="small" weight={600} style={{ color: word }}>
        {name}
      </Text>
    </View>
  )
}

/** Answering stands below the mail, always in reach. */
function Answers({ open, thread }: { open: Open; thread: Thread | null }) {
  const theme = useTheme()
  const under = useUnder()
  const { row } = open
  const [copied, copy] = useCopied(row.code)
  const last = thread?.messages.at(-1)
  const many = !!last && last.to.length + last.cc.length > 1
  const follow = row.task?.kind === 'follow'
  // Nobody should answer a mail that isn’t safe.
  if (row.verdict !== 'ok' && thread?.messages.some((one) => one.verdict !== 'ok'))
    return <View style={{ height: under }} />
  const say = (how: Parameters<typeof answer>[1]) => () => thread && answer(thread, how)
  return (
    <View
      style={[
        styles.answers,
        { paddingBottom: under, height: ANSWER + under, borderColor: theme.line },
      ]}
    >
      <View ref={spot(follow ? 'nudge' : 'reply')} collapsable={false} style={styles.main}>
        <Press
          radius={24}
          color={theme.fill}
          ink={theme.onFill}
          label={row.code ? 'Copy the code' : 'Reply'}
          onPress={row.code ? copy : say(follow ? 'nudge' : 'reply')}
          style={styles.fill}
        >
          {/* Nobody answers a mail with a code, they copy it. */}
          {row.code ? (
            <MainFace
              icon={copied ? 'check' : 'copy'}
              label={copied ? 'Copied' : 'Copy the code'}
            />
          ) : (
            <MainFace icon="reply" label={follow ? 'Remind' : 'Reply'} />
          )}
        </Press>
      </View>
      {many && <Second name="all" text="Reply all" onPress={say('all')} />}
      <Second name="forward" text="Forward" onPress={say('forward')} />
    </View>
  )
}

function Second({ name, text, onPress }: { name: string; text: string; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Press
      ref={spot(name)}
      radius={24}
      color={theme.tone}
      ink={theme.onTone}
      label={text}
      onPress={onPress}
      style={styles.second}
    >
      <MainFace label={text} color="onTone" />
    </Press>
  )
}

/** All mails of the conversation. In a long one the middle is a pile, until somebody wants to see it. */
function Parts({ thread }: { thread: Thread }) {
  const { messages } = thread
  const [all, setAll] = useState(messages.length < 5)
  const old = messages.slice(0, -1)
  const shown = all ? old : [old[0]!, old.at(-1)!]
  const last = messages.at(-1)!
  return (
    <View style={styles.parts}>
      {shown.map((one, n) => (
        <View key={one.id} style={styles.gap}>
          {!all && n === 1 && <Pile count={old.length - 2} onPress={() => setAll(true)} />}
          <Part message={one} thread={thread} />
        </View>
      ))}
      <Part key={last.id} message={last} thread={thread} last />
    </View>
  )
}

function Pile({ count, onPress }: { count: number; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Press onPress={onPress} radius={12} color={theme.inner} label={`${count} more mails`}>
      <View style={styles.pile}>
        <Text kind="small" color="dim">{`${count} more`}</Text>
      </View>
    </Press>
  )
}

const names = (some: { name: string; address: string }[], own: Set<string>) =>
  some.map((one) => (own.has(one.address) ? 'you' : nameOf(one))).join(', ')

/** One mail: white paper with one fine edge. An old one is a single line until it is opened. */
function Part({ message, thread, last }: { message: Message; thread: Thread; last?: boolean }) {
  const theme = useTheme()
  const accounts = useApp((s) => s.accounts)
  const own = useMemo(() => new Set(accounts.map((one) => one.email)), [accounts])
  const [open, setOpen] = useState(!!last)
  const { from, to, cc, date, mine, text, attachments, verdict, why } = message
  const wary = verdict !== 'ok'
  const [shown, setShown] = useState(!wary)
  // Somebody has said that it is fine.
  const [was, setWas] = useState(wary)
  if (was !== wary) {
    setWas(wary)
    setShown(!wary)
  }
  const [who, setWho] = useState(false)
  const name = mine ? 'You' : nameOf(from)
  const site = thread.site && !mine && !wary ? thread.site : ''
  return (
    <View
      style={[
        styles.part,
        { backgroundColor: theme.sheet, borderColor: wary ? theme.errorRim : theme.rim },
      ]}
    >
      <Fold open={!open} still={!last}>
        <Press
          label={`${name}, ${short(date)}, open`}
          state={{ expanded: false }}
          onPress={() => setOpen(true)}
        >
          <View style={styles.shut}>
            <Text kind="line" numberOfLines={1}>
              {name}
            </Text>
            <Text kind="line" weight={400} color="faint" numberOfLines={1} style={styles.fill}>
              {text.replace(/\s+/g, ' ')}
            </Text>
            <Text kind="small" color="faint">
              {short(date)}
            </Text>
          </View>
        </Press>
      </Fold>
      <Fold open={open} still={!!last}>
        {wary && (
          <Warning
            title={titleOf(verdict, why, thread.role === 'junk')}
            why={why}
            address={from.address}
            shown={shown}
            onShow={() => setShown(!shown)}
            junk={thread.role === 'junk'}
            id={thread.id}
          />
        )}
        <Fold open={shown} still={shown}>
          <Press
            label={`From ${name}, ${long(date)}, details`}
            state={{ expanded: who }}
            onPress={() => setWho(!who)}
          >
            <View style={[styles.head, wary && { borderTopWidth: 1, borderColor: theme.line }]}>
              {!!site && <Brand site={site} size={34} />}
              <View style={styles.fill}>
                <Text kind="strong" weight={600} numberOfLines={1}>
                  {name}
                </Text>
                <View style={styles.to}>
                  <Text kind="small" color="dim" numberOfLines={1} style={styles.shrink}>
                    {`to ${names([...to, ...cc], own)}`}
                  </Text>
                  <Arrow open={who} size={14} />
                </View>
              </View>
              <Text kind="small" color="dim" style={styles.when}>
                {short(date)}
              </Text>
            </View>
          </Press>
          <Fold open={who}>
            <View style={[styles.details, { backgroundColor: theme.inner }]}>
              {[
                ['From', from.address],
                ['To', to.map((one) => one.address).join('\n')],
                ...(cc.length ? [['Cc', cc.map((one) => one.address).join('\n')]] : []),
                ['Date', isToday(date) ? `Today, ${long(date)}` : long(date)],
              ].map(([label, value]) => (
                <View key={label} style={styles.detail}>
                  <Text kind="small" color="dim" style={styles.label}>
                    {label}
                  </Text>
                  <Text kind="small" selectable style={styles.fill}>
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          </Fold>
          <Invite message={message} />
          <Body message={message} />
          {!!last && thread.list !== '' && <Leave thread={thread} from={nameOf(from)} />}
          <Files files={attachments} />
          {!last && (
            <View style={[styles.do, { borderColor: theme.line }]}>
              <Do icon="reply" text="Reply" onPress={() => answer(thread, 'reply')} />
              <Do icon="up" text="Fold up" onPress={() => setOpen(false)} />
            </View>
          )}
        </Fold>
      </Fold>
    </View>
  )
}

/** What one can do with an older mail. */
function Do({ icon, text, onPress }: { icon: 'reply' | 'up'; text: string; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Press onPress={onPress} radius={13} label={text} style={styles.fill}>
      <View style={styles.one}>
        <Icon name={icon} size={17} color={theme.dim} />
        <Text kind="label">{text}</Text>
      </View>
    </Press>
  )
}

const NAMED = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+?(?=[.\s]|$))/

/** Stands in place of a mail that isn’t safe: what is wrong, and what one can do. */
function Warning({
  title,
  why,
  address,
  shown,
  onShow,
  junk,
  id,
}: {
  title: string
  why: string[]
  address: string
  shown: boolean
  onShow: () => void
  junk: boolean
  id: string
}) {
  const theme = useTheme()
  return (
    <View style={styles.warning} accessibilityRole="alert">
      <Icon name="warning" size={26} color={theme.error} />
      <Text kind="head" style={styles.wrong}>
        {title}
      </Text>
      {why.map((one) => (
        <Text key={one} weight={400} color="dim">
          {one.split(NAMED).map((part, n) =>
            n % 2 ? (
              <Text key={n} weight={600}>
                {part}
              </Text>
            ) : (
              part
            ),
          )}
        </Text>
      ))}
      <Text weight={400} color="dim">
        It came from{' '}
        <Text weight={600} color="error">
          {address}
        </Text>
      </Text>
      <View style={styles.choices}>
        {junk ? (
          <Button
            look="danger"
            icon="trash"
            text="Trash"
            onPress={() => closeMail(() => void act([id], 'trash'))}
          />
        ) : (
          <Button
            look="danger"
            icon="octagon"
            text="Move to Spam"
            onPress={() => closeMail(() => void act([id], 'junk'))}
          />
        )}
        <Button
          look="quiet"
          text={junk ? 'Not spam' : 'It’s fine'}
          onPress={() =>
            junk ? closeMail(() => void act([id], 'inbox')) : void act([id], 'trust', true)
          }
        />
      </View>
      <View style={styles.show}>
        <Press onPress={onShow} radius={13} state={{ expanded: shown }} label="Show the mail">
          <View style={styles.eye}>
            <Icon name={shown ? 'hide' : 'eye'} size={18} color={theme.dim} />
            <Text kind="label" color="dim">
              {shown ? 'Hide the mail' : 'Show the mail'}
            </Text>
          </View>
        </Press>
      </View>
    </View>
  )
}

function Leave({ thread, from }: { thread: Thread; from: string }) {
  const theme = useTheme()
  const left = thread.list === 'left'
  return (
    <View style={[styles.leave, { borderColor: theme.line }]}>
      <Text kind="label" weight={400} color="dim" style={styles.fill}>
        {left ? 'You left this newsletter' : 'Had enough of these?'}
      </Text>
      {left ? (
        <Icon name="check" size={18} color={theme.dim} />
      ) : (
        <Button
          text="Unsubscribe"
          onPress={() => {
            void source.leave(thread.id).then((url) => {
              if (url) void Linking.openURL(url).catch(fails)
              else say(`You left ${from}`)
            }, fails)
          }}
        />
      )}
    </View>
  )
}

/** Other mails of the same sender. */
function Related({ row }: { row: ThreadRow }) {
  const theme = useTheme()
  const [rows, setRows] = useState<ThreadRow[]>([])
  const landed = useLanded()
  useEffect(() => {
    let stale = false
    if (landed && row.verdict === 'ok' && !row.mine)
      void source.search(row.accountId, `from:${row.address}`).then((found) => {
        if (!stale) setRows(found.filter((one) => one.id !== row.id).slice(0, 3))
      })
    return () => {
      stale = true
    }
  }, [row, landed])
  if (!rows.length) return null
  return (
    <View style={styles.related}>
      <Text kind="head" numberOfLines={1} style={styles.more} accessibilityRole="header">
        {`More from ${row.sender}`}
      </Text>
      {rows.map((one, n) => (
        <View key={one.id}>
          {n > 0 && <View style={[styles.line, { backgroundColor: theme.line }]} />}
          <Press onPress={() => openRow(one)} radius={14} label={one.subject}>
            <View style={styles.other}>
              <Text weight={one.unread ? 600 : 500} numberOfLines={1} style={styles.fill}>
                {one.subject}
              </Text>
              <Text kind="small" color="faint">
                {short(one.date)}
              </Text>
            </View>
          </Press>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  subject: {
    flexDirection: 'row',
    paddingLeft: SIDE + 4,
    paddingRight: 6,
    paddingTop: 8,
    paddingBottom: 14,
  },
  signs: { flexDirection: 'row', gap: 6, paddingTop: 8 },
  answers: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderTopWidth: 1,
  },
  main: { flex: 1.25, height: 48 },
  second: { flex: 1, height: 48 },
  chip: {
    height: 24,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 9,
    borderCurve: 'continuous',
  },
  code: { paddingHorizontal: 10, paddingBottom: 8 },
  parts: { paddingHorizontal: 10, gap: 8 },
  gap: { gap: 8 },
  pile: { height: 32, alignItems: 'center', justifyContent: 'center' },
  part: { borderWidth: 1, borderRadius: CARD, borderCurve: 'continuous', overflow: 'hidden' },
  shut: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: SIDE,
  },
  head: {
    flexDirection: 'row',
    gap: 11,
    paddingHorizontal: SIDE,
    paddingTop: 13,
    paddingBottom: 11,
  },
  to: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  when: { lineHeight: 22 },
  details: {
    marginHorizontal: 10,
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderCurve: 'continuous',
    gap: 4,
  },
  detail: { flexDirection: 'row' },
  label: { width: 48 },
  do: { flexDirection: 'row', borderTopWidth: 1, padding: 4 },
  one: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  warning: { paddingHorizontal: SIDE, paddingTop: 18, paddingBottom: 6, gap: 2 },
  wrong: { paddingTop: 8, paddingBottom: 2 },
  choices: { flexDirection: 'row', gap: 8, paddingTop: 16 },
  show: { flexDirection: 'row', marginLeft: -12, paddingTop: 4 },
  eye: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12 },
  leave: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    borderTopWidth: 1,
    paddingLeft: SIDE,
    paddingRight: 10,
  },
  related: { paddingTop: 34, paddingHorizontal: 6 },
  more: { paddingHorizontal: 14, paddingBottom: 4 },
  line: { height: 1, marginHorizontal: 14 },
  other: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
  },
})
