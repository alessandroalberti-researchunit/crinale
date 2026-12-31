// Forme del liquido (spec sito-liquido, L2 e L3): crinali e mappe a bordo pagina.
// Ogni forma assegna alle stesse N gocce posizione, raggio, densità e quota di colore, in pixel della finestra.
import { CARTA } from "./carta-data.js";

export const N = 2600;
const TAU = Math.PI * 2, { ridge: RIDGE, places: PLACES, shapes: SHAPES } = CARTA;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

// Generatore pseudocasuale con seme fisso: le forme sono identiche a ogni visita.
export function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = rnd => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd());

function inside(x, y, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[j];
    if ((y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) hit = !hit;
  }
  return hit;
}

// N punti distribuiti in modo uniforme sull'Italia stilizzata, e area coperta da ciascuno.
const LAND = (() => {
  const rnd = rng(7), all = [], step = 3.1;
  for (let y = 0; y < CARTA.h; y += step) {
    for (let x = 0; x < CARTA.w; x += step) {
      const px = x + (rnd() - 0.5) * step * 0.7, py = y + (rnd() - 0.5) * step * 0.7;
      if (SHAPES.some(s => inside(px, py, s))) all.push([px, py]);
    }
  }
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return { pts: Array.from({ length: N }, (_, i) => all[i % all.length]), area: (all.length * step * step) / N };
})();

function onRidge(u) {
  const f = clamp(u, 0, 0.9999) * (RIDGE.length - 1), k = Math.floor(f), t = f - k;
  return [RIDGE[k][0] + (RIDGE[k + 1][0] - RIDGE[k][0]) * t, RIDGE[k][1] + (RIDGE[k + 1][1] - RIDGE[k][1]) * t];
}

// Le gocce sono ordinate per angolo: passando da una forma all'altra il liquido scorre senza incroci caotici.
function pack(drops, cx, cy, meta) {
  const list = drops.map(d => ({ ...d, ang: Math.atan2(d.x - cx, cy - d.y) })).sort((a, b) => a.ang - b.ang);
  const f = { ...meta, cx, cy, x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N), a: new Float32Array(N), c: new Float32Array(N), s: new Float32Array(N), g: new Float32Array(N) };
  list.forEach((d, i) => {
    f.x[i] = d.x; f.y[i] = d.y; f.r[i] = d.r; f.a[i] = d.a ?? 0.26; f.c[i] = d.c || 0;
    f.s[i] = d.s || 0; f.g[i] = d.g || 0;
  });
  return f;
}

// Fiume: nasce sotto le vette (su computer accanto al titolo), aggira i testi, passa al centro e si allarga verso valle. Le gocce avanzano di area in area,
// quindi corrono dove il letto è stretto e rallentano dove è largo, con la stessa densità ovunque.
const WET = 10;  // da questa quota in su una goccia appartiene al fiume
function stream(w, h, wide, S) {
  const g = clamp(w / 1440, 1, 1.25), K = wide
    ? [[-226, -152], [-262, -112], [-246, -56], [-268, 4], [-322, 62], [-330, 124], [-296, 180], [-306, 232], [-256, 285], [-150, 324], [-30, 350], [48, 390], [48, 445], [0, Math.max(560, h * 0.6)]].map(([x, y]) => [w / 2 + x * g, h / 2 + y])
    : [[0.5, 0.245], [0.545, 0.268], [0.53, 0.295], [0.45, 0.315], [0.43, 0.345], [0.54, 0.385], [0.58, 0.415], [0.48, 0.445], [0.42, 0.475], [0.5, 0.51], [0.52, 0.56]].map(([x, y]) => [x * w, y * h]);
  const n = 740, SEG = 40, lanes = 7, path = [], rnd = rng(43), spline = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  for (let k = 0; k < K.length - 1; k++) for (let j = 0; j < SEG; j++) { const q = [K[Math.max(0, k - 1)], K[k], K[k + 1], K[Math.min(K.length - 1, k + 2)]]; path.push([0, 1].map(m => spline(...q.map(v => v[m]), j / SEG))); }
  const wideAt = u => S * (0.0055 + (wide ? 0.031 : 0.028) * u ** 1.5), cum = [0], last = path.length - 1;  // semilarghezza del letto
  for (let k = 1; k <= last; k++) cum.push(cum[k - 1] + 2 * wideAt(k / last) * Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
  const u = Float32Array.from({ length: n }, () => rnd()), off = Float32Array.from({ length: n }, (_, i) => ((i % lanes) / (lanes - 1)) * 2 - 1 + gauss(rnd) * 0.06), r = Math.max(3.8, S * 0.0095);
  const flow = (i, t, o) => {
    const v = ((u[i] + t * 0.018) % 1) * cum[last];
    let lo = 0, hi = last;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= v) lo = m; else hi = m; }
    const f = (v - cum[lo]) / (cum[hi] - cum[lo]), [ax, ay] = path[lo], [bx, by] = path[hi], l = Math.hypot(bx - ax, by - ay) || 1, p = (lo + f) / last;
    const d = wideAt(p) * (off[i] + 0.16 * Math.sin(p * 34 - t * 0.6 + off[i] * 2.5));
    o[0] = ax + (bx - ax) * f - ((by - ay) / l) * d; o[1] = ay + (by - ay) * f + ((bx - ax) / l) * d;
  };
  // punto sulla riva: u lungo il corso, lato, distanza dal bordo dell'acqua
  const bank = (v, side, gap) => { const k = Math.min(last - 1, Math.floor(v * last)), [ax, ay] = path[k], [bx, by] = path[k + 1], l = Math.hypot(bx - ax, by - ay) || 1, d = side * (wideAt(v) * 1.15 + gap); return [ax - ((by - ay) / l) * d, ay + ((bx - ax) / l) * d]; };
  return { n, r, bank, a: amp(cum[last], r, 0.85, n), flow, hop: (K.at(-1)[1] - K[0][1]) * 0.5 };
}

// Erba e ciottoli sulle rive, alberi sui pendii. La quota g sceglie il pigmento (vedi PIGMENTS in liquid.js) e la sua forza.
const VERDE = 1.9, MINERALS = [2.85, 3.85, 4.85, 5.85];
function flora(w, h, wide, S, bank) {
  const rnd = rng(59), out = [], put = (x, y, r, a, g) => out.push({ x, y, r: Math.max(2.6, r), a, c: 0, s: 0, g });
  for (let k = 0; k < 18; k++) {
    const [x, y] = bank(0.1 + 0.8 * ((k + rnd()) / 18), k % 2 ? 1 : -1, S * (0.008 + 0.022 * rnd())), H = S * (0.016 + 0.02 * rnd());
    for (let b = -1; b <= 1; b++) for (let j = 0; j < 3; j++) { const u = j / 2; put(x + b * H * (0.12 + 0.42 * u * u), y - H * u * (b ? 0.8 : 1.1), S * 0.0062 * (1.2 - 0.6 * u), 0.8, k % 5 === 3 ? 5.85 : VERDE); }
  }
  for (let k = 0; k < 12; k++) { const [x, y] = bank(0.15 + 0.8 * rnd(), k % 2 ? -1 : 1, S * (0.006 + 0.03 * rnd())); for (let j = 0; j < 3; j++) put(x + gauss(rnd) * S * 0.003, y + gauss(rnd) * S * 0.002, S * 0.007, 0.9, MINERALS[k % 3]); }
  for (const [tx, ty, z] of wide ? [[0.145, 0.7, 1], [0.168, 0.66, 0.8], [0.19, 0.71, 1.15], [0.212, 0.64, 0.75], [0.7, 0.67, 0.8], [0.725, 0.73, 1.1], [0.752, 0.69, 0.9], [0.782, 0.76, 1.2], [0.81, 0.72, 0.85]] : [[0.08, 0.425, 1], [0.15, 0.405, 0.8], [0.21, 0.435, 1.1], [0.75, 0.4, 0.8], [0.82, 0.435, 1.1], [0.9, 0.445, 1]]) {
    const H = S * 0.07 * z, x = tx * w, y = ty * h;
    for (let j = 0; j < 18; j++) { const u = j / 17, tier = (u * 4) % 1, half = H * 0.34 * (0.12 + 0.88 * u) * (0.45 + 0.55 * tier); put(x + (rnd() * 2 - 1) * half, y - H * (1 - u), S * 0.0085, 0.85, j % 6 === 5 ? 5.85 : VERDE); }
    for (let j = 0; j < 2; j++) put(x, y + H * (0.05 + 0.07 * j), S * 0.005, 0.9, 3.8);
  }
  return out;
}

