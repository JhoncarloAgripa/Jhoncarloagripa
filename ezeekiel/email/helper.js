// Ezeekiel's email helper. It runs at script.google.com in Jhoncarlo's own Google account and sends the emails from
// there. It can send and nothing else: Google gives it no way to read the mailbox. Its web address is a secret that only
// Ezeekiel's server knows (HELPER_URL). Even somebody who found it out could send no words of their own to strangers:
// other people only ever get a code, in the fixed words below.

const JHONCARLO = "jhoncarloastilleroagripa028@gmail.com";
const INBOX = JHONCARLO.replace("@", "+ezeekiel@"); // the same mailbox, with a mark that Gmail can sort by
const SENDER = "Ezeekiel";

/** Ezeekiel's server asks for an email. */
function doPost(event) {
  try {
    const order = JSON.parse(event.postData.contents);
    if (order.kind === "code") sendCode(order);
    else if (order.kind === "message") sendMessage(order);
    else throw new Error("unknown order");
    return answer({ sent: true });
  } catch (error) {
    return answer({ sent: false, reason: error.message });
  }
}

/** The setup window asks whether the helper is ready. This also shows that it was allowed to send. */
function doGet() {
  return answer({ helper: "ezeekiel", left: MailApp.getRemainingDailyQuota() });
}

function sendCode({ to, code }) {
  if (!/^\d{6}$/.test(code)) throw new Error("not a code");
  if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(to)) throw new Error("not an address");
  const after = "It works for 10 minutes. If you didn’t ask for it, you can ignore this email.";
  MailApp.sendEmail(to, `${code} is your code for Jhoncarlo’s portfolio`, `Hello! Type this code in the chat with Ezeekiel: ${code}\n\n${after}`, {
    name: SENDER,
    htmlBody: letter(`
      <p>Hello! Type this code in the chat with Ezeekiel:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:16px 0">${code}</p>
      <p style="color:#5f6f69">${after}</p>`),
  });
}

function sendMessage({ name, email, words }) {
  const reply = `mailto:${encodeURIComponent(email).replace("%40", "@")}?subject=${encodeURIComponent("Your message to Jhoncarlo")}`;
  MailApp.sendEmail(INBOX, `Message from ${name}`, `${words}\n\n${name}, ${email}\nThis address was confirmed with a code.`, {
    name: SENDER,
    replyTo: email,
    htmlBody: letter(`
      <p style="white-space:pre-wrap">${plain(words)}</p>
      <p style="margin-top:24px"><strong>${plain(name)}</strong><br><a href="${plain(reply)}">Reply to ${plain(email)}</a></p>
      <p style="color:#5f6f69">This address was confirmed with a code.</p>`),
  });
}

const letter = (inside) => `<div style="font:16px/1.5 Arial,sans-serif;color:#14211c;max-width:560px">${inside}</div>`;

/** What a visitor typed is always shown as text. */
const plain = (text) => String(text).replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

const answer = (value) => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
