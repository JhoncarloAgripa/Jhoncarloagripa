// Whole runs with real FFmpeg work, in their own file so they run beside the quick tests.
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
  assert.equal(v.next, 'done', JSON.stringify(o.state.log)); assert.equal(v.clips.length, 2);
  assert.match(o.last(), /2 clips ready to watch.*posting plan is ready/);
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

  // every clip has a full-size thumbnail and a caption
  for (const c of v.clips) {
    const jpg = path.join(o.root, 'clips', c.thumb.file);
    const size = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', jpg])).streams[0];
    assert.deepEqual([size.width, size.height], [1080, 1920]);
    assert.ok(c.thumb.times.every(t => t >= c.start && t <= c.end));
    assert.deepEqual(c.post, { title: `Title ${c.n}`, text: 'Ano sa tingin mo?\n\n#Kwento #pinoyvlog' });
  }
  assert.equal((await fetch(`${o.url}/clips/${v.id}/1-cover.jpg`)).headers.get('content-type'), 'image/jpeg');

  // your own words are kept when only the picture changes, and the other clip is left alone
  assert.equal((await o.post(`/api/post/${v.id}/1`, { title: 'Mine', text: 'My words' })).status, 200);
  const before = o.state.videos[0].clips, talked = groq.calls.length;
  await o.post(`/api/again/${v.id}/thumbs/1`); await o.free();
  let now = o.state.videos[0].clips;
  assert.equal(now[0].thumb.pick, 1); assert.deepEqual(now[0].post, { title: 'Mine', text: 'My words' });
  assert.deepEqual(now[1], before[1]); assert.equal(groq.calls.length, talked);
  await o.post(`/api/again/${v.id}/writer/1`); await o.free();
  now = o.state.videos[0].clips;
  assert.equal(now[0].post.title, 'Title 1'); assert.deepEqual(now[1], before[1]);
  assert.match(groq.calls.at(-1).body.toString(), /clearly different from this one: Mine/);
  assert.equal((await o.post(`/api/again/${v.id}/thumbs/9`)).status, 409);

  // the plan: one a day at 7 PM in Manila, even though the server's clock is elsewhere
  const hour = at => new Date(at).toLocaleTimeString('en-US', { timeZone: 'Asia/Manila' });
  assert.deepEqual(now.map(c => hour(c.slot.at)), ['7:00:00 PM', '7:00:00 PM']);
  assert.equal(now[1].slot.at - now[0].slot.at, 864e5);
  assert.deepEqual(now[0].check, []);
  // you move one clip and post the other, then ask for new times
  const at = Date.now() + 5 * 864e5;
  assert.equal((await o.post(`/api/slot/${v.id}/2`, { at })).status, 200);
  assert.equal(o.state.videos[0].clips[1].slot.at, at);
  await o.post(`/api/slot/${v.id}/1`, { posted: true });
  await o.post(`/api/post/${v.id}/2`, { title: 'T', text: ' ' });
  assert.match(o.state.videos[0].clips[1].check.join(), /needs a description/);
  await o.post(`/api/post/${v.id}/2`, { title: 'T', text: 'Kept' });
  assert.deepEqual(o.state.videos[0].clips[1].check, []);
  await o.post('/api/replan'); await o.free();
  now = o.state.videos[0].clips;
  assert.ok(now[0].slot.posted); assert.ok(!now[1].slot.posted); assert.equal(hour(now[1].slot.at), '7:00:00 PM');
  assert.equal((await o.post(`/api/slot/${v.id}/9`, { posted: true })).status, 404);

  // Cut again keeps the old files, and does not listen or choose again
  const heard = () => groq.calls.filter(c => c.url === '/audio/transcriptions' || c.body.includes('moments')).length, asked = heard();
  await o.post('/api/settings', { framing: 'fill' });
  await o.post(`/api/again/${v.id}/editor`); await o.free();
  assert.equal(heard(), asked);
  assert.equal(fs.readdirSync(path.dirname(file)).filter(f => f.endsWith('.mp4')).length, 4);
  assert.ok(o.state.videos[0].clips.every(c => c.thumb && c.post && c.slot && c.check));
  assert.ok(o.state.videos[0].clips[0].slot.posted, 'a posted clip is not planned twice');
  assert.equal(o.state.videos[0].clips[1].post.text, 'Kept');
});
