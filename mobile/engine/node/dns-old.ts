import { old, promises } from './dns.ts'

export { promises }
export const { resolve4, resolve6, lookup } = old
export default old
