// The email helper's key: made on Jhoncarlo's computer by the setup (setup/secrets.js), written into the helper's code
// for Google and stored at Cloudflare for the server (HELPER_KEY). See email/helper.js.

import { randomBytes } from "node:crypto";

export const newHelperKey = () => randomBytes(32).toString("base64url");

/** The helper's code with its key in it. */
export function helperWithKey(code, key) {
  const empty = 'const KEY = "";';
  if (code.split(empty).length !== 2) throw new Error("The helper's code has no place for the key.");
  return code.replace(empty, `const KEY = "${key}";`);
}
