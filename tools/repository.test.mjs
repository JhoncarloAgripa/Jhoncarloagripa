// Checks what the repository itself says, apart from the site.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const ROOT = new URL("../", import.meta.url);

test("the repository reserves all rights to his own work, and names the parts others made with their own licences", () => {
  const licence = readFileSync(new URL("LICENSE", ROOT), "utf8");
  assert.match(licence, /^Copyright © 2026 Jhoncarlo Astillero Agripa\. All rights reserved\./);
  for (const part of ["Three.js", "MIT License", "Commissioner", "SIL Open Font License", "certificates"]) assert.ok(licence.includes(part), part);
  // The licences of those parts travel with them, where the licence points.
  assert.match(readFileSync(new URL("site/scripts/ezeekiel/robot.js", ROOT), "utf8"), /Copyright 2010-\d{4} Three\.js Authors\s+\* SPDX-License-Identifier: MIT/);
  assert.ok(existsSync(new URL("site/assets/fonts/commissioner-OFL.txt", ROOT)));
});
