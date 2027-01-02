import icloud from './brands/icloud.png'
import logos from './logos.json'

/**
 * Made-up mails the way they really arrive: tables in tables, styles in the head, old tags from Word,
 * hidden first lines, pictures that would tell the sender that somebody looks. They go through the same
 * cleaning as in the app (src/web/html.ts).
 */
export type Letter = {
  html?: string
  /** The plain version. Without one it is the text from the list. */
  text?: string
  /** Who else got it. */
  cc?: string[]
  /** Pictures that came along inside the mail. */
  inline?: Record<string, string>
  /** The sender has marked it. */
  sensitive?: string
}

const PHOTOS = import.meta.glob<string>('./photos/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
})
/** A photo that lies next to this file (photos/sources.txt says where they are from). */
export const photo = (name: string) => PHOTOS[`./photos/${name}.jpg`] ?? ''

/** What stands behind the addresses of pictures. Nothing is ever loaded from the web here. */
const FAR = 'https://pictures.example'
const PICTURES: Record<string, string> = {
  [`${FAR}/ikea.png`]: logos['ikea.com'].src,
  [`${FAR}/dhl.png`]: logos['dhl.com'].src,
  [`${FAR}/github.png`]: logos['github.com'].src,
  [`${FAR}/apple.png`]: logos['apple.com'].src,
  [`${FAR}/icloud.png`]: icloud,
  [`${FAR}/figma.png`]: logos['figma.com'].src,
  [`${FAR}/cloudflare.png`]: logos['cloudflare.com'].src,
}

const loaded = new Map<string, Promise<string>>()
/** A picture as part of the page, which is how the app gives them to a mail too. */
export function pictureOf(address: string) {
  const known = loaded.get(address)
  if (known) return known
  const job = (async () => {
    const near = PICTURES[address] ?? photo(/\/([\w-]+)\.jpg$/.exec(address)?.[1] ?? address)
    if (!near || near.startsWith('data:')) return near
    const blob = await (await fetch(near)).blob()
    return new Promise<string>((done) => {
      const reader = new FileReader()
      reader.onload = () => done(String(reader.result))
      reader.readAsDataURL(blob)
    })
  })()
  loaded.set(address, job)
  return job
}

const SANS = 'Helvetica,Arial,sans-serif'

/** What most senders put around their mail. */
const page = (ground: string, inside: string, first = '', css = '') =>
  `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style type="text/css">body{margin:0;padding:0}${css}
@media only screen and (max-width:480px){.half{display:block!important;width:100%!important}.pad{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body bgcolor="${ground}" style="margin:0;background-color:${ground}"><div style="display:none;max-height:0;overflow:hidden">${first}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${ground}"><tr><td align="center" style="padding:28px 12px">${inside}</td></tr></table></body></html>`

/** Tells the sender when the mail is opened. It never gets loaded. */
const SPY = '<img src="https://track.example/open.gif?u=20418" width="1" height="1" alt="">'

const box = (width: number, style: string, inside: string) =>
  `<table role="presentation" width="${width}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${width}px;${style}">${inside}</table>`

const go = (text: string, color: string, style = '') =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${color}" style="border-radius:22px;${style}"><a href="https://example.com/" style="display:inline-block;padding:12px 24px;font:700 14px ${SANS};color:#ffffff;text-decoration:none">${text}</a></td></tr></table>`

const thing = (picture: string, name: string, more: string, price: string) =>
  `<tr><td width="96" style="padding:14px 0;border-top:1px solid #dfdfdf"><img src="${FAR}/${picture}" width="96" height="96" alt="${name}" style="display:block;width:96px;height:96px;object-fit:cover;border:0"></td>
<td valign="top" style="padding:16px 18px;border-top:1px solid #dfdfdf;font:14px/20px ${SANS};color:#484848"><b style="color:#111111">${name}</b><br>${more}</td>
<td valign="top" align="right" style="padding:16px 0;border-top:1px solid #dfdfdf;font:700 14px/20px ${SANS};color:#111111">${price}</td></tr>`

