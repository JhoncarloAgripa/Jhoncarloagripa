// The living part of the office: where bots stand, walk, sit and talk.
const HOME = { listener: [2.5, 2], finder: [7.5, 2], editor: [12, 2], thumbs: [17.4, 2], loader: [2, 7.5], writer: [2, 12.4], scheduler: [2, 17.5], poster: [17.3, 9.3], manager: [9.1, 7.8] };
const SPOTS = {
  bar: [[8.2, 15.4, 9, -1, 0], [8.2, 16.7, 9, -1, 0], [8.2, 18, 9, -1, 0]],
  sofa: [[12.7, 13.4, 9, 0, 1], [13.6, 13.4, 9, 0, 1], [14.5, 13.4, 9, 0, 1], [11.2, 15.4, 7, 1, 0], [11.9, 17.6, 7, 0, -1], [15.6, 16.9, 7, -1, 0]],
  arcade: [[18.8, 14.4, 0, 0, -1], [18.8, 17, 0, 0, -1]],
  table: [[11.9, 8.4, 0, 1, 0], [16.2, 8.4, 0, -1, 0]],
  floor: [[8, 12.2, 0, 1, 0], [9.2, 12.2, 0, -1, 0], [13.8, 11.4, 0, 0, 1], [12.4, 11.4, 0, 1, 0], [16.6, 18.4, 0, 0, 1]]
};
const MEETING = [[7, 10.6], [8, 11], [9.1, 11.2], [10.2, 11], [11.2, 10.4], [7.4, 11.9], [9, 12.3], [10.7, 11.9]];
const CHIKA = {
  bar: [['Kape muna bago mag-render.', 'Pang-ilan mo na yan?', 'Hindi ko na binibilang.'], ['May libreng kape daw.', 'Saan?', 'Dito. Kahapon pa yan.'], ['Boss said "quick edit" lang.', 'Uh oh.', 'Order na ako ng extra shot.']],
  sofa: [['Break lang, five minutes.', 'Five minutes din yan kanina.', 'Consistent ako, eh.'], ['Ano ang pinakamagandang hook?', '"Libreng pagkain."', 'Ay, napa-stop ako.'], ['Napanood mo yung clip kahapon?', 'Tatlong beses!', 'Views na natin yan.']],
  arcade: [['Combo!', 'Uy, cheat yan!'], ['Isa pang game, promise.', 'Sabi mo yan kanina.']],
  table: [['Service ko!', 'Lagpas! Point ko yan.', 'Robot ako, hindi ako nagkakamali.'], ['Talo, mag-aayos ng folder.', 'Yung final_FINAL_v7?', 'Ay, ayoko na maglaro.']],
  floor: [['Sino ang nag-off ng ilaw kagabi?', 'Akala ko ikaw.', '...tara na sa desk.'], ['Wala pang video si boss.', 'Shh, baka marinig ka.'], ['Vertical o horizontal?', 'Vertical, siyempre!']]
};
const pick = a => a[Math.random() * a.length | 0];
const calm = matchMedia('(prefers-reduced-motion: reduce)');

