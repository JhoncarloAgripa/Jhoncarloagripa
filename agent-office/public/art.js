// Pixel art, drawn by code. Everything is painted at low resolution and scaled up.
const HW = 16, HH = 8, N = 20, W = 700, H = 456, OX = 350, OY = 104;
const iso = (x, y, z = 0) => [OX + (x - y) * HW, OY + (x + y) * HH - z];
const INK = '#1a1230';

const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
function mix(a, b, t) { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
const lite = (c, t = .22) => mix(c, '#fff3d6', t), dark = (c, t = .3) => mix(c, '#1a1040', t);

function px(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }
function poly(g, pts, c) {
  g.fillStyle = c;
  const ys = pts.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
    const m = y + .5, xs = [];
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if ((p[1] <= m) !== (q[1] <= m)) xs.push(p[0] + (m - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); });
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.round(xs[i]), b = Math.round(xs[i + 1]); if (b > a) g.fillRect(a, y, b - a, 1); }
  }
}
function seg(g, a, b, c) {
  g.fillStyle = c;
  const n = Math.max(1, Math.round(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n), 1, 1);
}
const edge = (g, pts, c) => pts.forEach((p, i) => seg(g, p, pts[(i + 1) % pts.length], c));
function oval(g, cx, cy, rx, ry, c) {
  g.fillStyle = c;
  for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(1 - (y / (ry + .5)) ** 2)); g.fillRect(Math.round(cx) - w, Math.round(cy) + y, w * 2 + 1, 1); }
}
const flat = (x, y, w, d, z = 0) => [iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)];
const leftFace = (x, y, z, w, d, h) => [iso(x, y + d, z + h), iso(x + w, y + d, z + h), iso(x + w, y + d, z), iso(x, y + d, z)];
const rightFace = (x, y, z, w, d, h) => [iso(x + w, y + d, z + h), iso(x + w, y, z + h), iso(x + w, y, z), iso(x + w, y + d, z)];
function box(g, x, y, z, w, d, h, c, top) {
  const T = flat(x, y, w, d, z + h), L = leftFace(x, y, z, w, d, h), R = rightFace(x, y, z, w, d, h);
  poly(g, L, c); poly(g, R, dark(c)); poly(g, T, top || lite(c));
  edge(g, L, INK); edge(g, R, INK); edge(g, T, INK);
  const l = lite(top || lite(c), .35), lift = p => [p[0], p[1] + 1];
  seg(g, lift(T[3]), lift(T[2]), l); seg(g, lift(T[2]), lift(T[1]), l);
}
// A rectangle hung on a back wall. side 'x' is the left wall, 'y' the right wall.
const hang = (side, a, b, z0, z1) => side === 'x' ? [iso(0, a, z1), iso(0, b, z1), iso(0, b, z0), iso(0, a, z0)] : [iso(a, 0, z1), iso(b, 0, z1), iso(b, 0, z0), iso(a, 0, z0)];
function pane(g, side, a, b, z0, z1, c, line = INK) { const p = hang(side, a, b, z0, z1); poly(g, p, c); if (line) edge(g, p, line); }

/* ---------- robots ---------- */
const FRONT = [
  '........aa........', '........kk........', '...kkkkkkkkkkkk...', '..kllllllllllmdk..', '.klmmmmmmmmmmmmdk.',
  '.klmkkkkkkkkkkmdk.', 'kkmkssssssssssksdk', 'kmmksssssssssskmdk', 'kmmksseesseessksdk', 'kmmksseesseesskmdk',
  'kkmkssssssssssksdk', '.kmmkkkkkkkkkkmdk.', '..kmmmmmmmmmmddk..', '...kkkkkkkkkkkk...', '.....klmmmmdk.....',
  '....kkmwwmmdkk....', '...kmkmwwmmdkdk...', '...kkkmmmmmdkkk...', '.....kmmmddk......', '.....kkkkkkk......'];
const BACK = [
  '........aa........', '........kk........', '...kkkkkkkkkkkk...', '..kllllllllllmdk..', '.klmmmmmmmmmmmmdk.',
  '.klmmmmmmmmmmmmdk.', 'kkmmmmkkkkkkmmmsdk', 'kmmmmkddddddkmmmdk', 'kmmmmkdkddkdkmmsdk', 'kmmmmkddddddkmmmdk',
  'kkmmmmkkkkkkmmmsdk', '.kmmmmmmmmmmmmmdk.', '..kmmmmmmmmmmddk..', '...kkkkkkkkkkkk...', '.....klmmmmdk.....',
  '....kkmddddmkk....', '...kmkmddddmkdk...', '...kkkmmmmmdkkk...', '.....kmmmddk......', '.....kkkkkkk......'];
