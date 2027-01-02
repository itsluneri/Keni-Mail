import { useEffect, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { day, time } from '../data/format.ts'
import { fails, say, source, useApp } from '../data/store.ts'
import type { Invitation, Message } from '../data/types.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button } from '../ui/Button.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Text } from '../ui/Text.tsx'
import { yes } from '../ui/buzz.ts'

const SAYS = { yes: 'You’re going', maybe: 'You said maybe', no: 'You said no' } as const
const ANSWERS = [
  ['yes', 'Yes'],
  ['maybe', 'Maybe'],
  ['no', 'No'],
] as const

/** From when to when, as short as it can be said. */
function span({ start, end, allDay }: Invitation) {
  const last = day(end)
  if (allDay) return day(start) === last ? last : `${day(start)} to ${last}`
  return day(start) === last
    ? `${last}, ${time(start)} to ${time(end)}`
    : `${day(start)}, ${time(start)} to ${last}, ${time(end)}`
}

/** An invitation from a calendar: when and where, and one tap to answer. */
export function Invite({ message }: { message: Message }) {
  const theme = useTheme()
  const has = message.attachments.some(
    (one) => /calendar|ics/.test(one.type) || /\.ics$/i.test(one.name),
  )
  const changed = useApp((s) => (has ? s.version : 0))
  const [it, setIt] = useState<Invitation | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!has) return
    let stale = false
    void source.invitation(message.id).then((found) => !stale && setIt(found))
    return () => {
      stale = true
    }
  }, [has, message.id, changed])
  if (!it) return null
  const reply = async (answer: 'yes' | 'maybe' | 'no') => {
    setBusy(true)
    try {
      await source.reply(message.id, answer)
      yes()
      say(SAYS[answer])
    } catch (error) {
      fails(error)
    }
    setBusy(false)
  }
  return (
    <View style={[styles.card, { backgroundColor: theme.inner }]}>
      <View style={styles.what}>
        <Icon name="date" size={22} color={it.gone ? theme.faint : theme.accent} />
        <View style={styles.fill}>
          <Text kind="strong" weight={600}>
            {it.title || 'Invitation'}
          </Text>
          <Text color="dim">{it.gone ? 'This was called off' : span(it)}</Text>
          {!!it.place && <Text color="dim">{it.place}</Text>}
          {!!it.repeats && <Text color="dim">{it.repeats}</Text>}
        </View>
      </View>
      {!!it.link && !it.gone && (
        <View style={styles.row}>
          <Button text="Join the call" onPress={() => void Linking.openURL(it.link).catch(fails)} />
        </View>
      )}
      {it.asks && !it.gone && (
        <View style={styles.row}>
          {ANSWERS.map(([value, text]) => (
            <Button
              key={value}
              look={it.answer === value ? 'main' : 'soft'}
              text={text}
              disabled={busy}
              style={styles.fill}
              onPress={() => void reply(value)}
            />
          ))}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: {
    marginHorizontal: 10,
    marginBottom: 12,
    padding: SIDE - 2,
    borderRadius: 16,
    borderCurve: 'continuous',
    gap: 12,
  },
  what: { flexDirection: 'row', gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
})
