/* Sessão de treino: mostra a posição, confere os lances e registra a tentativa. */
import { Chess } from "./vendor/chess.js";
import { Motor, chance, terminal } from "./motor.js";
import { Tabuleiro, pt } from "./tabuleiro.js";
import { D, salvar, novoId } from "./dados.js";
import { TEMAS, EXTRAS, NIVEIS, nivelDe, nomeTema } from "./temas.js";
import { NOTA0, novaNota, agenda, CAIXAS } from "./estat.js";

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const espera = ms => new Promise(r => setTimeout(r, ms));
export const tempo = ms => { const s = Math.round(ms / 1000); return s < 60 ? s + " s" : Math.floor(s / 60) + " min" + (s % 60 ? " " + s % 60 + " s" : ""); };
const num = (i, ply) => { const p = ply + i + 1, n = Math.ceil(p / 2); return p % 2 ? n + "." : n + "..."; };

export const Sessao = {
  ativa: false, tab: null,
  iniciar(lista, titulo, aoFim) {
    Object.assign(this, { ativa: true, fila: lista.slice(), total: lista.length, feitas: new Set(), res: [], titulo, aoFim, volta: new Set() });
    if (!this.tab) { this.tab = new Tabuleiro($("#tab"), m => this.jogou(m), t => $("#fala").textContent = t); this.ligar(); }
    this.proxima();
  },
  sair() { this.ativa = false; clearInterval(this.rel); this.aoFim(); },
  jogador() { return D.jogadores.find(j => j.key === this.p.jogador); },
  async proxima() {
    clearInterval(this.rel);
    const p = this.p = this.fila.shift(); this.token = {};
    if (!p) return this.placar();
    const k = this.token; this.rep = this.feitas.has(p.id);
    Object.assign(this, { i: 0, limpo: true, dicas: 0, fim: false, fen: p.fen, t0: null, ocupado: true });
    $("#sFim").hidden = true; $("#sJogo").hidden = false; $("#sRes").innerHTML = ""; $("#sBot").hidden = false; $("#sProx").hidden = true;
    const brancas = p.fen.split(" ")[1] === "w";
    $("#sTit").textContent = this.titulo; $("#sCont").textContent = this.rep ? "Repetição" : (this.feitas.size + 1) + " de " + this.total;
    $("#sBarra").style.width = 100 * this.feitas.size / this.total + "%"; $("#sRel").textContent = "0 s";
    const nv = NIVEIS[nivelDe(p.nota) - 1]; $("#sNiv").innerHTML = "<span class='nv' aria-hidden='true'>" + "<i></i>".repeat(nv.n) + "<u></u>".repeat(5 - nv.n) + "</span>" + nv.nome;
    $("#sMsg").className = "msg"; $("#sMsg").innerHTML = "<b>" + (brancas ? "Brancas" : "Pretas") + " jogam.</b> Ache o melhor lance.";
    this.dicaBtn();
    if (p.antes) { // mostra o lance que o adversário acabou de fazer
      this.tab.por(p.antes.fen, { vira: !brancas, anima: false }); await espera(350); if (this.token !== k) return;
      this.tab.por(p.fen, { marca: [p.antes.uci.slice(0, 2), p.antes.uci.slice(2, 4)] });
    } else this.tab.por(p.fen, { vira: !brancas, anima: false });
    this.ocupado = false; this.tab.livre = true; this.t0 = Date.now();
    this.rel = setInterval(() => { if (!this.fim) $("#sRel").textContent = tempo(Date.now() - this.t0); }, 1000);
  },
  dicaBtn() { $("#sDica").textContent = this.dicas ? "Mostrar a peça" : "Dica"; $("#sDica").disabled = this.dicas > 1; },
  diz(cl, h) { $("#sMsg").className = "msg " + cl; $("#sMsg").innerHTML = h; },
  async jogou(m) {
    const p = this.p, k = this.token, certo = p.linha[this.i], uci = m.from + m.to + (m.promotion || "");
    this.ocupado = true; let ok = uci === certo, outro = false;
    if (!ok) {
      const f = new Chess(m.after);
      if (f.isCheckmate()) ok = outro = true;
      else {
        this.diz("", "Conferindo…");
        try {
          const eu = this.i === 0 ? p.ev : await Motor.buscar(this.fen, { prof: 13, ms: 1200, urgente: true });
          const r = terminal(m.after) || await Motor.buscar(m.after, { prof: 13, ms: 1200, urgente: true });
          if (this.token !== k) return;
          const c = 100 - chance(r), mate = eu.m != null && eu.m > 0;
          if (mate && !(r.m != null && r.m < 0)) {
            if (c >= 88) { this.diz("quase", "<b>" + esc(pt(m.san)) + " também ganha</b>, mas há um mate forçado. Procure de novo."); return this.desfaz(k); }
          } else if (chance(eu) - c < 7) ok = outro = true;
        } catch (e) { /* sem motor: só vale a solução guardada */ }
        if (this.token !== k) return;
      }
    }
    if (!ok) { this.limpo = false; this.diz("ruim", "<b>" + esc(pt(m.san)) + " não resolve.</b> Tente outro lance."); return this.desfaz(k); }
    if (outro || this.i + 1 >= p.n) return this.termina(true, outro ? m.san : null);
    this.diz("bom", "<b>Isso!</b> Continue, ainda tem mais."); await espera(420); if (this.token !== k) return;
    const c = new Chess(m.after), u = p.linha[this.i + 1], r = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    this.i += 2; this.fen = c.fen(); this.tab.por(this.fen, { marca: [r.from, r.to] });
    this.ocupado = false; this.tab.livre = true;
  },
  async desfaz(k) { await espera(650); if (this.token !== k) return; this.tab.por(this.fen, { dica: this.dicas > 1 ? this.p.linha[this.i].slice(0, 2) : null }); this.ocupado = false; this.tab.livre = true; },
  dica() {
    if (this.fim || this.ocupado) return; this.limpo = false; this.dicas++;
    if (this.dicas === 1) this.diz("quase", "<b>Dica:</b> " + esc(TEMAS[this.p.tema].dica));
    else { this.diz("quase", "<b>Dica:</b> a peça marcada é a que deve se mexer."); this.tab.por(this.fen, { dica: this.p.linha[this.i].slice(0, 2) }); this.tab.livre = true; }
    this.dicaBtn();
  },
  desiste() { if (this.fim || this.ocupado) return; this.limpo = false; this.termina(false); },
  termina(resolveu, outro) {
    const p = this.p, t = Date.now(), ms = Math.min(t - this.t0, 9e5), ok = resolveu && this.limpo; this.fim = true; this.tab.livre = false; clearInterval(this.rel);
    let delta = null;
    if (!this.rep) { // repetição na mesma sessão não conta de novo
      const j = this.jogador(), rev = !!p.tent, antes = j.nota || NOTA0; let nota = antes;
      if (!rev) { nota = novaNota(antes, j.nt || 0, p.nota, ok); j.nota = nota; j.nt = (j.nt || 0) + 1; delta = nota - antes; }
      agenda(p, ok, t);
      const a = { id: novoId(), t, jogador: p.jogador, pid: p.id, tema: p.tema, temas: p.temas, nivel: nivelDe(p.nota), dif: p.nota, fase: p.fase, origem: p.origem, ok: ok ? 1 : 0, ms, dicas: this.dicas, rev: rev ? 1 : 0, antes, nota };
      salvar("tentativas", a); salvar("jogadores", j); salvar("taticas", p); this.res.push({ p, ok, ms }); this.feitas.add(p.id); $("#sBarra").style.width = 100 * this.feitas.size / this.total + "%";
    }
    if (!ok) this.fila.push(p);
    this.diz(ok ? "bom" : resolveu ? "quase" : "ruim", ok ? "<b>" + (outro ? "Também serve!" : "Certo de primeira!") + "</b>" + (outro ? " A solução guardada começava com " + esc(pt(p.sans[this.i])) + "." : "")
      : resolveu ? "<b>Resolvida com ajuda.</b> Ela volta no fim deste treino." : "<b>A solução está abaixo.</b> Esta tática volta no fim deste treino.");
    $("#sBot").hidden = true; $("#sProx").hidden = false; $("#sProx").textContent = this.fila.length ? "Próxima" : "Ver resultado"; $("#sProx").focus({ preventScroll: true });
    this.explica(delta, ms, ok); if (resolveu && !outro) this.mostra(p.n, true); else if (!resolveu) this.mostra(0);
  },
  explica(delta, ms, ok) {
    const p = this.p, j = D.jogos.find(x => x.id === p.jogo) || {}, nick = esc(this.jogador().nome), T = TEMAS[p.tema];
    const chips = p.temas.map(t => "<span class='chip'>" + esc(nomeTema(t)) + "</span>").concat((p.extras || []).map(t => "<span class='chip leve'>" + EXTRAS[t] + "</span>")).join("");
    const lance = num(0, p.ply) + esc(pt(p.jogado)), opp = esc(j.opp || "o adversário");
    const hist = p.origem === "achada" ? nick + " encontrou este golpe na partida, com " + lance + "." : p.origem === "perdida" ? "Na partida, " + nick + " jogou " + lance + " e deixou passar." :
      "Aqui quem jogava era " + opp + (p.punida ? ", que encontrou o golpe." : ", que jogou " + lance + " e deixou passar.") + " O lance anterior de " + nick + " permitiu a tática.";
    const data = j.t ? new Date(j.t).toLocaleDateString("pt-BR") : "";
    $("#sRes").innerHTML = "<div class='linha' role='group' aria-label='Lances da solução'><button type='button' data-p='-1' aria-label='Voltar um lance'>‹</button>" +
      p.sans.map((s, i) => "<button type='button' data-i='" + (i + 1) + "'" + (i >= p.n ? " class='depois'" : "") + ">" + (i === 0 || (p.ply + i) % 2 === 0 ? num(i, p.ply) : "") + esc(pt(s)) + "</button>").join("") + "<button type='button' data-p='1' aria-label='Avançar um lance'>›</button></div>" +
      "<div class='chips'>" + chips + "</div><p><b>" + T.nome + ".</b> " + T.exp + "</p><p class='mut'>" + hist + " Partida contra " + opp + (data ? ", " + data : "") + (j.url ? ". <a href='" + esc(j.url) + "' target='_blank' rel='noopener'>Abrir a partida</a>" : "") + "</p>" +
      "<p class='mut'>" + tempo(ms) + (delta != null ? " · nota de táticas " + this.jogador().nota + " (" + (delta >= 0 ? "+" : "−") + Math.abs(delta) + ")" : this.rep ? "" : " · revisão") +
      (ok ? " · volta em " + (CAIXAS[p.cx - 1] === 1 ? "1 dia" : CAIXAS[p.cx - 1] + " dias") : "") + "</p><button type='button' class='link' id='sOcultar'>Não mostrar mais esta tática</button>";
    $("#sOcultar").onclick = e => { p.oculta = 1; salvar("taticas", p); this.fila = this.fila.filter(x => x.id !== p.id); e.target.textContent = "Ok, ela saiu do treino."; e.target.disabled = true; $("#sProx").textContent = this.fila.length ? "Próxima" : "Ver resultado"; };
  },
  mostra(i, mudo) {
    const p = this.p; if (i < 0 || i > p.linha.length) return; this.li = i; const c = new Chess(p.fen); let u = null;
    for (let k = 0; k < i; k++) { u = p.linha[k]; c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); }
    this.tab.por(c.fen(), { marca: u && [u.slice(0, 2), u.slice(2, 4)], seta: i ? null : p.linha[0] }); this.tab.livre = false;
    $("#sRes").querySelectorAll(".linha button").forEach(b => { if (b.dataset.i) b.classList.toggle("at", +b.dataset.i === i); else b.disabled = b.dataset.p === "1" ? i >= p.linha.length : i <= 0; });
    if (!mudo) $("#fala").textContent = i ? pt(p.sans[i - 1]) : "Posição inicial da tática";
  },
  placar() {
    this.p = null; clearInterval(this.rel); $("#sJogo").hidden = true; $("#sFim").hidden = false; $("#sCont").textContent = ""; $("#sBarra").style.width = "100%"; $("#sTit").textContent = "Resultado";
    const ok = this.res.filter(r => r.ok).length, n = this.res.length, err = {}; this.res.filter(r => !r.ok).forEach(r => err[r.p.tema] = (err[r.p.tema] || 0) + 1);
    const pior = Object.entries(err).sort((a, b) => b[1] - a[1])[0], ms = this.res.reduce((s, r) => s + r.ms, 0);
    $("#sFim").innerHTML = n ? "<p class='hero'>" + ok + " de " + n + "</p><p>resolvidas de primeira, em " + tempo(ms) + ".</p>" + (pior ? "<p class='mut'>O tema que mais pesou foi <b>" + nomeTema(pior[0]) + "</b>. As que precisaram de ajuda voltam amanhã.</p>" : "<p class='mut'>Nenhum erro neste treino.</p>") + "<button class='btn' type='button' id='sOk'>Concluir</button>"
      : "<p>Nenhuma tática feita neste treino.</p><button class='btn' type='button' id='sOk'>Voltar</button>";
    $("#sOk").onclick = () => this.sair(); $("#sOk").focus();
  },
  ligar() {
    $("#sDica").onclick = () => this.dica(); $("#sVer").onclick = () => this.desiste(); $("#sProx").onclick = () => this.proxima(); $("#sSair").onclick = () => this.sair();
    $("#sRes").addEventListener("click", e => { const b = e.target.closest(".linha button"); if (b) this.mostra(b.dataset.i ? +b.dataset.i : this.li + +b.dataset.p); });
    addEventListener("keydown", e => { if (!this.ativa || !this.fim || !this.p || e.target.id === "tab" || e.target.closest("dialog")) return; if (e.key === "ArrowLeft") this.mostra(this.li - 1); if (e.key === "ArrowRight") this.mostra(this.li + 1); });
  }
};
