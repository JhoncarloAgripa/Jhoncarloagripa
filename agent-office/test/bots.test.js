const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createOffice } = require('../server');
const { join } = require('../bots/listener');
const { split, moments, best, loud } = require('../bots/finder');
const { captions, picture, safe } = require('../bots/editor');
const { measure, order, title } = require('../bots/thumbs');
const writer = require('../bots/writer');
const scheduler = require('../bots/scheduler');
const poster = require('../bots/poster');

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

test('Thumbnail Bot likes a clear picture better than a black or flat one', () => {
  const size = 40, make = f => { const b = Buffer.alloc(size * size * 3); for (let i = 0; i < size * size; i++) f(i).forEach((v, k) => { b[i * 3 + k] = v; }); return b; };
  const looks = [make(() => [0, 0, 0]), make(() => [120, 120, 120]), make(i => (i >> 2) % 2 ? [230, 120, 30] : [30, 60, 160])].map((b, at) => ({ at, ...measure(b, size) }));
  assert.equal(order(looks)[0], 2); assert.equal(order(looks).length, 3);
  assert.ok(!title('Hi {\\pos(0,0)} boss').includes('\\pos'));
});
test('Caption Bot asks again for a forgotten clip, and is honest when nobody talks', async t => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')); t.after(() => fs.rmSync(workDir, { recursive: true }));
  fs.writeFileSync(path.join(workDir, 'transcript.json'), JSON.stringify({ words: Array.from({ length: 40 }, (_, i) => [i, i + .5, `w${i}`]) }));
  const clips = [{ n: 1, start: 0, end: 20 }, { n: 2, start: 20, end: 40 }, { n: 3, start: 90, end: 110 }], asked = [], says = [];
  const post = clip => ({ clip, title: 'T' + clip, text: 'x', tags: 'pusa #aso' });
  const out = await writer.run({ video: { clips }, workDir, say: s => says.push(s), ai: { askJSON: async (_, q) => { asked.push(q); return { posts: [post(asked.length), post(77)] }; } } });
  assert.deepEqual(out.clips.map(c => c.post.title), ['T1', 'T2', '']);
  assert.ok(asked[0].includes('w0 w1') && !asked[1].includes('w0 w1') && !asked.join().includes('Clip 3'));
  assert.equal(out.clips[0].post.text, 'x\n\n#pusa #aso'); assert.match(says.at(-1), /1 clip has no talking/);
  await assert.rejects(writer.run({ video: { clips }, workDir, say() {}, ai: { askJSON: async () => ({}) } }), /did not write every caption/);
  assert.equal(writer.clean({ title: 'a', text: '' }), null);
});

test('Scheduler Bot never doubles a time, skips the past, and follows your time zone', async () => {
  const take = (g, n) => Array.from({ length: n }, () => new Date(g.next().value).toISOString());
  const from = Date.parse('2026-12-26T10:00:00Z'); // 6 PM in Manila
  assert.deepEqual(take(scheduler.slots('Asia/Manila', ['12:00', '19:00'], from, []), 3), ['2026-12-26T11:00:00.000Z', '2026-12-27T04:00:00.000Z', '2026-12-27T11:00:00.000Z']);
  assert.equal(take(scheduler.slots('Asia/Manila', ['12:00', '19:00'], from, [Date.parse('2026-12-26T10:30:00Z')]), 1)[0], '2026-12-27T04:00:00.000Z');
  // the clock changes in New York on 8 March 2026, and 7 PM stays 7 PM
  assert.deepEqual(take(scheduler.slots('America/New_York', ['19:00'], Date.parse('2026-03-07T12:00:00Z'), []), 2), ['2026-03-08T00:00:00.000Z', '2026-03-08T23:00:00.000Z']);
  const out = await scheduler.run({ video: { clips: [{ n: 1, slot: { at: 5, posted: 6 } }, { n: 2 }] }, say() {}, settings: { zone: 'Asia/Manila', perDay: 3 }, now: from });
  assert.deepEqual(out.clips[0].slot, { at: 5, posted: 6 }); assert.equal(new Date(out.clips[1].slot.at).toISOString(), '2026-12-26T11:00:00.000Z');
});
test('Posting Bot says which clip is not ready, and has no way to publish by itself', async t => {
  const clipsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')); t.after(() => fs.rmSync(clipsDir, { recursive: true }));
  fs.writeFileSync(path.join(clipsDir, 'a.mp4'), 'x'); const says = [], base = { file: 'a.mp4', start: 0, end: 20 };
  const { clips } = await poster.run({ video: { clips: [{ ...base, n: 1, post: { text: 'hi' } }, { ...base, n: 2, post: { text: '' } }] }, clipsDir, say: s => says.push(s) });
  assert.deepEqual(clips.map(c => c.check.length), [0, 1]); assert.match(says.at(-1), /check clip 2/);
  assert.ok(!/fetch|http|exec/.test(fs.readFileSync(path.join(__dirname, '../bots/poster.js'), 'utf8')));
});
test('the manager calls you when it is time to post', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')); fs.mkdirSync(path.join(root, 'videos')); fs.mkdirSync(path.join(root, 'data')); fs.mkdirSync(path.join(root, 'clips'));
  fs.writeFileSync(path.join(root, 'videos/v.mp4'), 'x'); fs.writeFileSync(path.join(root, 'clips/a.mp4'), 'x');
  const id = require('node:crypto').createHash('sha1').update('v.mp4:1').digest('hex').slice(0, 12), clip = (n, at, posted) => ({ n, file: 'a.mp4', start: 0, end: 20, slot: { at, posted } });
  fs.writeFileSync(path.join(root, 'data/videos.json'), JSON.stringify({ [id]: { next: 'done', clips: [clip(1, Date.now() - 1e3), clip(2, Date.now() + 9e9), clip(3, 5, 6)] } }));
  const o = createOffice({ root, env: {}, phonePort: 0 }); await new Promise(r => o.server.listen(0, '127.0.0.1', r));
  t.after(() => { o.server.close(); fs.rmSync(root, { recursive: true, force: true }); });
  await new Promise(r => setTimeout(r, 6500));
  assert.deepEqual(o.state.log.map(l => l.text), ['Time to post clip 1 of v.mp4, boss!']);
});
