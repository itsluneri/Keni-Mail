import { shop } from "./shop/index.mjs";

// Everything below /api/ is the shop, see shop/index.mjs. The rest of this is for the video:
// Safari and iPhones ask for a video piece by piece and don't play it otherwise. Cloudflare only
// sends its files in one go, so this cuts out the piece. The worker runs for these two only, see
// wrangler.jsonc.
const worker = {
  async fetch(request, env) {
    if (new URL(request.url).pathname.startsWith("/api/"))
      return shop(request, env);

    const file = await env.ASSETS.fetch(request);
    if (file.status !== 200) return file;

    const headers = new Headers(file.headers);
    headers.set("Accept-Ranges", "bytes");
    // A new video gets a new name, so browsers can keep this one
    headers.set("Cache-Control", "public, max-age=31536000, immutable");

    const [, first, last] =
      (request.method === "GET" &&
        request.headers.get("Range")?.match(/^bytes=(\d*)-(\d*)$/)) ||
      [];
    if (!first && !last) return new Response(file.body, { headers });

    const bytes = await file.arrayBuffer();
    const size = bytes.byteLength;
    // "-500" means the last 500 bytes
    const start = first ? Number(first) : Math.max(0, size - last);
    const end = first && last ? Math.min(last, size - 1) : size - 1;
    if (start > end) {
      headers.set("Content-Range", `bytes */${size}`);
      headers.delete("Content-Length");
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    const piece = new Uint8Array(bytes, start, end - start + 1);
    headers.set("Content-Length", String(piece.length));
    return new Response(piece, { status: 206, headers });
  },
};

export default worker;