const HATS = {
  loader: g => { px(g, 4, 1, 10, 3, INK); px(g, 5, 0, 8, 1, INK); px(g, 5, 1, 8, 2, '#ffcf3a'); px(g, 6, 1, 3, 1, '#fff0a8'); px(g, 3, 4, 12, 1, INK); },
  listener: g => { px(g, 3, 1, 12, 1, INK); px(g, 0, 6, 3, 6, INK); px(g, 15, 6, 3, 6, INK); px(g, 0, 7, 2, 4, '#ff5f9e'); px(g, 16, 7, 2, 4, '#c23a78'); },
  finder: g => { px(g, 4, 0, 10, 4, INK); px(g, 5, 0, 8, 3, '#8a5a3b'); px(g, 5, 2, 8, 1, '#3b2350'); px(g, 1, 3, 16, 2, INK); px(g, 2, 3, 14, 1, '#a9714a'); },
  editor: g => { px(g, 3, 1, 12, 3, INK); px(g, 4, 1, 10, 2, '#e9e4f5'); for (let i = 0; i < 5; i++) px(g, 4 + i * 2, 1 + i % 2, 1, 1, INK); },
  thumbs: g => { px(g, 2, 1, 12, 3, INK); px(g, 3, 1, 10, 2, '#4a63e8'); px(g, 4, 1, 4, 1, '#8ea0ff'); px(g, 8, 0, 1, 1, INK); },
  writer: g => { px(g, 13, 0, 1, 5, INK); px(g, 14, 0, 2, 4, '#ffe08a'); px(g, 14, 4, 1, 2, '#ff7a3d'); },
  scheduler: g => { px(g, 5, 0, 8, 4, INK); px(g, 6, 0, 6, 3, '#ffffff'); px(g, 6, 0, 6, 1, '#f0504f'); px(g, 8, 2, 1, 1, INK); px(g, 10, 2, 1, 1, INK); },
  poster: g => { px(g, 3, 1, 12, 4, INK); px(g, 4, 1, 10, 3, '#f4f1ff'); px(g, 8, 1, 2, 3, '#f0504f'); px(g, 3, 5, 12, 1, '#7fe0ff'); },
  manager: g => { px(g, 5, 0, 8, 4, INK); px(g, 6, 0, 6, 3, '#3a2f66'); px(g, 6, 2, 6, 1, '#ffb52e'); px(g, 3, 4, 12, 1, INK); }
};
function robot(color, id, { back = false, eyes = 'open', flip = false } = {}) {
  const c = document.createElement('canvas'); c.width = 18; c.height = 22;
  const g = c.getContext('2d');
  if (flip) { g.translate(18, 0); g.scale(-1, 1); }
  const map = { k: INK, l: lite(color, .5), m: color, d: dark(color, .38), s: dark(color, .2), a: '#fff3b0', w: '#fff7e0', e: '#ffffff' };
  (back ? BACK : FRONT).forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    let col = map[ch];
    if (!back && y >= 6 && y <= 10 && x >= 4 && x <= 13 && ch === 's') col = '#17102b';
    if (ch === 'e' && (eyes === 'shut' ? y === 8 : false)) col = '#17102b';
    if (ch === 'e' && eyes === 'glow') col = '#8dffd0';
    px(g, x, y + 2, 1, 1, col);
  }));
  if (!back && eyes === 'happy') { px(g, 6, 10, 7, 2, '#17102b'); for (const x of [6, 10]) { px(g, x, 11, 1, 1, '#fff'); px(g, x + 1, 10, 1, 1, '#fff'); px(g, x + 2, 11, 1, 1, '#fff'); } }
  g.save(); g.translate(0, 1); HATS[id]?.(g); g.restore();
  return c;
}

/* ---------- rooms ---------- */
const ROOMS = {
  listener: { x: 0, y: 0, a: '#5b3fa8', b: '#4f3698', wall: '#3d2b86' },
  finder: { x: 5, y: 0, a: '#b8612f', b: '#a85528', wall: '#7a3560', wood: true },
  editor: { x: 10, y: 0, a: '#2f62d9', b: '#2856c4', wall: '#27409f' },
  thumbs: { x: 15, y: 0, a: '#f3c14b', b: '#ffe19a', wall: '#c2457d' },
  loader: { x: 0, y: 5, a: '#1f9a94', b: '#1a8a88', wall: '#23607e' },
  writer: { x: 0, y: 10, a: '#5aa845', b: '#4d983c', wall: '#2e6b5a' },
  scheduler: { x: 0, y: 15, a: '#e2574c', b: '#f3e3cf', wall: '#8a2f55' }
};
const WALL = 58;

