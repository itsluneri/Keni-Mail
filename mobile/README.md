# Keni Mail for the phone

Runs in Expo Go (SDK 58) on Android. The mail in it is made up and starts over with the app.

```powershell
cd mobile; npx expo start
```

|                                     |                                                     |
| ----------------------------------- | --------------------------------------------------- |
| The one color                       | `src/theme/seed.ts`                                 |
| All grays, light and dark           | `src/theme/palette.ts`                              |
| Springs                             | `src/theme/motion.ts`                               |
| Icons, all LunIcons solid           | `src/ui/icons.ts`                                   |
| Sizes and gaps                      | `src/theme/space.ts`                                |
| Where mail comes from               | `src/data/source.ts`, made up in `src/data/demo.ts` |
| Row at the bottom                   | `src/shell/Nav.tsx`                                 |
| Pages that come in from the side    | `src/shell/Slide.tsx`                               |
| The page the main button turns into | `src/shell/Grow.tsx`                                |
| Android’s Back                      | `src/shell/Back.android.tsx`                        |

`npx expo start --no-dev --minify` is much faster on the phone, but changes only show after closing and opening the app. `scripts/fresh.js` makes sure that Expo Go then loads the new version.

It has its own packages. Install with `npm install` in this folder, never from the one above.
Add libraries with `npx expo install`, and only ones that Expo Go already has.

`npm run check` checks the types and that no animation calls something that would crash on the phone, `npm run doctor` the setup.
