/* Contas do painel e dos relatórios (sem tela). */
import { TEMAS, NIVEIS, nivelDe } from "./temas.js";
export const DIA = 864e5;
export const diaDe = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const maisDias = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
export const pct = (a, b) => b ? Math.round(100 * a / b) : null;
export const mediana = v => { if (!v.length) return null; const s = v.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const FASES = { abertura: "Abertura", meio: "Meio-jogo", final: "Final" };
export const MIN = 5;   // com menos tentativas que isso, a porcentagem ainda não diz nada

/* só a 1ª tentativa de cada tática mede força; revisões contam como prática */
const grupo = (ts, chave) => { const o = {}; ts.forEach(t => [].concat(chave(t)).forEach(k => { const g = o[k] = o[k] || { k, n: 0, ok: 0, ms: [] }; g.n++; if (t.ok) g.ok++; g.ms.push(t.ms); })); return o; };
export const situacao = p => !p.tent ? "nova" : (p.cx || 0) >= 3 ? "dominada" : "aprendendo";

export function resumo(tents, taticas, jogos, de, ate) {
  const T = tents.filter(t => t.t >= de && t.t < ate), N = T.filter(t => !t.rev);
  const jm = new Map(jogos.map(j => [j.id, j])), P = taticas.filter(p => !p.oculta && jm.has(p.jogo) && jm.get(p.jogo).t >= de && jm.get(p.jogo).t < ate);
  const chances = P.filter(p => p.origem !== "sofrida"), temas = grupo(N, t => t.tema), fases = grupo(N, t => t.fase), niveis = grupo(N, t => t.nivel);
  const jogoTema = {}; chances.forEach(p => { const g = jogoTema[p.tema] = jogoTema[p.tema] || { n: 0, ok: 0 }; g.n++; if (p.origem === "achada") g.ok++; });
  const antes = tents.filter(t => t.t < de && !t.rev).pop(), fim = N[N.length - 1];
  return { T, N, n: N.length, ok: N.filter(t => t.ok).length, rev: T.length - N.length, revOk: T.filter(t => t.rev && t.ok).length, ms: mediana(N.map(t => t.ms)),
    temas, fases, niveis, jogoTema, notaIni: antes ? antes.nota : N.length ? N[0].antes : null, notaFim: fim ? fim.nota : antes ? antes.nota : null,
    chances: chances.length, achadas: chances.filter(p => p.origem === "achada").length, sofridas: P.filter(p => p.origem === "sofrida").length, P,
    jogos: jogos.filter(j => j.feito && !j.erro && j.t >= de && j.t < ate).length, dias: new Set(T.map(t => diaDe(t.t))).size };
}
export function sequencia(tents, hoje = Date.now()) {
  const s = new Set(tents.map(t => diaDe(t.t))); let d = diaDe(hoje), n = 0;
  if (!s.has(d)) d = diaDe(maisDias(d, -1));
  while (s.has(d)) { n++; d = diaDe(maisDias(d, -1)); }
  return n;
}
/* temas em que o jogador mais falha: junta treino e partidas */
export function fracos(r, min = MIN) {
  return Object.keys(TEMAS).map(k => { const a = r.temas[k] || { n: 0, ok: 0 }, b = r.jogoTema[k] || { n: 0, ok: 0 }, n = a.n + b.n; return { k, n, p: n ? (a.ok + b.ok) / n : 1 }; })
    .filter(x => x.n >= min && x.p < .7).sort((a, b) => a.p - b.p);
}
/* divide o período em dias, semanas ou meses */
export function faixas(de, ate) {
  const dias = Math.round((ate - de) / DIA), out = [];
  if (dias <= 31) for (let d = diaDe(de); d < ate; d = diaDe(maisDias(d, 1))) out.push([d, diaDe(maisDias(d, 1)), "dia"]);
  else if (dias <= 200) { const x = new Date(diaDe(de)); let d = diaDe(maisDias(x, -((x.getDay() + 6) % 7))); for (; d < ate; d = diaDe(maisDias(d, 7))) out.push([d, diaDe(maisDias(d, 7)), "semana"]); }
  else { const x = new Date(de); for (let d = new Date(x.getFullYear(), x.getMonth(), 1); d.getTime() < ate; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) out.push([d.getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(), "mês"]); }
  return out;
}

/* ---------- nota e repetição espaçada ---------- */
export const NOTA0 = 1200, CAIXAS = [1, 3, 7, 16, 35];
export function novaNota(nota, n, dif, ok) { const e = 1 / (1 + 10 ** ((dif - nota) / 400)); return Math.max(400, Math.round(nota + (n < 30 ? 40 : 20) * ((ok ? 1 : 0) - e))); }
export function agenda(p, ok, t) {
  p.tent = (p.tent || 0) + 1; p.ultima = t; if (ok) p.certas = (p.certas || 0) + 1;
  p.cx = ok ? Math.min(CAIXAS.length, (p.cx || 0) + 1) : 0;
  p.prox = diaDe(maisDias(t, ok ? CAIXAS[p.cx - 1] : 1));
}
export const devidas = (ps, agora = Date.now()) => ps.filter(p => !p.oculta && p.tent && p.prox <= agora);
/* treino de hoje: revisões vencidas + novas perto da nota, puxando os temas fracos */
export function treinoDeHoje(ps, nota, ruins, total = 10) {
  const rev = devidas(ps).sort((a, b) => a.prox - b.prox).slice(0, 6), f = new Set(ruins.map(x => x.k));
  const peso = p => Math.abs(p.nota - nota) / 100 - (f.has(p.tema) ? 2.5 : 0) + ({ perdida: 0, sofrida: 1, achada: 3 })[p.origem] + Math.random() * 1.5;
  const novas = ps.filter(p => !p.oculta && !p.tent).map(p => [peso(p), p]).sort((a, b) => a[0] - b[0]).slice(0, total - rev.length).map(x => x[1]);
  const o = []; while (rev.length || novas.length) { if (novas.length) o.push(novas.shift()); if (rev.length) o.push(rev.shift()); }
  return o;
}
export { NIVEIS, TEMAS, nivelDe };
