// Runs that go wrong or are stopped, in their own file so they run beside the quick tests.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createOffice } = require('../server');
const fakeGroq = require('./fake-groq');

const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

async function office(t, groq) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'office-'));
  const o = createOffice({ root, pace: 5, env: {}, phonePort: 0, aiBase: groq.base, aiSecond: 5 });
  await new Promise(r => o.server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${o.server.address().port}`;
  t.after(() => { o.server.closeAllConnections(); o.server.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const post = (p, body) => fetch(url + p, { method: 'POST', headers: { 'x-office': '1' }, body: body && JSON.stringify(body) });
  const free = async () => { for (let i = 0; i < 4000; i++) { await new Promise(r => setTimeout(r, 10)); if (o.state.mode === 'free') return; } throw new Error('still busy'); };
  const film = (name, seconds, size = '320x180') => execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `testsrc2=d=${seconds}:s=${size}:r=5`, '-f', 'lavfi', '-i', `sine=d=${seconds}`, '-shortest', '-preset', 'ultrafast', path.join(root, 'videos', name)]);
  return { ...o, root, url, post, free, film, last: () => o.state.log.at(-1).text };
}
const talk = Array.from({ length: 12 }, (_, i) => ({ start: i * 5, end: i * 5 + 4.5, text: `Ito ang linya number ${i} ng kwento.` }));

test('a wrong key is refused, and a used-up free limit says when to return', async t => {
  let limit = false;
  const groq = await fakeGroq(t, { segments: talk, moments: [], on: (url, calls) => calls.at(-1).key === 'Bearer gsk_wrongwrongwrong' ? [401, { error: {} }] : limit && url === '/audio/transcriptions' ? [429, {}, { 'retry-after': '1800' }] : null });
  const o = await office(t, groq);
  const bad = await o.post('/api/settings', { key: 'gsk_wrongwrongwrong' });
  assert.equal(bad.status, 400); assert.match((await bad.json()).error, /did not accept/); assert.equal(o.state.settings.hasKey, false);
  if (!hasFfmpeg) return;
  await o.post('/api/settings', { key: 'gsk_testtesttest' });
  o.film('a.mp4', 30); limit = true;
  await o.post('/api/run'); await o.free();
  assert.ok(o.state.log.some(l => /about 30 minutes/.test(l.text)));
});

test('Stop really stops the work', { skip: !hasFfmpeg }, async t => {
  const groq = await fakeGroq(t, { segments: talk, moments: [{ from: 0, to: 9, score: 9 }] });
  const o = await office(t, groq);
  await o.post('/api/settings', { key: 'gsk_testtesttest' });
  o.film('long.mp4', 60, '1280x720');
  await o.post('/api/run');
  while (o.state.bots.find(b => b.id === 'editor').status !== 'working') await new Promise(r => setTimeout(r, 5));
  await o.post('/api/stop'); await o.free();
  assert.equal(o.last(), 'Stopped, boss.'); assert.equal(o.state.videos[0].next, 'editor');
});
