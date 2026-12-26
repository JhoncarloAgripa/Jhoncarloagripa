const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createOffice } = require('../server');
const fakeGroq = require('./fake-groq');
const { join } = require('../bots/listener');
const { split, moments, best, loud } = require('../bots/finder');
const { captions, picture, safe } = require('../bots/editor');

const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const lines = (n, long = 5) => Array.from({ length: n }, (_, i) => ({ s: i * long, e: i * long + long - .5, t: `line ${i}` }));

test('Listener joins parts without losing or repeating a word', () => {
  // the parts overlap from 600 to 610 seconds
  const part = list => ({ segments: list.map(([start, text]) => ({ start, end: start + 1, text, no_speech_prob: 0, avg_logprob: 0 })), words: list.map(([start, word]) => ({ start, end: start + 1, word })) });
  const out = join({ 0: part([[598, 'a'], [602, 'b'], [606, 'c']]), 1: part([[2, 'b'], [6, 'c'], [20, 'd']]) }, 2);
  assert.deepEqual(out.words.map(w => [w[0], w[2]]), [[598, 'a'], [602, 'b'], [606, 'c'], [620, 'd']]);
  assert.deepEqual(out.lines.map(l => l.t), ['a', 'b', 'c', 'd']);
});
test('Listener drops words Whisper made up in silence', () => {
  const s = { start: 0, end: 2, text: 'Thanks for watching!', no_speech_prob: .9, avg_logprob: -1.4 };
  assert.deepEqual(join({ 0: { segments: [s], words: [{ word: 'Thanks', start: 0, end: 1 }] } }, 1), { lines: [], words: [] });
});
test('Clip Finder reads every line of a long video', () => {
  const all = lines(1000).map(l => ({ ...l, t: 'x'.repeat(60) })), parts = split(all);
  assert.equal(parts[0][0], 0); assert.equal(parts.at(-1)[1], 1000);
  parts.slice(1).forEach((p, i) => assert.ok(p[0] < parts[i][1] && p[1] > parts[i][1]));
});
test('Clip Finder keeps clips between 15 and 60 seconds and ignores nonsense', () => {
  const l = lines(40), pick = (from, to) => moments({ moments: [{ from, to, score: 8 }] }, l, 0, 40, 200)[0];
  for (const [a, b] of [[0, 0], [3, 4], [2, 39], [39, 39]]) { const m = pick(a, b); assert.ok(m.end - m.start >= 14 && m.end - m.start <= 61, `${a}-${b}`); assert.ok(m.start >= 0 && m.end <= 200); }
  assert.deepEqual(moments({ moments: [{ from: 9, to: 2 }, { from: -1, to: 3 }, { from: 0, to: 99 }, { from: 'x' }] }, l, 0, 40, 200), []);
  assert.deepEqual(moments({}, l, 0, 40, 200), []); assert.deepEqual(moments(null, l, 0, 40, 200), []);
});
test('Clip Finder never picks the same moment twice', () => {
  const list = [{ start: 0, end: 30, score: 9 }, { start: 10, end: 40, score: 8 }, { start: 50, end: 80, score: 7 }];
  assert.deepEqual(best(list, 3, []).map(m => m.start), [0, 50]);
  assert.deepEqual(best(list, 3, [{ start: 0, end: 30 }]).map(m => m.start), [50]);
});
test('Clip Finder can find the loudest part', () => {
  const rate = 100, pcm = Buffer.alloc(120 * rate * 2);
  for (let i = 60 * rate; i < 90 * rate; i++) pcm.writeInt16LE(i % 2 ? 9000 : -9000, i * 2);
  assert.equal(best(loud(pcm, rate, 120), 1, [])[0].start, 60);
});
test('captions follow the clip time, and cannot be broken by strange words', () => {
  const ass = captions([[9, 10, 'before'], [10.5, 11, 'Hello'], [11, 11.4, '{\\pos(0,0)}boss'], [30, 31, 'after']], { start: 10, end: 20, hook: 'Wow {x}' });
  assert.match(ass, /Dialogue: 0,0:00:00\.50,0:00:01\.00,Word/);
  assert.ok(!/before|after|\\pos/.test(ass)); assert.match(ass, /Wow x/);
  assert.equal(safe('Ano?! <a>/b: "c"...'), 'Ano! ab c');
  assert.match(picture({ width: 1080, height: 1920 }, 'whole', true), /crop=1080:1920/);
});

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

test('one long video becomes vertical clips that a phone can play', { skip: !hasFfmpeg }, async t => {
  let busyOnce = true;
  const groq = await fakeGroq(t, { segments: talk, moments: [{ from: 0, to: 3, hook: 'Bakit ganito?', why: 'Strong start.', score: 9 }, { from: 6, to: 9, hook: 'Eto na', why: 'Funny.', score: 8 }],
    on: url => url === '/chat/completions' && busyOnce ? (busyOnce = false, [429, { error: { message: 'slow down' } }, { 'retry-after': '2' }]) : null });
  const o = await office(t, groq);
  assert.equal((await o.post('/api/settings', { key: 'gsk_testtesttest', clips: 2 })).status, 200);
  assert.ok(!JSON.stringify(await (await fetch(o.url + '/api/state')).json()).includes('gsk_'), 'the key is never sent to the page');
  o.film('My vlog.mp4', 60);
  await o.post('/api/run'); await o.free();
  const v = o.state.videos[0];
  assert.equal(v.next, 'thumbs', JSON.stringify(o.state.log)); assert.equal(v.clips.length, 2);
  assert.match(o.last(), /2 clips ready to watch.*Thumbnail Bot/);
  const sent = groq.calls.find(c => c.url === '/audio/transcriptions').body.toString('latin1');
  for (const field of ['timestamp_granularities[]', 'verbose_json', 'whisper-large-v3', 'sound.m4a']) assert.ok(sent.includes(field), field);

  const file = path.join(o.root, 'clips', v.clips[0].file);
  assert.equal(path.basename(file), 'clip 1 - Bakit ganito.mp4');
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file]));
  const pic = info.streams.find(s => s.codec_type === 'video');
  assert.deepEqual([pic.width, pic.height, pic.codec_name, pic.pix_fmt], [1080, 1920, 'h264', 'yuv420p']);
  assert.ok(Math.abs(info.format.duration - (v.clips[0].end - v.clips[0].start)) < .2);
  const part = await fetch(`${o.url}/clips/${v.id}/1.mp4`, { headers: { range: 'bytes=0-1' } });
  assert.equal(part.status, 206); assert.equal((await part.arrayBuffer()).byteLength, 2);
  assert.match((await fetch(`${o.url}/clips/${v.id}/1.mp4?save`)).headers.get('content-disposition'), /attachment/);

  // Cut again keeps the old files, and does not ask the AI again
  const asked = groq.calls.length;
  await o.post('/api/settings', { framing: 'fill' });
  await o.post(`/api/again/${v.id}/editor`); await o.free();
  assert.equal(groq.calls.length, asked);
  assert.equal(fs.readdirSync(path.dirname(file)).length, 4);
});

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
