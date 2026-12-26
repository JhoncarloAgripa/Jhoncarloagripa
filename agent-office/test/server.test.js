const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { createOffice } = require('../server');

async function office(t, extra) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'office-'));
  const o = createOffice({ root, pace: 5, ...extra });
  await new Promise(r => o.server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${o.server.address().port}`;
  t.after(() => { o.server.closeAllConnections(); o.server.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const call = (method, p, body) => fetch(url + p, { method, body, headers: { 'x-office': '1' } });
  const free = async () => { for (let i = 0; i < 400; i++) { await new Promise(r => setTimeout(r, 10)); if (o.state.mode === 'free') return; } throw new Error('still busy'); };
  return { ...o, root, url, call, free, last: () => o.state.log.at(-1) };
}
const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

test('serves the page and hides files outside it', async t => {
  const o = await office(t);
  assert.equal((await o.call('GET', '/')).status, 200);
  assert.equal((await o.call('GET', '/..%2fserver.js')).status, 404);
  assert.equal((await o.call('GET', '/%2e%2e%2f%2e%2e%2fpackage.json')).status, 404);
});

test('other websites cannot give orders', async t => {
  const o = await office(t);
  assert.equal((await fetch(o.url + '/api/practice', { method: 'POST' })).status, 403);
  const status = await new Promise(r => http.get(o.url + '/api/state', { headers: { host: 'evil.example' } }, res => { res.resume(); r(res.statusCode); }));
  assert.equal(status, 403);
});

test('saves videos safely and never overwrites one', async t => {
  const o = await office(t);
  assert.equal((await o.call('PUT', '/api/videos/a.mp4', 'one')).status, 201);
  assert.equal((await (await o.call('PUT', '/api/videos/a.mp4', 'two')).json()).name, 'a-2.mp4');
  assert.equal((await (await o.call('PUT', '/api/videos/..%2f..%2fescape.mp4', 'x')).json()).name, 'escape.mp4');
  assert.equal((await o.call('PUT', '/api/videos/run.exe', 'x')).status, 415);
  assert.deepEqual(fs.readdirSync(path.join(o.root, 'videos')).sort(), ['a-2.mp4', 'a.mp4', 'escape.mp4']);
  assert.equal(fs.readFileSync(path.join(o.root, 'videos/a.mp4'), 'utf8'), 'one');
  assert.equal(o.state.videos.length, 3);
});

test('a practice run uses every bot and saves nothing', async t => {
  const o = await office(t);
  assert.equal((await o.call('POST', '/api/practice')).status, 202);
  assert.equal((await o.call('POST', '/api/run')).status, 409);
  await o.free();
  assert.equal(new Set(o.state.log.map(l => l.bot)).size, 9);
  assert.ok(o.state.log.every(l => l.practice));
  assert.equal(fs.existsSync(path.join(o.root, 'data/videos.json')), false);
});

test('running with no videos says so', async t => {
  const o = await office(t);
  await o.call('POST', '/api/run'); await o.free();
  assert.match(o.last().text, /No videos yet/);
});

test('Loader reads a real video, then the run pauses at the first untrained bot', { skip: !hasFfmpeg }, async t => {
  const o = await office(t);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=d=2:s=640x360', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', path.join(o.root, 'videos', 'my clip.mp4')]);
  await o.call('POST', '/api/run'); await o.free();
  const v = o.state.videos[0];
  assert.equal(v.width, 640); assert.equal(v.sound, true); assert.equal(Math.round(v.seconds), 2); assert.equal(v.next, 'listener');
  assert.match(o.last().text, /Listener Bot still needs to be trained/);
  assert.equal((await o.call('GET', '/posters/' + v.poster)).status, 200);
});

test('a broken video is reported, and the team is free again', { skip: !hasFfmpeg }, async t => {
  const o = await office(t);
  await o.call('PUT', '/api/videos/bad.mp4', 'not a video');
  await o.call('POST', '/api/run'); await o.free();
  assert.match(o.last().text, /1 video had a problem/);
  assert.ok(o.state.log.some(l => l.bot === 'loader' && /Problem with bad.mp4/.test(l.text)));
  assert.ok(o.state.bots.every(b => b.status === 'free'));
});
