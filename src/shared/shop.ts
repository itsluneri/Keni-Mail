/**
 * Where Keni Mail is sold. Nothing in here is secret, and a Polar access token must never be in the app: everything
 * that needs one is done by keni.app (shop/ in the website). `npm run shop` in the website prints the organization.
 * With it, the ready-made app needs a key or its trial. Started from the code it is free, and so are the tests (FREE).
 */
export const SHOP = {
  price: '$12.99',
  /** How many days somebody can try everything before buying it. */
  trial: 3,
  organization: '723f384f-f6b6-4b42-91e8-3800632c343b',
  checkout: 'https://keni.app/#pricing',
  api: 'https://api.polar.sh',
  /** The part of the website that talks to Polar. */
  site: 'https://keni.app/api',
}
/** “2 days left”, and hours on the last day. */
export function timeLeft(ends: number, now = Date.now()) {
  const hours = Math.max(1, Math.ceil((ends - now) / 3_600_000))
  const [count, word] = hours > 24 ? [Math.ceil(hours / 24), 'day'] : [hours, 'hour']
  return `${count} ${word}${count === 1 ? '' : 's'} left`
}
export type Shop = { api: string; organization: string; site?: string }
/** Nothing is locked here. */
export const FREE: Shop = { api: '', organization: '' }

/** The website opens this when somebody has just bought a key: keni-mail://license/KENI-… */
export const keyIn = (link: string) => {
  const found = /^keni-mail:\/\/license\/([A-Za-z0-9_-]{8,200})\/?$/i.exec(link.trim())
  return found?.[1] ?? ''
}
