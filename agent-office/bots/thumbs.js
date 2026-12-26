// Thumbnail Bot: picks the clearest picture in each clip and puts a big title on it.
const fs = require('node:fs');
const path = require('node:path');

const FONT = path.join(__dirname, '..', 'fonts', 'Poppins-ExtraBold.ttf');
const LOOKS = 10, SMALL = 120; // pictures compared per clip, and how small they are while comparing

exports.run = async ({ video, videoPath, workDir, clipsDir, exec, say, settings, again }) => {
  const todo = video.clips.filter(c => again ? c.n === again : !c.thumb);
  const canWrite = / (ass) +V->V/.test(await exec('ffmpeg', ['-hide_banner', '-filters']));
  if (!canWrite && todo.length) say('This FFmpeg cannot draw text, so these thumbnails will have none. See the README.');
  fs.copyFileSync(FONT, path.join(workDir, 'caption-font.ttf'));

  const done = {};
  for (const [i, c] of todo.entries()) {
    say(todo.length > 1 ? `Designing thumbnail ${i + 1} of ${todo.length}...` : 'Mas malaki pa ang text...');
    let { times, pick = -1 } = c.thumb || {};
    if (!times) times = await rank(c);
    pick = (pick + 1) % times.length;
    fs.writeFileSync(path.join(workDir, 'thumb.ass'), title(c.hook));
    // The picture comes from your own video, not the clip, so no captions are in the way.
    await exec('ffmpeg', ['-v', 'error', '-y', '-ss', times[pick].toFixed(2), '-i', videoPath,
      '-filter_complex', design(video, settings.framing, canWrite && c.hook), '-map', '[v]', '-frames:v', '1', '-q:v', '2', 'thumb.jpg'], { cwd: workDir });
    const file = c.file.replace(/\.mp4$/, '.jpg');
    fs.copyFileSync(path.join(workDir, 'thumb.jpg'), path.join(clipsDir, file));
    done[c.n] = { file, times, pick, at: Date.now() };
  }
  for (const f of ['thumb.ass', 'thumb.jpg']) fs.rmSync(path.join(workDir, f), { force: true });
  say(todo.length ? `${todo.length} ${todo.length === 1 ? 'thumbnail' : 'thumbnails'} done!` : 'The thumbnails are already done.');
  return { clips: video.clips.map(c => done[c.n] ? { ...c, thumb: done[c.n] } : c) };

  async function rank(c) {
    const looks = [], length = c.end - c.start;
    for (let i = 0; i < LOOKS; i++) {
      const at = c.start + length * (i + .5) / LOOKS;
      const rgb = await exec('ffmpeg', ['-v', 'error', '-ss', at.toFixed(2), '-i', videoPath, '-frames:v', '1', '-vf', `scale=${SMALL}:${SMALL}`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { encoding: 'buffer' });
      if (rgb.length === SMALL * SMALL * 3) looks.push({ at, ...measure(rgb, SMALL) });
    }
    if (!looks.length) throw new Error('I could not take a picture from it.');
    return order(looks);
  }
};

// How sharp, how much contrast, how colourful, how bright.
function measure(rgb, size) {
  const light = new Float32Array(size * size); let sum = 0, colour = 0;
  for (let i = 0; i < light.length; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    sum += light[i] = .3 * r + .59 * g + .11 * b;
    colour += Math.max(r, g, b) - Math.min(r, g, b);
  }
  const bright = sum / light.length; let contrast = 0, sharp = 0;
  for (const v of light) contrast += (v - bright) ** 2;
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    const i = y * size + x;
    sharp += Math.abs(4 * light[i] - light[i - 1] - light[i + 1] - light[i - size] - light[i + size]);
  }
  return { bright, contrast: Math.sqrt(contrast / light.length), sharp: sharp / light.length, colour: colour / light.length };
}
// Best picture first. The next ones are used for "New picture".
function order(looks) {
  const top = k => Math.max(...looks.map(l => l[k]), 1);
  const most = { sharp: top('sharp'), contrast: top('contrast'), colour: top('colour') };
  const score = l => l.sharp / most.sharp + .6 * l.contrast / most.contrast + .4 * l.colour / most.colour - (l.bright < 45 || l.bright > 215 ? 1 : 0);
  return [...looks].sort((a, b) => score(b) - score(a)).map(l => Math.round(l.at * 100) / 100);
}

// Instagram and TikTok profiles cut off the top and bottom, so everything important stays between 240 and 1680.
function design(video, framing, write) {
  const tall = video.height / video.width >= 1.6, pop = 'eq=contrast=1.06:saturation=1.18';
  const back = tall || framing === 'fill'
    ? `[0:v:0]${pop},scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[p]`
    : `[0:v:0]${pop},split[a][b];[a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,gblur=sigma=10,colorchannelmixer=rr=.55:gg=.55:bb=.55,scale=1080:1920[back];`
      + '[b]scale=1080:860:force_original_aspect_ratio=increase,crop=1080:860[front];[back][front]overlay=0:250[p]';
  if (!write) return `${back};[p]setsar=1,format=yuvj420p[v]`;
  return `${back};color=black:s=54x96,format=rgba,geq=r=0:g=0:b=0:a='200*clip((Y-46)/26,0,1)',scale=1080:1920[dark];[p][dark]overlay=shortest=1,ass=thumb.ass:fontsdir=.,setsar=1,format=yuvj420p[v]`;
}

function title(hook) {
  const words = hook.replace(/[{}\\\r\n]/g, '').split(' ').filter(Boolean);
  const longest = words.reduce((a, b) => b.length > a.length ? b : a, '');
  const size = Math.round(Math.min(words.join(' ').length > 36 ? 135 : 180, 940 / Math.max(1, longest.length * .43)));
  const text = words.map(w => w === longest ? `{\\c&H2EB5FF&}${w}{\\c&HFFFFFF&}` : w).join(' ');
  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Title,Poppins ExtraBold,${size},&H00FFFFFF,&H00FFFFFF,&H00280D14,&H00000000,0,0,0,0,100,100,0,0,1,12,0,2,60,60,250,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,9:00:00.00,Title,,0,0,0,,${text}
`;
}
Object.assign(exports, { measure, order, title });