const sum = (name: string, price: string, bold = false) =>
  `<tr><td style="padding:4px 0;font:${bold ? '700 16px' : '14px'}/22px ${SANS};color:${bold ? '#111111' : '#484848'}">${name}</td><td align="right" style="padding:4px 0;font:${bold ? '700 16px' : '14px'}/22px ${SANS};color:#111111">${price}</td></tr>`

const ikea = page(
  '#f5f5f5',
  box(
    600,
    'background:#ffffff',
    `<tr><td class="pad" style="padding:22px 40px;border-bottom:1px solid #dfdfdf"><img src="${FAR}/ikea.png" width="64" alt="IKEA" style="display:block;border:0"></td></tr>
<tr><td class="pad" style="padding:34px 40px 8px;font-family:${SANS}"><h1 style="margin:0 0 8px;font-size:28px;line-height:34px;color:#111111">Thanks for your order</h1>
<p style="margin:0;font-size:15px;line-height:23px;color:#484848">Order 20418 leaves our warehouse tomorrow. You’ll get the tracking number as soon as it does.</p></td></tr>
<tr><td class="pad" style="padding:20px 40px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${thing('lamp.jpg', 'Desk lamp', 'Moss green<br>1 piece', '€39.99')}${thing('bulb.jpg', 'LED bulb E14', 'Warm white, 470 lumen<br>2 pieces', '€7.98')}</table></td></tr>
<tr><td class="pad" style="padding:12px 40px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #dfdfdf;padding-top:12px">
${sum('Delivery', '€4.90')}${sum('Paid by card', '€52.87', true)}</table></td></tr>
<tr><td class="pad" bgcolor="#f5f5f5" style="padding:24px 40px;font:14px/21px ${SANS};color:#484848"><b style="color:#111111">Do you want to change something?</b><br>That works until eight in the evening. After that the lamp is already in its box.<div style="height:16px"></div>${go('Change the order', '#111111')}</td></tr>
<tr><td class="pad" style="padding:22px 40px 30px;font:12px/18px ${SANS};color:#767676">Nobody reads replies to this address. Questions? Write to <a href="mailto:help@ikea.com" style="color:#111111">help@ikea.com</a>.${SPY}</td></tr>`,
  ),
  'One desk lamp and two bulbs leave tomorrow.',
)

const step = (name: string, on: boolean, now = false) =>
  `<td width="25%" valign="top" style="padding:0 3px"><div style="height:5px;background:${on ? '#d40511' : '#e4e4e4'};font-size:0">&nbsp;</div><p style="margin:8px 0 0;font:${now ? '700 ' : ''}12px/16px ${SANS};color:${on ? '#191919' : '#8c8c8c'}">${name}</p></td>`

const dhl = page(
  '#f2f2f2',
  box(
    600,
    'background:#ffffff',
    `<tr><td bgcolor="#ffcc00" style="padding:14px 32px"><img src="${FAR}/dhl.png" width="44" height="44" alt="DHL" style="display:block;border:0"></td></tr>
<tr><td class="pad" style="padding:32px 32px 6px;font-family:${SANS}"><h1 style="margin:0 0 8px;font-size:26px;line-height:32px;color:#191919">It arrives tomorrow</h1><p style="margin:0;font-size:15px;line-height:23px;color:#4a4a4a">Parcel 4101 should reach you between 9 and 12.</p></td></tr>
<tr><td class="pad" style="padding:22px 29px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${step('Sent', true)}${step('On its way', true, true)}${step('At your door', false)}${step('Delivered', false)}</tr></table></td></tr>
<tr><td class="pad" style="padding:16px 32px 26px;font:14px/22px ${SANS};color:#4a4a4a">If nobody is home, we’ll leave it with a neighbor. You can also pick another day.</td></tr>
<tr><td class="pad" style="padding:0 32px 34px">${go('Follow the parcel', '#d40511', 'border-radius:4px')}</td></tr>`,
  ),
  'Parcel 4101 is on its way to you.',
)

