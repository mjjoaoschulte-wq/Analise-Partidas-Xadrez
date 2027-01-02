/* Tabuleiro: toque, arrastar e teclado; diagramas pequenos para listas e relatórios. */
import { Chess } from "./vendor/chess.js";
import { PIECES } from "./pecas.js";
export const PT = { K: "R", Q: "D", R: "T", B: "B", N: "C" };
export const pt = s => String(s).replace(/^[KQRBN]/, c => PT[c]).replace(/=([QRBN])/, (m, c) => "=" + PT[c]);
const PALAVRA = { K: "Rei", Q: "Dama", R: "Torre", B: "Bispo", N: "Cavalo", P: "Peão" };
const xy = (sq, v) => { const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1; return v ? [7 - f, r] : [f, 7 - r]; };
const casa = (x, y, v) => "abcdefgh"[v ? 7 - x : x] + (v ? y + 1 : 8 - y);
export function pecasDe(fen) {
  const o = [];
  fen.split(" ")[0].split("/").forEach((l, i) => { let f = 0; for (const ch of l) { if (/\d/.test(ch)) f += +ch; else { o.push({ k: (ch < "a" ? "w" : "b") + ch.toUpperCase(), sq: "abcdefgh"[f] + (8 - i) }); f++; } } });
  return o;
}
function casasHTML(v, marca, coord) {
  let h = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const s = casa(x, y, v), cl = (x + y) % 2 ? "d" : "l";
    h += "<div class='sq " + cl + (marca && marca.includes(s) ? " lm" : "") + "'>" + (coord && x === 0 ? "<i class='r'>" + s[1] + "</i>" : "") + (coord && y === 7 ? "<i class='f'>" + s[0] + "</i>" : "") + "</div>";
  }
  return h;
}
function seta(uci, v) {
  const c = s => xy(s, v).map(n => n + .5), [x1, y1] = c(uci.slice(0, 2)), [x2, y2] = c(uci.slice(2, 4)), L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const bx = x2 - ux * .5, by = y2 - uy * .5, p = (a, b) => a.toFixed(2) + "," + b.toFixed(2);
  return "<line x1='" + x1 + "' y1='" + y1 + "' x2='" + bx + "' y2='" + by + "'/><polygon points='" + p(x2 - ux * .1, y2 - uy * .1) + " " + p(bx - uy * .3, by + ux * .3) + " " + p(bx + uy * .3, by - ux * .3) + "'/>";
}
export function diagrama(fen, { vira, marca, uci, titulo } = {}) {
  return "<div class='tab mini' role='img' aria-label='" + (titulo || "Posição") + "'><div class='sqs'>" + casasHTML(vira, marca) + "</div>" +
    pecasDe(fen).map(p => { const [x, y] = xy(p.sq, vira); return "<img class='pc' alt='' src='" + PIECES[p.k] + "' style='transform:translate(" + x * 100 + "%," + y * 100 + "%)'>"; }).join("") +
    (uci ? "<svg viewBox='0 0 8 8' aria-hidden='true'>" + seta(uci, vira) + "</svg>" : "") + "</div>";
}

