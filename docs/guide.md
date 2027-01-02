<p align="center"><picture><source media="(max-width: 700px)" srcset="../.github/readme/page-guide-phone.svg"><img src="../.github/readme/page-guide.svg" width="100%" align="top" alt="Guide. How everything in Keni works."></picture></p>

A quiet, fast mail app for every account you have. Gmail, Outlook, IONOS, iCloud, or any address on your own domain, side by side in one window.

- **Real accounts.** Keni Mail talks IMAP and SMTP straight to your provider. There is no Keni Mail server.
- **Sorted for you.** Mail from people lands in Important. Newsletters, alerts and the rest get their own tabs, and any sender can have a category of their own.
- **Folders.** Make them, color them and press `V` to move mail. They are real folders at your provider (labels at Gmail), so your other mail apps show them too.
- **Quick.** Mail is kept on your computer, so lists, threads and search open at once, also offline.
- **Keyboard first.** The everyday actions each have a key.
- **The everyday things.** Rules, templates, calendar invitations, printing, sending later and an out-of-office answer.
- **Spam and scams.** Fake senders, look-alike domains and known scams are caught on your computer, and Keni Mail learns from what you mark.

## Run it

You need Node 22.18 or newer and pnpm.

```bash
pnpm install
```

```bash
pnpm start
```

To work on the look, open only the page in a browser. Its mails are made up, nothing runs behind it, and changes show up right away on `localhost:5212`. The look before this one is still there at `localhost:5212/?all`:

```bash
pnpm design
```

The page is in `design`, and the app shows the same one. Where its mails come from is decided in one place, `design/source.ts`: on the design page that is `design/made.ts`, where everything is made up, and in the app `src/live`, which asks the engine.

The mails of the old look are in `design/mails.json`. `node design/record.ts` writes them down again after a change in `test/demo-mail.ts`.

`pnpm dist` builds an installer into `release/`. On a Mac this needs Xcode 26 or newer, for the app icon.

## Adding accounts

Type your address and Keni Mail finds the servers.

