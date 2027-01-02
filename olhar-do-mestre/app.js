/* O Olhar do Mestre: telas, busca de partidas e fila de análise. */
import { D, carregar, salvar, apagarJogador, exportar, importar, pref, aviso } from "./dados.js";
import { buscarPartidas, SITE } from "./fontes.js";
import { Motor } from "./motor.js";
import { garimpar } from "./garimpo.js";
import { TEMAS, NIVEIS, nivelDe, nomeTema } from "./temas.js";
import { resumo, fracos, devidas, treinoDeHoje, situacao, sequencia, FASES, NOTA0 } from "./estat.js";
import { Sessao } from "./treino.js";
import { desenhaPainel, segmento } from "./painel.js";
import { desenhaRelatorio } from "./relatorio.js";
import { diagrama } from "./tabuleiro.js";
import { esconde } from "./graficos.js";

const $ = s => document.querySelector(s), tela = $("#tela");
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const q = (n, s, p) => n + " " + (n === 1 ? s : p);
const E = { jog: pref.get("jogador", null), per: pref.get("per", "30"), f: {}, lim: 24, limJ: 20, redes: null };
const jogador = () => D.jogadores.find(j => j.key === E.jog) || null;
const meus = l => D[l].filter(x => x.jogador === E.jog);
const CANAL = "<p class='canal'><a href='https://www.youtube.com/@oolhardomestre' target='_blank' rel='noopener'>Ver o canal O Olhar do Mestre no YouTube</a></p>";
const ORIGEM = { perdida: "Chances perdidas", sofrida: "Permitidas ao adversário", achada: "Encontradas na partida" };
const SITU = { nova: "Novas", aprendendo: "Aprendendo", dominada: "Dominadas" };

function avisa(t, titulo = "Aviso") { const d = $("#dlg"); d.innerHTML = "<h2 id='dlgT'></h2><p></p><button type='button' class='btn'>Ok</button>"; d.children[0].textContent = titulo; d.children[1].textContent = t; d.children[2].onclick = () => d.close(); if (!d.open) d.showModal(); }
function pergunta(titulo, t, sim) { return new Promise(ok => { const d = $("#dlg"); d.innerHTML = "<h2 id='dlgT'></h2><p></p><div class='acoes'><button type='button' class='bt2'>Cancelar</button><button type='button' class='btn'></button></div>"; d.children[0].textContent = titulo; d.children[1].textContent = t; const [a, b] = d.querySelectorAll("button"); b.textContent = sim; let r = false; a.onclick = () => d.close(); b.onclick = () => { r = true; d.close(); }; d.onclose = () => { d.onclose = null; ok(r); }; d.showModal(); }); }
function baixar(nome, txt, tipo) { const u = URL.createObjectURL(new Blob([txt], { type: tipo })), a = document.createElement("a"); a.href = u; a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }
aviso.gravar = () => { if (!aviso.dito) { aviso.dito = true; avisa("O aparelho recusou a gravação, provavelmente por falta de espaço. O que for feito agora pode se perder ao fechar o app.", "Não consegui salvar"); } };