export class Tabuleiro {
  constructor(el, aoJogar, falar) {
    Object.assign(this, { el, aoJogar, falar, vira: false, livre: false, sel: null, ps: [], cur: "e4" });
    el.className = "tab"; el.tabIndex = 0;
    el.innerHTML = "<div class='sqs'></div><div class='mk'></div><div class='pcs'></div><svg viewBox='0 0 8 8' aria-hidden='true'></svg><div class='promo' hidden></div>";
    [this.sqs, this.mk, this.pcs, this.svg, this.pr] = el.children;
    el.addEventListener("pointerdown", e => this.desce(e)); el.addEventListener("pointermove", e => this.move(e));
    el.addEventListener("pointerup", e => this.solta(e)); el.addEventListener("pointercancel", () => this.larga());
    el.addEventListener("keydown", e => this.tecla(e));
  }
  /* mostra a posição; as peças deslizam até a casa nova */
  por(fen, { vira = this.vira, marca = null, seta: s = null, dica = null, anima = true } = {}) {
    const g = vira !== this.vira; this.vira = vira; this.fen = fen; this.marca = marca; this.sel = null; this.dica = dica; this.pr.hidden = true;
    this.sqs.innerHTML = casasHTML(vira, marca, true); this.pcs.classList.toggle("parado", !anima || g);
    const quer = pecasDe(fen), pool = this.ps.slice(), fica = [], resto = [];
    quer.forEach(q => { const i = pool.findIndex(p => p.k === q.k && p.sq === q.sq); if (i >= 0) fica.push(pool.splice(i, 1)[0]); else resto.push(q); });
    resto.forEach(q => {
      const i = pool.findIndex(p => p.k === q.k); let p;
      if (i >= 0) { p = pool.splice(i, 1)[0]; p.sq = q.sq; } else { p = { ...q, el: document.createElement("div") }; p.el.className = "pc"; p.el.style.backgroundImage = "url(" + PIECES[q.k] + ")"; this.pcs.append(p.el); }
      fica.push(p);
    });
    pool.forEach(p => p.el.remove()); this.ps = fica; fica.forEach(p => this.fixa(p));
    this.svg.innerHTML = s ? seta(s, vira) : ""; this.marcas();
    this.el.setAttribute("aria-label", "Tabuleiro. " + (fen.split(" ")[1] === "w" ? "Brancas" : "Pretas") + " jogam. Setas movem o cursor e Enter escolhe a casa.");
  }
  fixa(p) { const [x, y] = xy(p.sq, this.vira); p.el.style.transform = "translate(" + x * 100 + "%," + y * 100 + "%)"; p.el.style.zIndex = ""; }
  marcas() {
    const m = (s, c) => { const [x, y] = xy(s, this.vira); return "<div class='" + c + "' style='left:" + x * 12.5 + "%;top:" + y * 12.5 + "%'></div>"; };
    let h = this.dica ? m(this.dica, "dica") : "";
    if (this.sel) { h += m(this.sel, "sel"); this.lances(this.sel).forEach(l => h += m(l.to, l.captured ? "cap" : "pt")); }
    if (this.tecl) h += m(this.cur, "cursor");
    this.mk.innerHTML = h;
  }
  lances(s) { try { return new Chess(this.fen).moves({ square: s, verbose: true }); } catch (e) { return []; } }
  onde(e) { const r = this.el.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); return x < 0 || x > 7 || y < 0 || y > 7 ? null : casa(x, y, this.vira); }
  minha(s) { const p = this.ps.find(p => p.sq === s); return p && p.k[0] === this.fen.split(" ")[1] ? p : null; }
  desce(e) {
    if (!this.livre || e.target.closest(".promo") || e.button) return;
    this.pr.hidden = true; this.tecl = false; const s = this.onde(e); if (!s) return;
    const p = this.minha(s);
    if (p) { this.arr = { p, x: e.clientX, y: e.clientY, era: this.sel === s, foi: false }; this.sel = s; this.marcas(); try { this.el.setPointerCapture(e.pointerId); } catch (x) { /* sem captura */ } }
    else if (this.sel) this.tenta(this.sel, s);
  }
  move(e) {
    const a = this.arr; if (!a) return;
    if (!a.foi && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 6) return;
    a.foi = true; const r = this.el.getBoundingClientRect(), t = r.width / 8; a.p.el.style.zIndex = 9; a.p.el.style.transition = "none";
    a.p.el.style.transform = "translate(" + (e.clientX - r.left - t / 2) + "px," + (e.clientY - r.top - t / 2) + "px) scale(1.15)";
  }
  larga() { const a = this.arr; this.arr = null; if (a) { a.p.el.style.transition = ""; this.fixa(a.p); } return a; }
  solta(e) {
    const a = this.larga(); if (!a) return; const s = this.onde(e);
    if (a.foi) { if (s && s !== a.p.sq) this.tenta(a.p.sq, s); }
    else if (a.era) { this.sel = null; this.marcas(); }
  }
  tenta(de, para) {
    const l = this.lances(de).filter(m => m.to === para);
    if (!l.length) { this.sel = null; this.marcas(); return; }
    if (l.length === 1) return this.joga(l[0]);
    const cor = this.fen.split(" ")[1], [x, y] = xy(para, this.vira);
    this.pr.innerHTML = ["q", "n", "r", "b"].map(t => "<button type='button' data-t='" + t + "' aria-label='Promover a " + PALAVRA[t.toUpperCase()] + "' style='background-image:url(" + PIECES[cor + t.toUpperCase()] + ")'></button>").join("");
    this.pr.style.left = x * 12.5 + "%"; this.pr.style.top = y ? "auto" : 0; this.pr.style.bottom = y ? 0 : "auto"; this.pr.hidden = false;
    this.pr.onclick = e => { const b = e.target.closest("button"); if (b) { this.pr.hidden = true; this.joga(l.find(m => m.promotion === b.dataset.t)); } };
    this.pr.firstChild.focus();
  }
  joga(m) { this.sel = null; this.livre = false; this.por(m.after, { marca: [m.from, m.to] }); this.aoJogar(m); }
  tecla(e) {
    if (!this.livre || e.target !== this.el) return; const [x, y] = xy(this.cur, this.vira), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { e.preventDefault(); this.tecl = true; this.cur = casa(Math.max(0, Math.min(7, x + d[0])), Math.max(0, Math.min(7, y + d[1])), this.vira); const p = this.ps.find(p => p.sq === this.cur); this.marcas(); this.falar(this.cur + (p ? ", " + PALAVRA[p.k[1]] + (p.k[0] === "w" ? " das brancas" : " das pretas") : ", vazia")); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (this.minha(this.cur)) { this.sel = this.cur; this.marcas(); this.falar("Peça escolhida em " + this.cur); } else if (this.sel) this.tenta(this.sel, this.cur); }
  }
}
