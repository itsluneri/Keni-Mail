// Runs after every build. On Windows, Next puts the small files that load a page ahead of time into
// folders ("__next.docs/__PAGE__.txt"), but the site asks for them with dots
// ("__next.docs.__PAGE__.txt"). Without this, no page is loaded ahead and switching is slower.
import { copyFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "out");
let count = 0;

for (const entry of existsSync(out)
  ? readdirSync(out, { recursive: true, withFileTypes: true })
  : []) {
  if (!entry.isFile() || !entry.name.endsWith(".txt")) continue;
  const path = relative(out, join(entry.parentPath, entry.name)).split(sep);
  const from = path.findIndex((part) => part.startsWith("__next."));
  if (from < 0 || from === path.length - 1) continue;
  copyFileSync(
    join(out, ...path),
    join(out, ...path.slice(0, from), path.slice(from).join(".")),
  );
  count++;
}

if (count) console.log(`${count} files for loading ahead got their right names`);
