// Sets everything up at Polar, once:
//   npm run shop            looks at the real shop and says what is missing. It changes nothing.
//   npm run shop -- --go    makes what is missing
//   npm run shop -- --test  does all of it in Polar's sandbox, without real money
//
// It needs an access token from Polar in the file .env, or .env.test for the sandbox:
//   POLAR_ACCESS_TOKEN=polar_oat_…
// The rest is written into the same file. It stays on this computer, git leaves it out.
// Running it again changes nothing that is there already.
//
// If there is a product for the license already, or a benefit that makes the keys, write their IDs
// into that file, and they are used:
//   POLAR_LICENSE=…
//   POLAR_KEYS=…
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  COMPUTER_CUSTOM,
  computersPrice,
  dollars,
  INCLUDED,
  licensesPrice,
  MOST_OFF,
} from "../src/components/prices.ts";

const SITE = "https://keni.app";
const SCOPES =
  "organizations:read products:read products:write benefits:read benefits:write checkouts:read checkouts:write orders:read license_keys:read license_keys:write customer_seats:read customer_seats:write customer_sessions:write webhooks:read webhooks:write";
const EVENTS = ["order.paid", "order.refunded", "benefit_grant.created"];

const testing = process.argv.includes("--test");
// The real shop is only changed by somebody who says so
const go = testing || process.argv.includes("--go");
const FILE = testing ? ".env.test" : ".env";
const API = testing ? "https://sandbox-api.polar.sh" : "https://api.polar.sh";
const HOME = testing ? "https://sandbox.polar.sh" : "https://polar.sh";

const env = Object.fromEntries(
  (existsSync(FILE) ? readFileSync(FILE, "utf8") : "")
    .split(/\r?\n/)
    .map((line) => /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line))
    .filter(Boolean)
    .map(([, name, value]) => [name, value]),
);

const stop = (text) => {
  console.error(`\n${text}\n`);
  process.exit(1);
};

if (!env.POLAR_ACCESS_TOKEN) {
  const text = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
  if (!/^\s*POLAR_ACCESS_TOKEN\s*=/m.test(text))
    writeFileSync(
      FILE,
      `${text && text.replace(/\n*$/, "\n")}POLAR_ACCESS_TOKEN=\n`,
    );
  stop(
    `First Polar has to let this in:

1. Sign in at ${HOME} and open your organization
2. Settings, Developers, New token. It needs these scopes:
   ${SCOPES.split(" ").join(", ")}
3. Put it into ${FILE}, behind POLAR_ACCESS_TOKEN=
4. Run this again`,
  );
}

