import { Image, StyleSheet, View } from 'react-native'
import { size } from '../data/format.ts'
import { fails, say, set, source } from '../data/store.ts'
import type { Attachment } from '../data/types.ts'
import { isPhoto, usePhoto } from '../data/usePhoto.ts'
import { tintOf, type Tint } from '../theme/palette.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Press } from '../ui/Press.tsx'
import { Text } from '../ui/Text.tsx'

/** So many pictures are shown, the last one says how many more there are. */
const MOST = 6

const KINDS: [end: RegExp, tint: Tint][] = [
  [/^pdf$/, 'red'],
  [/^(xlsx?|csv|numbers)$/, 'green'],
  [/^(docx?|pages|txt)$/, 'blue'],
  [/^(pptx?|key)$/, 'orange'],
  [/^(zip|rar|7z)$/, 'yellow'],
]
const endOf = (name: string) => /\.(\w{1,5})$/.exec(name)?.[1]?.toLowerCase() ?? ''

/** What kind of file it is, in its color. */
export function FileSign({ name }: { name: string }) {
  const { dark } = useTheme()
  const end = endOf(name)
  const { ground, word } = tintOf(KINDS.find(([kind]) => kind.test(end))?.[1] ?? 'gray', dark)
  return (
    <View style={[styles.sign, { backgroundColor: ground }]}>
      <Text kind="tiny" weight={600} style={{ color: word }}>
        {end.toUpperCase() || 'FILE'}
      </Text>
    </View>
  )
}

function Shot({ file }: { file: Attachment }) {
  const photo = usePhoto(file)
  return photo ? <Image source={photo} resizeMode="cover" style={styles.shot} /> : null
}

/** What hangs on a mail: pictures are shown, everything else says what it is. */
export function Files({ files }: { files: Attachment[] }) {
  const theme = useTheme()
  if (!files.length) return null
  const shots = files.filter(isPhoto)
  const rest = files.filter((one) => !isPhoto(one))
  const more = shots.length - MOST
  const all = files.reduce((sum, one) => sum + one.size, 0)
  const keep = () =>
    void source
      .keep(files)
      .then((did) => did && say(files.length > 1 ? 'All saved' : 'Saved'), fails)
  return (
    <View style={[styles.files, { backgroundColor: theme.inner }]}>
      <View style={styles.head}>
        <Text kind="label" weight={600}>
          {files.length === 1 ? '1 file' : `${files.length} files`}
        </Text>
        <Text kind="label" color="dim" style={styles.fill}>
          {size(all)}
        </Text>
        <Press onPress={keep} radius={12} slop={8} label="Save all">
          <View style={styles.save}>
            <Icon name="save" size={17} color={theme.text} />
            <Text kind="label">{files.length === 1 ? 'Save' : 'Save all'}</Text>
          </View>
        </Press>
      </View>
      {shots.length > 0 && (
        <View style={styles.shots}>
          {shots.slice(0, MOST).map((file, n) => (
            <View key={file.id} style={shots.length < 3 ? styles.half : styles.third}>
              <Press
                radius={14}
                color={theme.soft}
                label={`Show ${file.name}`}
                style={styles.fill}
                onPress={() => set({ looking: { files: shots, at: n } })}
              >
                <Shot file={file} />
                {n === MOST - 1 && more > 0 && (
                  <View style={styles.more}>
                    <Text kind="head" color="onFill">{`+${more}`}</Text>
                  </View>
                )}
              </Press>
            </View>
          ))}
        </View>
      )}
      {rest.map((file) => (
        <Press
          key={file.id}
          radius={16}
          color={theme.sheet}
          label={`${file.name}, ${size(file.size)}`}
          onPress={() => void source.open(file).catch(fails)}
        >
          <View style={styles.file}>
            <FileSign name={file.name} />
            <View style={styles.fill}>
              <Text numberOfLines={1} ellipsizeMode="middle">
                {file.name}
              </Text>
              <Text kind="small" color="dim">
                {size(file.size)}
              </Text>
            </View>
          </View>
        </Press>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  files: { padding: 10, gap: 6 },
  head: { height: 30, flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: SIDE - 10 },
  save: { height: 30, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9 },
  shots: { flexDirection: 'row', flexWrap: 'wrap', margin: -3 },
  third: { width: '33.33%', aspectRatio: 1, padding: 3 },
  half: { width: '50%', aspectRatio: 4 / 3, padding: 3 },
  shot: { width: '100%', height: '100%' },
  more: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  file: { height: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10 },
  sign: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