function floors(g) {
  // the slab
  poly(g, [iso(0, N), iso(N, N), iso(N, N, -12), iso(0, N, -12)], '#4a2a86');
  poly(g, [iso(N, N), iso(N, 0), iso(N, 0, -12), iso(N, N, -12)], '#2f1b62');
  for (const z of [-1, -2]) { seg(g, iso(0, N, z), iso(N, N, z), '#8a5be0'); seg(g, iso(N, N, z), iso(N, 0, z), '#5f3ab0'); }
  edge(g, [iso(0, N), iso(N, N), iso(N, N, -12), iso(0, N, -12)], INK);
  edge(g, [iso(N, N), iso(N, 0), iso(N, 0, -12), iso(N, N, -12)], INK);
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
    const r = Object.values(ROOMS).find(r => x >= r.x && x < r.x + 5 && y >= r.y && y < r.y + 5);
    const odd = (x + y) % 2;
    let c = r ? (odd ? r.a : r.b) : (odd ? '#f07a6a' : '#e0607a');
    if (!r && x >= 6 && y >= 13) c = odd ? '#ffb27a' : '#ef7f72';
    const t = flat(x, y, 1, 1);
    poly(g, t, c);
    if (r?.wood) for (let i = 0; i < 3; i++) seg(g, iso(x, y + i / 3), iso(x + 1, y + i / 3), dark(c, .3));
    else { seg(g, t[0], t[1], dark(c, .22)); seg(g, t[0], t[3], dark(c, .22)); if ((x * 7 + y * 13) % 5 === 0) seg(g, iso(x + .25, y + .5), iso(x + .5, y + .5), lite(c, .3)); }
  }
  for (const r of Object.values(ROOMS)) { // door sills
    const right = r.y === 0;
    if (r.x === 0 && r.y === 0) continue;
    poly(g, right ? flat(r.x, 4.85, 5, .3) : flat(4.85, r.y, .3, 5), '#ffd98a');
    edge(g, right ? flat(r.x, 4.85, 5, .3) : flat(4.85, r.y, .3, 5), dark('#c98a4a', .3));
  }
}

function walls(g) {
  for (const [id, r] of Object.entries(ROOMS)) {
    const sides = id === 'listener' ? ['x', 'y'] : r.y === 0 ? ['y'] : ['x'];
    for (const s of sides) {
      const a = s === 'y' ? r.x : r.y, c = s === 'y' ? dark(r.wall, .12) : r.wall;
      pane(g, s, a, a + 5, 0, WALL, c);
      for (let z = 12; z < WALL; z += 9) seg(g, ...(p => [p[3], p[2]])(hang(s, a, a + 5, z, WALL)), dark(c, .16));
      pane(g, s, a, a + 5, 0, 6, dark(c, .35), null);
      seg(g, ...(p => [p[0], p[1]])(hang(s, a, a + 5, 0, 7)), lite(c, .25));
    }
  }
  // thick tops
  const cap = '#5a7bff';
  poly(g, [iso(-.45, -.45, WALL), iso(N, -.45, WALL), iso(N, 0, WALL), iso(0, 0, WALL)], cap);
  poly(g, [iso(-.45, -.45, WALL), iso(0, 0, WALL), iso(0, N, WALL), iso(-.45, N, WALL)], lite(cap, .25));
  poly(g, [iso(-.45, N, WALL), iso(0, N, WALL), iso(0, N, -12), iso(-.45, N, -12)], '#3c55c4');
  poly(g, [iso(N, 0, WALL), iso(N, -.45, WALL), iso(N, -.45, -12), iso(N, 0, -12)], '#2b3a94');
  edge(g, [iso(-.45, N, WALL), iso(0, N, WALL), iso(0, N, -12), iso(-.45, N, -12)], INK);
  edge(g, [iso(N, 0, WALL), iso(N, -.45, WALL), iso(N, -.45, -12), iso(N, 0, -12)], INK);
  seg(g, iso(0, 0, WALL), iso(N, 0, WALL), INK); seg(g, iso(0, 0, WALL), iso(0, N, WALL), INK);
  seg(g, iso(-.45, -.45, WALL), iso(N, -.45, WALL), INK); seg(g, iso(-.45, -.45, WALL), iso(-.45, N, WALL), INK);
  decor(g);
}

