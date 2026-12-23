# Portfolio

A one-page portfolio and a matching CV, built from one data file. It needs no packages, only
[Node](https://nodejs.org) 22 or newer, and Edge or Chrome to print the CV.

| Folder | What it is for |
| --- | --- |
| `content/portfolio.json` | Every word and fact on the page. This is the file to edit. |
| `site/` | The finished site. **This is the only folder to publish.** |
| `tools/` | Turns the content into the site, and tests it. |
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
