const LATER = /::|:(hover|active|visited|focus|before|after|first-letter|first-line)/i
const IMPORTANT = 1e12

const many = (text: string, what: RegExp) => text.match(what)?.length ?? 0

const weigh = (selector: string) =>
  many(selector, /#[\w-]+/g) * 10_000 +
  many(selector, /\.[\w-]+|\[[^\]]*\]|:[\w-]+/g) * 100 +
  many(selector, /(?:^|[\s>+~(])[a-z][\w-]*/gi)

export function settle(body: HTMLElement, css: string) {
  if (!css.trim()) return
  const sheet = new CSSStyleSheet()
  try {
    sheet.replaceSync(css)
  } catch {
    return
  }
  const won = new Map<HTMLElement, Map<string, { value: string; rank: number }>>()
  const until = performance.now() + 700
  let order = 0

  const apply = (selector: string, style: CSSStyleDeclaration) => {
    if (LATER.test(selector)) return
    let hits: HTMLElement[] = []
    try {
      hits = [...body.querySelectorAll<HTMLElement>(selector)]
      if (body.matches(selector)) hits.push(body)
    } catch {
      return
    }
    const weight = weigh(selector) * 10_000 + ++order
    for (const one of hits) {
      const mine = won.get(one) ?? new Map<string, { value: string; rank: number }>()
      won.set(one, mine)
      for (const name of style) {
        const rank = weight + (style.getPropertyPriority(name) ? IMPORTANT : 0)
        if (rank > (mine.get(name)?.rank ?? 0))
          mine.set(name, { value: style.getPropertyValue(name), rank })
      }
    }
  }
  const walk = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (performance.now() > until) return
      if (rule instanceof CSSMediaRule) {
        if (/^(only\s+)?(all|screen)$/i.test(rule.media.mediaText.trim())) walk(rule.cssRules)
      } else if (rule instanceof CSSStyleRule) {
        const { selectorText: text } = rule
        for (const one of text.includes('(') ? [text] : text.split(',')) apply(one, rule.style)
      }
    }
  }
  walk(sheet.cssRules)

  for (const [one, list] of won)
    for (const [name, { value, rank }] of list)
      if (!one.style.getPropertyValue(name) || rank > IMPORTANT) one.style.setProperty(name, value)
}
