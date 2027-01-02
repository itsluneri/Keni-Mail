// npm run test:shop. A small Polar on this computer answers, nothing is bought anywhere.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { total } from "../src/components/prices.ts";
import { shop } from "./index.mjs";

const ORG = randomUUID();
const LICENSE = randomUUID();
const COMPUTERS = randomUUID();
const TOKEN = "made-up-token";
const SECRET = `whsec_${Buffer.from("made-up-secret").toString("base64")}`;
const SITE = "https://keni.app";

let env;
let server;
let calls;
let db;

/** What the real one does with the few things the shop asks for. */
function answer(method, url, body) {
  const { pathname: path, searchParams: q } = url;
  const list = (items) => [200, { items, pagination: { max_page: 1 } }];
  if (path === "/v1/checkouts/") {
    const id = randomUUID();
    db.checkouts[id] = { id, status: "open", organization_id: ORG, ...body };
    return [201, { id, url: `https://polar.sh/checkout/${id}` }];
  }
  if (path.startsWith("/v1/checkouts/")) {
    const found = db.checkouts[path.split("/")[3]];
    return found ? [200, found] : [404, {}];
  }
  if (path === "/v1/orders/")
    return list(
      Object.values(db.orders).filter(
        (one) =>
          (!q.get("checkout_id") || one.checkout_id === q.get("checkout_id")) &&
          (!q.get("product_id") || one.product_id === q.get("product_id")),
      ),
    );
  if (path.startsWith("/v1/orders/")) return [200, db.orders[path.split("/")[3]]];
  if (path === "/v1/benefit-grants/")
    return list(db.grants.filter((one) => one.customer_id === q.get("customer_id")));
  if (path === "/v1/customer-portal/license-keys/validate") {
    const key = Object.values(db.keys).find((one) => one.key === body.key);
    return key?.activations.some(({ id }) => id === body.activation_id)
      ? [200, { ...key, activations: undefined }]
      : [404, { error: "ResourceNotFound" }];
  }
  if (path.startsWith("/v1/license-keys/")) {
    const key = db.keys[path.split("/")[3]];
    if (method === "PATCH") Object.assign(key, body);
    return [200, key];
  }
  if (path === "/v1/customer-seats") {
    if (method === "GET")
      return [200, { seats: db.seats.filter((one) => one.order_id === q.get("order_id")) }];
    db.seats.push({ order_id: body.order_id, email: body.email, status: "claimed" });
    grant(db.orders[body.order_id], body.email);
    return [200, {}];
  }
  if (path === "/v1/customer-sessions/")
    return [201, { customer_portal_url: "https://polar.sh/keni/portal?token=x" }];
  return [500, { path }];
}

/** Hands out a key, like the benefit of the product does. */
function grant(order, email) {
  const id = randomUUID();
  const member = email ? { email } : null;
  db.keys[id] = {
    id,
    key: `KENI-${id.toUpperCase()}`,
    status: "granted",
    limit_activations: 2,
    customer_id: order.customer_id,
    member,
    activations: [],
  };
  db.grants.push({
    order_id: order.id,
    customer_id: order.customer_id,
    member,
    properties: { license_key_id: id },
  });
  return db.keys[id];
}

/** Somebody pays. */
function pay(checkout, product, at = Date.now()) {
  checkout.status = "succeeded";
  const order = {
    id: randomUUID(),
    checkout_id: checkout.id,
    created_at: new Date(at).toISOString(),
    status: "paid",
    product_id: product,
    customer_id: checkout.customer_id ?? randomUUID(),
    customer: { email: "Leni@keni.test" },
    metadata: checkout.metadata,
  };
  db.orders[order.id] = order;
  if (product === LICENSE && !checkout.seats) grant(order);
  return order;
}

const call = async (method, path, body, headers = {}) => {
  const response = await shop(
    new Request(`${SITE}${path}`, {
      method,
      headers: { ...(body && { "content-type": "application/json" }), ...headers },
      body: body && (typeof body === "string" ? body : JSON.stringify(body)),
      redirect: "manual",
    }),
    env,
  );
  return {
    status: response.status,
    to: response.headers.get("location"),
    data: await response.json().catch(() => null),
  };
};
const last = () => Object.values(db.checkouts).at(-1);
const tell = (type, data, { secret = SECRET, at = Date.now(), old = false } = {}) => {
  const body = JSON.stringify({ type, data });
  const time = String(Math.floor(at / 1000));
  const key = old ? secret : Buffer.from(secret.slice(6), "base64");
  const sign = createHmac("sha256", key).update(`m1.${time}.${body}`).digest("base64");
  return call("POST", "/api/polar", body, {
    "webhook-id": "m1",
    "webhook-timestamp": time,
    "webhook-signature": `v1,${sign}`,
  });
};

