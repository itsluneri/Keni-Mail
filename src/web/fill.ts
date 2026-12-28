import { escapeHtml } from '../shared/escape.ts'
import type { Address, Template } from '../shared/types.ts'

/** Turns `{name}` into the first name, or into a gap that Keni Mail asks about before sending. */
export function filled({ subject, html }: Template, who: Address | undefined) {
  const full = who?.name.trim() ?? ''
  // Doe, John
  const [last = '', rest = ''] = full.split(',')
  const first = (rest.trim() || last).split(/\s+/)[0] || '___'
  return {
    subject: subject.replace(/\{name\}/gi, first),
    html: html.replace(/\{name\}/gi, escapeHtml(first)),
  }
}
