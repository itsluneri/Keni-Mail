import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { time, when } from '../data/format.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button, IconButton } from './Button.tsx'
import { Press } from './Press.tsx'
import { Text } from './Text.tsx'
import { Words } from './Words.tsx'

const MONTHS =
  'January February March April May June July August September October November December'.split(' ')
const NAMES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const HOURS = [7, 8, 9, 10, 12, 14, 16, 18, 20, 22]

/** A month to pick a day from, and the time on it. */
export function Days({ pick }: { pick: (at: number) => void }) {
  const theme = useTheme()
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const [day, setDay] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
  )
  const [month, setMonth] = useState(() => new Date(day.getFullYear(), day.getMonth(), 1))
  const [hour, setHour] = useState('8')
  const turn = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(hour)).getTime()
  const empty = (month.getDay() + 6) % 7
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const over = at <= Date.now()
  return (
    <View style={styles.days}>
      <View style={styles.head}>
        <Text kind="strong" weight={600} style={styles.month}>
          {MONTHS[month.getMonth()]} {month.getFullYear()}
        </Text>
        <IconButton
          icon="back"
          label="Month before"
          size={19}
          disabled={month <= today}
          onPress={() => turn(-1)}
        />
        <IconButton icon="forth" label="Next month" size={19} onPress={() => turn(1)} />
      </View>
      <View style={styles.grid}>
        {NAMES.map((name) => (
          <View key={name} style={styles.name}>
            <Text kind="small" color="faint">
              {name}
            </Text>
          </View>
        ))}
        {/* Always room for six weeks, so nothing below it moves from one month to the next. */}
        {Array.from({ length: 42 }, (_, n) => {
          const one = new Date(month.getFullYear(), month.getMonth(), n - empty + 1)
          if (n < empty || n >= empty + count) return <View key={n} style={styles.day} />
          const on = one.getTime() === day.getTime()
          const past = one < today
          return (
            <View key={n} style={styles.day}>
              <Press
                radius={21}
                disabled={past}
                label={`${one.getDate()} ${MONTHS[one.getMonth()]}`}
                state={{ selected: on }}
                {...(on ? { color: theme.fill } : {})}
                onPress={() => setDay(one)}
                style={styles.press}
              >
                <View style={styles.center}>
                  <Text
                    color={
                      on
                        ? 'onFill'
                        : past
                          ? 'off'
                          : one.getTime() === today.getTime()
                            ? 'accent'
                            : 'text'
                    }
                  >
                    {one.getDate()}
                  </Text>
                </View>
              </Press>
            </View>
          )
        })}
      </View>
      <View style={styles.hours}>
        <Words
          look="card"
          ground="base"
          items={HOURS.map((one) => ({
            value: String(one),
            text: time(new Date(2000, 0, 1, one).getTime()),
          }))}
          on={hour}
          onPick={setHour}
        />
      </View>
      <View style={styles.set}>
        <Button
          wide
          look="main"
          text={over ? 'That’s over already' : `Set for ${when(at)}`}
          disabled={over}
          onPress={() => pick(at)}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  days: { paddingBottom: 6 },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: SIDE + 6, paddingRight: 8 },
  month: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12 },
  name: { width: '14.28%', height: 24, alignItems: 'center' },
  day: { width: '14.28%', height: 44, alignItems: 'center' },
  press: { width: 42, height: 42 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hours: { height: 54, marginTop: 2 },
  set: { paddingHorizontal: 10, paddingTop: 6 },
})
