import type { Ability, Ask, EngineEvent, Settings } from '../shared/types.ts'

export const ABILITIES: Record<Ability, string> = {
  read: 'Read and search',
  sort: 'Sort',
  write: 'Write drafts',
  send: 'Send',
  delete: 'Delete',
  files: 'Files',
  setup: 'Change settings',
}

export class Refused extends Error {}

export type Caller = {
  id: number
  name: string
  stop?: AbortSignal | undefined
  /** Waits until the user has answered, however long that takes. */
  patient?: boolean
}
export type Question = Pick<Ask, 'title' | 'lines' | 'yes'> & {
  text?: string
  draftId?: string
  same?(): boolean
}

type Open = { ask: Ask; caller: Caller; say(yes: boolean | null): void }
type Job = { caller: number; result: Promise<unknown>; yes: boolean }

const WAIT = 45_000
const KEEP = 10 * 60_000
const MOST = 12

const off = (ability: Ability) =>
  new Refused(
    `The user has “${ABILITIES[ability]}” turned off for AI. Tell them. They can change it in Keni Mail under Settings, AI.`,
  )

export function createGate({
  settings,
  emit,
  wait = WAIT,
}: {
  settings(): Settings
  emit(event: EngineEvent): void
  wait?: number
}) {
  const open = new Map<number, Open>()
  const jobs = new Map<number, Job>()
  let next = 1

  const level = (ability: Ability) => {
    const { ai, aiMay } = settings()
    return ai ? aiMay[ability] : 'off'
  }

  function drop(test: (one: Open) => boolean) {
    for (const one of open.values()) if (test(one)) one.say(null)
  }

  async function answerOf(id: number, patient = false) {
    const job = jobs.get(id)
    if (!job) throw new Refused('There is no such request.')
    if (patient) return job.result.finally(() => jobs.delete(id))
    let timer: NodeJS.Timeout | undefined
    const later = new Promise<typeof WAITING>((done) => {
      timer = setTimeout(() => done(WAITING), wait)
    })
    try {
      const result = await Promise.race([job.result, later])
      if (result !== WAITING) {
        jobs.delete(id)
        return result
      }
    } catch (error) {
      jobs.delete(id)
      throw error
    } finally {
      clearTimeout(timer)
    }
    if (job.yes)
      return {
        status: 'in_progress',
        request_id: id,
        next: 'The user said yes, and Keni Mail is doing it. Call check_request with this request_id to get the result. Do not do it again with another call.',
      }
    return {
      status: 'waiting_for_the_user',
      request_id: id,
      next: 'Nothing has happened yet. Keni Mail is showing the user a question. Call check_request with this request_id to get their answer. Do not ask again with another call.',
    }
  }

  const need = (ability: Ability) => {
    if (level(ability) === 'off') throw off(ability)
  }

  return {
    level,
    need,
    list: () => [...open.values()].map((one) => one.ask),
    answer(id: number, yes: boolean) {
      open.get(id)?.say(yes)
    },
    check(caller: Caller, id: number) {
      if (jobs.get(id)?.caller !== caller.id) throw new Refused('There is no such request.')
      return answerOf(id)
    },
    review: () => drop((one) => level(one.ask.ability) === 'off'),
    leave(caller: Caller) {
      drop((one) => one.caller.id === caller.id)
      for (const [id, job] of jobs) if (job.caller === caller.id) jobs.delete(id)
    },
    async pass(
      caller: Caller,
      ability: Ability,
      ask: () => Question,
      work: () => unknown,
      always = false,
    ) {
      need(ability)
      if (level(ability) === 'on' && !always) return work()
      if (open.size >= MOST)
        throw new Refused('Too many questions are waiting for the user already. Wait for answers.')
      const { same, text = '', draftId = '', title, lines, yes } = ask()
      const id = next++
      const said = new Promise<boolean | null>((resolve) => {
        const quit = () => one.say(null)
        const timer = setTimeout(quit, KEEP)
        const one: Open = {
          ask: {
            id,
            app: caller.name,
            ability,
            title: plain(title),
            lines: lines.map(plain),
            text: plain(text),
            yes,
            draftId,
          },
          caller,
          say(answer) {
            clearTimeout(timer)
            caller.stop?.removeEventListener('abort', quit)
            if (!open.delete(id)) return
            emit({ type: 'asks', fresh: null })
            resolve(answer)
          },
        }
        open.set(id, one)
        caller.stop?.addEventListener('abort', quit)
        emit({ type: 'asks', fresh: one.ask })
      })
      const result = said.then((yes) => {
        if (yes === null) throw new Refused('Nobody answered, so nothing happened.')
        if (!yes)
          throw new Refused('The user said no. Do not try it again or another way unless they ask.')
        const job = jobs.get(id)
        if (job) job.yes = true
        need(ability)
        if (same && !same())
          throw new Refused('It changed while the user was deciding, so nothing happened.')
        return work()
      })
      result.catch(() => {})
      jobs.set(id, { caller: caller.id, result, yes: false })
      return answerOf(id, caller.patient)
    },
  }
}

const WAITING = Symbol('waiting')

export const plain = (text: string) =>
  text.replace(/[\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]|(?!\n)\p{Cc}/gu, '')

export type Gate = ReturnType<typeof createGate>
