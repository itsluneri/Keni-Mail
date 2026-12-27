import type { Seed } from './servers.ts'

const svg = (inside: string) =>
  `data:image/svg+xml;base64,${Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${inside}</svg>`,
  ).toString('base64')}`

const tile = (color: string, inside: string) =>
  svg(`<rect width="64" height="64" fill="${color}"/>${inside}`)

export const demoLogos: Record<string, string> = {
  'northwind.example': tile(
    '#0f5f4c',
    '<path d="M16 46V18l32 28V18" fill="none" stroke="#fff" stroke-width="7"/>',
  ),
  'kolibri.example': tile(
    '#ff6a3d',
    '<circle cx="26" cy="34" r="13" fill="#fff"/><path d="M36 28l18-8-10 18z" fill="#fff"/>',
  ),
  'parcel.example': tile(
    '#ffcc00',
    '<path d="M14 24l18-9 18 9v18l-18 9-18-9z" fill="none" stroke="#c4121a" stroke-width="5"/>',
  ),
  'github.com': tile(
    '#1f2328',
    '<circle cx="32" cy="32" r="16" fill="none" stroke="#fff" stroke-width="6"/>',
  ),
  'typeweekly.example': tile(
    '#111111',
    '<path d="M16 18h32M32 18v30" stroke="#fff" stroke-width="8"/>',
  ),
  'thesundaymargin.example': tile(
    '#f4e9d8',
    '<path d="M20 14v36M28 22h20M28 32h20M28 42h12" stroke="#7a4a1d" stroke-width="5"/>',
  ),
  'slowweb.example': svg(
    '<circle cx="32" cy="32" r="28" fill="none" stroke="#3b6cf6" stroke-width="7"/><path d="M32 16v16l10 8" fill="none" stroke="#3b6cf6" stroke-width="6"/>',
  ),
  'storage.example': tile(
    '#3478f6',
    '<path d="M18 40a9 9 0 0 1 2-18 13 13 0 0 1 25 3 8 8 0 0 1 1 15z" fill="#fff"/>',
  ),
  'paperpixel.example': tile(
    '#e9e4ff',
    '<rect x="16" y="16" width="14" height="14" fill="#5b3df5"/><rect x="34" y="34" width="14" height="14" fill="#5b3df5"/>',
  ),
  'google.com': tile(
    '#ffffff',
    '<path d="M12 18v28h8V28l12 9 12-9v18h8V18L32 33z" fill="#d93025"/>',
  ),
  'microsoft.com': svg(
    '<path d="M6 6h24v24H6z" fill="#f25022"/><path d="M34 6h24v24H34z" fill="#7fba00"/><path d="M6 34h24v24H6z" fill="#00a4ef"/><path d="M34 34h24v24H34z" fill="#ffb900"/>',
  ),
  'ionos.com': tile(
    '#003d8f',
    '<path d="M22 18v28M32 18v28M42 18v28" stroke="#fff" stroke-width="5"/>',
  ),
  'apple.com': tile('#f5f5f7', '<circle cx="32" cy="34" r="14" fill="#1d1d1f"/>'),
  'gmx.net': tile(
    '#1c449b',
    '<path d="M16 22h32v20H16z" fill="none" stroke="#fff" stroke-width="5"/>',
  ),
}

const cover = (color: string, color2: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="520" viewBox="0 0 1200 520"><rect width="1200" height="520" fill="${color}"/><circle cx="880" cy="210" r="330" fill="${color2}"/><path d="M0 520L420 190l330 330z" fill="#ffffff" opacity=".22"/></svg>`,
  )

export const passed = (host: string) => ({
  'Authentication-Results': `mx.monomail.test; dkim=pass header.i=@${host}; spf=pass smtp.mailfrom=${host}; dmarc=pass header.from=${host}`,
})

