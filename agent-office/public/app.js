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
    videos(); links(active?.id);
    if (picked) panel();
  }
  const status = b => b.status === 'working' ? el('span', { className: 'ready', textContent: 'Working now' }) : b.ready ? el('span', { className: 'ready', textContent: 'Ready' }) : el('span', { className: 'train', textContent: 'Needs training' });

  function videos() {
    const list = state.videos.map(v => {
      const next = bot(v.next)?.name;
      const facts = v.seconds ? `${clock(v.seconds)}, ${v.width}×${v.height}` : `${(v.size / 1048576).toFixed(1)} MB`;
      return el('div', { className: 'video' }, v.poster ? el('img', { src: '/posters/' + v.poster, alt: '' }) : el('i'), el('div', {}, el('b', { textContent: v.name, title: v.name }), el('span', { textContent: `${facts}. ${next ? 'Next: ' + next : 'Finished'}` })));
    });
    if (uploads) list.push(el('p', { className: 'soft', textContent: uploads }));
    $('videos').replaceChildren(...(list.length ? list : [el('p', { className: 'soft', textContent: 'No videos yet. Drag one anywhere onto this page.' })]));
  }

  function open(id) { picked = id; office.picked = id; $('panel').hidden = !id; if (id) { panel(); $('panel').querySelector('button').focus({ preventScroll: true }); } }
  function panel() {
    const b = bot(picked), had = $('panel').contains(document.activeElement);
    const close = el('button', { textContent: 'Close', onclick: () => { const t = teamButtons[picked]; open(null); t.focus(); } });
    $('panel').replaceChildren(portrait(b.id), el('h2', { textContent: b.name }), el('p', { textContent: b.job }), status(b),
      el('dl', {}, el('dt', { textContent: b.ready ? 'Works with' : 'Will work with' }), el('dd', { textContent: b.uses }), el('dt', { textContent: 'Last words' }), el('dd', { textContent: b.say || 'Nothing yet.' })),
      ...(b.ready ? [] : [el('p', { className: 'soft', textContent: 'This bot joins practice runs only. It has not learned the real job yet.' })]), close);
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
  async function give(files) {
    const problems = [];
    for (const f of files) {
      uploads = `Receiving ${f.name}...`; videos();
      try { const r = await api('PUT', '/api/videos/' + encodeURIComponent(f.name), f); if (!r.ok) problems.push(`${f.name}: ${(await r.json()).error}`); }
      catch { problems.push(`${f.name}: the office did not answer.`); }
    }
    uploads = problems.join(' '); videos();
  }
  let over = 0;
  const hasFiles = e => [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (hasFiles(e)) { over++; $('drop').hidden = false; } });
  addEventListener('dragleave', e => { if (hasFiles(e) && --over <= 0) { over = 0; $('drop').hidden = true; } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); over = 0; $('drop').hidden = true; give([...e.dataTransfer.files]); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && picked) open(null); });

  const live = new EventSource('/api/events');
  live.onmessage = e => { $('lost').hidden = true; const fresh = !state; state = JSON.parse(e.data); if (fresh) { first(); view(location.hash === '#canvas'); } if ((state.log.at(-1)?.n ?? 0) < seen) seen = 0; show(); };
  live.onerror = () => { $('lost').hidden = false; };
}
