/* Relatório do período: texto por regras, pronto para imprimir, salvar em PDF ou compartilhar. */
import { resumo, fracos, pct, sequencia, devidas, FASES, MIN, NOTA0 } from "./estat.js";
import { TEMAS, NIVEIS, nivelDe } from "./temas.js";
import { intervalo, segmento, PERIODOS } from "./painel.js";
import { diagrama, pt } from "./tabuleiro.js";
import { tempo } from "./treino.js";
import { SITE } from "./fontes.js";
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dt = t => new Date(t).toLocaleDateString("pt-BR");
const q = (n, s, p) => n + " " + (n === 1 ? s : p);

export function monta({ j, taticas, tentativas, jogos, per }) {
  const [de, ate] = intervalo(per, tentativas, jogos), r = resumo(tentativas, taticas, jogos, de, ate), a = per === "0" ? null : resumo(tentativas, taticas, jogos, de - (ate - de), de);
  const ac = pct(r.ok, r.n), nick = j.nome, txt = [], fr = fracos(r), d = (r.notaFim || 0) - (r.notaIni || 0);
  if (r.n) {
    txt.push(nick + " resolveu " + q(r.n, "tática nova", "táticas novas") + " em " + q(r.dias, "dia", "dias") + " de treino e acertou " + ac + "% de primeira." + (r.rev ? " Também fez " + q(r.rev, "revisão", "revisões") + ", com " + pct(r.revOk, r.rev) + "% de acerto." : ""));
    txt.push("A nota de táticas " + (Math.abs(d) < 10 ? "ficou estável, em " + r.notaFim : (d > 0 ? "subiu de " : "caiu de ") + r.notaIni + " para " + r.notaFim) + "." + (a && a.n >= MIN ? cmp(ac, pct(a.ok, a.n)) : ""));
  } else txt.push("Nenhuma tática nova foi treinada neste período" + (r.rev ? ", só " + q(r.rev, "revisão", "revisões") : "") + ".");
  if (r.chances) txt.push("Em " + q(r.jogos, "partida analisada", "partidas analisadas") + ", " + nick + " teve " + q(r.chances, "chance tática", "chances táticas") + " e aproveitou " + r.achadas + " (" + pct(r.achadas, r.chances) + "%). No sentido contrário, " + (r.sofridas ? "permitiu " + q(r.sofridas, "tática", "táticas") + " ao adversário." : "não permitiu nenhuma tática ao adversário."));
  const fortes = Object.keys(TEMAS).map(k => { const t = r.temas[k] || { n: 0, ok: 0 }, g = r.jogoTema[k] || { n: 0, ok: 0 }; return { k, n: t.n + g.n, p: (t.ok + g.ok) / ((t.n + g.n) || 1) }; }).filter(x => x.n >= MIN && x.p >= .7).sort((x, y) => y.p - x.p).slice(0, 4);
  const fase = Object.keys(FASES).map(f => ({ f, ...(r.fases[f] || { n: 0, ok: 0 }) })).filter(x => x.n >= MIN).sort((x, y) => x.ok / x.n - y.ok / y.n);
  const jm = new Map(jogos.map(x => [x.id, x]));
  const caras = r.P.filter(p => p.origem === "perdida").sort((x, y) => custo(y) - custo(x)).slice(0, 6);
  const plano = [], dev = devidas(taticas).length, nota = j.nota || NOTA0, nv = NIVEIS[nivelDe(nota) - 1];
  plano.push(dev ? "Comece pelas " + q(dev, "revisão vencida", "revisões vencidas") + ": são táticas que já deram trabalho." : "Faça o treino de hoje (10 táticas) em pelo menos 4 dias da semana.");
  fr.slice(0, 2).forEach(x => plano.push("Separe uma sessão só de <b>" + TEMAS[x.k].nome.toLowerCase() + "</b>. " + TEMAS[x.k].exp));
  if (fase.length > 1 && fase[0].ok / fase[0].n < .6) plano.push("Filtre o treino por <b>" + FASES[fase[0].f].toLowerCase() + "</b>, a fase com menos acertos (" + pct(fase[0].ok, fase[0].n) + "%).");
  if (r.n >= MIN) plano.push(ac < 50 ? "Treine no nível " + NIVEIS[Math.max(0, nv.n - 2)].nome.toLowerCase() + " até passar de 70% de primeira, e só então suba." : ac > 80 ? "O acerto está alto. Inclua táticas do nível " + NIVEIS[Math.min(4, nv.n)].nome.toLowerCase() + "." : "Continue no nível " + nv.nome.toLowerCase() + ", que está no ponto certo de dificuldade.");
  if (r.n >= MIN && r.ms < 12000 && ac < 65) plano.push("O tempo típico é de " + tempo(r.ms) + " por tática. Antes de tocar na peça, confira xeques, capturas e a resposta do adversário.");
  if (r.sofridas > r.chances - r.achadas && r.sofridas >= MIN) plano.push("Nas partidas, o maior prejuízo vem do que o adversário ganha. Antes de cada lance, pergunte qual é a ameaça dele.");
  return { de, ate, r, a, txt, fr, fortes, fase, caras, plano, jm, ac };
}
const cmp = (x, y) => x === y ? " O acerto de primeira foi igual ao do período anterior." : " O acerto de primeira foi " + Math.abs(x - y) + " pontos " + (x > y ? "maior" : "menor") + " que no período anterior.";
const custo = p => (p.ev.m != null && p.ev.m > 0 ? 1e5 - p.ev.m : (p.ganho || 0) * 100) - p.nota / 100;
const valor = p => p.temas[0].startsWith("mate") || (p.ev.m != null && p.ev.m > 0) ? "mate" : p.tema === "defesa" ? "salvava a partida" : p.ganho >= 1 ? "ganhava " + ({ 1: "um peão", 2: "dois peões ou a qualidade", 3: "uma peça", 4: "mais que uma peça", 5: "uma torre", 9: "a dama" }[p.ganho] || (p.ganho > 9 ? "a dama e mais" : "material pesado")) : "decidia a partida";

