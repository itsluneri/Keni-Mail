import { promises as dns } from 'node:dns'
import { connect } from 'node:tls'
import { domainToASCII } from 'node:url'
import { siteOf } from '../shared/domain.ts'
import type { Discovery, DomainInfo, Preferred, ProviderId, Server } from '../shared/types.ts'

type Preset = {
  provider: ProviderId
  label: string
  auth?: 'oauth'
  imap: string
  smtp: string
  help?: string
  helpUrl?: string
}

const APP_PASSWORD = 'uses an app password here, not your normal one.'

const PRESETS = {
  gmail: {
    provider: 'gmail',
    label: 'Gmail',
    imap: 'imap.gmail.com',
    smtp: 'smtp.gmail.com:465',
    help: `Google ${APP_PASSWORD} Turn on 2-Step Verification, then create one.`,
    helpUrl: 'https://myaccount.google.com/apppasswords',
  },
  outlook: {
    provider: 'outlook',
    label: 'Outlook',
    auth: 'oauth',
    imap: 'outlook.office365.com',
    smtp: 'smtp.office365.com:587',
  },
  outlookPersonal: {
    provider: 'outlook',
    label: 'Outlook',
    auth: 'oauth',
    imap: 'outlook.office365.com',
    smtp: 'smtp-mail.outlook.com:587',
  },
  ionos: {
    provider: 'ionos',
    label: 'IONOS',
    imap: 'imap.ionos.com',
    smtp: 'smtp.ionos.com:465',
    help: 'Use the password of this mailbox, not the one for your IONOS customer account.',
  },
  icloud: {
    provider: 'icloud',
    label: 'iCloud',
    imap: 'imap.mail.me.com',
    smtp: 'smtp.mail.me.com:587',
    help: `Apple ${APP_PASSWORD} Create one under Sign-In and Security.`,
    helpUrl: 'https://account.apple.com/account/manage',
  },
  yahoo: {
    provider: 'yahoo',
    label: 'Yahoo',
    imap: 'imap.mail.yahoo.com',
    smtp: 'smtp.mail.yahoo.com:465',
    help: `Yahoo ${APP_PASSWORD}`,
    helpUrl: 'https://login.yahoo.com/account/security',
  },
  fastmail: {
    provider: 'fastmail',
    label: 'Fastmail',
    imap: 'imap.fastmail.com',
    smtp: 'smtp.fastmail.com:465',
    help: `Fastmail ${APP_PASSWORD}`,
    helpUrl: 'https://app.fastmail.com/settings/security/apps',
  },
  zoho: {
    provider: 'zoho',
    label: 'Zoho',
    imap: 'imap.zoho.com',
    smtp: 'smtp.zoho.com:465',
    help: 'Turn on IMAP in Zoho Mail first. With two-factor on, use an app password.',
  },
  gmx: {
    provider: 'gmx',
    label: 'GMX',
    imap: 'imap.gmx.net',
    smtp: 'mail.gmx.net:465',
    help: 'Turn on POP3 and IMAP access in your GMX settings first.',
  },
  gmxCom: {
    provider: 'gmx',
    label: 'GMX',
    imap: 'imap.gmx.com',
    smtp: 'mail.gmx.com:465',
    help: 'Turn on POP3 and IMAP access in your GMX settings first.',
  },
  webde: {
    provider: 'webde',
    label: 'WEB.DE',
    imap: 'imap.web.de',
    smtp: 'smtp.web.de:587',
    help: 'Turn on POP3 and IMAP access in your WEB.DE settings first.',
  },
  strato: {
    provider: 'custom',
    label: 'STRATO',
    imap: 'imap.strato.de',
    smtp: 'smtp.strato.de:465',
  },
  hostinger: {
    provider: 'custom',
    label: 'Hostinger',
    imap: 'imap.hostinger.com',
    smtp: 'smtp.hostinger.com:465',
  },
  namecheap: {
    provider: 'custom',
    label: 'Private Email',
    imap: 'mail.privateemail.com',
    smtp: 'mail.privateemail.com:465',
  },
  godaddy: {
    provider: 'custom',
    label: 'GoDaddy',
    imap: 'imap.secureserver.net',
    smtp: 'smtpout.secureserver.net:465',
  },
  migadu: {
    provider: 'custom',
    label: 'Migadu',
    imap: 'imap.migadu.com',
    smtp: 'smtp.migadu.com:465',
  },
  ovh: {
    provider: 'custom',
    label: 'OVHcloud',
    imap: 'ssl0.ovh.net',
    smtp: 'ssl0.ovh.net:465',
  },
  proton: {
    provider: 'proton',
    label: 'Proton',
    imap: '127.0.0.1:1143',
    smtp: '127.0.0.1:1025',
    help: 'Proton needs its Bridge app open on this computer, which comes with their paid plans. Use the password Bridge shows you, not your Proton one.',
    helpUrl: 'https://proton.me/mail/bridge',
  },
  zohoEu: {
    provider: 'zoho',
    label: 'Zoho',
    imap: 'imap.zoho.eu',
    smtp: 'smtp.zoho.eu:465',
    help: 'Turn on IMAP in Zoho Mail first. With two-factor on, use an app password.',
  },
  spacemail: {
    provider: 'custom',
    label: 'Spacemail',
    imap: 'mail.spacemail.com',
    smtp: 'mail.spacemail.com:465',
  },
  titan: {
    provider: 'custom',
    label: 'Titan',
    imap: 'imap.titan.email',
    smtp: 'smtp.titan.email:465',
    help: 'Turn on access for other mail apps in your Titan settings first.',
  },
  mailbox: {
    provider: 'custom',
    label: 'mailbox.org',
    imap: 'imap.mailbox.org',
    smtp: 'smtp.mailbox.org:465',
  },
  posteo: {
    provider: 'custom',
    label: 'Posteo',
    imap: 'posteo.de',
    smtp: 'posteo.de:465',
  },
  aol: {
    provider: 'custom',
    label: 'AOL',
    imap: 'imap.aol.com',
    smtp: 'smtp.aol.com:465',
    help: `AOL ${APP_PASSWORD}`,
    helpUrl: 'https://login.aol.com/account/security',
  },
  mailcom: {
    provider: 'custom',
    label: 'mail.com',
    imap: 'imap.mail.com',
    smtp: 'smtp.mail.com:465',
    help: 'Turn on POP3 and IMAP access in your mail.com settings first.',
  },
  runbox: {
    provider: 'custom',
    label: 'Runbox',
    imap: 'mail.runbox.com',
    smtp: 'mail.runbox.com:465',
  },
  purelymail: {
    provider: 'custom',
    label: 'Purelymail',
    imap: 'imap.purelymail.com',
    smtp: 'smtp.purelymail.com:465',
  },
  yandex: {
    provider: 'custom',
    label: 'Yandex',
    imap: 'imap.yandex.com',
    smtp: 'smtp.yandex.com:465',
    help: `Yandex ${APP_PASSWORD} Turn on IMAP in the mail settings too.`,
    helpUrl: 'https://id.yandex.com/security/app-passwords',
  },
  kolab: {
    provider: 'custom',
    label: 'Kolab Now',
    imap: 'imap.kolabnow.com',
    smtp: 'smtp.kolabnow.com:465',
  },
  infomaniak: {
    provider: 'custom',
    label: 'Infomaniak',
    imap: 'mail.infomaniak.com',
    smtp: 'mail.infomaniak.com:465',
  },
  dreamhost: {
    provider: 'custom',
    label: 'DreamHost',
    imap: 'imap.dreamhost.com',
    smtp: 'smtp.dreamhost.com:465',
  },
  gandi: {
    provider: 'custom',
    label: 'Gandi',
    imap: 'mail.gandi.net',
    smtp: 'mail.gandi.net:465',
  },
  one: {
    provider: 'custom',
    label: 'one.com',
    imap: 'imap.one.com',
    smtp: 'send.one.com:465',
  },
  telekom: {
    provider: 'custom',
    label: 'Telekom',
    imap: 'secureimap.t-online.de',
    smtp: 'securesmtp.t-online.de:465',
    help: 'Telekom has a separate password for mail apps. You set it in your customer account.',
  },
  freenet: {
    provider: 'custom',
    label: 'freenet',
    imap: 'mx.freenet.de',
    smtp: 'mx.freenet.de:465',
  },
  hover: {
    provider: 'custom',
    label: 'Hover',
    imap: 'mail.hover.com',
    smtp: 'mail.hover.com:465',
  },
  forward: {
    provider: 'custom',
    label: 'Forward Email',
    imap: 'imap.forwardemail.net',
    smtp: 'smtp.forwardemail.net:465',
  },
  startmail: {
    provider: 'custom',
    label: 'StartMail',
    imap: 'imap.startmail.com',
    smtp: 'smtp.startmail.com:465',
    help: 'Turn on IMAP in your StartMail settings and use the password it makes for this app.',
  },
  comcast: {
    provider: 'custom',
    label: 'Xfinity',
    imap: 'imap.comcast.net',
    smtp: 'smtp.comcast.net:465',
  },
  resend: {
    provider: 'resend',
    label: 'Resend',
    imap: 'api.resend.com',
    smtp: 'api.resend.com',
    help: 'Resend uses an API key instead of a password. It needs full access, not just sending.',
    helpUrl: 'https://resend.com/api-keys',
  },
  agentmail: {
    provider: 'custom',
    label: 'AgentMail',
    imap: 'imap.agentmail.to',
    smtp: 'smtp.agentmail.to:465',
    help: 'AgentMail uses an API key instead of a password.',
  },
  mailfence: {
    provider: 'custom',
    label: 'Mailfence',
    imap: 'imap.mailfence.com',
    smtp: 'smtp.mailfence.com:465',
    help: 'Mailfence needs IMAP turned on in its settings, which comes with the paid plans.',
  },
  disroot: {
    provider: 'custom',
    label: 'Disroot',
    imap: 'disroot.org',
    smtp: 'disroot.org:465',
  },
  riseup: {
    provider: 'custom',
    label: 'Riseup',
    imap: 'mail.riseup.net',
    smtp: 'mail.riseup.net:465',
  },
  mailo: {
    provider: 'custom',
    label: 'Mailo',
    imap: 'mail.mailo.com',
    smtp: 'mail.mailo.com:465',
  },
  porkbun: {
    provider: 'custom',
    label: 'Porkbun',
    imap: 'imap.porkbun.com',
    smtp: 'smtp.porkbun.com:465',
  },
  rackspace: {
    provider: 'custom',
    label: 'Rackspace',
    imap: 'secure.emailsrvr.com',
    smtp: 'secure.emailsrvr.com:465',
  },
  dfeu: {
    provider: 'custom',
    label: 'DomainFactory',
    imap: 'sslin.df.eu',
    smtp: 'sslout.df.eu:465',
  },
  blu: {
    provider: 'custom',
    label: '1blu',
    imap: 'pop3.1blu.de',
    smtp: 'smtp.1blu.de:465',
  },
  mittwald: {
    provider: 'custom',
    label: 'Mittwald',
    imap: 'mail.agenturserver.de',
    smtp: 'mail.agenturserver.de:465',
  },
  variomedia: {
    provider: 'custom',
    label: 'Variomedia',
    imap: 'imap.variomedia.de',
    smtp: 'smtp.variomedia.de:465',
  },
  hostpoint: {
    provider: 'custom',
    label: 'Hostpoint',
    imap: 'imap.mail.hostpoint.ch',
    smtp: 'asmtp.mail.hostpoint.ch:465',
  },
  loopia: {
    provider: 'custom',
    label: 'Loopia',
    imap: 'mailcluster.loopia.se',
    smtp: 'mailcluster.loopia.se:465',
  },
  transip: {
    provider: 'custom',
    label: 'TransIP',
    imap: 'imap.transip.email',
    smtp: 'smtp.transip.email:465',
  },
  simply: {
    provider: 'custom',
    label: 'Simply.com',
    imap: 'imap.simply.com',
    smtp: 'smtp.simply.com:465',
  },
  aruba: {
    provider: 'custom',
    label: 'Aruba',
    imap: 'imaps.aruba.it',
    smtp: 'smtps.aruba.it:465',
  },
  libero: {
    provider: 'custom',
    label: 'Libero',
    imap: 'imapmail.libero.it',
    smtp: 'smtp.libero.it:465',
    help: `Libero ${APP_PASSWORD}`,
  },
  virgilio: {
    provider: 'custom',
    label: 'Virgilio',
    imap: 'in.virgilio.it',
    smtp: 'out.virgilio.it:465',
  },
  orange: {
    provider: 'custom',
    label: 'Orange',
    imap: 'imap.orange.fr',
    smtp: 'smtp.orange.fr:465',
  },
  free: {
    provider: 'custom',
    label: 'Free',
    imap: 'imap.free.fr',
    smtp: 'smtp.free.fr:465',
  },
  sfr: {
    provider: 'custom',
    label: 'SFR',
    imap: 'imap.sfr.fr',
    smtp: 'smtp.sfr.fr:465',
  },
  laposte: {
    provider: 'custom',
    label: 'La Poste',
    imap: 'imap.laposte.net',
    smtp: 'smtp.laposte.net:465',
  },
  bluewin: {
    provider: 'custom',
    label: 'Bluewin',
    imap: 'imaps.bluewin.ch',
    smtp: 'smtpauths.bluewin.ch:465',
  },
  vodafone: {
    provider: 'custom',
    label: 'Vodafone',
    imap: 'imap.vodafonemail.de',
    smtp: 'smtp.vodafonemail.de:465',
  },
  wp: {
    provider: 'custom',
    label: 'WP',
    imap: 'imap.wp.pl',
    smtp: 'smtp.wp.pl:465',
    help: 'Turn on access for mail apps in your WP settings first.',
  },
  o2pl: {
    provider: 'custom',
    label: 'o2',
    imap: 'poczta.o2.pl',
    smtp: 'poczta.o2.pl:465',
    help: 'Turn on access for mail apps in your o2 settings first.',
  },
  onet: {
    provider: 'custom',
    label: 'Onet',
    imap: 'imap.poczta.onet.pl',
    smtp: 'smtp.poczta.onet.pl:465',
  },
  interia: {
    provider: 'custom',
    label: 'Interia',
    imap: 'poczta.interia.pl',
    smtp: 'poczta.interia.pl:465',
  },
  seznam: {
    provider: 'custom',
    label: 'Seznam',
    imap: 'imap.seznam.cz',
    smtp: 'smtp.seznam.cz:465',
  },
  ziggo: {
    provider: 'custom',
    label: 'Ziggo',
    imap: 'imap.ziggo.nl',
    smtp: 'smtp.ziggo.nl:465',
  },
  kpn: {
    provider: 'custom',
    label: 'KPN',
    imap: 'imap.kpnmail.nl',
    smtp: 'smtp.kpnmail.nl:465',
  },
  telenet: {
    provider: 'custom',
    label: 'Telenet',
    imap: 'imap.telenet.be',
    smtp: 'smtp.telenet.be:465',
  },
  att: {
    provider: 'custom',
    label: 'AT&T',
    imap: 'imap.mail.att.net',
    smtp: 'smtp.mail.att.net:465',
    help: 'AT&T uses a secure mail key here, not your normal password. You create it in your profile.',
  },
  bt: {
    provider: 'custom',
    label: 'BT',
    imap: 'mail.btinternet.com',
    smtp: 'mail.btinternet.com:465',
  },
  qq: {
    provider: 'custom',
    label: 'QQ Mail',
    imap: 'imap.qq.com',
    smtp: 'smtp.qq.com:465',
    help: 'Turn on IMAP in QQ Mail and use the code it gives you as the password.',
  },
  netease: {
    provider: 'custom',
    label: 'NetEase',
    imap: 'imap.163.com',
    smtp: 'smtp.163.com:465',
    help: 'Turn on IMAP in the web settings and use the code it gives you as the password.',
  },
  naver: {
    provider: 'custom',
    label: 'Naver',
    imap: 'imap.naver.com',
    smtp: 'smtp.naver.com:465',
    help: 'Turn on IMAP in your Naver Mail settings first.',
  },
  daum: {
    provider: 'custom',
    label: 'Daum',
    imap: 'imap.daum.net',
    smtp: 'smtp.daum.net:465',
    help: 'Turn on IMAP in your Daum Mail settings first.',
  },
  mailru: {
    provider: 'custom',
    label: 'Mail.ru',
    imap: 'imap.mail.ru',
    smtp: 'smtp.mail.ru:465',
    help: `Mail.ru ${APP_PASSWORD}`,
  },
} satisfies Record<string, Preset>

