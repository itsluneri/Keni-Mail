import type { Server } from '../shared/types.ts'

const LOCAL = /^(127\.0\.0\.1|localhost|::1)$/

export function encryption(server: Server) {
  const local = LOCAL.test(server.host)
  if (server.security === 'none' && !local)
    throw new Error(
      `${server.host} is set up without encryption, so Keni Mail won’t connect to it.`,
    )
  return local ? { rejectUnauthorized: false } : { minVersion: 'TLSv1.2' as const }
}
