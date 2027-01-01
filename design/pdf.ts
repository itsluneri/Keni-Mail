/** What stands on the page: a line, a headline, or a name with a number at the end of its line. */
export type Line = string | { head: string } | [name: string, value: string, bold?: boolean]

const WIDE = 595
const TALL = 842
const EDGE = 66

/** The few letters that have another number in a PDF. */
const WIN: Record<string, number> = {
  '€': 0x80,
  '…': 0x85,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '–': 0x96,
}
const safe = (text: string) =>
  Array.from(text, (one) => String.fromCharCode(WIN[one] ?? one.charCodeAt(0)))
    .join('')
    .replace(/[\\()]/g, '\\$&')

/** Close enough for words that end at the right edge. */
const long = (text: string, size: number) =>
  Array.from(text).reduce((sum, one) => sum + (/[.,: ]/.test(one) ? 0.278 : 0.556), 0) * size

const wrap = (text: string, most: number) =>
  text.split(' ').reduce<string[]>((lines, word) => {
    const last = lines.at(-1)
    if (last === undefined || `${last} ${word}`.length > most) lines.push(word)
    else lines[lines.length - 1] = `${last} ${word}`
    return lines
  }, [])

/** A real PDF with one page, so a file opens here the way it does in the app. */
export function makePdf(title: string, lines: Line[]) {
  const ink: string[] = []
  let y = TALL - 104
  const say = (text: string, x: number, size: number, bold = false, gray = 0.16) =>
    ink.push(
      `${gray} g BT /F${bold ? 2 : 1} ${size} Tf ${x.toFixed(1)} ${y} Td (${safe(text)}) Tj ET`,
    )
  say(title, EDGE, 27, true, 0.05)
  y -= 46
  for (const line of lines) {
    if (typeof line === 'string') {
      for (const part of wrap(line, 86)) {
        say(part, EDGE, 11.5, false, 0.22)
        y -= 18
      }
      y -= 9
    } else if ('head' in line) {
      y -= 10
      say(line.head, EDGE, 12.5, true, 0.08)
      y -= 21
    } else {
      const [name, value, bold] = line
      say(name, EDGE, 11.5, bold, 0.16)
      say(value, WIDE - EDGE - long(value, 11.5), 11.5, bold, 0.16)
      y -= 11
      ink.push(`0.86 G 0.7 w ${EDGE} ${y} m ${WIDE - EDGE} ${y} l S`)
      y -= 19
    }
  }
  const body = ink.join('\n')
  const font = (name: string) =>
    `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`
  const things = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDE} ${TALL}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    font('Helvetica'),
    font('Helvetica-Bold'),
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
  ]
  let out = '%PDF-1.4\n'
  const at = things.map((thing, n) => {
    const start = out.length
    out += `${n + 1} 0 obj\n${thing}\nendobj\n`
    return start
  })
  const table = out.length
  out += `xref\n0 ${things.length + 1}\n0000000000 65535 f \n${at.map((one) => `${String(one).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${things.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF`
  return new Blob([Uint8Array.from(out, (one) => one.charCodeAt(0))], { type: 'application/pdf' })
}