type PresetName = keyof typeof PRESETS

const DOMAINS: [RegExp, PresetName][] = [
  [/^(gmail|googlemail)\.com$/, 'gmail'],
  [/^(outlook|hotmail|live|msn)\.[a-z.]+$/, 'outlookPersonal'],
  [/^(icloud|me|mac)\.com$/, 'icloud'],
  [/^(yahoo\.[a-z.]+|ymail\.com|rocketmail\.com)$/, 'yahoo'],
  [/^(fastmail\.(com|fm)|sent\.com)$/, 'fastmail'],
  [/^(zoho\.com|zohomail\.com)$/, 'zoho'],
  [/^gmx\.(net|de|at|ch)$/, 'gmx'],
  [/^gmx\.[a-z.]+$/, 'gmxCom'],
  [/^web\.de$/, 'webde'],
  [/^(proton\.me|protonmail\.(com|ch)|pm\.me)$/, 'proton'],
  [/^(zoho|zohomail)\.eu$/, 'zohoEu'],
  [/^(aol\.[a-z.]+|aim\.com)$/, 'aol'],
  [/^(mail|email|usa|post|consultant|engineer|myself)\.com$/, 'mailcom'],
  [/^mailbox\.org$/, 'mailbox'],
  [/^posteo\.[a-z]+$/, 'posteo'],
  [/^runbox\.[a-z]+$/, 'runbox'],
  [/^(yandex\.[a-z.]+|ya\.ru)$/, 'yandex'],
  [/^(t-online\.de|magenta\.de)$/, 'telekom'],
  [/^freenet\.de$/, 'freenet'],
  [/^kolabnow\.com$/, 'kolab'],
  [/^startmail\.com$/, 'startmail'],
  [/^(comcast|xfinity)\.net$/, 'comcast'],
  [/^agentmail\.to$/, 'agentmail'],
  [/^mailfence\.com$/, 'mailfence'],
  [/^disroot\.org$/, 'disroot'],
  [/^riseup\.net$/, 'riseup'],
  [/^(mailo\.(com|eu)|netcourrier\.com)$/, 'mailo'],
  [/^(aruba\.it|technet\.it)$/, 'aruba'],
  [/^(libero|iol|inwind|blu|giallo)\.it$/, 'libero'],
  [/^(virgilio|alice|tin|tim)\.it$/, 'virgilio'],
  [/^(orange|wanadoo)\.fr$/, 'orange'],
  [/^free\.fr$/, 'free'],
  [/^(sfr|neuf|cegetel)\.fr$/, 'sfr'],
  [/^laposte\.net$/, 'laposte'],
  [/^bluewin\.ch$/, 'bluewin'],
  [/^(vodafonemail|vodafone|arcor|kabelmail)\.de$/, 'vodafone'],
  [/^wp\.pl$/, 'wp'],
  [/^(o2|tlen|go2)\.pl$/, 'o2pl'],
  [/^(onet|op|vp|poczta\.onet)\.(pl|eu)$/, 'onet'],
  [/^(interia\.(pl|eu)|poczta\.fm)$/, 'interia'],
  [/^(seznam|email|post)\.cz$/, 'seznam'],
  [/^(ziggo|home|upcmail)\.nl$/, 'ziggo'],
  [/^(kpnmail|kpnplanet|planet|hetnet)\.nl$/, 'kpn'],
  [/^(telenet|pandora)\.be$/, 'telenet'],
  [/^(att|sbcglobal|bellsouth|pacbell|ameritech)\.net$/, 'att'],
  [/^(btinternet|btopenworld)\.com$/, 'bt'],
  [/^(qq|foxmail)\.com$/, 'qq'],
  [/^163\.com$/, 'netease'],
  [/^naver\.com$/, 'naver'],
  [/^(daum|hanmail)\.net$/, 'daum'],
  [/^(mail|inbox|list|bk|internet)\.ru$/, 'mailru'],
]

