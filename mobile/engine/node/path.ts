const clean = (path: string) => {
  const out: string[] = []
  for (const part of path.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return (path.startsWith('/') ? '/' : '') + out.join('/')
}
export const sep = '/'
export const join = (...parts: string[]) => clean(parts.filter(Boolean).join('/')) || '.'
export const resolve = (...parts: string[]) =>
  clean(parts.reduce((all, one) => (one.startsWith('/') ? one : `${all}/${one}`), '/'))
export const normalize = clean
export const basename = (path: string, end = '') => {
  const name = path.replace(/\/+$/, '').split('/').pop() ?? ''
  return end && name.endsWith(end) ? name.slice(0, -end.length) : name
}
export const dirname = (path: string) => path.replace(/\/+[^/]*\/*$/, '') || (path.startsWith('/') ? '/' : '.')
export const extname = (path: string) => /[^./](\.[^./]*)$/.exec(basename(path))?.[1] ?? ''
export const isAbsolute = (path: string) => path.startsWith('/')
export const parse = (path: string) => {
  const base = basename(path)
  const ext = extname(path)
  return { root: isAbsolute(path) ? '/' : '', dir: dirname(path), base, ext, name: basename(path, ext) }
}
export default { sep, join, resolve, normalize, basename, dirname, extname, isAbsolute, parse }
