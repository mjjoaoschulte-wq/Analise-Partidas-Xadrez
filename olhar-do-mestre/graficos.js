/* Gráficos em SVG com leitura por toque, mouse e teclado. Nomes entram sempre como texto. */
const NS = "http://www.w3.org/2000/svg";
const el = (t, a, p, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; if (p) p.append(e); return e; };
let dica;
function mostra(x, y, titulo, linhas) {
  if (!dica) { dica = document.createElement("div"); dica.className = "tip"; document.body.append(dica); }
  dica.textContent = ""; const h = document.createElement("div"); h.className = "tt"; h.textContent = titulo; dica.append(h);
  linhas.forEach(([v, n, c]) => { const d = document.createElement("div"); if (c) { const k = document.createElement("i"); k.style.background = c; d.append(k); } const b = document.createElement("b"); b.textContent = v; d.append(b, " " + n); dica.append(d); });
  dica.hidden = false; const w = dica.offsetWidth, ht = dica.offsetHeight;
  dica.style.left = Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)) + "px"; dica.style.top = (y - ht - 12 < 6 ? y + 16 : y - ht - 12) + "px";
}
export const esconde = () => { if (dica) dica.hidden = true; };
addEventListener("scroll", esconde, { passive: true });

function passo(max, alvo) { const b = 10 ** Math.floor(Math.log10(max / alvo || 1)); return [1, 2, 5, 10].map(k => k * b).find(s => max / s <= alvo) || b * 10; }
function base(cx, rot, H) { cx.textContent = ""; const W = Math.max(260, cx.clientWidth), s = el("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": rot, tabindex: 0 }, cx); return [s, W]; }
function leitura(s, pts, W, ao) { // pts: [{x}]; acha o mais perto na horizontal
  let i = -1; const vai = (k, e) => { i = Math.max(0, Math.min(pts.length - 1, k)); const r = s.getBoundingClientRect(); ao(i, r.left + pts[i].x * r.width / W, e ? e.clientY : r.top + 30); };
  const perto = e => { const r = s.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width; let b = 0; pts.forEach((p, k) => { if (Math.abs(p.x - x) < Math.abs(pts[b].x - x)) b = k; }); vai(b, e); };
  const sai = () => { ao(-1); esconde(); };
  s.addEventListener("pointermove", perto); s.addEventListener("pointerdown", perto); s.addEventListener("pointerleave", sai); s.addEventListener("blur", sai);
  s.addEventListener("keydown", e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); vai(i < 0 ? pts.length - 1 : i + (e.key === "ArrowRight" ? 1 : -1)); } });
}
function eixoX(s, pts, H, W) { // rótulos sem encostar um no outro
  const cada = Math.max(1, Math.ceil(pts.length * 62 / (W - 50)));
  for (let i = pts.length - 1; i >= 0; i -= cada) el("text", { x: Math.max(50, Math.min(W - 22, pts[i].x)), y: H - 6, "text-anchor": "middle", class: "ax" }, s, pts[i].rot);
}