before(async () => {
  server = createServer((request, response) => {
    let text = "";
    request.on("data", (part) => (text += part));
    request.on("end", () => {
      const url = new URL(request.url, "http://polar.test");
      const body = text ? JSON.parse(text) : undefined;
      calls.push([request.method, url.pathname, request.headers.authorization]);
      const [status, data] = answer(request.method, url, body);
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(data));
    });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
});
after(() => server.close());
beforeEach(() => {
  calls = [];
  db = { checkouts: {}, orders: {}, grants: [], keys: {}, seats: [] };
  env = {
    SITE,
    POLAR_API: `http://127.0.0.1:${server.address().port}`,
    POLAR_ACCESS_TOKEN: TOKEN,
    POLAR_WEBHOOK_SECRET: SECRET,
    POLAR_ORGANIZATION: ORG,
    POLAR_LICENSE: LICENSE,
    POLAR_COMPUTERS: COMPUTERS,
    POLAR_SLUG: "keni",
  };
});

test("the shop works out the price itself", async () => {
  const { status, data } = await call("POST", "/api/checkout", {
    people: 1,
    computers: 3,
    price: 1,
  });
  assert.equal(status, 200);
  assert.match(data.url, /^https:\/\/polar\.sh\/checkout\//);
  const { prices, metadata, success_url, seats } = last();
  assert.deepEqual(prices[LICENSE], [
    { amount_type: "fixed", price_amount: total(1, 3), price_currency: "usd" },
  ]);
  assert.deepEqual(metadata, { kind: "license", people: 1, computers: 3 });
  assert.equal(success_url, "https://keni.app/thanks?order={CHECKOUT_ID}");
  assert.equal(seats, undefined);
  assert.equal(calls[0][2], `Bearer ${TOKEN}`);
});

test("numbers that make no sense, other sites and a closed shop get nothing", async () => {
  for (const body of [
    { people: 0, computers: 2 },
    { people: 1, computers: 1 },
    { people: 1.5, computers: 2 },
    { people: "1", computers: 2 },
    { people: 1000, computers: 2 },
    "not json",
  ])
    assert.equal((await call("POST", "/api/checkout", body)).status, 400);
  const other = { origin: "https://evil.example" };
  const fine = { people: 1, computers: 2 };
  assert.equal((await call("POST", "/api/checkout", fine, other)).status, 403);
  assert.equal((await call("GET", "/api/checkout")).status, 404);
  env.LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await call("POST", "/api/checkout", fine)).status, 429);
  delete env.LIMIT;
  delete env.POLAR_ACCESS_TOKEN;
  assert.deepEqual((await call("POST", "/api/checkout", fine)).data, {
    error: "closed",
  });
  assert.equal(calls.length, 0);
});

test("after paying the key is there, with as many computers as were paid for", async () => {
  await call("POST", "/api/checkout", { people: 1, computers: 4 });
  const { id } = last();
  const look = () => call("GET", `/api/order?id=${id}`);
  assert.deepEqual((await look()).data, { state: "waiting" });
  const order = pay(last(), LICENSE);
  const { data } = await look();
  const [key] = Object.values(db.keys);
  assert.deepEqual(data, { state: "ready", key: key.key, computers: 4, people: 1 });
  assert.equal(key.limit_activations, 4);
  // Later it only comes by email
  order.created_at = new Date(Date.now() - 2 * 3_600_000).toISOString();
  assert.deepEqual((await look()).data, { state: "old" });
  assert.equal((await call("GET", `/api/order?id=${randomUUID()}`)).status, 404);
  assert.equal((await call("GET", "/api/order?id=../../orders")).status, 400);
});

test("somebody who used a payment link from Polar sees the key too", async () => {
  // Such a checkout isn't made here, so it says nothing about what was bought
  const id = randomUUID();
  db.checkouts[id] = { id, status: "open", organization_id: ORG, metadata: {} };
  const order = pay(db.checkouts[id], LICENSE);
  const { data } = await call("GET", `/api/order?id=${id}`);
  const [key] = Object.values(db.keys);
  assert.deepEqual(data, { state: "ready", key: key.key, computers: 2, people: 1 });
  assert.equal((await tell("order.paid", { id: order.id })).status, 202);
  assert.equal(key.limit_activations, 2);
  // Another product isn't a license just because it says nothing
  const other = randomUUID();
  db.checkouts[other] = { id: other, status: "open", organization_id: ORG, metadata: {} };
  pay(db.checkouts[other], COMPUTERS);
  assert.deepEqual((await call("GET", `/api/order?id=${other}`)).data, { state: "waiting" });
});

