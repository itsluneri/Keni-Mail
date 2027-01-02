// The shop behind keni.app/api. The website and the app ask it, and it asks Polar.
//
//   POST /api/checkout   what somebody has picked on the price list  -> the address of the checkout
//   POST /api/computers  more computers for a key, from the app      -> the address of the checkout
//   GET  /api/order      after paying: the new key, for one hour
//   POST /api/devices    how many computers use a key, for the app
//   GET  /api/portal     receipts and keys, on Polar's own page
//   GET  /api/downloads  the newest version and its files, for the download page
//   GET  /api/download/… one of these files
//   POST /api/polar      Polar says that something was paid, handed out or refunded
//
// Nothing is stored here. What somebody has paid for stands in the order at Polar, and everything
// is worked out from that, so it doesn't matter if something arrives twice or in the wrong order.
import {
  computersPrice,
  INCLUDED,
  MAX,
  total,
} from "../src/components/prices.ts";
import { download, downloads } from "./downloads.mjs";
import { isFromPolar, polar, ShopError } from "./polar.mjs";

const HOUR = 3_600_000;
// Our name at Polar. It isn't secret, and the page with somebody's orders has to work even while
// nothing is sold.
const SLUG = "keni";
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const say = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    },
  });

const whole = (value, min, max) => {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new ShopError(400, "That number doesn't work");
  return value;
};

async function read(request) {
  const text = await request.text();
  if (text.length > 4000) throw new ShopError(413, "Too long");
  try {
    const data = JSON.parse(text);
    if (data && typeof data === "object") return data;
  } catch {
    // Below
  }
  throw new ShopError(400, "Not JSON");
}

const isOpen = (env) =>
  !!(
    env.POLAR_ACCESS_TOKEN &&
    env.POLAR_ORGANIZATION &&
    env.POLAR_LICENSE &&
    env.POLAR_COMPUTERS
  );

const fixed = (cents) => ({
  amount_type: "fixed",
  price_amount: cents,
  price_currency: "usd",
});

/** The price is always worked out here again, whatever the page has said. */
async function checkout(env, request, { product, prices, ...rest }) {
  const { origin } = new URL(env.SITE || request.url);
  const ip = request.headers.get("cf-connecting-ip");
  const { url } = await polar(env).must("POST", "/v1/checkouts/", {
    products: [product],
    prices: { [product]: prices },
    success_url: `${origin}/thanks?order={CHECKOUT_ID}`,
    return_url: `${origin}/#pricing`,
    ...(ip && { customer_ip_address: ip }),
    ...rest,
  });
  // Light, like the page somebody comes from
  const light = new URL(url);
  light.searchParams.set("theme", "light");
  return say({ url: light.href });
}

async function buy(env, request) {
  const asked = await read(request);
  const people = whole(asked.people, 1, MAX);
  const computers = whole(asked.computers, INCLUDED, MAX);
  const price = fixed(total(people, computers));
  return checkout(env, request, {
    product: env.POLAR_LICENSE,
    // Several people get a seat each. A seat is how each of them gets a key of their own. The price
    // for all of them is the fixed one, with its discount, so the seats themselves cost nothing.
    prices:
      people === 1
        ? [price]
        : [
            price,
            {
              amount_type: "seat_based",
              price_currency: "usd",
              seat_tiers: {
                tiers: [
                  { min_seats: people, max_seats: people, price_per_seat: 0 },
                ],
              },
            },
          ],
    ...(people > 1 && { seats: people, min_seats: people, max_seats: people }),
    metadata: { kind: "license", people, computers },
  });
}

/** Finds a key, but only for whoever really uses it on a computer. */
async function licenseOf(env, { key, activation_id }) {
  if (typeof key !== "string" || key.length < 8 || key.length > 200)
    throw new ShopError(400, "Not a key");
  if (!ID.test(activation_id)) throw new ShopError(400, "Not an activation");
  const { ask, must } = polar(env);
  const { ok, data } = await ask(
    "POST",
    "/v1/customer-portal/license-keys/validate",
    { key, activation_id, organization_id: env.POLAR_ORGANIZATION },
    false,
  );
  if (!ok || data?.status !== "granted" || !ID.test(data.id))
    throw new ShopError(404, "No such key");
  return must("GET", `/v1/license-keys/${data.id}`);
}

