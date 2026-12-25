// Finds out whether an email address can receive anything, before a code is sent to it.

const PATTERN = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
export const isAddress = (value) => value.length <= 254 && PATTERN.test(value);

/** Slips of the finger that happen most. Some of these places exist, and would get the email of somebody else. */
const SLIPS = {
  "gmail.com": ["gmial.com", "gmai.com", "gmal.com", "gamil.com", "gnail.com", "gmaill.com", "gmail.con", "gmail.co", "gmail.cm", "gmail.om", "gmail.comm"],
  "yahoo.com": ["yaho.com", "yahooo.com", "yhoo.com", "yahoo.con", "yahoo.co", "yahoo.cm"],
  "hotmail.com": ["hotmial.com", "hotmal.com", "hotmai.com", "hotmail.con", "hotmail.co"],
  "outlook.com": ["outlok.com", "outloo.com", "oulook.com", "outlook.con", "outlook.co"],
  "icloud.com": ["iclod.com", "icoud.com", "icloud.con", "icloud.co"],
};
const MEANT = new Map(Object.entries(SLIPS).flatMap(([right, slips]) => slips.map((slip) => [slip, right])));

/** Mailboxes that are gone after a few minutes, so Jhoncarlo could never answer. */
const THROWAWAY = new Set(["mailinator.com", "guerrillamail.com", "10minutemail.com", "yopmail.com", "temp-mail.org", "tempmail.com", "trashmail.com", "sharklasers.com", "getnada.com", "maildrop.cc"]);

// Kinds of entries in the internet's address book, by number: who receives email for a place (MX), and the place's own
// internet addresses, older and newer (A and AAAA).
const KIND = { MX: 15, A: 1, AAAA: 28 };
const UNKNOWN = 3; // the address book's answer for a place that does not exist

/** Answers null when the address is fine, or { instead }, with the place the visitor may have meant. */
export async function problemWith(email, fetch) {
  const place = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  if (MEANT.has(place)) return { instead: MEANT.get(place) };
  if (THROWAWAY.has(place)) return {};
  const look = async (type) => {
    const question = new URLSearchParams({ name: place, type });
    const response = await fetch(`https://cloudflare-dns.com/dns-query?${question}`, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(4_000) });
    const { Status, Answer = [] } = await response.json();
    return { Status, entries: Answer.filter((entry) => entry.type === KIND[type]) };
  };
  try {
    const { Status, entries } = await look("MX");
    if (Status === UNKNOWN) return {};
    if (Status !== 0) return null;
    // "0 ." is how a place says that it receives no email.
    if (entries.length) return entries.some(({ data }) => !/^\d+ \.$/.test(data)) ? null : {};
    // A place that names no mail server receives email at its own address, if it has one (RFC 5321, 5.1).
    const own = await Promise.all(["A", "AAAA"].map(look));
    return own.some(({ Status: status, entries: found }) => status === 0 && found.length) ? null : {};
  } catch (error) {
    console.error("An address was not looked up:", error.name, error.message);
    return null; // the code decides
  }
}
