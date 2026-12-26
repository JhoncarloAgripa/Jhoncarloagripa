// Listener Bot: turns the talking into text, with the time of every word.
const fs = require('node:fs');
const path = require('node:path');

const PART = 600, EXTRA = 10; // ten-minute parts that overlap, so no word is cut in half
exports.needsKey = true;

exports.run = async ({ video, videoPath, workDir, exec, ai, say, settings }) => {
  if (!video.sound) { say('Walang sound, so nothing to write down.'); return { words: 0 }; }
  const saved = path.join(workDir, `parts-${settings.language}.json`);
  let parts = {};
  try { parts = JSON.parse(fs.readFileSync(saved, 'utf8')); } catch { /* nothing heard yet */ }

  const count = Math.max(1, Math.ceil((video.seconds - EXTRA) / PART));
  for (let i = 0; i < count; i++) {
    if (parts[i]) continue; // already heard before a pause
    say(count > 1 ? `Listening to part ${i + 1} of ${count}...` : 'Shh, nakikinig ako...');
    const sound = path.join(workDir, 'sound.m4a');
    await exec('ffmpeg', ['-v', 'error', '-y', '-ss', String(i * PART), '-t', String(PART + EXTRA), '-i', videoPath, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'aac', '-b:a', '48k', sound]);
    parts[i] = await ai.transcribe(sound, settings.language);
    fs.writeFileSync(saved, JSON.stringify(parts));
    fs.rmSync(sound, { force: true });
  }

  const transcript = join(parts, count);
  fs.writeFileSync(path.join(workDir, 'transcript.json'), JSON.stringify(transcript));
  say(transcript.words.length ? `Done! ${transcript.words.length} words written down.` : 'I heard no talking in this one.');
  return { words: transcript.words.length };
};

function join(parts, count) {
  const lines = [], words = [];
  for (let i = 0; i < count; i++) {
    const from = i ? EXTRA / 2 : -1, to = i < count - 1 ? PART + EXTRA / 2 : Infinity;
    const mine = x => { const middle = (x.start + x.end) / 2; return middle >= from && middle < to; };
    const at = t => Math.round((t + i * PART) * 100) / 100;
    const segments = (parts[i].segments || []).filter(s => s.text.trim() && !(s.no_speech_prob > .6 && s.avg_logprob < -.8));
    const real = w => segments.some(s => w.start < s.end + .3 && w.end > s.start - .3);
    for (const s of segments.filter(mine)) lines.push({ s: at(s.start), e: at(s.end), t: s.text.trim() });
    const heard = parts[i].words?.length ? parts[i].words.filter(real) : segments.flatMap(spread);
    for (const w of heard.filter(mine)) if (w.word.trim()) words.push([at(w.start), at(Math.max(w.end, w.start + .05)), w.word.trim()]);
  }
  return { lines, words };
}
// When only sentences have times, share the time between their words.
function spread(s) {
  const list = s.text.trim().split(/\s+/), step = (s.end - s.start) / list.length;
  return list.map((word, i) => ({ word, start: s.start + i * step, end: s.start + (i + 1) * step }));
}
exports.join = join;
