import type { Settings } from './types.ts'

type Told = Pick<Settings, 'notify' | 'notifyFor'>

export const tells = ({ notify, notifyFor }: Told, category: string) =>
  notify === 'all' ||
  (notify === 'important' && /^(important$|own:)/.test(category)) ||
  (notify === 'some' && notifyFor.includes(category))

export function tellAbout(now: Told, every: string[], category: string, on: boolean): Told {
  const next = every.filter((one) => (one === category ? on : tells(now, one)))
  const same = (notify: Told['notify']) =>
    every.every((one) => next.includes(one) === tells({ notify, notifyFor: [] }, one))
  const plain = (['none', 'important', 'all'] as const).find(same)
  return plain ? { notify: plain, notifyFor: [] } : { notify: 'some', notifyFor: next }
}
