// Posting Bot: checks that each clip is ready for TikTok. You do the last tap yourself, in the TikTok app:
// TikTok does not let personal tools publish by themselves.
const fs = require('node:fs');
const path = require('node:path');

const MOST_MB = 280, MOST_WORDS = 4000;

function check(c, clipsDir) {
  const list = [];
  if (fs.statSync(path.join(clipsDir, c.file)).size > MOST_MB * 1048576) list.push('The file is very big for TikTok on a phone.');
  if (c.end - c.start < 3) list.push('It is shorter than 3 seconds.');
  if (!c.post?.text.trim()) list.push('It still needs a description.');
  else if (c.post.text.length > MOST_WORDS) list.push('The description is too long for TikTok.');
  return list;
}
exports.check = check;

exports.run = async ({ video, clipsDir, say }) => {
  say('3, 2, 1... checking everything.');
  const clips = video.clips.map(c => ({ ...c, check: check(c, clipsDir) }));
  const waiting = clips.filter(c => !c.slot?.posted), fix = waiting.filter(c => c.check.length);
  say(fix.length ? `Please check ${fix.map(c => 'clip ' + c.n).join(', ')} before posting, boss.` : waiting.length ? `${waiting.length} ${waiting.length === 1 ? 'clip is' : 'clips are'} waiting for your OK, boss.` : 'Everything here is already posted.');
  return { clips };
};