// Il crinale dell'apertura: due vette, versanti in ombra più spessi, speroni a pennello, crinali lontani. Disegno originale.
// run(i, reach, o) serve all'ingresso: l'inchiostro parte dalla vetta e scende sui due lati fino alla quota reach (0 a 1).
// Con river (sezione contatto) una parte delle gocce scorre lento in un fiume che scende a valle, con erba, alberi e vene minerali.
export function mountain(w, h, wide, color, river) {
  const rnd = rng(17), S = wide ? h : Math.min(h * 0.75, w * 1.15), px = list => list.map(([x, y]) => [x * w, y * h]);
  const rough = (P, k, n) => { for (; n > 0; n--) P = P.flatMap((a, i) => { if (!i) return [a]; const b = P[i - 1], d = (rnd() - 0.5) * k; return [[(a[0] + b[0]) / 2 - (a[1] - b[1]) * d, (a[1] + b[1]) / 2 + (a[0] - b[0]) * d], a]; }); return P; };
  const crest = rough(px(wide
    ? [[-0.04, 0.82], [0.09, 0.64], [0.19, 0.52], [0.27, 0.37], [0.335, 0.25], [0.385, 0.175], [0.43, 0.235], [0.465, 0.21], [0.55, 0.115], [0.61, 0.17], [0.69, 0.225], [0.755, 0.345], [0.83, 0.48], [0.91, 0.66], [1.04, 0.8]]
    : [[-0.05, 0.4], [0.08, 0.34], [0.19, 0.27], [0.29, 0.21], [0.37, 0.237], [0.43, 0.22], [0.57, 0.168], [0.67, 0.217], [0.77, 0.255], [0.88, 0.32], [1.05, 0.39]]), 0.34, 3);
  const walk = P => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return L; };
  const at = (P, L, v) => { let i = 1; while (i < P.length - 1 && L[i] < v) i++; const t = clamp((v - L[i - 1]) / (L[i] - L[i - 1] || 1)), a = P[i - 1], b = P[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)]; };
  const CL = walk(crest), top = CL[crest.reduce((m, p, i) => (p[1] < crest[m][1] ? i : m), 0)], far = Math.max(top, CL.at(-1) - top), place = s => at(crest, CL, top + s * far);
  // ogni tratto: punti, semispessore T(u), quota lungo il crinale s(u), colore
  const shade = u => { let v = 0; for (let k = -3; k <= 3; k++) v += at(crest, CL, u * CL.at(-1) + k * S * 0.02)[2]; return clamp(v / 7 + 0.15); };
  const strokes = [{ P: crest, T: u => S * (0.0035 + 0.024 * shade(u) * (0.35 + 0.65 * Math.sin(u * 19 + 1) ** 2)), s: u => (u * CL.at(-1) - top) / far, c: 0, below: 1 }];
  for (let k = 0; k < 19; k++) {
    const s0 = ((k + rnd()) / 19) * 1.9 - 0.95, [x, y] = place(s0), mid = Math.abs(x / w - 0.5) < 0.24, side = s0 < 0 ? -1 : 1, len = S * (mid ? 0.05 + 0.06 * rnd() : 0.08 + 0.2 * rnd()), lean = side * (0.25 + 0.75 * rnd());
    for (let j = 0, m = 1 + Math.floor(rnd() * 2); j < m; j++) {
      const l = len * (1 - j * 0.28), ox = side * j * S * 0.013;
      strokes.push({ P: rough([[x + ox, y + S * 0.004], [x + ox + lean * l * 0.45, y + l * 0.5], [x + ox + lean * l, y + l]], 0.3, 2), T: u => S * (0.0075 - 0.002 * j) * (1 - u) ** 1.3 + S * 0.0012, s: () => s0, c: 0.25 });
    }
  }
  for (const P of wide ? [[[-0.03, 0.5], [0.05, 0.41], [0.1, 0.36], [0.15, 0.42], [0.2, 0.47]], [[0.82, 0.41], [0.87, 0.35], [0.92, 0.29], [0.96, 0.35], [1.03, 0.4]]] : [[[-0.05, 0.25], [0.05, 0.21], [0.14, 0.255]], [[0.82, 0.235], [0.92, 0.185], [1.05, 0.24]]])
    strokes.push({ P: rough(px(P), 0.32, 3), T: () => S * 0.0024, s: () => (P[0][0] < 0.5 ? -0.8 : 0.8), c: 1 });
  if (river) for (const k of strokes) k.c *= 0.2;  // il colore pieno resta all'acqua
  const drops = [], thin = Math.max(1.5, S * 0.004), D = 1.3, water = river ? stream(w, h, wide, S) : null;
  const put = (x, y, r, a, c, s, g) => drops.push({ x, y, r, a: clamp(a, 0.01, 0.9), c, s, g });
  // vene minerali: un tratto ogni quattro speroni e alcune fasce della cresta
  const ore = (k, u) => { if (!river || k.c > 0.15) return 0; if (!k.below) { const n = strokes.indexOf(k); return n % 4 === 1 ? MINERALS[(n >> 2) % 4] : 0; } const v = Math.sin(u * 47 + 1.3); return v > 0.62 ? MINERALS[Math.floor((u * 47 + 1.3) / TAU) % 4] : 0; };
  for (let k = 0; k < 30; k++) { const s = (rnd() * 2 - 1) * 0.9, [x, y] = place(s); put(x + gauss(rnd) * S * 0.05, y + (rnd() - 0.35) * S * 0.16, Math.max(3, S * (0.004 + 0.006 * rnd())), 0.9, river ? 0.1 : 0.6, s); }
  if (water) for (let k = 0; k < water.n; k++) { const o = [0, 0]; water.flow(k, 0, o); drops.push({ x: o[0], y: o[1], r: water.r, a: water.a, c: 1, s: WET + k }); }
  if (water) drops.push(...flora(w, h, wide, S, water.bank));
  // le gocce si dividono in proporzione all'inchiostro steso, la densità è corretta per avere tratti pieni a ogni spessore
  const cells = [];
  let sum = 0;
  for (const k of strokes) { const L = walk(k.P), n = Math.max(6, Math.round(L.at(-1) / 5)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, T = Math.max(k.T(u), 1.1); sum += (T + thin) * (L.at(-1) / n); cells.push([sum, k, L, u, 1 / n, T]); } }
  const M = N - drops.length;
  for (let i = 0, j = 0; i < M; i++) {
    const v = ((i + rnd()) / M) * sum;
    while (j < cells.length - 1 && cells[j][0] < v) j++;
    const [, k, L, u0, du, T] = cells[j], u = clamp(u0 + (rnd() - 0.5) * du), [x, y] = at(k.P, L, u * L.at(-1)), r = clamp(T * 1.15, Math.max(3.2, S * 0.0055), S * 0.014), room = Math.max(0, T - r * 0.4);
    put(x, y + (k.below ? rnd() * 2 * room : (rnd() * 2 - 1) * room), r, D / (((M * (T + thin)) / sum) * r * Math.min(1.07, (Math.PI * r) / (6 * T))), k.c, k.s(u), ore(k, u));
  }
  const f = pack(drops, w / 2, h * (wide ? 0.5 : 0.3), { color, kind: "segno" });
  if (water) { f.hop = water.hop; f.move = (i, t, o) => { if (f.s[i] >= WET) water.flow(f.s[i] - WET, t, o); else { o[0] = f.x[i]; o[1] = f.y[i]; } }; }
  f.run = (i, reach, o) => { const s = f.s[i]; if (Math.abs(s) <= reach) { o[0] = f.x[i]; o[1] = f.y[i]; } else { const p = place(Math.sign(s) * reach); o[0] = p[0]; o[1] = p[1]; } };
  return f;
}

// Mappa: il punto (mx, my) della carta cade in (sx, sy) sullo schermo, con la scala data. fn ritocca le singole gocce.
export function map({ at: [mx, my], to: [sx, sy], scale, color, fn }) {
  const rnd = rng(31), r = 2.7 * Math.sqrt(LAND.area) * scale;
  const P = ([x, y]) => [(x - mx) * scale + sx, (y - my) * scale + sy];
  const drops = LAND.pts.map((p, i) => {
    const d = { m: p, r, a: 0.26, c: 0 };
    if (fn) fn(d, i, rnd, scale);
    const [x, y] = P(d.m);
    return { x, y, r: d.r, a: d.a, c: d.c };
  });
  const [cx, cy] = P([200, 210]);
  return pack(drops, cx, cy, { color, kind: "mappa", P: lab => PLACES[lab] && P(PLACES[lab]) });
}

