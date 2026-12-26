// Agent Office: a small server for your own computer. It has no dependencies.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const roster = require('./bots/roster');
const run = require('./lib/exec');
const createAI = require('./lib/groq');
const addresses = require('./lib/network');

const VIDEO = /\.(mp4|mov|mkv|webm|m4v|avi)$/i;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };
const LANGUAGES = ['auto', 'tl', 'en'];
const wait = ms => new Promise(r => setTimeout(r, ms));
const line = roster.filter(b => b.id !== 'manager');
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

function createOffice({ root = __dirname, pace = 3200, skillsDir = path.join(__dirname, 'bots'), phonePort = 4748, aiBase, aiSecond, env = process.env } = {}) {
  const videosDir = path.join(root, 'videos'), clipsDir = path.join(root, 'clips'), dataDir = path.join(root, 'data');
  for (const d of [videosDir, clipsDir, dataDir]) fs.mkdirSync(d, { recursive: true });
  for (const f of fs.readdirSync(videosDir)) if (/^\..+\.part$/.test(f) && Date.now() - fs.statSync(path.join(videosDir, f)).mtimeMs > 864e5) fs.rmSync(path.join(videosDir, f));

  const read = (name, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8')); } catch { return fallback; } };
  const write = (name, value) => { const f = path.join(dataDir, name); fs.writeFileSync(f + '.tmp', JSON.stringify(value, null, 1), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); };
  const saved = read('videos.json', {});
  const settings = { language: 'auto', clips: 3, framing: 'whole', perDay: 1, zone: 'Asia/Manila', key: '', phone: null, ...read('settings.json', {}) };
  const groqKey = () => settings.key || env.GROQ_API_KEY || '';

  const skill = id => { const f = path.join(skillsDir, id + '.js'); return fs.existsSync(f) ? require(f) : null; };
  const bots = roster.map(({ practice, ...b }) => ({ ...b, needs: null, status: 'free', say: '' }));
  const bot = id => bots.find(b => b.id === id);
  const state = { bots, videos: [], log: [], mode: 'free', settings: {} };
  const listeners = new Set();
  let pending = false, job = null, n = 0;

  function refresh() {
    for (const b of bots) { const s = b.id === 'manager' ? {} : skill(b.id); b.needs = !s ? 'training' : s.needsKey && !groqKey() ? 'key' : null; }
    state.settings = { language: settings.language, clips: settings.clips, framing: settings.framing, perDay: settings.perDay, zone: settings.zone, hasKey: !!groqKey() };
    changed();
  }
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

  // The videos folder is the truth: files copied in by hand count too.
  function scan() {
    const found = fs.readdirSync(videosDir).filter(f => VIDEO.test(f)).sort().flatMap(name => {
      try {
        const s = fs.statSync(path.join(videosDir, name));
        const id = crypto.createHash('sha1').update(`${name}:${s.size}`).digest('hex').slice(0, 12);
        const v = { id, name, size: s.size, next: line[0].id, ...saved[id] };
        if (v.clips) v.clips = v.clips.filter(c => fs.existsSync(path.join(clipsDir, c.file)));
        return [v];
      } catch { return []; }
    });
    if (JSON.stringify(found) !== JSON.stringify(state.videos)) { state.videos = found; changed(); }
  }
  const remember = (id, data) => { saved[id] = { ...saved[id], ...data }; write('videos.json', saved); };

  // With `only`, the team works on one video, and `only.clip` asks one bot to make one thing again.
  async function runReal(only) {
    scan();
    if (!state.videos.length) return say('manager', 'No videos yet, boss. Add one to the office first.');
    state.mode = 'work'; changed();
    job = new AbortController();
    const { signal } = job, untrained = new Set();
    const list = state.videos.filter(v => !only || v.id === only.id);
    let problems = 0, made = 0, worked = false, noKey = false;
    say('manager', only ? `Okay team, ${only.clip ? `clip ${only.clip} of ` : ''}${list[0].name} again!` : `Okay team, ${many(list.length, 'video')} to look at!`);
    try {
      for (const { id } of list) {
        let again = only?.clip;
        for (;;) {
          const video = state.videos.find(v => v.id === id), b = video && bot(video.next);
          if (!b || signal.aborted) break;
          if (b.needs === 'training') { untrained.add(b.name); break; }
          if (b.needs === 'key') { noKey = true; break; }
          b.status = 'working'; changed();
          let failed = false;
          try {
            const talk = t => say(b.id, t, false), workDir = path.join(dataDir, id);
            fs.mkdirSync(workDir, { recursive: true });
            const [result] = await Promise.all([
              skill(b.id).run({
                video, videoPath: path.join(videosDir, video.name), dataDir, workDir, clipsDir, say: talk, signal, again,
                settings: { language: settings.language, clips: settings.clips, framing: settings.framing, perDay: settings.perDay, zone: settings.zone },
                taken: state.videos.flatMap(v => v.clips || []).flatMap(c => c.slot ? [c.slot.at] : []),
                exec: (cmd, args, o) => run(cmd, args, { ...o, signal }),
                ai: createAI({ key: groqKey(), base: aiBase, second: aiSecond, signal, say: talk })
              }),
              wait(pace / 2)
            ]);
            again = undefined; worked = true;
            if (b.id === 'editor') made += result.clips.length;
            const after = line[line.findIndex(x => x.id === b.id) + 1];
            remember(id, { ...result, next: after ? after.id : 'done' });
          } catch (e) {
            failed = true;
            if (!signal.aborted) { problems++; say(b.id, `Problem with ${video.name}: ${e.message}`); }
          } finally { b.status = 'free'; }
          scan();
          if (failed) break;
        }
      }
      const ready = made ? `${many(made, 'clip')} ready to watch, boss! ` : '';
      if (signal.aborted) say('manager', 'Stopped, boss.');
      else if (problems) say('manager', `${ready}${many(problems, 'video')} had a problem. Check the bot log.`);
      else if (noKey) say('manager', `${ready}The team needs your free Groq key to continue. Open Settings.`);
      else if (untrained.size) say('manager', `${ready || (worked ? 'Done, boss! ' : 'Nothing new to do. ')}${[...untrained].join(', ')} still needs training for the next step.`);
      else say('manager', ready ? `${ready}The posting plan is ready too.` : worked ? 'Done, boss!' : 'Nothing new to do, boss. Add a video, or post a clip from the plan.');
    } finally { state.mode = 'free'; job = null; changed(); }
  }

  // While the office is awake, the manager calls you when it is time to post.
  const called = new Set();
  function remind() {
    if (state.mode !== 'free') return;
    const due = state.videos.flatMap(v => (v.clips || []).filter(c => c.slot && !c.slot.posted && c.slot.at <= Date.now()).map(c => ({ v, c, id: `${v.id}/${c.n}/${c.slot.at}` }))).filter(d => !called.has(d.id));
    if (!due.length) return;
    for (const d of due) called.add(d.id);
    say('manager', due.length === 1 ? `Time to post clip ${due[0].c.n} of ${due[0].v.name}, boss!` : `${due.length} clips are waiting to be posted, boss!`, false);
  }

  async function runPractice() {
    state.mode = 'practice'; job = new AbortController();
    const { signal } = job;
    say('manager', 'Practice run, team! Walang totoong video dito.');
    await wait(pace);
    for (const r of line) {
      if (signal.aborted) break;
      const b = bot(r.id);
      b.status = 'working';
      say(r.id, r.practice[0]);
      await wait(pace);
      say(r.id, r.practice[1]);
      await wait(pace / 2);
      b.status = 'free'; changed();
    }
    say('manager', signal.aborted ? 'Practice stopped.' : 'Galing! That is how a real video will move.');
    state.mode = 'free'; job = null; changed();
  }

  // Big videos arrive in pieces, so a weak connection only repeats one piece.
  async function upload(req, res, rawName, query) {
    const name = path.basename(rawName.replace(/\\/g, '/')).replace(/[<>:"|?*\x00-\x1f]/g, '_');
    if (!VIDEO.test(name) || name.startsWith('.')) { req.resume(); return send(res, 415, { error: 'That is not a video file. Use MP4, MOV, MKV, WEBM, M4V or AVI.' }); }
    const id = query.get('id'), from = Number(query.get('from') || 0), size = Number(query.get('size') || 0);
    if (id && (!/^[0-9a-f-]{8,40}$/.test(id) || !Number.isSafeInteger(from) || from < 0 || !Number.isSafeInteger(size) || size < 1)) { req.resume(); return send(res, 400, { error: 'Bad upload' }); }
    const tmp = path.join(videosDir, `.${id || crypto.randomUUID()}.part`);
    const have = () => { try { return fs.statSync(tmp).size; } catch { return 0; } };
    try {
      if (id && from > have()) { req.resume(); return send(res, 409, { have: have() }); }
      if (from) fs.truncateSync(tmp, from);
      await pipeline(req, fs.createWriteStream(tmp, { flags: from ? 'a' : 'w' }));
      if (id && have() < size) return send(res, 200, { have: have() });
      if (id && have() > size) throw new Error('the size does not match. Try again.');
      const { name: base, ext } = path.parse(name);
      let final = name;
      for (let i = 2; fs.existsSync(path.join(videosDir, final)); i++) final = `${base}-${i}${ext}`;
      fs.renameSync(tmp, path.join(videosDir, final));
      scan();
      say('loader', `Received ${final}!`, false);
      send(res, 201, { name: final });
    } catch (e) {
      if (!id) fs.rmSync(tmp, { force: true });
      if (!res.destroyed) send(res, 500, { error: `Could not save the video: ${e.message}` });
    }
  }

  function send(res, code, body) {
    res.writeHead(code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  }
  function file(req, res, dir, name, download) {
    const full = path.join(dir, name);
    if (!full.startsWith(dir + path.sep)) return send(res, 404, { error: 'Not found' });
    fs.stat(full, (err, s) => {
      if (err || !s.isFile()) return send(res, 404, { error: 'Not found' });
      const head = { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes' };
      if (download) head['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(full)).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`;
      // iPhones only play a video when the server can send part of it.
      const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      let start = 0, end = s.size - 1, code = 200;
      if (r && (r[1] || r[2])) {
        start = r[1] ? Number(r[1]) : Math.max(0, s.size - Number(r[2])); if (r[1] && r[2]) end = Math.min(end, Number(r[2]));
        if (start > end) { res.writeHead(416, { 'content-range': `bytes */${s.size}` }); return res.end(); }
        code = 206; head['content-range'] = `bytes ${start}-${end}/${s.size}`;
      }
      res.writeHead(code, { ...head, 'content-length': s.size ? end - start + 1 : 0 });
      if (!s.size || req.method === 'HEAD') return res.end();
      pipeline(fs.createReadStream(full, { start, end }), res).catch(() => {});
    });
  }
  async function json(req) {
    let text = '';
    for await (const part of req) if ((text += part).length > 1e4) throw new Error('Too much text');
    const v = JSON.parse(text || '{}');
    return v && typeof v === 'object' ? v : {};
  }

  /* ---- the phone's own door: same Wi-Fi, and only with the secret link ---- */
  let door = null;
  const phoneInfo = () => {
    const port = door?.address()?.port;
    return { on: !!port, links: port ? addresses().map(ip => `http://${ip}:${port}/pair?key=${settings.phone}`) : [], cloud: !!cloudHost };
  };
  function closeDoor() { const d = door; door = null; if (!d) return Promise.resolve(); d.closeAllConnections(); return new Promise(r => d.close(r)); }
  async function openDoor() {
    if (door) return;
    settings.phone ||= crypto.randomBytes(18).toString('base64url'); write('settings.json', settings);
    const d = http.createServer((q, s) => handle(q, s, true).catch(() => { if (!s.headersSent) send(s, 500, { error: 'Something went wrong' }); })); d.requestTimeout = 0;
    await new Promise((ok, no) => { d.once('error', no); d.listen(phonePort, '0.0.0.0', ok); });
    door = d;
  }

  const cloudHost = env.CODESPACE_NAME && `${env.CODESPACE_NAME}-${env.PORT || 4747}.${env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev'}`.toLowerCase();
  function welcome(req, res, url, query, phone) {
    if (!phone) { // this computer, or your own private GitHub Codespace
      const host = (req.headers.host || '').toLowerCase();
      if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) || (cloudHost && host === cloudHost)) return true;
      send(res, 403, { error: 'Open the office at localhost.' }); return false;
    }
    if (url === '/pair') {
      if (!same(hash(query.get('key') || ''), hash(settings.phone))) { page(res, 'This link is old. Scan the new code on your computer.'); return false; }
      res.writeHead(302, { location: '/', 'set-cookie': `office=${hash(settings.phone)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=15552000` }); res.end(); return false;
    }
    const cookie = /(?:^|;\s*)office=([0-9a-f]{64})/.exec(req.headers.cookie || '')?.[1];
    if (cookie && same(cookie, hash(settings.phone))) return true;
    page(res, 'Press Phone in the office on your computer, then scan the code.'); return false;
  }
  const page = (res, text) => { res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>Agent Office</title><body style="font:18px system-ui;background:#140d28;color:#f8f2ff;padding:15vh 24px;text-align:center"><p>${text}</p>`); };

  async function handle(req, res, phone) {
    let url, query;
    try { const u = new URL(req.url, 'http://office'); url = decodeURIComponent(req.url.split('?')[0]); query = u.searchParams; } catch { return send(res, 400, { error: 'Bad address' }); }
    if (!welcome(req, res, url, query, phone)) return;
    const get = req.method === 'GET' || req.method === 'HEAD';
    if (!get && req.headers['x-office'] !== '1') return send(res, 403, { error: 'Not allowed' });

    if (get) {
      if (url === '/api/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
        res.write(`data: ${JSON.stringify(state)}\n\n`);
        listeners.add(res);
        const beat = setInterval(() => res.write(':\n\n'), 20000);
        return res.on('close', () => { clearInterval(beat); listeners.delete(res); });
      }
      if (url === '/api/state') return send(res, 200, state);
      if (url === '/api/phone') return send(res, 200, phone ? { guest: true } : phoneInfo());
      if (/^\/posters\/[0-9a-f]{12}\.jpg$/.test(url)) return file(req, res, dataDir, path.basename(url));
      const c = /^\/clips\/([0-9a-f]{12})\/(\d+)(-cover\.jpg|\.mp4|\.jpg)$/.exec(url);
      if (c) {
        const clip = state.videos.find(v => v.id === c[1])?.clips?.find(x => x.n === Number(c[2]));
        if (!clip) return send(res, 404, { error: 'Not found' });
        if (c[3] === '.jpg') return file(req, res, path.join(dataDir, c[1]), clip.n + '.jpg');
        return file(req, res, clipsDir, c[3] === '.mp4' ? clip.file : clip.thumb?.file || '-', query.has('save'));
      }
      return file(req, res, path.join(__dirname, 'public'), url === '/' ? 'index.html' : url.slice(1));
    }
    if (req.method === 'PUT' && url.startsWith('/api/videos/')) return upload(req, res, url.slice(12), query);
    if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });

    if (url === '/api/run' || url === '/api/practice') {
      if (state.mode !== 'free') return send(res, 409, { error: 'The team is already working.' });
      (url === '/api/run' ? runReal() : runPractice()).catch(e => say('manager', `Problem, boss: ${e.message}`));
      return send(res, 202, { ok: true });
    }
    if (url === '/api/stop') { job?.abort(); return send(res, 202, { ok: true }); }
    const again = /^\/api\/again\/([0-9a-f]{12})\/(?:(finder|editor)|(thumbs|writer)\/(\d+))$/.exec(url);
    if (again) {
      const v = state.videos.find(x => x.id === again[1]);
      if (state.mode !== 'free') return send(res, 409, { error: 'The team is working. Wait for them to finish.' });
      const who = again[2] || again[3], clip = Number(again[4]) || undefined, step = id => id === 'done' ? line.length : line.findIndex(b => b.id === id);
      const ready = v && step(v.next) >= step(who) && (clip ? v.clips?.some(c => c.n === clip) : who === 'editor' ? v.moments : v.words !== undefined);
      if (!ready) return send(res, 409, { error: 'This video is not ready for that yet. Press Run everything first.' });
      remember(v.id, { next: who }); scan();
      runReal({ id: v.id, clip }).catch(e => say('manager', `Problem, boss: ${e.message}`));
      return send(res, 202, { ok: true });
    }
    if (url === '/api/replan') { // new times for everything you have not posted
      if (state.mode !== 'free') return send(res, 409, { error: 'The team is working. Wait for them to finish.' });
      for (const v of state.videos) if (v.clips?.some(c => c.slot && !c.slot.posted)) {
        const late = line.findIndex(b => b.id === v.next), at = line.findIndex(b => b.id === 'scheduler');
        remember(v.id, { clips: v.clips.map(({ slot, ...c }) => slot?.posted ? { ...c, slot } : c), ...((late < 0 || late > at) && { next: 'scheduler' }) });
      }
      scan();
      runReal().catch(e => say('manager', `Problem, boss: ${e.message}`));
      return send(res, 202, { ok: true });
    }
    let body;
    try { body = await json(req); } catch { return send(res, 400, { error: 'Bad request' }); }
    const post = /^\/api\/post\/([0-9a-f]{12})\/(\d+)$/.exec(url);
    if (post) { // your own changes to a caption
      const v = state.videos.find(x => x.id === post[1]), clip = v?.clips?.find(c => c.n === Number(post[2]));
      if (!clip || typeof body.title !== 'string' || typeof body.text !== 'string') return send(res, 404, { error: 'Not found' });
      if (state.mode === 'work') return send(res, 409, { error: 'The team is working. Change this when they finish.' });
      const mine = { ...clip, post: { title: body.title.slice(0, 200), text: body.text.slice(0, 4000) } };
      if (clip.check) mine.check = skill('poster').check(mine, clipsDir);
      remember(v.id, { clips: v.clips.map(c => c === clip ? mine : c) }); scan();
      return send(res, 200, { ok: true });
    }
    const slot = /^\/api\/slot\/([0-9a-f]{12})\/(\d+)$/.exec(url);
    if (slot) { // you moved a clip, or you posted it
      const v = state.videos.find(x => x.id === slot[1]), clip = v?.clips?.find(c => c.n === Number(slot[2]));
      if (!clip?.slot) return send(res, 404, { error: 'Not found' });
      if (state.mode === 'work') return send(res, 409, { error: 'The team is working. Change this when they finish.' });
      const next = { ...clip.slot };
      if (Number.isSafeInteger(body.at) && body.at > 0 && body.at < 4e12) next.at = body.at;
      if (typeof body.posted === 'boolean') next.posted = body.posted ? Date.now() : undefined;
      remember(v.id, { clips: v.clips.map(c => c === clip ? { ...c, slot: next } : c) }); scan();
      if (body.posted) say('poster', `Clip ${clip.n} is posted. Congrats, boss!`, false);
      return send(res, 200, { ok: true });
    }
    if (url === '/api/settings') {
      if (LANGUAGES.includes(body.language)) settings.language = body.language;
      if (Number.isInteger(body.clips) && body.clips >= 1 && body.clips <= 10) settings.clips = body.clips;
      if (['whole', 'fill'].includes(body.framing)) settings.framing = body.framing;
      if ([1, 2, 3].includes(body.perDay)) settings.perDay = body.perDay;
      if (typeof body.zone === 'string') try { new Intl.DateTimeFormat('en', { timeZone: body.zone }); settings.zone = body.zone; } catch { /* keep the old one */ }
      if (typeof body.key === 'string') {
        if (phone) return send(res, 403, { error: 'Put the key in on your computer. Home Wi-Fi links are not encrypted.' });
        const key = body.key.trim();
        if (key) {
          if (!/^[\w-]{10,200}$/.test(key)) return send(res, 400, { error: 'That does not look like a Groq key. It starts with gsk_' });
          try { await createAI({ key, base: aiBase, second: aiSecond }).check(); } catch (e) { return send(res, 400, { error: e.message }); }
        }
        settings.key = key;
      }
      write('settings.json', settings); refresh();
      return send(res, 200, state.settings);
    }
    if (url === '/api/phone' && !phone) {
      try {
        if (body.renew) { await closeDoor(); settings.phone = null; }
        if (body.on) await openDoor(); else await closeDoor();
        settings.phoneOn = !!body.on; write('settings.json', settings);
      } catch (e) { return send(res, 500, { error: `Phone access could not start: ${e.message}` }); }
      return send(res, 200, phoneInfo());
    }
    send(res, 404, { error: 'Not found' });
  }

  const server = http.createServer((q, s) => handle(q, s, false).catch(() => { if (!s.headersSent) send(s, 500, { error: 'Something went wrong' }); }));
  server.requestTimeout = 0; // big videos over Wi-Fi take longer than the usual five minutes
  scan(); refresh();
  const timer = setInterval(() => { scan(); remind(); }, 3000);
  timer.unref();
  server.on('close', () => { clearInterval(timer); closeDoor(); });
  if (settings.phoneOn) openDoor().catch(e => say('manager', `Phone access could not start: ${e.message}`));
  return { server, state, phonePortForTest: () => door?.address()?.port };
}

module.exports = { createOffice };

if (require.main === module) {
  const port = Number(process.env.PORT) || 4747;
  const url = `http://localhost:${port}`;
  const { server } = createOffice();
  const open = () => {
    if (process.env.NO_OPEN || process.env.CODESPACES) return;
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
