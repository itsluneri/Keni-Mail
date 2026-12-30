import { useEffect, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import Animated, { useSharedValue } from 'react-native-reanimated'
import { long, short, size, when } from '../data/format.ts'
import { nameOf } from '../data/people.ts'
import { codeIn } from '../data/sense.ts'
import { closeMail, say, set, source, useApp, type State } from '../data/store.ts'
import type { Attachment, Message, Thread } from '../data/types.ts'
import { MailNav } from '../shell/Nav.tsx'
import { Top, useTop } from '../shell/Top.tsx'
import { useScroll } from '../shell/stage.ts'
import { BIG, INSET, PAGE, PANEL, SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Arrow } from '../ui/Arrow.tsx'
import { Round } from '../ui/Button.tsx'
import { CodeCard } from '../ui/Code.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { Group } from '../ui/Item.tsx'
import { Loader } from '../ui/Loader.tsx'
import { Press } from '../ui/Press.tsx'
import { Text } from '../ui/Text.tsx'
import { useEnd } from './MailList.tsx'

export function Mail({ open }: { open: NonNullable<State['open']> }) {
  const {
    id,
    row: { subject },
  } = open
  const theme = useTheme()
  const top = useTop()
  const end = useEnd()
  const y = useSharedValue(0)
  const onScroll = useScroll(y)
  const [thread, setThread] = useState<Thread | null>(null)
  const changed = useApp((s) => s.version)
  const [tall, setTall] = useState(60)

  useEffect(() => {
    let stale = false
    void source.thread(id).then((found) => !stale && found && setThread(found))
    return () => {
      stale = true
    }
  }, [id, changed])

  const last = thread?.messages.at(-1)
  const code = last && !last.mine ? codeIn(subject, last.text) : ''
  return (
    <View style={[styles.fill, { backgroundColor: theme.page, paddingTop: top - 3 }]}>
      <View style={[styles.panel, { backgroundColor: theme.panel }]}>
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: end, flexGrow: 1 }}
        >
          <View
            style={styles.subject}
            onLayout={(event) => setTall(event.nativeEvent.layout.height - 20)}
          >
            <Text kind="headline" accessibilityRole="header" selectable>
              {subject}
            </Text>
            {!!thread?.snoozed && <Text color="dim">{`Back ${when(thread.snoozed)}`}</Text>}
          </View>
          {thread && last ? (
            <>
              {thread.messages.length > 1 && <Earlier messages={thread.messages.slice(0, -1)} />}
              {!!code && (
                <View style={styles.code}>
                  <CodeCard code={code} />
                </View>
              )}
              <Letter key={last.id} message={last} />
              {!!thread.list && <Leave thread={thread} from={nameOf(last.from)} />}
            </>
          ) : (
            <View style={styles.middle}>
              <Loader />
            </View>
          )}
        </Animated.ScrollView>
      </View>
      <Top
        bare
        title={subject}
        y={y}
        at={tall}
        left={<Round icon="back" label="Back" onPress={() => closeMail()} />}
        right={
          <Round
            icon="more"
            label="More"
            onPress={() => thread && set({ sheet: { kind: 'more', thread } })}
          />
        }
      />
      <MailNav open={open} />
    </View>
  )
}

/** Everything before the last mail, folded into one line until someone wants it. */
function Earlier({ messages }: { messages: Message[] }) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const text = `${messages.length} earlier ${messages.length === 1 ? 'mail' : 'mails'}`
  return (
    <View style={styles.earlier}>
      <Press
        radius={BIG}
        held={12}
        color={theme.inner}
        onPress={() => setOpen(!open)}
        state={{ expanded: open }}
        label={text}
      >
        <View style={styles.row}>
          <Text style={styles.fill}>{text}</Text>
          <Arrow open={open} />
        </View>
      </Press>
      <Fold open={open}>
        <View style={styles.old}>
          {messages.map((message) => (
            <Letter key={message.id} message={message} old />
          ))}
        </View>
      </Fold>
    </View>
  )
}

const names = ({ to, cc }: Message) => [...to, ...cc].map(nameOf).join(', ')

