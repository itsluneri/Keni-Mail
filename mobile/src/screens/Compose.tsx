import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Image, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { size } from '../data/format.ts'
import { nameOf, person } from '../data/people.ts'
import { WAYS, pickFiles, type Way } from '../data/pick.ts'
import { closeDraft, quoteLine, send, set, source, useApp } from '../data/store.ts'
import type { Address, Draft, DraftFile } from '../data/types.ts'
import { Top, useTop } from '../shell/Top.tsx'
import { BIG, INSET, PAGE, PANEL, SEAM, SIDE, SMALL } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button, IconButton, Round } from '../ui/Button.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Input } from '../ui/Input.tsx'
import { Item } from '../ui/Item.tsx'
import { Press } from '../ui/Press.tsx'
import { Text, typeOf } from '../ui/Text.tsx'
import { tick, yes } from '../ui/buzz.ts'
import { soft } from '../ui/ease.ts'
import { usePresence } from '../ui/presence.ts'
import { cursorTo, type InputRef } from '../ui/refs.ts'
import { fileIcon } from './Mail.tsx'

/** The keyboard comes once the page has. */
const ARRIVE = 340

/** Back asks the open page to close itself, so nothing that was written gets lost. */
export const closer: { current: (() => void) | null } = { current: null }

export function Compose({ start }: { start: Draft }) {
  const theme = useTheme()
  const top = useTop()
  const { bottom } = useSafeAreaInsets()
  const accounts = useApp((s) => s.accounts)
  const [draft, setDraft] = useState(start)
  const [typed, setTyped] = useState('')
  const [copies, setCopies] = useState(start.cc.length + start.bcc.length > 0)
  const [quote, setQuote] = useState(false)
  const words = useRef<InputRef>(null)
  const edit = (patch: Partial<Draft>) => setDraft((now) => ({ ...now, ...patch }))
  const { height } = useReanimatedKeyboardAnimation()
  const above = useAnimatedStyle(() => ({ paddingBottom: Math.max(0, -height.get()) }))

  /** Puts the cursor behind what is already written. */
  const goOn = () => {
    words.current?.focus()
    cursorTo(words.current, draft.text.length)
  }

  const whole = (): Draft => {
    const rest = person(typed)
    return rest ? { ...draft, to: [...draft.to, rest] } : draft
  }
  const close = () => {
    const now = whole()
    void closeDraft(now, now !== start)
  }
  useEffect(() => {
    closer.current = close
    return () => {
      closer.current = null
    }
  })

  useEffect(() => {
    if (!start.to.length) return
    const timer = setTimeout(goOn, ARRIVE)
    return () => clearTimeout(timer)
  }, [start])

  const ready = draft.to.length > 0 || !!person(typed)
  const title = draft.quote ? (draft.threadId ? 'Reply' : 'Forward') : 'New mail'
  const from = accounts.find((one) => one.id === draft.accountId)

  const attach = () => {
    Keyboard.dismiss()
    set({
      sheet: {
        kind: 'choose',
        title: 'Add',
        options: WAYS,
        value: '',
        pick: (way) =>
          void pickFiles(way as Way).then((files) => {
            if (!files.length) return
            setDraft((now) => {
              const here = new Set(now.files.map((one) => one.uri))
              return { ...now, files: [...now.files, ...files.filter((one) => !here.has(one.uri))] }
            })
          }),
      },
    })
  }

  return (
    <Animated.View
      style={[styles.fill, { backgroundColor: theme.page, paddingTop: top - 3 }, above]}
    >
      <Top
        title={title}
        left={<Round icon="close" label="Close" onPress={close} />}
        right={
          <View style={styles.tools}>
            <Round icon="attach" label="Attach a file" onPress={attach} />
            <Button
              tall
              look="main"
              text="Send"
              disabled={!ready}
              onPress={() => {
                yes()
                void send(whole())
              }}
            />
          </View>
        }
      />
      <View style={[styles.panel, { backgroundColor: theme.panel }]}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.page, { paddingBottom: bottom }]}
        >
          <Field
            end={
              <IconButton
                icon={copies ? 'up' : 'down'}
                label={copies ? 'Hide Cc and Bcc' : 'Show Cc and Bcc'}
                onPress={() => setCopies(!copies)}
              />
            }
          >
            <People
              name="To"
              focus={!start.to.length}
              list={draft.to}
              typed={typed}
              onTyped={setTyped}
              onChange={(to) => edit({ to })}
            />
          </Field>
          <Fold open={copies} still={copies}>
            <Field>
              <People name="Cc" list={draft.cc} onChange={(cc) => edit({ cc })} />
            </Field>
            <Field>
              <People name="Bcc" list={draft.bcc} onChange={(bcc) => edit({ bcc })} />
            </Field>
          </Fold>
          {accounts.length > 1 && from && (
            <Press
              label={`From ${from.email}, tap to change`}
              onPress={() => {
                tick()
                const at = accounts.findIndex((one) => one.id === draft.accountId)
                const next = accounts[(at + 1) % accounts.length]!
                // It signs for the new address, unless it was left out or is from somewhere else.
                const own = draft.signature === from.signature
                edit({ accountId: next.id, ...(own ? { signature: next.signature } : {}) })
              }}
            >
              <Field>
                <Text color="dim" numberOfLines={1} style={styles.from}>
                  {`From ${from.email}`}
                </Text>
              </Field>
            </Press>
          )}
          <Field>
            <Input
              value={draft.subject}
              onChangeText={(subject) => edit({ subject })}
              placeholder="Subject"
              accessibilityLabel="Subject"
              returnKeyType="next"
              onSubmitEditing={() => words.current?.focus()}
              style={[styles.input, typeOf('strong', 500)]}
            />
          </Field>
          <Files files={draft.files} onChange={(files) => edit({ files })} />
          <View style={styles.paper}>
            <Input
              ref={words}
              multiline
              value={draft.text}
              onChangeText={(text) => edit({ text })}
              placeholder="Write something"
              accessibilityLabel="Mail"
              textAlignVertical="top"
              scrollEnabled={false}
              style={[styles.text, typeOf('body')]}
            />
            {!!draft.signature && (
              <View style={styles.signature}>
                <Text kind="body" color="dim" style={styles.fill}>
                  {draft.signature}
                </Text>
                <View style={styles.drop}>
                  <IconButton
                    icon="close"
                    color="faint"
                    label="Leave out the signature"
                    onPress={() => edit({ signature: '' })}
                  />
                </View>
              </View>
            )}
            {draft.quote && (
              <View style={styles.quote}>
                <Press
                  radius={BIG}
                  held={14}
                  color={theme.inner}
                  onPress={() => setQuote(!quote)}
                  state={{ expanded: quote }}
                >
                  <View style={styles.quoteHead}>
                    <Text kind="label" color="dim" numberOfLines={1} style={styles.fill}>
                      {quoteLine(draft.quote)}
                    </Text>
                    <Icon name={quote ? 'up' : 'down'} size={20} color={theme.dim} />
                  </View>
                  <Fold open={quote}>
                    <Text color="dim" style={styles.quoteText}>
                      {draft.quote.text}
                    </Text>
                  </Fold>
                </Press>
              </View>
            )}
            {/* A tap anywhere below goes on writing. */}
            <Pressable accessible={false} style={styles.rest} onPress={goOn} />
          </View>
        </ScrollView>
      </View>
    </Animated.View>
  )
}

