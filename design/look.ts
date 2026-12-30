/**
 * The app can be light or dark whatever the computer says. A browser can't, so this answers for it
 * and turns the rules for the other look off.
 */
type Look = 'light' | 'dark'
const real = window.matchMedia.bind(window)
const system = real('(prefers-color-scheme: dark)')
const asked = new Set<() => void>()
const texts = new WeakMap<CSSMediaRule, string>()
let wanted: 'system' | Look = 'system'

const look = (): Look => (wanted === 'system' ? (system.matches ? 'dark' : 'light') : wanted)

function turn(rules: CSSRuleList) {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule) {
      const text = texts.get(rule) ?? rule.media.mediaText
      if (text.includes('prefers-color-scheme')) {
        texts.set(rule, text)
        const next = text.replace(/\(prefers-color-scheme:\s*(\w+)\)/g, (_, one: string) =>
          one === look() ? '(min-width: 0px)' : '(max-width: 0px)',
        )
        if (rule.media.mediaText !== next) rule.media.mediaText = next
      }
    }
    if ('cssRules' in rule) turn(rule.cssRules as CSSRuleList)
  }
}

function apply() {
  document.documentElement.style.colorScheme = look()
  for (const sheet of document.styleSheets) turn(sheet.cssRules)
}

export function setLook(next: typeof wanted) {
  wanted = next
  apply()
  asked.forEach((run) => run())
}

window.matchMedia = (query) => {
  const [, one = ''] = /prefers-color-scheme:\s*(\w+)/.exec(query) ?? []
  if (!one) return real(query)
  const it = new EventTarget()
  asked.add(() => it.dispatchEvent(new Event('change')))
  return Object.defineProperties(it, {
    matches: { get: () => look() === one },
    media: { value: query },
  }) as MediaQueryList
}

system.addEventListener('change', () => setLook(wanted))
// Styles come in again after every change to them.
new MutationObserver(apply).observe(document.head, {
  childList: true,
  subtree: true,
  characterData: true,
})
