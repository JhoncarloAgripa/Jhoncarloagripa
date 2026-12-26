// A stand-in for Groq, so tests use no key and no internet.
const http = require('node:http');
module.exports = async (t, { segments, moments, posts = asked => asked.map(clip => ({ clip, title: `Title ${clip}`, text: 'Ano sa tingin mo?', tags: ['#Kwento', 'pinoy vlog', 'fyp'] })), on = () => null }) => {
  const calls = [];
  const server = http.createServer(async (req, res) => {
    const parts = []; for await (const p of req) parts.push(p);
    const body = Buffer.concat(parts), url = req.url;
    calls.push({ url, body, key: req.headers.authorization });
    const send = (code, v, head = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...head }); res.end(JSON.stringify(v)); };
    const special = on(url, calls);
    if (special) return send(...special);
    if (url === '/models') return send(200, { data: [{ id: 'whisper-large-v3' }, { id: 'openai/gpt-oss-120b' }] });
    if (url === '/audio/transcriptions') {
      const words = segments.flatMap(s => { const w = s.text.trim().split(/\s+/), d = (s.end - s.start) / w.length; return w.map((word, i) => ({ word, start: s.start + i * d, end: s.start + (i + 1) * d })); });
      return send(200, { text: '', segments: segments.map(s => ({ no_speech_prob: 0, avg_logprob: -.2, ...s })), words });
    }
    const [rules, question] = JSON.parse(body).messages.map(m => m.content);
    const answer = rules.includes('"posts"') ? { posts: posts([...question.matchAll(/^Clip (\d+)/gm)].map(m => Number(m[1])), question) } : { moments };
    send(200, { choices: [{ message: { content: JSON.stringify(answer) } }] });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { base: `http://127.0.0.1:${server.address().port}`, calls };
};
