import Image from 'next/image'
import ai from './ai.webp'
import list from './list.webp'
import gmail from './logos/gmail.png'
import gmx from './logos/gmx.png'
import icloud from './logos/icloud.png'
import ionos from './logos/ionos.png'
import other from './logos/other.svg'
import outlook from './logos/outlook.png'
import proton from './logos/proton.png'
import resend from './logos/resend.png'
import spacemail from './logos/spacemail.png'
import menu from './menu.webp'
import { Brand, Footer, Line } from './parts'
import scam from './scam.webp'
import { CHECKOUT, PRICE } from './shop'
import thread from './thread.webp'

const topics = [
  {
    title: 'A sorted inbox',
    text: [
      'Mail from people goes to Important. Newsletters, notifications and the rest have their own tabs, and any sender can get a category of their own.',
      'The everyday actions each have a key, and Z takes the last one back.',
    ],
    picture: menu,
    alt: 'The menu of a mail, with a key next to every action',
    width: 236,
  },
  {
    title: 'Scams get a warning',
    text: [
      'Fake senders, look-alike domains and known scams are caught on your computer. When something is off, Mono says what it is.',
      'There is no Mono server. Mail goes straight between you and your provider, and tracking pixels are removed.',
    ],
    picture: scam,
    alt: 'A mail with a warning: the name is known, but the address is a different one',
    width: 480,
  },
  {
    title: 'Works with your AI',
    text: [
      'Mono has an MCP server built in. Any AI app that can use a local MCP server can find, sort and write mail for you. It is off until you turn it on.',
      'You decide what it may do. At first it has to ask before it sends or deletes anything. Not on Windows yet.',
    ],
    picture: ai,
    alt: 'Settings for AI apps, where each ability is off, ask or allow',
    width: 376,
  },
]

const accounts = [
  { logo: gmail, name: 'Gmail', need: 'An app password. For Google Workspace, a free client ID.' },
  { logo: outlook, name: 'Outlook', need: 'The Microsoft sign-in and a free client ID.' },
  { logo: icloud, name: 'iCloud', need: 'An app password from your Apple account.' },
  { logo: ionos, name: 'IONOS', need: 'The password of your mailbox.' },
  { logo: gmx, name: 'GMX, WEB.DE', need: 'Your password, with IMAP turned on.' },
  { logo: proton, name: 'Proton', need: 'A paid plan and Proton’s Bridge app.' },
  { logo: spacemail, name: 'Spacemail', need: 'The password of your mailbox.' },
  { logo: resend, name: 'Resend', need: 'An inbox at Resend and an API key.' },
  {
    logo: other,
    name: 'Everything else',
    need: 'Your mailbox password, or an app password at Yahoo or Fastmail.',
  },
]

const more = [
  [
    'Offline',
    'Mail is kept on your computer, so lists, conversations and search open at once, even without internet.',
  ],
  [
    'Folders',
    'Folders you make are real folders at your provider, or labels at Gmail. Your other mail apps show them too.',
  ],
  [
    'Markdown',
    'Type Markdown and it turns into formatting as you write. People get a normal, formatted mail.',
  ],
]

const Buy = () => (
  <a className="buy" href={CHECKOUT || undefined}>
    Get Mono <span>{PRICE}</span>
  </a>
)

const Lights = () => (
  <span className="lights">
    <i />
    <i />
    <i />
  </span>
)

export default function Page() {
  return (
    <div className="page">
      <nav>
        <Brand />
        <a href="#ai">AI</a>
        <a href="#accounts">Accounts</a>
        <a href="#price">Price</a>
      </nav>

      <Line />
      <header className="hero">
        <h1>
          Manage every inbox in one place, <span>without your mail touching a server.</span>
        </h1>
        <p>
          Mono brings Gmail, Outlook, iCloud and your own domain together, sorts what comes in and
          works offline too.
        </p>
        <Buy />
      </header>

      <Line />
      <div className="showcase">
        <div className="scene">
          <div className="window back">
            <Image src={list} alt="The inbox in Mono Mail" loading="eager" unoptimized />
            <Lights />
          </div>
          <div className="window front">
            <Image src={thread} alt="A conversation in Mono Mail" loading="eager" unoptimized />
            <Lights />
          </div>
        </div>
        <div className="blur" />
        <div className="blur" />
      </div>

      <main>
        {topics.map(({ title, text, picture, alt, width }) => (
          <section key={title} id={picture === ai ? 'ai' : undefined}>
            <Line middle />
            <div className="topic">
              <div>
                <h2>{title}</h2>
                {text.map((part) => (
                  <p key={part}>{part}</p>
                ))}
              </div>
              <div className="picture">
                <Image src={picture} alt={alt} style={{ width }} unoptimized />
              </div>
            </div>
          </section>
        ))}

        <Line middle />
        <section className="accounts" id="accounts">
          <header>
            <h2>Your accounts</h2>
            <p>
              Type your address and Mono finds the servers. Read your accounts one by one, or all of
              them in one list. This is what you need to sign in.
            </p>
          </header>
          <ul>
            {accounts.map(({ logo, name, need }) => (
              <li key={name}>
                <Image src={logo} alt="" width={36} height={36} unoptimized />
                <div>
                  <h3>{name}</h3>
                  <p>{need}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <Line />
        <section className="more">
          {more.map(([title, text]) => (
            <div key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </section>

        <Line />
        <section className="price" id="price">
          <div>
            <h2>{PRICE}, once</h2>
            <p>
              No subscription. You pay through Polar and get a license key by mail. If Mono isn’t
              for you, you have 14 days to get your money back.
            </p>
          </div>
          <Buy />
        </section>
      </main>

      <Line />
      <Footer />
    </div>
  )
}
