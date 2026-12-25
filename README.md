# System design

This is how [my portfolio](https://jhoncarloagripa.github.io/Jhoncarloagripa/) works. It is one page, with a small robot
named Ezeekiel who shows visitors around, answers questions about my work and passes their messages on to me.

```mermaid
flowchart TD
  content["My content"] -- build --> page["The page and my CV"]
  content --> server["Ezeekiel's server"]
  page <-- "question, answer" --> server
  server <--> ai["AI model"]
  server --> records[("Chats and messages")]
  records --> inbox["My private inbox"]
  page -- "message, code" --> server
  server --> email["My email"]
```

**The page.** Every word comes from one file, `content/portfolio.json`. A small build script in `tools/` checks that
file, then makes the page and a matching CV from it, so the two always agree. The result in `site/` is plain HTML, CSS and
JavaScript, hosted on GitHub Pages.

**Ezeekiel.** He flies over the page and talks in a cloud above his head. His 3D body is drawn in the background, so the
page stays smooth. Sparks, sounds and a voice are extras. His greeting and tour are recorded once with his voice and
come with the page, and his answers are read aloud as they arrive. Sounds and voice are off at first, and a visitor can
switch each of them on in his cloud. Where 3D isn't possible he is a still picture, and the page works without him too.

**The server.** A question goes to a small program on Cloudflare, in `ezeekiel/server/`. It hands the question to an AI
model together with the same content file, and sends the answer back while it is being written. Ezeekiel is told to use
only those facts.

**Messages.** When somebody wants to reach me, Ezeekiel asks for a name, an email address and the message in fixed steps.
The server checks that the address can receive email and that the words are polite, and emails the visitor a 6-digit code.
Only with the right code is the message saved and passed on, so nobody can write in somebody else's name.

**The inbox.** Chats and messages are kept for 7 days. I read them in a separate app behind a password, in
`ezeekiel/inbox/`.

**Safety.** The page loads only its own files and talks only to the addresses it needs. Questions, messages and sign-ins
are limited for each visitor and each day, and a code fits only one message and works for 10 minutes. Keys and passwords
are stored as secrets with the host, never in this repository.
