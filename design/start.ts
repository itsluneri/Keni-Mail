// `localhost:5212` is a new look that is built piece by piece, `localhost:5212/?all` the app as it is now.
if (new URLSearchParams(location.search).has('all')) {
  // The stand-in has to be there before the page asks for anything.
  await import('./standin.ts')
  await import('../src/web/main.tsx')
} else {
  // Everything is made up here. The app puts its engine in this place (src/live).
  const [{ setSource }, { made }] = await Promise.all([import('./source.ts'), import('./made.ts')])
  setSource(made)
  const { start } = await import('./new.tsx')
  start(new URLSearchParams(location.search).get('own') ?? undefined)
}

export {}