// Appennino come vena: quasi metà del liquido corre lungo la dorsale, il resto si separa in gocce.
const vein = (width, crater) => (d, i, rnd, scale) => {
  const k = i % 20;
  if (k < 9) {
    const u = rnd(), [x, y] = onRidge(u), swell = 0.55 + 0.45 * Math.sin(u * 17) ** 2;
    d.m = [x + gauss(rnd) * width * swell, y + gauss(rnd) * width * swell]; d.r = 4.6 * scale; d.c = 1; d.a = 0.2;
  } else if (k < 12) {
    const q = rnd() * TAU, s = Math.sqrt(rnd()) * crater;
    d.m = [PLACES.interne[0] + s * Math.cos(q), PLACES.interne[1] + s * Math.sin(q)]; d.r = 4.4 * scale; d.c = 1; d.a = 0.2;
  } else {
    // Le gocce sciolte si agganciano a una griglia esagonale: il lato digitale della carta.
    const s = 7.4, row = Math.round(d.m[1] / (s * 0.866)), off = row % 2 ? s / 2 : 0;
    d.m = [Math.round((d.m[0] - off) / s) * s + off, row * s * 0.866]; d.r = (2 + 1.5 * rnd()) * scale; d.a = 0.42;
  }
};

// Densità di ogni goccia perché N gocce di raggio r coprano l'area A senza buchi né eccessi.
const amp = (A, r, D = 1.35, n = N) => clamp((D * 3 * A) / (n * Math.PI * r * r), 0.01, 0.9);
const free = (cx, cy, color, seed, fn, meta) => {
  const rnd = rng(seed);
  return pack(Array.from({ length: N }, (_, i) => fn(i, rnd)), cx, cy, { color, kind: "forma", ...meta });
};
const disc = (rnd, R) => { const q = rnd() * TAU, s = Math.sqrt(rnd()) * R; return [s * Math.cos(q), s * Math.sin(q)]; };
// Nodi e filamenti: una quota delle gocce riempie i nodi in proporzione all'area, il resto corre sui collegamenti.
function web(cx, cy, color, seed, nodes, edges, thin, share = 0.62) {
  const area = nodes.reduce((s, n) => s + n[2] ** 2, 0), len = edges.reduce((s, [a, b]) => s + Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]), 0);
  const rn = nodes.reduce((s, n) => s + n[2], 0) / nodes.length * 0.5, inNodes = Math.round(N * share);
  const pick = (list, size, v) => { for (let k = 0; k < list.length; k++) { v -= size(list[k]); if (v <= 0) return k; } return list.length - 1; };
  const L = ([a, b]) => Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
  return free(cx, cy, color, seed, (i, rnd) => {
    if (i < inNodes) {
      const [x, y, R, c = 0] = nodes[pick(nodes, n => n[2] ** 2, rnd() * area)], [dx, dy] = disc(rnd, R * 0.82);
      return { x: x + dx, y: y + dy, r: rn, a: amp(Math.PI * area, rn, 1.4, inNodes), c };
    }
    const [a, b] = edges[pick(edges, L, rnd() * len)], u = rnd(), bow = Math.sin(u * Math.PI) * ((a * 7 + b * 3) % 5 - 2) * 9;
    const [ax, ay, , ac = 0] = nodes[a], [bx, by, , bc = 0] = nodes[b], l = Math.hypot(bx - ax, by - ay) || 1;
    return { x: ax + (bx - ax) * u - ((by - ay) / l) * bow, y: ay + (by - ay) * u + ((bx - ax) / l) * bow, r: thin, a: amp(len * thin * 1.1, thin, 1.3, N - inNodes), c: ac + (bc - ac) * u };
  });
}

// ---------- territori animati: Il Laboratorio, Aree interne, Elezioni (2026-12-31) ----------
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const frame = (w, h, wide) => wide ? { cx: w * 0.8, cy: h * 0.54, S: Math.min(h * 0.41, w * 0.19) } : { cx: w * 0.5, cy: h * 0.275, S: Math.min(w * 0.44, h * 0.165) };
const curve = (K, seg = 10) => { const out = [], sp = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); for (let k = 0; k < K.length - 1; k++) for (let j = 0; j < seg; j++) { const q = [K[Math.max(0, k - 1)], K[k], K[k + 1], K[Math.min(K.length - 1, k + 2)]]; out.push([0, 1].map(m => sp(...q.map(v => v[m]), j / seg))); } out.push(K.at(-1)); return out; };
const ruler = P => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return L; };
const along = (P, L, u) => { const v = clamp(u) * L.at(-1); let lo = 0, hi = L.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= v) lo = m; else hi = m; } const t = (v - L[lo]) / (L[hi] - L[lo] || 1); return [P[lo][0] + (P[hi][0] - P[lo][0]) * t, P[lo][1] + (P[hi][1] - P[lo][1]) * t]; };
// n gocce lungo i tratti {P, k peso, T semispessore, ...proprietà}, in proporzione a lunghezza e peso
function trace(strokes, n, rnd) {
  const L = strokes.map(s => ruler(s.P)), W = L.map((l, i) => l.at(-1) * (strokes[i].k || 1)), sum = W.reduce((a, b) => a + b, 0), out = [];
  let j = 0, acc = W[0];
  for (let i = 0; i < n; i++) { const v = ((i + 0.5) / n) * sum; while (acc < v && j < W.length - 1) acc += W[++j]; const s = strokes[j], u = clamp(1 - (acc - v) / W[j] + (rnd() - 0.5) * 0.01), [x, y] = along(s.P, L[j], u), T = s.T ? (typeof s.T === "function" ? s.T(u) : s.T) : 0; out.push({ ...s, r: s.r * (s.solid ? 1 : 1.28), P: null, T: null, x: x + (rnd() * 2 - 1) * T, y: y + (rnd() * 2 - 1) * T, u }); }
  return out;
}
// chiude una forma: la quota s conserva l'indice originale, live(j, t, o, i) può spostare la goccia e cambiarne densità e tinta
function finish(drops, cx, cy, live, color = "acqua") {
  const D = drops.slice(0, N); while (D.length < N) D.push({ x: cx, y: cy, r: 1, a: 0, c: 0 });
  const f = pack(D.map((d, j) => ({ ...d, s: j })), cx, cy, { color, kind: "forma" });
  f.move = (i, t, o) => { const j = f.s[i]; o[0] = D[j].x; o[1] = D[j].y; live(D[j], t, o, i, f); };
  const o = [0, 0]; for (let i = 0; i < N; i++) f.move(i, 0, o);  // densità iniziali, valide anche a movimento fermo
  return f;
}
// territorio visto dall'alto in un quadrato da -1 a 1: fiume, strade, case, campi, boschi
function land(seed) {
  const rnd = rng(seed), river = curve([[-1, -0.62], [-0.62, -0.48], [-0.4, -0.12], [-0.05, 0.02], [0.18, 0.34], [0.55, 0.48], [0.72, 0.78], [1, 0.9]]);
  const roads = [curve([[-1, 0.42], [-0.55, 0.36], [-0.1, 0.34], [0.2, 0.0], [0.5, -0.3], [1, -0.42]]), curve([[-0.3, 1], [-0.22, 0.62], [-0.1, 0.34], [-0.12, -0.3], [0.05, -0.62], [0.02, -1]]), curve([[0.2, 0], [0.45, 0.12], [0.75, 0.1], [1, 0.18]])];
  const houses = []; for (const R of roads) { const L = ruler(R); for (let k = 0; k < 12; k++) { const u = 0.08 + 0.84 * (k + rnd() * 0.6) / 12, [x, y] = along(R, L, u), [x2, y2] = along(R, L, u + 0.01), l = Math.hypot(x2 - x, y2 - y) || 1, d = (k % 2 ? 1 : -1) * (0.085 + 0.03 * rnd()); const p = [x - (y2 - y) / l * d, y + (x2 - x) / l * d]; if (houses.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.11)) houses.push([...p, 0.03 + 0.018 * rnd(), Math.atan2(y2 - y, x2 - x)]); } }
  const fields = [[-0.72, 0.74, 0.2, 0.3], [-0.72, 0.06, 0.17, 1.2], [0.62, -0.72, 0.21, 0.5], [0.42, -0.02 - 0.55, 0.12, 1.1], [0.3, 0.74, 0.19, -0.3], [0.8, 0.42, 0.13, 0.8]], woods = [[-0.52, -0.78, 0.2], [0.05, 0.62, 0.13], [0.78, -0.12, 0.14], [-0.35, 0.12, 0.09]];
  return { river, roads, houses, fields, woods };
}
const box = ([x, y, s, q]) => { const c = Math.cos(q), n = Math.sin(q), p = (a, b) => [x + a * s * c - b * s * n, y + a * s * n + b * s * c]; return [p(-1, -0.8), p(1, -0.8), p(1, 0.8), p(-1, 0.8), p(-1, -0.8)]; };
const roof = b => rows([b[0], b[1], b[2] * 0.92, b[3]], 4);
const rows = ([x, y, s, q], n = 5) => Array.from({ length: n }, (_, k) => { const b = (k / (n - 1)) * 2 - 1, c = Math.cos(q), m = Math.sin(q); return [[x - s * c - b * s * 0.75 * m, y - s * m + b * s * 0.75 * c], [x + s * c - b * s * 0.75 * m, y + s * m + b * s * 0.75 * c]]; });

