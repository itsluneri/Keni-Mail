// Mail servers for trying the app on a test phone: node test/phone-servers.mjs, then `adb reverse` for both ports.
import { startImap, startSmtp } from '../../test/servers.ts'

const ME = 'leni@keni.test'
const PASS = 'test-password'
const ago = (minutes) => new Date(Date.now() - minutes * 60_000)
const long = 'This is a longer mail, so there is something to scroll. '.repeat(30)
const names = ['Nora Lind', 'Marek Dvorak', 'Ida Holm', 'Theo Lambert', 'Sofia Reyes', 'Hanna Vogt']
const INBOX = Array.from({ length: 160 }, (_, n) => {
  const name = names[n % names.length]
  return {
    from: [name, `${name.split(' ')[0].toLowerCase()}@example.com`],
    subject: ['Dinner on Friday?', 'The plan for next week', 'Photos from Sunday', 'Your order 20418', 'Notes from the call', 'Invoice 1042'][n % 6] + (n > 5 ? ` ${n}` : ''),
    text: n % 6 === 0 ? 'Hi Leni,\n\ncan you come on Friday at seven? Let me know.\n\nNora' : `Hi Leni,\n\n${long}`,
    at: ago(n * 190 + 3),
    flags: n % 4 ? ['\\Seen'] : [],
    ...(n % 6 === 3
      ? {
          html: `<html><body bgcolor="#f4f4f4"><table width="600" align="center" bgcolor="#ffffff"><tr><td style="padding:24px"><h1>Thanks for your order</h1><p>It leaves our warehouse tomorrow.</p><table width="100%"><tr><td>Desk lamp</td><td align="right">39.99</td></tr></table></td></tr></table></body></html>`,
          headers: { 'List-Unsubscribe': '<https://example.com/leave>' },
        }
      : {}),
    ...(n === 2 ? { files: [{ filename: 'plan.txt', content: 'the plan' }] } : {}),
  }
})
const imap = await startImap(ME, PASS, { INBOX }, { port: 1143, gmail: true, plugins: ['ID', 'IDLE', 'MOVE', 'UIDPLUS', 'ENABLE', 'CONDSTORE', 'SPECIAL-USE', 'NAMESPACE', 'UNSELECT', 'LITERALPLUS', 'ESEARCH', 'UTF8=ACCEPT', 'LIST-EXTENDED', 'LIST-STATUS', 'QUOTA', 'SASL-IR', 'X-GM-EXT-1', 'COMPRESS'] })
const smtp = await startSmtp(ME, PASS, 1025)
console.log(`${ME}, IMAP ${imap.port}, SMTP ${smtp.port}`)
let n = 0
process.stdin.on('data', () => {
  const seed = { from: ['Nora Lind', 'nora@example.com'], subject: `Just now ${++n}`, text: 'Can you call me back today?', at: new Date() }
  void imap.deliver(seed).then(() => console.log('delivered'))
})
