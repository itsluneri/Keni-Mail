import type { LeaveResult, ListTarget } from '../shared/types.ts'
import { bridge, engine } from './engine.ts'
import { mailto } from './compose.ts'
import { fail, hideToast, toast } from './store.ts'

export { hasLeft } from '../shared/leave.ts'

export async function leaveSender(accountId: number, address: string, name: string, mail = 0) {
  try {
    const { how, url } = await engine.leaveList(accountId, address, mail)
    if (how === 'page') {
      bridge.openExternal(url)
      toast(
        `Finish unsubscribing from ${name} in your browser`,
        {
          label: 'I’m done',
          run: () => {
            hideToast()
            void engine.markLeft(accountId, address).catch(fail)
          },
        },
        30_000,
      )
    } else if (how === 'write') {
      mailto(url)
      toast(`Send this mail to unsubscribe from ${name}`, undefined, 10_000)
    } else toast(how === 'mail' ? `Sent ${name} an unsubscribe email` : `Unsubscribed from ${name}`)
    return how
  } catch (error) {
    fail(error)
    return ''
  }
}

export async function leaveSelected(targets: ListTarget[], previous?: LeaveResult) {
  toast('Unsubscribing…')
  try {
    const result = await engine.leaveLists(targets)
    if (previous) {
      result.sent += previous.sent
      result.skipped += previous.skipped
      result.manual.push(...previous.manual)
    }
    const { sent, manual, failed, skipped } = result
    const summary = [
      sent && `${sent} unsubscribe request${sent === 1 ? '' : 's'} sent`,
      manual.length === 1
        ? `${manual[0]!.address.length < 42 ? manual[0]!.address : '1 list'} needs a browser`
        : manual.length && `${manual.length} lists need a browser`,
      skipped && `${skipped} skipped`,
      failed.length && `${failed.length} failed`,
    ]
      .filter(Boolean)
      .join(' · ')
    toast(
      summary,
      failed.length
        ? { label: 'Retry failed', run: () => void leaveSelected(failed, result) }
        : undefined,
      failed.length || manual.length ? 30_000 : 5000,
    )
  } catch (error) {
    fail(error)
  }
}