const check = (name: string, time: string, good = true) =>
  `<tr><td width="28" style="padding:9px 0 9px 16px;border-top:1px solid #d1d9e0;font:700 14px ${SANS};color:${good ? '#1a7f37' : '#d1242f'}">${good ? '✓' : '✕'}</td><td style="padding:9px 8px;border-top:1px solid #d1d9e0;font:14px/20px ${SANS};color:#1f2328">${name}</td><td align="right" style="padding:9px 16px;border-top:1px solid #d1d9e0;font:12px/20px ui-monospace,Menlo,Consolas,monospace;color:#59636e">${time}</td></tr>`

const build = (nth: number, good: boolean, title: string, rows: string) =>
  page(
    '#ffffff',
    box(
      560,
      '',
      `<tr><td align="center" style="padding:4px 0 18px"><img src="${FAR}/github.png" width="32" height="32" alt="GitHub" style="display:block;border:0"></td></tr>
<tr><td align="center" style="padding:0 0 22px;font:600 22px/30px ${SANS};color:#1f2328">${title}</td></tr>
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #d1d9e0;border-radius:8px;border-collapse:separate"><tr><td colspan="3" bgcolor="#f6f8fa" style="padding:12px 16px;border-radius:8px 8px 0 0;font:600 14px/20px ${SANS};color:#1f2328">keni-mail, build ${nth} <span style="font-weight:400;color:#59636e">on main</span></td></tr>${rows}</table></td></tr>
<tr><td align="center" style="padding:24px 0 26px">${go('Open the build', good ? '#1f883d' : '#cf222e', 'border-radius:6px')}</td></tr>
<tr><td align="center" style="padding:16px 0 0;border-top:1px solid #d1d9e0;font:12px/18px ${SANS};color:#59636e">You get this because you watch keni-mail.<br><a href="https://example.com/settings" style="color:#0969da">Change what you get</a></td></tr>`,
    ),
  )

const signin = page(
  '#ffffff',
  box(
    520,
    'border:1px solid #d1d9e0;border-radius:8px',
    `<tr><td style="padding:28px 32px;font:14px/22px ${SANS};color:#1f2328"><img src="${FAR}/github.png" width="32" height="32" alt="GitHub" style="display:block;border:0;margin-bottom:18px"><h1 style="margin:0 0 10px;font-size:22px;line-height:28px;font-weight:600">New sign-in from Windows</h1><p style="margin:0 0 16px">Somebody signed in to your account from Windows. If that was you, you don’t have to do anything.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f8fa" style="border-radius:6px"><tr><td style="padding:14px 16px;font:13px/21px ${SANS};color:#59636e">Browser<br>Place</td><td style="padding:14px 16px;font:13px/21px ${SANS}">Chrome on Windows<br>Hamburg, Germany</td></tr></table><div style="height:20px"></div>${go('It wasn’t me', '#cf222e', 'border-radius:6px')}</td></tr>`,
  ),
)

const apple = page(
  '#ffffff',
  box(
    620,
    `font-family:-apple-system,${SANS}`,
    `<tr><td style="padding:4px 0 26px"><table role="presentation" width="100%"><tr><td><img src="${FAR}/apple.png" width="40" height="40" alt="Apple" style="display:block;border:0"></td><td align="right" style="font-size:30px;font-weight:300;color:#86868b">Receipt</td></tr></table></td></tr>
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f5f7" style="border-radius:12px"><tr><td class="half" valign="top" width="50%" style="padding:16px 20px;font-size:12px;line-height:19px;color:#1d1d1f"><span style="color:#86868b">Account</span><br>hi@keni.app</td><td class="half" valign="top" width="50%" style="padding:16px 20px;font-size:12px;line-height:19px;color:#1d1d1f"><span style="color:#86868b">Paid by</span><br>Card</td></tr></table></td></tr>
<tr><td style="padding:28px 0 10px;font-size:17px;font-weight:600;color:#1d1d1f">iCloud+</td></tr>
<tr><td style="border-top:1px solid #d2d2d7"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="72" style="padding:16px 0"><img src="${FAR}/icloud.png" width="56" height="56" alt="iCloud" style="display:block;border:0;border-radius:13px"></td><td style="padding:16px 0;font-size:14px;line-height:20px;color:#1d1d1f"><b>200 GB of storage</b><br><span style="color:#86868b">Every month, next on 30 January</span></td><td align="right" style="padding:16px 0;font-size:14px;font-weight:600;color:#1d1d1f">€2.99</td></tr></table></td></tr>
<tr><td style="border-top:1px solid #d2d2d7;padding:16px 0"><table role="presentation" width="100%"><tr><td style="font-size:12px;color:#86868b">With €0.48 of tax in it</td><td align="right" style="font-size:20px;font-weight:600;color:#1d1d1f">€2.99</td></tr></table></td></tr>
<tr><td style="padding:14px 0 4px;font-size:12px;line-height:18px;color:#86868b">You can change or end this at any time in <a href="https://example.com/subscriptions" style="color:#0066cc;text-decoration:none">your subscriptions</a>.</td></tr>`,
  ),
)

