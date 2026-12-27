const PRIVATE =
  /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|22[4-9]\.|2[3-5]\d\.|::1?$|f[cd]|fe[89ab]|::ffff:)/i

export const isPrivate = (address: string) => PRIVATE.test(address)

export function isNearby(host: string) {
  const name = host.toLowerCase().replace(/^\[|\]$|\.$/g, '')
  if (/^[\d.]+$/.test(name) || name.includes(':')) return isPrivate(name)
  return !name.includes('.') || /\.(local|localhost|internal|lan|home|intranet|arpa)$/.test(name)
}
