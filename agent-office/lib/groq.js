// Talks to Groq: speech to text, and picking moments. It works with a free key.
const fs = require('node:fs');
const path = require('node:path');

const LISTEN = ['whisper-large-v3', 'whisper-large-v3-turbo'];
const THINK = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const LONGEST_WAIT = 120; // seconds

function pause(ms, signal) {
  return new Promise((ok, no) => {
    if (signal?.aborted) return no(signal.reason);
    const t = setTimeout(() => { signal?.removeEventListener('abort', end); ok(); }, ms);
    const end = () => { clearTimeout(t); no(signal.reason); };
    signal?.addEventListener('abort', end, { once: true });
  });
}

module.exports = function createAI({ key, base = 'https://api.groq.com/openai/v1', signal, say = () => {}, second = 1000 }) {
  let models;

  async function request(url, body, tries = 5) {
    for (let i = 1; ; i++) {
      let res;
      try {
        res = await fetch(base + url, {
          method: body ? 'POST' : 'GET', signal,
          headers: { authorization: `Bearer ${key}`, ...(typeof body === 'string' && { 'content-type': 'application/json' }) },
          body: typeof body === 'function' ? body() : body
        });
      } catch (e) {
        if (signal?.aborted) throw e;
        if (i >= 3) throw new Error('I cannot reach Groq. Check the internet connection.');
        await pause(i * 2 * second, signal); continue;
      }
      if (res.ok) return res.json();
      const problem = (await res.json().catch(() => null))?.error || {};
      if (res.status === 401) throw new Error('Groq did not accept your key. Put in a new one in Settings.');
      if (res.status === 429 || res.status >= 500) {
        const wait = Number(res.headers.get('retry-after')) || i * 5;
        if (wait > LONGEST_WAIT) throw new Error(`Your free Groq limit is used up for now. Press Run everything again in about ${Math.ceil(wait / 60)} minutes.`);
        if (i >= tries) throw new Error('Groq is too busy right now. Try again in a few minutes.');
        if (wait > 8) say(`Free limit reached. Waiting ${Math.ceil(wait)} seconds...`);
        await pause((wait + .5) * second, signal); continue;
      }
      if (problem.code === 'json_validate_failed' && i < 3) continue;
      throw new Error(`Groq said: ${problem.message || 'error ' + res.status}`);
    }
  }
  // Model names change over the years, so take the best one Groq still offers.
  async function choose(wanted) {
    models ??= (await request('/models')).data.map(m => m.id);
    const found = wanted.find(m => models.includes(m));
    if (!found) throw new Error(`Groq no longer offers ${wanted[0]}. This bot needs an update.`);
    return found;
  }

  return {
    check: async () => { await request('/models', null, 2); },
    async transcribe(file, language) {
      const model = await choose(LISTEN), sound = await fs.promises.readFile(file);
      return request('/audio/transcriptions', () => {
        const form = new FormData();
        form.append('file', new Blob([sound]), path.basename(file));
        form.append('model', model);
        form.append('response_format', 'verbose_json');
        form.append('timestamp_granularities[]', 'word');
        form.append('timestamp_granularities[]', 'segment');
        form.append('temperature', '0');
        if (language && language !== 'auto') form.append('language', language);
        return form;
      });
    },
    async askJSON(system, user) {
      const model = await choose(THINK);
      const body = JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], response_format: { type: 'json_object' }, temperature: .4, max_completion_tokens: 2000, reasoning_effort: 'low' });
      for (let i = 1; ; i++) {
        const answer = await request('/chat/completions', body);
        try { return JSON.parse(answer.choices[0].message.content); }
        catch { if (i === 3) throw new Error('The AI gave an answer I could not read. Try again.'); }
      }
    }
  };
};