const SERIF = "Spectral,Georgia,'Times New Roman',serif"

/** A newsletter the way most of them look today. */
const essay = (o: {
  name: string
  title: string
  under: string
  cover: string
  says: string
  color: string
  body: string
}) =>
  page(
    '#ffffff',
    box(
      550,
      '',
      `<tr><td style="padding:0 0 26px;font:700 15px/20px ${SANS};color:${o.color}">${o.name}</td></tr>
<tr><td><h1 style="margin:0 0 6px;font:700 34px/40px ${SANS};letter-spacing:-0.5px;color:#222222">${o.title}</h1><p style="margin:0 0 22px;font:18px/26px ${SANS};color:#777777">${o.under}</p></td></tr>
<tr><td style="padding:12px 0;border-top:1px solid #e6e6e6;border-bottom:1px solid #e6e6e6;font:12px/18px ${SANS};color:#777777"><b style="color:#222222">${o.name}</b> <span style="float:right"><a href="https://example.com/read" style="color:#777777">Read in browser</a></span></td></tr>
<tr><td style="padding:26px 0 8px"><img src="${FAR}/${o.cover}" width="550" alt="${o.says}" style="display:block;width:100%;height:auto;border:0;border-radius:6px"><p style="margin:8px 0 0;text-align:center;font:12px/18px ${SANS};color:#999999">${o.says}</p></td></tr>
<tr><td class="text" style="font:18px/29px ${SERIF};color:#363737">${o.body}</td></tr>
<tr><td align="center" style="padding:30px 0 6px">${go('Read the whole issue', o.color, 'border-radius:8px')}</td></tr>
<tr><td align="center" style="padding:28px 0 0;font:12px/20px ${SANS};color:#999999">© ${o.name}<br>You get this because you signed up for it. <a href="https://example.com/leave" style="color:#777777">Unsubscribe</a>${SPY}</td></tr>`,
    ),
    o.under,
    `.text p{margin:0 0 20px}.text h3{margin:34px 0 10px;font:700 22px/28px ${SANS};color:#222222}.text blockquote{margin:24px 0;padding:0 0 0 18px;border-left:4px solid ${o.color}}`,
  )

const figma = page(
  '#1e1e1e',
  box(
    600,
    '',
    `<tr><td style="padding:4px 0 26px"><img src="${FAR}/figma.png" width="32" height="32" alt="Figma" style="display:block;border:0"></td></tr>
<tr><td bgcolor="#c4b5fd" align="center" style="padding:54px 20px;border-radius:20px 20px 0 0;font:700 92px/96px ${SANS};letter-spacing:-4px;color:#1e1e1e">Aa<span style="font-size:58px;letter-spacing:0"> AA</span></td></tr>
<tr><td class="pad" bgcolor="#ffffff" style="padding:40px 48px 44px;border-radius:0 0 20px 20px;font:16px/25px ${SANS};color:#444444"><h1 style="margin:0 0 14px;font-size:32px;line-height:37px;letter-spacing:-0.8px;color:#1e1e1e">Small caps, and when to leave them alone</h1><p style="margin:0 0 16px">They are not just big letters made smaller. Shrink a capital and its lines get thin, so it looks like it has been ill.</p><p style="margin:0 0 26px">Here are three fonts that draw them properly, and four places where nobody needs them.</p>${go('Read on', '#1e1e1e')}</td></tr>
<tr><td align="center" style="padding:26px 0 8px;font:12px/20px ${SANS};color:#9a9a9a">Not for you? <a href="https://example.com/leave" style="color:#ffffff">Unsubscribe</a>${SPY}</td></tr>`,
  ),
  'Three fonts that draw them properly.',
)

