// Sends emails through the helper in Jhoncarlo's own Google account (email/helper.js). The helper's address (HELPER_URL)
// and its key (HELPER_KEY) are secrets of the server: the helper sends nothing for an order without the key. Neither
// appears in an error.

/** Has one email sent: { kind: "code", to, code } or { kind: "message", name, email, words }. Says whether it went out. */
export async function sendEmail(order, { env, fetch }) {
  if (!env.HELPER_URL) {
    console.error("No email was sent: the email helper is not set up yet.");
    return false;
  }
  try {
    const body = JSON.stringify({ ...order, key: env.HELPER_KEY });
    const response = await fetch(env.HELPER_URL, { method: "POST", body, signal: AbortSignal.timeout(20_000) });
    const { sent, reason } = await response.json();
    if (!sent) console.error("No email was sent. The email helper says:", String(reason).slice(0, 200));
    return sent === true;
  } catch (error) {
    console.error("No email was sent: the email helper gave no answer.", error.name, error.message.replaceAll(env.HELPER_URL, "(hidden)"));
    return false;
  }
}
