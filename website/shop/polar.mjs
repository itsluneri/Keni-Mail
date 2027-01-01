// Talks to Polar, who takes the payments and hands out the license keys. Everything here needs the
// access token, so it only ever runs in the worker, never in the app or in somebody's browser.

export class ShopError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const polar = (env) => {
  const base = env.POLAR_API || "https://api.polar.sh";

  async function ask(method, path, body, token = true) {
    const answer = await fetch(`${base}${path}`, {
      method,
      headers: {
        accept: "application/json",
        "Polar-Version": "2026-10",
        ...(body && { "content-type": "application/json" }),
        ...(token && { authorization: `Bearer ${env.POLAR_ACCESS_TOKEN}` }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(9000),
    });
    const data = await answer.json().catch(() => null);
    return { ok: answer.ok, status: answer.status, data };
  }

  /** Whatever isn't fine is an error. What Polar says about it only goes into the log. */
  async function must(method, path, body) {
    const { ok, status, data } = await ask(method, path, body);
    if (ok) return data;
    console.error(
      `Polar: ${method} ${path.split("?")[0]} ${status}`,
      JSON.stringify(data)?.slice(0, 500),
    );
    throw new ShopError(status === 404 ? 404 : 502, "Polar said no");
  }

  /** All pages of a list. */
  async function all(path) {
    const items = [];
    for (let page = 1; page <= 20; page++) {
      const { items: some, pagination } = await must(
        "GET",
        `${path}&limit=100&page=${page}`,
      );
      items.push(...some);
      if (page >= (pagination?.max_page ?? 1)) break;
    }
    return items;
  }

  return { ask, must, all };
};

const bytes = (text) => new TextEncoder().encode(text);
const unpack = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Whether a message really comes from Polar, and not much longer than five minutes ago. */
export async function isFromPolar(headers, body, secret, now = Date.now()) {
  const id = headers.get("webhook-id");
  const time = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!secret || !id || !time || !signatures) return false;
  if (!(Math.abs(now / 1000 - Number(time)) <= 300)) return false;

  // Newer secrets are base64 behind "whsec_", older ones are used as they are
  const keys = [bytes(secret)];
  try {
    keys.unshift(unpack(secret.replace(/^whsec_/, "")));
  } catch {
    // Not base64, so it is an old one
  }
  for (const raw of keys) {
    const key = await crypto.subtle.importKey(
      "raw",
      raw,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    for (const one of signatures.split(" ")) {
      const [version, signature] = one.split(",");
      if (version !== "v1" || !signature) continue;
      try {
        const good = await crypto.subtle.verify(
          "HMAC",
          key,
          unpack(signature),
          bytes(`${id}.${time}.${body}`),
        );
        if (good) return true;
      } catch {
        // Not a signature at all
      }
    }
  }
  return false;
}