const MX: [RegExp, PresetName][] = [
  [/(^|\.)(google|googlemail)\.com$/, 'gmail'],
  [/\.mail\.protection\.outlook\.com$|\.mx\.microsoft$/, 'outlook'],
  [/(^|\.)(ionos\.[a-z.]+|1and1\.[a-z.]+|kundenserver\.de|perfora\.net|schlund\.de)$/, 'ionos'],
  [/\.mail\.icloud\.com$/, 'icloud'],
  [/\.messagingengine\.com$/, 'fastmail'],
  [/(^|\.)zoho\.[a-z.]+$|(^|\.)zohomail\.[a-z.]+$/, 'zoho'],
  [/\.spacemail\.com$/, 'spacemail'],
  [/\.titan\.email$/, 'titan'],
  [/\.mailbox\.org$/, 'mailbox'],
  [/\.posteo\.de$/, 'posteo'],
  [/\.runbox\.com$/, 'runbox'],
  [/\.purelymail\.com$/, 'purelymail'],
  [/\.yandex\.(net|ru)$/, 'yandex'],
  [/\.kolabnow\.com$/, 'kolab'],
  [/\.infomaniak\.ch$/, 'infomaniak'],
  [/\.dreamhost\.com$/, 'dreamhost'],
  [/\.gandi\.net$/, 'gandi'],
  [/\.one\.com$/, 'one'],
  [/\.hover\.com\.cust\.hostedemail\.com$/, 'hover'],
  [/\.forwardemail\.net$/, 'forward'],
  [/^inbound-smtp\.[a-z0-9-]+\.amazonaws\.com$/, 'resend'],
  [/\.yahoodns\.net$/, 'yahoo'],
  [/\.rzone\.de$/, 'strato'],
  [/\.hostinger\.com$/, 'hostinger'],
  [/\.privateemail\.com$/, 'namecheap'],
  [/\.secureserver\.net$/, 'godaddy'],
  [/\.migadu\.com$/, 'migadu'],
  [/\.ovh\.net$/, 'ovh'],
  [/\.protonmail\.ch$/, 'proton'],
  [/\.mailfence\.com$/, 'mailfence'],
  [/(^|\.)disroot\.org$/, 'disroot'],
  [/\.riseup\.net$/, 'riseup'],
  [/\.mailo\.com$/, 'mailo'],
  [/\.porkbun\.com$/, 'porkbun'],
  [/\.emailsrvr\.com$/, 'rackspace'],
  [/\.ispgateway\.de$/, 'dfeu'],
  [/\.1blu\.de$/, 'blu'],
  [/\.agenturserver\.de$/, 'mittwald'],
  [/\.variomedia\.de$/, 'variomedia'],
  [/\.hostpoint\.ch$/, 'hostpoint'],
  [/\.loopia\.se$/, 'loopia'],
  [/\.transip\.(email|nl)$/, 'transip'],
  [/\.simply\.com$/, 'simply'],
  [/\.aruba\.it$/, 'aruba'],
  [/\.libero\.it$/, 'libero'],
  [/\.orange\.fr$/, 'orange'],
  [/\.free\.fr$/, 'free'],
  [/\.sfr\.fr$/, 'sfr'],
  [/\.laposte\.net$/, 'laposte'],
  [/\.bluenet\.ch$/, 'bluewin'],
  [/\.vodafonemail\.de$/, 'vodafone'],
  [/\.wp\.pl$/, 'wp'],
  [/\.tlen\.pl$/, 'o2pl'],
  [/\.onet\.pl$/, 'onet'],
  [/\.interia\.pl$/, 'interia'],
  [/\.seznam\.cz$/, 'seznam'],
  [/\.ziggo\.nl$/, 'ziggo'],
  [/\.kpnmail\.nl$/, 'kpn'],
  [/\.telenet-ops\.be$/, 'telenet'],
  [/\.qq\.com$/, 'qq'],
  [/\.mail\.ru$/, 'mailru'],
]

