/** What a key from Cloudflare has to be allowed to do, in the words of its own page. */
export const RIGHTS = {
  zone: 'Zone: Read',
  routing: 'Zone Settings: Edit',
  rules: 'Email Routing Rules: Edit',
  goals: 'Email Routing Addresses: Edit',
  sending: 'Email Sending: Edit',
  plan: 'Billing: Read',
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

/** Opens the form for a new key. Cloudflare leaves out what it doesn’t know, so people check it. */
export const KEY_PAGE = `https://dash.cloudflare.com/profile/api-tokens?${new URLSearchParams({
  permissionGroupKeys: JSON.stringify(FORM),
  accountId: '*',
  zoneId: 'all',
  name: 'Keni Mail',
})}`

/** Where Cloudflare comes back to after a sign-in. It only knows this one address. */
export const HOME = { host: 'localhost', port: 38271, path: '/cloudflare' }

/** The part before the @. */
export const isLocal = (text: string) =>
  /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/i.test(text) && !text.includes('..')
