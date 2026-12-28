import type { Store } from './db.ts'
import { judge, likeness, tokensOf } from './spam.ts'

export function createGuard(store: Store) {
  function teach(id: number, kind: -1 | 0 | 1) {
    const it = store.evidence(id)
    if (!it || it.learned === kind || (!it.loaded && kind)) return
    const tokens = tokensOf({ ...it, from: it.from.address, name: it.from.name })
    if (it.learned) store.count(tokens, it.learned, -1)
    if (kind) store.count(tokens, kind, 1)
    store.setLearned(id, kind)
  }

  function look(id: number) {
    const it = store.evidence(id)
    if (!it || it.mine) return
    if (it.role === 'junk') {
      // Blocked people can write perfectly normal mail.
      const blocked = store.isBlocked(it.accountId, it.from.address)
      if (it.trust <= 0 && !it.learned && !blocked) teach(id, -1)
      return
    }
    const tokens = tokensOf({ ...it, from: it.from.address, name: it.from.name })
    const learned = it.learned ? null : likeness(tokens, store.seenTokens(tokens), store.taught())
    const found = judge({ ...it, learned })
    store.setVerdict(id, found.verdict, found.score, found.why)
    if (found.verdict === 'ok' && it.known && !it.learned) teach(id, 1)
  }

  return {
    look(ids: number[]) {
      if (ids.length) store.transaction(() => ids.forEach(look))
    },
    decide(ids: number[], kind: 'spam' | 'good' | 'keep') {
      store.transaction(() => {
        for (const id of ids) {
          const it = store.evidence(id)
          if (!it || it.mine) continue
          teach(id, kind === 'spam' ? -1 : 1)
          if (kind === 'spam' && !it.known) store.trust(it.accountId, it.from.address, -1)
          if (kind === 'good') store.trust(it.accountId, it.from.address, 1)
          if (kind === 'good') store.setVerdict(id, 'ok', 0, [])
        }
      })
    },
    forget(ids: number[]) {
      store.transaction(() => {
        for (const id of ids) {
          const it = store.evidence(id)
          if (!it || it.mine) continue
          teach(id, 0)
          store.trust(it.accountId, it.from.address, 0)
          look(id)
        }
      })
    },
  }
}

export type Guard = ReturnType<typeof createGuard>
