import { crc32, deflateSync } from 'node:zlib'

const NOTES = [
  'Nobody found the archive by themselves.',
  'Four of them went for search instead.',
  'Everyone liked that a mail opens next to the list.',
  'Two people looked for a print button.',
]
const TERMS = [
  '1. The studio draws forty icons in two sizes.',
  '2. The client pays half at the start and half at the end.',
  '3. Both sides can stop with two weeks notice.',
  '4. The studio keeps the source files for three years.',
]

/** A small but real PDF, so the demo has something to show. */
function pdf(title: string, lines: string[]) {
  const text = (words: string, size: number, y: number) =>
    `BT /F1 ${size} Tf 72 ${y} Td (${words.replace(/[()\\]/g, '\\$&')}) Tj ET`
  const page = [text(title, 22, 740), ...lines.map((one, n) => text(one, 12, 700 - n * 22))].join(
    '\n',
  )
  const parts = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${page.length} >>\nstream\n${page}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const at = parts.map((part, n) => {
    const start = out.length
    out += `${n + 1} 0 obj\n${part}\nendobj\n`
    return start
  })
  const table = out.length
  out += `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${at
    .map((one) => `${String(one).padStart(10, '0')} 00000 n \n`)
    .join('')}`
  out += `trailer\n<< /Size ${parts.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

type Paint = (x: number, y: number) => [number, number, number]

function png(width: number, height: number, paint: Paint) {
  const rows = Buffer.alloc(height * (width * 3 + 1))
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      rows.set(paint(x / width, y / height), y * (width * 3 + 1) + 1 + x * 3)
  const part = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const size = Buffer.alloc(4)
    size.writeUInt32BE(data.length)
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc32(body))
    return Buffer.concat([size, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    part('IHDR', head),
    part('IDAT', deflateSync(rows)),
    part('IEND', Buffer.alloc(0)),
  ])
}

const garden: Paint = (x, y) => {
  const hill = 0.62 + 0.09 * Math.sin(x * 7) + 0.03 * Math.sin(x * 23)
  if (Math.hypot(x - 0.74, (y - 0.24) * 0.7) < 0.07) return [255, 226, 140]
  if (y > hill + 0.14) return [52, 104, 62]
  if (y > hill) return [96, 150, 84]
  return [150 + 70 * y, 196 + 30 * y, 236 - 20 * y]
}

const cat: Paint = (x, y) => {
  const far = Math.hypot(x - 0.5, y - 0.58)
  const ear = y > 0.2 && y < 0.42 && Math.abs(Math.abs(x - 0.5) - 0.16) < (y - 0.2) * 0.45
  const eye = Math.hypot(Math.abs(x - 0.5) - 0.1, y - 0.52) < 0.03
  if (eye) return [246, 206, 88]
  return far < 0.27 || ear ? [58, 54, 60] : [226, 208, 190]
}

export const INTERVIEWS = pdf('What five people told us', NOTES)
export const AGREEMENT = pdf('Agreement', TERMS)
export const GARDEN = png(960, 640, garden)
export const CAT = png(480, 480, cat)

const soon = new Date()
soon.setDate(soon.getDate() + 2)
soon.setHours(15, 0, 0, 0)
const stamp = (at: Date) => at.toISOString().replace(/[-:]|\.\d+/g, '')

export const MEETING = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'METHOD:REQUEST',
  'BEGIN:VEVENT',
  'UID:icons@example.com',
  `DTSTART:${stamp(soon)}`,
  `DTEND:${stamp(new Date(soon.getTime() + 1_800_000))}`,
  'SUMMARY:Icons\\, second look',
  'LOCATION:Small room\\, second floor',
  'DESCRIPTION:https://meet.google.com/abc-defg-hij',
  'ORGANIZER;CN=Amara Nwosu:mailto:amara@example.com',
  'ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:hello@keni.test',
  'ATTENDEE;PARTSTAT=ACCEPTED;CN=Ida Holm:mailto:ida@example.com',
  'ATTENDEE;PARTSTAT=ACCEPTED;CN=Marek Dvorak:mailto:marek@example.com',
  'END:VEVENT',
  'END:VCALENDAR',
  '',
].join('\r\n')