function windowPane(g, s, a, b, z0, z1) {
  pane(g, s, a, b, z0, z1, '#ffcf8a'); pane(g, s, a + .1, b - .1, z0 + 2, z1 - 2, '#182a6e');
  for (let i = 0, x = a + .15; x < b - .3; i++, x += .28) { // a city at night
    const h = 5 + (i * 37) % 11; pane(g, s, x, x + .26, z0 + 2, z0 + 2 + h, i % 2 ? '#2f45a8' : '#24378f', null);
    const p = hang(s, x + .1, x + .2, z0 + h - 2, z0 + h)[0]; px(g, p[0], p[1], 1, 1, '#ffe27a');
  }
  const m = hang(s, b - .6, b - .5, z1 - 8, z1 - 6)[0]; oval(g, m[0], m[1], 2, 2, '#fff3c0');
  seg(g, ...(p => [p[0], p[3]])(hang(s, (a + b) / 2, b, z0, z1)), '#ffcf8a');
}
function shelf(g, s, a, b, z, items) {
  let x = a + .08;
  items.forEach(([w, h, c]) => { pane(g, s, x, x + w, z, z + h, c); x += w + .03; });
  pane(g, s, a, b, z - 3, z, '#c98a4a');
}
function decor(g) {
  const cols = ['#ff7a3d', '#ffb52e', '#3fc46b', '#35b8e8', '#ff5f9e', '#9b6bff', '#f4f1ff'];
  // listener: foam panels, sound wave screen
  for (let i = 0; i < 3; i++) for (const z of [22, 36]) pane(g, 'x', .7 + i * 1.35, 1.8 + i * 1.35, z, z + 12, (i + z / 14 | 0) % 2 ? '#7a55e0' : '#ff5f9e');
  pane(g, 'y', .8, 4.2, 22, 48, '#0f1533'); 
  for (let i = 0; i < 14; i++) { const h = 3 + Math.abs(Math.sin(i * 1.3) * 9); pane(g, 'y', 1.05 + i * .21, 1.17 + i * .21, 35 - h, 35 + h, i % 3 ? '#5ff0d0' : '#ffb52e', null); }
  // finder: film reels, clue board
  pane(g, 'y', 5.4, 7.2, 12, 52, '#8a4a2a');
  [16, 28, 40].forEach((z, r) => { shelf(g, 'y', 5.5, 7.1, z, Array.from({ length: 6 }, (_, i) => [.2, 7 + (i * 3 + r) % 4, cols[(i * 2 + r) % 7]])); });
  pane(g, 'y', 7.7, 9.7, 20, 50, '#d99a5b');
  const notes = [[7.9, 40], [8.6, 43], [9.2, 37], [8.1, 27], [8.9, 25]];
  notes.forEach(([x, z], i) => { if (i) seg(g, hang('y', notes[i - 1][0] + .2, 9, 0, notes[i - 1][1] + 3)[0], hang('y', x + .2, 9, 0, z + 3)[0], '#f0504f'); });
  notes.forEach(([x, z], i) => pane(g, 'y', x, x + .4, z, z + 7, ['#fff3b0', '#9fe8ff', '#ffc0dc'][i % 3]));
  // editor: big timeline screen
  pane(g, 'y', 10.5, 14.5, 16, 52, '#0d1230'); pane(g, 'y', 10.7, 12.8, 31, 49, '#ff9f6b'); pane(g, 'y', 10.7, 12.8, 31, 38, '#c2457d', null);
  { const p = hang('y', 11.9, 12, 40, 44)[0]; oval(g, p[0], p[1], 3, 3, '#fff0b0'); }
  [['#35b8e8', .2, 1.9], ['#ffb52e', .9, 3.3], ['#3fc46b', .4, 2.6]].forEach(([c, a, b], i) => pane(g, 'y', 10.7 + a, 10.7 + b, 18 + i * 4, 21 + i * 4, c, null));
  for (let i = 0; i < 4; i++) pane(g, 'y', 13, 14.3, 33 + i * 4, 35 + i * 4, i % 2 ? '#4f63c9' : '#7fe0ff', null);
  pane(g, 'y', 12.6, 12.68, 17, 30, '#ff5050', null);
  // thumbs: framed pictures
  [[15.4, 26, '#35b8e8', '#ffb52e'], [17, 34, '#3fc46b', '#f4f1ff'], [18.6, 26, '#9b6bff', '#ff7a3d']].forEach(([a, z, c, d]) => { pane(g, 'y', a, a + 1.2, z, z + 17, '#fff3d6'); pane(g, 'y', a + .12, a + 1.08, z + 2, z + 15, c, null); pane(g, 'y', a + .2, a + 1, z + 3, z + 7, d, null); const p = hang('y', a + .6, a + 1, z, z + 11)[0]; oval(g, p[0], p[1], 2, 2, '#fff7e0'); });
  // loader: shutter door, shelves of boxes
  pane(g, 'x', 5.4, 7.4, 6, 48, '#f4b43a'); for (let z = 8; z < 46; z += 5) pane(g, 'x', 5.55, 7.25, z, z + 4, '#b9c6dd', null);
  [[14, 0], [32, 1]].forEach(([z, r]) => shelf(g, 'x', 7.8, 9.7, z, [[.55, 10, '#d99a5b'], [.5, 7 + r * 5, '#c98a4a'], [.6, 11 - r * 3, '#e8b070']]));
  // writer: window, books
  windowPane(g, 'x', 10.5, 12.5, 24, 50);
  [16, 32].forEach((z, r) => shelf(g, 'x', 12.9, 14.7, z, Array.from({ length: 7 }, (_, i) => [.2, 8 + (i * 5 + r) % 5, cols[(i * 3 + r) % 7]])));
  // scheduler: wall calendar, clock
  pane(g, 'x', 15.5, 18.2, 16, 52, '#fff7e6'); pane(g, 'x', 15.5, 18.2, 45, 52, '#f0504f');
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) pane(g, 'x', 15.65 + i * .5, 16.05 + i * .5, 19 + j * 6, 23 + j * 6, (i * 3 + j * 5) % 7 < 2 ? '#35b8e8' : (i + j) % 5 === 0 ? '#ffb52e' : '#e2d6c2', null);
  { const p = hang('x', 19.1, 19.2, 30, 40)[0]; oval(g, p[0], p[1], 7, 8, INK); oval(g, p[0], p[1], 6, 7, '#fff7e6'); px(g, p[0], p[1] - 5, 1, 5, INK); px(g, p[0], p[1], 4, 1, '#f0504f'); }
}