/* linha: dados [{rot, titulo, v, obs}] */
export function linha(cx, rot, dados, { cor, nome, H = 200 }) {
  const [s, W] = base(cx, rot, H), L = 40, R = 46, T = 14, B = 26, vs = dados.map(d => d.v);
  let mn = Math.min(...vs), mx = Math.max(...vs); const st = passo(Math.max(mx - mn, 40), 4); mn = Math.floor((mn - 1) / st) * st; mx = Math.ceil((mx + 1) / st) * st;
  const Y = v => T + (mx - v) / (mx - mn) * (H - T - B), X = i => dados.length === 1 ? (L + W - R) / 2 : L + 6 + i * (W - L - R - 6) / (dados.length - 1);
  for (let v = mn; v <= mx; v += st) { el("line", { x1: L, x2: W - R + 6, y1: Y(v), y2: Y(v), class: "gr" }, s); el("text", { x: L - 6, y: Y(v) + 4, "text-anchor": "end", class: "ax" }, s, v); }
  const pts = dados.map((d, i) => ({ x: X(i), y: Y(d.v), rot: d.rot })), path = pts.map((p, i) => (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1)).join("");
  if (pts.length > 1) { el("path", { d: path + "L" + pts[pts.length - 1].x + " " + (H - B) + "L" + pts[0].x + " " + (H - B) + "Z", fill: cor, opacity: .1 }, s); el("path", { d: path, fill: "none", stroke: cor, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, s); }
  const u = pts[pts.length - 1]; el("circle", { cx: u.x, cy: u.y, r: 5, fill: cor, class: "an" }, s); el("text", { x: u.x + 9, y: u.y + 4, class: "vl" }, s, vs[vs.length - 1]);
  eixoX(s, pts, H, W);
  const fio = el("line", { y1: T, y2: H - B, class: "fio", visibility: "hidden" }, s), pt = el("circle", { r: 5, fill: cor, class: "an", visibility: "hidden" }, s);
  leitura(s, pts, W, (i, x, y) => { const v = i < 0 ? "hidden" : "visible"; fio.setAttribute("visibility", v); pt.setAttribute("visibility", v); if (i < 0) return; fio.setAttribute("x1", pts[i].x); fio.setAttribute("x2", pts[i].x); pt.setAttribute("cx", pts[i].x); pt.setAttribute("cy", pts[i].y); mostra(x, y, dados[i].titulo, [[dados[i].v, nome, cor]].concat(dados[i].obs ? [[dados[i].obs, ""]] : [])); });
}
/* colunas empilhadas: dados [{rot, titulo, v:[a,b], extra:[[valor,nome]]}], series [{nome,cor}] */
export function colunas(cx, rot, dados, { series, H = 180, max, suf = "" }) {
  const [s, W] = base(cx, rot, H), L = 40, R = 8, T = 12, B = 26, tot = dados.map(d => d.v.reduce((a, b) => a + (b || 0), 0));
  let st = max ? max / 4 : Math.max(1, passo(Math.max(4, ...tot), 4)); const mx = max || Math.ceil(Math.max(4, ...tot) / st) * st, Y = v => T + (mx - v) / mx * (H - T - B), slot = (W - L - R) / dados.length, bw = Math.min(24, Math.max(3, slot - 3));
  for (let v = 0; v <= mx; v += st) { el("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: v ? "gr" : "bs" }, s); el("text", { x: L - 6, y: Y(v) + 4, "text-anchor": "end", class: "ax" }, s, v + suf); }
  const pts = dados.map((d, i) => ({ x: L + slot * (i + .5), rot: d.rot })), gs = [];
  dados.forEach((d, i) => {
    const g = el("g", {}, s); gs.push(g); let y0 = 0; const ult = d.v.reduce((a, v, k) => v ? k : a, -1), x = pts[i].x - bw / 2;
    d.v.forEach((v, k) => { if (!v) return; const t = Y(y0 + v), b = Y(y0) - (y0 ? 2 : 0), h = Math.max(1, b - t), r = k === ult ? Math.min(4, h, bw / 2) : 0; el("path", { d: `M${x} ${t + h}V${t + r}Q${x} ${t} ${x + r} ${t}H${x + bw - r}Q${x + bw} ${t} ${x + bw} ${t + r}V${t + h}Z`, fill: series[k].cor }, g); y0 += v; });
  });
  eixoX(s, pts, H, W);
  leitura(s, pts, W, (i, x, y) => { gs.forEach((g, k) => g.setAttribute("opacity", i < 0 || k === i ? 1 : .45)); if (i >= 0) mostra(x, y, dados[i].titulo, d2(dados[i], series, suf)); });
}
const d2 = (d, series, suf) => d.v.map((v, k) => [v == null ? "sem dados" : v + suf, series[k].nome, series[k].cor]).concat(d.extra || []);
