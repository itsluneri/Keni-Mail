const QUOTE_START = [
  /^[^\S\n]{0,20}(On|Am|Le|El|Il|Op)\b.{5,200}(wrote|schrieb|écrit|escribió|scritto|schreef).{0,80}:[^\S\n]{0,20}$/m,
  /^[^\S\n]{0,20}-{2,20}[^\S\n]{0,20}(Original Message|Ursprüngliche Nachricht|Forwarded message)[^\S\n]{0,20}-{2,20}[^\S\n]{0,20}$/im,
  /^_{10,200}[^\S\n]{0,20}$/m,
]

export function splitQuote(text: string) {
  let at = text.length
  for (const pattern of QUOTE_START) {
    const found = pattern.exec(text)
    if (found && found.index < at) at = found.index
  }
  const lines = text.slice(0, at).split('\n')
  let end = lines.length
  while (end > 0 && (lines[end - 1]?.startsWith('>') || !lines[end - 1]?.trim())) end--
  const visible = lines.slice(0, end).join('\n')
  if (!visible.trim()) return { visible: text, quoted: '' }
  return { visible, quoted: text.slice(visible.length).replace(/^\n+/, '') }
}

/** What really goes out: the text with the signature below it. */
export const signed = ({ text, signature }: { text: string; signature: string }) =>
  signature ? `${text.trimEnd()}\n\n${signature}`.trimStart() : text
