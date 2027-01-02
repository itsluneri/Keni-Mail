import LOGOS from './logos.json'

type Logo = { src: string; tone: string }
const KNOWN = LOGOS as Record<string, Logo | undefined>

/** The logo of a site. People have none, and mail that isn’t safe doesn’t get one. */
export const logoOf = (site: string) => (site ? KNOWN[site] : undefined)