async function devices(env, request) {
  const { activations, limit_activations } = await licenseOf(
    env,
    await read(request),
  );
  return say({ used: activations.length, limit: limit_activations });
}

/** The orders that added computers to a key and weren't given back. */
async function extras(env, license) {
  const orders = await polar(env).all(
    `/v1/orders/?product_id=${env.POLAR_COMPUTERS}&metadata[license_key_id]=${license}`,
  );
  return orders.filter(
    ({ metadata, status, product_id }) =>
      product_id === env.POLAR_COMPUTERS &&
      metadata.license_key_id === license &&
      (status === "paid" || status === "partially_refunded"),
  );
}
const added = (orders) =>
  orders.reduce((sum, { metadata }) => sum + Number(metadata.count), 0);

async function moreComputers(env, request) {
  const asked = await read(request);
  const count = whole(asked.count, 1, 20);
  const license = await licenseOf(env, asked);
  const now = license.limit_activations ?? 0;
  if (now < 1 || now + count > MAX)
    throw new ShopError(400, "This key can't have more");
  const base = now - added(await extras(env, license.id));
  return checkout(env, request, {
    product: env.POLAR_COMPUTERS,
    prices: [fixed(computersPrice(now + count) - computersPrice(now))],
    customer_id: license.customer_id,
    metadata: { kind: "computers", license_key_id: license.id, count, base },
  });
}

/** Lets a key be used on as many computers as were paid for. */
async function allow(env, license, computers) {
  const { must } = polar(env);
  const path = `/v1/license-keys/${license}`;
  const key = await must("GET", path);
  if (key.limit_activations === computers) return key;
  return must("PATCH", path, { limit_activations: computers });
}

const limitFor = async (env, license, base) =>
  allow(env, license, base + added(await extras(env, license)));

/** The keys an order has brought so far. Each person has one of their own. */
async function keysOf(env, order) {
  const grants = await polar(env).all(
    `/v1/benefit-grants/?customer_id=${order.customer_id}&is_granted=true`,
  );
  return grants.filter(
    ({ order_id, properties }) =>
      order_id === order.id && properties?.license_key_id,
  );
}

/** Whoever buys for several people gets the first seat right away. The others are invited by the
    buyer, on Polar's page. */
async function seatBuyer(env, order) {
  if (!(about(env, order).people > 1)) return;
  const { ask, must } = polar(env);
  const { seats } = await must(
    "GET",
    `/v1/customer-seats?order_id=${order.id}`,
  );
  const mine = order.customer.email.toLowerCase();
  if (
    seats.some(
      ({ email, customer_email, member, status }) =>
        status !== "revoked" &&
        [email, customer_email, member?.email].some(
          (one) => one?.toLowerCase() === mine,
        ),
    )
  )
    return;
  const { ok, status, data } = await ask("POST", "/v1/customer-seats", {
    order_id: order.id,
    email: order.customer.email,
    immediate_claim: true,
  });
  // The page after paying and the message from Polar can both come here at the same time
  if (!ok && status !== 400 && status !== 409) {
    console.error("Polar: seat", status, JSON.stringify(data)?.slice(0, 300));
    throw new ShopError(502, "The seat didn't work");
  }
}

/** What an order is about. Our own checkout writes that into it. One that came from a payment link at
    Polar doesn't say anything, and is a license like everybody gets. */
const about = (env, { metadata = {}, product_id, seats }) =>
  metadata.kind || product_id !== env.POLAR_LICENSE
    ? metadata
    : { kind: "license", people: seats ?? 1, computers: INCLUDED };

/** Makes sure that somebody has everything an order is about. It can run as often as it wants. */
async function settle(env, order) {
  const { kind, computers, license_key_id, base } = about(env, order);
  if (kind === "computers" && ID.test(license_key_id))
    return [await limitFor(env, license_key_id, Number(base))];
  if (kind !== "license") return [];
  if (order.status !== "refunded") await seatBuyer(env, order);
  const grants = await keysOf(env, order);
  return Promise.all(
    grants.map(({ properties }) =>
      limitFor(env, properties.license_key_id, Number(computers)),
    ),
  );
}

