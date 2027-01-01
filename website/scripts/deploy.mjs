// Puts the site online in two steps: npm run deploy
//
// It takes Cloudflare a little while until every visitor gets a new version. Meanwhile somebody can
// get a page of one version and ask for the styles of the other. So the styles, scripts and videos of
// the new version go online first, next to the old ones, and its pages follow when they are
// everywhere. The old ones stay for one more version, for pages that are still open.
//
// With --try nothing goes online. Both steps are only put together, in .upload-1 and .upload-2.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const SITE = "https://keni.app";
const NEW = "out";
// What is online now
const LIVE = ".deployed";
// The folder that wrangler.jsonc uploads
const UPLOAD = ".upload";
// Files that get a new name when they change, so those of two versions fit next to each other
const FILES = [join("_next", "static"), "video"];
// Seconds for the new files to get everywhere
const SPREAD = 45;

const trying = process.argv.includes("--try");

const run = (command) => {
  const { status } = spawnSync(command, { stdio: "inherit", shell: true });
  if (status !== 0) {
    console.error(`\nStopped: "${command}" did not work.`);
    process.exit(1);
  }
};

const remove = (folder) => rmSync(folder, { recursive: true, force: true });

const copy = (from, to) => cpSync(from, to, { recursive: true });

const inside = (version) =>
  FILES.filter((folder) => existsSync(join(version, folder)));

const copyFiles = (from, to) => {
  for (const folder of inside(from)) copy(join(from, folder), join(to, folder));
};

const list = (version) =>
  inside(version)
    .flatMap((folder) =>
      readdirSync(join(version, folder), {
        recursive: true,
        withFileTypes: true,
      }),
    )
    .filter((entry) => entry.isFile())
    .map((entry) => relative(version, join(entry.parentPath, entry.name)));

function upload(step) {
  if (!trying) return run("npx wrangler deploy");
  run("npx wrangler deploy --dry-run");
  remove(`${UPLOAD}-${step}`);
  renameSync(UPLOAD, `${UPLOAD}-${step}`);
}

run("npx next build");
run("node scripts/names.mjs");

const old = new Set(list(LIVE));
const fresh = list(NEW).filter((file) => !old.has(file));

if (old.size > 0 && fresh.length > 0) {
  console.log(`\nStep 1 of 2: ${fresh.length} new styles, scripts and videos`);
  remove(UPLOAD);
  copy(LIVE, UPLOAD);
  copyFiles(NEW, UPLOAD);
  upload(1);

  if (!trying) {
    console.log(`\nWaiting ${SPREAD} seconds until they are everywhere`);
    await wait(SPREAD * 1000);
    for (let tries = 1; ; tries++) {
      const answers = await Promise.all(
        fresh.map((file) =>
          fetch(`${SITE}/${file.split(sep).join("/")}`, { method: "HEAD" }),
        ),
      );
      const missing = answers.filter(({ ok }) => !ok);
      if (missing.length === 0) break;
      if (tries === 6) {
        console.error("\nStopped before step 2, these are not online yet:");
        for (const { url } of missing) console.error(url);
        console.error("The old version is still online. Try it again.");
        process.exit(1);
      }
      await wait(10_000);
    }
  }
}

console.log("\nStep 2 of 2: the new pages");
remove(UPLOAD);
copyFiles(LIVE, UPLOAD);
copy(NEW, UPLOAD);
upload(2);

if (!trying) {
  remove(LIVE);
  copy(NEW, LIVE);
  remove(UPLOAD);
}
