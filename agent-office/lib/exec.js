const { execFile } = require('node:child_process');

const NO_FFMPEG = 'FFmpeg is not installed on this PC. See the README.';
// Runs a program and gives back what it printed. Stopping the team stops the program too.
module.exports = (cmd, args, { cwd, signal, encoding = 'utf8' } = {}) => new Promise((ok, no) => {
  execFile(cmd, args, { cwd, signal, encoding, maxBuffer: 2 ** 27, windowsHide: true }, (err, out, stderr) => {
    if (!err) return ok(out);
    if (err.name === 'AbortError') return no(err);
    if (err.code === 'ENOENT') return no(new Error(NO_FFMPEG));
    no(new Error(String(stderr).trim().split('\n').pop() || err.message));
  });
});