export function textoSimples(m, j) {
  const limpa = s => s.replace(/<[^>]+>/g, "");
  return ["Relatório de táticas de " + j.nome + " (" + SITE[j.site] + "), " + dt(m.de) + " a " + dt(m.ate - 1), ...m.txt, m.fortes.length ? "Pontos fortes: " + m.fortes.map(x => TEMAS[x.k].nome).join(", ") + "." : "", m.fr.length ? "A melhorar: " + m.fr.slice(0, 4).map(x => TEMAS[x.k].nome).join(", ") + "." : "", "Plano da semana:\n" + m.plano.map((p, i) => (i + 1) + ". " + limpa(p)).join("\n")].filter(Boolean).join("\n\n");
}
export function csv(tentativas) {
  const c = v => { let s = String(v == null ? "" : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return "\uFEFF" + [["data", "hora", "tema", "nivel", "dificuldade", "fase", "origem", "de_primeira", "segundos", "dicas", "revisao", "nota_depois"]].concat(tentativas.map(t => { const d = new Date(t.t); return [d.toLocaleDateString("pt-BR"), d.toLocaleTimeString("pt-BR"), TEMAS[t.tema].nome, NIVEIS[t.nivel - 1].nome, t.dif, FASES[t.fase], t.origem, t.ok ? "sim" : "não", Math.round(t.ms / 1000), t.dicas, t.rev ? "sim" : "não", t.nota]; })).map(l => l.map(c).join(";")).join("\n");
}
export function desenhaRelatorio(tela, dados, { trocaPer, baixar, avisa }) {
  const m = monta(dados), { r, a } = m, j = dados.j, li = (x) => "<li><b>" + TEMAS[x.k].nome + "</b>: " + Math.round(x.p * 100) + "% em " + x.n + " ocorrências.</li>";
  const comp = [["Nota no fim do período", r.notaFim, a && a.n ? a.notaFim : null, ""], ["Táticas novas resolvidas", r.n, a && a.n, ""], ["Certas de primeira", m.ac, a && pct(a.ok, a.n), "%"], ["Tempo típico", r.ms && tempo(r.ms), a && a.ms && tempo(a.ms), ""], ["Chances aproveitadas nas partidas", pct(r.achadas, r.chances), a && pct(a.achadas, a.chances), "%"], ["Táticas permitidas por partida", r.jogos ? (r.sofridas / r.jogos).toFixed(1).replace(".", ",") : null, a && a.jogos ? (a.sofridas / a.jogos).toFixed(1).replace(".", ",") : null, ""]];
  const v = (x, s) => x == null || x === false ? "–" : x + s;
  tela.innerHTML = "<div class='nao-imprime'><div class='cab'><div><h1>Relatórios</h1><p class='mut'>Escolha o período e guarde em PDF ou compartilhe.</p></div>" + segmento("per", PERIODOS, dados.per, "Período") + "</div><div class='acoes'><button type='button' class='btn' id='rImp'>Imprimir ou salvar em PDF</button><button type='button' class='bt2' id='rComp'>Compartilhar texto</button><button type='button' class='bt2' id='rCsv'>Baixar planilha (CSV)</button></div></div>" +
    "<article class='rel-doc'><div class='timbre'><img src='icons/marca.png' alt='' width='38' height='38'>O Olhar do Mestre<a href='https://www.youtube.com/@oolhardomestre'>youtube.com/@oolhardomestre</a></div><h1>Relatório de táticas: " + esc(j.nome) + "</h1><p class='mut'>" + SITE[j.site] + ", de " + dt(m.de) + " a " + dt(m.ate - 1) + "</p>" + m.txt.map(t => "<p>" + esc(t) + "</p>").join("") +
    "<h2>Números</h2><div class='rol'><table><thead><tr><th scope='col'></th><th scope='col'>Período</th>" + (a ? "<th scope='col'>Anterior</th>" : "") + "</tr></thead><tbody>" + comp.map(c => "<tr><td>" + c[0] + "</td><td>" + v(c[1], c[3]) + "</td>" + (a ? "<td>" + v(c[2], c[3]) + "</td>" : "") + "</tr>").join("") + "</tbody></table></div>" +
    (m.fortes.length ? "<h2>Pontos fortes</h2><ul>" + m.fortes.map(li).join("") + "</ul>" : "") +
    "<h2>O que melhorar</h2>" + (m.fr.length ? "<ul>" + m.fr.slice(0, 4).map(li).join("") + "</ul><p class='mut'>A conta junta o treino e as chances que apareceram nas partidas.</p>" : "<p>" + (r.n + r.chances < 20 ? "Ainda há poucos dados para apontar um tema fraco com segurança." : "Nenhum tema ficou abaixo de 70% de acerto.") + "</p>") +
    (m.caras.length ? "<h2>Chances perdidas que mais custaram</h2><div class='diags'>" + m.caras.map(p => { const g = m.jm.get(p.jogo); return "<figure>" + diagrama(p.fen, { vira: p.cor === "b", uci: p.linha[0], titulo: "Posição contra " + esc(g.opp) }) + "<figcaption><b>" + esc(pt(p.sans[0])) + "</b> " + valor(p) + ". Jogou " + esc(pt(p.jogado)) + ".<br><small>" + TEMAS[p.tema].nome + ", contra " + esc(g.opp) + ", " + dt(g.t) + "</small></figcaption></figure>"; }).join("") + "</div>" : "") +
    "<h2>Plano para a próxima semana</h2><ol>" + m.plano.map(p => "<li>" + p + "</li>").join("") + "</ol>" + (sequencia(dados.tentativas) > 1 ? "<p>Sequência atual: " + sequencia(dados.tentativas) + " dias seguidos de treino.</p>" : "") +
    "<p class='mut'>Nota e níveis são estimativas do app e não equivalem ao rating do Chess.com ou do Lichess. Análise feita com a Stockfish.</p></article>";
  tela.querySelectorAll("input[name=per]").forEach(i => i.onchange = () => trocaPer(i.value));
  tela.querySelector("#rImp").onclick = () => print();
  tela.querySelector("#rCsv").onclick = () => baixar("taticas-" + j.nick + ".csv", csv(dados.tentativas), "text/csv");
  tela.querySelector("#rComp").onclick = async () => { const t = textoSimples(m, j); try { if (navigator.share) await navigator.share({ title: "Relatório de táticas", text: t }); else { await navigator.clipboard.writeText(t); avisa("Texto copiado."); } } catch (e) { if (e.name !== "AbortError") avisa("Não consegui compartilhar neste navegador."); } };
}