function Field({ end, children }: { end?: ReactNode; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View style={[styles.field, { borderColor: theme.line }]}>
      <View style={styles.fill}>{children}</View>
      {end && <View style={styles.end}>{end}</View>}
    </View>
  )
}

/** Names as chips, and a place to type the next one. */
function People({
  name,
  list,
  onChange,
  typed: given,
  onTyped,
  focus,
}: {
  name: string
  list: Address[]
  onChange: (list: Address[]) => void
  typed?: string
  onTyped?: (typed: string) => void
  focus?: boolean
}) {
  const theme = useTheme()
  const [own, setOwn] = useState('')
  const typed = given ?? own
  const setTyped = onTyped ?? setOwn
  const [known, setKnown] = useState<Address[]>([])
  const [here, setHere] = useState(false)
  const field = useRef<InputRef>(null)

  useEffect(() => {
    if (!focus) return
    const timer = setTimeout(() => field.current?.focus(), ARRIVE)
    return () => clearTimeout(timer)
  }, [focus])

  useEffect(() => {
    let stale = false
    void source.people(typed).then((found) => {
      if (!stale)
        setKnown(found.filter((one) => !list.some((each) => each.address === one.address)))
    })
    return () => {
      stale = true
    }
  }, [typed, list])

  const add = (who: Address | null) => {
    if (!who) return
    setTyped('')
    if (!list.some((one) => one.address === who.address)) onChange([...list, who])
  }
  return (
    <>
      <View style={styles.people}>
        {list.map((one) => (
          <Press
            key={one.address}
            radius={10}
            held={6}
            style={styles.chip}
            color={theme.soft}
            label={`Remove ${nameOf(one)}`}
            onPress={() => onChange(list.filter((each) => each !== one))}
          >
            <View style={styles.person}>
              <Text kind="label" numberOfLines={1} style={styles.shrink}>
                {nameOf(one)}
              </Text>
              <Icon name="close" size={14} color={theme.dim} />
            </View>
          </Press>
        ))}
        <Input
          ref={field}
          value={typed}
          onChangeText={(text) =>
            /[,;\s]$/.test(text) && person(text) ? add(person(text)) : setTyped(text)
          }
          onSubmitEditing={() => add(person(typed))}
          onFocus={() => setHere(true)}
          onBlur={() => {
            setHere(false)
            add(person(typed))
          }}
          submitBehavior="submit"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={name}
          placeholder={list.length ? '' : name}
          style={[styles.input, styles.who, typeOf('strong', 400)]}
        />
      </View>
      <Fold open={here && known.length > 0 && typed.length > 0}>
        <View style={styles.known}>
          {known.map((one) => (
            <Item
              key={one.address}
              title={one.name || one.address}
              text={one.name ? one.address : ''}
              onPress={() => add(one)}
            />
          ))}
        </View>
      </Fold>
    </>
  )
}

