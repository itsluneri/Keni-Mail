# Keni Mail for the phone

It looks like the app on the computer (`../design`), and its mail comes from the same engine (`../src/engine`), which runs on the phone itself. There is no server.

Expo Go and a browser only show the start, because only an app build of our own can talk to mail servers. `node test/phone-servers.mjs` has made-up mail servers for a test phone.

```powershell
cd mobile; npx expo start
```

|                                            |                                                                      |
| ------------------------------------------ | -------------------------------------------------------------------- |
| All colors, light and dark                 | `src/theme/palette.ts`                                               |
| The speeds, the same as in `design`        | `src/theme/motion.ts`, for small things `src/ui/ease.ts`             |
| Sizes, gaps and corners                    | `src/theme/space.ts`                                                 |
| Icons, all LunIcons solid                  | `src/ui/icons.ts`                                                    |
| Logos of senders, and of mail companies    | `src/data/logos.json`, `src/ui/brands.ts`                            |
| The mailboxes and their order              | `src/data/boxes.ts`                                                  |
| What the screens can ask for               | `src/data/source.ts`                                                 |
| Mail                                       | `src/data/live.ts`, what the phone gives to it in `src/data/phone.ts`  |
| The desktop engine, made ready for a phone | `scripts/engine.js`, `engine/`                                       |
| Connections on Android                     | `modules/keni-net`                                                   |
| Sync with the computer                     | `src/data/sync.ts`, `src/screens/Scan.tsx`                           |
| Looking for mail while the app is closed   | `src/data/background.ts`                                             |
| HTML mail, and what it isn’t allowed to do | `src/data/html.ts`, shown by `src/ui/Frame.tsx`                      |
| Warnings                                   | `src/data/verdict.ts`                                                |
| Accounts on top and the white sheet        | `src/screens/Home.tsx`                                               |
| The pages at the bottom, and Write         | `src/shell/Nav.tsx`                                                  |
| Pages that take turns next to each other   | `src/shell/Turn.tsx`                                                 |
| Pages that come in from the side           | `src/shell/Slide.tsx`                                                |
| Swiping back: smaller window, arrow        | `src/shell/pull.ts`, `src/shell/Arrow.tsx`                           |
| Notifications, and our question for them   | `src/data/notify.ts`, `Ask` in `src/sheets/Sheets.tsx`               |
| New versions of the app                    | `src/data/update.ts`, `src/data/updates.ts`, `Updates.kt` in `modules/keni-net` |
| The page a main button turns into          | `src/shell/Grow.tsx`                                                 |
| Android’s Back                             | `src/shell/Back.android.tsx`                                         |

`npx expo start --no-dev --minify` is much faster on the phone, but changes only show after closing and opening the app. `scripts/fresh.js` makes sure that Expo Go then loads the new version.

It has its own packages. Install with `npm install` in this folder, never from the one above.
Add libraries with `npx expo install`, and only ones that Expo Go already has.

`npm run check` checks the types and that no animation calls something that would crash on the phone, `npm run doctor` the setup.

`npm test` runs the engine, the real mail source and the sync against mail servers that are only made for it. It needs the packages of the desktop app one folder up.

`engine/dist/engine.js` is made from `../src/engine` whenever Expo starts and something there has changed.

The app itself: `node scripts/apk.js` builds `dist/Keni-Mail.apk`, `node scripts/hand.js` hands it to a phone in the same wifi. Java, the Android parts and the key that signs the app are in `C:\dev\android-tools`, and it is built in a copy at `C:\kb`, because Windows can’t take longer paths. Never lose that key or put it into the project: a phone only takes updates with the same one.

New versions: say what is new in `news.json`, then `node scripts/apk.js --next`. A phone that was connected once on the page of `hand.js` gets it by itself. Everybody else gets what lies in `dist/phone` once both files are in the release `phone` of `itsluneri/Keni-Mail-Downloads`, the app first and `phone.json` last. That release has to stay a pre-release, or the computer app takes it for its own. A version for Google Play must not have the updater.
