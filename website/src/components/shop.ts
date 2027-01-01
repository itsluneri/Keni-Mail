// The part of this site that talks to Polar, see shop/index.mjs. While the site is only being worked
// on it runs next to it: npm run shop:dev
const SHOP = process.env.NEXT_PUBLIC_SHOP ?? "/api";

export async function askShop<T>(
  path: string,
  body?: object,
): Promise<{ ok: boolean; status: number; data?: T }> {
  try {
    const answer = await fetch(`${SHOP}/${path}`, {
      method: body ? "POST" : "GET",
      headers: body && { "content-type": "application/json" },
      body: body && JSON.stringify(body),
      cache: "no-store",
    });
    return {
      ok: answer.ok,
      status: answer.status,
      data: (await answer.json()) as T,
    };
  } catch {
    return { ok: false, status: 0 };
  }
}
