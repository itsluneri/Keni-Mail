import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { forget } from "./downloads.mjs";
import { shop } from "./index.mjs";

const AT =
  "https://github.com/itsluneri/Keni-Mail-Downloads/releases/download/v1.2.0/";
const real = globalThis.fetch;
let answers;
let asked;

beforeEach(() => {
  forget();
  asked = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    const answer = answers(String(url));
    return typeof answer === "number"
      ? new Response("", { status: answer })
      : typeof answer === "string"
        ? new Response(answer)
        : Response.json(answer);
  };
});
afterEach(() => (globalThis.fetch = real));

const get = (path) =>
  shop(new Request(`https://keni.app/api/${path}`), {
    SITE: "https://keni.app",
  });
const asset = (name, url = AT + name) => ({
  name,
  size: 1000,
  browser_download_url: url,
});
const release = {
  tag_name: "v1.2.0",
  published_at: "2027-01-04T10:00:00Z",
  assets: [
    asset("Keni-Mail-1.2.0-arm64.dmg.blockmap"),
    asset("Keni-Mail-1.2.0-arm64.dmg"),
    asset("Keni-Mail-1.2.0-x64.dmg"),
    asset("Keni-Mail-1.2.0-x64.exe"),
    asset("latest.yml"),
  ],
};

test("the page gets the newest files, and GitHub is only asked once", async () => {
  answers = () => release;
  const answer = await get("downloads");
  assert.equal(answer.status, 200);
  const text = await answer.text();
  assert.deepEqual(JSON.parse(text), {
    version: "1.2.0",
    day: "2027-01-04T10:00:00Z",
    files: ["mac-apple", "mac-intel", "windows"].map((id) => ({
      id,
      size: 1000,
    })),
  });
  // The page doesn't say where they come from
  assert.ok(!/github/i.test(text));
  await get("downloads");
  // Once for the computers, once for the phone
  assert.equal(asked.length, 2);
});

test("a file is handed out, and a missing one leads to the page", async () => {
  answers = () => release;
  const to = async (id) =>
    (await get(`download/${id}`)).headers.get("location");
  assert.equal(await to("windows"), `${AT}Keni-Mail-1.2.0-x64.exe`);
  assert.equal(await to("mac-apple"), `${AT}Keni-Mail-1.2.0-arm64.dmg`);
  for (const odd of ["linux", "toString", "..%2Fx", ""])
    assert.equal(await to(odd), "https://keni.app/download");
});

test("before the first version there is nothing, and that is no error", async () => {
  answers = () => 404;
  const answer = await get("downloads");
  assert.equal(answer.status, 200);
  assert.deepEqual(await answer.json(), { version: "", day: "", files: [] });
});

test("files from somewhere else are never offered", async () => {
  answers = () => ({
    ...release,
    assets: [asset("Keni-Mail-1.2.0-x64.exe", "https://evil.example/x.exe")],
  });
  assert.deepEqual((await (await get("downloads")).json()).files, []);
});

test("if GitHub has had enough questions, the lists for the updates help", async () => {
  answers = (url) =>
    url.includes("api.github.com")
      ? 403
      : url.endsWith("latest.yml")
        ? "version: 1.2.0\nfiles:\n  - url: Keni-Mail-1.2.0-x64.exe\n    sha512: abc==\n    size: 2222\npath: Keni-Mail-1.2.0-x64.exe\nreleaseDate: '2027-01-04T10:00:00.000Z'\n"
        : url.endsWith("latest-mac.yml")
          ? "version: 1.2.0\nfiles:\n  - url: Keni-Mail-1.2.0-arm64.dmg\n    sha512: abc==\n    size: 3333\n  - url: Keni-Mail-1.2.0-x64.dmg\n    sha512: abc==\n    size: 4444\n"
          : 404;
  const found = await (await get("downloads")).json();
  assert.equal(found.version, "1.2.0");
  assert.deepEqual(
    found.files.map(({ id, size }) => [id, size]),
    [
      ["mac-apple", 3333],
      ["mac-intel", 4444],
      ["windows", 2222],
    ],
  );
  const answer = await get("download/mac-intel");
  assert.equal(answer.headers.get("location"), `${AT}Keni-Mail-1.2.0-x64.dmg`);
});

test("when nothing answers, the page hears that", async () => {
  answers = () => 500;
  assert.equal((await get("downloads")).status, 502);
  assert.equal(
    (await get("download/windows")).headers.get("location"),
    "https://keni.app/download",
  );
});

test("the phone app comes along, and only with a plain name", async () => {
  const news = {
    version: "0.1.5",
    code: 11,
    file: "Keni-Mail-0.1.5.apk",
    size: 99,
  };
  answers = (url) => (url.endsWith("phone.json") ? news : release);
  const { files } = await (await get("downloads")).json();
  assert.deepEqual(files.at(-1), { id: "android", size: 99, version: "0.1.5" });
  const to = async () =>
    (await get("download/android")).headers.get("location");
  assert.ok((await to()).endsWith("/phone/Keni-Mail-0.1.5.apk"));
  forget();
  answers = (url) =>
    url.endsWith("phone.json") ? { ...news, file: "../../evil.apk" } : release;
  assert.equal(await to(), "https://keni.app/download");
});
