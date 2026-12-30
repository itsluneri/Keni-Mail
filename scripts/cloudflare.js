// Registers Keni Mail at Cloudflare, so people can press Connect instead of making a key.
// Run it once with `pnpm cloudflare`. It takes the token from what you copied, uses it once and
// never saves or shows it.
import { execFile } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { platform, stdin, stdout } from 'node:process'
import { createInterface } from 'node:readline/promises'
import { promisify } from 'node:util'
import { HOME } from '../src/shared/cloudflare.ts'

const { KENI_CLOUDFLARE_API, KENI_CLOUDFLARE_FILE, KENI_CLOUDFLARE_COPIED } = process.env
const API = KENI_CLOUDFLARE_API ?? 'https://api.cloudflare.com/client/v4'
const FILE = KENI_CLOUDFLARE_FILE ?? 'src/shared/cloudflare-app.ts'
/** The names Cloudflare uses for them. */
const WANTED = [
  /^zone read$/i,
  /^zone settings (write|edit)$/i,
  /^email routing rules? (write|edit)$/i,
  /^email routing address(es)? (write|edit)$/i,
]
/** People can say no to these: sending, and seeing when a plan or a domain runs out. */
const EXTRA = [
  /^email sending (write|edit)$/i,
  /^(account )?billing read$/i,
  /^registrar( domains?)? read$/i,
]

const run = promisify(execFile)
const lines = createInterface({ input: stdin, output: stdout })

async function clipboard() {
  if (KENI_CLOUDFLARE_COPIED !== undefined) return KENI_CLOUDFLARE_COPIED
  const [command, ...args] =
    platform === 'win32'
      ? ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', 'Get-Clipboard -Raw']
      : platform === 'darwin'
        ? ['pbpaste']
        : ['wl-paste', '--no-newline']
  const { stdout: text } = await run(command, args, { windowsHide: true }).catch(() => ({
    stdout: '',
  }))
  return text
}

/** Waits for Enter and takes what was copied, so nothing has to be pasted into a terminal. */
async function copied(question, find, wrong) {
  for (let left = 5; left > 0; left--) {
    await lines.question(question)
    const found = find.exec((await clipboard()).trim())
    if (found) return found[1]
    console.log(wrong)
  }
  throw new Error('That didn’t work five times, so this stops here.')
}

async function ask(key, method, path, body) {
  const answer = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch(() => {
    throw new Error('Cloudflare can’t be reached. Check your internet.')
  })
  const data = await answer.json().catch(() => ({}))
  if (answer.ok && data.success !== false) return data.result
  const said = (data.errors ?? []).map((one) => `${one.message} (${one.code})`).join(', ')
  throw Object.assign(new Error(said || `Error ${answer.status}`), { status: answer.status })
}

/** Says at which step it went wrong, with the words of Cloudflare behind it. */
const step = (text, hint) => (error) => {
  throw new Error(`${text} ${hint ?? ''}\nCloudflare says: ${error.message}`)
}

async function accountOf(key) {
  const all =
    (await ask(key, 'GET', '/accounts?per_page=50').catch((error) => {
      if (error.status === 401 || error.status === 400)
        return step(
          'Cloudflare doesn’t know this token.',
          'Copy it again, or make a new one.',
        )(error)
      return []
    })) ?? []
  if (all.length === 1) return all[0].id
  if (!all.length)
    return copied(
      `
Which account is it? Open https://dash.cloudflare.com, click your account, copy the address
from the top of your browser, come back here and press Enter. `,
      /dash\.cloudflare\.com\/([0-9a-f]{32})/i,
      'There was no account in what you copied. It looks like dash.cloudflare.com/ and then a long number.',
    )
  all.forEach((one, at) => console.log(`${at + 1}. ${one.name}`))
  const picked = all[Number(await lines.question('Which account? Type its number: ')) - 1]
  if (!picked) throw new Error('There is no account with that number.')
  return picked.id
}

async function register() {
  const now = await readFile(FILE, 'utf8').catch(() => '')
  const client = /client: '([^']+)'/.exec(now)?.[1] ?? ''

  console.log(`${
    client
      ? 'Keni Mail is registered already. This brings its permissions up to date.'
      : 'This registers Keni Mail in your own Cloudflare account.'
  }

1. Open https://dash.cloudflare.com/profile/api-tokens and choose Create Token.
2. Start from scratch with an Account policy, for the entire account.
3. Give it one permission: OAuth Clients, Edit. Nothing else.
4. Create it and click Copy.
`)
  const key = await copied(
    'When you have copied the token, come back here and press Enter. ',
    /^([\w.-]{30,400})$/,
    'What you copied isn’t a token. Click Copy at Cloudflare again.',
  )
  console.log('Got it. Checking.')
  const account = await accountOf(key)

  const known = await ask(key, 'GET', '/oauth/scopes').catch(
    step('The list of permissions didn’t load.'),
  )
  const find = (test) => known.find((one) => test.test(one.name))?.id
  const needed = WANTED.map(find)
  const extra = EXTRA.map(find).filter(Boolean)
  const scopes = [...needed, ...extra]
  if (needed.some((one) => !one) || !find(EXTRA[0])) {
    const near = known.filter((one) =>
      /zone|email|billing|registrar/i.test(`${one.id} ${one.name}`),
    )
    throw new Error(
      `Cloudflare calls something differently than expected. This list helps to fix it, there is nothing secret in it:\n${near.map((one) => `  ${one.id}  ${one.name}`).join('\n')}`,
    )
  }

  const at = `/accounts/${account}/oauth_clients`
  if (client)
    await ask(key, 'PATCH', `${at}/${client}`, { scopes, optional_scopes: extra }).catch(
      step('The permissions couldn’t be changed.', 'Does the token have OAuth Clients, Edit?'),
    )
  const made = client
    ? { client_id: client }
    : await ask(key, 'POST', at, {
        client_name: 'Keni Mail',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        // An app on a computer can’t keep a secret, so it proves itself in another way (PKCE).
        token_endpoint_auth_method: 'none',
        redirect_uris: [`http://${HOME.host}:${HOME.port}${HOME.path}`],
        scopes,
        optional_scopes: extra,
      }).catch(
        step('Keni Mail couldn’t be registered.', 'Does the token have OAuth Clients, Edit?'),
      )
  await writeFile(
    FILE,
    `// Written by \`pnpm cloudflare\`. The ID is not a secret. Without it people paste a key instead.
export const APP = {
  client: '${made.client_id}',
  scope: '${['offline_access', ...scopes].join(' ')}',
}
`,
  )
  if (client)
    return console.log(`
Done. Restart Keni Mail, open the page of your address and press Connect again.${
      extra.length < EXTRA.length
        ? '\nCloudflare doesn’t offer everything Keni Mail asked for, so it may not see your plan or domain.'
        : ''
    }
You can delete the token you just made. Keni Mail doesn’t need it anymore.`)
  console.log(`
Done. Restart Keni Mail, and it shows a Connect button.

Only you can use it for now. To let everyone in, open
https://dash.cloudflare.com/?to=/:account/oauth-clients
and make Keni Mail public. It needs a logo, a website and a DNS record there. That is permanent.
You can delete the token you just made. Keni Mail doesn’t need it anymore.`)
}

// It ends by itself. Stopping Node by force while a connection closes makes it crash on Windows.
await register()
  .catch((error) => {
    console.error(`\n${error.message}\n\nNothing was changed in Keni Mail.`)
    process.exitCode = 1
  })
  .finally(() => lines.close())
