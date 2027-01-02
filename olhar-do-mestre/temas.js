/* Reconhece o tema de uma tática e estima o nível dela.
   Entrada: a posição, a linha completa (em UCI) e quantos lances da linha fazem parte da solução.
   A linha pode passar da solução: a continuação serve só para confirmar o tema. */
import { Chess } from "./vendor/chess.js";

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/* ordem = prioridade para escolher o tema principal */
export const TEMAS = {
  mate1:       { nome: "Mate em 1", dica: "Há xeque-mate em um lance.", exp: "Antes de qualquer outro lance, confira todos os xeques: um deles termina a partida." },
  mate2:       { nome: "Mate em 2", dica: "Há xeque-mate em dois lances.", exp: "Comece pelos lances que deixam o rei com menos casas de fuga." },
  mate3:       { nome: "Mate em 3 ou mais", dica: "Há um mate forçado.", exp: "Siga só os lances forçados (xeques e ameaças diretas) até o fim antes de jogar." },
  sufocado:    { nome: "Mate sufocado", dica: "O rei está cercado pelas próprias peças.", exp: "O cavalo dá mate porque as peças do próprio rei tiram as casas de fuga." },
  ultima:      { nome: "Última fileira", dica: "Olhe a última fileira do adversário.", exp: "O rei preso atrás dos próprios peões não tem para onde fugir quando uma torre ou dama entra na última fileira." },
  duplo:       { nome: "Xeque duplo", dica: "Procure um xeque dado por duas peças ao mesmo tempo.", exp: "No xeque duplo só resta mover o rei: não dá para capturar nem bloquear as duas peças." },
  descoberto:  { nome: "Ataque descoberto", dica: "Uma peça sai da frente e abre caminho para outra.", exp: "Ao mover a peça da frente, a de trás passa a atacar. São duas ameaças em um lance." },
  garfo:       { nome: "Garfo", dica: "Uma só peça pode atacar dois alvos.", exp: "A mesma peça ataca dois alvos ao mesmo tempo, e o adversário só consegue salvar um." },
  espeto:      { nome: "Espeto", dica: "Há duas peças do adversário na mesma linha.", exp: "A peça mais valiosa é atacada e, quando sai, deixa a de trás para ser capturada." },
  cravada:     { nome: "Cravada", dica: "Uma peça do adversário não pode sair do lugar.", exp: "A peça cravada não pode se mover sem expor outra mais valiosa (ou o rei) que está atrás dela." },
  desvio:      { nome: "Desvio", dica: "Uma peça do adversário tem trabalho demais.", exp: "O lance obriga a peça que defendia a largar a defesa, e aí o alvo fica solto." },
  defensor:    { nome: "Eliminar o defensor", dica: "O que defende o alvo? Veja se dá para capturar essa peça.", exp: "Ao capturar a peça que defendia, o alvo fica sem proteção." },
  atracao:     { nome: "Atração", dica: "Obrigue o rei ou a dama a ir para uma casa ruim.", exp: "O sacrifício puxa uma peça valiosa para uma casa onde o golpe seguinte funciona." },
  presa:       { nome: "Peça presa", dica: "Uma peça do adversário está sem casas de fuga.", exp: "A peça atacada não tem nenhuma casa segura para onde ir." },
  promocao:    { nome: "Promoção", dica: "Há um peão perto de virar dama.", exp: "O peão passado chega à última fileira e muda o material da partida." },
  intermedio:  { nome: "Lance intermediário", dica: "Não precisa recapturar já.", exp: "Em vez de recapturar na hora, um lance mais forte no meio da troca melhora o resultado." },
  solta:       { nome: "Peça solta", dica: "Alguma peça do adversário está mal defendida.", exp: "A peça estava sem defesa, ou valia mais do que a peça que a capturou." },
  defesa:      { nome: "Defesa", dica: "Aqui o importante é se salvar.", exp: "Era o único lance que mantinha a partida viva. Todos os outros perdiam." },
  combinacao:  { nome: "Ganho de material", dica: "Calcule capturas e xeques até o fim.", exp: "A sequência de lances forçados termina com vantagem de material." }
};
/* aparecem como marca extra, mas não são o tema principal */
export const EXTRAS = { sacrificio: "Sacrifício", silencioso: "Lance silencioso" };
export const nomeTema = t => (TEMAS[t] ? TEMAS[t].nome : EXTRAS[t] || t);
const ORDEM = Object.keys(TEMAS);