const cloudflare = page(
  '#f7f7f8',
  box(
    600,
    'background:#ffffff;border-top:4px solid #f6821f',
    `<tr><td class="pad" style="padding:28px 40px 0"><img src="${FAR}/cloudflare.png" width="36" height="36" alt="Cloudflare" style="display:block;border:0"></td></tr>
<tr><td class="pad" style="padding:20px 40px 36px;font:15px/24px ${SANS};color:#36393f"><h1 style="margin:0 0 12px;font-size:27px;line-height:33px;color:#1d1f20">Pages that load in a blink</h1><p style="margin:0 0 18px">Three small changes that make every page faster, tried out on a weather report that is one sentence long.</p>
<p style="margin:0 0 8px;font-weight:700;color:#1d1f20">1. Say what comes next</p><pre style="margin:0 0 18px;padding:14px 16px;background:#f2f2f3;border-radius:6px;font:13px/20px ui-monospace,Menlo,Consolas,monospace;color:#1d1f20">Link: &lt;/style.css&gt;; rel=preload; as=style</pre>
<p style="margin:0 0 8px;font-weight:700;color:#1d1f20">2. Send the first words first</p><p style="margin:0 0 18px">Nobody minds when a picture comes later. Everybody minds an empty page.</p>
<p style="margin:0 0 8px;font-weight:700;color:#1d1f20">3. Leave things out</p><p style="margin:0 0 26px">The fastest file is the one that isn’t there.</p>${go('See the numbers', '#f6821f', 'border-radius:5px')}</td></tr>`,
  ) +
    `<p style="font:12px/18px ${SANS};color:#7b7f86"><a href="https://example.com/leave" style="color:#7b7f86">Unsubscribe</a>${SPY}</p>`,
)

const half = (cid: string, name: string, was: string, now: string) =>
  `<td class="half" width="50%" valign="top" style="padding:8px"><table role="presentation" width="100%" cellpadding="14" bgcolor="#f3f1ea"><tr><td style="font:15px/22px ${SANS};color:#333333"><img src="cid:${cid}" width="232" alt="${name}" style="display:block;width:100%;height:170px;object-fit:cover;margin-bottom:12px"><b>${name}</b><br><s style="color:#999999">${was}</s> ${now}</td></tr></table></td>`

/** The sale from the app's own demo mails. */
const northwind = page(
  '#0f5f4c',
  box(
    600,
    'background:#ffffff',
    `<tr><td class="pad" style="padding:22px 32px"><table width="100%"><tr><td style="font:700 18px ${SANS};color:#0f5f4c">NORTHWIND</td><td align="right" style="font:13px ${SANS}"><a href="https://northwind.example/browser" style="color:#0f5f4c">View in browser</a></td></tr></table></td></tr>
<tr><td><img src="cid:cover@northwind" width="600" alt="Snow in the morning" style="display:block;width:100%;height:300px;object-fit:cover;border:0"></td></tr>
<tr><td class="pad" align="center" style="padding:36px 32px 12px"><h1 style="margin:0;font:700 46px/50px Georgia,serif;color:#0f5f4c">Winter is half price</h1><p style="margin:14px 0 22px;font:15px/24px ${SANS};color:#333333">Every coat, every jumper, until Sunday at midnight.</p>${go('Shop the sale', '#0f5f4c', 'border-radius:4px')}</td></tr>
<tr><td style="padding:20px 24px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${half('coat@northwind', 'Harbour coat', '€240', '€120')}${half('knit@northwind', 'Ferry jumper', '€98', '€49')}</tr></table></td></tr>`,
  ) +
    `<p style="font:12px/18px ${SANS};color:#a9cfc5">Northwind Outfitters, 4 Quay Street. <a href="https://northwind.example/u" style="color:#ffffff">Unsubscribe</a></p>`,
  'Warm layers, half price until Sunday.',
)