/** After paying, for the page that says thanks. The ID of a checkout can't be guessed, only the
    buyer has it, and after an hour the key only comes by email. */
async function order(env, request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!ID.test(id)) throw new ShopError(400, "Not an order");
  const { must } = polar(env);
  const { status, organization_id } = await must("GET", `/v1/checkouts/${id}`);
  if (organization_id !== env.POLAR_ORGANIZATION)
    throw new ShopError(404, "No such order");
  if (status === "failed" || status === "expired")
    return say({ state: "failed" });
  if (status !== "succeeded") return say({ state: "waiting" });
  const { items } = await must("GET", `/v1/orders/?checkout_id=${id}&limit=1`);
  const [found] = items;
  if (!found || found.checkout_id !== id) return say({ state: "waiting" });
  if (Date.now() - Date.parse(found.created_at) > HOUR)
    return say({ state: "old" });
  if (found.status === "refunded") return say({ state: "old" });

  const { kind, people } = about(env, found);
  const keys = await settle(env, found);
  if (kind === "computers")
    return say({ state: "added", computers: keys[0].limit_activations });
  const mine = found.customer.email.toLowerCase();
  const own =
    keys.find(({ member }) => member?.email?.toLowerCase() === mine) ??
    (people > 1 ? undefined : keys[0]);
  if (!own) return say({ state: "waiting" });
  const invites =
    people > 1 &&
    (await must("POST", "/v1/customer-sessions/", {
      customer_id: found.customer_id,
    }));
  return say({
    state: "ready",
    key: own.key,
    computers: own.limit_activations,
    people,
    ...(invites && { invite: invites.customer_portal_url }),
  });
}

/** Polar tells what has happened. If something goes wrong here it gets an error, and tries again. */
async function hear(env, request) {
  const body = await request.text();
  if (!(await isFromPolar(request.headers, body, env.POLAR_WEBHOOK_SECRET)))
    throw new ShopError(403, "Not from Polar");
  const { type, data } = JSON.parse(body);
  const { must } = polar(env);
  if (type === "order.paid" || type === "order.refunded")
    await settle(env, await must("GET", `/v1/orders/${data.id}`));
  // Somebody has taken their seat, or the key was only made after the payment
  if (type === "benefit_grant.created" && data.order_id) {
    const license = data.properties?.license_key_id;
    const paid = await must("GET", `/v1/orders/${data.order_id}`);
    const { kind, computers } = about(env, paid);
    if (license && kind === "license")
      await limitFor(env, license, Number(computers));
  }
  return new Response(null, { status: 202 });
}

const ROUTES = {
  "POST /api/checkout": buy,
  "POST /api/computers": moreComputers,
  "POST /api/devices": devices,
  "GET /api/order": order,
};

export async function shop(request, env) {
  const { pathname, origin } = new URL(request.url);
  const route = `${request.method} ${pathname}`;
  try {
    if (route === "GET /api/portal") {
      const site = env.POLAR_API?.includes("sandbox")
        ? "https://sandbox.polar.sh"
        : "https://polar.sh";
      return Response.redirect(`${site}/${env.POLAR_SLUG || SLUG}/portal`, 302);
    }
    if (route === "POST /api/polar") return await hear(env, request);
    if (route === "GET /api/downloads") return await downloads();
    if (route.startsWith("GET /api/download/"))
      return await download(pathname.slice("/api/download/".length), origin);
    const does = ROUTES[route];
    if (!does) return say({ error: "Nothing here" }, 404);
    if (!isOpen(env)) return say({ error: "closed" }, 503);
    // Pages of others can't start a checkout in our name. The app sends no origin at all.
    const from = request.headers.get("origin");
    if (from && from !== (env.SITE || origin))
      return say({ error: "Not from here" }, 403);
    const who = request.headers.get("cf-connecting-ip") ?? "";
    if (env.LIMIT && !(await env.LIMIT.limit({ key: who })).success)
      return say({ error: "Too often" }, 429);
    return await does(env, request);
  } catch (error) {
    if (error instanceof ShopError)
      return say({ error: error.message }, error.status);
    console.error(error);
    return say({ error: "Something went wrong" }, 502);
  }
}
