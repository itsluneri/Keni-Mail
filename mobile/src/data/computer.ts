import AsyncStorage from '@react-native-async-storage/async-storage'

/** A computer in the same wifi that has new versions of the app while somebody works on it. */
export type Computer = { host: string; port: number }

const KEY = 'keni.computer'
/** Only what can’t be anywhere else than at home. */
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/

/** Reads the link on the page that the computer shows. Null when it is some other one. */
export function computerIn(url: string): Computer | null {
  const [, host = '', port = ''] = /^kenimail:\/\/computer\?h=([\d.]+)&p=(\d+)$/.exec(url) ?? []
  const parts = host.split('.')
  if (!PRIVATE.test(host) || parts.length !== 4 || parts.some((one) => !one || Number(one) > 255))
    return null
  return Number(port) > 0 && Number(port) < 65_536 ? { host, port: Number(port) } : null
}

let kept: Computer | null | undefined
export async function computer() {
  if (kept !== undefined) return kept
  try {
    kept = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as Computer | null
  } catch {
    kept = null
  }
  return kept
}
export async function keepComputer(at: Computer | null) {
  kept = at
  await (at ? AsyncStorage.setItem(KEY, JSON.stringify(at)) : AsyncStorage.removeItem(KEY))
}
