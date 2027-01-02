import { useEffect, useRef, useState } from 'react'
import { Image, ScrollView, StyleSheet, View } from 'react-native'
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { placeOf } from '../data/boxes.ts'
import { moments } from '../data/format.ts'
import {
  act,
  allBoxes,
  allowNotifications,
  answer,
  askMove,
  closeMail,
  fails,
  get,
  say,
  source,
  star,
  goView,
  set,
  tune,
  useApp,
  type Sheet as Open,
} from '../data/store.ts'
import type { Action, Sort } from '../data/types.ts'
import { updates } from '../data/phone'
import { connectComputer, installUpdate } from '../data/updates.ts'
import { Sheet } from '../shell/Sheet.tsx'
import { useKept } from '../shell/kept.ts'
import { Arrow } from '../ui/Arrow.tsx'
import { Days } from '../ui/Days.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Button } from '../ui/Button.tsx'
import { Field } from '../ui/Field.tsx'
import type { InputRef } from '../ui/refs.ts'
import { Group, Item } from '../ui/Item.tsx'
import { Text } from '../ui/Text.tsx'
import { MakerLogo, makerOf } from '../ui/Logo.tsx'
import { tick, yes } from '../ui/buzz.ts'

type Of<K extends Open['kind']> = Extract<Open, { kind: K }>

export function closeSheet() {
  const { sheet } = get()
  if (sheet?.kind === 'when') sheet.onCancel?.()
  // Whoever puts the question away has answered it.
  if (sheet?.kind === 'notify') tune({ asked: true })
  set({ sheet: null })
}

/** All sheets, one at a time. */
export function Sheets() {
  const sheet = useApp((s) => s.sheet)
  const [kept, forget] = useKept(sheet)
  if (!kept) return null
  const title =
    kept.kind === 'notify' || kept.kind === 'update' || kept.kind === 'computer'
      ? undefined
      : kept.kind === 'boxes'
        ? 'Mailboxes'
        : kept.kind === 'more'
          ? kept.thread.subject
          : kept.title
  return (
    <Sheet
      key={title ?? kept.kind}
      open={!!sheet}
      title={title}
      onClose={closeSheet}
      onGone={forget}
    >
      <ScrollView
        bounces={false}
        style={styles.scroll}
        contentContainerStyle={styles.inside}
        showsVerticalScrollIndicator={false}
      >
        {kept.kind === 'boxes' && <Boxes />}
        {kept.kind === 'when' && <When {...kept} />}
        {kept.kind === 'choose' && <Choose {...kept} />}
        {kept.kind === 'more' && <More {...kept} />}
        {kept.kind === 'notify' && <Ask />}
        {kept.kind === 'update' && <Fresh />}
        {kept.kind === 'computer' && <Near {...kept} />}
        {kept.kind === 'name' && <Name {...kept} />}
      </ScrollView>
    </Sheet>
  )
}

function Boxes() {
  const view = useApp((s) => s.view)
  const sort = useApp((s) => s.sort)
  const counts = useApp((s) => s.counts)
  const boxes = allBoxes()
  const here = placeOf(boxes, view, sort)
  const numbers: Record<string, number> = {
    inbox: counts.unread,
    drafts: counts.drafts,
    spam: counts.junk,
  }
  return (
    <View style={styles.parts}>
      <Group>
        <Item
          icon="write"
          title="Add or hide mailboxes"
          onPress={() => set({ sheet: null, sub: { kind: 'boxes' } })}
        />
        <Item
          icon="leave"
          title="Newsletters"
          onPress={() => set({ sheet: null, sub: { kind: 'lists' } })}
        />
      </Group>
      <Group>
        {boxes.map(({ key, icon, name, view: to, sort: kind }, n) => (
          <Item
            key={key}
            icon={icon}
            title={name}
            on={n === here}
            end={numbers[key] && n !== here ? String(numbers[key]) : ''}
            onPress={() => {
              set({ sheet: null })
              goView(to, kind)
            }}
          />
        ))}
      </Group>
    </View>
  )
}

