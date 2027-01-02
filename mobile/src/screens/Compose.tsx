import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Image, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { size, when } from '../data/format.ts'
import { nameOf, person } from '../data/people.ts'
import { WAYS, pickFiles, type Way } from '../data/pick.ts'
import {
  closeDraft,
  get,
  quoteLine,
  send,
  sendLater,
  set,
  signatureOf,
  source,
  useApp,
} from '../data/store.ts'
import type { Address, Draft, DraftFile, Template } from '../data/types.ts'
import { useUnder } from '../shell/Nav.tsx'
import { useLanded } from '../shell/landed.ts'
import { leaving } from '../shell/stage.ts'
import { Top } from '../shell/Top.tsx'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button, IconButton } from '../ui/Button.tsx'
import { Arrow } from '../ui/Arrow.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Input } from '../ui/Input.tsx'
import { Item } from '../ui/Item.tsx'
import { MakerLogo, makerOf } from '../ui/Logo.tsx'
import { Press } from '../ui/Press.tsx'
import { Text, typeOf } from '../ui/Text.tsx'
import { yes } from '../ui/buzz.ts'
import { usePresence } from '../ui/presence.ts'
import { cursorTo, type InputRef } from '../ui/refs.ts'
import { FileSign } from './Files.tsx'

/** What stands in front of To, Cc and From has the same width, so all of them start on one line. */
const NAME = 52

/** Back asks the open page to close itself, so nothing that was written gets lost. */
export const closer: { current: (() => void) | null } = { current: null }

