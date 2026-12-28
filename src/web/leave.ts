import { bridge, engine } from './engine.ts'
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
    } else toast(how === 'mail' ? `Sent ${name} an unsubscribe email` : `Unsubscribed from ${name}`)
    return how
  } catch (error) {
    fail(error)
    return ''
  }
}
