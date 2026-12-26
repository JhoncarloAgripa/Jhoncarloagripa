# Agent Office

A pixel office where your clipping bots live and work. Put in one long video, get back short vertical clips
with captions, thumbnails and descriptions. Use it from your phone, or on your computer. Leaving it open uses no AI tokens.

## Open it with only a phone

GitHub can lend you a free cloud computer, called a Codespace.

1. In your phone's browser, sign in to GitHub and open
   [this link](https://codespaces.new/JhoncarloAgripa/Jhoncarloagripa/tree/claude/pensive-thompson-7ez5de).
   Press **Create codespace**.
2. Wait a few minutes. The first time is the slowest, because it installs everything.
3. Tap the link that appears in the terminal, at the bottom of the page. It ends in `app.github.dev`.
   Save that page to your home screen. Only you, signed in to GitHub, can open it.

Next time, start it again from <https://github.com/codespaces>, then open your saved page.

To get new bots, wait until the team is free, then type this in the terminal. Your videos, clips and key stay:

```
git pull && sh agent-office/cloud.sh update
```

Good to know:

- The Codespace falls asleep after 30 minutes without use. For long videos, choose a longer time in
  [your Codespaces settings](https://github.com/settings/codespaces). Stop it when you are done.
- GitHub gives personal accounts a limited number of free hours each month. Check them under Billing in your settings.
- **Save your clips to your phone.** GitHub deletes a Codespace that has not been used for 30 days, with everything in it.

## Open it on a computer

1. Install [Node.js](https://nodejs.org) (version 18 or newer).
2. Install FFmpeg. On Windows: `winget install Gyan.FFmpeg`. On a Mac: `brew install ffmpeg-full`
   (the plain `ffmpeg` may not be able to draw captions; follow the note Homebrew prints at the end).
3. Double-click `start.bat` (Windows) or `start.command` (Mac), or run `npm start` in the VS Code terminal.

The office opens at <http://localhost:4747>. Keep the small window open while you use it.

To use that office from your phone, press **Phone**, then **Turn on**, and scan the code. Both must be on the same Wi-Fi.
If Windows asks, press Allow for private networks. Use this at home, not on public Wi-Fi, because the link is not encrypted.

## Give the team its free key

Listener Bot, Clip Finder and Caption Bot use [Groq](https://console.groq.com/keys). Make a free key there, then paste it in **Settings**.
Groq has a limit for each hour and day. When it is used up, the bots say how long to wait, and they continue from the same place.

Listener Bot sends the sound of your videos to Groq. Clip Finder and Caption Bot send the text. The picture is never sent.

## What you can do

- **Add videos**, then press **Run everything**. The clips appear under the video. Tap one to watch, share or save it.
- In the same window, save the **thumbnail** or try a **New picture**. **Copy** the description, change it, or let the bot **Write again**.
- **Find new moments** looks for different parts. **Cut again** makes the same clips with your new settings. Old clips stay.
- **Posting plan** shows what to post and when. Tap a clip, then **Post to TikTok**: it copies the description and opens your phone's
  share menu. Choose TikTok, paste, post, then come back and press **I posted it**. Change the time or add a reminder at the bottom.
- **New times for all** plans again everything you have not posted.
- **Settings** has the language, posts each day, how many clips to make, and how wide videos become vertical.
- **Practice run** shows how a video will move through all the bots. It uses no real video and saves nothing.
- **Canvas** shows the same bots as connected boxes. **Break**, **Meeting** and **Back to desks** move the team.

Finished clips are in `clips/`, in a folder for each video.

## Who can really work today

| Bot | Real work |
|---|---|
| Loader Bot | Checks the video, its length, size and sound, and saves a picture |
| Listener Bot | Writes down every word and when it was said |
| Clip Finder | Picks the best moments, 15 to 60 seconds long. With little talking, it picks the loudest parts |
| Video Editor | Cuts vertical 1080×1920 clips with a title, moving captions and even sound |
| Thumbnail Bot | Picks a clear picture from each clip and adds a big title. It cannot recognise faces, so use New picture if you blinked |
| Caption Bot | Writes a title, description and hashtags from what is said in the clip |
| Scheduler Bot | Gives each clip its own day and time, best clips first, in your time zone |
| Posting Bot | Checks each clip for TikTok and puts it in the plan. You do the last tap |
| Bot Manager | Runs the line, reports problems, and calls you when it is time to post |

Watch every clip and read its description before you post. Speech to text makes mistakes, more often in Taglish and noisy videos.

## Why you do the last tap

[TikTok's rules](https://developers.tiktok.com/docs/en/content-sharing-guidelines) do not accept tools that only post to your own account,
and apps it has not approved [can only post privately](https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post).
So the office never logs in to TikTok and never asks for your password.

A sleeping Codespace cannot call you. Use **Add reminder**, which opens Google Calendar with the time filled in.
The 7 AM, 12 PM and 7 PM times are only a starting point. Your TikTok analytics show when your own followers are online.

## Train a bot

Add a file named after the bot's id, such as `bots/youtube.js`, and add it to `bots/roster.js`. Restart the office and the bot is ready.

```js
exports.needsKey = true;  // only if it uses ai
exports.run = async ({ video, videoPath, workDir, clipsDir, settings, exec, ai, say }) => {
  say('Working...');             // shows in the office and the bot log
  // do the work here; exec('ffmpeg', [...]) runs a program, ai.askJSON(rules, text) asks the AI
  return { slots: ['...'] };     // saved with the video, for the next bots
};
```

The order in `bots/roster.js` is the order of the work. Run the tests with `npm test`.

## Safety

- Other websites cannot give the office orders. Phones need the secret link, and **New code** cuts off old ones.
- Your videos, clips, notes and key (`videos/`, `clips/`, `data/`) are never committed to Git.
- Only clip videos that are yours, or that you have permission to use.

The caption font is Poppins (`fonts/Poppins-LICENSE.txt`). The QR code maker is by Kazuhiko Arase (MIT license).