/* ---------- fila de análise ---------- */
const Fila = {
  ativa: false, pausa: false, msg: "", novas: 0,
  pend() { return D.jogos.filter(j => !j.feito).sort((a, b) => (b.jogador === E.jog) - (a.jogador === E.jog) || b.t - a.t); },
  async tela_() { try { if (this.ativa && !this.pausa && document.visibilityState === "visible" && !this.lock && navigator.wakeLock) { this.lock = await navigator.wakeLock.request("screen"); this.lock.addEventListener("release", () => this.lock = null); } } catch (e) { /* sem suporte */ } },
  async roda() {
    if (this.ativa) return; this.ativa = true; this.pausa = false; this.novas = 0; let feitas = 0, seguidas = 0; this.tela_();
    while (!this.pausa) {
      const fila = this.pend(); if (!fila.length) break; const j = fila[0], dono = D.jogadores.find(x => x.key === j.jogador);
      const mostra = p => this.diz("Analisando partidas de " + dono.nome + ": " + (feitas + 1) + " de " + (feitas + fila.length) + " (" + p + "%). " + (this.novas ? q(this.novas, "tática encontrada", "táticas encontradas") + "." : ""));
      mostra(0);
      try {
        const r = await garimpar((f, o) => Motor.buscar(f, o), { id: j.id, pgn: j.pgn, cor: j.cor }, (i, n) => { const p = Math.round(100 * i / n); if (p % 5 === 0) mostra(p); }, () => this.pausa || !D.jogos.includes(j));
        if (!r) continue;
        await salvar("taticas", r.taticas.map(t => ({ ...t, jogador: j.jogador }))); j.feito = 1; j.lances = r.lances; j.nt = r.taticas.length; await salvar("jogos", j);
        feitas++; seguidas = 0; this.novas += r.taticas.length; if (!Sessao.ativa) atualiza();
      } catch (e) {
        if (!D.jogos.includes(j)) continue;
        if (/Stockfish|motor/.test(e.message)) { if (++seguidas >= 3) { this.erro = e.message; break; } continue; }
        j.feito = 1; j.erro = 1; await salvar("jogos", j); feitas++;
      }
    }
    this.ativa = false; if (this.lock) this.lock.release().catch(() => {});
    if (this.erro) { this.diz("A análise parou: " + this.erro, "Tentar de novo"); this.erro = null; }
    else if (this.pausa) this.diz(q(this.pend().length, "partida esperando", "partidas esperando") + " análise.", "Continuar");
    else { this.diz("Análise concluída: " + q(this.novas, "tática encontrada", "táticas encontradas") + ".", "Fechar"); }
    if (!Sessao.ativa) atualiza();
  },
  diz(t, b = "Pausar") { $("#faixa").hidden = false; if ($("#faixaTxt").textContent !== t) $("#faixaTxt").textContent = t; $("#faixaBtn").textContent = b; }
};
$("#faixaBtn").onclick = () => { if (Fila.ativa) { Fila.pausa = true; $("#faixaTxt").textContent = "Pausando…"; } else if (Fila.pend().length) Fila.roda(); else $("#faixa").hidden = true; };
document.addEventListener("visibilitychange", () => Fila.tela_());

/* ---------- treino ---------- */
function treinar(lista, titulo) {
  if (!lista.length) return avisa("Nenhuma tática combina com essa escolha. Mude os filtros ou busque mais partidas.", "Nada para treinar");
  document.body.classList.add("treinando"); $("#sessao").hidden = false; $("#topo").inert = tela.inert = $("#faixa").inert = true; lado(); history.pushState({ treino: 1 }, "");
  Sessao.iniciar(lista, titulo, () => { if (history.state && history.state.treino) history.back(); else fecha(); });
}
function fecha() { Sessao.ativa = false; Sessao.token = null; clearInterval(Sessao.rel); document.body.classList.remove("treinando"); $("#sessao").hidden = true; $("#topo").inert = tela.inert = $("#faixa").inert = false; atualiza(); tela.focus({ preventScroll: true }); }
addEventListener("popstate", () => { if (!$("#sessao").hidden) fecha(); });
function lado() { const w = innerWidth, h = innerHeight, v = w >= 760 ? Math.min(h - 110, w - 340, 620) : Math.min(w - 20, h - 265, 560); document.documentElement.style.setProperty("--lado", Math.max(240, Math.floor(v)) + "px"); }
const emb = l => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
function filtra(f) { return meus("taticas").filter(p => !p.oculta && (!f.tema || p.temas.includes(f.tema)) && (!f.nivel || nivelDe(p.nota) === +f.nivel) && (!f.origem || p.origem === f.origem) && (!f.fase || p.fase === f.fase) && (!f.sit || situacao(p) === f.sit)); }
const porTema = k => treinar(emb(filtra({ tema: k })).sort((a, b) => (a.tent || 0) - (b.tent || 0) || (a.cx || 0) - (b.cx || 0)).slice(0, 15), TEMAS[k].nome);

