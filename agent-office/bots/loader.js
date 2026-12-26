// Loader Bot: reads the video's details and saves one frame as its picture.
const path = require('node:path');

exports.run = async ({ video, videoPath, dataDir, exec, say }) => {
  say(`Checking ${video.name}...`);
  const out = await exec('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', videoPath]);
  const info = JSON.parse(out);
  const picture = info.streams.find(s => s.codec_type === 'video');
  if (!picture) throw new Error(`${video.name} has no picture in it.`);
  const seconds = Number(info.format.duration) || 0;
  // phones film sideways and add a note to turn the picture
  const turn = Math.abs((picture.side_data_list || []).find(d => d.rotation !== undefined)?.rotation ?? (Number(picture.tags?.rotate) || 0));
  const [width, height] = turn % 180 === 90 ? [picture.height, picture.width] : [picture.width, picture.height];
  const poster = `${video.id}.jpg`;
  await exec('ffmpeg', ['-v', 'error', '-y', '-ss', String(seconds / 4), '-i', videoPath, '-frames:v', '1', '-vf', 'scale=320:-2', path.join(dataDir, poster)]);
  const sound = info.streams.some(s => s.codec_type === 'audio');
  say(sound ? `${video.name} is good. Passing it on.` : `${video.name} has no sound, so there is nothing to listen to.`);
  return { seconds, width, height, sound, poster };
};