test("each of several people gets a key, and the buyer the first one", async () => {
  await call("POST", "/api/checkout", { people: 3, computers: 3 });
  const { prices, seats, id } = last();
  assert.equal(seats, 3);
  assert.equal(prices[LICENSE][0].price_amount, total(3, 3));
  assert.deepEqual(prices[LICENSE][1].seat_tiers.tiers, [
    { min_seats: 3, max_seats: 3, price_per_seat: 0 },
  ]);
  const order = pay(last(), LICENSE);
  const { data } = await call("GET", `/api/order?id=${id}`);
  assert.equal(data.state, "ready");
  assert.equal(data.people, 3);
  assert.match(data.invite, /portal/);
  assert.equal(db.seats.length, 1);
  // The message from Polar comes too, and changes nothing
  assert.equal((await tell("order.paid", { id: order.id })).status, 202);
  assert.equal(db.seats.length, 1);
  // A friend takes the second seat
  const friend = grant(order, "nora@keni.test");
  await tell("benefit_grant.created", {
    order_id: order.id,
    properties: { license_key_id: friend.id },
  });
  assert.equal(friend.limit_activations, 3);
  const again = await call("GET", `/api/order?id=${id}`);
  assert.equal(again.data.key, data.key, "never the key of the friend");
});

test("more computers for a key, also twice, and back again after a refund", async () => {
  await call("POST", "/api/checkout", { people: 1, computers: 2 });
  pay(last(), LICENSE);
  const [key] = Object.values(db.keys);
  key.activations = [{ id: randomUUID() }, { id: randomUUID() }];
  const mine = { key: key.key, activation_id: key.activations[0].id };
  assert.deepEqual((await call("POST", "/api/devices", mine)).data, {
    used: 2,
    limit: 2,
  });

  assert.equal((await call("POST", "/api/computers", { ...mine, count: 1 })).status, 200);
  assert.equal(last().prices[COMPUTERS][0].price_amount, 499);
  assert.equal(last().customer_id, key.customer_id);
  const first = pay(last(), COMPUTERS);
  const { id } = last();
  assert.deepEqual((await call("GET", `/api/order?id=${id}`)).data, {
    state: "added",
    computers: 3,
  });
  await tell("order.paid", { id: first.id });
  assert.equal(key.limit_activations, 3, "the same order twice adds nothing");

  await call("POST", "/api/computers", { ...mine, count: 2 });
  const second = pay(last(), COMPUTERS);
  await tell("order.paid", { id: second.id });
  assert.equal(key.limit_activations, 5);

  first.status = "refunded";
  await tell("order.refunded", { id: first.id });
  assert.equal(key.limit_activations, 4);

  const wrong = { ...mine, activation_id: randomUUID() };
  assert.equal((await call("POST", "/api/devices", wrong)).status, 404);
  assert.equal((await call("POST", "/api/computers", { ...wrong, count: 1 })).status, 404);
});

test("only Polar can say that something was paid", async () => {
  const forged = `whsec_${Buffer.from("something else").toString("base64")}`;
  assert.equal((await tell("order.paid", { id: "x" }, { secret: forged })).status, 403);
  const late = Date.now() - 10 * 60_000;
  assert.equal((await tell("order.paid", { id: "x" }, { at: late })).status, 403);
  assert.equal((await call("POST", "/api/polar", {})).status, 403);
  assert.equal(calls.length, 0);
  // Secrets from before September 2026 are used in another way
  assert.equal((await tell("customer.created", {}, { old: true })).status, 202);
  delete env.POLAR_WEBHOOK_SECRET;
  assert.equal((await tell("customer.created", {})).status, 403);
});

test("receipts and keys are on Polar's page", async () => {
  assert.equal((await call("GET", "/api/portal")).to, "https://polar.sh/keni/portal");
  // While nothing is sold none of it is set, and somebody who has bought before still needs the page
  env = { SITE };
  assert.equal((await call("GET", "/api/portal")).to, "https://polar.sh/keni/portal");
});
