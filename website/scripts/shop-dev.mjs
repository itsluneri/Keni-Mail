// The whole site with a working shop, only on this computer: npm run shop:dev
// It shows the pages of the last build (out/) and uses Polar's sandbox, see scripts/polar.mjs.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { shop } from "../shop/index.mjs";

const FILE = process.argv[2] ?? ".env.test";
const PORT = 8787;
const SITE = `http://localhost:${PORT}`;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".txt": "text/plain; charset=utf-8",
};

if (!existsSync(join("out", "index.html"))) {
  console.error("Build the site first: npm run build");
  process.exit(1);
}
const env = Object.fromEntries(
  (existsSync(FILE) ? readFileSync(FILE, "utf8") : "")
    .split(/\r?\n/)
    .filter((line) => line.includes("="))
    .map((line) => [
      line.slice(0, line.indexOf("=")).trim(),
      line.slice(line.indexOf("=") + 1).trim(),
    ]),
);
env.SITE = SITE;

const isFile = (path) => existsSync(path) && statSync(path).isFile();
function page(pathname) {
  const path = normalize(join("out", decodeURIComponent(pathname)));
  if (path !== "out" && !path.startsWith(`out${sep}`)) return undefined;
  return [path, `${path}.html`, join(path, "index.html")].find(isFile);
}

createServer(async (request, response) => {
  const url = new URL(request.url, SITE);
  if (url.pathname.startsWith("/api/")) {
    const parts = [];
    for await (const part of request) parts.push(part);
    const answer = await shop(
      new Request(url, {
        method: request.method,
        headers: request.headers,
        body: parts.length ? Buffer.concat(parts) : undefined,
      }),
      env,
    );
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    return response.end(Buffer.from(await answer.arrayBuffer()));
  }
  const file = page(url.pathname);
  const shown = file ?? join("out", "404.html");
  response.writeHead(file ? 200 : 404, {
    "content-type": TYPES[extname(shown)] ?? "application/octet-stream",
  });
  response.end(readFileSync(shown));
}).listen(PORT, "127.0.0.1", () => {
  console.log(`\nThe site with its shop: ${SITE}`);
  if (!env.POLAR_LICENSE)
    console.log("It is closed until Polar is set up: npm run shop -- --test");
});
