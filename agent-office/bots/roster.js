// The team, in the order a video moves through the office.
// A bot can work for real once bots/<id>.js exists. Until then it only joins practice runs.
module.exports = [
  { id: 'loader', name: 'Loader Bot', job: 'Receives your videos and checks them', uses: 'FFmpeg, free, no key needed', color: '#8fa3c7',
    practice: ['May bagong video, boss!', 'Video checked. Passing it on.'] },
  { id: 'listener', name: 'Listener Bot', job: 'Turns the talking into text with times', uses: 'Whisper on Groq, with your free key', color: '#9b6bff',
    practice: ['Shh, nakikinig ako...', 'Every word is written down.'] },
  { id: 'finder', name: 'Clip Finder', job: 'Picks the best moments and says why', uses: 'An AI model on Groq, with your free key', color: '#ffb52e',
    practice: ['Hinahanap ko ang best part...', 'Found 3 strong moments.'] },
  { id: 'editor', name: 'Video Editor', job: 'Cuts each clip to vertical and adds captions', uses: 'FFmpeg, free, no key needed', color: '#ff7a3d',
    practice: ['Cut, cut, cut!', '3 vertical clips are ready.'] },
  { id: 'thumbs', name: 'Thumbnail Bot', job: 'Designs a thumbnail for each clip', uses: 'FFmpeg, free, no key needed', color: '#ff5f9e',
    practice: ['Mas malaki pa ang text...', '3 thumbnails done.'] },
  { id: 'writer', name: 'Caption Bot', job: 'Writes titles, descriptions and hashtags', uses: 'An AI model on Groq, with your free key', color: '#3fc46b',
    practice: ['Nagsusulat ng hook...', 'Titles and descriptions done.'] },
  { id: 'scheduler', name: 'Scheduler Bot', job: 'Picks the day and time for each post', uses: 'Nothing extra', color: '#35b8e8',
    practice: ['Checking the calendar...', 'Slots picked: 7 AM, 3 PM, 9 PM.'] },
  { id: 'poster', name: 'Posting Bot', job: 'Gets clips ready for TikTok. You do the last tap', uses: 'The TikTok app on your phone', color: '#f0504f',
    practice: ['3, 2, 1...', 'Ready to launch. Waiting for your OK, boss.'] },
  { id: 'manager', name: 'Bot Manager', job: 'Gives the orders and reports problems to you', uses: 'Nothing extra', color: '#2fd0b0' }
];