export const NIVEIS = [
  { n: 1, nome: "Iniciante", min: 0, max: 1000 },
  { n: 2, nome: "Fácil", min: 1000, max: 1300 },
  { n: 3, nome: "Médio", min: 1300, max: 1600 },
  { n: 4, nome: "Difícil", min: 1600, max: 1900 },
  { n: 5, nome: "Muito difícil", min: 1900, max: 9999 }
];
export const nivelDe = r => NIVEIS.find(x => r < x.max).n;

/* ---------- geometria ---------- */
const xy = s => [s.charCodeAt(0) - 97, +s[1] - 1];
const nome = (x, y) => "abcdefgh"[x] + (y + 1);
const dentro = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;
const RETAS = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const CAV = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const dirs = t => t === "r" ? RETAS : t === "b" ? DIAG : t === "q" ? RETAS.concat(DIAG) : [];

function pecas(c) { const o = []; c.board().forEach(l => l.forEach(p => p && o.push(p))); return o; }
/* casas que a peça ataca (com bloqueios) */
function ataca(c, sq) {
  const p = c.get(sq); if (!p) return [];
  const [x, y] = xy(sq), out = [];
  if (p.type === "p") { const d = p.color === "w" ? 1 : -1; [[-1, d], [1, d]].forEach(([a, b]) => dentro(x + a, y + b) && out.push(nome(x + a, y + b))); return out; }
  if (p.type === "n") { CAV.forEach(([a, b]) => dentro(x + a, y + b) && out.push(nome(x + a, y + b))); return out; }
  if (p.type === "k") { RETAS.concat(DIAG).forEach(([a, b]) => dentro(x + a, y + b) && out.push(nome(x + a, y + b))); return out; }
  for (const [a, b] of dirs(p.type)) for (let i = 1; dentro(x + a * i, y + b * i); i++) { const s = nome(x + a * i, y + b * i); out.push(s); if (c.get(s)) break; }
  return out;
}
/* primeira e segunda peça em cada direção de uma peça de longo alcance */
function raios(c, sq) {
  const p = c.get(sq); if (!p) return [];
  const [x, y] = xy(sq), out = [];
  for (const [a, b] of dirs(p.type)) {
    const v = [];
    for (let i = 1; dentro(x + a * i, y + b * i) && v.length < 2; i++) { const s = nome(x + a * i, y + b * i), q = c.get(s); if (q) v.push({ sq: s, ...q }); }
    if (v.length) out.push(v);
  }
  return out;
}
const outra = c => c === "w" ? "b" : "w";
const defendida = (c, sq, cor) => c.attackers(sq, cor).length > 0;
/* a peça na casa pode ser capturada com vantagem por quem ataca? */
function emPerigo(c, sq) {
  const p = c.get(sq), at = c.attackers(sq, outra(p.color)); if (!at.length) return false;
  if (!defendida(c, sq, p.color)) return true;
  return at.some(a => c.get(a).type !== "k" && VAL[c.get(a).type] < VAL[p.type]);
}
export function saldo(fen, cor) {
  let s = 0;
  for (const ch of fen.split(" ")[0]) { const v = VAL[ch.toLowerCase()]; if (!v || v === 100) continue; s += (ch < "a" ? "w" : "b") === cor ? v : -v; }
  return s;
}

/* refaz a linha; cada passo guarda o tabuleiro antes e depois */
export function passos(fen, ucis) {
  const c = new Chess(fen), out = [];
  for (const u of ucis) {
    let m = null; const antes = c.fen();
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { /* lance inválido encerra a linha */ }
    if (!m) break;
    out.push({ uci: u, san: m.san, from: m.from, to: m.to, piece: m.piece, cap: m.captured || "", promo: m.promotion || "", flags: m.flags, antes, depois: c.fen() });
  }
  return out;
}

