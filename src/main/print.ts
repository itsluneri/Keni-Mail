import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BrowserWindow, app, dialog } from 'electron'

/** Pages that wait to be printed. They are only reachable through their number. */
const sheets = new Map<string, string>()
let next = 1

export function sheet(pathname: string) {
  const html = sheets.get(pathname.replace(/^\/print\//, ''))
  return new Response(html ?? '', {
    status: html ? 200 : 404,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  })
}

/** Loads the page in a window nobody sees. Scripts are off, and mail is cleaned before it gets here. */
async function load(html: string) {
  const id = String(next++)
  sheets.set(id, html)
  const page = new BrowserWindow({
    show: false,
    width: 800,
    height: 1100,
    webPreferences: { javascript: false, sandbox: true, contextIsolation: true },
  })
  page.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const close = () => {
    sheets.delete(id)
    if (!page.isDestroyed()) page.destroy()
  }
  // A picture that never comes must not keep the mail from being printed.
  const late = new Promise<void>((done) => setTimeout(done, 12_000))
  try {
    await Promise.race([page.loadURL(`app://keni/print/${id}`), late])
  } catch (error) {
    close()
    throw error
  }
  return { page, close }
}

const LETTER = ['US', 'CA', 'MX', 'PH', 'CL', 'CO', 'VE']

const fileName = (title: string) =>
  title
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/[. ]+$/, '') || 'Mail'

export async function toPdf(html: string) {
  const { page, close } = await load(html)
  try {
    return await page.webContents.printToPDF({
      printBackground: true,
      pageSize: LETTER.includes(app.getLocaleCountryCode()) ? 'Letter' : 'A4',
      margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
    })
  } finally {
    close()
  }
}

/** Returns where the file went, or nothing when the user changed their mind. */
export async function savePdf(parent: BrowserWindow, html: string, title: string) {
  const picked = await dialog.showSaveDialog(parent, {
    defaultPath: join(app.getPath('downloads'), `${fileName(title)}.pdf`),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  })
  if (picked.canceled || !picked.filePath) return ''
  await writeFile(picked.filePath, await toPdf(html))
  return picked.filePath
}

export async function print(html: string) {
  const { page, close } = await load(html)
  return new Promise<void>((resolve, reject) =>
    page.webContents.print({ printBackground: true }, (ok, why) => {
      close()
      if (ok || /cancel/i.test(why)) resolve()
      else reject(new Error('That didn’t print. Is a printer connected?'))
    }),
  )
}
