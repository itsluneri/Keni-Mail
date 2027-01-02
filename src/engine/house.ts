/** Mail in a Cloudflare account. The mails themselves are in one storage, and what is known about them in another:
    `rev` goes up with every change, so the app only asks for what is new. */
export const SHELVES = `
CREATE TABLE IF NOT EXISTS mail (
  id TEXT PRIMARY KEY,
  box TEXT NOT NULL,
  came INTEGER NOT NULL,
  size INTEGER NOT NULL,
  folder TEXT NOT NULL DEFAULT 'inbox',
  seen INTEGER NOT NULL DEFAULT 0,
  starred INTEGER NOT NULL DEFAULT 0,
  answered INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mail_box ON mail (box, rev);
CREATE INDEX IF NOT EXISTS mail_rev ON mail (rev);
`.trim()

export const NEXT = '(SELECT COALESCE(MAX(rev), 0) + 1 FROM mail)'

/** Runs at Cloudflare for every new mail. It has no address on the web, so nobody can talk to it. If something goes
    wrong it says so, and then the other server tries again later. */
export const PROGRAM = `// Made by Keni Mail. It puts new mail into your own storage, and only your key can read it.
export default {
  async email(mail, env) {
    const id = crypto.randomUUID()
    const box = mail.to.toLowerCase().replace(/\\+[^@]*@/, '@')
    await env.KEPT.put(id, mail.raw)
    try {
      await env.BASE.prepare(
        'INSERT INTO mail (id, box, came, size, rev) VALUES (?, ?, ?, ?, ${NEXT})',
      )
        .bind(id, box, Date.now(), mail.rawSize)
        .run()
    } catch (error) {
      await env.KEPT.delete(id)
      throw error
    }
  },
}
`
