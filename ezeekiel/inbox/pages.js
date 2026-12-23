// The pages of the inbox. Whatever visitors wrote goes through the html tag, so it is always shown as text.

import { html, longDate } from "../../tools/text.mjs";
import { KEPT_DAYS } from "../records/records.js";

const OWNER_TIME = "Asia/Manila"; // times are shown as they are where Jhoncarlo lives

const inOwnerTime = (options) => {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: OWNER_TIME, ...options });
  return (at) => format.format(new Date(at));
};
const clock = inOwnerTime({ hour: "numeric", minute: "2-digit" });
const dayOf = (at) => new Date(at).toLocaleDateString("sv-SE", { timeZone: OWNER_TIME }); // 2026-12-23

const dayName = (day, now) => {
  if (day === dayOf(now)) return "Today";
  if (day === dayOf(now - 86_400_000)) return "Yesterday";
  return longDate(day);
};

/** A "?" or "&" in an address would otherwise fill in other parts of the email. */
const mailTo = (email) => `mailto:${email.replace(/[%?&#]/g, encodeURIComponent)}`;

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const document = (title, body) => html`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#020806">
  <title>${title}</title>
  <link rel="icon" href="/icon.png" type="image/png">
  <link rel="apple-touch-icon" href="/icon.png">
  <link rel="manifest" href="/inbox.webmanifest">
  <link rel="stylesheet" href="/styles/base.css">
  <link rel="stylesheet" href="/styles/inbox.css">
</head>
<body>
${body}
</body>
</html>
`;

export const signInPage = ({ problem, closed } = {}) => document("Sign in | Ezeekiel’s inbox", html`
  <main class="sign-in">
    <img src="/icon.png" width="96" height="96" alt="">
    <h1>Ezeekiel’s inbox</h1>
    ${closed ? html`<p>This inbox has no password yet, or one that is too short, so it stays closed. A file in the folder “Ezeekiel setup” sets one.</p>` : html`
    <form method="post" action="/sign-in">
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required autofocus ${problem && html`aria-describedby="problem" aria-invalid="true"`}>
      ${problem && html`<p class="problem" id="problem" role="alert">${problem}</p>`}
      <button class="button" type="submit">Sign in</button>
    </form>`}
  </main>`);

const address = ({ find, withMessage, page = 1 }) => {
  const wanted = new URLSearchParams({ ...(withMessage && { show: "messages" }), ...(find && { find }), ...(page > 1 && { page }) });
  return `/${wanted.size ? `?${wanted}` : ""}`;
};

const row = ({ id, latest, seen, opening, questions, writers, notEmailed }) => html`
      <li${!seen && html` class="new"`}>
        <a href="/chat/${id}">
          <time datetime="${latest}">${clock(latest)}</time>
          <span class="opening">${opening ?? `A message from ${writers}`}</span>
          <span class="about">${!seen && html`<strong>New.</strong> `}${[
            questions > 0 && count(questions, "question"),
            writers && opening && `Message from ${writers}`,
            notEmailed > 0 && "Not emailed",
          ].filter(Boolean).join(", ")}</span>
        </a>
      </li>`;

export function listPage({ chats, more, unread, find, withMessage, page, now }) {
  const days = Map.groupBy(chats, ({ latest }) => dayOf(latest));
  const tab = (name, on, href) => html`<a href="${href}"${on && html` aria-current="page"`}>${name}</a>`;
  const nothing = find ? `Nothing has “${find}” in it.` : withMessage ? "Nobody has left a message yet." : "No chats yet. They appear here as soon as somebody talks to Ezeekiel.";
  return document(`${unread ? `(${unread}) ` : ""}Ezeekiel’s inbox`, html`
  <header class="top">
    <h1>Ezeekiel’s inbox</h1>
    <form method="post" action="/sign-out"><button class="quiet" type="submit">Sign out</button></form>
  </header>
  <main>
    <div class="choose">
      <nav aria-label="Which chats">
        ${tab("All chats", !withMessage, address({ find }))}
        ${tab("With a message", withMessage, address({ find, withMessage: true }))}
      </nav>
      <form role="search" action="/">
        ${withMessage && html`<input type="hidden" name="show" value="messages">`}
        <label class="visually-hidden" for="find">Search the chats</label>
        <input id="find" name="find" type="search" value="${find}" placeholder="Search the chats" maxlength="100" enterkeyhint="search">
        <button class="quiet" type="submit">Search</button>
      </form>
    </div>
    ${chats.length === 0 && html`<p class="nothing">${nothing}</p>`}
    ${[...days].map(([day, list]) => html`
    <section class="day">
      <h2>${dayName(day, now)}</h2>
      <ul>${list.map(row)}
      </ul>
    </section>`)}
    ${(page > 1 || more) && html`<nav class="pages" aria-label="Pages">
      ${page > 1 && html`<a class="link" href="${address({ find, withMessage, page: page - 1 })}">Newer</a>`}
      ${more && html`<a class="link" href="${address({ find, withMessage, page: page + 1 })}">Older</a>`}
    </nav>`}
  </main>`);
}

const said = ({ at, who, words, name, email, emailed }) => (who ? html`
      <li class="${who}">
        <p class="who">${who === "visitor" ? "Visitor" : "Ezeekiel"} <time datetime="${at}">${clock(at)}</time></p>
        <p class="words">${words}</p>
      </li>` : html`
      <li class="message">
        <p class="who">Message from ${name} <time datetime="${at}">${clock(at)}</time></p>
        <p class="words">${words}</p>
        <p class="reply"><a class="link" href="${mailTo(email)}">${email}</a></p>
        ${!emailed && html`<p class="problem">This one may not have reached your email.</p>`}
      </li>`);

export const chatPage = (chat) => document("Chat | Ezeekiel’s inbox", html`
  <header class="top">
    <a class="link" href="/">All chats</a>
  </header>
  <main>
    <h1 class="chat-title">Chat on ${longDate(dayOf(chat.started))}</h1>
    <ol class="chat">${chat.said.map(said)}
    </ol>
    <details class="delete">
      <summary>Delete this chat</summary>
      <p>It will be gone for good, also for you.</p>
      <form method="post" action="/chat/${chat.id}/delete"><button class="button" type="submit">Delete it</button></form>
    </details>
  </main>`);

export const notFoundPage = () => document("Not found | Ezeekiel’s inbox", html`
  <header class="top"><a class="link" href="/">All chats</a></header>
  <main><p class="nothing">This chat is not here. It may have been deleted, or it was older than ${KEPT_DAYS} days.</p></main>`);