const CLOSED: [RegExp, (domain: string) => string][] = [
  [
    /\.mx\.cloudflare\.net$/,
    (domain) =>
      `Cloudflare only passes mail for ${domain} on and has no mailbox of its own. Add the account it forwards to instead.`,
  ],
  [
    /^(tuta(nota|mail)?\.(com|de|io)|keemail\.me)$|\.tutanota\.de$/,
    () => 'Tuta doesn’t let other mail apps in, so it can’t be added here.',
  ],
  [
    /^hey\.com$|\.hey\.com$/,
    () => 'HEY doesn’t let other mail apps in, so it can’t be added here.',
  ],
]

export function closedTo(host: string, domain = host) {
  return CLOSED.find(([test]) => test.test(host))?.[1](domain) ?? ''
}

function server(spec: string, fallback: number): Server {
  const [host = '', port] = spec.split(':')
  const number = Number(port ?? fallback)
  if (host === '127.0.0.1') return { host, port: number, security: 'starttls' }
  return { host, port: number, security: number === 587 || number === 143 ? 'starttls' : 'tls' }
}

function fromPreset(name: PresetName, email: string, source: Discovery['source']): Discovery {
  const preset: Preset = PRESETS[name]
  return {
    provider: preset.provider,
    label: preset.label,
    auth: preset.auth ?? 'password',
    imap: server(preset.imap, 993),
    smtp: server(preset.smtp, 465),
    username: email,
    source,
    help: preset.help ?? '',
    helpUrl: preset.helpUrl ?? '',
  }
}