/* ---------- furniture: [x, y, width, depth, height, paint, options] ---------- */
function lamp(g, x, y, z) { const [a, b] = iso(x, y, z); px(g, a - 2, b - 1, 5, 2, INK); px(g, a, b - 6, 1, 5, '#c98a4a'); px(g, a - 4, b - 12, 9, 7, INK); px(g, a - 3, b - 11, 7, 5, '#ffd75a'); px(g, a - 2, b - 11, 3, 3, '#fff6c2'); }
function mug(g, x, y, z, c = '#fff') { const [a, b] = iso(x, y, z); px(g, a - 2, b - 5, 5, 5, INK); px(g, a - 1, b - 4, 3, 3, c); }
function plant(x, y, s = 1) {
  return [x - .4, y - .4, .8, .8, 40, g => {
    const [a, b] = iso(x, y);
    px(g, a - 6, b - 9, 13, 3, INK); px(g, a - 5, b - 9, 11, 2, '#ff9a5a'); px(g, a - 5, b - 6, 11, 7, INK); px(g, a - 4, b - 6, 9, 6, '#d9693a'); px(g, a + 2, b - 6, 3, 6, '#a94a2f');
    const leaf = (dx, dy, c) => { seg(g, [a, b - 9], [a + dx, b - 9 - dy], '#1d5a3a'); oval(g, a + dx, b - 9 - dy, 3, 2, INK); oval(g, a + dx, b - 9 - dy, 2, 1, c); };
    [[-8, 6], [8, 6], [-6, 12], [6, 13], [0, 17], [-3, 8], [3, 9], [-9, 11], [10, 11], [-2, 13]].forEach(([dx, dy], i) => leaf(dx * s, dy * s, i % 3 ? '#4fc45a' : '#a8e85a'));
  }];
}
function beanbag(x, y, c) { return [x - .6, y - .6, 1.2, 1.2, 18, g => { const [a, b] = iso(x, y); oval(g, a, b - 4, 13, 8, INK); oval(g, a, b - 4, 12, 7, dark(c, .15)); oval(g, a - 2, b - 6, 9, 5, c); oval(g, a - 4, b - 8, 4, 2, lite(c, .4)); }, { soft: true }]; }
function deskX(rx, extra, c = '#c9743a') { // desk facing the viewer in a right-hand room
  return [rx + 1.1, 2.7, 2.9, 1.05, 34, g => {
    box(g, rx + 1.1, 2.7, 0, 2.9, 1.05, 13, c);
    const p = leftFace(rx + 1.1, 2.7, 3, 1.3, 1.05, 6).map(q => [q[0] + 3, q[1] + 1]); edge(g, p, dark(c, .45));
    extra(g, rx);
  }];
}
function deskY(ry, extra, c = '#c9743a') {
  return [2.7, ry + 1.1, 1.05, 2.9, 34, g => {
    box(g, 2.7, ry + 1.1, 0, 1.05, 2.9, 13, c);
    const p = rightFace(2.7, ry + 1.1, 3, 1.05, 1.3, 6).map(q => [q[0] - 3, q[1] + 1]); edge(g, p, dark(c, .6));
    extra(g, ry);
  }];
}
function books(g, x, y, z, list) { list.forEach((c, i) => box(g, x, y, z + i * 3, .5, .4, 3, c)); }
function fence() { // low glass walls between rooms
  const out = [];
  for (const x of [5, 10, 15]) for (let y = 0; y < 5; y++) out.push([x - .07, y, .14, 1, 30, g => pieceY(g, x, y)]);
  for (const y of [5, 10, 15]) for (let x = 0; x < 5; x++) out.push([x, y - .07, 1, .14, 30, g => pieceX(g, x, y)]);
  const glass = (g, p) => { poly(g, p, 'rgba(120,225,255,.26)'); edge(g, p, '#8fe9ff'); seg(g, [p[0][0] + 3, p[0][1] + 5], [p[0][0] + 3, p[0][1] + 11], 'rgba(255,255,255,.55)'); };
  function pieceY(g, x, y) { box(g, x - .07, y, 0, .14, 1, 9, '#6a55c9'); glass(g, [iso(x, y + 1, 27), iso(x, y, 27), iso(x, y, 9), iso(x, y + 1, 9)]); }
  function pieceX(g, x, y) { box(g, x, y - .07, 0, 1, .14, 9, '#6a55c9'); glass(g, [iso(x, y, 27), iso(x + 1, y, 27), iso(x + 1, y, 9), iso(x, y, 9)]); }
  return out;
}
const FURNITURE = [
  ...fence(),
  // desks
  deskX(0, g => { box(g, 1.3, 2.85, 13, 1.1, .7, 3, '#4a3f7a'); for (let i = 0; i < 5; i++) { const [a, b] = iso(1.45 + i * .2, 3.2, 16); px(g, a, b - 1, 1, 2, ['#5ff0d0', '#ffb52e', '#ff5f9e'][i % 3]); } const [a, b] = iso(3.4, 3.1, 13); px(g, a, b - 11, 1, 11, INK); oval(g, a, b - 14, 3, 4, INK); oval(g, a, b - 14, 2, 3, '#c8d0e8'); }, '#8a5ad0'),
  [.3, 2.4, .8, .8, 34, g => { box(g, .3, 2.4, 0, .8, .8, 26, '#3a2f66'); for (const z of [8, 18]) { const p = iso(1.1, 2.8, z); oval(g, p[0], p[1], 4, 4, INK); oval(g, p[0], p[1], 2, 2, '#ff5f9e'); } }],
  deskX(5, g => { books(g, 6.3, 3, 13, ['#f0504f', '#35b8e8', '#ffb52e']); lamp(g, 8.6, 3.2, 13); const [a, b] = iso(7.6, 3.4, 13); oval(g, a, b - 3, 4, 3, INK); oval(g, a, b - 3, 3, 2, '#bff0ff'); seg(g, [a + 4, b], [a + 7, b + 2], '#ffcf3a'); }),
  deskX(10, g => { box(g, 13, 2.85, 13, .16, .8, 13, '#e9e4f5'); box(g, 11.3, 3.1, 13, .7, .3, 2, '#e9e4f5'); mug(g, 12.6, 3.5, 13, '#ff7a3d'); }, '#4f63c9'),
  deskX(15, g => { [['#f0504f', 0], ['#35b8e8', .35], ['#3fc46b', .7]].forEach(([c, i]) => mug(g, 16.4 + i, 3.2, 13, c)); box(g, 18, 3, 13, .7, .5, 1, '#fff7e6'); }, '#e58a4a'),
  [18.9, 2.6, .7, .9, 38, g => { const [a, b] = iso(19.2, 3); seg(g, [a - 7, b], [a - 2, b - 32], '#8a4a2a'); seg(g, [a + 7, b], [a + 2, b - 32], '#8a4a2a'); px(g, a - 9, b - 31, 19, 21, INK); px(g, a - 8, b - 30, 17, 19, '#fff7e6'); px(g, a - 6, b - 28, 13, 8, '#ff5f9e'); oval(g, a + 2, b - 23, 3, 3, '#ffcf3a'); px(g, a - 6, b - 17, 10, 2, '#35b8e8'); px(g, a - 10, b - 11, 21, 2, '#c98a4a'); }],
  deskY(5, g => { box(g, 2.85, 6.4, 13, .7, .6, 7, '#d99a5b'); box(g, 2.9, 8.2, 13, .6, .5, 5, '#e8b070'); mug(g, 3.2, 7.7, 13, '#35b8e8'); }, '#3f7f9c'),
  [.5, 8.2, 1.2, 1.2, 34, g => { box(g, .5, 8.2, 0, 1.2, 1.2, 14, '#d99a5b'); box(g, .7, 8.4, 14, .8, .8, 10, '#e8b070'); }],
  deskY(10, g => { box(g, 2.9, 11.5, 13, .6, .9, 5, '#2f9a8a'); const p = iso(3.1, 11.9, 18); px(g, p[0] - 4, p[1] - 8, 9, 9, INK); px(g, p[0] - 3, p[1] - 7, 7, 7, '#fff'); px(g, p[0] - 2, p[1] - 5, 5, 1, '#9aa'); px(g, p[0] - 2, p[1] - 3, 4, 1, '#9aa'); lamp(g, 3.2, 13.6, 13); }),
  plant(.9, 14.2),
  deskY(15, g => { box(g, 2.9, 16.4, 13, .2, .8, 12, '#e9e4f5'); books(g, 2.9, 18.2, 13, ['#9b6bff', '#3fc46b']); mug(g, 3.3, 17.6, 13, '#ffb52e'); }, '#a8486a'),
  // the manager's desk in the lobby
  [7.4, 8.4, 3.4, 1.1, 34, g => { box(g, 7.4, 8.4, 0, 3.4, 1.1, 14, '#3a8f86', '#ffd98a'); const p = leftFace(7.4, 8.4, 0, 3.4, 1.1, 14); const m = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[2][1]) / 2]; poly(g, [[m[0] - 9, m[1] - 8], [m[0] + 9, m[1] + 1], [m[0] + 9, m[1] + 7], [m[0] - 9, m[1] - 2]], '#ffb52e'); box(g, 10, 8.6, 14, .6, .5, 4, '#fff7e6'); lamp(g, 7.8, 8.9, 14); }],
  // coffee bar
  [6.2, 14.6, 1.1, 4.4, 46, g => {
    box(g, 6.2, 14.6, 0, 1.1, 4.4, 17, '#a8562c', '#e8a35a');
    for (let y = 15; y < 19; y += .8) seg(g, iso(7.3, y, 15), iso(7.3, y, 2), '#5a2a3a');
    box(g, 6.3, 14.9, 17, .8, .9, 13, '#dfe4f2'); { const p = iso(7.1, 15.4, 22); px(g, p[0] - 3, p[1] - 3, 7, 4, INK); px(g, p[0] - 1, p[1] - 6, 2, 2, '#f0504f'); px(g, p[0] + 2, p[1] - 6, 2, 2, '#3fc46b'); }
    mug(g, 6.8, 16.4, 17); mug(g, 6.9, 16.9, 17, '#ffb52e'); mug(g, 6.7, 17.5, 17, '#ff5f9e'); lamp(g, 6.7, 18.5, 17);
  }],
  ...[15.4, 16.7, 18].map(y => [7.9, y - .3, .6, .6, 18, g => { const [a, b] = iso(8.2, y); seg(g, [a - 3, b], [a - 2, b - 8], INK); seg(g, [a + 3, b], [a + 2, b - 8], INK); oval(g, a, b - 9, 6, 3, INK); oval(g, a, b - 10, 5, 2, '#ffb52e'); }, { soft: true }]),
  // lounge
  [12, 12.7, 3.2, 1.2, 26, g => { box(g, 12, 12.7, 0, 3.2, .4, 19, '#c2502c'); box(g, 12, 12.9, 0, 3.2, 1, 9, '#e06a35'); box(g, 11.8, 12.7, 0, .35, 1.2, 13, '#c2502c'); box(g, 15.05, 12.7, 0, .35, 1.2, 13, '#c2502c'); poly(g, [iso(12.3, 13.2, 17), iso(12.9, 13.2, 17), iso(12.9, 13.3, 9), iso(12.3, 13.3, 9)], '#2fd0b0'); }, { soft: true }],
  [12.6, 15.1, 1.9, 1.1, 26, g => { box(g, 12.6, 15.1, 0, 1.9, 1.1, 8, '#b8642f', '#f0a55a'); lamp(g, 13.1, 15.6, 8); books(g, 13.8, 15.4, 8, ['#35b8e8', '#f0504f']); }],
  beanbag(11.2, 15.4, '#35c8e0'), beanbag(11.9, 17.6, '#ffb52e'), beanbag(15.6, 16.9, '#9b6bff'),
  // arcade
  ...[['#f0504f', 12.8], ['#3f6bff', 15.4]].map(([c, y]) => [18.2, y, 1.2, 1.1, 48, g => {
    box(g, 18.2, y, 0, 1.2, 1.1, 34, c); // the screen faces the lounge
    const f = (a, b, z0, z1, col) => { const p = [iso(18.2 + a, y + 1.1, z1), iso(18.2 + b, y + 1.1, z1), iso(18.2 + b, y + 1.1, z0), iso(18.2 + a, y + 1.1, z0)]; poly(g, p, col); edge(g, p, INK); };
    f(.12, 1.08, 16, 27, '#10163a'); f(.12, 1.08, 29, 33, '#ffd75a'); f(.1, 1.1, 10, 14, lite(c, .5));
    const p = iso(18.8, y + 1.1, 22); px(g, p[0] - 3, p[1] - 2, 2, 2, '#5ff0d0'); px(g, p[0] + 1, p[1] + 1, 2, 2, '#ff5f9e'); px(g, p[0] - 1, p[1] + 3, 1, 1, '#fff');
  }]),
  // ping pong
  [12.4, 7.5, 3.2, 1.8, 24, g => { for (const [x, y] of [[12.5, 9.1], [15.4, 9.1], [15.4, 7.7]]) box(g, x, y, 0, .12, .12, 10, '#3a2f66'); box(g, 12.4, 7.5, 10, 3.2, 1.8, 3, '#1f8f6a', '#2fc08a'); seg(g, iso(12.4, 8.4, 13), iso(15.6, 8.4, 13), '#eafff2'); poly(g, [iso(14, 7.5, 18), iso(14, 9.3, 18), iso(14, 9.3, 13), iso(14, 7.5, 13)], 'rgba(255,255,255,.7)'); }],
  // launch console and rocket
  [16.6, 9.9, 1.5, .8, 30, g => { box(g, 16.6, 9.9, 0, 1.5, .8, 13, '#5a6a9c'); for (let i = 0; i < 4; i++) { const [a, b] = iso(16.8 + i * .3, 10.3, 13); px(g, a - 1, b - 1, 3, 2, ['#f0504f', '#ffd75a', '#3fc46b', '#35b8e8'][i]); } }],
  [18, 6.9, 1.6, 1.6, 78, g => rocket(g, 18.8, 7.7)],
  plant(19.3, 18.9), plant(17.4, 19.3), plant(10.3, 19.2), plant(5.8, 13.2, .9), plant(15.9, 11.6, .9), plant(19.3, 5.8, .9)
];
function rocket(g, x, y) {
  const [a, b] = iso(x, y, 4);
  poly(g, [[a - 9, b - 14], [a - 17, b - 2], [a - 15, b + 4], [a - 6, b - 3]], INK); poly(g, [[a - 9, b - 12], [a - 15, b - 2], [a - 14, b + 2], [a - 6, b - 4]], '#f0504f');
  poly(g, [[a + 10, b - 14], [a + 18, b - 2], [a + 16, b + 4], [a + 7, b - 3]], INK); poly(g, [[a + 10, b - 12], [a + 16, b - 2], [a + 15, b + 2], [a + 7, b - 4]], '#a92f4a');
  for (let i = 0; i < 52; i++) { const w = i < 8 ? 6 + i * .3 : i < 28 ? 9 : 9 * Math.sqrt(Math.max(0, 1 - ((i - 28) / 24) ** 2)); const r = Math.round(w), nose = i > 38; px(g, a - r - 1, b - i, r * 2 + 3, 1, INK); if (r > 0) { px(g, a - r, b - i, r * 2 + 1, 1, nose ? '#f0504f' : '#f4f1ff'); px(g, a + Math.round(r * .4), b - i, r - Math.round(r * .4) + 1, 1, nose ? '#a92f4a' : '#b7b4dd'); px(g, a - r + 1, b - i, 2, 1, nose ? '#ff9a8a' : '#ffffff'); } }
  oval(g, a, b - 27, 5, 5, INK); oval(g, a, b - 27, 4, 4, '#ffb52e'); oval(g, a, b - 27, 3, 3, '#35b8e8'); px(g, a - 2, b - 29, 2, 2, '#d8f6ff');
  px(g, a - 8, b - 13, 17, 2, '#35b8e8'); px(g, a - 2, b - 9, 5, 13, INK); px(g, a - 1, b - 8, 3, 11, '#f0504f');
}
function rugs(g) {
  const rug = (x, y, w, d, c, l) => { poly(g, flat(x, y, w, d), INK); poly(g, flat(x + .06, y + .06, w - .12, d - .12), l); poly(g, flat(x + .22, y + .22, w - .44, d - .44), c); edge(g, flat(x + .45, y + .45, w - .9, d - .9), lite(c, .35)); };
  rug(10.6, 13.6, 5.7, 4.6, '#17908f', '#ffcf5a'); rug(6.6, 6.6, 5, 3.8, '#5a3fb0', '#ffb52e');
  rug(1, 11.2, 3.4, 3, '#e8b85a', '#fff0c2');
  // launch pad
  poly(g, flat(17.2, 6.1, 2.8, 3.2), INK); poly(g, flat(17.28, 6.18, 2.64, 3.04), '#59608f');
  for (let i = 0; i < 9; i++) { const c = i % 2 ? '#ffcf3a' : INK; poly(g, flat(17.28 + i * .293, 9, .293, .2), c); poly(g, flat(17.28, 6.18 + i * .337, .2, .337), c); }
  const [a, b] = iso(18.8, 7.7); oval(g, a, b, 19, 9, '#2c3160'); oval(g, a, b, 16, 7, '#7e86b8');
  // paint splashes
  [[16.2, 4.2, '#35b8e8'], [17.6, 4.4, '#ff5f9e'], [18.2, 1.6, '#3fc46b']].forEach(([x, y, c]) => { const [p, q] = iso(x, y); oval(g, p, q, 4, 2, c); px(g, p + 6, q + 1, 2, 1, c); });
}
const LIGHTS = [[8.6, 3.2, 20, '#ffb347', 46], [3.2, 13.6, 20, '#ffb347', 46], [7.8, 8.9, 22, '#ffb347', 50], [6.7, 18.5, 24, '#ffb347', 46], [13.1, 15.6, 16, '#ffb347', 60], [12.5, .3, 34, '#5a8bff', 80], [2.5, .3, 34, '#4fe0c8', 60], [18.8, 13.9, 22, '#ff5f9e', 44], [18.8, 16.5, 22, '#5a8bff', 44], [18.8, 7.7, 30, '#9fb4ff', 50], [.3, 11.5, 36, '#5a6bff', 40]];

