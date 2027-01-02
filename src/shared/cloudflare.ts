/** What a key from Cloudflare has to be allowed to do, in the words of its own page. */
export const RIGHTS = {
  zone: 'Zone: Read',
  routing: 'Zone Settings: Edit',
  rules: 'Email Routing Rules: Edit',
  goals: 'Email Routing Addresses: Edit',
  sending: 'Email Sending: Edit',
  plan: 'Billing: Read',
  scripts: 'Workers Scripts: Edit',
  base: 'D1: Edit',
  kept: 'Workers KV Storage: Edit',
} as const
export type Right = keyof typeof RIGHTS

const FORM = [
  { key: 'zone', type: 'read' },
  { key: 'zone_settings', type: 'edit' },
  { key: 'email_routing_rule', type: 'edit' },
  { key: 'email_routing_address', type: 'edit' },
  { key: 'email_sending', type: 'edit' },
  { key: 'billing', type: 'read' },
]

const pageFor = (rights: typeof FORM) =>
  `https://dash.cloudflare.com/profile/api-tokens?${new URLSearchParams({
    permissionGroupKeys: JSON.stringify(rights),
    accountId: '*',
    zoneId: 'all',
    name: 'Keni Mail',
  })}`

/** Opens the form for a new key. Cloudflare leaves out what it doesn’t know, so people check it. */
export const KEY_PAGE = pageFor(FORM)
/** An address with a mailbox of its own also needs a place there, so this key may do more. */
export const BOX_PAGE = pageFor([
  ...FORM,
  { key: 'workers_scripts', type: 'edit' },
  { key: 'workers_kv_storage', type: 'edit' },
  { key: 'd1', type: 'edit' },
])

/** Where Cloudflare comes back to after a sign-in. It only knows this one address. */
export const HOME = { host: 'localhost', port: 38271, path: '/cloudflare' }

/** The part before the @. */
export const isLocal = (text: string) =>
  /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/i.test(text) && !text.includes('..')
