// Makes the CV by printing the page to a PDF, so the CV and the site can never disagree.
// styles/print.css decides how it looks.

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BROWSERS = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];

/** Prints the page to the given PDF. Returns "" when it worked, or the reason it did not. */
export function printCv(page, pdf) {
  const browser = BROWSERS.find(existsSync);
  if (!browser) return "Edge or Chrome is needed to make it, and neither was found.";

  const started = Date.now();
  const profile = mkdtempSync(join(tmpdir(), "portfolio-cv-")); // keeps clear of any browser that is already open
  const { error } = spawnSync(
    browser,
    [
      "--headless",
      "--disable-gpu",
      "--no-first-run",
      "--no-pdf-header-footer",
      "--virtual-time-budget=4000", // gives the font and the portrait time to load
      `--user-data-dir=${profile}`,
      `--print-to-pdf=${fileURLToPath(pdf)}`,
      page.href,
    ],
    { timeout: 45_000, stdio: "ignore" },
  );
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

  if (error) return error.message;
  const isNew = existsSync(pdf) && statSync(pdf).mtimeMs >= started;
  return isNew ? "" : "the PDF may be open in another program. Close it and build again.";
}