function sprite(paint, x0, y0, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.translate(-x0, -y0); paint(g); return { c, x: x0, y: y0 }; }
function buildOffice() {
  const back = sprite(g => { floors(g); rugs(g); walls(g); }, 0, 0, W, H).c;
  const things = FURNITURE.map(([x, y, w, d, h, paint, o = {}]) => {
    const x0 = Math.floor(iso(x, y + d)[0]) - 16, x1 = Math.ceil(iso(x + w, y)[0]) + 16, y0 = Math.floor(iso(x, y, h)[1]) - 14, y1 = Math.ceil(iso(x + w, y + d)[1]) + 8;
    return { ...sprite(paint, x0, y0, x1 - x0, y1 - y0), key: x + y + (w + d) / 2, area: [x, y, w, d], soft: o.soft };
  });
  const glow = sprite(g => LIGHTS.forEach(([x, y, z, c, r]) => { const [a, b] = iso(x, y, z), f = g.createRadialGradient(a, b, 0, a, b, r); f.addColorStop(0, c + '4c'); f.addColorStop(.4, c + '1c'); f.addColorStop(1, c + '00'); g.fillStyle = f; g.fillRect(a - r, b - r, r * 2, r * 2); }), 0, 0, W, H).c;
  const cut = glow.getContext('2d'); cut.globalCompositeOperation = 'destination-in'; cut.drawImage(back, 0, 0);
  return { back, things, glow };
}