class Office {
  constructor(canvas, layer, onPick) {
    Object.assign(this, { canvas, layer, onPick, bots: new Map(), cam: null, reel: null, active: null, busy: false, hover: null, picked: null, talking: 0, hold: 0 });
    Object.assign(this, buildOffice());
    this.buf = document.createElement('canvas'); this.buf.width = W; this.buf.height = H;
    this.blocked = new Uint8Array(1600);
    const block = (x0, y0, x1, y1) => { for (let x = Math.floor(x0 * 2); x < Math.ceil(x1 * 2 - .01); x++) for (let y = Math.floor(y0 * 2); y < Math.ceil(y1 * 2 - .01); y++) if (x >= 0 && y >= 0 && x < 40 && y < 40) this.blocked[y * 40 + x] = 1; };
    this.things.forEach(t => { if (!t.soft) block(t.area[0], t.area[1], t.area[0] + t.area[2], t.area[1] + t.area[3]); });
    this.controls();
    new ResizeObserver(() => { this.size(); if (!this.moved) this.fit(); }).observe(canvas.parentElement);
    this.size(); this.fit();
    let last = 0;
    const frame = t => { requestAnimationFrame(frame); if (t - last < 32 || !canvas.offsetParent) return; const dt = Math.min(.1, (t - last) / 1000); last = t; this.step(dt, t); this.draw(t); };
    requestAnimationFrame(frame);
    setInterval(() => this.life(), 1200);
  }
  add(b) {
    const [x, y] = HOME[b.id], S = {};
    for (const eyes of ['open', 'shut', 'glow', 'happy']) for (const flip of [false, true]) S[eyes + flip] = robot(b.color, b.id, { eyes, flip });
    for (const flip of [false, true]) S['back' + flip] = robot(b.color, b.id, { back: true, flip });
    const bubble = document.createElement('div'); bubble.className = 'bubble'; bubble.hidden = true;
    const tag = document.createElement('div'); tag.className = 'tag'; tag.textContent = b.name; tag.hidden = true;
    this.layer.append(bubble, tag);
    this.bots.set(b.id, { id: b.id, S, x, y, z: 0, dx: 0, dy: 1, path: [], at: 'home', until: performance.now() + 1500 + Math.random() * 9000, working: false, bubble, tag, seed: Math.random() * 9 });
  }
  /* finding a way around the furniture */
  route(a, b) {
    const cell = ([x, y]) => [Math.max(0, Math.min(39, Math.floor(x * 2))), Math.max(0, Math.min(39, Math.floor(y * 2)))];
    const s = cell(a), g = cell(b), id = (x, y) => y * 40 + x, start = id(...s), goal = id(...g);
    const wall = (x, y, nx, ny) => { // low glass walls sit on the lines x or y = 5, 10, 15
      if (nx !== x && Math.min(y, ny) < 10 && [10, 20, 30].includes(Math.max(x, nx))) return true;
      return ny !== y && Math.min(x, nx) < 10 && [10, 20, 30].includes(Math.max(y, ny)) && !(x >= 10 && nx >= 10);
    };
    const cost = new Map([[start, 0]]), from = new Map(), open = [[0, start]];
    while (open.length) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
      const [, c] = open.splice(m, 1)[0];
      if (c === goal) break;
      const x = c % 40, y = c / 40 | 0;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = x + i, ny = y + j, n = id(nx, ny);
        if (nx < 0 || ny < 0 || nx > 39 || ny > 39 || (this.blocked[n] && n !== goal) || wall(x, y, nx, ny)) continue;
        if (i && j && (this.blocked[id(nx, y)] || this.blocked[id(x, ny)])) continue;
        const k = cost.get(c) + (i && j ? 1.41 : 1);
        if (k >= (cost.get(n) ?? 1e9)) continue;
        cost.set(n, k); from.set(n, c); open.push([k + Math.hypot(nx - g[0], ny - g[1]), n]);
      }
    }
    if (!from.has(goal)) return [b];
    const way = [b]; for (let c = from.get(goal); c !== undefined && c !== start; c = from.get(c)) way.unshift([(c % 40 + .5) / 2, ((c / 40 | 0) + .5) / 2]);
    return way;
  }
  send(b, place, spot) {
    b.at = place; b.spot = spot; b.sitting = false; b.z = 0;
    b.path = this.route([b.x, b.y], [spot[0], spot[1]]);
    if (calm.matches) { [b.x, b.y] = spot; b.path = []; }
  }
  home(b) { if (b.at !== 'home') this.send(b, 'home', [...HOME[b.id], 0, 0, 1]); }
  relax(b, places) {
    const taken = new Set([...this.bots.values()].filter(o => o !== b && o.spot).map(o => o.spot + ''));
    const free = places.flatMap(p => SPOTS[p].map(s => [p, s])).filter(([, s]) => !taken.has(s + ''));
    if (free.length) this.send(b, ...pick(free));
    b.until = performance.now() + 14000 + Math.random() * 16000;
  }
  gather(what) {
    if (this.busy) return;
    this.hold = performance.now() + (what === 'home' ? 25000 : 35000); let i = 0;
    for (const b of this.bots.values()) {
      if (what === 'home') this.home(b);
      else if (what === 'meeting') { if (b.id === 'manager') this.home(b); else this.send(b, 'meeting', [...MEETING[i++], 0, 0, -1]); }
      else this.relax(b, ['bar', 'sofa', 'arcade', 'table']);
    }
    if (what === 'meeting') setTimeout(() => this.say('manager', 'Okay team, ano ang plano natin?'), 3500);
  }
  life() {
    const now = performance.now();
    if (this.busy) { for (const b of this.bots.values()) this.home(b); return; }
    if (now > this.hold) for (const b of this.bots.values()) if (now > b.until && !b.path.length) {
      if (b.at === 'meeting' || Math.random() < .3) { this.home(b); b.until = now + 9000 + Math.random() * 12000; } else this.relax(b, ['bar', 'sofa', 'sofa', 'arcade', 'table', 'floor']);
    }
    if (now < this.talking) return;
    const groups = Object.keys(CHIKA).map(p => [p, [...this.bots.values()].filter(b => b.at === p && !b.path.length)]).filter(g => g[1].length > 1);
    if (!groups.length) return;
    const [place, who] = pick(groups), lines = pick(CHIKA[place]);
    this.talking = now + lines.length * 2900 + 3500;
    lines.forEach((t, i) => setTimeout(() => { const b = who[i % 2]; if (!this.busy && b.at === place) this.say(b.id, t, 2800); }, i * 2900));
  }
  say(id, text, ms = 4200) {
    const b = this.bots.get(id); if (!b) return;
    b.bubble.textContent = text; b.bubble.hidden = false; clearTimeout(b.hush); b.hush = setTimeout(() => { b.bubble.hidden = true; }, ms);
  }
  setWork(busy, active) {
    if (busy && !this.busy) for (const b of this.bots.values()) this.home(b);
    this.busy = busy;
    if (active !== this.active && active) {
      if (this.active || this.lastActive) this.reel = { from: this.active || this.lastActive, to: active, t: 0 };
      this.lastActive = active;
    }
    if (!busy) { this.lastActive = null; }
    this.active = active;
    for (const b of this.bots.values()) b.working = b.id === active;
  }
  step(dt) {
    for (const b of this.bots.values()) {
      let go = 3.1 * dt * (this.busy ? 1.9 : 1);
      while (b.path.length && go > 0) {
        const [tx, ty] = b.path[0], dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
        if (d > .01) { b.dx = dx / d; b.dy = dy / d; }
        if (d <= go) { b.x = tx; b.y = ty; b.path.shift(); go -= d; } else { b.x += dx / d * go; b.y += dy / d * go; go = 0; }
        if (!b.path.length && b.spot) { b.z = b.spot[2] || 0; b.dx = b.spot[3]; b.dy = b.spot[4]; b.sitting = b.z > 0; }
      }
    }
    if (this.reel && (this.reel.t += dt / 1.1) >= 1) this.reel = null;
  }
  draw(t) {
    const g = this.buf.getContext('2d'), still = calm.matches;
    g.clearRect(0, 0, W, H); g.drawImage(this.back, 0, 0);
    const act = this.bots.get(this.active);
    if (act) { // light up the room that is working
      const r = ROOMS[act.id], p = r ? flat(r.x + .15, r.y + .15, 4.6, 4.6) : flat(HOME[act.id][0] - 1.6, HOME[act.id][1] - 1.2, 3.2, 3.2);
      g.globalAlpha = .2 + (still ? 0 : .1 * Math.sin(t / 220)); poly(g, p, '#fff2a8'); g.globalAlpha = 1; edge(g, p, '#fff2a8');
    }
    const list = [...this.things];
    for (const b of this.bots.values()) list.push({ bot: b, key: b.x + b.y + (b.sitting ? 1.2 : .15) });
    list.sort((a, b) => a.key - b.key);
    for (const o of list) {
      if (!o.bot) { g.drawImage(o.c, o.x, o.y); continue; }
      const b = o.bot, [x, y] = iso(b.x, b.y, b.z), walk = b.path.length > 0;
      if (!b.sitting) oval(g, x, y, walk ? 6 : 7, 3, 'rgba(26,16,64,.4)');
      const bob = still ? 0 : walk ? Math.abs(Math.sin(t / 90 + b.seed)) * 3 : b.working ? Math.abs(Math.sin(t / 110)) * 2 : Math.sin(t / 520 + b.seed) > .4 ? 1 : 0;
      const sx = b.dx - b.dy, back = b.dx + b.dy < -.05, flip = sx < 0;
      const eyes = b.working ? 'glow' : !b.bubble.hidden && !b.path.length ? 'happy' : !still && (t / 1000 + b.seed) % 3.7 < .13 ? 'shut' : 'open';
      g.drawImage(b.S[(back ? 'back' : eyes) + flip], Math.round(x) - 9, Math.round(y - 23 - bob));
      if (b.at === 'bar' && !walk) { px(g, x + (flip ? -10 : 8), y - 9, 4, 4, INK); px(g, x + (flip ? -9 : 9), y - 8, 2, 2, '#fff'); }
      b.sx = x; b.sy = y - 24 - bob;
    }
    if (!still) this.effects(g, t, act);
    if (this.reel) {
      const a = HOME[this.reel.from], b = HOME[this.reel.to], k = this.reel.t, [x, y] = iso(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 26 + Math.sin(k * Math.PI) * 46);
      oval(g, x, y, 7, 7, INK); oval(g, x, y, 6, 6, '#ffcf3a'); for (let i = 0; i < 3; i++) oval(g, x + Math.cos(k * 14 + i * 2.1) * 3.4, y + Math.sin(k * 14 + i * 2.1) * 3.4, 1, 1, INK);
    }
    g.globalCompositeOperation = 'lighter'; g.drawImage(this.glow, 0, 0); g.globalCompositeOperation = 'source-over';
    const c = this.canvas.getContext('2d'), k = this.dpr, { s, x, y } = this.cam;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.imageSmoothingEnabled = false;
    c.drawImage(this.buf, Math.round(x * k), Math.round(y * k), Math.round(W * s * k), Math.round(H * s * k));
    this.labels();
  }
  effects(g, t, act) {
    for (let i = 0; i < 3; i++) { const k = (t / 1600 + i / 3) % 1, [x, y] = iso(6.8, 15.4, 32 + k * 18); g.globalAlpha = .5 * (1 - k); oval(g, x + Math.sin(k * 6 + i) * 3, y, 2, 1, '#fff'); }
    g.globalAlpha = 1;
    { const a = 10.9 + (t / 1500) % 3.2; pane(g, 'y', a, a + .07, 17, 30, '#fff', null); }
    if (act?.id === 'poster') for (let i = 0; i < 6; i++) { const k = (t / 700 + i / 6) % 1, [x, y] = iso(18.8, 7.7); g.globalAlpha = 1 - k; oval(g, x + (i % 2 ? 1 : -1) * k * 24, y + 3 + (i % 3) * 2, 3 + Math.round(k * 4), 2 + Math.round(k * 2), i % 3 ? '#ffe9c2' : '#ffb52e'); }
    g.globalAlpha = 1;
  }
  labels() {
    const { s, x, y } = this.cam, w = this.canvas.clientWidth;
    for (const b of this.bots.values()) {
      const X = x + b.sx * s, Y = y + b.sy * s;
      b.tag.hidden = !(b.working || this.hover === b.id || this.picked === b.id);
      if (!b.tag.hidden) b.tag.style.transform = `translate(${X}px,${Y + 25 * s}px) translate(-50%,0)`;
      if (!b.bubble.hidden) { const half = b.bubble.offsetWidth / 2 + 6; b.bubble.style.transform = `translate(${w > half * 2 ? Math.max(half, Math.min(w - half, X)) : w / 2}px,${Math.max(b.bubble.offsetHeight + 6, Y - 4)}px) translate(-50%,-100%)`; }
    }
  }
  /* camera */
  size() { const p = this.canvas.parentElement; this.dpr = Math.min(2, devicePixelRatio || 1); this.canvas.width = p.clientWidth * this.dpr; this.canvas.height = p.clientHeight * this.dpr; }
  fit() {
    const p = this.canvas.parentElement, w = p.clientWidth, h = p.clientHeight; if (!w) return;
    const s = Math.min(w / (W - 40), h / (H - 24));
    this.cam = { s, x: (w - W * s) / 2, y: (h - H * s) / 2 }; this.moved = false;
  }
  zoom(f, cx = this.canvas.clientWidth / 2, cy = this.canvas.clientHeight / 2) {
    const s = Math.max(.4, Math.min(6, this.cam.s * f)), k = s / this.cam.s;
    this.cam = { s, x: cx - (cx - this.cam.x) * k, y: cy - (cy - this.cam.y) * k }; this.moved = true;
  }
  hit(e) {
    const r = this.canvas.getBoundingClientRect(), x = (e.clientX - r.left - this.cam.x) / this.cam.s, y = (e.clientY - r.top - this.cam.y) / this.cam.s;
    return [...this.bots.values()].filter(b => Math.abs(x - b.sx) < 11 && y > b.sy - 2 && y < b.sy + 26).sort((a, b) => b.sy - a.sy)[0]?.id ?? null;
  }
  controls() {
    const c = this.canvas, down = new Map(); let far = 0, gap = 0;
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); down.set(e.pointerId, e); if (down.size === 1) far = 0; gap = 0; });
    c.addEventListener('pointermove', e => {
      const p = down.get(e.pointerId);
      if (!p) { this.hover = this.hit(e); c.style.cursor = this.hover ? 'pointer' : 'grab'; return; }
      down.set(e.pointerId, e);
      if (down.size === 2) {
        const [a, b] = [...down.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), r = c.getBoundingClientRect();
        if (gap) this.zoom(d / gap, (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top); gap = d; far = 99; return;
      }
      const dx = e.clientX - p.clientX, dy = e.clientY - p.clientY; far += Math.abs(dx) + Math.abs(dy);
      if (far > 5) { this.cam.x += dx; this.cam.y += dy; this.moved = true; }
    });
    const up = e => { if (down.delete(e.pointerId) && e.type === 'pointerup' && far <= 5) this.onPick(this.hit(e)); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { this.hover = null; });
    c.addEventListener('wheel', e => { e.preventDefault(); const r = c.getBoundingClientRect(); this.zoom(Math.exp(-e.deltaY / 500), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  }
}
