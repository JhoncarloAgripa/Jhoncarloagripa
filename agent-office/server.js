// Agent Office: a small server for your own PC. It has no dependencies.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile, spawn } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const roster = require('./bots/roster');

const VIDEO = /\.(mp4|mov|mkv|webm|m4v|avi)$/i;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const line = roster.filter(b => b.id !== 'manager');

function exec(cmd, args) {
  return new Promise((ok, no) => execFile(cmd, args, { maxBuffer: 2 ** 26, windowsHide: true }, (err, out, stderr) => {
    if (!err) return ok(out);
    no(new Error(err.code === 'ENOENT' ? 'FFmpeg is not installed on this PC. See the README.' : (stderr.trim().split('\n').pop() || err.message)));
  }));
}

function createOffice({ root = __dirname, videosDir = path.join(root, 'videos'), dataDir = path.join(root, 'data'), pace = 3200, skillsDir = path.join(__dirname, 'bots') } = {}) {
  fs.mkdirSync(videosDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });
  const saveFile = path.join(dataDir, 'videos.json');
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(saveFile, 'utf8')); } catch { /* first start */ }

  const skill = id => { const f = path.join(skillsDir, id + '.js'); return fs.existsSync(f) ? require(f) : null; };
  const bots = roster.map(({ practice, ...b }) => ({ ...b, ready: b.id === 'manager' || !!skill(b.id), status: 'free', say: '' }));
  const bot = id => bots.find(b => b.id === id);
  const state = { bots, videos: [], log: [], mode: 'free' };
  const listeners = new Set();
  let pending = false, stop = false, n = 0;

  function changed() {
    if (pending) return;
    pending = true;
    setImmediate(() => { pending = false; const msg = `data: ${JSON.stringify(state)}\n\n`; for (const res of listeners) res.write(msg); });
  }
  function say(id, text, practice = state.mode === 'practice') {
    bot(id).say = text;
    state.log.push({ n: ++n, bot: id, text, at: Date.now(), practice });
    if (state.log.length > 100) state.log.shift();
    changed();
  }
  function save() {
    const tmp = saveFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(saved, null, 1));
    fs.renameSync(tmp, saveFile);
  }

  // The videos folder is the truth: files copied in by hand count too.
  function scan() {
    const found = fs.readdirSync(videosDir).filter(f => VIDEO.test(f)).sort().flatMap(name => {
      try {
        const s = fs.statSync(path.join(videosDir, name));
        const id = crypto.createHash('sha1').update(`${name}:${s.size}`).digest('hex').slice(0, 12);
        return [{ id, name, size: s.size, next: line[0].id, ...saved[id] }];
      } catch { return []; }
    });
    if (JSON.stringify(found) !== JSON.stringify(state.videos)) { state.videos = found; changed(); }
  }

  async function runReal() {
    scan();
    if (!state.videos.length) return say('manager', 'No videos yet, boss. Drop one into the office first.');
    state.mode = 'work'; stop = false; changed();
    say('manager', `Okay team, ${state.videos.length} video${state.videos.length > 1 ? 's' : ''} to work on!`);
    const waiting = new Set();
    let problems = 0;
    try {
      for (const { id } of [...state.videos]) {
        for (;;) {
          const video = state.videos.find(v => v.id === id);
          const b = video && bot(video.next);
          if (!b || stop) break;
          const s = skill(b.id);
          if (!s) { waiting.add(b.name); break; }
          b.status = 'working'; changed();
          let failed = false;
          try {
            const [result] = await Promise.all([
              s.run({ video, videoPath: path.join(videosDir, video.name), dataDir, exec, say: t => say(b.id, t, false) }),
              wait(pace / 2)
            ]);
            const after = line[line.findIndex(x => x.id === b.id) + 1];
            saved[id] = { ...saved[id], ...result, next: after ? after.id : 'done' };
            save();
          } catch (e) {
            failed = true; problems++;
            say(b.id, `Problem with ${video.name}: ${e.message}`);
          } finally { b.status = 'free'; }
          scan();
          if (failed) break;
        }
      }
      if (stop) say('manager', 'Stopped, boss.');
      else if (problems) say('manager', `Boss, ${problems} video${problems > 1 ? 's' : ''} had a problem. Check the bot log.`);
      else if (waiting.size) say('manager', `Paused. ${[...waiting].join(', ')} still needs to be trained for the next step.`);
      else say('manager', 'All done, boss!');
    } catch (e) {
      say('manager', `Problem, boss: ${e.message}`);
    } finally { state.mode = 'free'; changed(); }
  }

  async function runPractice() {
    state.mode = 'practice'; stop = false;
    say('manager', 'Practice run, team! Walang totoong video dito.');
    await wait(pace);
    for (const r of line) {
      if (stop) break;
      const b = bot(r.id);
      b.status = 'working';
      say(r.id, r.practice[0]);
      await wait(pace);
      say(r.id, r.practice[1]);
      await wait(pace / 2);
      b.status = 'free'; changed();
    }
    say('manager', stop ? 'Practice stopped.' : 'Galing! That is how a real video will move.');
    state.mode = 'free'; changed();
  }

  async function upload(req, res, rawName) {
    const name = path.basename(rawName.replace(/\\/g, '/')).replace(/[<>:"|?*\x00-\x1f]/g, '_');
    if (!VIDEO.test(name) || name.startsWith('.')) { req.resume(); return send(res, 415, { error: 'That is not a video file. Use MP4, MOV, MKV, WEBM, M4V or AVI.' }); }
    const { name: base, ext } = path.parse(name);
    const tmp = path.join(videosDir, `.${crypto.randomUUID()}.part`);
    try {
      await pipeline(req, fs.createWriteStream(tmp));
      let final = name;
      for (let i = 2; fs.existsSync(path.join(videosDir, final)); i++) final = `${base}-${i}${ext}`;
      fs.renameSync(tmp, path.join(videosDir, final));
      scan();
      say('loader', `Received ${final}!`, false);
      send(res, 201, { name: final });
    } catch (e) {
      fs.rmSync(tmp, { force: true });
      if (!res.destroyed) send(res, 500, { error: `Could not save the video: ${e.message}` });
    }
  }

  function send(res, code, body) {
    res.writeHead(code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  }

  function file(res, dir, name) {
    const full = path.join(dir, name);
    if (!full.startsWith(dir + path.sep)) return send(res, 404, { error: 'Not found' });
    fs.readFile(full, (err, data) => {
      if (err) return send(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      res.end(data);
    });
  }

  const server = http.createServer(async (req, res) => {
    // Only this PC may talk to the office, and only through the office's own page.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) return send(res, 403, { error: 'Open the office at localhost.' });
    if (req.method !== 'GET' && req.headers['x-office'] !== '1') return send(res, 403, { error: 'Not allowed' });
    let url;
    try { url = decodeURIComponent(req.url.split('?')[0]); } catch { return send(res, 400, { error: 'Bad address' }); }

    if (req.method === 'GET') {
      if (url === '/api/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        res.write(`data: ${JSON.stringify(state)}\n\n`);
        listeners.add(res);
        return req.on('close', () => listeners.delete(res));
      }
      if (url === '/api/state') return send(res, 200, state);
      if (/^\/posters\/[0-9a-f]{12}\.jpg$/.test(url)) return file(res, dataDir, path.basename(url));
      return file(res, path.join(__dirname, 'public'), url === '/' ? 'index.html' : url.slice(1));
    }
    if (req.method === 'POST' && (url === '/api/run' || url === '/api/practice')) {
      if (state.mode !== 'free') return send(res, 409, { error: 'The team is already working.' });
      (url === '/api/run' ? runReal() : runPractice()).catch(e => say('manager', `Problem, boss: ${e.message}`));
      return send(res, 202, { ok: true });
    }
    if (req.method === 'POST' && url === '/api/stop') { stop = true; return send(res, 202, { ok: true }); }
    if (req.method === 'PUT' && url.startsWith('/api/videos/')) return upload(req, res, url.slice(12));
    send(res, 404, { error: 'Not found' });
  });

  scan();
  const timer = setInterval(scan, 3000);
  timer.unref();
  server.on('close', () => clearInterval(timer));
  return { server, state };
}

module.exports = { createOffice };

if (require.main === module) {
  const port = Number(process.env.PORT) || 4747;
  const url = `http://localhost:${port}`;
  const { server } = createOffice();
  const open = () => {
    if (process.env.NO_OPEN) return;
    const [cmd, args] = { win32: ['cmd', ['/c', 'start', '', url]], darwin: ['open', [url]] }[process.platform] || ['xdg-open', [url]];
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  };
  server.on('error', e => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.log(`The office is already open, or something else is using port ${port}: ${url}`);
    open();
  });
  server.listen(port, '127.0.0.1', () => { console.log(`Your office is open: ${url}\nKeep this window open. Press Ctrl+C to close the office.`); open(); });
}