export function presetForDomain(email: string) {
  const domain = email.split('@')[1]?.toLowerCase() ?? ''
  const hit = DOMAINS.find(([pattern]) => pattern.test(domain))
  return hit ? fromPreset(hit[1], email, 'known') : null
}

export function presetForMx(host: string, email: string) {
  const name = host.toLowerCase().replace(/\.$/, '')
  const hit = MX.find(([pattern]) => pattern.test(name))
  if (!hit) return null
  const found = fromPreset(hit[1], email, 'mx')
  const region = /\.ionos\.(de|co\.uk|es|fr|it)$/.exec(name)?.[1]
  if (hit[1] === 'ionos' && (region || /kundenserver|schlund/.test(name))) {
    const tld = region ?? 'de'
    found.imap.host = `imap.ionos.${tld}`
    found.smtp.host = `smtp.ionos.${tld}`
  }
  const zoho = /zoho(?:mail)?\.(eu|in|com\.au|jp)$/.exec(name)?.[1]
  if (hit[1] === 'zoho') {
    found.imap.host = `imappro.zoho.${zoho ?? 'com'}`
    found.smtp.host = `smtppro.zoho.${zoho ?? 'com'}`
  }
  return found
}

export function parseAutoconfig(xml: string, email: string): Discovery | null {
  const pick = (kind: 'incomingServer' | 'outgoingServer', type: string) => {
    const blocks = xml.match(new RegExp(`<${kind}\\b[^>]*type="${type}"[\\s\\S]*?</${kind}>`, 'gi'))
    const servers = (blocks ?? []).map((block) => {
      const read = (tag: string) =>
        new RegExp(`<${tag}>\\s*([^<]*?)\\s*</${tag}>`, 'i').exec(block)?.[1] ?? ''
      const socket = read('socketType').toUpperCase()
      return {
        host: fill(read('hostname'), email),
        port: Number(read('port')),
        security: socket === 'SSL' ? 'tls' : socket === 'STARTTLS' ? 'starttls' : 'none',
        username: fill(read('username'), email),
      } as const
    })
    return (
      servers.find((one) => one.security === 'tls') ??
      servers.find((one) => one.security !== 'none')
    )
  }
  const imap = pick('incomingServer', 'imap')
  const smtp = pick('outgoingServer', 'smtp')
  if (!imap?.host || !smtp?.host) return null
  const label = /<displayShortName>\s*([^<]*?)\s*</i.exec(xml)?.[1] ?? ''
  return {
    provider: 'custom',
    label,
    auth: 'password',
    imap: { host: imap.host, port: imap.port, security: imap.security },
    smtp: { host: smtp.host, port: smtp.port, security: smtp.security },
    username: imap.username || email,
    source: 'autoconfig',
    help: '',
    helpUrl: '',
  }
}

