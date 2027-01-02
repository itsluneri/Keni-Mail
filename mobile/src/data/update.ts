/** What lies beside the app on the downloads page, and says which version it is. */
export type News = {
  version: string
  /** Android only goes by this number. */
  code: number
  file: string
  size: number
  sha256: string
  notes: string[]
}

export type Update = {
  /** `out`: there is one, but it isn’t here yet. `ready`: it only has to be put in. */
  state: 'idle' | 'checking' | 'latest' | 'out' | 'loading' | 'ready' | 'failed'
  next: string
  notes: string[]
  megabytes: number
  percent: number
}

export const NO_UPDATE: Update = { state: 'idle', next: '', notes: [], megabytes: 0, percent: 0 }

/** What the phone has to be able to do for it. */
export type Device = {
  now(): Promise<{ version: string; code: number }>
  /** Null when there isn’t any version on the page yet. */
  news(): Promise<unknown>
  /** What the computer in the same wifi has, if one was connected. Null when it isn’t there. */
  near(): Promise<unknown>
  load(news: News, near: boolean, tell: (part: number) => void): Promise<void>
  has(news: News): boolean
  /** What is wrong with the file, or nothing. */
  wrong(news: News): Promise<string>
  /** Throws away what was loaded. */
  clear(): void
  /** Whether loading something big costs money right now. */
  costs(): Promise<boolean>
}

/** What is kept while the app is closed. */
export type Memory = {
  looked: number
  news: News | null
  /** It comes from the computer, and not from the page. */
  near: boolean
  /** The file is here and was looked at. */
  ready: boolean
  /** When it was last offered, and which one. */
  offered: number
  told: number
  /** When Android was asked whether Keni may install something. It closes the app sometimes when one says yes. */
  asked: number
}
export const BLANK: Memory = {
  looked: 0,
  news: null,
  near: false,
  ready: false,
  offered: 0,
  told: 0,
  asked: 0,
}

const EVERY = 4 * 3_600_000
const MOST = 300_000_000

/** Only takes what looks exactly like it should. The name can’t lead anywhere else. */
export function newsIn(found: unknown): News | null {
  const { version, code, file, size, sha256, notes } = (found ?? {}) as Partial<News>
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) return null
  if (!Number.isInteger(code) || code! < 1) return null
  if (file !== `Keni-Mail-${version}.apk`) return null
  if (!Number.isInteger(size) || size! < 1 || size! > MOST) return null
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) return null
  const lines = (Array.isArray(notes) ? notes : [])
    .filter((one) => typeof one === 'string' && !!one.trim())
    .slice(0, 6)
    .map((one) => one.trim().slice(0, 140))
  return { version, code: code!, file, size: size!, sha256, notes: lines }
}

/** Looks for new versions and gets them. Putting them in is up to whoever holds the phone. */
export function makeUpdater({
  device,
  memory,
  keep,
  tell,
  clock = Date.now,
}: {
  device: Device
  memory: () => Promise<Memory>
  keep: (memory: Memory) => Promise<void>
  tell: (update: Update) => void
  clock?: () => number
}) {
  let running: Promise<void> | null = null
  let shown: Update = NO_UPDATE
  const put = (patch: Partial<Update>) => tell((shown = { ...shown, ...patch }))
  const about = (news: News): Partial<Update> => ({
    next: news.version,
    notes: news.notes,
    megabytes: Math.max(1, Math.round(news.size / 1_000_000)),
  })
  const one = (work: () => Promise<void>) => (running ??= work().finally(() => (running = null)))

  /** What was found last time. After an update that is the version that runs now, so it can go. */
  async function recall() {
    const kept = await memory()
    if (!kept.news) return kept
    if (kept.news.code <= (await device.now()).code) {
      device.clear()
      const next = { ...kept, news: null, near: false, ready: false, asked: 0 }
      await keep(next)
      put(NO_UPDATE)
      return next
    }
    const ready = kept.ready && device.has(kept.news)
    if (shown.state === 'idle') put({ ...about(kept.news), state: ready ? 'ready' : 'out' })
    return { ...kept, ready }
  }

  async function get(news: News, near: boolean, byHand: boolean) {
    put({ ...about(news), state: 'loading', percent: 0 })
    try {
      device.clear()
      await device.load(news, near, (part) => {
        const percent = Math.min(99, Math.floor(part * 100))
        if (percent !== shown.percent) put({ percent })
      })
      const wrong = await device.wrong(news)
      if (wrong) throw new Error(wrong)
      await keep({ ...(await memory()), news, near, ready: true })
      put({ state: 'ready', percent: 100 })
    } catch (error) {
      console.warn(`The update didn’t work: ${(error as Error).message}`)
      device.clear()
      // There may be another file by now, so the next look asks the page again.
      await keep({ ...(await memory()), looked: 0, ready: false })
      // By itself it just tries again later.
      put({ state: byHand ? 'failed' : 'out', percent: 0 })
    }
  }

  async function check(byHand: boolean) {
    const kept = await recall()
    const { code } = await device.now()
    const newer = (one: News | null) => (one && one.code > code ? one : null)
    const since = clock() - kept.looked
    // A clock that was set back must not stop it for good.
    const due = since < 0 || since >= EVERY
    const before = shown
    if (byHand) put({ state: 'checking' })

    // Looking at the computer costs nothing, so that happens every time.
    const close = newer(newsIn(await device.near().catch(() => null)))
    // What came from the computer stays when that is off now.
    let found = { news: kept.news, near: kept.near }
    if (byHand || due) {
      try {
        const answer = await device.news()
        const page = newsIn(answer)
        if (answer !== null && !page) throw new Error('Nobody can read that.')
        const stays = kept.near && kept.ready && kept.news!.code > (page?.code ?? 0)
        if (!stays) found = { news: newer(page), near: false }
        await keep({ ...(await memory()), looked: clock() })
      } catch {
        if (!close) return put(byHand && !kept.ready ? { state: 'failed' } : before)
      }
    }
    if (close && close.code >= (found.news?.code ?? 0)) found = { news: close, near: true }

    const { news, near } = found
    const same = !!news && news.sha256 === kept.news?.sha256 && kept.ready
    if (!same) device.clear()
    await keep({ ...(await memory()), news, near, ready: same })
    if (!news)
      return put({
        ...NO_UPDATE,
        state: byHand ? 'latest' : shown.state === 'latest' ? 'latest' : 'idle',
      })
    if (same) return put({ ...about(news), state: 'ready', percent: 100 })
    // Not with what somebody pays for. They can still tap it.
    if (await device.costs()) return put({ ...about(news), state: 'out', percent: 0 })
    await get(news, near, byHand)
  }

  return {
    look: (byHand = false) => one(() => check(byHand)),
    /** Gets it now, however the phone is connected. */
    load: () =>
      one(async () => {
        const { news, near } = await memory()
        if (news) await get(news, near, true)
      }),
    /** Whether the file is still what it was. Null means that it has to be loaded again. */
    async take() {
      const { news, ready } = await memory()
      if (news && ready && device.has(news) && !(await device.wrong(news))) return news
      device.clear()
      await keep({ ...(await memory()), ready: false })
      put({ state: news ? 'out' : 'idle', percent: 0 })
      return null
    },
  }
}
