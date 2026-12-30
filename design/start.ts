// `localhost:5212` is a new look that is built piece by piece, `localhost:5212/?all` the app as it is now.
if (new URLSearchParams(location.search).has('all')) {
  // The stand-in has to be there before the page asks for anything.
  await import('./standin.ts')
  await import('../src/web/main.tsx')
} else await import('./new.tsx')

export {}
