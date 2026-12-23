# Portfolio

A one-page portfolio and a matching CV, built from one data file, with Ezeekiel, an assistant who shows visitors around
and answers their questions.
The page needs no packages, only [Node](https://nodejs.org) 22 or newer, and Edge or Chrome to print the CV.

| Folder | What it is for |
| --- | --- |
| `content/portfolio.json` | Every word and fact on the page. This is the file to edit. |
| `site/` | The finished site. **This is the only folder to publish.** |
| `tools/` | Turns the content into the site, and tests it. |
| `ezeekiel/` | The assistant: his 3D body, the server he talks with, and the inbox with his chats. |
| `figma/` | Draws the same design in Figma. The site does not need it. |
| `DESIGN.md` | The rules behind the look: colours, letters, spaces and parts. |
| `PRODUCT.md`, `.impeccable/` | Private notes for the Impeccable skill. The site does not need them. |

## Change the words

1. Edit `content/portfolio.json`.
2. Build the page and the CV:

   ```
   node tools/build.mjs
   ```

   A mistake in the file is explained in plain words, and nothing is published by building.
3. Open `site/index.html` in a browser to look at it.

Run `node --test "tools/*.test.mjs"` to check the whole site.

Good to know:

- Dates are written as `2026-12-31`. If the year is not known, `12-31` works too.
- A new course needs its badge as a `.webp` picture in `site/assets/badges/`: the whole certificate, 720 by 491.
- `index.html`, `_headers` and the CV in `site/` are made by the build, so changes made there by hand are lost.

## Change the look

| File | What it controls |
| --- | --- |
| `site/styles/base.css` | Font, colours, spacing, links and buttons |
| `site/styles/page.css` | Each part of the page, from top to bottom |
| `site/styles/print.css` | The CV and printed pages |
| `site/scripts/water.js` | The lights and the water behind the name and the email address |
| `site/scripts/page.js` | The menu, the reading light and the "Copy email" button |
| `site/scripts/ezeekiel/` | What Ezeekiel does on the page: where he flies, his cloud, and the conversation |
| `ezeekiel/robot/robot.js` | How he looks and moves. Run `npm run robot` in `ezeekiel/` after a change. |

## Ezeekiel, the assistant

Ezeekiel flies over the page, greets visitors once, shows them around and answers questions in a cloud above his head.
He can also take a message, which is emailed to you, and every chat is kept in a private inbox. He needs two small
programs on [Cloudflare Workers](https://workers.cloudflare.com):

| Folder | What it does |
| --- | --- |
| `ezeekiel/server/` | Answers the page: asks Claude Haiku, saves the chats and messages |
| `ezeekiel/inbox/` | Your inbox: a web page for phone and computer, behind a password, to read, search and delete chats |
| `ezeekiel/records/` | The database that both of them use |
| `ezeekiel/robot/` | His 3D body |

**The keys and the password must never be in this folder or on the page**, because everybody can read those. They are
stored at Cloudflare.

Ezeekiel knows only what is in `content/portfolio.json`. What he may say is in `ezeekiel/server/instructions.js`. After a
change to either file, run `npm run deploy`, so the server knows it too. What he says by himself, such as the greeting
and the tour, is in the `ezeekiel` part of `content/portfolio.json`.

All commands run in the `ezeekiel/` folder, after `npm install`. If PowerShell refuses to run `npm`, write `npm.cmd`:

| Command | What it does |
| --- | --- |
| `npm run login` | Signs in to Cloudflare. Needed once on each computer. |
| `npm run database` | Brings the online database up to date. Needed before the first `deploy`. |
| `npm run deploy` | Puts both programs online and shows their addresses |
| `npm run claude-key` | Asks for the Claude API key, checks that it works and stores it at Cloudflare. Also replaces an old key. |
| `npm run password` | Sets the password of the inbox, at least 12 characters. A new one signs out every device. |
| `npm run log` | Shows what goes wrong while people chat |
| `npm test` | Checks everything without the internet, at no cost |
| `npm run robot` | Packs the 3D robot for the page |
| `npm run model -- "velo_premium.glb"` | Makes the light copy of the 3D model for the page |

The database is made once, with `npx wrangler d1 create ezeekiel-chats`. Its `database_id` goes into both
`wrangler.toml` files. The server's address goes into `content/portfolio.json`, as `server` in the `ezeekiel` part.
Without it, Ezeekiel is not on the page. Only the website in `ezeekiel/server/wrangler.toml` may ask questions, so change
`SITE` there if the page moves.

Good to know:

- Every answer costs a small part of a cent. `ezeekiel/server/limits.js` stops the chat at 300 answers a day, and at 60 a
  day and 8 a minute for one visitor. Messages stop at 60 a day, and at 6 a day for one visitor. The inbox allows 5
  tries a minute to sign in, and 30 a day.
- Chats and messages are deleted after 90 days (`KEPT_DAYS` in `ezeekiel/records/records.js`). Visitors read that before
  their first question, so change the sentence in `content/portfolio.json` too.
- A message is saved in the inbox first. Then the page emails it to the address in `content/portfolio.json` through
  [FormSubmit](https://formsubmit.co), which needs no key. If the email fails, the message is still in the inbox.
- FormSubmit sends an "Activate Form" link to a new address or for a new website. Until you press it, no message arrives.
- A visitor's name and email address go to you, through FormSubmit, and never to Claude. Visitors read that before "Send".

## Draw it in Figma

`figma/` holds a small plugin that draws the page as editable layers: five screens, the colours, the text styles and
the parts. It needs the Figma desktop app.

1. Open a design file and choose **Plugins → Development → Import plugin from manifest…**
2. Pick `figma/manifest.json`, then run **Plugins → Development → Portfolio design**.

The plugin adds two pages, "Screens" and "Design system", and leaves everything else in the file alone. To draw the design
again after a change, build, delete those two pages and run it once more. The pictures in `figma/pictures/` are
snapshots of the site, so a new course shows a plain box until its badge is saved there as a `.png`.

## Publish

The site is online at <https://jhoncarloagripa.github.io/Jhoncarloagripa/>. GitHub Pages shows what is in the `gh-pages`
branch, which holds only the `site/` folder. After a change, build, then save and upload it:

```
git add -A
git commit -m "Update the portfolio"
git push origin main
git subtree push --prefix site origin gh-pages
```

The new version is online a minute or two later. If the site moves to another address, change `siteUrl` in
`content/portfolio.json` and build again, so links shared in chats and on social media still show a picture.

The security rules are in `tools/security.mjs`. The page carries most of them itself. GitHub Pages ignores
`site/_headers`; Netlify and Cloudflare Pages would send the rules in it too.