const opc = (o, v, todos) => "<option value=''>" + todos + "</option>" + o.map(([k, t]) => "<option value='" + k + "'" + (String(v) === String(k) ? " selected" : "") + ">" + t + "</option>").join("");
function filtrosHTML() {
  const ps = meus("taticas").filter(p => !p.oculta), c = {}; ps.forEach(p => p.temas.forEach(t => c[t] = (c[t] || 0) + 1)); const f = E.f, sel = (id, r, o, t) => "<label><span class='rt'>" + r + "</span><select data-f='" + id + "'>" + opc(o, f[id], t) + "</select></label>";
  return "<div class='form'>" + sel("tema", "Tema", Object.keys(TEMAS).filter(k => c[k]).map(k => [k, TEMAS[k].nome + " (" + c[k] + ")"]), "Todos") + sel("nivel", "Nível", NIVEIS.map(n => [n.n, n.nome]), "Todos") + sel("origem", "Origem", Object.entries(ORIGEM), "Todas") + sel("fase", "Fase", Object.entries(FASES), "Todas") + sel("sit", "Situação", Object.entries(SITU), "Todas") + "</div>";
}
const ligaFiltros = ao => tela.querySelectorAll("[data-f]").forEach(s => s.onchange = () => { E.f[s.dataset.f] = s.value; ao(); });