/* material ganho quando a poeira baixa */
export function ganho(fen, P) {
  const cor = fen.split(" ")[1], ini = saldo(fen, cor); let g = 0;
  for (let i = P.length - 1; i >= 0; i--) {
    const prox = P[i + 1];
    if (i % 2 === 1 || (prox ? !prox.cap && !prox.promo : !P[i].cap)) { g = saldo(P[i].depois, cor) - ini; if (!prox || !prox.cap) return g; }
  }
  return P.length ? saldo(P[P.length - 1].depois, cor) - ini : 0;
}

export function detectar({ fen, linha, n, ultimo, defesa }) {
  const P = passos(fen, linha), eu = fen.split(" ")[1], ele = outra(eu), T = new Set();
  if (!P.length) return { temas: [], principal: "combinacao", extras: [], ganho: 0, mate: false };
  const sol = P.slice(0, n), fim = new Chess(sol[sol.length - 1].depois), mate = fim.isCheckmate();
  const meus = Math.ceil(sol.length / 2);

  if (mate) {
    T.add(meus === 1 ? "mate1" : meus === 2 ? "mate2" : "mate3");
    const u = sol[sol.length - 1], rei = fim.findPiece({ type: "k", color: ele })[0], [kx, ky] = xy(rei);
    const viz = RETAS.concat(DIAG).map(([a, b]) => [kx + a, ky + b]).filter(([x, y]) => dentro(x, y)).map(([x, y]) => fim.get(nome(x, y)));
    if (u.piece === "n" && viz.every(p => p && p.color === ele)) T.add("sufocado");
    const fund = ele === "w" ? 0 : 7, tipo = fim.get(u.to).type;
    if (ky === fund && xy(u.to)[1] === fund && "rq".includes(tipo) && fim.attackers(rei, eu).includes(u.to)) {
      const fr = [-1, 0, 1].filter(a => dentro(kx + a, ky)).map(a => fim.get(nome(kx + a, ele === "w" ? 1 : 6)));
      if (fr.every(p => p && p.color === ele) && fr.some(p => p.type === "p")) T.add("ultima");
    }
  }

  for (let i = 0; i < Math.min(P.length, n + 2); i += 2) {
    const s = P[i], r = P[i + 1], s2 = P[i + 2], naSol = i < n;
    if (!naSol) break;
    const a = new Chess(s.antes), d = new Chess(s.depois), peca = d.get(s.to);
    const rei = d.findPiece({ type: "k", color: ele })[0], xeq = d.attackers(rei, eu);
    const s3 = P[i + 4];
    const capDepois = [s2, s3].filter(x => x && x.cap);

    if (xeq.length > 1) T.add("duplo");
    // descoberto: outra peça passa a atacar pela casa que ficou vazia
    for (const p of pecas(d)) {
      if (p.color !== eu || p.square === s.to || !dirs(p.type).length) continue;
      const antes = new Set(ataca(a, p.square));
      const novos = ataca(d, p.square).filter(q => !antes.has(q) && q !== s.from && d.get(q) && d.get(q).color === ele);
      for (const q of novos) {
        const t = d.get(q).type;
        if (t === "k" ? s.flags.indexOf("k") < 0 && s.flags.indexOf("q") < 0 : (s2 && s2.cap && s2.from === p.square && s2.to === q && !(r && r.to === q))) T.add("descoberto");
      }
    }
    // garfo: a peça movida ataca dois alvos e depois captura um deles
    if (peca && peca.type !== "k") {
      const alvos = ataca(d, s.to).filter(q => { const t = d.get(q); return t && t.color === ele && t.type !== "p" && (t.type === "k" || VAL[t.type] > VAL[peca.type] || !defendida(d, q, ele)); });
      if (alvos.length >= 2 && s2 && s2.cap && s2.from === s.to && (alvos.includes(s2.to)) && !(r && r.to === s.to)) T.add("garfo");
      else if (alvos.length >= 2 && i + 2 >= n && !mate && !emPerigo(d, s.to) && s2 && s2.from === s.to && s2.cap) T.add("garfo");
    }
    // espeto: peça da frente sai e a de trás cai
    if (s2 && s2.cap && r && s2.from === s.to) for (const v of raios(d, s.to)) {
      if (v.length === 2 && v[0].color === ele && v[1].color === ele && r.from === v[0].sq && s2.to === v[1].sq &&
        VAL[v[0].type] >= VAL[v[1].type] && r.to !== v[1].sq) T.add("espeto");
    }
    // cravada: explorada pelo lance ou criada por ele
    for (const p of pecas(d)) {
      if (p.color !== eu || !dirs(p.type).length) continue;
      for (const v of raios(d, p.square)) {
        if (v.length < 2 || v[0].color !== ele || v[1].color !== ele || v[0].type === "k" || v[0].type === "p") continue;
        const abs = v[1].type === "k"; if (!abs && VAL[v[1].type] <= Math.max(VAL[v[0].type], VAL[p.type])) continue;
        const cr = v[0].sq;
        // a peça cravada é capturada em seguida, ou não pôde recapturar/defender
        const caiu = capDepois.some(x => x.to === cr) && !(r && r.from === cr);
        const defendia = abs && a.get(cr) && (s.cap || d.isCheck()) && ataca(d, cr).includes(s.to) && !(r && r.to === s.to);
        const passa = p.square === s.to ? caiu && !s.cap : caiu && d.attackers(cr, eu).includes(s.to) && !a.attackers(cr, eu).includes(s.from);
        if (passa || (defendia && (mate || s.cap))) T.add("cravada");
      }
    }
    if (r && s2 && (s2.cap || (new Chess(s2.depois)).isCheckmate())) {
      const alvo = s2.to;
      // eliminar o defensor: a peça capturada defendia o alvo seguinte
      if (s.cap && s2.cap && r.to !== alvo && s.to !== alvo && a.get(alvo) && a.get(alvo).color === ele && a.attackers(alvo, ele).join() === s.to && !defendida(new Chess(s2.antes), alvo, ele)) T.add("defensor");
      // desvio: a peça que respondeu cuidava da casa do golpe seguinte
      const dd = new Chess(s2.antes);
      if (r.piece !== "k" && alvo !== r.to && ataca(d, r.from).includes(alvo) && !ataca(dd, r.to).includes(alvo) && (s2.cap && VAL[s2.cap] >= 3 || new Chess(s2.depois).isCheckmate()) &&
        (d.isCheck() && !s.cap || r.to === s.to && VAL[s.piece] > VAL[s.cap || "p"]) && !T.has("garfo") && !T.has("espeto")) T.add("desvio");
    }
    // atração: sacrifício capturado por rei/dama/torre que leva golpe em seguida
    if (r && r.to === s.to && r.cap && "kqr".includes(r.piece) && s2 && VAL[s.promo || s.piece] >= VAL[s.cap || "p"]) {
      const e = new Chess(s2.depois), casa = r.to;
      if (ataca(e, s2.to).includes(casa) && (r.piece === "k" ? (e.isCheckmate() || [P[i + 4]].some(x => x && x.cap)) : [P[i + 4]].some(x => x && x.to === casa) || e.isCheck())) T.add("atracao");
    }
    // peça presa
    if (r && s2 && s2.cap && VAL[s2.cap] >= 3 && !T.has("garfo") && !T.has("espeto") && !T.has("descoberto")) {
      const alvo = r.to === s2.to ? r.from : s2.to, t = d.get(alvo);
      if (t && t.color === ele && t.type !== "k" && !d.isCheck() && emPerigo(d, alvo) && !(a.get(alvo) && emPerigo(a, alvo))) {
        const fugas = d.moves({ square: alvo, verbose: true });
        if (ataca(d, alvo).length > 1 && fugas.every(m => { const z = new Chess(m.after); return emPerigo(z, m.to) && VAL[m.captured || "p"] < VAL[t.type]; })) T.add("presa");
      }
    }
    if (s.promo || (s.piece === "p" && xy(s.to)[1] === (eu === "w" ? 6 : 1) && sol.slice(i + 2).some(x => x.promo))) T.add("promocao");
    if (i === 0 && s2 && ultimo && ultimo.cap && s.to !== ultimo.to && s2.to === ultimo.to && s2.cap && a.moves({ verbose: true }).some(m => m.to === ultimo.to)) T.add("intermedio");
  }

  const g = ganho(fen, P), p0 = P[0], c0 = new Chess(fen), d0 = new Chess(p0.depois);
  if (p0.cap && p0.cap !== "p" && !mate && (!defendida(d0, p0.to, ele) || VAL[p0.cap] > VAL[p0.piece])) T.add("solta");
  if (defesa) T.add("defesa");

  const extras = [];
  for (let i = 0; i < sol.length; i += 2) {
    const r = P[i + 1];
    if (r && i + 2 < n && saldo(P[i + 2].depois, eu) - saldo(fen, eu) <= -2 && !extras.includes("sacrificio")) extras.push("sacrificio");
  }
  if (!p0.cap && !p0.promo && !d0.isCheck() && !(mate && meus === 1) && !ataca(d0, p0.to).some(q => { const t = d0.get(q); return t && t.color === ele && t.type !== "p"; })) extras.push("silencioso");

  let temas = ORDEM.filter(t => T.has(t));
  if (!temas.length) temas = ["combinacao"];
  // "peça solta" só conta quando o golpe é a própria captura
  if (temas.length > 1 && sol.length > 1) temas = temas.filter(t => t !== "solta");
  const maisEspecifico = mate ? (T.has("sufocado") ? "sufocado" : T.has("ultima") ? "ultima" : temas[0]) : temas[0];
  return { temas, principal: maisEspecifico, extras, ganho: g, mate, P, emXeque: c0.isCheck() };
}