/** Asks for a name. It stays open until that worked. */
function Name({ value, label, go }: Of<'name'>) {
  const [name, setName] = useState(value)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const field = useRef<InputRef>(null)
  const { height } = useReanimatedKeyboardAnimation()
  const above = useAnimatedStyle(() => ({ height: Math.max(0, -height.get()) }))
  useEffect(() => {
    const timer = setTimeout(() => field.current?.focus(), 320)
    return () => clearTimeout(timer)
  }, [])
  const done = async () => {
    const clean = name.trim()
    if (!clean || busy) return
    setBusy(true)
    setError('')
    try {
      await go(clean)
      // It may have opened the next one.
      if (get().sheet?.kind === 'name') set({ sheet: null })
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That didn’t work.')
      setBusy(false)
    }
  }
  return (
    <View style={styles.parts}>
      <Group>
        <Field
          ref={field}
          label={label}
          value={name}
          autoCapitalize="sentences"
          returnKeyType="done"
          maxLength={60}
          onChangeText={setName}
          onSubmitEditing={() => void done()}
        />
      </Group>
      {!!error && (
        <Text color="error" style={styles.wrong}>
          {error}
        </Text>
      )}
      <Button
        wide
        look="main"
        text={busy ? 'One moment' : 'Save'}
        disabled={busy || !name.trim()}
        onPress={() => void done()}
      />
      <Animated.View style={above} />
    </View>
  )
}

/** Where the mail of one sender goes from now on. */
function askSort(accountId: number, address: string, name: string, now: Sort) {
  const kinds = allBoxes({ ...get(), scope: accountId }).filter(
    (one) => one.view === 'inbox' && one.sort !== 'all',
  )
  set({
    sheet: {
      kind: 'choose',
      title: `Mail from ${name} goes to`,
      value: now,
      options: kinds.map((one) => ({ value: one.sort, text: one.name, icon: one.icon })),
      pick: (kind) =>
        void source
          .sortAs(accountId, address, kind as Sort)
          .then(() => say(`Goes to ${kinds.find((one) => one.sort === kind)?.name}`), fails),
    },
  })
}

/** Our own question, before Android asks in its way. */
function Ask() {
  return (
    <View style={styles.ask}>
      <Image source={require('../../assets/icon.png')} style={styles.app} />
      <Text kind="title" style={styles.center}>
        Keni Mail needs permission to send you notifications
      </Text>
      <Text weight={400} color="dim" style={styles.center}>
        Only for important mail and codes to sign in. Newsletters stay quiet.
      </Text>
      <View style={styles.answers}>
        <Button wide look="main" text="Allow" onPress={() => void allowNotifications()} />
        <Button wide look="bare" text="Not now" onPress={closeSheet} />
      </View>
    </View>
  )
}

/** Somebody scanned the code of a computer that builds the app. */
function Near({ at }: Of<'computer'>) {
  return (
    <View style={styles.ask}>
      <Image source={require('../../assets/icon.png')} style={styles.app} />
      <Text kind="title" style={styles.center}>
        Get new versions from your computer?
      </Text>
      <Text weight={400} color="dim" style={styles.center}>
        Keni also looks for updates at {at.host} while you’re in the same wifi. Only say yes if you
        just scanned the code there.
      </Text>
      <View style={styles.answers}>
        <Button wide look="main" text="Connect" onPress={() => void connectComputer(at)} />
        <Button wide look="bare" text="Not now" onPress={closeSheet} />
      </View>
    </View>
  )
}

/** A new version is here, and only has to be put in. */
function Fresh() {
  // What it says stays while it closes.
  const now = useApp((s) => s.update)
  const [{ next, notes }] = useState(now)
  const [may, setMay] = useState(true)
  useEffect(() => {
    void updates?.may().then(setMay, () => {})
  }, [])
  return (
    <View style={styles.ask}>
      <Image source={require('../../assets/icon.png')} style={styles.app} />
      <Text kind="title" style={styles.center}>
        Keni Mail {next} is ready
      </Text>
      <Text weight={400} color="dim" style={styles.center}>
        {may
          ? 'Keni closes for a moment. Your accounts and mail stay.'
          : 'Android asks once whether Keni may install it. Turn that on and go back, the rest happens by itself.'}
      </Text>
      {!!notes.length && (
        <View style={styles.notes}>
          <Group title="What’s new">
            <View style={styles.list}>
              {notes.map((one) => (
                <Text key={one} weight={400}>
                  {one}
                </Text>
              ))}
            </View>
          </Group>
        </View>
      )}
      <View style={styles.answers}>
        <Button wide look="main" text="Update" onPress={() => void installUpdate()} />
        <Button wide look="bare" text="Later" onPress={closeSheet} />
      </View>
    </View>
  )
}