/** Written in Word, sent with Outlook. */
const word = (lines: string[]) =>
  `<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta name=Generator content="Microsoft Word 15 (filtered medium)"><style><!--
@font-face{font-family:Calibri;panose-1:2 15 5 2 2 2 4 3 2 4;}
p.MsoNormal, li.MsoNormal, div.MsoNormal{margin:0cm;font-size:11.0pt;font-family:"Calibri",sans-serif;}
@page WordSection1{size:612.0pt 792.0pt;margin:70.85pt 70.85pt 2.0cm 70.85pt;}
div.WordSection1{page:WordSection1;}
--></style></head><body lang=EN-GB link="#0563C1" vlink="#954F72" style='word-wrap:break-word'><div class=WordSection1>${lines
    .map((line) =>
      line
        ? `<p class=MsoNormal><span lang=EN-US style='font-size:11.0pt;font-family:"Calibri",sans-serif;color:#1F1F1F'>${line}<o:p></o:p></span></p>`
        : '<p class=MsoNormal><o:p>&nbsp;</o:p></p>',
    )
    .join('')}</div></body></html>`

const office = (lines: string[]) =>
  word([
    'Dear all,',
    '',
    ...lines,
    '',
    'Kind regards',
    '',
    `<b><span style='color:#2F5496'>House Office</span></b>`,
    `<span style='font-size:9.0pt;color:gray'>Mondays and Thursdays, 9 to 12, ground floor</span>`,
  ])

const MONTHS = ['Hours', 'Rate', 'Work', 'Print', 'Post', 'Travel', 'Tax', 'Total', 'Paid', 'Open']
const NUMBERS: [string, ...(number | string)[]][] = [
  ['Harbor book', 62, 80, 4960, 0, 14, 120, 942, 6036, 3018, 3018],
  ['Honey label', 18, 80, 1440, 210, 9, 0, 315, 1974, 0, 1974],
  ['Icons', 40, 80, 3200, 0, 0, 0, 608, 3808, 3808, 0],
  ['Postcards', '?12', 80, '?960', 340, 28, 0, 252, 1580, 0, 1580],
]
/** Copied out of Excel, and wider than any window. */
const excel = `<html><head><style>td{mso-style-parent:style0;padding:0 7px;font-size:11.0pt;font-family:Calibri,sans-serif;white-space:nowrap;border:.5pt solid #BFBFBF;height:22px}</style></head><body><p style="font-family:Calibri,sans-serif;font-size:11pt">I put the draft in the shared folder. Two cells are still guesses, they’re the yellow ones.</p>
<table border=0 cellpadding=0 cellspacing=0 width=1080 style='border-collapse:collapse;table-layout:fixed;width:1080px'><tr style='background:#1F6F43'><td style='width:140px;color:white'><b>January</b></td>${MONTHS.map((one) => `<td align=right style='color:white'><b>${one}</b></td>`).join('')}</tr>${NUMBERS.map(
  ([name, ...cells], n) =>
    `<tr${n % 2 ? " style='background:#F3F8F5'" : ''}><td>${name}</td>${cells
      .map((cell) => {
        const guess = String(cell).startsWith('?')
        const value = String(cell).replace('?', '')
        return `<td align=right${guess ? " bgcolor=yellow style='background:yellow'" : ''}>${Number(value).toLocaleString('en')}</td>`
      })
      .join('')}</tr>`,
).join('')}</table><p style="font-family:Calibri,sans-serif;font-size:11pt">Amara</p></body></html>`

/** What Gmail puts below an answer. */
const quoted = (when: string, who: string, address: string, text: string) =>
  `<br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">On ${when}, ${who} &lt;<a href="mailto:${address}">${address}</a>&gt; wrote:<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex">${text}</blockquote></div>`

const plain = (...lines: string[]) =>
  `<div dir="ltr">${lines.map((line) => `<div>${line || '<br>'}</div>`).join('')}</div>`

