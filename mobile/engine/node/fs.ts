import { platform } from '../platform.ts'
import * as promises from './fs-promises.ts'
import { Readable } from './stream.ts'

export { promises }
export const existsSync = (path: string) => platform().files.exists(path)
/** Files that go out with a mail are small enough to be read at once. */
export function createReadStream(path: string) {
  let asked = false
  return new Readable({
    read(this: InstanceType<typeof Readable>) {
      if (asked) return
      asked = true
      promises.readFile(path).then(
        (data) => {
          this.push(data)
          this.push(null)
        },
        (error: Error) => this.destroy(error),
      )
    },
  })
}
export const stat = (path: string, done: (error: Error | null, found?: unknown) => void) =>
  void promises.stat(path).then((found) => done(null, found), done)
export default { promises, existsSync, createReadStream, stat }