/** When something comes back or leaves. The month opens in place. */
function When({ pick, now }: Of<'when'>) {
  const [open, setOpen] = useState(false)
  const go = (at: number) => {
    set({ sheet: null })
    pick(at)
  }
  return (
    <View>
      <Fold open={!open} still>
        <View style={styles.above}>
          <Group>
            {now && (
              <Item
                icon="inbox"
                title="Bring it back now"
                onPress={() => {
                  set({ sheet: null })
                  now()
                }}
              />
            )}
            {moments().map((one) => (
              <Item
                key={one.label}
                icon={one.icon}
                title={one.label}
                end={one.says}
                onPress={() => go(one.at)}
              />
            ))}
          </Group>
        </View>
      </Fold>
      <Group>
        <Item
          icon="date"
          title="Pick a day"
          end={<Arrow open={open} />}
          onPress={() => setOpen(!open)}
        />
      </Group>
      <Fold open={open}>
        <Days pick={go} />
      </Fold>
    </View>
  )
}

function Choose({ options, value, pick }: Of<'choose'>) {
  return (
    <Group>
      {options.map((one) => (
        <Item
          key={one.value}
          icon={one.icon}
          {...(one.text.includes('@')
            ? { sign: <MakerLogo of={makerOf(one.text)} size={22} /> }
            : {})}
          title={one.text}
          danger={one.danger}
          on={one.value === value}
          onPress={() => {
            set({ sheet: null })
            pick(one.value)
          }}
        />
      ))}
    </Group>
  )
}

function More({ thread }: Of<'more'>) {
  const { id, accountId, starred, role, messages, task, muted, category } = thread
  const them = [...messages].reverse().find((one) => !one.mine)?.from
  const many = new Set(
    messages.flatMap((one) => [one.from, ...one.to, ...one.cc].map((who) => who.address)),
  )
  const leave = (action: Action) => () => {
    set({ sheet: null })
    closeMail(() => void act([id], action))
  }
  return (
    <View style={styles.parts}>
      <Group>
        {many.size > 2 && (
          <Item icon="reply" title="Reply to all" onPress={() => answer(thread, 'all')} />
        )}
        <Item icon="forward" title="Forward" onPress={() => answer(thread, 'forward')} />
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
      </Group>
      <Group>
        <Item
          icon="star"
          title={starred ? 'Remove the star' : 'Star'}
          onPress={() => {
            tick()
            set({ sheet: null })
            star(id, !starred)
          }}
        />
        <Item icon="mail" title="Mark as unread" onPress={leave('unread')} />
        {role === 'junk' ? (
          <Item icon="inbox" title="Not spam" onPress={leave('inbox')} />
        ) : (
          <Item icon="spam" title="Move to Spam" onPress={leave('junk')} />
        )}
        <Item icon="folder" title="Move to" onPress={() => askMove([id])} />
      </Group>
      <Group>
        {!!them && (
          <Item
            icon="filter"
            title="Always put it into"
            text={`All mail from ${them.name || them.address}`}
            onPress={() => askSort(accountId, them.address, them.name || them.address, category)}
          />
        )}
        <Item
          icon="bell"
          title={muted ? 'Unmute' : 'Mute'}
          text={muted ? 'New answers come to the inbox again' : 'New answers skip the inbox'}
          onPress={() => {
            set({ sheet: null })
            const go = () => void source.mute(id, !muted).catch(fails)
            if (muted) go()
            else closeMail(go)
          }}
        />
        {!!them && (
          <Item
            danger
            icon="octagon"
            title={`Block ${them.name || them.address}`}
            onPress={() => {
              set({ sheet: null })
              closeMail(() => void source.block(accountId, them.address, true).catch(fails))
            }}
          />
        )}
      </Group>
    </View>
  )
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  inside: { paddingHorizontal: 12 },
  parts: { gap: 12 },
  wrong: { paddingHorizontal: 18 },
  above: { paddingBottom: 12 },
  ask: { alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 22 },
  app: { width: 76, height: 76, marginBottom: 8 },
  center: { textAlign: 'center' },
  notes: { alignSelf: 'stretch', paddingTop: 14 },
  list: { gap: 10, paddingHorizontal: 18, paddingVertical: 16 },
  answers: { alignSelf: 'stretch', gap: 4, paddingTop: 18 },
})