function fill(value: string, email: string) {
  const [local = '', domain = ''] = email.split('@')
  return value
    .replace(/%EMAILADDRESS%/g, email)
    .replace(/%EMAILLOCALPART%/g, local)
    .replace(/%EMAILDOMAIN%/g, domain)
}

async function autoconfig(domain: string, email: string) {
  const urls = [
    `https://autoconfig.${domain}/mail/config-v1.1.xml`,
    `https://autoconfig.thunderbird.net/v1.1/${domain}`,
  ]
  const found = await Promise.all(
    urls.map(async (url) => {
      try {
        const answer = await fetch(url, { signal: AbortSignal.timeout(5000) })
        return answer.ok ? parseAutoconfig(await answer.text(), email) : null
      } catch {
        return null
      }
    }),
  )
  return found.find(Boolean) ?? null
}

function reachable(host: string, port: number) {
  return new Promise<boolean>((resolve) => {
    const socket = connect({ host, port, servername: host })
    const finish = (ok: boolean) => {
      socket.destroy()
      resolve(ok)
    }
    socket.setTimeout(4000, () => finish(false))
    socket.once('secureConnect', () => finish(true))
    socket.once('error', () => finish(false))
  })
}

async function firstReachable(hosts: string[], port: number) {
  const checks = await Promise.all(hosts.map((host) => reachable(host, port)))
  return hosts.find((_, index) => checks[index])
}