/* ---------- telas ---------- */
const Telas = {
  treinar() {
    const j = jogador(), ps = meus("taticas").filter(p => !p.oculta), ts = meus("tentativas");
    const r = resumo(ts, ps, meus("jogos"), 0, Infinity), fr = fracos(r), dev = devidas(ps), novas = ps.filter(p => !p.tent).length, hoje = new Date().toDateString(), feitas = ts.filter(t => new Date(t.t).toDateString() === hoje).length;
    if (!ps.length) { tela.innerHTML = "<h1>Ainda não há táticas de <span class='nick'></span></h1><p>" + (Fila.ativa ? "A análise está em andamento. A primeira tática aparece aqui assim que for encontrada." : "Busque mais partidas para encontrar posições.") + "</p><a class='btn' style='display:inline-block;text-decoration:none' href='#partidas'>Ir para Partidas</a>"; return nicks(j); }
    const lista = () => treinoDeHoje(ps, j.nota || NOTA0, fr), nr = Math.min(6, dev.length), nn = Math.min(10 - nr, novas), seq = sequencia(ts);
    tela.innerHTML = "<h1>Treino de <span class='nick'></span></h1><p class='mut'>" + (feitas ? q(feitas, "tática feita", "táticas feitas") + " hoje. " : "") + (seq > 1 ? seq + " dias seguidos." : "As posições vêm das partidas deste jogador.") + "</p>" +
      "<section class='cx hoje'><div><h2>Treino de hoje</h2><p>" + (nr + nn ? [nr && q(nr, "revisão", "revisões"), nn && q(nn, "tática nova", "táticas novas")].filter(Boolean).join(" e ") + ", no nível de quem treina" + (fr.length ? " e com mais peso em " + fr.slice(0, 2).map(x => TEMAS[x.k].nome.toLowerCase()).join(" e ") : "") + "." : "Tudo em dia. As próximas revisões aparecem aqui no dia certo.") + "</p></div><button type='button' class='btn' id='tHoje'" + (nr + nn ? "" : " disabled") + ">Começar</button></section>" +
      (fr.length ? "<section class='cx'><h2>Temas para reforçar</h2><p class='mut'>Onde há mais falhas, somando treino e partidas.</p><div class='chips'>" + fr.slice(0, 5).map(x => "<button type='button' class='chip' data-tema='" + x.k + "'>" + TEMAS[x.k].nome + " <span class='mut'>" + Math.round(x.p * 100) + "%</span></button>").join("") + "</div></section>" : "") +
      "<section class='cx'><h2>Montar um treino</h2>" + filtrosHTML() + "<div class='acoes'><button type='button' class='btn' id='tMeu'></button></div></section>" + CANAL;
    nicks(j); const conta = () => { const n = filtra(E.f).length; $("#tMeu").textContent = n ? "Treinar " + (n > 20 ? "20 de " + n : n) : "Nenhuma tática"; $("#tMeu").disabled = !n; }; conta(); ligaFiltros(conta);
    $("#tHoje").onclick = () => treinar(lista(), "Treino de hoje"); $("#tMeu").onclick = () => treinar(emb(filtra(E.f)).sort((a, b) => !!a.tent - !!b.tent).slice(0, 20), "Meu treino");
    tela.querySelectorAll("[data-tema]").forEach(b => b.onclick = () => porTema(b.dataset.tema));
  },
  taticas() {
    const j = jogador(), jm = new Map(D.jogos.map(x => [x.id, x]));
    tela.innerHTML = "<h1>Táticas de <span class='nick'></span></h1><p class='mut'>O tema só aparece depois da primeira tentativa, para não entregar a resposta.</p><section class='cx'>" + filtrosHTML() + "<div class='acoes'><button type='button' class='btn' id='lTr'></button></div></section><div class='grade' id='lista'></div><div class='acoes'><button type='button' class='bt2' id='lMais'>Mostrar mais</button></div>"; nicks(j);
    const d = () => {
      const l = filtra(E.f).sort((a, b) => (jm.get(b.jogo) || {}).t - (jm.get(a.jogo) || {}).t || a.ply - b.ply); $("#lTr").textContent = l.length ? "Treinar " + (l.length > 20 ? "20 de " + l.length : l.length) : "Nenhuma tática"; $("#lTr").disabled = !l.length; $("#lTr").onclick = () => treinar(emb(l).slice(0, 20), "Meu treino");
      $("#lista").innerHTML = l.slice(0, E.lim).map(p => { const g = jm.get(p.jogo) || {}, n = NIVEIS[nivelDe(p.nota) - 1]; return "<button type='button' class='carta' data-id='" + esc(p.id) + "'>" + diagrama(p.fen, { vira: p.cor === "b", titulo: (p.cor === "w" ? "Brancas" : "Pretas") + " jogam" }) + "<span><span class='nv' aria-hidden='true'>" + "<i></i>".repeat(n.n) + "<u></u>".repeat(5 - n.n) + "</span>" + n.nome + "</span><b>" + (p.tent ? nomeTema(p.tema) : (p.cor === "w" ? "Brancas" : "Pretas") + " jogam") + "</b><small>contra " + esc(g.opp) + (g.t ? ", " + new Date(g.t).toLocaleDateString("pt-BR") : "") + "<br>" + (p.tent ? (p.certas || 0) + " de " + p.tent + " certas" : "Nova") + "</small></button>"; }).join("") || "<p class='vazio'>Nenhuma tática com esses filtros.</p>";
      $("#lMais").hidden = l.length <= E.lim; $("#lista").querySelectorAll(".carta").forEach(b => b.onclick = () => treinar([l.find(p => p.id === b.dataset.id)], "Tática"));
    };
    d(); ligaFiltros(() => { E.lim = 24; d(); }); $("#lMais").onclick = () => { E.lim += 24; d(); };
  },
  evolucao() { E.redes = desenhaPainel(tela, { j: jogador(), taticas: meus("taticas"), tentativas: meus("tentativas"), jogos: meus("jogos"), per: E.per, trocaPer, treinar: porTema }); },
  relatorios() { desenhaRelatorio(tela, { j: jogador(), taticas: meus("taticas"), tentativas: meus("tentativas"), jogos: meus("jogos"), per: E.per }, { trocaPer, baixar, avisa }); },
  partidas() {
    const j = jogador(), js = meus("jogos").sort((a, b) => b.t - a.t), b = pref.get("busca", { site: "cc", n: "30", rit: "" }), pend = Fila.pend().length;
    tela.innerHTML = (j ? "<h1>Partidas</h1>" : "<img class='capa' src='arte/capa.jpg' width='1200' height='631' alt='O Olhar do Mestre. Pense como um Grande Mestre.'><h1>Treine as táticas que apareceram nas partidas</h1><p>Digite o nick de qualquer jogador. O app baixa as partidas públicas, encontra as táticas que apareceram nelas e monta o treino.</p>") +
      "<form class='cx' id='fB'><h2>Buscar partidas</h2><div style='margin-top:10px'>" + segmento("site", [["cc", "Chess.com"], ["li", "Lichess"]], b.site, "Site") + "</div><div class='form'><label class='tudo meio'><span class='rt'>Nick do jogador</span><input type='text' id='bN' autocomplete='off' autocapitalize='off' autocorrect='off' spellcheck='false' enterkeyhint='search' placeholder='Ex.: JoaoFFS' maxlength='40'></label>" +
      "<label><span class='rt'>Quantas</span><select id='bQ'>" + [10, 30, 50, 100, 200].map(n => "<option" + (String(n) === String(b.n) ? " selected" : "") + ">" + n + "</option>").join("") + "</select></label><label><span class='rt'>Ritmo</span><select id='bR'>" + opc([["bullet", "Bullet"], ["blitz", "Blitz"], ["rapida", "Rápida"], ["classica", "Clássica (Lichess)"], ["diaria", "Diária"]], b.rit, "Todos") + "</select></label></div>" +
      "<div class='acoes'><button class='btn' id='bB'>Buscar e analisar</button></div><p id='bM' class='mut' role='status' style='margin:10px 0 0'>Partidas que já estão no app não são baixadas de novo.</p></form>" +
      (pend && !Fila.ativa ? "<section class='cx'><p>" + q(pend, "partida ainda não foi analisada", "partidas ainda não foram analisadas") + ".</p><button type='button' class='btn' id='bC'>Continuar análise</button></section>" : "") +
      (j ? "<section class='cx'><h2>Partidas de <span class='nick'></span></h2><p class='mut'>" + q(js.length, "partida", "partidas") + ", " + q(meus("taticas").filter(p => !p.oculta).length, "tática", "táticas") + ".</p><ul class='jogos'>" + js.slice(0, E.limJ).map(g => "<li><span class='rs " + g.res + "' title='" + ({ v: "Vitória", d: "Derrota", e: "Empate" }[g.res] || "") + "'>" + ({ v: "V", d: "D", e: "E" }[g.res] || "?") + "</span><div><a href='" + esc(g.url) + "' target='_blank' rel='noopener'>" + esc(g.opp) + (g.oppElo ? " (" + esc(g.oppElo) + ")" : "") + "</a><small>" + new Date(g.t).toLocaleDateString("pt-BR") + (g.ritmo ? ", " + g.ritmo : "") + (g.abertura ? ", " + esc(g.abertura) : "") + "</small></div><span class='mut'>" + (g.erro ? "não lida" : g.feito ? q(g.nt, "tática", "táticas") : "na fila") + "</span></li>").join("") + "</ul>" + (js.length > E.limJ ? "<div class='acoes'><button type='button' class='bt2' id='jM'>Mostrar mais</button></div>" : "") + "</section>" : "") +
      "<section class='cx'><h2>Cópia de segurança</h2><p class='mut'>Tudo fica só neste aparelho. Guarde uma cópia para trocar de celular ou se o navegador limpar os dados." + (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone ? " No iPhone, o app da Tela de Início guarda os dados separados do Safari: se for instalar (Compartilhar, Adicionar à Tela de Início), faça isso antes de começar." : "") + "</p><div class='acoes'>" + (D.jogadores.length ? "<button type='button' class='bt2' id='cS'>Salvar cópia</button>" : "") + "<button type='button' class='bt2' id='cA'>Abrir cópia</button><input type='file' id='cF' accept='.json,application/json' hidden>" + (j ? "<button type='button' class='bt2 erro' id='cX'>Apagar este jogador</button>" : "") + "</div></section>";
    nicks(j); $("#bN").value = j && !E.novo ? j.nome : ""; if (j && !E.novo) tela.querySelector("input[name=site][value=" + j.site + "]").checked = true;
    if (E.novo) { E.novo = false; $("#bN").focus(); }
    $("#fB").onsubmit = e => { e.preventDefault(); buscar(); }; if ($("#bC")) $("#bC").onclick = () => Fila.roda(); if ($("#jM")) $("#jM").onclick = () => { E.limJ += 40; Telas.partidas(); };
    if ($("#cS")) $("#cS").onclick = () => baixar("olhar-do-mestre-" + new Date().toISOString().slice(0, 10) + ".json", exportar(), "application/json");
    $("#cA").onclick = () => $("#cF").click(); $("#cF").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const n = await importar(await f.text()); if (!jogador() && D.jogadores[0]) escolhe(D.jogadores[0].key); rota(); avisa(q(n, "tática entrou ou foi atualizada", "táticas entraram ou foram atualizadas") + ".", "Cópia aberta"); } catch (x) { avisa(x.message); } };
    if ($("#cX")) $("#cX").onclick = async () => { if (await pergunta("Apagar " + j.nome + "?", "Somem as partidas, as táticas e toda a evolução deste jogador neste aparelho. Não dá para desfazer.", "Apagar")) { await apagarJogador(j.key); escolhe((D.jogadores[0] || {}).key || null); rota(); } };
  }
};
async function buscar() {
  if (E.buscando) return; const nick = $("#bN").value.trim().replace(/^@/, ""), site = tela.querySelector("input[name=site]:checked").value, n = +$("#bQ").value, rit = $("#bR").value, msg = (t, er) => { const m = $("#bM"); if (m) { m.textContent = t; m.className = er ? "erro" : "mut"; } };
  if (!/^[\w-]{2,40}$/.test(nick)) { msg(nick ? "O nick só tem letras, números, hífen e sublinhado." : "Digite o nick do jogador.", true); return $("#bN").focus(); }
  if (site === "cc" && rit === "classica") return msg("O Chess.com não tem o ritmo clássico. Escolha Rápida.", true);
  pref.set("busca", { site, n: String(n), rit }); E.buscando = true; $("#bB").disabled = true; msg("Buscando…"); const key = site + ":" + nick.toLowerCase();
  try {
    const tem = new Set(D.jogos.filter(x => x.jogador === key).map(x => x.id.split("|")[1])), js = await buscarPartidas({ site, nick, n, rit, tem, msg });
    if (!js.length) { E.buscando = false; if ($("#bB")) $("#bB").disabled = false; return msg(tem.size ? "Nenhuma partida nova. Todas as encontradas já estão no app." : "Não há partidas públicas de " + nick + " nesse ritmo."); }
    if (!D.jogadores.some(x => x.key === key)) await salvar("jogadores", { key, site, nick, nome: js[0].nome, nota: NOTA0, nt: 0, criado: Date.now() });
    await salvar("jogos", js); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    E.buscando = false; escolhe(key); Fila.roda(); location.hash === "#treinar" ? rota() : location.hash = "#treinar";
  } catch (e) { E.buscando = false; if ($("#bB")) $("#bB").disabled = false; msg(e.message || "Não consegui buscar.", true); }
}
const nicks = j => tela.querySelectorAll(".nick").forEach(e => e.textContent = j ? j.nome : "");
function trocaPer(v) { E.per = v; pref.set("per", v); rota(true); const i = tela.querySelector("input[name=per]:checked"); if (i) i.focus({ preventScroll: true }); }
function escolhe(k) { E.jog = k; E.f = {}; E.lim = 24; E.limJ = 20; pref.set("jogador", k); seletor(); }
function seletor() {
  $("#jogBox").hidden = !D.jogadores.length; const s = $("#jogSel"); s.textContent = "";
  D.jogadores.slice().sort((a, b) => a.nome.localeCompare(b.nome)).forEach(j => { const o = new Option(j.nome + " (" + SITE[j.site] + ")", j.key); o.selected = j.key === E.jog; s.add(o); }); s.add(new Option("Buscar outro jogador…", "+"));
}
$("#jogSel").onchange = e => { if (e.target.value === "+") { E.novo = true; seletor(); location.hash === "#partidas" ? rota() : location.hash = "#partidas"; } else { escolhe(e.target.value); rota(); } };
/* análise avançou: atualiza sem atrapalhar quem está mexendo na tela */
function atualiza() { const h = (location.hash || "").slice(1), f = document.activeElement; if (f && tela.contains(f) && /INPUT|SELECT/.test(f.tagName)) return; if (E.buscando || $("#dlg").open) return; if (tela.querySelector("details[open]")) return; rota(true); }
function rota(fica) {
  esconde(); E.redes = null; let h = (location.hash || "#treinar").slice(1); if (!Telas[h]) h = "treinar"; if (!jogador()) h = "partidas";
  $("#nav").querySelectorAll("a").forEach(a => { if (a.hash === "#" + h) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  const y = scrollY; Telas[h](); scrollTo(0, fica === true ? y : 0);
}
addEventListener("hashchange", () => rota());
let rz, larg = innerWidth; addEventListener("resize", () => { lado(); clearTimeout(rz); rz = setTimeout(() => { if (larg !== innerWidth && E.redes) E.redes(); larg = innerWidth; }, 150); });

(async () => {
  lado(); const ok = await carregar(); if (!jogador() && D.jogadores[0]) E.jog = D.jogadores[0].key; seletor(); rota();
  if (!ok) avisa("Este navegador não deixou guardar dados (talvez seja uma janela anônima). O app funciona, mas esquece tudo ao fechar.");
  const n = Fila.pend().length; if (n) Fila.diz(q(n, "partida esperando", "partidas esperando") + " análise.", "Continuar");
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
})();
