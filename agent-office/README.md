# Agent Office

A pixel office on your own PC where your clipping bots live and work. Leaving it open uses no AI tokens.

## Open the office

1. Install [Node.js](https://nodejs.org) (version 18 or newer).
2. Install [FFmpeg](https://ffmpeg.org/download.html). Loader Bot needs it to read videos.
   On Windows: `winget install Gyan.FFmpeg`. On a Mac: `brew install ffmpeg`.
3. Double-click `start.bat` (Windows) or `start.command` (Mac), or run `npm start` in the VS Code terminal.

The office opens at <http://localhost:4747>. Keep the small window open while you use it.

## What you can do

- **Practice run** shows how a video will move through all the bots. It uses no real video and saves nothing.
- **Add videos**, or drag them onto the page. They are saved in `videos/`. You can also copy files there yourself.
- **Run everything** starts the real work. It stops at the first bot that is not trained yet, and says so.
- **Canvas** shows the same bots as connected boxes. Drag them around, or press Tidy up.
- **Break**, **Meeting** and **Back to desks** move the team. Click a bot to see its job.

## Who can really work today

| Bot | Real work |
|---|---|
| Loader Bot | Yes: checks the video, its length, size and sound, and saves a picture |
| Bot Manager | Yes: runs the line and reports problems |
| Listener, Clip Finder, Video Editor, Thumbnail, Caption, Scheduler, Posting | Not yet: practice runs only |

## Train a bot

Add a file named after the bot's id, such as `bots/listener.js`. Restart the office and the bot is ready.

```js
exports.run = async ({ video, videoPath, dataDir, exec, say }) => {
  say('Listening...');           // shows in the office and the bot log
  // do the work here; exec('ffmpeg', [...]) runs a program
  return { transcript: '...' };  // saved with the video, for the next bots
};
```

The ids and the order are in `bots/roster.js`. Run the tests with `npm test`.

## Safety

The office only answers to this PC, and other websites cannot give it orders. Your videos and its notes
(`videos/`, `data/`) are never committed to Git.
