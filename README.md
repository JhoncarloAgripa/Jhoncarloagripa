# System design

This is how [my portfolio](https://jhoncarloagripa.github.io/Jhoncarloagripa/) works. It is one page, with a small robot
named Ezeekiel who shows visitors around, answers questions about my work and passes their messages on to me.

```mermaid
flowchart LR
  content["My content"] -- build --> page["The page and my CV"]
  content --> server["Ezeekiel's server"]
  page <-- "question, answer" --> server
  server <--> ai["AI model"]
  server --> records[("Chats and messages")]
  records --> inbox["My private inbox"]
  page -- message --> email["My email"]
```

**The page.** Every word comes from one file, `content/portfolio.json`. A small build script in `tools/` checks that
file, then makes the page and a matching CV from it, so the two always agree. The result in `site/` is plain HTML, CSS and
JavaScript, hosted on GitHub Pages.

**Ezeekiel.** He flies over the page and talks in a cloud above his head. His 3D body is drawn in the background, so the
page stays smooth. Where 3D isn't possible he is a still picture, and the page works without him too.

**The server.** A question goes to a small program on Cloudflare, in `ezeekiel/server/`. It hands the question to an AI
model together with the same content file, and sends the answer back while it is being written. Ezeekiel is told to use
only those facts.

**Messages.** When somebody wants to reach me, Ezeekiel asks for a name, an email address and the message in fixed steps,
without the AI model. The message is saved first and emailed second, so a failed email never loses it.

**The inbox.** Chats and messages are kept for 90 days. I read them in a separate app behind a password, in
`ezeekiel/inbox/`.

**Safety.** The page loads only its own files and talks only to the addresses it needs. Questions, messages and sign-ins
are limited for each visitor and each day. Keys and passwords are stored as secrets with the host, never in this
repository.
