import { Linking } from 'react-native'
import { computerIn } from './computer.ts'
import { letterIn } from './mailto.ts'
import { mailApp, updates } from './phone'
import { get, say, set, write } from './store.ts'

/** Opens a link. An address is written to right here. */
export function openLink(url: string) {
  const letter = letterIn(url)
  if (letter) return write(letter, 'list')
  void Linking.openURL(url).catch(() => {})
}

/* Keni as the app for mail links */

let choosing = false
/** Android asks which app it should be. What it opens then comes right back to us. */
export function chooseKeni() {
  choosing = true
  void Linking.openURL('mailto:').catch(() => (choosing = false))
}

function came(url?: string | null) {
  const at = url && updates ? computerIn(url) : null
  // Any page could have such a link, so somebody has to say yes first.
  if (at) return void setTimeout(() => set({ sheet: { kind: 'computer', at } }), 700)
  const letter = url ? letterIn(url) : null
  if (!letter) return
  const asked = choosing
  choosing = false
  // Our own question has nothing in it. Anything else is somebody who wants to write.
  if (asked && !letter.to?.length && !letter.subject && !letter.text) {
    // Some phones open it only this one time, and ask for more the next time.
    const look = async (left: number): Promise<void> => {
      await new Promise((done) => setTimeout(done, 900))
      if ((await mailApp())?.who === 'keni') return say('Mail links open in Keni now')
      if (left) return look(left - 1)
      say('Tap it once more, then on Always')
    }
    // Android opens us first, and only writes it down some seconds after that.
    return void look(4).catch(() => {})
  }
  // Without an account there is nobody to write as.
  if (!get().accounts.length) return
  // Something may be half written already. That stays, and the link waits for nobody.
  if (get().writing) return say('Finish this mail first')
  set({ sheet: null, looking: null })
  write(letter, 'list')
}

/** Links to addresses in other apps, if Keni is the one for them. */
export function listenToLinks() {
  void Linking.getInitialURL().then(came, () => {})
  Linking.addEventListener('url', ({ url }) => came(url))
}