const SHAPE = soft(
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
)

/** What goes along with the mail, as cards that belong together. */
function Files({
  files,
  onChange,
}: {
  files: DraftFile[]
  onChange: (files: DraftFile[]) => void
}) {
  const theme = useTheme()
  const [items, setItems] = useState(() => files.map((file) => ({ key: file.uri, file })))
  if (items.length !== files.length || items.some((one, n) => one.file !== files[n]))
    setItems(files.map((file) => ({ key: file.uri, file })))
  const [shown, drop] = usePresence(items, 'files')
  return (
    <View style={styles.files}>
      {shown.map(({ key, item: { file }, gone, fresh }, n) => {
        const over = n ? SMALL : BIG
        const under = n < shown.length - 1 ? SMALL : BIG
        const shape = {
          borderTopLeftRadius: over,
          borderTopRightRadius: over,
          borderBottomLeftRadius: under,
          borderBottomRightRadius: under,
        }
        return (
          <Fold key={key} open={!gone} still={!fresh} onGone={() => drop(key)}>
            <Animated.View style={[styles.file, { backgroundColor: theme.inner }, shape, SHAPE]}>
              <View style={[styles.thumb, { backgroundColor: theme.soft }]}>
                {file.type.startsWith('image/') ? (
                  <Image source={{ uri: file.uri }} style={styles.picture} />
                ) : (
                  <Icon name={fileIcon(file.type)} color={theme.text} />
                )}
              </View>
              <View style={styles.fill}>
                <Text kind="label" numberOfLines={1} ellipsizeMode="middle">
                  {file.name}
                </Text>
                {file.size > 0 && (
                  <Text kind="small" color="dim">
                    {size(file.size)}
                  </Text>
                )}
              </View>
              <IconButton
                icon="close"
                label={`Remove ${file.name}`}
                onPress={() => onChange(files.filter((one) => one !== file))}
              />
            </Animated.View>
          </Fold>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  tools: { flexDirection: 'row', gap: 6 },
  panel: {
    flex: 1,
    borderTopLeftRadius: PANEL,
    borderTopRightRadius: PANEL,
    overflow: 'hidden',
  },
  page: { paddingTop: 6, flexGrow: 1 },
  field: { minHeight: 54, flexDirection: 'row', marginHorizontal: PAGE, borderBottomWidth: 1 },
  end: { height: 53, justifyContent: 'center', marginRight: -12 },
  from: { paddingVertical: 16 },
  input: { minHeight: 53, padding: 0, outlineWidth: 0 },
  chip: { marginVertical: 10 },
  people: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
  person: {
    height: 33,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 12,
    paddingRight: 10,
    maxWidth: 220,
  },
  who: { flexGrow: 1, flexBasis: 80, width: 80 },
  known: { marginLeft: 2 - INSET, marginRight: -44, paddingBottom: 6 },
  files: { marginHorizontal: SIDE, paddingTop: 8 },
  file: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 9,
    paddingRight: 5,
    marginBottom: SEAM,
  },
  thumb: {
    width: 42,
    height: 42,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  picture: { width: 42, height: 42 },
  paper: { flexGrow: 1 },
  text: {
    minHeight: 98,
    paddingHorizontal: PAGE,
    paddingTop: 16,
    paddingBottom: 8,
    outlineWidth: 0,
  },
  signature: { flexDirection: 'row', paddingLeft: PAGE, paddingRight: 8, paddingBottom: 8 },
  /** In line with the first row of it. */
  drop: { marginVertical: -10 },
  rest: { flexGrow: 1, minHeight: 140 },
  quote: { padding: SIDE },
  quoteHead: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: INSET,
  },
  quoteText: { paddingHorizontal: INSET, paddingBottom: 14 },
})