// ---------- le immagini delle sezioni ----------
const IMG = {
  // Dove passa la lente la polvere si ordina in un paesaggio, e per qualche secondo ne resta traccia.
  capacita(w, h, wide) {
    const { cx, cy, S } = frame(w, h, wide), rnd = rng(227), M = land(5), R = 0.36, X = ([x, y]) => [cx + x * S * 1.06, cy + y * S], strokes = [], push = (P, o) => strokes.push({ P: P.map(X), c: 0, ...o });
    push(M.river, { k: 3, T: S * 0.016, r: S * 0.014, a: 0.85, c: 1 });
    M.roads.forEach(P => push(P, { k: 1.4, r: S * 0.011, a: 0.8, g: 3.7 }));
    M.houses.forEach((b, k) => roof([b[0], b[1], b[2] * 1.25, b[3]]).forEach(P => push(P, { k: 1.5, solid: 1, r: S * 0.0135, a: 0.95, g: k % 4 === 1 ? 3.8 : 0 })));
    M.fields.forEach((b, k) => rows(b, 6).forEach(P => push(P, { k: 1.2, r: S * 0.012, a: 0.75, g: k % 2 ? 1.8 : 2.9 })));
    M.woods.forEach(([x, y, s]) => { for (let k = 0; k < 9; k++) { const [dx, dy] = disc(rnd, s), q = 0.02; push([[x + dx - q, y + dy], [x + dx, y + dy - q], [x + dx + q, y + dy], [x + dx, y + dy + q], [x + dx - q, y + dy]], { k: 2, T: S * 0.012, r: S * 0.015, a: 0.8, g: k % 3 ? 1.9 : 5.8 }); } });
    const drops = trace(strokes, N - 330, rnd).map(d => ({ ...d, mx: d.x + gauss(rnd) * S * 0.17, my: d.y + gauss(rnd) * S * 0.17, a0: d.a, g0: d.g || 0, c0: d.c, r0: d.r }));
    for (let k = 0; k < 330; k++) { const hand = k >= 270; drops.push({ rim: 1, hand, q: hand ? (k - 270) / 60 : TAU * k / 270, off: (rnd() - 0.5) * (hand ? 0.045 : 0.018), x: cx, y: cy, r: S * 0.014, a: 0.9, c: 0 }); }
    const eye = t => [0.6 * Math.sin(t * 0.33 + 0.4), 0.58 * Math.sin(t * 0.21 + 2.3)];
    let stamp = -1, spots = [];
    return finish(drops, cx, cy, (d, t, o, i, f) => {
      if (t !== stamp) { stamp = t; spots = Array.from({ length: 9 }, (_, k) => { const [x, y] = eye(t - k * 0.55); return [cx + x * S * 1.06, cy + y * S, 1 - (k / 9) ** 1.4]; }); }
      const [lx, ly] = spots[0];
      if (d.rim) { if (d.hand) { const l = S * (R + 0.02 + d.q * 0.26); o[0] = lx + l * 0.707 - d.off * S * 0.7; o[1] = ly + l * 0.707 + d.off * S * 0.7; } else { const l = S * (R + d.off); o[0] = lx + l * Math.cos(d.q); o[1] = ly + l * Math.sin(d.q); } return; }
      let k = 0; for (const [x, y, m] of spots) k = Math.max(k, m * (1 - smooth(R * 0.88, R * 1.12, Math.hypot(d.x - x, d.y - y) / S)));
      o[0] = d.mx + (d.x - d.mx) * k; o[1] = d.my + (d.y - d.my) * k;
      const big = 1 + 3.2 * (1 - k); f.r[i] = d.r0 * big; f.a[i] = d.a0 * (0.32 + 0.68 * k) / big ** 2; f.c[i] = 0.35 + (d.c0 - 0.35) * k; f.g[i] = d.g0 ? Math.floor(d.g0) + (d.g0 % 1) * k : 0;
    });
  },
  // Rete dei laboratori, solo nella vista completa: accompagna la matrice delle capacità.
  capacita2(w, h, wide) {
    const cx = w * (wide ? 0.8 : 0.5), cy = h * (wide ? 0.54 : 0.27), S = wide ? Math.min(h * 0.4, w * 0.24) : Math.min(w * 0.34, h * 0.2), rnd = rng(23), nodes = [[cx, cy, S * 0.17, 0.4]];
    for (let k = 0; k < 11; k++) { const q = k * 2.4 + 0.5, d = S * (0.42 + 0.62 * ((k * 0.618) % 1)); nodes.push([cx + d * Math.cos(q), cy + d * Math.sin(q) * (wide ? 1.05 : 0.6), S * (0.05 + 0.075 * rnd()), 0]); }
    const edges = nodes.slice(1).map((_, k) => [0, k + 1]);
    for (let k = 1; k < 12; k++) edges.push([k, 1 + ((k + 2) % 11)]);
    const labs = ["interne", "migrazioni", "elezioni", "politica", "foresight", "altre"];  // un nodo per laboratorio
    return Object.assign(web(cx, cy, null, 23, nodes, edges, wide ? 9 : 7), { P: lab => nodes[labs.indexOf(lab) + 1], labs: true });
  },
  // Un borgo visto dall'alto: dalla piazza partono onde lente, al loro passaggio compaiono i legami con scuola, campi, bosco e paesi vicini.
  // I laboratori accendono le proprie parti: campi e bosco, paesi vicini, piazza, edificio pubblico.
  ricerche(w, h, wide) {
    const { cy, S } = frame(w, h, wide), cx = w * (wide ? 0.215 : 0.5), rnd = rng(223), at = (q, d) => [cx + Math.cos(q) * d * S * 1.02, cy + Math.sin(q) * d * S], strokes = [], push = (P, o) => strokes.push({ P, c: 0, ...o });
    const ring = (x, y, R, n = 40) => Array.from({ length: n + 1 }, (_, k) => [x + R * S * Math.cos(TAU * k / n), y + R * S * Math.sin(TAU * k / n)]);
    push(ring(cx, cy, 0.085), { k: 2.4, T: S * 0.004, r: S * 0.012, a: 0.9, g: 3.9 });
    const ways = Array.from({ length: 7 }, (_, k) => { const q = k * TAU / 7 + 0.25; return curve([at(q, 0.09), at(q + 0.06, 0.3), at(q - 0.09, 0.55), at(q + 0.07 * (k % 2 ? 1 : -1), 0.82), at(q + 0.1, 1.06)], 8); });
    ways.forEach(P => push(P, { k: 1, r: S * 0.0105, a: 0.7, g: 3.35 }));
    // case: tre giri attorno alla piazza, più fitte al centro
    for (const [d, n, s] of [[0.17, 9, 0.026], [0.27, 13, 0.027], [0.385, 14, 0.024]]) for (let k = 0; k < n; k++) { const q = TAU * (k + 0.3 * rnd()) / n + d * 9, [x, y] = at(q, d * (0.96 + 0.1 * rnd())), z = s * (0.8 + 0.6 * rnd()); roof([x, y, z * S * 1.05, q + 1.57]).forEach(P => push(P, { k: 1.5, solid: 1, r: S * 0.0125, a: 0.95, g: k % 4 === 1 ? 3.8 : 0 })); }
    // chiesa, scuola, bosco, campi, acqua, paesi vicini
    rows([...at(-1.1, 0.165), S * 0.05, 0.4], 5).forEach(P => push(P, { k: 2, solid: 1, r: S * 0.015, a: 0.95, g: 4.9 }));
    const spots = [[-0.35, 0.62], [0.75, 0.6], [1.75, 0.64], [2.7, 0.66], [3.75, 0.62], [4.75, 0.66]].map(([q, d]) => at(q, d));
    [[0, 2.9], [2, 1.75], [3, 2.9], [5, 1.8]].forEach(([k, g], m) => rows([...spots[k], S * 0.125, m * 0.9 + 0.3], 6).forEach(P => push(P, { k: 1.25, r: S * 0.0125, a: 0.75, g })));
    for (let k = 0; k < 15; k++) { const [dx, dy] = disc(rnd, S * 0.15); push(ring(spots[1][0] + dx, spots[1][1] + dy, 0.017, 10), { k: 2, T: S * 0.008, r: S * 0.016, a: 0.8, g: k % 3 ? 1.9 : 5.8 }); }
    push(curve([at(3.3, 1.12), at(3.5, 0.82), at(3.85, 0.62), at(4.2, 0.6), at(4.42, 0.8), at(4.5, 1.1)], 10), { k: 2.8, T: S * 0.012, r: S * 0.014, a: 0.85, c: 1 });
    const near = [at(0.2, 0.97), at(2.25, 0.97), at(5.4, 0.98)];
    near.forEach(([x, y]) => { for (let k = 0; k < 6; k++) roof([x + S * 0.068 * Math.cos(k * 1.05), y + S * 0.063 * Math.sin(k * 1.05), S * 0.021, k * 1.05]).forEach(Q => push(Q, { k: 1.4, solid: 1, r: S * 0.0115, a: 0.95 })); });
    const drops = [], P = [[cx, cy], ...spots, ...near], ties = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1], [7, 1], [7, 2], [8, 3], [8, 4], [9, 6], [9, 1]];
    for (let k = 0; k < 420; k++) drops.push({ wave: k % 2, q: TAU * k / 420, x: cx, y: cy, r: S * 0.02, a: 0, c: 1 });
    const arcs = ties.map(([a, b], k) => { const A = P[a], B = P[b], m = [(A[0] + B[0]) / 2 - (B[1] - A[1]) * 0.16, (A[1] + B[1]) / 2 + (B[0] - A[0]) * 0.16]; return { P: curve([A, m, B], 10), k: 1, r: S * 0.012, a: 0, c: 0.5, g: [4.95, 2.95, 5.9][k % 3], tie: 1 }; });
    drops.push(...trace(arcs, 480, rnd), ...trace(strokes, N - 900, rnd));
    const T = 6.5, reach = 1.18;
    const lights = { interne: [0, 1, 2, 3, 5].map(k => spots[k]), migrazioni: near, elezioni: [[cx, cy]], politica: [at(-1.1, 0.165)] };
    return Object.assign(finish(drops.map(d => ({ ...d, far: Math.hypot(d.x - cx, d.y - cy) / S, a0: d.a })), cx, cy, (d, t, o, i, f) => {
      if ("wave" in d) { const v = (t / T + d.wave * 0.5) % 1, R = v * reach * S * (1 + 0.02 * Math.sin(d.q * 5 + t)); o[0] = cx + R * 1.02 * Math.cos(d.q); o[1] = cy + R * Math.sin(d.q); f.a[i] = 0.75 * smooth(0, 0.12, v) * (1 - v) ** 0.8; return; }
      const age = ((t / T * 2 - (d.far / reach) * 2) % 1 + 1) % 1;  // quanto tempo è passato dall'ultima onda
      if (d.tie) f.a[i] = 0.85 * smooth(0, 0.06, age) * (1 - smooth(0.25, 0.95, age)); else f.a[i] = d.a0 * (0.62 + 0.38 * (1 - age));
    }), { lights: lab => lights[lab] || [], glow: S * S * 0.02 });
  },
  // Un borgo sul colle, di notte: le finestre si spengono una alla volta mentre qualcuno parte, si riaccendono quando qualcuno torna.
  interne(w, h, wide) {
    const { cx, cy, S } = frame(w, h, wide), rnd = rng(251), X = v => cx + v * S, Y = v => cy + v * S, drops = [], strokes = [], put = (x, y, r, a, o) => drops.push({ x: X(x), y: Y(y), r: S * r, a, c: 0, ...o });
    const line = (K, o) => strokes.push({ P: K.map(([x, y]) => [X(x), Y(y)]), c: 0, ...o });
    for (const K of [[[-1.1, 0.9], [-0.95, 0.77], [-0.82, 0.6], [-0.72, 0.42]], [[0.78, 0.44], [0.86, 0.6], [0.98, 0.74], [1.12, 0.83]], [[-1.0, 0.89], [-0.86, 0.76], [-0.72, 0.67], [-0.5, 0.64]], [[0.56, 0.64], [0.76, 0.68], [0.9, 0.79], [1.08, 0.9]]]) line(curve(K), { k: 1, T: S * 0.005, r: S * 0.0115, a: 0.6, g: 1.7 });
    // case addossate viste di fronte, dalla prima fila verso la cima: chi sta davanti copre chi sta dietro
    const panes = [], front = [], hidden = (x, y) => front.some(([l, r, t, e, m]) => x > l && x < r && y < e && y > t - m * (1 - Math.abs((x - (l + r) / 2) / ((r - l) / 2))));
    const house = (x, y, W, H, roof, wins, tone) => {
      const nx = Math.round(W / 0.0275), ny = Math.round(H / 0.0275), l = x - W / 2, open = wins.map(([u, v]) => [l + u * W, y - H * v]).filter(([u, v]) => !hidden(u, v) && !hidden(u, v + 0.02));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = [l + (i + 0.5) * W / nx, y - (j + 0.5) * H / ny]; if (!hidden(...q) && open.every(o => Math.abs(o[0] - q[0]) > 0.015 || Math.abs(o[1] - q[1]) > 0.019)) put(q[0], q[1], 0.0192, tone); }
      const m = Math.round(W / 0.0185); for (let i = 0; i <= m; i++) for (const z of [1, 0.45]) { const u = (i / m) * 2 - 1, q = [x + u * W * 0.54 * (z < 1 ? 0.8 : 1), y - H - roof * z * (1 - Math.abs(u))]; if (!hidden(...q)) put(q[0], q[1], 0.0145, 0.85, { g: 3.82 }); }
      open.forEach(o => panes.push(o)); front.push([l, x + W / 2, y - H, y, roof]);
    };
    for (let k = 0; k < 5; k++) {
      const mid = [0.02, 0.1, 0.06, 0.15, 0.13][k], span = [0.74, 0.6, 0.5, 0.31, 0.2][k]; let x = mid - span + 0.05 * rnd();
      while (x < mid + span - 0.05) { const W = 0.1 + 0.075 * rnd(), H = 0.12 + 0.085 * rnd(), c = x + W / 2; house(c, 0.58 - 0.145 * k - 0.05 * (1 - ((c - mid) / span) ** 2) + 0.025 * rnd(), W, H, 0.028 + 0.022 * rnd(), W > 0.135 ? [[0.28, 0.72], [0.72, 0.72], [0.28, 0.32]] : rnd() < 0.5 ? [[0.5, 0.7]] : [[0.5, 0.72], [0.5, 0.34]], [0.42, 0.62, 0.82, 0.55][Math.floor(rnd() * 4)]); x += W * 0.98 + (rnd() < 0.15 ? 0.03 : 0); }
    }
    house(0.25, -0.1, 0.085, 0.34, 0.075, [[0.5, 0.84]], 0.85); house(0.1, -0.1, 0.2, 0.15, 0.06, [[0.5, 0.6]], 0.6);  // campanile e chiesa
    for (const [x, y, z] of [[-0.93, 0.76, 1.15], [-0.84, 0.64, 0.95], [-0.79, 0.6, 1.2], [0.86, 0.62, 1.05], [0.93, 0.7, 1.3], [1.02, 0.77, 0.9]]) for (let j = 0; j < 20; j++) { const u = (j + 0.5) / 20; put(x + (rnd() * 2 - 1) * 0.03 * z * Math.sin(Math.PI * (0.12 + 0.86 * u)), y + 0.02 - 0.2 * z * u, 0.0165, 0.85, { g: j % 4 ? 1.92 : 5.85 }); }
    const way = curve([[-1.1, 1.0], [-0.55, 0.97], [0.1, 0.95], [0.6, 0.87], [0.62, 0.79], [0.2, 0.75], [-0.3, 0.73], [-0.36, 0.66], [-0.05, 0.6]]).map(([x, y]) => [X(x), Y(y)]), WL = ruler(way);
    strokes.push({ P: way, k: 1.3, T: S * 0.004, r: S * 0.0105, a: 0.65, c: 0, g: 3.4 });
    for (let k = 0; k < 64;) { const [x, y] = disc(rnd, 0.085); if (Math.hypot(x - 0.04, y + 0.022) > 0.076) { put(-0.62 + x, -0.66 + y, 0.0105, 0.95, { g: 2.95 }); k++; } }  // luna
    for (let k = 0; k < 30; k++) { const x = rnd() * 2.1 - 1.05, y = -0.98 + 0.75 * rnd() * (0.35 + 0.65 * Math.abs(x)); put(x, y, 0.0075 + 0.005 * rnd(), 0.75, { g: k % 3 ? 2.9 : 0, star: rnd() * TAU }); }
    // finestre: circa una su tre resta sempre accesa, le altre si spengono e tornano; ogni finestra ha il vetro e un alone
    panes.forEach(([x, y], k) => { const w0 = { stay: k % 3 === 0, off: 0.1 + 0.34 * rnd(), on: 0.54 + 0.36 * rnd() }; for (const [dx, dy] of [[-0.007, -0.01], [0.007, -0.01], [-0.007, 0.008], [0.007, 0.008]]) put(x + dx, y + dy, 0.0125, 0.9, { win: w0 }); put(x, y, 0.045, 0, { win: w0, halo: 1 }); });
    // lanterne sulla strada: prima scendono, poi risalgono
    for (let k = 0; k < 8; k++) for (let j = 0; j < 6; j++) { const [dx, dy] = disc(rnd, S * 0.012); drops.push({ x: way[0][0], y: way[0][1], dx, dy, trip: k < 4 ? 0.1 + k * 0.085 : 0.5 + (k - 4) * 0.095, back: k >= 4, r: S * 0.019, a: 0, c: 0, g: 2.98 }); }
    drops.push(...trace(strokes, N - drops.length, rnd));
    return finish(drops, cx, cy + S * 1.2, (d, t, o, i, f) => {  // centro sotto il disegno: l'ordine per angolo non taglia la strada
      const p = (t / 22) % 1;
      if (d.win) { const lit = d.win.stay ? 1 : 1 - smooth(d.win.off, d.win.off + 0.02, p) + smooth(d.win.on, d.win.on + 0.02, p), k = lit * (0.94 + 0.06 * Math.sin(t * 2.3 + d.x)); if (d.halo) { f.a[i] = 0.085 * k; f.g[i] = 2.98; } else { f.g[i] = 2 + 0.98 * k; f.r[i] = d.r * (1 + 0.18 * k); } }
      else if (d.star) f.a[i] = d.a * (0.65 + 0.35 * Math.sin(t * 0.9 + d.star));
      else if (d.trip) { const u = (p - d.trip) / 0.17, v = clamp(d.back ? u : 1 - u), [x, y] = along(way, WL, v); o[0] = x + d.dx; o[1] = y + d.dy; f.a[i] = u <= 0 || u >= 1 ? 0 : 0.95 * smooth(0, 0.08, u) * smooth(0, 0.08, 1 - u); }
    });
  },
  // Correnti: le gocce scorrono davvero da un bordo all'altro e i letti si stringono al centro, come un corridoio.
  migrazioni(w, h, wide) {
    const lanes = 6, M = 80, W = w + 2 * M, u = new Float32Array(N), lane = new Uint8Array(N), off = new Float32Array(N), rnd = rng(61);
    const width = [15, 7, 20, 9, 13, 6].map(v => v * (wide ? 1 : 0.6)), mid = wide ? 0.55 : 0.3, open = wide ? 0.17 : 0.08;
    for (let i = 0; i < N; i++) { u[i] = rnd(); lane[i] = i % lanes; off[i] = gauss(rnd) * 0.5; }
    const at = (i, t, o) => {
      const l = lane[i], v = (u[i] + t * (0.016 + 0.007 * ((l * 5) % 3)) * (l % 2 ? -1 : 1) + 100) % 1;
      const spread = (l - 2.5) * open * (0.3 + 0.7 * Math.abs(2 * v - 1) ** 1.3);
      o[0] = v * W - M; o[1] = h * (mid + spread + 0.028 * Math.sin(v * 7 + l * 1.9 + t * 0.25)) + off[i] * width[l];
    };
    const o = [0, 0], r = wide ? 17 : 11, form = { x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N), a: new Float32Array(N), c: new Float32Array(N), color: "migrazioni", kind: "forma", move: at };
    for (let i = 0; i < N; i++) { at(i, 0, o); form.x[i] = o[0]; form.y[i] = o[1]; form.r[i] = r * (0.7 + width[lane[i]] / 34); form.a[i] = amp(W * lanes * r, r, 1.7); form.c[i] = lane[i] % 2 ? 1 : 0.15; }
    return form;
  },
  // Quattro fogli della stessa città: strade, sezioni elettorali, edifici, persone. Si uniscono e si riaprono.
  elezioni(w, h, wide) {
    const cx = w * (wide ? 0.765 : 0.5), cy = h * (wide ? 0.545 : 0.275), S = wide ? Math.min(h * 0.4, w * 0.225) : Math.min(w * 0.44, h * 0.155), rnd = rng(241), n = 4, drops = [], strokes = [];
    const P = ([x, y], z = 0) => [cx + (x - y) * S * 0.5, cy + (x + y) * S * 0.19 - z * S], line = (lv, a, b, o) => strokes.push({ P: [a, b], lv, c: 0, ...o });
    const V = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => [i, j].map(k => (k / n) * 2 - 1 + (k > 0 && k < n ? (rnd() - 0.5) * 0.14 : 0)))), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const cells = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cells.push([V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]]);
    const inQ = (q, u, v) => mix(mix(q[0], q[1], u), mix(q[3], q[2], u), v), park = 6;
    // area piena: m per k gocce regolari dentro il quadrilatero q, all'altezza z
    const fill = (lv, q, m, k, z, o) => { for (let a = 0; a < m; a++) for (let b = 0; b < k; b++) { const [x, y] = P(inQ(q, (a + 0.5) / m, (b + 0.5) / k), z); drops.push({ x, y, lv, c: 0, ...o }); } };
    const inner = (q, u0, v0, u1, v1) => [inQ(q, u0, v0), inQ(q, u1, v0), inQ(q, u1, v1), inQ(q, u0, v1)];
    for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) for (const [a, b] of [[V[i][j], V[i][j + 1]], [V[j][i], V[j + 1][i]]]) line(0, P(a), P(b), { r: S * 0.0125, a: 0.85, g: i === 2 ? 2.95 : 3.6, k: i === 2 ? 1.6 : 1 });
    fill(0, inner(cells[park], 0.2, 0.2, 0.8, 0.8), 4, 4, 0, { r: S * 0.02, a: 0.7, g: 1.95 });
    cells.forEach((q, k) => { const [c, g, a] = [[0, 0, 0.62], [1, 0, 0.5], [0, 4.9, 0.55], [1, 0, 0.25]][[0, 3, 1, 2, 1, 2, 3, 0, 3, 0, 2, 1, 2, 1, 0, 3][k]]; fill(1, inner(q, 0.1, 0.1, 0.9, 0.9), 6, 6, 0, { r: S * 0.0215, a, c, g }); });
    const tall = [0.1, 0.17, 0.12, 0.08, 0.15, 0.3, 0, 0.13, 0.11, 0.24, 0.34, 0.16, 0.07, 0.14, 0.19, 0.1];
    cells.forEach((q, k) => { if (k === park) return; const H = tall[k], b = inner(q, 0.24, 0.24, 0.76, 0.76), g = k % 5 === 3 ? 3.9 : 0; fill(2, b, 5, 5, H, { r: S * 0.014, a: 0.95, g });
      for (const [a, c] of [[b[1], b[2]], [b[2], b[3]]]) for (let j = 0; j <= 4; j++) { const f = mix(a, c, j / 4); line(2, P(f), P(f, H), { solid: 1, r: S * 0.0095, a: j % 4 ? 0.5 : 0.9, g, c: j % 4 ? 0.6 : 0.1, k: 1.15 }); } });
    // persone: testa e corpo, a piccoli gruppi
    cells.forEach((q, k) => { for (let j = 0; j < 2 + (k * 7) % 3; j++) { const [x, y] = P(inQ(q, 0.15 + 0.7 * rnd(), 0.15 + 0.7 * rnd())), g = [4.95, 2.95, 0, 5.9][(k + j) % 4]; drops.push({ x, y: y - S * 0.052, lv: 3, r: S * 0.012, a: 0.95, c: 0, g }); for (let m = 0; m < 4; m++) drops.push({ x: x + (m % 2 ? 1 : -1) * S * 0.003, y: y - S * 0.032 + m * S * 0.0085, lv: 3, r: S * 0.0105, a: 0.9, c: 0, g }); } });
    [[-1, -1], [1, -1], [1, 1], [-1, 1], ...[1, 4, 9, 11, 14].map(k => inQ(cells[k], 0.5, 0.5))].forEach((q, k) => { const [x, y] = P(q); for (let j = 0; j < 26; j++) drops.push({ x, y, lv: j / 25 * 3, r: S * 0.0095, a: k < 4 ? 0.5 : 0.85, c: 0.5, g: k < 4 ? 0 : 2.95 }); });
    drops.push(...trace(strokes, N - drops.length, rnd));
    return finish(drops, cx, cy, (d, t, o) => { const open = smooth(-0.55, 0.6, Math.cos(t * TAU / 11)); o[1] = d.y - (d.lv - 1.4) * S * (0.012 + 0.45 * open); }, "elezioni");
  },
  politica(w, h, wide) {
    const cx = w * (wide ? 0.17 : 0.5), cy = h * (wide ? 0.78 : 0.4), k = wide ? h : Math.min(w * 0.95, h * 0.6), seats = [], r = k * 0.0135;
    for (let row = 0; row < 7; row++) { const R = k * (0.2 + row * 0.058), n = Math.round((Math.PI * R) / (k * 0.047)); for (let j = 0; j <= n; j++) seats.push([cx - R * Math.cos((Math.PI * j) / n), cy - R * Math.sin((Math.PI * j) / n), row / 6]); }
    return free(cx, cy - k * 0.2, "politica", 81, (i, g) => { const [x, y, c] = seats[i % seats.length], [dx, dy] = disc(g, r * 0.55); return { x: x + dx, y: y + dy, r: r * 1.05, a: 0.11, c }; });
  },
  politica2(w, h, wide) {
    const P = wide ? [[0.2, 0.75], [0.12, 0.4], [0.25, 0.19]] : [[0.72, 0.36], [0.45, 0.28], [0.18, 0.18]], S = wide ? h : h * 0.6;
    const nodes = P.map(([x, y], i) => [w * x, h * y, S * [0.085, 0.06, 0.07][i], 1]);
    for (let k = 0; k < 9; k++) { const b = nodes[k % 3], q = k * 2.1; nodes.push([b[0] + S * 0.15 * Math.cos(q), b[1] + S * 0.13 * Math.sin(q), S * 0.014, 0]); }
    return web(w * 0.19, h * 0.45, "politica", 83, nodes, [[0, 1], [1, 2], [2, 0], ...Array.from({ length: 9 }, (_, k) => [k % 3, k + 3])], wide ? 8 : 5, 0.6);
  },
  // Delta dei futuri: un fiume nasce a sinistra, il presente, e si divide in canali che corrono in orizzontale verso destra.
  // Ogni goccia percorre un canale fino alla foce: tanti futuri dallo stesso punto di partenza. Fra i canali, sabbia ed erba.
  foresight(w, h, wide) {
    const rnd = rng(97), P = ([x, y]) => [x * w, y * h], S = wide ? h : Math.min(h * 0.5, w * 0.95), n = 30, SEG = 14;
    const base = P(wide ? [0.44, 0.52] : [-0.06, 0.25]), knot = P(wide ? [0.55, 0.45] : [0.2, 0.28]);
    const rim = (wide ? [[0.92, 1.05], [1.0, 1.02], [1.05, 0.93], [1.06, 0.8], [1.06, 0.65], [1.06, 0.5], [1.06, 0.36], [1.06, 0.22], [1.04, 0.1], [0.94, 0.03]]
      : [[0.66, 0.5], [0.84, 0.51], [1.02, 0.49], [1.06, 0.42], [1.06, 0.34], [1.06, 0.27], [1.06, 0.2], [1.03, 0.13], [0.86, 0.1], [0.68, 0.1]]).map(P);
    const end = v => { const q = clamp(v, 0, 0.9999) * (rim.length - 1), k = Math.floor(q); return [0, 1].map(m => rim[k][m] + (rim[k + 1][m] - rim[k][m]) * (q - k)); };
    const tips = Array.from({ length: n }, (_, k) => { const e = end(((k + rnd()) / n) ** 0.85), s = 0.84 + 0.16 * rnd(); return [0, 1].map(m => knot[m] + (e[m] - knot[m]) * s); });
    // i canali vicini condividono la strada in gruppi disuguali, che si dividono a distanze diverse: un ramo principale e altri minori
    const BIG = [0, 3, 14, 18, 27, n], SMALL = [0, 1, 3, 7, 9, 14, 16, 18, 21, 26, 27, n];
    const span = (k, cuts) => { const g = cuts.findLastIndex(c => c <= k); return [cuts[g], cuts[g + 1]]; };
    const node = (k, cuts, f) => { const [lo, hi] = span(k, cuts), list = tips.slice(lo, hi), r = rng(1000 * cuts.length + lo), a = [0, 1].map(m => list.reduce((s, q) => s + q[m], 0) / list.length), g = f * (0.72 + 0.56 * r()); return [knot[0] + (a[0] - knot[0]) * g * 1.1 + (r() - 0.5) * S * 0.07, knot[1] + (a[1] - knot[1]) * g ** 1.1 + (r() - 0.5) * S * 0.13]; };
    // anse: la stessa deformazione vale per tutti i canali, così quelli che corrono insieme restano insieme
    const bend = ([x, y, v]) => { const p = x / S, q = y / S; return [x + S * 0.03 * Math.sin(q * 10 + 2), y + S * (0.04 * Math.sin(p * 8 + 0.6) + 0.018 * Math.sin(p * 19 + q * 7)), v]; };
    const spline = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
    const roads = tips.map((tip, k) => {
      const K = [base, knot, node(k, BIG, 0.24), node(k, BIG, 0.42), node(k, SMALL, 0.66), tip], wd = c => { const [lo, hi] = span(k, c); return Math.sqrt(hi - lo); }, T = [0.044, 0.036, 0.0085 * wd(BIG), 0.0056 * wd(BIG), 0.0052 * wd(SMALL), 0.006].map(v => v * S), pts = [];
      for (let q = 0; q < 5; q++) for (let s = 0; s < SEG; s++) { const u = s / SEG, near = [K[Math.max(0, q - 1)], K[q], K[q + 1], K[Math.min(5, q + 2)]]; pts.push([spline(...near.map(v => v[0]), u), spline(...near.map(v => v[1]), u), T[q] + (T[q + 1] - T[q]) * u]); }
      pts.push([...tip, T[5]]);
      pts.forEach((p, q) => { pts[q] = bend(p); });
      const L = [0]; for (let q = 1; q < pts.length; q++) L.push(L[q - 1] + Math.hypot(pts[q][0] - pts[q - 1][0], pts[q][1] - pts[q - 1][1]));
      return { pts, L };
    });
    const flow = Math.round(N * 0.86), r = Math.max(3.2, S * 0.0085), u0 = Float32Array.from({ length: flow }, () => rnd()), off = Float32Array.from({ length: flow }, () => rnd() * 2 - 1), pace = Float32Array.from({ length: n }, () => 0.022 + 0.014 * rnd());
    const at = (i, t, o) => {
      const k = i % n, { pts, L } = roads[k], v = ((u0[i] + t * pace[k]) % 1) ** 0.68 * L[L.length - 1];  // veloce all'inizio, più lenta verso la foce
      let lo = 0, hi = L.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= v) lo = m; else hi = m; }
      const f = (v - L[lo]) / (L[hi] - L[lo] || 1), [ax, ay, ta] = pts[lo], [bx, by, tb] = pts[hi], l = Math.hypot(bx - ax, by - ay) || 1, far = v / L[L.length - 1];
      const d = off[i] * (ta + (tb - ta) * f) + far * far * S * 0.007 * Math.sin(t * 0.7 + k * 0.9 + far * 5);
      o[0] = ax + (bx - ax) * f - ((by - ay) / l) * d; o[1] = ay + (by - ay) * f + ((bx - ax) / l) * d;
      return far;
    };
    // isole: a metà fra due canali vicini, dove c'è spazio
    const isles = [];
    for (let k = 0; k < n - 1; k++) for (const q of [38, 46, 54, 62]) { const [ax, ay] = roads[k].pts[q], [bx, by] = roads[k + 1].pts[q], gap = Math.hypot(bx - ax, by - ay); if (gap > S * 0.045 && gap < S * 0.3) isles.push([(ax + bx) / 2, (ay + by) / 2, gap, isles.length % 3 === 1]); }
    // la quota s lega ogni goccia al suo percorso anche dopo il riordino; le altre formano le isole e restano ferme
    const o = [0, 0];
    const f = free(knot[0], knot[1], "ink", 98, (i, g) => {
      if (i < flow) { at(i, 0, o); return { x: o[0], y: o[1], r: r * (0.85 + 0.3 * g()), a: 0.85, c: 0, s: i + 1 }; }
      const [x, y, gap, green] = isles[i % isles.length], e = Math.min(gap, S * 0.09);
      return { x: x + gauss(g) * e * 0.11, y: y + gauss(g) * e * 0.24, r: r * (0.7 + 0.5 * g()), a: 0.6, c: 0, g: green ? VERDE : 2.98 };
    });
    f.hop = S * 0.4; f.hopx = Math.min(f.hop, w * 0.25);  // più corto della distanza fra foce e sorgente anche su schermi alti e stretti
    f.move = (i, t, o) => { const s = f.s[i]; if (s > 0) at(s - 1, t, o); else { o[0] = f.x[i]; o[1] = f.y[i]; } };
    return f;
  },
  foresight2(w, h, wide) {
    const cx = w * (wide ? 0.86 : 0.5), cy = h * (wide ? 0.52 : 0.27), d = (wide ? h * 0.17 : h * 0.075), R = d * 0.62, r = R * 0.3;
    return free(cx, cy, "foresight", 93, (i, g) => {
      const q = i % 4, sx = q % 2 ? 1 : -1, sy = q > 1 ? 1 : -1, t = g() * TAU, edge = R * (1 + 0.16 * Math.sin(3 * t + q * 2) + 0.09 * Math.sin(5 * t + q)), s = i % 9 === 0 ? 1.15 + g() * 0.5 : Math.sqrt(g());
      return { x: cx + sx * d + s * edge * Math.cos(t), y: cy + sy * d + s * edge * Math.sin(t), r: i % 9 === 0 ? r * 0.35 : r, a: i % 9 === 0 ? 0.5 : amp(4 * Math.PI * R * R, r, 1.4), c: [1, 0.55, 0.25, 0][q] };
    });
  },
  // Arcipelago alla deriva: ogni isola gira lentamente attorno al proprio punto.
  altre(w, h, wide) {
    const n = wide ? 34 : 18, rnd = rng(101), isle = Array.from({ length: n }, (_, k) => {
      const edge = k % 3 !== 0, x = wide ? (edge ? (k % 2 ? 0.8 + rnd() * 0.22 : rnd() * 0.14 - 0.02) : rnd()) : rnd();
      return [w * x, h * (wide ? 0.1 + ((k * 0.618) % 1) * 0.85 : 0.12 + rnd() * 0.3), (wide ? h : w) * (0.012 + 0.05 * rnd() ** 2.2), rnd() * TAU];
    });
    const area = isle.reduce((s, a) => s + a[2] ** 2, 0), who = new Uint8Array(N), dx = new Float32Array(N), dy = new Float32Array(N);
    const form = { x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N), a: new Float32Array(N), c: new Float32Array(N), color: null, kind: "forma" };
    let i = 0;
    isle.forEach(([, , R], k) => { const m = k === n - 1 ? N - i : Math.min(N - i, Math.max(12, Math.floor((N * R * R) / area))); for (let j = 0; j < m; j++, i++) { [dx[i], dy[i]] = disc(rnd, R * 0.85); who[i] = k; form.r[i] = Math.max(6, R * 0.5); form.a[i] = clamp(4.2 * R * R / (m * form.r[i] ** 2), 0.02, 0.6); } });
    form.move = (j, t, o) => { const [x, y, R, q] = isle[who[j]], s = 0.12 + 0.6 / R; o[0] = x + dx[j] + Math.cos(q + t * s) * 26; o[1] = y + dy[j] + Math.sin(q * 1.7 + t * s) * 20; };
    const o = [0, 0];
    for (let j = 0; j < N; j++) { form.move(j, 0, o); form.x[j] = o[0]; form.y[j] = o[1]; }
    return form;
  },
  // Barre che pulsano come un suono: la sala che si riempie.
  eventi(w, h, wide) {
    const n = wide ? 44 : 20, gap = w / n, cy = h * (wide ? 0.66 : 0.27), H = h * (wide ? 0.24 : 0.12), u = new Float32Array(N), rnd = rng(111), r = Math.min(13, gap * 0.36);
    const form = { x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N).fill(r), a: new Float32Array(N), c: new Float32Array(N), color: null, kind: "forma" };
    const tall = (k, t) => 0.12 + 0.88 * Math.abs(Math.sin(k * 0.37 + t * 0.9) * Math.sin(k * 0.113 - t * 0.41 + 1) * Math.cos(k * 0.9 + t * 0.6) ** 2 + 0.25 * Math.sin(k * 0.21 + t * 0.5));
    for (let i = 0; i < N; i++) { u[i] = rnd() * 2 - 1; form.x[i] = (i % n + 0.5) * gap + gauss(rnd) * 0.8; form.a[i] = amp(n * H * 1.1 * r, r, 1.25); }
    form.move = (i, t, o) => { o[0] = form.x[i]; o[1] = cy + u[i] * H * tall(i % n, t); };
    const o = [0, 0];
    for (let i = 0; i < N; i++) { form.move(i, 0, o); form.y[i] = o[1]; }
    return form;
  },
  // Impronta fatta di isolinee: identità e cartografia nello stesso disegno.
  chi(w, h, wide) {
    const cx = w * (wide ? 0.8 : 0.5), cy = h * (wide ? 0.52 : 0.27), S = wide ? h * 0.4 : h * 0.16, n = 10, r = S * 0.021, tot = n * (n + 1) / 2;
    return free(cx, cy, null, 131, (i, g) => {
      let v = g() * tot, k = 1; while (v > k && k < n) { v -= k; k++; }
      let t = g() * TAU; const cut = (k * 2.17) % TAU; if (Math.abs(((t - cut + Math.PI * 3) % TAU) - Math.PI) < 0.2) t += 0.45;
      const R = (S * k) / n * (1 + 0.05 * Math.sin(2 * t + k * 0.5) + 0.035 * Math.sin(3 * t - k * 0.3));
      return { x: cx + R * 0.76 * Math.cos(t) + S * 0.02 * k * Math.sin(k), y: cy + R * Math.sin(t) + (n - k) * S * 0.022 + gauss(g), r: r * 1.35, a: 0.27, c: 0 };
    });
  },
};

export function buildForms(ids, w, h, colors) {
  const wide = w >= 1024, unit = h / CARTA.h, forms = {};
  forms["segno:apertura"] = mountain(w, h, wide, "ink");
  forms["forma:interne2"] = map({ at: PLACES.interne, to: [w * (wide ? 0.86 : 0.7), h * (wide ? 0.5 : 0.2)], scale: unit * (wide ? 3.1 : 1.5), color: "interne", fn: vein(1.7, 13) });
  forms["segno:contatto"] = mountain(w, h, wide, "acqua", true);
  for (const [name, make] of Object.entries(IMG)) if (ids.includes(name.replace(/\d$/, ""))) forms["forma:" + name] = make(w, h, wide);
  return forms;
}
