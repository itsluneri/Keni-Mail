import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Server } from '../shared/types.ts'

export type OAuthSecret = {
  kind: 'oauth'
  provider: 'gmail' | 'outlook'
  clientId: string
  clientSecret: string
  refreshToken: string
  accessToken: string
  expires: number
}

type Endpoints = {
  authorize: string
  token: string
  consent: string
  mail: string
  host: string
  extra: Record<string, string>
  imap: Server
  smtp: Server
}

export const ENDPOINTS: Record<'gmail' | 'outlook', Endpoints> = {
  gmail: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    consent: 'https://mail.google.com/',
    mail: 'https://mail.google.com/',
    host: '127.0.0.1',
    extra: { access_type: 'offline', prompt: 'consent' },
    imap: { host: 'imap.gmail.com', port: 993, security: 'tls' },
    smtp: { host: 'smtp.gmail.com', port: 465, security: 'tls' },
  },
  outlook: {
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    consent:
      'offline_access https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send https://graph.microsoft.com/Mail.Send',
    mail: 'offline_access https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send',
    host: 'localhost',
    extra: { prompt: 'select_account' },
    imap: { host: 'outlook.office365.com', port: 993, security: 'tls' },
    smtp: { host: 'smtp.office365.com', port: 587, security: 'starttls' },
  },
}

export const GRAPH_SEND = 'offline_access https://graph.microsoft.com/Mail.Send'

const DONE = (title: string, line: string) => `<!doctype html><meta charset="utf-8">
<title>Keni Mail</title>
<style>body{font:15px/24px -apple-system,Segoe UI,sans-serif;display:grid;place-content:center;height:100vh;margin:0;text-align:center;color:#111;background:#fff}p{color:#5a5a5a;margin:4px 0}@media(prefers-color-scheme:dark){body{background:#161616;color:#eee}p{color:#a0a0a0}}</style>
<div><strong>${title}</strong><p>${line}</p></div>`

export async function post(url: string, form: Record<string, string>) {
  const answer = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(20_000),
  })
  const data = (await answer.json().catch(() => ({}))) as Record<string, string | number>
  if (!answer.ok)
    throw Object.assign(
      new Error(
        String(data.error_description ?? data.error ?? `Sign-in failed (${answer.status})`),
      ),
      { expired: data.error === 'invalid_grant' },
    )
  return data
}

type Visit = { authorize: string; host: string; query: Record<string, string> } & {
  /** Some companies only come back to the one address they know. */
  port?: number
  path?: string
}

/** Opens the sign-in page in the browser and waits until it comes back with a code. */
export async function visit(
  { authorize, host, query, port = 0, path = '/' }: Visit,
  open: (url: string) => void,
) {
  const verifier = randomBytes(48).toString('base64url')
  const state = randomBytes(16).toString('base64url')
  const server = createServer()
  await new Promise<void>((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) =>
      reject(
        error.code === 'EADDRINUSE'
          ? new Error('Another sign-in is still open. Finish it or try again in a moment.')
          : error,
      ),
    )
    server.listen(port, host, resolve)
  })
  const home = `http://${host}:${(server.address() as AddressInfo).port}`
  const redirect = path === '/' ? home : home + path
  try {
    const code = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Sign-in took too long. Try again.')),
        5 * 60_000,
      )
      server.on('request', (request, response) => {
        const url = URL.parse(request.url ?? '/', home)
        if (
          url?.pathname !== path ||
          url.searchParams.get('state') !== state ||
          (!url.searchParams.has('code') && !url.searchParams.has('error'))
        ) {
          response.writeHead(404).end()
          return
        }
        const ok = url.searchParams.has('code')
        response.writeHead(ok ? 200 : 400, { 'content-type': 'text/html; charset=utf-8' })
        response.end(
          ok
            ? DONE('You’re signed in', 'You can close this tab and go back to Keni Mail.')
            : DONE('That didn’t work', 'Go back to Keni Mail and try again.'),
        )
        clearTimeout(timer)
        if (ok) resolve(url.searchParams.get('code') ?? '')
        else
          reject(new Error(url.searchParams.get('error_description') ?? 'Sign-in was cancelled.'))
      })
      const asked = new URLSearchParams({
        redirect_uri: redirect,
        response_type: 'code',
        state,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
        ...query,
      })
      open(`${authorize}?${asked}`)
    })
    return { code, redirect, verifier }
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

export async function signIn(
  provider: 'gmail' | 'outlook',
  client: { id: string; secret: string },
  email: string,
  open: (url: string) => void,
): Promise<OAuthSecret> {
  const { authorize, host, consent, extra, token, mail } = ENDPOINTS[provider]
  const query = { client_id: client.id, scope: consent, login_hint: email, ...extra }
  const { code, redirect, verifier } = await visit({ authorize, host, query }, open)
  const data = await post(token, {
    client_id: client.id,
    ...(client.secret ? { client_secret: client.secret } : {}),
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirect,
    code_verifier: verifier,
    scope: mail,
  })
  if (!data.refresh_token) throw new Error('The provider sent no refresh token. Try again.')
  return {
    kind: 'oauth',
    provider,
    clientId: client.id,
    clientSecret: client.secret,
    refreshToken: String(data.refresh_token),
    accessToken: String(data.access_token),
    expires: Date.now() + Number(data.expires_in ?? 3600) * 1000,
  }
}

export async function refresh(secret: OAuthSecret, scope = ENDPOINTS[secret.provider].mail) {
  const data = await post(ENDPOINTS[secret.provider].token, {
    client_id: secret.clientId,
    ...(secret.clientSecret ? { client_secret: secret.clientSecret } : {}),
    grant_type: 'refresh_token',
    refresh_token: secret.refreshToken,
    scope,
  })
  return {
    ...secret,
    refreshToken: String(data.refresh_token ?? secret.refreshToken),
    accessToken: String(data.access_token),
    expires: Date.now() + Number(data.expires_in ?? 3600) * 1000,
  }
}