/** What scams look like: a shout, a button, a deadline. */
const scam = (title: string, text: string, says: string, to: string) =>
  `<html><body style="background:#f2f2f2"><table width="100%"><tr><td align="center"><table width="560" style="background:#ffffff" cellpadding="28"><tr><td style="font-family:Arial"><font size="5" color="#c00000"><b>${title}</b></font><p>${text}</p><p><a href="${to}" style="background:#0070ba;color:#ffffff;padding:12px 20px;text-decoration:none">${says}</a></p></td></tr></table></td></tr></table></body></html>`

export const LETTERS: Record<string, Letter> = {
  'Quick look before I put it live?': {
    text: 'The signup form is three fields now. Tell me if anything feels missing, otherwise it goes out tomorrow morning.\n\nMarek already looked at it on his phone and only found one typo, which is gone. You can click through it here: https://example.com/form\n\nIda',
    cc: ['Marek Dvorak', 'Noah Berg'],
  },
  'Do we still want tabs?': {
    text: 'Great, I’ll set up the room.\n\nCould you bring the version with no toolbar? It grew on me overnight, and Noah wants to see it too. If we’re quick, we can still try the one with the big list.\n\nOn Wed, You <hi@keni.app> wrote:\n> Then let’s show both to somebody on Thursday. Is the big room free?',
    html: plain(
      'Great, I’ll set up the room.',
      '',
      'Could you bring the version with no toolbar? It grew on me overnight, and Noah wants to see it too. If we’re quick, we can still try the one with the big list.',
    ).concat(
      quoted(
        'Wed, 30 Dec',
        'You',
        'hi@keni.app',
        'Then let’s show both to somebody on Thursday. Is the big room free?',
      ),
    ),
    cc: ['Noah Berg'],
  },
  'Pictures from the garden': {
    text: 'Hello you,\n\nI finally found the button for this. There are nine pictures of the garden and one of the cat, who did not want to be in any of them.\n\nThe beans are taller than me now. Come by before somebody eats them.\n\nPapa',
  },
  'Your order 20418': {
    html: ikea,
    text: 'Thanks for your order. Order 20418 leaves our warehouse tomorrow.\n\nNobody reads replies to this address. Questions? Write to help@ikea.com.',
  },
  'A label for our honey jars': {
    text: 'Hi,\n\nWe keep forty hives outside Lyon and our jars look like every other jar on the shelf. Would you like to draw us something better?\n\nThere’s no hurry, the next honey is in May, and we’d pay you in money and in honey.\n\nTheo\n\nSent from my iPhone',
  },
  'Build 880 passed': {
    html: build(
      880,
      true,
      'All 210 checks have passed',
      check('Types', '0m 41s') +
        check('Lint', '0m 12s') +
        check('Tests on Windows', '3m 12s') +
        check('Tests on macOS', '2m 58s'),
    ),
  },
  'Build 878 failed': {
    html: build(
      878,
      false,
      '2 of 210 checks failed',
      check('Types', '0m 40s') +
        check('Lint', '0m 12s') +
        check('Tests on Windows: the list keeps its place', '3m 20s', false) +
        check('Tests on Windows: the same in a small window', '3m 20s', false) +
        check('Tests on macOS', '2m 55s'),
    ),
  },
  'New sign-in from Windows': { html: signin },
  'Four essays and a map': {
    html: essay({
      name: 'The Sunday Margin',
      title: 'Four essays and a map',
      under: 'On moving a lighthouse, baking until it looks right, and sitting down.',
      cover: 'lighthouse.jpg',
      says: 'It has stood in three places.',
      color: '#b4532a',
      body: `<p>Good morning. It rained all week, so there was time to read.</p><h3>The lighthouse that moved twice</h3><p>The first time, the sea came too close. The second time, the road did. The people who live around it have stopped giving directions by it.</p><blockquote>You get used to looking for it.</blockquote><h3>Until it looks right</h3><p>Old recipes tell you to bake a cake until it is done. We asked four bakers what that means and got one answer: look at it.</p><h3>Every bench in town</h3><p>The man who paints them each spring has drawn a map. There are 41. He has a favorite, and he won’t say which.</p><p><img src="${FAR}/benches.jpg" width="550" alt="Number 23, in January" style="display:block;width:100%;height:auto;border-radius:6px"></p>`,
    }),
  },
  'Three essays and a recipe': {
    html: essay({
      name: 'The Sunday Margin',
      title: 'Three essays and a recipe',
      under: 'The last ferry, how to fold a map, and soup.',
      cover: 'soup.jpg',
      says: 'It has a carrot in it. That is most of the recipe.',
      color: '#b4532a',
      body: '<p>The last ferry of the season left with four people and a dog on it. We asked all of them where they were going, except the dog.</p><p>There is also soup, for people who can’t cook soup.</p>',
    }),
  },
  'Print is fine': {
    html: essay({
      name: 'Paper &amp; Pixel',
      title: 'Print is fine',
      under: 'A printer in Porto on why she never says no to a strange format.',
      cover: 'type.jpg',
      says: 'She has every letter twice.',
      color: '#5b3df5',
      body: '<p>“People come in with a drawing on a napkin,” she says, “and I ask them how big the napkin should be.”</p><p>It costs her about a day every week. It also means that nobody goes anywhere else.</p>',
    }),
  },
  'What we wrote down in November': {
    html: essay({
      name: 'Field Notes Club',
      title: 'What we wrote down in November',
      under: 'Twelve members, twelve pages.',
      cover: 'fog.jpg',
      says: 'Page seven.',
      color: '#2f7d4f',
      body: '<p>Somebody drew every dog they met for a month. Somebody else wrote down what the radio said at noon. Page seven is only the word “fog”, eleven times.</p>',
    }),
  },
  'Your receipt for December': { html: apple },
  'Review is at three now': {
    text: 'Same room, same faces. You’re up second, so there’s time for tea.',
    cc: ['Marek Dvorak', 'Ida Holm'],
  },
  'Water off on Friday': {
    html: office([
      'the water will be off in the whole building on <b>Friday between 8 and 11</b>.',
      'Please pass this on to anyone who might miss it.',
    ]),
  },
  'Bikes in the hallway': {
    html: office([
      'there are four bikes in the hallway again. Please move yours to the yard by the weekend.',
    ]),
  },
  'Snow and the front steps': {
    html: office([
      'it’s your week for the front steps. The shovel and the salt are behind the door to the cellar.',
    ]),
  },
  'Agreement, ready for you': {
    text: 'Please look at section 4 first. It covers who keeps the source files, and I think that’s the only part we still need to talk about.\n\nEverything else is what we said on the phone. If it all looks right to you, sign the last page and send it back whenever you like.\n\nLucia',
  },
  'Parcel 4101 is on its way': { html: dhl },
  'Small caps, and when to leave them alone': { html: figma },
  'Pages that load in a blink': { html: cloudflare },
  'Numbers for January': { html: excel, cc: ['Ida Holm'] },
  'Winter is half price': {
    html: northwind,
    inline: {
      'cover@northwind': 'snow',
      'coat@northwind': 'coat',
      'knit@northwind': 'knit',
    },
  },
  'Offer for the harbor project': {
    text: 'Here are the numbers we talked about. Please don’t pass this on, the board hasn’t seen it yet.\n\nVera',
    sensitive: 'company-confidential',
  },
  'Final notice for keni.app': {
    html: scam(
      'FINAL NOTICE',
      'Your domain <b>keni.app</b> expires today. Your account will be suspended. Pay within 24 hours or it will be sold to somebody else. The invoice is attached.',
      'Renew now for $289',
      'http://203.0.113.9/renew',
    ),
  },
  'DMCA#335583520: Latest post': {
    html: scam(
      'Your latest post',
      'We have reviewed your latest post in detail and determined that it does not align with our standards. If you need to provide an explanation, you can review the case details.',
      'Examine the case',
      'https://policyviolation-x.example/case',
    ),
  },
  'Your package is waiting': {
    html: scam(
      'Your package is waiting',
      'Your package is held at customs. A small fee of €1.99 is missing. Pay within 24 hours to release it.',
      'https://www.dhl.com/release',
      'http://parcel-release.example/card',
    ),
  },
}
