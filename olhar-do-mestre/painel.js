/* Tela Evolução */
import { resumo, sequencia, fracos, faixas, pct, situacao, diaDe, maisDias, FASES, MIN, NOTA0 } from "./estat.js";
import { TEMAS, NIVEIS } from "./temas.js";
import { linha, colunas } from "./graficos.js";
import { tempo } from "./treino.js";

const C1 = "#338ced", C2 = "#e76624";
export const PERIODOS = [["7", "7 dias"], ["30", "30 dias"], ["90", "90 dias"], ["0", "Tudo"]];
export const segmento = (nome, ops, v, rot) => "<fieldset class='seg'><legend class='sr'>" + rot + "</legend>" + ops.map(([k, t]) => "<label><input type='radio' name='" + nome + "' value='" + k + "'" + (k === v ? " checked" : "") + "><span>" + t + "</span></label>").join("") + "</fieldset>";
export function intervalo(per, tents, jogos) {
  const ate = maisDias(diaDe(Date.now()), 1);
  if (per !== "0") return [diaDe(maisDias(ate, -per)), ate];
  const t = Math.min(ate - 864e5, ...tents.map(x => x.t), ...jogos.filter(j => j.feito).map(j => j.t)); return [diaDe(t), ate];
}
const dm = (t, o = { day: "2-digit", month: "2-digit" }) => new Date(t).toLocaleDateString("pt-BR", o);
const rotulo = ([a, b, tipo]) => tipo === "mês" ? dm(a, { month: "short", year: "2-digit" }).replace(". de ", "/").replace(" de ", "/") : dm(a);
const titulo = ([a, b, tipo]) => tipo === "dia" ? dm(a, { weekday: "short", day: "2-digit", month: "2-digit" }) : tipo === "semana" ? dm(a) + " a " + dm(maisDias(b, -1)) : dm(a, { month: "long", year: "numeric" });
const p100 = v => v == null ? "–" : v + "%";
const sinal = (d, s = "") => "<span class='" + (d > 0 ? "up" : d < 0 ? "down" : "") + "'>" + (d > 0 ? "▲ +" : d < 0 ? "▼ −" : "= ") + Math.abs(d) + s + "</span>";
const tabela = (cab, lin) => "<details><summary>Ver em tabela</summary><div class='rol'><table><thead><tr>" + cab.map(c => "<th scope='col'>" + c + "</th>").join("") + "</tr></thead><tbody>" + lin.map(l => "<tr>" + l.map(c => "<td>" + c + "</td>").join("") + "</tr>").join("") + "</tbody></table></div></details>";
const med = (v, rot) => "<div class='med' role='img' aria-label='" + rot + ": " + v + "%'><i style='width:" + v + "%'></i></div>";

