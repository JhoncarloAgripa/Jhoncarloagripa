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
  const o = createOffice({ root, pace: 5, env: {}, phonePort: 0, ...extra });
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

test('Loader reads a real video, then the run asks for the free key', { skip: !hasFfmpeg }, async t => {
  const o = await office(t);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=d=2:s=640x360', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', path.join(o.root, 'videos', 'my clip.mp4')]);
  await o.call('POST', '/api/run'); await o.free();
  const v = o.state.videos[0];
  assert.equal(v.width, 640); assert.equal(v.sound, true); assert.equal(Math.round(v.seconds), 2); assert.equal(v.next, 'listener');
  assert.match(o.last().text, /needs your free Groq key/);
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

test('a big video arrives in pieces and can continue after a lost connection', async t => {
  const o = await office(t), id = 'a'.repeat(32), put = (from, body) => o.call('PUT', `/api/videos/big.mp4?id=${id}&from=${from}&size=9`, body);
  assert.deepEqual(await (await put(0, 'abc')).json(), { have: 3 });
  const early = await put(6, 'ghi');
  assert.equal(early.status, 409); assert.equal((await early.json()).have, 3);
  await put(3, 'dXX'); // sent twice after a lost answer
  assert.equal((await put(3, 'def')).status, 200);
  assert.equal((await put(6, 'ghi')).status, 201);
  assert.equal(fs.readFileSync(path.join(o.root, 'videos/big.mp4'), 'utf8'), 'abcdefghi');
});

test('a phone gets in only with the secret link, and never sees the link or sets the key', async t => {
  const o = await office(t);
  const on = await (await o.call('POST', '/api/phone', JSON.stringify({ on: true }))).json();
  assert.equal(on.on, true);
  const key = JSON.parse(fs.readFileSync(path.join(o.root, 'data/settings.json'))).phone;
  // the test machine may have no home network, so knock on the phone door directly
  const port = o.phonePortForTest();
  const door = `http://127.0.0.1:${port}`;
  assert.equal((await fetch(door + '/')).status, 401);
  assert.equal((await fetch(door + '/api/state')).status, 401);
  assert.equal((await fetch(door + '/pair?key=wrong', { redirect: 'manual' })).status, 401);
  const pair = await fetch(`${door}/pair?key=${key}`, { redirect: 'manual' });
  assert.equal(pair.status, 302);
  const headers = { cookie: pair.headers.get('set-cookie').split(';')[0], 'x-office': '1' };
  assert.equal((await fetch(door + '/api/state', { headers })).status, 200);
  assert.deepEqual(await (await fetch(door + '/api/phone', { headers })).json(), { guest: true });
  assert.equal((await fetch(door + '/api/settings', { method: 'POST', headers, body: '{"key":"gsk_aaaaaaaaaaaa"}' })).status, 403);
  assert.equal((await fetch(door + '/api/phone', { method: 'POST', headers, body: '{"on":false}' })).status, 404);
  assert.equal((await fetch(door + '/api/settings', { method: 'POST', headers: { cookie: headers.cookie }, body: '{}' })).status, 403);
  await o.call('POST', '/api/phone', JSON.stringify({ on: true, renew: true }));
  assert.equal((await fetch(`http://127.0.0.1:${o.phonePortForTest()}/api/state`, { headers })).status, 401);
  await o.call('POST', '/api/phone', '{"on":false}');
  assert.equal(o.phonePortForTest(), undefined);
});

test('a private Codespace address is welcome, a different one is not', async t => {
  const o = await office(t, { env: { CODESPACE_NAME: 'fluffy-robot', GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: 'app.github.dev' } });
  const ask = host => new Promise(r => http.get(o.url + '/api/state', { headers: { host } }, res => { res.resume(); r(res.statusCode); }));
  assert.equal(await ask('fluffy-robot-4747.app.github.dev'), 200);
  assert.equal(await ask('other-4747.app.github.dev'), 403);
});