async function ask(method, path, body) {
  const answer = await fetch(`${API}${path}`, {
    method,
    headers: {
      accept: "application/json",
      authorization: `Bearer ${env.POLAR_ACCESS_TOKEN}`,
      "Polar-Version": "2026-10",
      ...(body && { "content-type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
  const data = await answer.json().catch(() => ({}));
  if (answer.ok) return data;
  if (answer.status === 401) stop("Polar doesn't know this access token.");
  if (answer.status === 403)
    stop(
      `The token isn't allowed to do that (${method} ${path}). It needs:\n${SCOPES}`,
    );
  stop(`Polar said no to ${method} ${path}:\n${JSON.stringify(data, null, 2)}`);
}

const { items: organizations } = await ask(
  "GET",
  "/v1/organizations/?limit=100",
);
if (organizations.length !== 1)
  stop(
    "Use a token that belongs to your organization, not to your whole account.",
  );
const [organization] = organizations;
console.log(`\n${organization.name} (${testing ? "sandbox" : "real shop"})\n`);

if (organization.capabilities?.checkout_payments === false)
  console.log(
    "  Careful:  Polar doesn't let this shop take payments yet. It wants its details first,\n            see Finance or Settings in the dashboard.\n",
  );

// What people read at the checkout. Polar only shows one price for each product, so all the others
// stand in the text. They come from the same place as the ones on the website.
const people = (count) =>
  `${count} ${count === 1 ? "person" : "people"}: ${dollars(licensesPrice(count))}`;
const more = (count) =>
  `${count} computers: +${dollars(computersPrice(count))}`;
const PRICES = `**Licenses**

- ${[1, 2, 3].map(people).join(", ")}
- ${[4, 5, 10].map(people).join(", ")}
- ${people(30)}, which is ${MOST_OFF}% off and the biggest discount

**More computers, once for each person**

- ${[3, 4, 5].map(more).join(", ")}
- From 6 on, ${dollars(COMPUTER_CUSTOM)} for each one above ${INCLUDED}

You pick both at keni.app, and the checkout shows the whole price before you pay.`;
const LICENSE = {
  name: "Keni",
  description: `The private mail app that quiets your inbox. For Mac, Windows and Linux.

**Pay once, keep it for good.** No subscription, and all updates are included.

- All your mail accounts in one window
- Saved on your computer, not on our servers
- Unsubscribe with one click, snooze, undo send and send later
- AI that runs on your own computer, only if you want it

Every license is for one person on two computers, or on as many as you picked. When several people buy together, each of them gets their own key, and it costs less for everybody.

${PRICES}

Your license key is there right after you pay, and in your email.`,
};
const COMPUTERS = {
  name: "More computers for Keni",
  description: `Use the Keni license you already have on more computers.

**Pay once.** Your key stays the same and works on the new computers right after you pay.

A license comes with ${INCLUDED} computers. One more is ${dollars(computersPrice(INCLUDED + 1))}, two more are ${dollars(computersPrice(INCLUDED + 2))}, three more are ${dollars(computersPrice(INCLUDED + 3))}. You pick how many in the app, and the checkout shows the whole price before you pay.`,
};
const KEYS = "Your license key for Keni";

/** Brings the words of a product up to date. */
async function describe(product, words) {
  if (
    !product ||
    Object.entries(words).every(([name, text]) => product[name] === text)
  )
    return;
  if (go) {
    await ask("PATCH", `/v1/products/${product.id}`, words);
    console.log(`  Changed:  the text of ${words.name}`);
  } else {
    missing.push(words.name);
    console.log(`  To change: the text of ${words.name}`);
  }
}

const missing = [];
/** Uses what is there, or makes it if that is wanted. */
async function once(name, path, fits, make) {
  const { items } = await ask("GET", `${path}?limit=100`);
  const found = items.find(
    (one) => !one.is_archived && !one.is_deleted && fits(one),
  );
  if (found) {
    console.log(
      `  Is there: ${name} (${found.name ?? found.description ?? found.url})`,
    );
    return found;
  }
  if (!go) {
    missing.push(name);
    console.log(`  Missing:  ${name}`);
    return undefined;
  }
  const made = await ask("POST", path, make);
  console.log(`  Made:     ${name}`);
  return made;
}
/** Made by this, or named in the file. */
const mine = (what, id) => (one) =>
  id ? one.id === id : one.metadata?.keni === what;

// Every checkout brings its own price, worked out from src/components/prices.ts. These are only
// what Polar shows in its catalog.
const license = await once(
  "the license",
  "/v1/products/",
  mine("license", env.POLAR_LICENSE),
  {
    ...LICENSE,
    metadata: { keni: "license" },
    prices: [
      { amount_type: "fixed", price_amount: 1299, price_currency: "usd" },
    ],
  },
);
if (!license && env.POLAR_LICENSE)
  stop(
    `There is no product with the ID in POLAR_LICENSE (${env.POLAR_LICENSE}).`,
  );
// A product that hands out keys already keeps doing that
const has = license?.benefits ?? [];
if (has.some(({ type }) => type === "license_keys"))
  console.log("  Is there: the license keys");
else {
  const properties = {
    prefix: "KENI",
    // As many computers as every license comes with. Whoever pays for more gets more.
    activations: { limit: INCLUDED, enable_customer_admin: true },
  };
  const benefit = await once(
    "the license keys",
    "/v1/benefits/",
    mine("key", env.POLAR_KEYS),
    {
      type: "license_keys",
      description: KEYS,
      metadata: { keni: "key" },
      properties,
    },
  );
  if (!benefit && env.POLAR_KEYS)
    stop(`There is no benefit with the ID in POLAR_KEYS (${env.POLAR_KEYS}).`);
  const now = benefit?.properties;
  if (
    benefit &&
    (now.prefix !== properties.prefix ||
      now.activations?.limit !== INCLUDED ||
      benefit.description !== KEYS)
  ) {
    if (go) {
      await ask("PATCH", `/v1/benefits/${benefit.id}`, {
        type: "license_keys",
        description: KEYS,
        properties: { ...now, ...properties },
      });
      console.log("  Changed:  the keys begin with KENI, for two computers");
    } else {
      missing.push("change the keys");
      console.log(
        `  To change: the keys begin with KENI, for ${INCLUDED} computers instead of ${now.activations?.limit ?? "any number"}`,
      );
    }
  }
  if (!go && license) {
    missing.push("attach the keys");
    console.log("  To do:    hand out a key with every license");
  }
  // This sets the whole list, so what the product had before has to come along
  if (go)
    await ask("POST", `/v1/products/${license.id}/benefits`, {
      benefits: [...has.map(({ id }) => id), benefit.id],
    });
}
const computers = await once(
  "more computers for a key",
  "/v1/products/",
  mine("computers", env.POLAR_COMPUTERS),
  {
    ...COMPUTERS,
    metadata: { keni: "computers" },
    prices: [
      { amount_type: "fixed", price_amount: 499, price_currency: "usd" },
    ],
  },
);

await describe(license, LICENSE);
await describe(computers, COMPUTERS);

let secret = env.POLAR_WEBHOOK_SECRET ?? "";
if (!testing) {
  const url = `${SITE}/api/polar`;
  const hook = await once(
    "the messages from Polar",
    "/v1/webhooks/endpoints",
    (one) => one.url === url,
    { url, format: "raw", api_version: "2026-10", events: EVENTS },
  );
  secret = hook?.secret || secret;
}

if (!go) {
  const { items } = await ask("GET", "/v1/products/?limit=100");
  const others = items.filter(
    ({ id, is_archived }) =>
      !is_archived && id !== license?.id && id !== computers?.id,
  );
  if (others.length) {
    console.log("\nOther products you have:");
    for (const { id, name } of others) console.log(`  ${name}  ${id}`);
    if (!license)
      console.log(
        `\nIf one of them is the license, write POLAR_LICENSE=its ID into ${FILE}, and it is used.`,
      );
  }
  console.log(
    missing.length
      ? "\nNothing was changed. To do all of this: npm run shop -- --go\n"
      : "\nEverything is there. To write it all down for the website: npm run shop -- --go\n",
  );
  process.exit(0);
}

const all = {
  POLAR_ACCESS_TOKEN: env.POLAR_ACCESS_TOKEN,
  POLAR_WEBHOOK_SECRET: secret,
  POLAR_API: API,
  POLAR_ORGANIZATION: organization.id,
  POLAR_SLUG: organization.slug,
  POLAR_LICENSE: license.id,
  POLAR_COMPUTERS: computers.id,
};
// Whatever else stands in that file stays as it is
let text = readFileSync(FILE, "utf8");
for (const [name, value] of Object.entries(all)) {
  const line = new RegExp(`^[ \\t]*${name}[ \\t]*=.*$`, "m");
  if (line.test(text)) text = text.replace(line, () => `${name}=${value}`);
  else text = `${text.replace(/\n*$/, "\n")}${name}=${value}\n`;
}
writeFileSync(FILE, text);

console.log(
  testing
    ? `
Done. To try it:
  npm run shop:dev
Then open the address it shows. Pay with the card 4242 4242 4242 4242.
The app takes the sandbox too, see "License keys" in its docs/guide.md.
The organization for that: ${organization.id}
`
    : `
Done. Two more steps:
1. Put it online:
     npx wrangler secret bulk ${FILE}
     npm run deploy
2. In the app, put this into "organization" in src/shared/shop.ts. From then on it needs a key:
     ${organization.id}
`,
);
