/** One update, as it stands at keni.app/changelog. */
export type Update = { day: string; title: string; text: string; points: string[] }

/** The updates this version of the app knows by itself, the newest first. The same ones are on the website, in
    website/src/components/Updates.tsx. */
export const OURS: Update[] = [
  {
    day: '2027-01-04',
    title: 'Keni is here',
    text: 'The very first version, for Mac, Windows and Linux.',
    points: [],
  },
]

/** Both in one list, the newest first. Where both know a day, the website has the last word. */
export const merged = (ours: Update[], theirs: Update[]) =>
  [...new Map([...ours, ...theirs].map((one) => [one.day, one])).values()].sort((a, b) =>
    b.day.localeCompare(a.day),
  )