/** A mail lies open on the panel, with nothing around it. */
function Letter({ message, old }: { message: Message; old?: boolean }) {
  const theme = useTheme()
  const [who, setWho] = useState(false)
  const { from, to, cc, date, mine, text, attachments } = message
  const paddingHorizontal = old ? PAGE - SIDE : PAGE
  return (
    <View style={old && [styles.oldLetter, { borderColor: theme.line }]}>
      <Press
        onPress={() => setWho(!who)}
        state={{ expanded: who }}
        label={`${mine ? 'You' : nameOf(from)}, ${long(date)}`}
      >
        <View style={[styles.from, { paddingHorizontal }]}>
          <View style={styles.fill}>
            <View style={styles.name}>
              <Text kind="strong" weight={500} numberOfLines={1} style={styles.shrink}>
                {mine ? 'You' : nameOf(from)}
              </Text>
              <Arrow open={who} size={16} />
            </View>
            <Text kind="small" color="dim" numberOfLines={1}>
              {mine ? `to ${names(message)}` : from.address}
            </Text>
          </View>
          <Text kind="small" color="dim" style={styles.when}>
            {short(date)}
          </Text>
        </View>
      </Press>
      <Fold open={who}>
        <View style={[styles.who, { paddingHorizontal }]}>
          {[
            ...(mine ? [['From', from.address]] : []),
            ['To', to.map((one) => one.address).join(', ')],
            ...(cc.length ? [['Cc', cc.map((one) => one.address).join(', ')]] : []),
            ['Date', long(date)],
          ].map(([label, value]) => (
            <View key={label} style={styles.line}>
              <Text color="dim" style={styles.whoLabel}>
                {label}
              </Text>
              <Text selectable style={styles.fill}>
                {value}
              </Text>
            </View>
          ))}
        </View>
      </Fold>
      <View style={[styles.text, { paddingHorizontal }]}>
        <Body text={text} />
        <Files files={attachments} />
      </View>
    </View>
  )
}

function Leave({ thread, from }: { thread: Thread; from: string }) {
  const theme = useTheme()
  const left = thread.list === 'left'
  return (
    <View style={styles.leave}>
      <Press
        radius={BIG}
        held={12}
        color={theme.inner}
        disabled={left}
        onPress={() => {
          void source.leave(thread.id)
          say(`You left ${from}`)
        }}
      >
        <View style={styles.row}>
          <Icon name={left ? 'check' : 'leave'} color={theme.text} />
          <Text>{left ? 'You left this newsletter' : 'Unsubscribe'}</Text>
        </View>
      </Press>
    </View>
  )
}

const LINK = /(https?:\/\/\S+)/g

function Body({ text }: { text: string }) {
  return (
    <Text kind="body" selectable>
      {text.split(LINK).map((part, n) =>
        n % 2 ? (
          <Text
            key={n}
            kind="body"
            color="accent"
            accessibilityRole="link"
            onPress={() => void Linking.openURL(part)}
          >
            {part.replace(/^https?:\/\//, '')}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  )
}

export const fileIcon = (type: string): IconName => (type.startsWith('image/') ? 'image' : 'draft')

function Files({ files }: { files: Attachment[] }) {
  const theme = useTheme()
  if (!files.length) return null
  return (
    <View style={styles.files}>
      <Group color="inner">
        {files.map((file) => (
          <Press
            key={file.id}
            onPress={() =>
              say(source.demo ? 'This file is made up, there is nothing to open' : file.name)
            }
            label={`${file.name}, ${size(file.size)}`}
          >
            <View style={styles.row}>
              <Icon name={fileIcon(file.type)} color={theme.text} />
              <Text numberOfLines={1} style={styles.fill}>
                {file.name}
              </Text>
              <Text kind="small" color="dim">
                {size(file.size)}
              </Text>
            </View>
          </Press>
        ))}
      </Group>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  panel: {
    flex: 1,
    borderTopLeftRadius: PANEL,
    borderTopRightRadius: PANEL,
    overflow: 'hidden',
  },
  subject: { paddingHorizontal: PAGE, paddingTop: 26, paddingBottom: 18, gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: INSET,
  },
  code: { paddingHorizontal: SIDE, paddingBottom: 12 },
  earlier: { paddingHorizontal: SIDE, paddingBottom: 14 },
  old: { paddingTop: 6 },
  oldLetter: { borderBottomWidth: 1 },
  from: { flexDirection: 'row', gap: 10, paddingVertical: 8 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1 },
  when: { lineHeight: 22 },
  text: { paddingTop: 4, paddingBottom: 20 },
  who: { paddingTop: 2, paddingBottom: 14, gap: 6 },
  whoLabel: { width: 44 },
  files: { paddingTop: 20, marginHorizontal: SIDE - PAGE },
  leave: { paddingHorizontal: SIDE, paddingTop: 4 },
})
