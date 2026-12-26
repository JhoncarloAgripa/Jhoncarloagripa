// Video Editor: cuts each moment to a vertical clip with word-by-word captions.
const fs = require('node:fs');
const path = require('node:path');

const FONT = path.join(__dirname, '..', 'fonts', 'Poppins-ExtraBold.ttf');

exports.run = async ({ video, videoPath, workDir, clipsDir, exec, say, settings }) => {
  let words = [];
  try { words = JSON.parse(fs.readFileSync(path.join(workDir, 'transcript.json'), 'utf8')).words; } catch { /* no talking */ }
  const canWrite = / (ass) +V->V/.test(await exec('ffmpeg', ['-hide_banner', '-filters']));
  if (!canWrite) say('This FFmpeg cannot draw captions, so these clips will have none. See the README.');
  fs.copyFileSync(FONT, path.join(workDir, 'caption-font.ttf'));

  const folder = safe(path.parse(video.name).name) || video.id, dir = path.join(clipsDir, folder);
  fs.mkdirSync(dir, { recursive: true });
  const clips = [];
  for (const [i, m] of video.moments.entries()) {
    say(`Cutting clip ${i + 1} of ${video.moments.length}...`);
    const length = m.end - m.start;
    fs.writeFileSync(path.join(workDir, 'captions.ass'), captions(words, m));
    // Run inside the work folder: plain file names avoid trouble with Windows paths.
    await exec('ffmpeg', ['-v', 'error', '-y', '-ss', m.start.toFixed(2), '-t', length.toFixed(2), '-i', videoPath,
      '-filter_complex', picture(video, settings.framing, canWrite), '-map', '[v]', '-map', '0:a:0?',
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '160k', '-ac', '2',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-movflags', '+faststart', '-map_metadata', '-1', 'clip.mp4'], { cwd: workDir });
    await exec('ffmpeg', ['-v', 'error', '-y', '-ss', String(Math.min(1, length / 2)), '-i', 'clip.mp4', '-frames:v', '1', '-vf', 'scale=270:-2', 'clip.jpg'], { cwd: workDir });
    const title = safe(m.hook).slice(0, 40).trim();
    let n = 0, name;
    do name = `clip ${++n}${title ? ' - ' + title : ''}`; while (fs.readdirSync(dir).some(f => f.startsWith(`clip ${n}.`) || f.startsWith(`clip ${n} -`)));
    fs.copyFileSync(path.join(workDir, 'clip.mp4'), path.join(dir, name + '.mp4'));
    fs.copyFileSync(path.join(workDir, 'clip.jpg'), path.join(workDir, `${n}.jpg`));
    // the same moment keeps its description, its time and whether it was posted
    const { post, slot } = (video.clips || []).find(c => c.start === m.start && c.end === m.end) || {};
    clips.push({ post, slot, n, file: `${folder}/${name}.mp4`, start: m.start, end: m.end, hook: m.hook, why: m.why });
  }
  for (const f of ['clip.mp4', 'clip.jpg', 'captions.ass']) fs.rmSync(path.join(workDir, f), { force: true });
  say(`${clips.length} vertical ${clips.length === 1 ? 'clip is' : 'clips are'} ready!`);
  return { clips };
};

const safe = s => s.normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80).trim();

function picture(video, framing, write) {
  const tall = video.height / video.width >= 1.6;
  const end = `${write ? ',ass=captions.ass:fontsdir=.' : ''},setsar=1,fps=30,format=yuv420p[v]`;
  if (tall || framing === 'fill') return `[0:v:0]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920${end}`;
  return '[0:v:0]split[a][b];[a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,gblur=sigma=10,colorchannelmixer=rr=.6:gg=.6:bb=.6,scale=1080:1920[back];'
    + `[b]scale=1080:1920:force_original_aspect_ratio=decrease[front];[back][front]overlay=(W-w)/2:(H-h)/2${end}`;
}

const time = t => { const c = Math.max(0, Math.round(t * 100)); return `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
const plain = s => s.replace(/[{}\\\r\n]/g, '');

function captions(words, { start, end, hook }) {
  const length = end - start;
  const mine = words.filter(([s, e]) => (s + e) / 2 >= start && (s + e) / 2 < end).map(([s, e, w]) => ({ s: Math.max(0, s - start), e: Math.min(length, e - start), w: plain(w) })).filter(w => w.w);
  const groups = [];
  for (const w of mine) {
    const g = groups.at(-1), last = g?.at(-1);
    if (!g || g.length >= 3 || w.s - last.e > .6 || /[.!?]$/.test(last.w) || g.reduce((n, x) => n + x.w.length + 1, w.w.length) > 18) groups.push([w]); else g.push(w);
  }
  const events = [];
  if (hook) events.push(`Dialogue: 1,${time(0)},${time(Math.min(3.5, length))},Hook,,0,0,0,,{\\fad(120,180)}${plain(hook)}`);
  groups.forEach((g, i) => g.forEach((w, j) => {
    const next = g[j + 1]?.s ?? Math.min(w.e + .4, groups[i + 1]?.[0].s ?? length, length);
    if (next - w.s < .01) return;
    events.push(`Dialogue: 0,${time(w.s)},${time(next)},Word,,0,0,0,,${g.map((x, k) => k === j ? `{\\c&H2EB5FF&}${x.w}{\\c&HFFFFFF&}` : x.w).join(' ')}`);
  }));
  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Word,Poppins ExtraBold,108,&H00FFFFFF,&H00FFFFFF,&H00280D14,&H00000000,0,0,0,0,100,100,0,0,1,8,0,2,70,70,440,1
Style: Hook,Poppins ExtraBold,76,&H00280D14,&H00280D14,&H00FFFFFF,&H00FFFFFF,0,0,0,0,100,100,0,0,3,18,0,8,110,110,330,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join('\n')}
`;
}
Object.assign(exports, { captions, picture, safe });