export async function discover(input: string, as?: Preferred): Promise<Discovery> {
  const email = input.trim().toLowerCase()
  if (as === 'resend' || as === 'proton' || as === 'spacemail')
    return fromPreset(as, email, 'known')
  const domain = email.split('@')[1] ?? ''
  const shut = closedTo(domain)
  if (shut) throw new Error(shut)
  const known = presetForDomain(email)
  if (known) return known

  const records = await dns.resolveMx(domain).catch(() => [])
  records.sort((a, b) => a.priority - b.priority)
  const nothing = (cloud: boolean): Discovery => ({
    provider: 'custom',
    label: '',
    auth: 'password',
    imap: { host: `imap.${domain}`, port: 993, security: 'tls' },
    smtp: { host: `smtp.${domain}`, port: 587, security: 'starttls' },
    username: email,
    source: 'none',
    help: '',
    helpUrl: '',
    ...(cloud ? { cloud: true } : {}),
  })
  for (const record of records) {
    if (/\.mx\.cloudflare\.net\.?$/i.test(record.exchange)) return nothing(true)
    const forwards = closedTo(record.exchange.toLowerCase(), domain)
    if (forwards) throw new Error(forwards)
    const found = presetForMx(record.exchange, email)
    if (found) return found
  }

  const listed = await autoconfig(domain, email)
  if (listed) return listed

  const mx = records[0]?.exchange
  const [imap, smtp] = await Promise.all([
    firstReachable([`imap.${domain}`, `mail.${domain}`, ...(mx ? [mx] : [])], 993),
    firstReachable([`smtp.${domain}`, `mail.${domain}`, ...(mx ? [mx] : [])], 465),
  ])
  if (!mx && !imap) {
    const [first = ''] = await dns.resolveNs(siteOf(domain)).catch(() => [])
    return nothing(dnsHost(first).host === 'Cloudflare')
  }
  return {
    provider: 'custom',
    label: '',
    auth: 'password',
    imap: { host: imap ?? `imap.${domain}`, port: 993, security: 'tls' },
    smtp: smtp
      ? { host: smtp, port: 465, security: 'tls' }
      : { host: imap ?? `smtp.${domain}`, port: 587, security: 'starttls' },
    username: email,
    source: imap && siteOf(imap) === siteOf(domain) ? 'guess' : 'none',
    help: '',
    helpUrl: '',
  }
}

