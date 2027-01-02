import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { openLink } from '../data/links.ts'
import Animated from 'react-native-reanimated'
import { hasInline, isLetter, pageOf, prepare, runsOf } from '../data/html.ts'
import { splitQuote } from '../data/quote.ts'
import { source, useApp } from '../data/store.ts'
import type { Message } from '../data/types.ts'
import { useLanded } from '../shell/landed.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button } from '../ui/Button.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Frame } from '../ui/Frame'
import { Press } from '../ui/Press.tsx'
import { Lines } from '../ui/Sketch.tsx'
import { Text } from '../ui/Text.tsx'
import { quick } from '../ui/ease.ts'

const SHOW = quick('opacity')
const NONE: Record<string, string> = {}

/** What a mail says: with the look it came with, or in our own type when it has none. */
export function Body({ message }: { message: Message }) {
  const { id, html, text, verdict, loaded } = message
  if (loaded === false) return <Lines />
  if (html && !isLetter(html)) return <Styled id={id} html={html} wary={verdict !== 'ok'} />
  return <Written text={text} html={html} />
}

const go = (to: string) => () => openLink(to)
const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'’])/g

function Written({ text, html }: { text: string; html: string }) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const { visible, quoted } = useMemo(() => splitQuote(text), [text])
  const runs = useMemo(() => (html ? runsOf(html) : []), [html])
  const link = (key: string, to: string, says: string) => (
    <Text key={key} kind="body" color="accent" accessibilityRole="link" onPress={go(to)}>
      {says}
    </Text>
  )
  return (
    <View style={styles.written}>
      <Text kind="body" selectable>
        {runs.length
          ? runs.map(({ text: says, bold, href }, n) =>
              href ? (
                link(String(n), href, says)
              ) : bold ? (
                <Text key={n} kind="body" weight={600}>
                  {says}
                </Text>
              ) : (
                says
              ),
            )
          : visible
              .split(LINK)
              .map((part, n) =>
                n % 2 ? link(String(n), part, part.replace(/^https?:\/\//, '')) : part,
              )}
      </Text>
      {!!quoted && (
        <>
          <View style={styles.row}>
            <Press
              label={open ? 'Hide what was written before' : 'Show what was written before'}
              state={{ expanded: open }}
              radius={9}
              slop={12}
              color={theme.soft}
              onPress={() => setOpen(!open)}
            >
              <View style={styles.dots}>
                {[0, 1, 2].map((n) => (
                  <View key={n} style={[styles.dot, { backgroundColor: theme.dim }]} />
                ))}
              </View>
            </Press>
          </View>
          <Fold open={open}>
            <View style={[styles.quoted, { borderColor: theme.soft }]}>
              <Text color="dim" weight={400} selectable>
                {quoted.replace(/^> ?/gm, '')}
              </Text>
            </View>
          </Fold>
        </>
      )}
    </View>
  )
}

/** Mails with a look of their own are always on white paper, that is what they were made for. */
function Styled({ id, html, wary }: { id: string; html: string; wary: boolean }) {
  const landed = useLanded()
  const theme = useTheme()
  const always = useApp((s) => s.settings.pictures)
  // Cleaning a long mail takes a moment, which would stop the page on its way in.
  const paper = useMemo(() => (landed ? prepare(html) : null), [html, landed])
  const [inside, setInside] = useState<Record<string, string> | null>(hasInline(html) ? null : NONE)
  useEffect(() => {
    if (!landed || inside) return
    let stale = false
    void source.inline(id).then((all) => !stale && setInside(all))
    return () => {
      stale = true
    }
  }, [landed, id, inside])
  const [yes, setYes] = useState(false)
  const wanted = (always && !wary) || yes
  const [found, setFound] = useState<Record<string, string> | null>(null)
  const [high, setHigh] = useState(0)
  useEffect(() => {
    if (!wanted || !paper) return
    let stale = false
    void Promise.all(
      paper.pictures.map(async (one) => [one, await source.picture(one)] as const),
    ).then((all) => !stale && setFound(Object.fromEntries(all)))
    return () => {
      stale = true
    }
  }, [wanted, paper])
  const page = useMemo(
    () => (!paper || !inside || (wanted && !found) ? '' : pageOf(paper, { ...found, ...inside })),
    [paper, found, wanted, inside],
  )
  return (
    <>
      <Fold open={!wanted && !!paper?.pictures.length}>
        <View style={[styles.shades, { backgroundColor: theme.inner }]}>
          <Text kind="label" color="dim" style={styles.fill}>
            Pictures are off
          </Text>
          <Button text="Show them" onPress={() => setYes(true)} />
        </View>
      </Fold>
      {!high && <Lines />}
      {!!page && (
        <Animated.View style={[styles.paper, { opacity: high ? 1 : 0 }, SHOW]}>
          <Frame page={page} onHigh={setHigh} />
        </Animated.View>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  written: { paddingHorizontal: SIDE, paddingTop: 2, paddingBottom: 18 },
  row: { flexDirection: 'row', paddingTop: 12 },
  dots: { height: 20, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 10 },
  dot: { width: 3.5, height: 3.5, borderRadius: 2 },
  quoted: { marginTop: 12, paddingLeft: 13, borderLeftWidth: 2 },
  shades: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: SIDE,
    paddingRight: 8,
    height: 54,
  },
  paper: { backgroundColor: '#FFFFFF' },
})