export function desenhaPainel(tela, { j, taticas, tentativas, jogos, per, trocaPer, treinar }) {
  const [de, ate] = intervalo(per, tentativas, jogos), r = resumo(tentativas, taticas, jogos, de, ate), tam = ate - de, a = per === "0" ? null : resumo(tentativas, taticas, jogos, de - tam, de);
  const ac = pct(r.ok, r.n), acA = a && a.n >= MIN ? pct(a.ok, a.n) : null, seq = sequencia(tentativas), fr = fracos(r);
  const vivas = taticas.filter(p => !p.oculta), sit = { nova: 0, aprendendo: 0, dominada: 0 }; vivas.forEach(p => sit[situacao(p)]++);
  const nomePer = per === "0" ? "desde o começo" : "em " + per + " dias";
  let h = "<div class='cab'><div><h1>Evolução</h1><p class='mut'>Treino e partidas de <b class='nick'></b></p></div>" + segmento("per", PERIODOS, per, "Período") + "</div>";
  h += "<section class='cx' aria-label='Resumo'><div class='kpis'><div class='kpi pri'><div class='ro'>Nota de táticas</div><div class='va'>" + (j.nota || NOTA0) + "</div><div class='de'>" + (r.n ? sinal(r.notaFim - r.notaIni) + " " + nomePer : "começa em " + NOTA0) + "</div></div>" +
    "<div class='kpi'><div class='ro'>De primeira</div><div class='va'>" + p100(ac) + "</div><div class='de'>" + (acA != null && ac != null ? sinal(ac - acA, " pts") + " que antes" : r.n + " tentativas") + "</div></div>" +
    "<div class='kpi'><div class='ro'>Resolvidas</div><div class='va'>" + r.n + "</div><div class='de'>mais " + r.rev + (r.rev === 1 ? " revisão" : " revisões") + "</div></div>" +
    "<div class='kpi'><div class='ro'>Tempo típico</div><div class='va'>" + (r.ms == null ? "–" : tempo(r.ms)) + "</div><div class='de'>por tática</div></div>" +
    "<div class='kpi'><div class='ro'>Dias seguidos</div><div class='va'>" + seq + "</div><div class='de'>treinou em " + r.dias + (r.dias === 1 ? " dia" : " dias") + "</div></div></div></section>";
  h += "<div class='g2'><section class='cx'><h2>Nota ao longo do tempo</h2><p class='mut'>Sobe ao acertar de primeira, mais ainda nas táticas difíceis.</p><div id='g1' class='graf'></div><div id='t1'></div></section>" +
    "<section class='cx'><h2>Treino no período</h2><p class='mut'>Primeira vez em cada tática, sem contar revisões.</p><div id='g2' class='graf'></div><div class='leg'><span><i style='background:" + C1 + "'></i>Certas de primeira</span><span><i style='background:" + C2 + "'></i>Com erro ou ajuda</span></div><div id='t2'></div></section></div>";
  h += "<section class='cx'><h2>Chances aproveitadas nas partidas</h2><p class='mut'>De cada 100 táticas que apareceram para <b class='nick'></b> durante os jogos, quantas foram encontradas. É o sinal de que o treino chegou ao tabuleiro.</p>" +
    (r.chances ? "<div class='kpis' style='margin:12px 0 4px'><div class='kpi'><div class='ro'>Aproveitou</div><div class='va'>" + pct(r.achadas, r.chances) + "%</div><div class='de'>" + r.achadas + " de " + r.chances + " chances</div></div><div class='kpi'><div class='ro'>Deu de presente</div><div class='va'>" + r.sofridas + "</div><div class='de'>táticas ao adversário em " + r.jogos + (r.jogos === 1 ? " partida" : " partidas") + "</div></div></div><div id='g3' class='graf'></div><div id='t3'></div>" : "<p class='vazio'>Nenhuma partida analisada com data neste período. Escolha um período maior ou busque partidas.</p>") + "</section>";

  // temas
  const ks = Object.keys(TEMAS).filter(k => r.temas[k] || r.jogoTema[k] || vivas.some(p => p.tema === k)).map(k => ({ k, t: r.temas[k] || { n: 0, ok: 0 }, g: r.jogoTema[k] || { n: 0, ok: 0 }, resta: vivas.filter(p => p.tema === k && !p.tent).length }))
    .sort((x, y) => (y.t.n >= MIN) - (x.t.n >= MIN) || (x.t.n >= MIN ? x.t.ok / x.t.n - y.t.ok / y.t.n : y.t.n + y.g.n - x.t.n - x.g.n));
  h += "<section class='cx'><h2>Temas táticos</h2><p class='mut'>Do mais fraco para o mais forte no treino. Com menos de " + MIN + " tentativas ainda não dá para avaliar.</p>" +
    (fr.length ? "<p>Prioridade agora: " + fr.slice(0, 3).map(x => "<b>" + TEMAS[x.k].nome + "</b>").join(", ") + ".</p>" : "") +
    (ks.length ? ks.map(x => { const v = pct(x.t.ok, x.t.n), bom = x.t.n >= MIN; return "<div class='tm'><b>" + TEMAS[x.k].nome + "</b><span class='pc2'>" + (bom ? v + "%" : "<span class='mut'>poucos dados</span>") + "</span>" + (bom ? med(v, TEMAS[x.k].nome + ", certas de primeira") : "") +
      "<span class='inf'>Treino: " + x.t.ok + " de " + x.t.n + ". Nas partidas: " + (x.g.n ? "achou " + x.g.ok + " de " + x.g.n : "nenhuma chance") + ".</span>" + "<button type='button' class='bt2' data-tema='" + x.k + "' aria-label='Treinar " + TEMAS[x.k].nome + "'>Treinar</button></div>"; }).join("") : "<p class='vazio'>Os temas aparecem quando houver táticas encontradas.</p>") + "</section>";

  const barras = (lista) => lista.map(x => "<div class='tm'><b>" + x.rot + "</b><span class='pc2'>" + (x.n ? p100(pct(x.ok, x.n)) : "–") + "</span>" + med(pct(x.ok, x.n) || 0, x.nome + ", certas de primeira") + "<span class='inf'>" + (x.n ? x.ok + " de " + x.n + ", " + tempo(x.ms) + " cada" : "ainda sem tentativas") + "</span><span class='inf'>" + x.resta + (x.resta === 1 ? " nova" : " novas") + "</span></div>").join("");
  const mm = g => { const s = g.ms.slice().sort((a, b) => a - b); return s[s.length >> 1]; }, Z = { n: 0, ok: 0, ms: [0] };
  h += "<div class='g2'><section class='cx'><h2>Níveis</h2><p class='mut'>A dificuldade é estimada pelo app, com base em táticas do Lichess.</p>" + barras(NIVEIS.map(n => { const g = r.niveis[n.n] || Z; return { nome: n.nome, rot: "<span class='nv' aria-hidden='true'>" + "<i></i>".repeat(n.n) + "<u></u>".repeat(5 - n.n) + "</span>" + n.nome, n: g.n, ok: g.ok, ms: mm(g), resta: vivas.filter(p => !p.tent && p.nota >= n.min && p.nota < n.max).length }; })) + "</section>" +
    "<div><section class='cx' style='margin-top:0'><h2>Fase da partida</h2>" + barras(Object.keys(FASES).map(f => { const g = r.fases[f] || Z; return { nome: FASES[f], rot: FASES[f], n: g.n, ok: g.ok, ms: mm(g), resta: vivas.filter(p => !p.tent && p.fase === f).length }; })) + "</section>" +
    "<section class='cx'><h2>Coleção de táticas</h2><p class='mut'>Dominada é a tática acertada de primeira três vezes seguidas, em dias diferentes.</p>" + acervo(sit, vivas.length) + "</section></div></div>";
  tela.innerHTML = h; tela.querySelectorAll(".nick").forEach(e => e.textContent = j.nome);

  tela.querySelectorAll("input[name=per]").forEach(i => i.onchange = () => trocaPer(i.value));
  tela.querySelectorAll("[data-tema]").forEach(b => b.onclick = () => treinar(b.dataset.tema));
  const graficos = () => {
    const dias = new Map(); r.N.forEach(t => { const d = diaDe(t.t), x = dias.get(d) || { n: 0, ok: 0 }; x.v = t.nota; x.n++; x.ok += t.ok; dias.set(d, x); });
    const L = [...dias].map(([d, x]) => ({ rot: dm(d), titulo: dm(d, { weekday: "short", day: "2-digit", month: "2-digit" }), v: x.v, obs: x.ok + " de " + x.n + " de primeira" }));
    const g1 = tela.querySelector("#g1"), g2 = tela.querySelector("#g2"), g3 = tela.querySelector("#g3"); if (!g1) return;
    if (L.length) { linha(g1, "Nota de táticas por dia. Use as setas para ler cada ponto.", L, { cor: C1, nome: "nota no fim do dia" }); tela.querySelector("#t1").innerHTML = tabela(["Dia", "Nota", "De primeira"], L.map(l => [l.rot, l.v, l.obs.replace(" de primeira", "")])); }
    else g1.innerHTML = "<p class='vazio'>A linha começa na primeira tática resolvida.</p>";
    const F = faixas(de, ate), S = F.map(f => { const t = r.N.filter(x => x.t >= f[0] && x.t < f[1]), ok = t.filter(x => x.ok).length, rv = r.T.filter(x => x.rev && x.t >= f[0] && x.t < f[1]).length; return { rot: rotulo(f), titulo: titulo(f), v: [ok, t.length - ok], extra: [[rv, "revisões"]] }; });
    if (r.T.length) { colunas(g2, "Táticas resolvidas por " + F[0][2] + ". Use as setas para ler cada coluna.", S, { series: [{ nome: "certas de primeira", cor: C1 }, { nome: "com erro ou ajuda", cor: C2 }] }); tela.querySelector("#t2").innerHTML = tabela(["Quando", "De primeira", "Com erro", "Revisões"], S.filter(s => s.v[0] + s.v[1] + s.extra[0][0]).map(s => [s.titulo, s.v[0], s.v[1], s.extra[0][0]])); }
    else g2.innerHTML = "<p class='vazio'>Nenhum treino neste período.</p>";
    if (g3) {
      const jt = new Map(jogos.map(x => [x.id, x.t])), G = F.map(f => { const c = r.P.filter(p => p.origem !== "sofrida" && jt.get(p.jogo) >= f[0] && jt.get(p.jogo) < f[1]), ok = c.filter(p => p.origem === "achada").length; return { rot: rotulo(f), titulo: titulo(f), v: [pct(ok, c.length)], extra: [[ok + " de " + c.length, "chances"]] }; });
      colunas(g3, "Porcentagem de chances aproveitadas por " + F[0][2], G, { series: [{ nome: "aproveitadas", cor: C1 }], max: 100, suf: "%", H: 170 });
      tela.querySelector("#t3").innerHTML = tabela(["Quando", "Aproveitou", "Chances"], G.filter(g => g.v[0] != null).map(g => [g.titulo, g.v[0] + "%", g.extra[0][0]]));
    }
  };
  graficos(); return graficos;
}
function acervo(s, n) {
  if (!n) return "<p class='vazio'>Ainda não há táticas guardadas.</p>";
  const P = [["Dominadas", s.dominada, "#1757ac"], ["Aprendendo", s.aprendendo, "#338ced"], ["Novas", s.nova, "#59636c"]];
  return "<div class='acv' role='img' aria-label='" + P.map(p => p[0] + ": " + p[1]).join(", ") + "'>" + P.filter(p => p[1]).map(p => "<i style='flex:" + p[1] + ";background:" + p[2] + "'>" + (p[1] / n > .14 ? p[1] : "") + "</i>").join("") + "</div><div class='leg'>" + P.map(p => "<span><i style='background:" + p[2] + "'></i>" + p[0] + (p[1] / n > .14 ? "" : " (" + p[1] + ")") + "</span>").join("") + "</div>";
}
