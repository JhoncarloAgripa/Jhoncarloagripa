// Checks what the repository itself says, apart from the site.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const ROOT = new URL("../", import.meta.url);

test("the repository reserves all rights to his own work, and names the parts others made with their own licences", () => {
  const licence = readFileSync(new URL("LICENSE", ROOT), "utf8");
  assert.match(licence, /^Copyright © 2026 Jhoncarlo Astillero Agripa\. All rights reserved\./);
  for (const part of ["Commissioner", "SIL Open Font License", "certificates"]) assert.ok(licence.includes(part), part);
  // Its licence travels with it, where the licence points.
  assert.ok(existsSync(new URL("site/assets/fonts/commissioner-OFL.txt", ROOT)));
  for (const [path] of licence.matchAll(/\bsite\/[\w./-]*[\w/]/g)) assert.ok(existsSync(new URL(path, ROOT)), path);
});