const sale = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<style type="text/css"><!--
@import url('https://fonts.example/css2?family=Inter:wght@400;700&display=swap');
body{margin:0;padding:0;background-color:#0f5f4c;}
.wrap{width:100%;min-height:100vh;background-color:#0f5f4c;}
h1{font-family:Georgia,serif;font-size:46px;line-height:50px;margin:0;color:#0f5f4c;}
.price{font-family:Helvetica,Arial,sans-serif;font-size:15px;color:#333333;}
@media only screen and (max-width:480px){.half{display:block!important;width:100%!important;}}
--></style></head>
<body bgcolor="#0f5f4c"><div style="display:none;max-height:0;overflow:hidden">Warm layers, half price until Sunday.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table class="wrap" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;background:#ffffff">
<tr><td style="padding:22px 32px" align="left"><table width="100%"><tr><td style="font:700 18px Helvetica,Arial;color:#0f5f4c">NORTHWIND</td><td align="right" style="font:13px Helvetica,Arial"><a href="https://northwind.example/browser" style="color:#0f5f4c">View in browser</a></td></tr></table></td></tr>
<tr><td><img src="cid:cover@northwind" width="600" alt="A mountain" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td style="padding:36px 32px 12px" align="center"><h1>Winter is half price</h1><p class="price" style="line-height:24px">Every coat, every jumper, until Sunday at midnight.</p>
<table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td bgcolor="#0f5f4c" style="border-radius:4px"><a href="https://northwind.example/sale" style="display:inline-block;padding:14px 28px;font:700 15px Helvetica,Arial;color:#ffffff;text-decoration:none">Shop the sale</a></td></tr></table></td></tr>
<tr><td style="padding:24px 20px 36px"><table width="100%" cellpadding="12"><tr>
<td class="half" width="50%" valign="top" bgcolor="#f3f1ea"><img src="cid:coat@northwind" width="232" alt="Coat" style="display:block;width:100%;height:auto"><p class="price"><b>Harbour coat</b><br><s style="color:#999">€240</s> €120</p></td>
<td class="half" width="50%" valign="top" bgcolor="#f3f1ea"><img src="cid:knit@northwind" width="232" alt="Knit" style="display:block;width:100%;height:auto"><p class="price"><b>Ferry jumper</b><br><s style="color:#999">€98</s> €49</p></td>
</tr></table></td></tr></table>
<p style="font:12px/18px Helvetica,Arial;color:#a9cfc5">Northwind Outfitters, 4 Quay Street. <a href="https://northwind.example/u" style="color:#ffffff">Unsubscribe</a></p>
</td></tr></table></body></html>`

const receipt = `<html><head><meta name="color-scheme" content="light dark"><style>
:root{color-scheme:light dark}
body{margin:0;background:#ffffff;color:#1b1b1f;font-family:-apple-system,Helvetica,Arial,sans-serif}
.muted{color:#6d6d78}
@media (prefers-color-scheme: dark){body{background:#17171a!important;color:#f3f3f6!important}.muted{color:#9a9aa6!important}.line{border-color:#33333a!important}}
</style></head><body><div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-size:24px;line-height:30px;font-weight:700;margin:0 0 6px">Thanks for your order, Leni</p>
<p class="muted" style="margin:0 0 24px;font-size:14px;line-height:20px">Order K-20418. We’ll write again when it leaves.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:20px">
<tr><td class="line" style="padding:12px 0;border-top:1px solid #e6e6ea">Bird feeder, oak</td><td class="line" align="right" style="padding:12px 0;border-top:1px solid #e6e6ea">€34.00</td></tr>
<tr><td class="line" style="padding:12px 0;border-top:1px solid #e6e6ea">Sunflower seeds, 2 kg</td><td class="line" align="right" style="padding:12px 0;border-top:1px solid #e6e6ea">€9.50</td></tr>
<tr><td class="line" style="padding:12px 0;border-top:1px solid #e6e6ea;font-weight:700">Total</td><td class="line" align="right" style="padding:12px 0;border-top:1px solid #e6e6ea;font-weight:700">€43.50</td></tr></table>
<p class="muted" style="font-size:12px;line-height:18px;margin:24px 0 0">This is an automated message, please do not reply. Questions? Write to help@kolibri.example.</p></div></body></html>`

const scam = `<html><body style="background:#f2f2f2"><table width="100%"><tr><td align="center"><table width="560" style="background:#fff" cellpadding="28"><tr><td style="font-family:Arial">
<h2>Your account has been limited</h2><p>We noticed unusual activity. Confirm your identity within 24 hours or your account will be closed.</p>
<p><a href="http://185.12.33.9/login" style="background:#0070ba;color:#fff;padding:12px 20px;text-decoration:none">https://www.paypal.com/signin</a></p></td></tr></table></td></tr></table></body></html>`

const harbor = `<html><body style="margin:0;background:#f5f4f1;font-family:Helvetica,Arial,sans-serif"><table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f4f1"><tr><td align="center" style="padding:32px 16px"><table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #e5e2dc;border-radius:12px">
<tr><td style="padding:20px 28px;border-bottom:1px solid #e5e2dc"><img src="cid:harbor-mark" width="28" height="28" alt="Harbor"></td></tr>
<tr><td style="padding:28px"><h1 style="margin:0 0 12px;font-size:24px;color:#1c1b19">Verify your Harbor email</h1><p style="margin:0 0 10px;color:#78756e">Confirm this address so Harbor can keep your account safe.</p><p style="margin:0 0 24px;color:#45433e">This link works for one hour. If you didn’t sign up, you can ignore this mail.</p>
<a href="https://harbor.example/verify" style="display:inline-block;background:#2b50c8;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Verify email</a><p style="margin:24px 0 0;padding:10px 12px;background:#f0eeea;border-radius:8px;font-size:12px;color:#78756e">Code: 402 118</p></td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid #e5e2dc;font-size:12px;color:#8a867e">Harbor sent this to confirm your address.</td></tr></table></td></tr></table></body></html>`

const harborMark = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAA60lEQVR42u3awRHDIAxEURfhSf+dJiUQiZWZSd6Bm2Dl9Riw9K/7fl3/PDqT3osxnXRUPyU6bcaY/qR4yoRR/UnhXSMe0X9KvGrCY/pd8Z3EEw8fm1tdJPEGJ+eW1/h2YnoDS8Vv60+KV9c9os+ARWBl4WoSnZi4fsf9zg69ij2m33E/eUQd168msHPhSRgQ12cAAxhgE3QMugi5CjPA77CCiJKYoqiyuMaI1pjmqPY4A3wCNkHHoIsQPgAfgA/AB6gJMgAfgA/AB2iOMoABDMAH4APwAf4F8AH4AHwAPgAfgA/AB+AD8AE/Nz5HaVkmBdesmgAAAABJRU5ErkJggg==',
  'base64',
)

export const letters = (mins: (n: number) => Date): Seed[] => [
  {
    from: ['Harbor', 'support@harbor.example'],
    subject: 'Verify your Harbor email',
    text: 'Confirm this address so Harbor can keep your account safe.',
    html: harbor,
    at: mins(3),
    files: [
      { filename: 'mark.png', content: harborMark, contentType: 'image/png', cid: 'harbor-mark' },
    ],
  },
  {
    from: ['Northwind', 'news@northwind.example'],
    subject: 'Winter is half price',
    text: 'View in browser https://northwind.example/browser\n\nWinter is half price. Every coat, every jumper, until Sunday.',
    html: sale,
    at: mins(20),
    headers: {
      ...passed('northwind.example'),
      'List-Unsubscribe': '<https://northwind.example/unsubscribe>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
    files: [
      {
        filename: 'cover.svg',
        content: cover('#16806a', '#f0b35a'),
        contentType: 'image/svg+xml',
        cid: 'cover@northwind',
      },
      {
        filename: 'coat.svg',
        content: cover('#c9d3cf', '#0f5f4c'),
        contentType: 'image/svg+xml',
        cid: 'coat@northwind',
      },
      {
        filename: 'knit.svg',
        content: cover('#e8d6bd', '#b5532d'),
        contentType: 'image/svg+xml',
        cid: 'knit@northwind',
      },
    ],
  },
  {
    from: ['Kolibri', 'no-reply@kolibri.example'],
    subject: 'Your order K-20418',
    text: 'Thanks for your order, Leni.\n\nThis is an automated message, please do not reply. Questions? Write to help@kolibri.example.',
    html: receipt,
    at: mins(26),
    headers: { ...passed('kolibri.example'), 'Auto-Submitted': 'auto-generated' },
  },
  {
    from: ['Vera Lang', 'vera@example.org'],
    subject: 'Offer for the Hafen project',
    text: 'Hi Leni,\n\nhere are the numbers we talked about. Please do not forward this, the board hasn’t seen it yet.\n\nVera',
    at: mins(33),
    headers: { Sensitivity: 'Company-Confidential' },
  },
  {
    from: ['Marek Dvorak', 'office_desk77@gmail.com'],
    subject: 'Are you at your desk?',
    text: 'I need gift cards for a client today. Please buy five and send me the codes. I can’t talk, I am in a meeting.',
    at: mins(38),
  },
]

export const junk = (mins: (n: number) => Date): Seed[] => [
  {
    from: ['PayPal', 'service@paypa1.com'],
    subject: 'Your account has been limited',
    text: 'Your account has been limited. Confirm your identity within 24 hours.',
    html: scam,
    at: mins(52),
    flags: [],
    files: [
      { filename: 'statement.pdf', content: 'demo' },
      { filename: 'invoice.pdf.scr', content: 'demo' },
    ],
  },
  {
    from: ['Prize Center', 'win@prize-center.example'],
    subject: 'YOU HAVE WON 850,000 DOLLARS!!!',
    text: 'Congratulations, you are the lucky winner of our lottery. Send your bank details to claim your prize.',
    at: mins(900),
    flags: ['\\Seen'],
  },
]
