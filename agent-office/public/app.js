// Buttons, bot log, canvas view: everything around the office.
{
  const $ = id => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const api = (method, url, body) => fetch(url, { method, body, headers: { 'x-office': '1' } });
  const FLOW = ['loader', 'listener', 'finder', 'editor', 'thumbs', 'writer', 'scheduler', 'poster'];
  let state = null, picked = null, seen = -1, uploads = '';
  const portraits = {}, nodes = {}, teamButtons = {};
  const portrait = id => { const c = el('canvas', { width: 18, height: 22 }); c.getContext('2d').drawImage(portraits[id], 0, 0); return c; };
  const office = new Office($('floor'), $('labels'), id => open(id));
  const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  const bot = id => state.bots.find(b => b.id === id);

  function first() {
    for (const b of state.bots) {
      portraits[b.id] = robot(b.color, b.id, { eyes: 'open' });
      office.add(b);
      const t = teamButtons[b.id] = el('button', { title: b.name, onclick: () => open(b.id) }, portrait(b.id));
      t.setAttribute('aria-label', b.name); $('team').append(t);
      const n = nodes[b.id] = el('button', { className: 'node' }, el('b', { textContent: b.name }), portrait(b.id), el('span', { textContent: b.job }), el('em'));
      $('board').append(n); drag(n, b.id);
    }
    $('manager').querySelector('canvas').getContext('2d').drawImage(portraits.manager, 0, 0);
    seen = state.log.at(-1)?.n ?? 0;
    place();
  }

  function show() {
    const busy = state.mode !== 'free', active = state.bots.find(b => b.status === 'working');
    office.setWork(busy, active?.id ?? null);
    for (const l of state.log) if (l.n > seen) { office.say(l.bot, l.text); seen = l.n; }
    $('run').textContent = busy ? 'Stop' : 'Run everything'; $('run').classList.toggle('stop', busy);
    $('practice').disabled = busy;
    document.querySelectorAll('[data-go]').forEach(b => { b.disabled = busy; });
    $('order').textContent = bot('manager').say || (state.videos.length ? 'Ready when you are, boss.' : 'Add a video, or press Practice run to see the team work.');
    for (const b of state.bots) {
      teamButtons[b.id].classList.toggle('on', b === active);
      nodes[b.id].classList.toggle('on', b === active);
      nodes[b.id].lastChild.replaceChildren(status(b));
    }
    const box = $('log'), low = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.replaceChildren(...(state.log.length ? state.log.map(l => el('p', {}, el('b', { textContent: bot(l.bot).name + ' ', style: `color:${bot(l.bot).color}` }, el('small', { textContent: new Date(l.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + (l.practice ? ', practice' : '') })), l.text)) : [el('p', { className: 'soft', textContent: 'Quiet so far.' })]));
    if (low) box.scrollTop = box.scrollHeight;
    videos(); plan(); extras(); links(active?.id);
    if (picked) panel();
  }
  const status = b => b.status === 'working' ? el('span', { className: 'ready', textContent: 'Working now' })
    : b.needs ? el('span', { className: 'train', textContent: b.needs === 'key' ? 'Needs your free key' : 'Needs training' }) : el('span', { className: 'ready', textContent: 'Ready' });

  let drawn = '';
  function videos() {
    const busy = state.mode !== 'free', now = JSON.stringify([state.videos, uploads, busy]);
    if (now === drawn) return;
    drawn = now;
    const list = state.videos.flatMap(v => {
      const next = bot(v.next)?.name;
      const facts = v.seconds ? `${clock(v.seconds)}, ${v.width}×${v.height}` : `${(v.size / 1048576).toFixed(1)} MB`;
      const out = [el('div', { className: 'video' }, v.poster ? el('img', { src: '/posters/' + v.poster, alt: '' }) : el('i'), el('div', {}, el('b', { textContent: v.name, title: v.name }), el('span', { textContent: `${facts}. ${next ? 'Next: ' + next : 'Finished'}` })))];
      if (v.clips?.length) {
        out.push(el('div', { className: 'clips' }, ...v.clips.map(c => { const b = el('button', { onclick: () => play(v, c) }, el('img', { src: c.thumb ? cover(v, c) : `/clips/${v.id}/${c.n}.jpg`, alt: '' }), el('span', { textContent: clock(c.end - c.start) })); b.setAttribute('aria-label', `Watch clip ${c.n}: ${c.hook || c.why}`); return b; })));
        const again = (what, text) => el('button', { textContent: text, disabled: busy, onclick: () => api('POST', `/api/again/${v.id}/${what}`) });
        out.push(el('div', { className: 'again' }, again('finder', 'Find new moments'), again('editor', 'Cut again')));
      }
      return out;
    });
    if (uploads) list.push(el('p', { className: 'soft', textContent: uploads, role: 'status' }));
    $('videos').replaceChildren(...(list.length ? list : [el('p', { className: 'soft', textContent: 'No videos yet. Press Add videos, or drag one onto this page.' })]));
  }

  /* the posting plan */
  const when = at => { const d = new Date(at), days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5), time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return `${days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}, ${time}`; };
  let planned = '';
  function plan() {
    const all = state.videos.flatMap(v => (v.clips || []).filter(c => c.slot).map(c => ({ v, c }))), busy = state.mode !== 'free';
    const left = all.filter(x => !x.c.slot.posted).sort((a, b) => a.c.slot.at - b.c.slot.at), done = all.length - left.length;
    const now = JSON.stringify([left, done, busy, new Date().toDateString(), left.filter(x => x.c.slot.at <= Date.now()).length]);
    if (now === planned) return;
    planned = now;
    $('planBox').hidden = !all.length; $('replan').disabled = busy; $('replan').hidden = !left.length;
    $('plan').replaceChildren(...left.map(({ v, c }) => {
      const due = c.slot.at <= Date.now();
      return el('button', { className: due ? 'plan due' : 'plan', onclick: () => play(v, c) }, el('img', { src: c.thumb ? cover(v, c) : `/clips/${v.id}/${c.n}.jpg`, alt: '' }),
        el('div', {}, el('b', { textContent: c.post?.title || c.hook || `Clip ${c.n} of ${v.name}` }), el('span', { textContent: (due ? 'Post now. Planned for ' : '') + when(c.slot.at) + (c.check?.length ? '. Needs a check' : '') })));
    }), ...(done ? [el('p', { className: 'soft', textContent: `${done} already posted.` })] : []));
  }
  setInterval(() => { if (state) plan(); }, 30000);
  $('replan').onclick = () => api('POST', '/api/replan');
  const local = at => new Date(at - new Date(at).getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
  const stamp = at => new Date(at).toISOString().replace(/[-:]|\.\d+/g, '');
  const reminder = (v, c) => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: `Post to TikTok: ${c.post?.title || c.hook || 'clip ' + c.n}`, dates: `${stamp(c.slot.at)}/${stamp(c.slot.at + 9e5)}`, details: `Clip ${c.n} of ${v.name}\nOpen the office: ${/^(localhost|127\.)/.test(location.hostname) ? 'on your computer' : location.origin}` });
  async function slot(change) {
    const w = watching;
    try { const r = await api('POST', `/api/slot/${w.id}/${w.n}`, JSON.stringify(change)); if (!r.ok) $('clipNote').textContent = (await r.json()).error; return r.ok; } catch { $('clipNote').textContent = 'The office did not answer.'; }
  }
  $('slotAt').onchange = () => { const at = new Date($('slotAt').value).getTime(); if (at) slot({ at }); };
  $('posted').onclick = async () => { const undo = watching.posted; if (await slot({ posted: !undo })) $('shareNote').textContent = undo ? 'Back in the plan.' : 'Nice! It is out of the plan.'; };

  /* watching a clip */
  let shared = null, watching = null;
  const cover = (v, c) => `/clips/${v.id}/${c.n}-cover.jpg?v=${c.thumb.at}`;
  // The thumbnail and the words can change while the window is open.
  function extras() {
    if (!watching) return;
    const v = state.videos.find(x => x.id === watching.id), c = v?.clips?.find(x => x.n === watching.n), busy = state.mode !== 'free';
    if (!c) return;
    $('cover').hidden = !c.thumb; $('post').hidden = !c.post;
    if (c.thumb && $('coverImg').getAttribute('src') !== cover(v, c)) { $('coverImg').src = cover(v, c); $('coverSave').href = cover(v, c) + '&save'; }
    const words = JSON.stringify(c.post);
    if (c.post && words !== watching.words) { watching.words = words; $('postTitle').value = c.post.title; $('postText').value = c.post.text; }
    $('when').hidden = $('posted').hidden = !c.slot;
    if (c.slot) {
      watching.posted = !!c.slot.posted;
      $('posted').textContent = c.slot.posted ? 'Not posted yet' : 'I posted it';
      if (watching.at !== c.slot.at) { watching.at = c.slot.at; $('slotAt').value = local(c.slot.at); }
      $('remind').href = reminder(v, c); $('slotCheck').textContent = (c.check || []).join(' ');
    }
    $('slotAt').disabled = $('posted').disabled = $('coverNew').disabled = $('postNew').disabled = busy;
    if (watching.busy && !busy) $('clipNote').textContent = bot('manager').say;
    else if (busy) $('clipNote').textContent = 'The team is working...';
    watching.busy = busy;
  }
  const redo = async who => { await savePost(); await api('POST', `/api/again/${watching.id}/${who}/${watching.n}`); };
  $('coverNew').onclick = () => redo('thumbs');
  $('postNew').onclick = () => redo('writer');
  let saving = Promise.resolve();
  function savePost() {
    const post = { title: $('postTitle').value, text: $('postText').value }, w = watching;
    if (!w?.words || JSON.stringify(post) === w.words) return saving;
    return saving = api('POST', `/api/post/${w.id}/${w.n}`, JSON.stringify(post)).then(async r => { if (r.ok) w.words = JSON.stringify(post); else $('clipNote').textContent = (await r.json()).error; }).catch(() => { $('clipNote').textContent = 'The office did not answer, so your change is not saved.'; });
  }
  $('postTitle').onchange = $('postText').onchange = savePost;
  async function copy(field, text) {
    try { await navigator.clipboard.writeText(field.value); } catch { field.select(); document.execCommand('copy'); } // home Wi-Fi pages have no clipboard
    $('clipNote').textContent = text;
  }
  $('postCopy').onclick = () => copy($('postText'), 'Copied. Paste it when you post the clip.');
  $('titleCopy').onclick = () => copy($('postTitle'), 'Title copied.');

  async function play(v, c) {
    watching = { id: v.id, n: c.n }; $('clipNote').textContent = $('shareNote').textContent = ''; $('coverImg').removeAttribute('src'); extras();
    const url = `/clips/${v.id}/${c.n}.mp4`;
    $('clip').src = url; $('clip').poster = `/clips/${v.id}/${c.n}.jpg`;
    $('clipTitle').textContent = c.hook || `Clip ${c.n}`; $('clipWhy').textContent = c.why;
    $('clipTime').textContent = `From ${clock(c.start)} to ${clock(c.end)} in ${v.name}`;
    $('save').href = url + '?save'; $('share').hidden = true; shared = null;
    $('player').showModal();
    $('studio').hidden = matchMedia('(pointer: coarse)').matches; // on a computer, TikTok's own website can post it
    if (!navigator.canShare) return; // phones allow this only on secure (https) pages
    try {
      const f = new File([await (await fetch(url)).blob()], `clip-${c.n}.mp4`, { type: 'video/mp4' });
      if ($('player').open && $('clip').src.endsWith(url) && navigator.canShare({ files: [f] })) { shared = f; $('share').hidden = false; $('studio').hidden = true; }
    } catch { /* Save still works */ }
  }
  $('share').onclick = async () => {
    const words = $('postText').value;
    if (words) navigator.clipboard?.writeText(words).catch(() => {});
    $('shareNote').textContent = words ? 'Description copied. Choose TikTok, paste it, and post. Then come back and press "I posted it".' : 'Choose TikTok and post. Then come back and press "I posted it".';
    try { await navigator.share({ files: [shared] }); }
    catch (e) { if (e.name !== 'AbortError') $('shareNote').textContent = 'Your phone could not share it. Press Save, then add the clip inside the TikTok app.'; }
  };
  $('player').onclose = () => { savePost(); watching = null; $('clip').pause(); $('clip').removeAttribute('src'); $('clip').load(); };
  document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });

  /* settings */
  const myZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  for (let i = 1; i <= 10; i++) $('clips').add(new Option(i, i));
  $('setOpen').onclick = () => {
    const s = state.settings;
    $('perDay').value = s.perDay; $('language').value = s.language; $('clips').value = s.clips; $('framing').value = s.framing;
    $('key').value = ''; $('key').placeholder = s.hasKey ? 'Saved. Type a new one to replace it.' : 'gsk_...'; $('setError').textContent = '';
    $('settings').showModal();
  };
  $('settings').querySelector('form').onsubmit = async e => {
    e.preventDefault();
    $('setSave').disabled = true; $('setSave').textContent = 'Saving...';
    try {
      const r = await api('POST', '/api/settings', JSON.stringify({ language: $('language').value, clips: Number($('clips').value), framing: $('framing').value, perDay: Number($('perDay').value), zone: myZone, ...($('key').value.trim() && { key: $('key').value }) }));
      if (r.ok) $('settings').close(); else $('setError').textContent = (await r.json()).error;
    } catch { $('setError').textContent = 'The office did not answer.'; }
    $('setSave').disabled = false; $('setSave').textContent = 'Save';
  };

  /* phone link */
  async function phone(body) {
    const r = await api(body ? 'POST' : 'GET', '/api/phone', body && JSON.stringify(body)), p = await r.json();
    $('phoneError').textContent = p.error || ''; if (p.error) return;
    $('phoneOpen').hidden = !!(p.guest || p.cloud); $('keyBox').hidden = !!p.guest; $('keyGuest').hidden = !p.guest;
    if (p.guest) return;
    $('phoneOff').hidden = p.on; $('phoneOn').hidden = !p.on; $('phoneNew').hidden = !p.on;
    $('phoneToggle').textContent = p.on ? 'Turn off' : 'Turn on'; $('phoneToggle').classList.toggle('go', !p.on); $('phoneToggle').onclick = () => phone({ on: !p.on });
    if (!p.on) return;
    if (!p.links.length) { $('phoneError').textContent = 'This computer is not on a Wi-Fi or home network.'; $('qr').replaceChildren(); $('phoneLinks').textContent = ''; return; }
    const q = qrcode(0, 'M'); q.addData(p.links[0]); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 24, scalable: true });
    $('phoneLinks').textContent = p.links.length > 1 ? `Not opening? Type this one instead: ${p.links[1]}` : p.links[0];
  }
  $('phoneOpen').onclick = () => { phone(); $('phone').showModal(); };
  $('phoneNew').onclick = () => phone({ on: true, renew: true });
  phone().catch(() => {});

  function open(id) { picked = id; office.picked = id; $('panel').hidden = !id; if (id) { panel(); $('panel').querySelector('button').focus({ preventScroll: true }); } }
  function panel() {
    const b = bot(picked), had = $('panel').contains(document.activeElement);
    const close = el('button', { textContent: 'Close', onclick: () => { const t = teamButtons[picked]; open(null); t.focus(); } });
    $('panel').replaceChildren(portrait(b.id), el('h2', { textContent: b.name }), el('p', { textContent: b.job }), status(b),
      el('dl', {}, el('dt', { textContent: b.needs === 'training' ? 'Will work with' : 'Works with' }), el('dd', { textContent: b.uses }), el('dt', { textContent: 'Last words' }), el('dd', { textContent: b.say || 'Nothing yet.' })),
      ...(b.needs === 'training' ? [el('p', { className: 'soft', textContent: 'This bot joins practice runs only. It has not learned the real job yet.' })] : []), el('div', { className: 'row' }, ...(b.needs === 'key' ? [el('button', { className: 'go', textContent: 'Add the free key', onclick: () => $('setOpen').click() })] : []), close));
    if (had) close.focus({ preventScroll: true });
  }

  /* canvas view */
  const tidySpots = () => ({ ...Object.fromEntries(FLOW.map((id, i) => { const row = i / 3 | 0, col = row % 2 ? 2 - i % 3 : i % 3; return [id, [40 + col * 325, 30 + row * 200]]; })), manager: [690, 430] });
  let spots = tidySpots();
  try { Object.assign(spots, JSON.parse(localStorage.getItem('office-canvas'))); } catch { /* start tidy */ }
  function place() { for (const id in nodes) { nodes[id].style.left = spots[id][0] + 'px'; nodes[id].style.top = spots[id][1] + 'px'; } links(office.active); }
  function links(active) {
    $('links').innerHTML = FLOW.slice(1).map((id, i) => {
      const a = nodes[FLOW[i]], b = nodes[id], c = n => [n.offsetLeft + n.offsetWidth / 2, n.offsetTop + n.offsetHeight / 2], [x1, y1] = c(a), [x2, y2] = c(b);
      const flat = Math.abs(x2 - x1) > Math.abs(y2 - y1), m = flat ? (x1 + x2) / 2 : (y1 + y2) / 2;
      return `<path class="${id === active ? 'live' : ''}" d="M${x1} ${y1}C${flat ? `${m} ${y1} ${m} ${y2}` : `${x1} ${m} ${x2} ${m}`} ${x2} ${y2}"/>`;
    }).join('');
  }
  function drag(n, id) {
    let from = null, far = 0;
    n.onpointerdown = e => { from = [e.clientX - spots[id][0], e.clientY - spots[id][1]]; far = 0; n.setPointerCapture(e.pointerId); };
    n.onpointermove = e => { if (!from) return; far += Math.abs(e.movementX) + Math.abs(e.movementY); if (far < 5) return; spots[id] = [Math.max(0, Math.min(730, e.clientX - from[0])), Math.max(0, Math.min(510, e.clientY - from[1]))]; place(); };
    n.onpointerup = n.onpointercancel = () => { from = null; if (far >= 5) try { localStorage.setItem('office-canvas', JSON.stringify(spots)); } catch { /* not saved */ } };
    n.onclick = () => { if (far < 5) open(id); far = 0; };
  }
  $('tidy').onclick = () => { spots = tidySpots(); try { localStorage.removeItem('office-canvas'); } catch { /* fine */ } place(); };
  function view(canvas) { $('canvas').hidden = !canvas; $('office').hidden = canvas; $('viewCanvas').setAttribute('aria-pressed', canvas); $('viewOffice').setAttribute('aria-pressed', !canvas); if (canvas) links(office.active); location.hash = canvas ? 'canvas' : ''; }
  $('viewCanvas').onclick = () => view(true); $('viewOffice').onclick = () => view(false);

  /* orders */
  $('run').onclick = () => api('POST', state.mode === 'free' ? '/api/run' : '/api/stop');
  $('practice').onclick = () => api('POST', '/api/practice');
  $('add').onclick = () => $('files').click();
  $('files').onchange = async e => { const list = [...e.target.files]; e.target.value = ''; await give(list); };
  document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => office.gather(b.dataset.go); });
  $('in').onclick = () => office.zoom(1.3); $('out').onclick = () => office.zoom(1 / 1.3); $('fit').onclick = () => office.fit();
  const PIECE = 8 * 1024 * 1024, rest = ms => new Promise(r => setTimeout(r, ms));
  const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function sendVideo(f) {
    const id = newId(); let from = 0, tries = 0;
    for (;;) {
      uploads = `Receiving ${f.name}: ${Math.floor(from / f.size * 100)}%. Keep this page open.`; videos();
      try {
        const r = await api('PUT', `/api/videos/${encodeURIComponent(f.name)}?id=${id}&from=${from}&size=${f.size}`, f.slice(from, from + PIECE)), a = await r.json();
        if (r.status === 201) return;
        if (a.have === undefined) throw Object.assign(new Error(a.error), { final: r.status < 500 });
        from = a.have; tries = 0;
      } catch (e) {
        if (e.final || ++tries > 6) throw e.final ? e : new Error('the connection was lost. Try again.');
        uploads = `Weak connection. Trying ${f.name} again...`; videos(); await rest(tries * 1500);
      }
    }
  }
  async function give(files) {
    const problems = [], lock = await navigator.wakeLock?.request('screen').catch(() => null);
    for (const f of files) {
      if (!f.size) { problems.push(`${f.name} is empty.`); continue; }
      try { await sendVideo(f); } catch (e) { problems.push(`${f.name}: ${e.message}`); }
    }
    lock?.release().catch(() => {});
    uploads = problems.join(' '); videos();
  }
  let over = 0;
  const hasFiles = e => [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (hasFiles(e)) { over++; $('drop').hidden = false; } });
  addEventListener('dragleave', e => { if (hasFiles(e) && --over <= 0) { over = 0; $('drop').hidden = true; } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); over = 0; $('drop').hidden = true; give([...e.dataTransfer.files]); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && picked && !document.querySelector('dialog[open]')) open(null); });

  const live = new EventSource('/api/events');
  live.onmessage = e => { $('lost').hidden = true; const fresh = !state; state = JSON.parse(e.data); if (fresh) { first(); if (state.settings.zone !== myZone) api('POST', '/api/settings', JSON.stringify({ zone: myZone })); view(location.hash === '#canvas'); } if ((state.log.at(-1)?.n ?? 0) < seen) seen = 0; show(); };
  live.onerror = () => { $('lost').hidden = false; };
}