export function Compose({ start }: { start: Draft }) {
  const theme = useTheme()
  const under = useUnder()
  const accounts = useApp((s) => s.accounts)
  const [draft, setDraft] = useState(start)
  const [typed, setTyped] = useState('')
  const [copies, setCopies] = useState(start.cc.length + start.bcc.length > 0)
  const [quote, setQuote] = useState(false)
  const words = useRef<InputRef>(null)
  const edit = (patch: Partial<Draft>) => setDraft((now) => ({ ...now, ...patch }))
  const { height } = useReanimatedKeyboardAnimation()
  const room = useSharedValue(0)
  // The keyboard leaves together with the page. Nothing in it has to make room for that anymore.
  const above = useAnimatedStyle(() => {
    if (!leaving.get()) room.set(Math.max(0, -height.get()))
    return { height: under + 20 + room.get() }
  })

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

  // The keyboard comes once the page has.
  const landed = useLanded()
  useEffect(() => {
    if (landed && start.to.length) goOn()
  }, [start, landed])

  const ready = draft.to.length > 0 || !!person(typed)
  const title = draft.quote ? (draft.threadId ? 'Reply' : 'Forward') : 'New mail'
  const from = accounts.find((one) => one.id === draft.accountId)
  const own = signatureOf(draft.accountId)

  const [templates, setTemplates] = useState<Template[]>([])
  useEffect(() => {
    void source.templates().then(setTemplates, () => {})
  }, [])
  const insert = () =>
    set({
      sheet: {
        kind: 'choose',
        title: 'Insert a template',
        value: '',
        options: templates.map((one) => ({ value: String(one.id), text: one.name, icon: 'text' })),
        pick: (id) => {
          const found = templates.find((one) => String(one.id) === id)
          if (!found) return
          const first = draft.to[0]?.name.split(' ')[0] ?? ''
          const text = found.text.replace(/ ?\{name\}/g, first ? ` ${first}` : '').trimStart()
          setDraft((now) => ({
            ...now,
            subject: now.subject || found.subject,
            text: now.text.trim() ? `${now.text.trimEnd()}\n\n${text}` : text,
          }))
        },
      },
    })

  const attach = () => {
    Keyboard.dismiss()
    set({
      sheet: {
        kind: 'choose',
        title: 'Add',
        options: [
          ...WAYS,
          ...(templates.length
            ? [{ value: 'template', text: 'A template', icon: 'text' as const }]
            : []),
        ],
        value: '',
        pick: (way) => {
          if (way === 'template') return insert()
          void pickFiles(way as Way).then((files) => {
            if (!files.length) return
            setDraft((now) => {
              const here = new Set(now.files.map((one) => one.uri))
              return { ...now, files: [...now.files, ...files.filter((one) => !here.has(one.uri))] }
            })
          })
        },
      },
    })
  }
  const later = () => {
    Keyboard.dismiss()
    set({
      sheet: { kind: 'when', title: 'Send later', pick: (at) => void sendLater(whole(), at) },
    })
  }
  const change = () => {
    Keyboard.dismiss()
    set({
      sheet: {
        kind: 'choose',
        title: 'Send from',
        options: accounts.flatMap((one) =>
          [one.email, ...one.places].map((text) => ({ value: `${one.id} ${text}`, text })),
        ),
        value: `${draft.accountId} ${draft.place ?? from?.email}`,
        pick: (value) => {
          const [which = '', address = ''] = value.split(' ')
          const id = Number(which)
          const main = accounts.some((one) => one.id === id && one.email === address)
          // It signs for the new address, unless it was left out or is from somewhere else.
          edit({
            accountId: id,
            place: main ? '' : address,
            ...(draft.signature === own ? { signature: signatureOf(id) } : {}),
          })
        },
      },
    })
  }

  return (
    <View style={[styles.fill, { backgroundColor: theme.sheet }]}>
      <Top
        title={title}
        left={<IconButton icon="close" label="Close" onPress={close} />}
        right={
          <>
            <IconButton icon="attach" label="Add a file" onPress={attach} />
            <IconButton icon="later" label="Send later" disabled={!ready} onPress={later} />
            <View style={styles.send}>
              <Button
                look="main"
                text="Send"
                disabled={!ready}
                onPress={() => {
                  yes()
                  void send(whole())
                }}
              />
            </View>
          </>
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.page}
      >
        {!!draft.leaves && (
          <Field>
            <Text color="accent" style={styles.leaves}>{`Leaves ${when(draft.leaves)}`}</Text>
          </Field>
        )}
        <People
          name="To"
          focus={!start.to.length}
          list={draft.to}
          typed={typed}
          onTyped={setTyped}
          onChange={(to) => edit({ to })}
          end={
            <Press label="Cc and Bcc" radius={12} slop={8} onPress={() => setCopies(!copies)}>
              <View style={styles.copies}>
                <Text kind="label" color="dim">
                  Cc
                </Text>
                <Arrow open={copies} size={15} />
              </View>
            </Press>
          }
        />
        <Fold open={copies} still={copies}>
          <People name="Cc" list={draft.cc} onChange={(cc) => edit({ cc })} />
          <People name="Bcc" list={draft.bcc} onChange={(bcc) => edit({ bcc })} />
        </Fold>
        {from && (accounts.length > 1 || from.places.length > 0) && (
          <Press label={`From ${draft.place || from.email}, tap to change`} onPress={change}>
            <Field name="From" end={<Icon name="down" size={16} color={theme.faint} />}>
              <View style={styles.from}>
                <MakerLogo of={makerOf(from.email)} size={18} />
                <Text numberOfLines={1} style={styles.shrink}>
                  {draft.place || from.email}
                </Text>
              </View>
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
            style={[styles.input, typeOf('strong', 600)]}
          />
        </Field>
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
        <Fold open={!!draft.signature} still={!!draft.signature}>
          <View style={styles.signature}>
            <Text kind="body" color="faint" style={styles.fill}>
              {draft.signature || own}
            </Text>
            <View style={styles.drop}>
              <IconButton
                icon="close"
                color="faint"
                size={17}
                label="Leave out the signature"
                onPress={() => edit({ signature: '' })}
              />
            </View>
          </View>
        </Fold>
        {draft.quote && (
          <View style={styles.quote}>
            <View style={styles.row}>
              <Press
                label={quote ? 'Hide the mail before' : 'Show the mail before'}
                state={{ expanded: quote }}
                radius={9}
                slop={12}
                color={theme.soft}
                onPress={() => setQuote(!quote)}
              >
                <View style={styles.dots}>
                  {[0, 1, 2].map((n) => (
                    <View key={n} style={[styles.dot, { backgroundColor: theme.dim }]} />
                  ))}
                </View>
              </Press>
            </View>
            <Fold open={quote}>
              <View style={[styles.quoted, { borderColor: theme.soft }]}>
                <Text color="dim">{quoteLine(draft.quote)}</Text>
                <Text color="dim" weight={400}>
                  {draft.quote.text}
                </Text>
              </View>
            </Fold>
          </View>
        )}
        <Files files={draft.files} onChange={(files) => edit({ files })} />
        {/* A tap anywhere below goes on writing. */}
        <Pressable accessible={false} style={styles.rest} onPress={goOn} />
        <Animated.View style={above} />
      </ScrollView>
    </View>
  )
}

function Field({ name, end, children }: { name?: string; end?: ReactNode; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View style={[styles.field, { borderColor: theme.line }]}>
      {!!name && (
        <Text color="dim" style={styles.name}>
          {name}
        </Text>
      )}
      <View style={styles.fill}>{children}</View>
      {end && <View style={styles.end}>{end}</View>}
    </View>
  )
}

/** Names as chips, and a place to type the next one. Those one may mean stand below it. */
function People({
  name,
  list,
  onChange,
  typed: given,
  onTyped,
  focus,
  end,
}: {
  name: string
  list: Address[]
  onChange: (list: Address[]) => void
  typed?: string
  onTyped?: (typed: string) => void
  focus?: boolean
  end?: ReactNode
}) {
  const theme = useTheme()
  const [own, setOwn] = useState('')
  const typed = given ?? own
  const setTyped = onTyped ?? setOwn
  const [known, setKnown] = useState<Address[]>([])
  const [here, setHere] = useState(false)
  const field = useRef<InputRef>(null)

  const landed = useLanded()
  useEffect(() => {
    if (focus && landed) field.current?.focus()
  }, [landed])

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
      <Field name={name} end={end}>
        <View style={styles.people}>
          {list.map((one) => (
            <Press
              key={one.address}
              radius={16}
              slop={5}
              color={theme.inner}
              style={styles.chip}
              label={`Remove ${nameOf(one)}`}
              onPress={() => onChange(list.filter((each) => each !== one))}
            >
              <View style={styles.person}>
                <Text kind="label" numberOfLines={1} style={styles.shrink}>
                  {nameOf(one)}
                </Text>
                <Icon name="close" size={13} color={theme.faint} />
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
              // A tap on one of the names below comes right after it.
              setTimeout(() => get().writing && setHere(false), 180)
              add(person(typed))
            }}
            submitBehavior="submit"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={name}
            style={[styles.input, styles.who, typeOf('line')]}
          />
        </View>
      </Field>
      <Fold open={here && known.length > 0}>
        {known.map((one) => (
          <Item
            key={one.address}
            icon="person"
            title={nameOf(one)}
            {...(one.name ? { text: one.address } : {})}
            onPress={() => add(one)}
          />
        ))}
      </Fold>
    </>
  )
}

/** What goes along with the mail. */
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
      {shown.map(({ key, item: { file }, gone, fresh }) => (
        <Fold key={key} open={!gone} still={!fresh} onGone={() => drop(key)}>
          <View style={[styles.file, { backgroundColor: theme.inner }]}>
            {file.type.startsWith('image/') ? (
              <Image source={{ uri: file.uri }} style={styles.picture} />
            ) : (
              <FileSign name={file.name} />
            )}
            <View style={styles.fill}>
              <Text numberOfLines={1} ellipsizeMode="middle">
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
              color="dim"
              size={18}
              label={`Remove ${file.name}`}
              onPress={() => onChange(files.filter((one) => one !== file))}
            />
          </View>
        </Fold>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  page: { flexGrow: 1 },
  field: {
    minHeight: 50,
    flexDirection: 'row',
    marginHorizontal: SIDE,
    borderBottomWidth: 1,
  },
  name: { width: NAME, lineHeight: 49 },
  end: { height: 49, justifyContent: 'center' },
  copies: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    marginRight: -8,
  },
  leaves: { lineHeight: 49 },
  from: { height: 49, flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { minHeight: 49, padding: 0, outlineWidth: 0 },
  people: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  // Room between the rows, and above the first one.
  chip: { marginVertical: 6 },
  person: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 11,
    paddingRight: 9,
    maxWidth: 210,
  },
  who: { flexGrow: 1, flexBasis: 70, width: 70 },
  text: {
    minHeight: 96,
    paddingHorizontal: SIDE,
    paddingTop: 14,
    paddingBottom: 8,
    outlineWidth: 0,
  },
  send: { paddingLeft: 4, paddingRight: 8 },
  signature: { flexDirection: 'row', paddingLeft: SIDE, paddingRight: 4, paddingBottom: 12 },
  /** In line with the first row of it. */
  drop: { marginVertical: -10 },
  rest: { flexGrow: 1, minHeight: 80 },
  quote: { paddingHorizontal: SIDE, paddingTop: 2, paddingBottom: 12 },
  row: { flexDirection: 'row' },
  dots: { height: 20, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 10 },
  dot: { width: 3.5, height: 3.5, borderRadius: 2 },
  quoted: { marginTop: 12, paddingLeft: 13, borderLeftWidth: 2, gap: 8 },
  files: { marginHorizontal: 10 },
  file: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 9,
    marginBottom: 6,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  picture: { width: 40, height: 40, borderRadius: 12 },
})