const DNS_HOSTS: [RegExp, string, string][] = [
  [/\.cloudflare\.com$/, 'Cloudflare', 'https://dash.cloudflare.com/'],
  [/\.domaincontrol\.com$/, 'GoDaddy', 'https://dcc.godaddy.com/'],
  [/\.registrar-servers\.com$/, 'Namecheap', 'https://ap.www.namecheap.com/'],
  [/strato|\.rzone\.de$/, 'STRATO', 'https://www.strato.de/apps/CustomerService'],
  [/\.ui-dns\.[a-z]+$|\.1and1\./, 'IONOS', 'https://my.ionos.com/'],
  [/\.awsdns-\d+\./, 'AWS Route 53', 'https://console.aws.amazon.com/route53/'],
  [/\.vercel-dns\.com$/, 'Vercel', 'https://vercel.com/dashboard/domains'],
  [/\.porkbun\.com$/, 'Porkbun', 'https://porkbun.com/account/domains'],
  [/\.spaceship\.(net|com)$/, 'Spaceship', 'https://www.spaceship.com/'],
  [/\.gandi\.net$/, 'Gandi', 'https://admin.gandi.net/'],
  [/\.(dns-parking|hostinger)\.com$/, 'Hostinger', 'https://hpanel.hostinger.com/'],
  [
    /\.squarespacedns\.com$|\.googledomains\.com$/,
    'Squarespace',
    'https://account.squarespace.com/domains',
  ],
  [/\.hetzner\.(com|de)$|\.your-server\.de$/, 'Hetzner', 'https://dns.hetzner.com/'],
  [/\.ovh\.net$/, 'OVHcloud', 'https://www.ovh.com/manager/'],
  [/\.digitalocean\.com$/, 'DigitalOcean', 'https://cloud.digitalocean.com/networking/domains'],
  [/\.inwx\.(de|com|eu|net)$/, 'INWX', 'https://www.inwx.com/'],
  [/\.wixdns\.net$/, 'Wix', 'https://manage.wix.com/'],
]

export function dnsHost(server: string) {
  const name = server.toLowerCase().replace(/\.$/, '')
  const found = DNS_HOSTS.find(([test]) => test.test(name))
  return found ? { host: found[1], hostUrl: found[2] } : { host: siteOf(name), hostUrl: '' }
}

export function cleanDomain(input: string) {
  const text = input
    .trim()
    .toLowerCase()
    .slice(0, 300)
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^.*@/, '')
    .replace(/[/?#:].*$/, '')
    .replace(/^www\./, '')
    .replace(/\.$/, '')
  const domain = domainToASCII(text)
  return /^(?=.{4,253}$)([a-z0-9-]{1,63}\.)+[a-z0-9-]{2,63}$/.test(domain) ? domain : ''
}

export async function lookAt(input: string): Promise<DomainInfo> {
  const domain = cleanDomain(input)
  if (!domain) throw new Error('That doesn’t look like a domain, like your-domain.com.')
  let there = true
  const servers = await dns.resolveNs(siteOf(domain)).catch((error: { code?: string }) => {
    if (error.code === 'ENOTFOUND') there = false
    else if (error.code !== 'ENODATA')
      throw new Error('The domain can’t be looked up right now. Check your internet.')
    return []
  })
  const place = servers[0] ? dnsHost(servers[0]) : { host: '', hostUrl: '' }
  const records = there ? await dns.resolveMx(domain).catch(() => []) : []
  records.sort((a, b) => a.priority - b.priority)
  const exchange = records.find((one) => one.exchange)?.exchange.toLowerCase() ?? ''
  const forwards = exchange.endsWith('.mx.cloudflare.net')
  const known = exchange && !forwards ? presetForMx(exchange, `x@${domain}`) : null
  const as = known?.label === 'Spacemail' ? 'spacemail' : known?.provider
  return {
    domain,
    there,
    ...place,
    mail: forwards ? 'Cloudflare' : known?.label || (exchange && siteOf(exchange)),
    forwards,
    as: as === 'spacemail' || as === 'resend' || as === 'proton' ? as : '',
  }
}