/* ---------- nível ----------
   Pesos ajustados por regressão em 1.000 táticas do Lichess com dificuldade medida
   (validação cruzada: correlação 0,66 e 81% dentro de um nível de distância). */
export function medidas({ fen, linha, n, prof, det }) {
  const P = det.P || passos(fen, linha), s = P[0], c = new Chess(fen), d = new Chess(s.depois), eu = c.turn();
  const meus = Math.ceil(n / 2), recuo = (xy(s.to)[1] - xy(s.from)[1]) * (eu === "w" ? 1 : -1) < 0;
  const sol = P.slice(0, n).filter((_, i) => i % 2 === 0), t = x => det.temas.includes(x) ? 1 : 0;
  return [1, Math.min(meus, 6) - 1, det.mate ? 1 : 0, det.mate && meus === 1 ? 1 : 0, s.cap ? 1 : 0, d.isCheck() ? 1 : 0,
    sol.filter(x => !x.cap && !/[+#]/.test(x.san)).length, det.extras.includes("sacrificio") ? 1 : 0, recuo ? 1 : 0,
    Math.log2(c.moves().length + 1), det.emXeque ? 1 : 0, Math.min(prof || 1, 14), t("solta"), t("garfo"), t("desvio") + t("defensor") + t("atracao"),
    t("defesa"), t("promocao"), pecas(c).length, s.piece === "k" ? 1 : 0, s.cap ? VAL[s.cap] - VAL[s.piece === "k" ? "q" : s.piece] : 0];
}
export let PESOS = [579.1,167.8,-298.8,-37.4,-67.7,-47.3,134.9,67.9,80.6,120.6,141.6,38.9,60.5,-148.4,-43,0,-83,4.6,184.9,-5.4];
export const setPesos = p => { PESOS = p; };
export function dificuldade(x) {
  const m = medidas(x); let r = 0; m.forEach((v, i) => { r += v * PESOS[i]; });
  return Math.round(Math.max(500, Math.min(2600, r)) / 10) * 10;
}
