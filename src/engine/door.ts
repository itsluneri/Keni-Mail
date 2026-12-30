import type { EngineEvent, Settings, SignIn } from '../shared/types.ts'
import { Refused } from './gate.ts'

/** One connected app. `id` is the connection, `name` is what the app calls itself. */
export type Guest = {
  id: number
  name: string
  /** Let in for this connection only, because it never said its name. */
  passed?: number[]
  /** The user closed the sign-in page, so it isn’t shown again by itself. */
  later?: boolean
}

type Open = {
  ask: SignIn
  guests: Set<Guest>
  said: Promise<boolean | null>
  say(yes: boolean | null): void
}

const WHERE = 'Settings, AI, Connect other AI apps'
const LATER = Symbol('later')

/** Lets AI apps in, once the user has said yes on the sign-in page. */
export function createDoor({
  settings,
  save,
  emit,
  unnamed,
  wait = 45_000,
}: {
  settings(): Settings
  save(patch: Partial<Settings>): void
  emit(event: EngineEvent): void
  unnamed: string
  wait?: number
}) {
  const open = new Map<string, Open>()
  let next = 1

  const keyOf = (guest: Guest) => (guest.name === unnamed ? `#${guest.id}` : guest.name)

  const known = (name: string) => {
    const { aiApps } = settings()
    return name !== unnamed && Object.hasOwn(aiApps, name) ? aiApps[name] : undefined
  }

  function ask(guest: Guest) {
    const key = keyOf(guest)
    const there = open.get(key)
    if (there) {
      there.guests.add(guest)
      return there
    }
    const { promise, resolve } = Promise.withResolvers<boolean | null>()
    const one: Open = {
      ask: { id: next++, app: guest.name },
      guests: new Set([guest]),
      said: promise,
      say(yes) {
        if (!open.delete(key)) return
        emit({ type: 'signins', fresh: null })
        resolve(yes)
      },
    }
    open.set(key, one)
    emit({ type: 'signins', fresh: one.ask })
    return one
  }

  const no = (name: string) =>
    new Refused(
      `The user didn’t let ${name} in. Tell them. They can change it in Keni Mail under ${WHERE}.`,
    )

  return {
    list: () => [...open.values()].map((one) => one.ask),
    /** An app said who it is. The page comes up right away, before it asks for anything. */
    knock(guest: Guest) {
      if (settings().ai && guest.name !== unnamed && !known(guest.name) && !guest.later) ask(guest)
    },
    async enter(guest: Guest) {
      const { name } = guest
      const found = known(name)
      if (found?.ok || (name === unnamed && guest.passed)) return
      if (found) throw no(name)
      if (guest.later)
        throw new Refused(
          `The user closed the sign-in page for ${name}. Tell them. They can sign it in in Keni Mail under ${WHERE}.`,
        )
      let timer: NodeJS.Timeout | undefined
      const late = new Promise<typeof LATER>((done) => {
        timer = setTimeout(() => done(LATER), wait)
      })
      const yes = await Promise.race([ask(guest).said, late])
      clearTimeout(timer)
      if (yes === true && guest.name === name) return
      if (yes !== LATER) throw no(name)
      throw new Refused(
        `Not signed in yet, so nothing was read. Keni Mail is open on this computer and shows the user a sign-in page for ${name}. Ask them to click Allow there, then call this again. It is not a website, so don’t open a browser and don’t click it for them.`,
      )
    },
    /** Whoever isn’t signed in sees no account at all. */
    sees(guest: Guest, accountId: number) {
      const found = known(guest.name)
      const never = found?.ok ? found.hidden : guest.name === unnamed ? guest.passed : undefined
      return !!never && !never.includes(accountId) && !settings().aiHidden.includes(accountId)
    },
    /** An account that is added later was never on the sign-in page, so no app sees it by itself. */
    joined(accountId: number, guests: Iterable<Guest>) {
      for (const guest of guests) guest.passed?.push(accountId)
    },
    /** `yes` is null when the page was closed without an answer. */
    answer(id: number, yes: boolean | null, hidden: number[]) {
      const one = [...open.values()].find((it) => it.ask.id === id)
      if (!one) return
      const { app } = one.ask
      if (yes === null) for (const guest of one.guests) guest.later = true
      else if (app !== unnamed)
        save({ aiApps: { ...settings().aiApps, [app]: { ok: yes, hidden: yes ? hidden : [] } } })
      else
        for (const guest of one.guests)
          if (yes) guest.passed = hidden
          else guest.later = true
      one.say(yes)
    },
    /** Forgets the answer. Connections that are open stay out until the app starts again. */
    signOut(app: string, guests: Iterable<Guest>) {
      const { [app]: _gone, ...rest } = settings().aiApps
      for (const guest of guests) if (guest.name === app) guest.later = true
      save({ aiApps: rest })
    },
    /** The user wants to sign in an app that is connected already. */
    invite(app: string, guests: Iterable<Guest>) {
      for (const guest of guests)
        if (guest.name === app) {
          guest.later = false
          if (!known(app)) ask(guest)
        }
    },
    review() {
      if (!settings().ai) for (const one of open.values()) one.say(null)
    },
    leave(guest: Guest) {
      for (const one of open.values())
        if (one.guests.delete(guest) && !one.guests.size) one.say(null)
    },
  }
}
