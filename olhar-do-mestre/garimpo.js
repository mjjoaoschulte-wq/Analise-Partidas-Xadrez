/* Garimpo: percorre uma partida e separa as posições em que havia uma tática.
   1) leitura rápida de todas as posições; 2) as candidatas são conferidas com mais cálculo;
   3) a solução é estendida enquanto existir um único lance bom; 4) tema e nível. */
import { Chess } from "./vendor/chess.js";
import { chance, segunda, terminal } from "./motor.js";
import { detectar, dificuldade, ganho, passos } from "./temas.js";

export const AJUSTE = { rapida: { prof: 9, ms: 500 }, confere: { prof: 15, ms: 2500 }, estende: { prof: 13, ms: 1500 } };
const MIN_PLY = 6, DIF = 15, MAX_MEUS = 5;

/* só um lance resolve? */
export function unico(r, dif) {
  const a = chance(r), s = segunda(r); if (!s) return true;
  const b = chance(s);
  if (r.m != null && r.m > 0) return !(s.m != null && s.m > 0) && (r.m <= 6 || a - b >= dif);
  return a - b >= dif;
}
function candidata(r, folga) {
  const s = segunda(r); if (!s || !r.pv || !r.pv[0]) return false;    // um lance legal só: não é tática
  const a = chance(r), b = chance(s), dif = folga ? DIF - 7 : DIF;
  if (r.m != null && r.m > 0 && r.m <= (folga ? 8 : 6)) return r.m === 1 || unico(r, dif);
  return a - b >= dif && a >= (folga ? 38 : 42);
}
const fase = (fen, ply) => {
  let np = 0, q = 0; for (const ch of fen.split(" ")[0]) { const l = ch.toLowerCase(); if ("nbrq".includes(l)) np += { n: 3, b: 3, r: 5, q: 9 }[l]; if (l === "q") q++; }
  return np <= 26 || (!q && np <= 30) ? "final" : ply <= 20 && np >= 50 ? "abertura" : "meio";
};

/* confere uma posição a fundo; devolve os dados da tática ou null */
export async function examinar(busca, fen, ultimo) {
  const r = await busca(fen, AJUSTE.confere);
  if (!candidata(r, false)) return null;
  const c = new Chess(fen), linha = [r.pv[0]]; let atual = r, n = 1, resto = r.pv.slice(1), defesa = false;
  c.move(toMove(r.pv[0]));
  while (!c.isGameOver() && (n + 1) / 2 < MAX_MEUS && resto.length) {
    const resp = resto[0]; let ok = true;
    try { c.move(toMove(resp)); } catch (e) { ok = false; }
    if (!ok || c.isGameOver()) { if (ok) c.undo(); break; }
    const p = await busca(c.fen(), AJUSTE.estende);
    const forcado = c.moves().length === 1;
    if (!p.pv[0] || (!forcado && !(p.m === 1 || unico(p, DIF))) || (forcado && p.m == null)) { c.undo(); resto = [resp].concat(p.pv); break; }
    linha.push(resp, p.pv[0]); n += 2; c.move(toMove(p.pv[0])); atual = p; resto = p.pv.slice(1);
  }
  const toda = linha.concat(resto).slice(0, Math.max(n, 12)), P = passos(fen, toda);
  if (P.length < n) return null;
  const a = chance(r), b = chance(segunda(r));
  const g = ganho(fen, P), mate = new Chess(P[n - 1].depois).isCheckmate();
  defesa = !mate && a < 68 && b <= 25 && g < 2;
  // recaptura simples não é tática
  if (n === 1 && !mate && ultimo && ultimo.cap && P[0].to === ultimo.to && P[0].cap) return null;
  const det = detectar({ fen, linha: toda, n, ultimo, defesa });
  if (!mate && !defesa && g < 1 && !det.temas.includes("promocao") && !(r.m != null && r.m > 0)) return null;
  if (defesa && n === 1 && new Chess(fen).moves().length < 4) return null;
  const nota = dificuldade({ fen, linha: toda, n, prof: r.est, det });
  return { fen, linha: P.map(x => x.uci), sans: P.map(x => x.san), n, temas: det.temas, tema: det.principal, extras: det.extras,
    nota, ganho: g, ev: { c: r.c, m: r.m }, ev2: segunda(r) };
}
export const toMove = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

/* partida: { id, pgn, cor } ; devolve { taticas, lances } */
export async function garimpar(busca, partida, andamento, parar) {
  const c = new Chess(); c.loadPgn(partida.pgn);
  const hist = c.history({ verbose: true }), coms = {};
  c.getComments().forEach(x => { const m = /%clk ([\d:.]+)/.exec(x.comment); if (m) coms[x.fen] = m[1]; });
  const out = [], ultimaDe = {}; let prev = null;
  for (let i = MIN_PLY; i < hist.length; i++) {
    if (parar && parar()) return null;
    if (andamento) andamento(i, hist.length);
    const h = hist[i], ult = hist[i - 1];
    const r = await busca(h.before, AJUSTE.rapida);
    if (!candidata(r, true)) continue;
    const ant = ultimaDe[h.color];
    if (ant && (i <= ant.ply + ant.n - 1 || (ant.linha[0] === r.pv[0] && i - ant.ply <= 4))) continue;
    const t = await examinar(busca, h.before, ult && { to: ult.to, cap: ult.captured || "" });
    if (!t) continue;
    if (ant && ant.linha[0] === t.linha[0] && i - ant.ply <= 4) continue;
    const jogado = h.from + h.to + (h.promotion || ""), achou = jogado === t.linha[0] || (/#/.test(h.san) && t.ev.m === 1);
    const minha = h.color === partida.cor;
    t.ply = i; ultimaDe[h.color] = t;
    out.push({ ...t, id: partida.id + "#" + i, jogo: partida.id, cor: h.color,
      origem: minha ? (achou ? "achada" : "perdida") : "sofrida", punida: minha ? undefined : achou,
      jogado: h.san, antes: ult ? { fen: ult.before, uci: ult.from + ult.to + (ult.promotion || ""), san: ult.san } : null,
      relogio: coms[h.after] || "", fase: fase(h.before, i) });
  }
  return { taticas: out, lances: hist.length };
}