| Account                                                                            | What you need                                                                                                            |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Gmail                                                                              | An [app password](https://myaccount.google.com/apppasswords) (needs 2-Step Verification)                                 |
| Google Workspace                                                                   | Google sign-in with a client ID                                                                                          |
| Outlook, Hotmail, Microsoft 365                                                    | Microsoft sign-in with a client ID                                                                                       |
| iCloud, Yahoo, Fastmail                                                            | An app password from their security page                                                                                 |
| IONOS, STRATO, Spacemail, Titan, mailbox.org, Posteo, Gandi, Infomaniak and others | The mailbox password                                                                                                     |
| Proton                                                                             | A paid plan and [Proton Mail Bridge](https://proton.me/mail/bridge) open on this computer. Use the password Bridge shows |
| Resend Inboxes                                                                     | An inbox for the address and an [API key](https://resend.com/api-keys) with full access                                  |
| Your own domain                                                                    | The mailbox password. The servers come from the domain’s mail records                                                    |

More than 70 providers are known by name. Any other one with IMAP works too, with its servers typed in by hand. Tuta and HEY don’t let other mail apps in.

No address on your domain yet? **Set up a new address on your own domain** below the form looks up who manages the domain and shows the steps.

### An address at Cloudflare

If your domain is at Cloudflare, Keni Mail makes the address for you, like `hello@your-domain.com`. Cloudflare has no mailboxes, so you choose: its mail lands in an account you already have in Keni Mail, or Keni Mail builds a mailbox for it.

**A mailbox of its own.** Keni Mail puts a small program and two storages called `keni-mail-boxes` into your own Cloudflare account. New mail goes in there, and only your key can read it. The program has no address on the web. This takes a key that may also edit Workers Scripts, Workers KV Storage and D1, and the link in the app opens a form with all of that filled in. On the free plan there is room for 1 GB and 1,000 new mails a day, for all your mailboxes there together. Once it is full, new mail goes back to whoever wrote it. Other mail apps can’t open this mailbox. **Remove account** only takes it out of Keni Mail, **Delete mailbox at Cloudflare** deletes it with every mail in it.

**Into an account you have:**

1. Choose **Add account** and type the address you want. Keni Mail notices that the domain is at Cloudflare and offers to make it.
2. Press **Connect Cloudflare** and say yes in your browser. If this copy of Keni Mail isn’t registered at Cloudflare (see below), paste a key instead. It needs **Zone: Read**, **Zone Settings: Edit**, **Email Routing Rules: Edit** and **Email Routing Addresses: Edit**, and **Email Sending: Edit** if you want to send from the address too. Both are encrypted on your computer and only go to Cloudflare.
3. Type the part before the @ and pick the account.
4. The first time, Cloudflare mails that account a link. Click it, and the address starts by itself. It then shows up next to your accounts, with only its own mail in it. To try it, write to it from another account, because Gmail hides mail you send to yourself.

Its page under **Settings → Accounts** has a name and signature of its own. There you also pick where its mail lands, turn it off for a while, or let the mail to every other name at the domain land there too.

Keni Mail looks twice a day how the address is doing, and warns you above the list and with a notification when:

- the domain runs out soon. That comes from its public registry, which only gets the domain. A few endings, like .de, don’t say it.
- the key stops soon, or Cloudflare signed Keni Mail out.
- the paid plan ends or wasn’t paid. For that it needs to see your plan (**Billing: Read**). Without it, it only notices when a mail is refused.
- somebody changed or deleted the address at Cloudflare. One click sets it right again.

Receiving is free. Sending to other people needs Cloudflare’s paid plan. Without it, answers go out from the main address of the account. Keni Mail never touches a domain whose mail another service handles, and never changes a rule that is there already, unless you press **Set it right**.

The **Connect** button needs Keni Mail to be registered at Cloudflare once. Run `pnpm cloudflare` and follow what it says. Running it again brings the permissions up to date. It asks for a token with **OAuth Clients: Edit**, uses it once and doesn’t keep it, and writes the ID of the app into `src/shared/cloudflare-app.ts`. That ID is not a secret. Until you make the app public at Cloudflare, only members of your own Cloudflare account can use the button.

Resend has no IMAP, so Keni Mail talks to its Inboxes directly. Reading, moving, spam, trash and replies all happen in your Resend inbox. New mail is checked every 30 seconds, stars stay on this computer, and Resend has no folders of your own.

### A client ID for Microsoft

Microsoft only accepts its own sign-in, and every mail app needs an ID for that. It is free and you do it once. A personal Microsoft account needs a directory first; signing up for [Azure](https://azure.microsoft.com/free) should create one.

1. Open [App registrations](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade) and choose **New registration**.
2. Pick accounts in any organization **and personal Microsoft accounts**.
3. Under **Redirect URI**, choose **Mobile and desktop applications** and enter `http://localhost`.
4. Copy the **Application (client) ID** into Keni Mail when it asks.

### A client ID for Google

1. In [Google Cloud](https://console.cloud.google.com/apis/credentials), turn on the Gmail API and set up the consent screen with yourself as a test user.
2. Create an OAuth client of the type **Desktop app**.
3. Put its ID and secret into Keni Mail under Settings, Accounts, More, Sign-in IDs.

## Keys

| Key                                       | Does                         |
| ----------------------------------------- | ---------------------------- |
| `J` `K` or arrows, `Enter`                | Move, open                   |
| `E`                                       | Archive                      |
| `#` or `Backspace`                        | Trash                        |
| `V`                                       | Move to a folder             |
| `D`                                       | Done, off “Needs you”        |
| `L`                                       | Label                        |
| `W`                                       | Wait for an answer           |
| `B`                                       | Other mails while reading    |
| `⌘K`                                      | Do anything by typing it     |
| `⌘J` / `I`                                | Ask, suggest a reply (AI)    |
| `H`                                       | Snooze                       |
| `S` / `U` / `!`                           | Star / read or unread / spam |
| `R` / `A` / `F`                           | Reply / reply all / forward  |
| `C`, `⌘Enter`                             | New message, send            |
| `/` or `⌘F`                               | Search                       |
| `X`, `Shift`-click, or drag down the list | Select                       |
| `M`                                       | Mute a conversation          |
| `Shift`-`U`                               | Mark everything here as read |
| `Shift`-`O`                               | Open in its own window       |
| `⌘P`                                      | Print                        |
| `Z`                                       | Undo                         |
| `1` to `9`                                | Mailboxes, in your order     |
| `⌘1` to `⌘9`                              | Accounts                     |
| `⌘0`                                      | All accounts at once         |
| `⌘,`                                      | Settings                     |
| `?`                                       | This list, inside the app    |

On a Mac, the menu bar does all of this too, with the shortcuts of Apple Mail: `⌘R` replies, `⇧⌘F` forwards, `⌃⌘A` archives, `⌘⌫` moves to Trash, `⇧⌘N` checks for mail, and `⌥⌘1` to `⌥⌘9` open your mailboxes.

## Writing with Markdown

Type Markdown and it turns into real formatting as you go. People get a normal, formatted mail, not the signs.

| Type                             | Get                       |
| -------------------------------- | ------------------------- |
| `**bold**` `*italic*` `~~gone~~` | Bold, italic, crossed out |
| `# ` `## ` `### `                | Headings                  |
| `- ` or `1. `                    | Lists, `Tab` to indent    |
| `> `                             | Quote                     |
| `` `code` `` or ` ``` `          | Code, code block          |
| `[text](address)`                | Link                      |
| `---` and `Enter`                | Line                      |

`Backspace` or `⌘Z` right after a change brings back what you typed. Pasted Markdown is formatted too, and `⌘Z` turns it back into plain text.

## Needs you, labels and deliveries

**Needs you** collects the mail that waits for you. What is urgent is at the top under **High priority**, with the sentence that asks for something next to it. Press `D` when a mail is done. It stays in your inbox and comes back if the person writes again.

It is also always there on the left, with either layout: red is urgent, orange means nobody answered you. Point at a mail to finish or snooze it. Below are three lists you can fold open: **Waiting** (others owe you an answer), **Snoozed** and **Done** (the last seven days), each with a button to take it back. Turn it off in **Settings, Mail, Mailboxes and folders**.

- **Nobody answered:** when you ask somebody something and hear nothing for 3 days, your mail comes back under High priority with a reminder that is ready to send. Press `W` on a mail to pick another day. Keni Mail goes by answers, not by whether somebody opened your mail, because that would need tracking.
- **Labels:** Delivery, Order, Bill, Travel, Meeting and Sign-in are set for you. Press `L` to change one, and mail from the same shop or service gets it from then on. **Settings, Mail, Labels** has your own ones: say what belongs in there with a few words.
- **Deliveries:** a mail about a parcel hides until the day it comes. If the parcel is late, it hides until the new day. When it arrived, you see that mail and the older ones about the same order move to Archive.

All of this works without AI and stays on your computer. **Settings, Mail** turns the reminders and the deliveries off.

Your mailboxes, accounts and the button for a new message are on the left. Every mail in the list shows who it is from, with the logo of the sender if there is one. While you read, all of that stays where it is. Move the pointer to the left edge to see the other mails, or press `B` to keep them open.

## Mailboxes, folders and categories

Categories and the inbox come first, then Starred, Sent, Spam and the others, then your folders. If you like tabs better, choose **On top** in **Settings, General**, or **Show on top** in the `•••` menu. Then the others are in that menu. Drag a mailbox to sort it, or right-click it to hide it. **Settings, View, Mailboxes** shows them all: drag to sort, press `×` to take one out, and click one below to add it.

**A mailbox of your own.** Press **Add mailbox** in the `•••` menu, **New mailbox** there, or right-click any mailbox. Give it a name and an icon, and say which mails it shows: who they are from, words in them, their kind, or only unread, starred or with files. Under **More** you can also say where they were sent to, what should never show up, and whether it looks in the archive and your folders too. While you fill it in, you see which mails fit. It only shows mails and moves nothing, so they also stay where they are. Right-click it to change or delete it.

Choose **New folder** in the `•••` menu, or press `V` on a mail and type a name that doesn’t exist yet. Right-click a folder to rename, color, hide or delete it. The mail in a deleted folder moves to Archive.

The first tab, **All**, shows every account in one list, with the account’s address next to each mail. The sort button puts mail by date, unread, starred, files, sender or subject. **Show all in the bar** in the `•••` menu brings Starred, Sent and the rest up as icons, and **More** in **Settings, Mail** has the length of the preview, the date headings and the numbers for everything. Folders can have a color and an icon, and right-clicking any tab offers **Change icon**. Right-click one of your addresses at the top and choose **Add an icon** to tell them apart. Once it has one, **Compact mode** in the same menu hides the address and leaves only the icon. Tabs show names, icons or both, and turn into icons when the window gets narrow.

To give a sender a category of their own, click their name in a message, or right-click a mail in the list, and choose **New category**. You can rename it there and add more senders.

## Rules, blocked senders and muting

**Settings, Mail, Rules and blocked senders** has your own rules. Say which mail you mean (from, to, words in the subject, with a file) and what happens with it: a folder, a category, a label, a star, read, or no notification. A comma means “or”, and `@shop.com` is everyone at that address. A new rule can sort the inbox you have right away, with **Undo**. Rules run on your computer, so they work while Keni Mail is running.

Click a name in a mail, or choose **Mail from …** in its menu, to block someone. Their mail goes to Spam without a notification. Press `M` to mute a conversation: it leaves the inbox, and so do new answers in it.

## Writing: templates, addresses and out-of-office

- **Templates:** the clipboard button next to **Send** saves what you wrote and adds it to the next mail. `{name}` becomes the first name of the person you write to.
- **Other addresses:** in the settings of an account, under **Other addresses**. Then pick one next to **From**. Answers go out from the address the mail was sent to. Your provider has to allow it. In Gmail, add the address under “Send mail as” first.
- **Out of office:** also in the settings of an account. Everyone who writes to you gets your answer once. Newsletters, machines and mail that wasn’t sent to you get none. Keni Mail sends it itself, so it has to be running.

Resend Inboxes have neither other addresses nor out-of-office.

## Invitations, files and paper

An invitation shows as a card with **Accept**, **Maybe** and **Decline**, and the answer goes to the person who invited you. **Add to calendar** opens it in your calendar app.

Pictures, PDFs and text files open inside Keni Mail. The menu of a mail has **Open in its own window**, **Print** and **Save as PDF**.

## Search

Press `/` and type any words. The buttons below narrow it down by person, day, unread, starred or files, and you can combine them. You can also be exact: `from:ida`, `to:team`, `subject:invoice`, `has:attachment`, `filename:pdf`, `is:unread`, `is:starred`, `after:2026-01-31`, `before:2026-02`, `larger:5mb`, `smaller:1mb`, `"exact words"`. Days also count back from today: `after:7d`, `2w`, `3m` or `1y`.

## In the background

On Windows, Keni Mail keeps running next to the clock when you close its window, so mail, reminders and planned mail still work. Right-click the icon there to quit it. **Settings, General** turns that off, starts Keni Mail with the computer and makes it your app for email links.

## Notifications

New mail shows up as a notification of your system, and as a small card in the corner while you use Keni Mail. **Settings, Notifications** decides which mail, with a switch for each category, and has a button for a test. If nothing pops up, press **No** after the test. Keni Mail then shows its own cards at the top right of the screen, also while your computer is set to quiet. They are left out of screen recordings and shared screens where the system allows it.

## AI

**Settings, AI** has one switch. While it is off, there is no AI anywhere in the app.

**Who answers** decides which AI works inside Keni Mail:

- **This computer:** it runs with [Ollama](https://ollama.com/download), a free app, so your mail stays there. Open Ollama once and pick a size: small (1.6 GB), medium (3.2 GB) or large (8.3 GB). Models that Ollama runs on its own servers are left out.
- **Claude** or **ChatGPT:** paste a key from [Anthropic](https://platform.claude.com/keys/api-keys) or [OpenAI](https://platform.openai.com/api-keys). The mail you ask about is sent to that company, which keeps it for up to 30 days and charges for each question, on top of a normal subscription. The key is encrypted and stays on your computer. If Claude's safety check stops a harmless question, another Claude model answers it.

### What it does

- **The sidebar** (`⌘J`) answers questions about your mail, sorts it and writes drafts. It can’t send or delete anything. Hide it whenever you like.
- **New mail** gets a priority with a reason, and a label where the simple rules found none. Reminders are written to fit the mail. For Claude and ChatGPT this is off until you turn it on, because every new mail would go there.
- **Writing:** `I` writes a first reply, with `___` where only you know the answer. The AI button fixes spelling or makes a text shorter, friendlier or more formal.

- **In short:** an open mail can be summed up in a few lines, or in what you have to do because of it.

### MCP servers

Under **Settings, AI, Other tools it can use** you can give the AI in Keni Mail more to work with than your mail, like your notes or your tasks. Notion, Linear and GitHub are one click away, any other one works with its address or with the command that starts it. It signs in in your browser or takes a key, and both are encrypted. Looking something up happens right away. Before anything is changed there, Keni Mail asks you, every time.

### Other AI apps

Keni Mail has an MCP server, so an AI app can work with your mail: find things, sort the inbox, write replies and send them.

1. Open **Settings**, **AI** and turn it on.
2. Below **In Claude and other AI apps**, press **Connect** next to yours. Claude, Codex, Cursor, VS Code and Gemini are found by themselves. Then quit that app and open it again. For Claude Code, copy the command and run it in a terminal. All others take the copied setup.
3. When the app connects, a sign-in page comes up in Keni Mail. Pick the accounts it may use and press **Allow**. No browser and no password needed. Until then it sees nothing.
4. Ask something like "What came in today that I need to answer?"

You decide what it may do. Each ability is **Off**, **Ask** or **Allow**:

| Ability               | At first | What it covers                                            |
| --------------------- | -------- | --------------------------------------------------------- |
| Read and search       | Allow    | Mail, attachments, contacts                               |
| Sort and snooze       | Allow    | Archive, star, spam, snooze, folders, categories, labels  |
| Write drafts          | Allow    | New mail, replies and forwards, without sending           |
| Send mail             | Ask      | Now or later                                              |
| Delete mail           | Ask      | Trash, for good, and whole folders                        |
| Save and attach files | Ask      | Into Downloads, and from your computer to a draft         |
| Change settings       | Ask      | Appearance, spam filter, notifications, names, signatures |

- With **Ask**, Keni Mail shows you exactly what would happen, and nothing happens until you press the button.
- What an AI app changes shows up at the bottom with **Undo**.
- The same list says who uses your mail right now. **Disconnect** takes Keni Mail out of that app's settings again.
- Deleting for good always asks you, also when **Delete mail** is set to Allow.
- When an AI app moves mail, it only hears “done” for what your mail server has really taken. What the server refuses goes back to its place, and the app is told. It can look again later, also after it was closed.
- You can hide accounts from AI apps. They can never see passwords, add or remove accounts, or change these permissions.
- Mail is written by strangers and can try to trick an AI. Keep **Send mail** on Ask unless you have a good reason.
- What an AI app reads goes to the company behind it.
- It works over a private connection on your computer, not over the network. If Keni Mail is closed on a Mac, it starts in the background without a window. On Windows, open Keni Mail first.

## Spam

Keni Mail reads the checks your provider made (SPF, DKIM, DMARC), compares names, addresses and links, and knows common scams. That includes fake copyright and account warnings, like “your post violates our rules” in the name of X, Instagram or YouTube from an address that isn’t theirs. Clear spam goes to Spam. Anything doubtful stays where it is with a warning that says why. People you have written to are never moved. Press `!` for spam and **Not spam** to bring mail back: both teach the filter. Under Settings you can have it only warn, or turn it off. All of this happens on your computer.

If a sender can’t be answered or asks you not to pass a mail on, Keni Mail says so before you write.

## Privacy and security

There is no Keni Mail server and no tracking. Your mail goes straight between your computer and your provider.

- **Passwords:** passwords, sign-in tokens and the client secret are encrypted, and the key is kept in your system keychain.
- **Connections:** Keni Mail only connects with encryption (TLS 1.2 or newer) and refuses a server without it.
- **Mail:** a message is cleaned and shown in a locked-down frame that can’t run scripts or reach your own network. Pictures from the web stay off until you ask, and tracking pixels are removed.
- **Links:** the real address shows when you point at a link. If its text names another site, Keni Mail asks first.
- **Attachments:** they are never opened by themselves. They are marked as downloaded, so your system checks them, and files that could run something are never opened from Keni Mail.
- **The app:** on a Mac it runs with the hardened runtime, so other programs can’t load their code into it. It keeps no logs of your mail or sign-ins.

For a domain Keni Mail doesn’t know, it looks up the domain’s mail records and asks the domain itself and Mozilla’s public list for the servers. Only the domain is sent, never your address.

On Windows and Linux, the word lists for the spell check are downloaded from Google once per language. What you write is checked on your computer.

What’s new comes with the app, and newer updates are read from keni.app/changelog when it starts. Nothing about you or your mail goes along.

Sender logos come from the sender’s own website or mail records and are kept on your computer. Keni Mail never asks for free mail addresses, for mail that failed its checks or for strangers who wrote less than three times, and it sends nothing but the request itself. You can turn logos off under Settings.

## License keys

Keni Mail is sold through [Polar](https://polar.sh). Without a key the app shows a screen that asks for one, and nothing else opens. The key is checked again every few days. Without internet the license simply stays active; only a clear “no” from the shop ends it. The app sends the key and the kind of device (Mac, Windows or Linux) to Polar, nothing else.

The website does everything that needs a secret, in its folder `shop`: it makes the checkout, gives a key as many computers as were paid for, gives every person of a group a key of their own, and tells the app how many computers use a key. Polar takes the payment, sends the receipt and keeps the keys.

To connect the shop, in the folder of the website:

1. Run `npm run shop -- --test`. It says which access token it needs from Polar's sandbox, and then sets up everything there. No real money is involved.
2. Run `npm run build` and `npm run shop:dev`, and buy something on the address it shows, with the card 4242 4242 4242 4242.
3. When all of that works, run `npm run shop` for the real shop. It says how to put it online.
4. Put the ID it shows into `organization` in `src/shared/shop.ts` of the app. It isn't secret. Never put a Polar access token into the app.

With it, the ready-made app needs a key or its trial. Started from the code, nothing is locked. To try the lock there, set `KENI_SHOP`.

To try the app with the sandbox, start it with this in `KENI_SHOP`. An installed app ignores it:

```json
{
  "api": "https://sandbox-api.polar.sh",
  "organization": "the ID it showed",
  "site": "http://localhost:8787/api"
}
```

After buying, the website shows the key and a button that opens `keni-mail://license/…`. The installed app uses the key right away, nobody has to type it. A key can be moved: **Settings, General, License, Remove from here**, then use it on the other computer.

## Releasing an update

The app looks for a new version when it starts and every four hours. On Windows it downloads it quietly and shows an **Update** button at the top. On a Mac the button opens the download page, because macOS only updates apps signed with an Apple developer ID.

1. Raise the version in `package.json` and write what is new in `assets/release-notes.md`.
2. Push that to GitHub.
3. On GitHub, open **Actions, Release** and press **Run workflow**.

GitHub then builds the installers and puts them in the public repo `Keni-Mail-Downloads`, where the app finds them. The job needs a secret called `DOWNLOADS_TOKEN` that may write to that repo.

## Credits

The card style and motion are adapted from [TasteCode](https://github.com/Leonxlnx/tastecode), © 2026 TasteCode contributors, [Apache License 2.0](https://github.com/Leonxlnx/tastecode/blob/dev/LICENSE).

The Outlook logo in the pictures of the README is from [selfh.st/icons](https://selfh.st/icons), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0). Logos of other companies belong to them and only show what Keni Mail works with.

## License

Keni Mail is open source under the [GNU General Public License, version 3](../LICENSE). You may use, change and share it. If you share it, changed or not, it stays under the same license, and people have to be able to get the source code.

There is one [additional term](../ADDITIONAL-TERMS.md). If you fork Keni Mail or pass it on, the app has to show “Based on Keni by Luneri” with a link to <https://keni.app>, on its about screen or in its settings, where people can see it.

**Name and logo:** the Keni name and logo are not covered by the license. A fork needs its own name and logo, and uses the name Keni only for the line above.
