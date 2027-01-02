// The newest version of the app, for the download page. The installers are in a public repo on GitHub,
// where the app looks for its updates too (.github/workflows/release.yml in the app). As soon as a new
// version is there, the page has it a few minutes later.
const REPO = "itsluneri/Keni-Mail-Downloads";
const LATEST = `https://api.github.com/repos/${REPO}/releases/latest`;
const FILES = `https://github.com/${REPO}/releases/download/`;
// The same without the limit that GitHub has for its API. The app reads these for its updates.
const LISTS = `https://github.com/${REPO}/releases/latest/download/`;

// The app for Android. Its version and its file are in a release of their own, which phones read for their updates.
const PHONE = `${FILES}phone/`;

const KINDS = {
  "mac-apple": /arm64\.dmg$/i,
  "mac-intel": /(x64|intel)\.dmg$/i,
  windows: /\.exe$/i,
  linux: /\.AppImage$/i,
};

const FRESH = 5 * 60_000;
let known = { at: 0, found: undefined };
/** Only for the tests */
export const forget = () => (known = { at: 0, found: undefined });

const ask = (url, accept) =>
  fetch(url, {
    headers: { accept, "user-agent": "download-page" },
    signal: AbortSignal.timeout(8000),
    // Cloudflare keeps the answer for a while, so not every visitor asks GitHub
    cf: { cacheTtl: 300, cacheEverything: true },
  });

const sort = (version, day, assets) => ({
  version,
  day,
  files: Object.entries(KINDS).flatMap(([id, fits]) => {
    const file = assets.find(
      ({ name, url }) => fits.test(name) && url.startsWith(FILES),
    );
    return file ? [{ id, size: file.size, url: file.url }] : [];
  }),
});

async function fromApi() {
  const answer = await ask(LATEST, "application/vnd.github+json");
  // There is no version yet
  if (answer.status === 404) return sort("", "", []);
  if (!answer.ok) throw new Error(`Releases: ${answer.status}`);
  const { tag_name, published_at, assets } = await answer.json();
  return sort(
    tag_name.replace(/^v/, ""),
    published_at,
    assets.map(({ name, size, browser_download_url: url }) => ({
      name,
      size,
      url,
    })),
  );
}

async function fromLists() {
  const lists = await Promise.all(
    ["latest.yml", "latest-mac.yml", "latest-linux.yml"].map(async (name) => {
      const answer = await ask(LISTS + name, "text/plain");
      return answer.ok ? answer.text() : "";
    }),
  );
  const first = lists.find(Boolean);
  if (!first) throw new Error("Releases: no lists");
  const value = (name) =>
    new RegExp(`^${name}: *'?([^'\\r\\n]+)`, "m").exec(first)?.[1] ?? "";
  const version = value("version");
  const files = lists
    .join("\n")
    .matchAll(
      /- url: *'?([\w .-]+?)'?\r?\n(?: +sha512:.*\r?\n)? +size: *(\d+)/g,
    );
  return sort(
    version,
    value("releaseDate"),
    Array.from(files, ([, name, size]) => ({
      name,
      size: Number(size),
      url: `${FILES}v${version}/${encodeURIComponent(name)}`,
    })),
  );
}

async function phone() {
  const answer = await ask(`${PHONE}phone.json`, "application/json");
  if (!answer.ok) return [];
  const { version, file, size } = await answer.json();
  // Only a plain name, so it can't lead anywhere else
  if (!/^[\w.-]+\.apk$/.test(file) || !/^[\d.]+$/.test(version)) return [];
  return [{ id: "android", size: Number(size), version, url: PHONE + file }];
}

async function latest() {
  if (known.found && Date.now() - known.at < FRESH) return known.found;
  try {
    const [found, mobile] = await Promise.all([
      fromApi().catch(fromLists),
      // Without it the computers still get theirs
      phone().catch(() => []),
    ]);
    found.files.push(...mobile);
    known = { at: Date.now(), found };
  } catch (error) {
    console.error(error);
    // Better the version from before than none
    if (!known.found) throw error;
  }
  return known.found;
}

export async function downloads() {
  const { version, day, files } = await latest();
  return Response.json(
    {
      version,
      day,
      files: files.map(({ id, size, version }) => ({ id, size, version })),
    },
    {
      headers: {
        "cache-control": "public, max-age=300",
        "x-content-type-options": "nosniff",
      },
    },
  );
}

/** Starts the download of one file. If it isn't there, the page says what is. */
export async function download(id, origin) {
  const found = await latest().catch(() => undefined);
  const file = found?.files.find((one) => one.id === id);
  return new Response(null, {
    status: 302,
    headers: {
      location: file?.url ?? `${origin}/download`,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
}
