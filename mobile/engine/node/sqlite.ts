import { platform } from '../platform.ts'

export type SQLInputValue = string | number | null | Uint8Array | bigint

type Base = ReturnType<ReturnType<typeof platform>['database']>

/** Keeps its place ready, and lets go of the database as soon as it has its answer. */
export class StatementSync {
  #it: ReturnType<Base['prepareSync']>
  constructor(it: ReturnType<Base['prepareSync']>) {
    this.#it = it
  }
  #do<T>(args: SQLInputValue[], read: (found: ReturnType<ReturnType<Base['prepareSync']>['executeSync']>) => T) {
    const found = this.#it.executeSync(args.map((one) => (typeof one === 'bigint' ? Number(one) : one)) as never)
    try {
      return read(found)
    } finally {
      found.resetSync()
    }
  }
  all(...args: SQLInputValue[]) {
    return this.#do(args, (found) => found.getAllSync())
  }
  get(...args: SQLInputValue[]) {
    return this.#do(args, (found) => found.getFirstSync() ?? undefined)
  }
  run(...args: SQLInputValue[]) {
    return this.#do(args, ({ changes, lastInsertRowId }) => ({
      changes,
      lastInsertRowid: lastInsertRowId,
    }))
  }
}

export class DatabaseSync {
  #base: Base
  constructor(path: string) {
    this.#base = platform().database(path)
  }
  exec(text: string) {
    this.#base.execSync(text)
  }
  prepare(text: string) {
    return new StatementSync(this.#base.prepareSync(text))
  }
  close() {
    this.#base.closeSync()
  }
}
