import { silent } from './small.ts'

const pino = Object.assign(() => silent, { destination: () => ({}) })
export { pino }
export default pino
