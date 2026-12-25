/* ============================================================
   Análise de adversários (ou do próprio jogo)
   - baixa até 100 partidas de um jogador (Chess.com ou Lichess)
   - repertório: aberturas e variantes com cada cor, em árvore
   - como enfrentar: linhas em que o jogador pontua mal, respostas que
     funcionaram contra ele e lances do repertório que a Stockfish desaprova
   - pontos fortes e fracos: aberturas, táticas, estratégia (meio-jogo),
     finais e tempo (estatísticas + análise da Stockfish das partidas)
   - também aceita partidas de arquivo PGN (importar.js chama scoutGames)
   - texto opcional da IA gratuita (a mesma configurada no app)
   Usa as funções do app principal (index.html): Chess, Engine, AI, loadGame,
   phases, reasonFor, winFor, staticBoard, pt, moveLabel, lineText...
   ============================================================ */
(function () {
"use strict";
if (!window.ChessJS || typeof Engine === "undefined" || typeof loadGame !== "function") return;
const Ch = window.ChessJS.Chess;
const q = s => document.querySelector(s);
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ST = {
  get(k, d) { try { const v = localStorage.getItem("xs-sc-" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) {
    const s = JSON.stringify(v);
    try { localStorage.setItem("xs-sc-" + k, s); return true; }
    catch (e) { // sem espaço: apaga avaliações antigas desta tela e tenta de novo
      Object.keys(localStorage).filter(x => /^xs-sc-ev:/.test(x)).forEach(x => localStorage.removeItem(x));
      try { localStorage.setItem("xs-sc-" + k, s); return true; } catch (e2) { return false; }
    }
  }
};
const pct = x => Math.round(100 * x) + "%";
const sc = o => o && o.n ? o.pts / o.n : 0;
const plural = (n, a, b) => n + " " + (n === 1 ? a : b);
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const SPEED = { all: "Todos os ritmos", bullet: "Bullet", blitz: "Blitz", rapid: "Rápida", classical: "Clássica", daily: "Diária" };
const SPEED_PT = { bullet: "bullet", blitz: "blitz", rapid: "rápida", classical: "clássica", daily: "diária" };
const MAXP = 16;          // árvore de aberturas: até o 8º lance
const SC = {
  mode: ST.get("mode", "opp"), site: ST.get("site", (typeof S !== "undefined" && S.site) || "chesscom"),
  user: "", games: [], parsed: [], B: null, D: null, tok: 0, busy: false, ai: null
};
const isMe = () => SC.mode === "me";
const siteName = () => SC.src === "pgn" ? "arquivo PGN" : SC.site === "chesscom" ? "Chess.com" : "Lichess";
/* textos que mudam conforme quem está sendo analisado */
const W = {
  who: () => isMe() ? "você" : "o adversário",
  Who: () => isMe() ? "Você" : "O adversário",
  plays: () => isMe() ? "você joga" : "ele joga",
  his: () => isMe() ? "seu" : "dele",
  hisF: () => isMe() ? "sua" : "dela"
};

/* ---------------- estilos ---------------- */
const css = document.createElement("style");
css.textContent = `
#scBtn{font-weight:600}
@media (max-width:600px){#scBtn{padding:6px 10px}#scBtn .long{display:none}}
#scout{position:fixed;inset:0;z-index:30;background:var(--bg);overflow:auto;-webkit-overflow-scrolling:touch}
#scout[hidden]{display:none}
body.scouting{overflow:hidden}
body.scouting>header,body.scouting>main,body.scouting>footer,body.scouting>#peek{visibility:hidden}
.sc-top{position:sticky;top:0;z-index:2;background:var(--panel2);border-bottom:1px solid var(--line)}
.sc-top .in{max-width:1200px;margin:0 auto;padding:8px 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sc-top h1{font-size:18px;margin:0 8px 0 0;flex:1;min-width:160px}
.sc-wrap{max-width:1200px;margin:0 auto;padding:14px 16px 60px}
.sc-form{background:var(--panel);border-radius:var(--radius);padding:14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sc-form .grow{flex:1 1 160px;min-width:0}
.sc-form .full{flex-basis:100%}
#scMsg{color:var(--muted);font-size:14px}
.sc-nav{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 4px}
.sc-nav button{font:inherit;font-weight:700;font-size:14px;color:var(--muted);background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:6px 14px;cursor:pointer}
.sc-nav button[aria-selected=true]{color:#fff;background:#45423d;border-color:var(--green)}
.sc-sec{background:var(--panel);border-radius:var(--radius);padding:14px 16px;margin-top:12px}
.sc-sec h2{font-size:18px;margin:0 0 10px}
.sc-sec h3{font-size:15px;margin:16px 0 6px;color:#cfe8b3}
.sc-sec p{margin:6px 0}
.sc-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.sc-card{background:var(--panel2);border-radius:8px;padding:10px 12px}
.sc-card .k{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.03em}
.sc-card .v{font-size:22px;font-weight:700}
.sc-card .s{font-size:13px;color:var(--muted)}
.wdl{display:flex;height:8px;border-radius:4px;overflow:hidden;background:#45423d;min-width:60px}
.wdl i{display:block;height:100%}
.wdl .w{background:#e8e6e3}.wdl .d{background:#8d8a85}.wdl .l{background:#2b2926}
table.sc-t{width:100%;border-collapse:collapse;font-size:14px}
table.sc-t th,table.sc-t td{text-align:left;padding:6px 6px;border-bottom:1px solid var(--line);vertical-align:middle}
table.sc-t th{color:var(--muted);font-weight:600;font-size:12px}
table.sc-t td.n{text-align:right;white-space:nowrap}
.sc-tree{font-size:14px}
.sc-tree details{margin-left:14px;border-left:1px dashed #4a4741;padding-left:8px}
.sc-tree>details{margin-left:0;border-left:0;padding-left:0}
.sc-tree summary{cursor:pointer;padding:3px 0;list-style-position:outside}
.sc-tree .leaf{margin-left:14px;padding:3px 0 3px 22px;border-left:1px dashed #4a4741}
.sc-row{display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap}
.sc-mv{font:inherit;font-weight:700;color:#fff;background:#3b3935;border:0;border-radius:5px;padding:2px 8px;cursor:pointer}
.sc-mv:hover{background:#524e48}
.sc-mv.me{color:#cfe8b3}
.sc-st{color:var(--muted);font-size:13px}
.sc-good{color:#9fd16b}.sc-bad{color:#ff8a7a}
.sc-rec{background:var(--panel2);border-radius:8px;padding:10px 12px;margin:8px 0;border-left:4px solid var(--green)}
.sc-rec.warn{border-left-color:var(--c-mistake)}
.sc-rec.info{border-left-color:var(--c-great)}
.sc-rec b.t{display:block;margin-bottom:2px}
.sc-line{font-family:inherit;color:#cfe8b3;cursor:pointer;text-decoration:underline dotted;background:none;border:0;padding:0;font:inherit;font-weight:600;text-align:left}
.sc-areas{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}
.sc-area{background:var(--panel2);border-radius:8px;padding:12px}
.sc-area h3{margin:0 0 4px;display:flex;justify-content:space-between;gap:8px;align-items:center;color:var(--ink)}
.sc-tag{font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap}
.sc-tag.forte{background:#3c5a22;color:#d9f2bf}.sc-tag.fraco{background:#6b2a22;color:#ffd6cf}.sc-tag.media{background:#45423d;color:#ddd}.sc-tag.na{background:#33312d;color:#aaa}
.sc-area ul{margin:6px 0 0;padding-left:18px;font-size:14px}
.sc-meter{height:6px;border-radius:3px;background:#45423d;overflow:hidden;margin:6px 0}
.sc-meter i{display:block;height:100%;background:var(--green)}
.sc-prog{height:6px;background:#45423d;border-radius:3px;overflow:hidden;flex-basis:100%}
.sc-prog i{display:block;height:100%;width:0;background:var(--green);transition:width .2s}
.sc-glist{list-style:none;margin:0;padding:0}
.sc-glist li button{width:100%;display:flex;gap:10px;align-items:center;text-align:left;font:inherit;color:var(--ink);background:none;border:0;border-bottom:1px solid var(--line);padding:8px 4px;cursor:pointer}
.sc-glist li button:hover{background:#2f2d2a}
.sc-glist .res{width:24px;height:24px;border-radius:5px;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;flex:none}
.sc-glist .res.v{background:var(--green);color:#16210d}.sc-glist .res.d{background:#c9483a;color:#fff}.sc-glist .res.e{background:#8d8a85;color:#111}
.sc-glist .r{margin-left:auto;text-align:right;font-size:12px;color:var(--muted);white-space:nowrap}
.sc-ai{line-height:1.6}
.sc-ai h3{margin-top:14px}
.sc-ai ul{padding-left:20px}
#scPv{position:fixed;right:12px;bottom:12px;z-index:35;background:var(--panel2);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.6);padding:10px;width:min(300px,78vw)}
#scPv[hidden]{display:none}
#scPv .board{width:100%;height:auto;aspect-ratio:1;box-shadow:none}
#scPv .co{font-size:8px}
#scPv .cap{font-size:13px;margin:6px 2px 0;line-height:1.4}
#scPv .x{position:absolute;top:-12px;right:-8px;width:30px;height:30px;border-radius:50%;padding:0;justify-content:center}
.sc-empty{color:var(--muted);text-align:center;padding:24px 10px}
@media (max-width:600px){.sc-top .in{padding:6px 8px}.sc-wrap{padding:8px 8px 60px}.sc-sec{padding:12px}#scPv{left:8px;right:8px;width:auto;display:flex;gap:10px;align-items:flex-start}#scPv[hidden]{display:none}#scPv .bd{flex:none;width:min(52vw,38vh)}#scPv .cap{flex:1}}
@media print{#scout,#scPv{display:none!important}}
`;
document.head.appendChild(css);

/* ---------------- tela ---------------- */
const view = document.createElement("section");
view.id = "scout"; view.hidden = true; view.setAttribute("aria-label", "Análise de adversários");
view.innerHTML = `
<div class="sc-top"><div class="in">
  <button class="iconbtn" id="scBack" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z"/></svg> Voltar</button>
  <h1>Análise de adversários</h1>
</div></div>
<div class="sc-wrap">
  <div class="sc-form" role="group" aria-label="Escolher jogador">
    <div class="seg" role="radiogroup" aria-label="Quem analisar">
      <label><input type="radio" name="scMode" value="opp"><span>Adversário</span></label>
      <label><input type="radio" name="scMode" value="me"><span>Meu jogo</span></label>
    </div>
    <div class="seg" role="radiogroup" aria-label="Site">
      <label><input type="radio" name="scSite" value="chesscom"><span>Chess.com</span></label>
      <label><input type="radio" name="scSite" value="lichess"><span>Lichess</span></label>
    </div>
    <label class="sr" for="scUser">Nome de usuário</label>
    <input type="text" id="scUser" class="grow" placeholder="Usuário do adversário" autocomplete="off" autocapitalize="off" spellcheck="false">
    <label class="sr" for="scQty">Quantidade de partidas</label>
    <select id="scQty"><option value="25">25 partidas</option><option value="50">50 partidas</option><option value="100" selected>100 partidas</option></select>
    <label class="sr" for="scSpeed">Ritmo</label>
    <select id="scSpeed">${Object.keys(SPEED).map(k => `<option value="${k}">${SPEED[k]}</option>`).join("")}</select>
    <button class="btn" id="scGo" type="button">Analisar</button>
    <span id="scMsg" class="full" role="status" aria-live="polite"></span>
  </div>
  <div id="scOut"><div class="sc-empty">Digite o usuário de um adversário (ou o seu, em <b>Meu jogo</b>) e clique em <b>Analisar</b>, ou use um <b>Arquivo PGN</b>. O app baixa as partidas e monta o repertório de aberturas, como enfrentá-lo e os pontos fortes e fracos.</div></div>
</div>`;
document.body.appendChild(view);
const pv = document.createElement("div");
pv.id = "scPv"; pv.hidden = true; pv.setAttribute("role", "dialog"); pv.setAttribute("aria-label", "Posição");
document.body.appendChild(pv);

function addHeaderButton() {
  if (q("#scBtn")) return;
  const ai = q("#aiBtn"); if (!ai) return;
  const b = document.createElement("button");
  b.id = "scBtn"; b.type = "button"; b.className = "iconbtn";
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/></svg><span class="long">Adversários</span>';
  b.setAttribute("aria-label", "Análise de adversários");
  ai.parentNode.insertBefore(b, ai);
  b.addEventListener("click", openScout);
}
addHeaderButton();

function openScout() {
  view.hidden = false; document.body.classList.add("scouting");
  syncForm();
  if (!SC.B) restoreLast();
  q("#scUser").focus({ preventScroll: true });
}
function closeScout() { view.hidden = true; pv.hidden = true; document.body.classList.remove("scouting"); const b = q("#scBtn"); if (b) b.focus(); }
function syncForm() {
  document.querySelectorAll("input[name=scMode]").forEach(r => r.checked = r.value === SC.mode);
  document.querySelectorAll("input[name=scSite]").forEach(r => r.checked = r.value === SC.site);
  q("#scUser").placeholder = isMe() ? "Seu usuário" : "Usuário do adversário";
  if (isMe() && !q("#scUser").value) q("#scUser").value = (typeof LS !== "undefined" && LS.get("user", "")) || "";
  q("#scSpeed").value = ST.get("speed", "all"); q("#scQty").value = String(ST.get("qty", 100));
}

/* ---------------- download ---------------- */
function mkMeta(src, user) {
  const h = parseHeaders(src.pgn), u = user.toLowerCase();
  const color = (h.White || "").toLowerCase() === u ? "w" : (h.Black || "").toLowerCase() === u ? "b" : null;
  if (!color) return null;
  const r = h.Result || "*";
  const out = r === "1/2-1/2" ? "e" : r === "*" ? "?" : ((r === "1-0") === (color === "w") ? "v" : "d");
  return { id: src.id, url: src.url, pgn: src.pgn, white: h.White || "?", black: h.Black || "?",
    wElo: h.WhiteElo || "", bElo: h.BlackElo || "", result: r, out, color,
    date: (h.UTCDate || h.Date || "").replace(/\./g, "-"), t: src.t || 0, opening: openingFromHeaders(h),
    speed: speedOf(h.TimeControl), term: termPt(h), tc: h.TimeControl || "" };
}
async function fetchCC(user, n, speed, msg) {
  let arch;
  try { arch = await getJSON("https://api.chess.com/pub/player/" + encodeURIComponent(user.toLowerCase()) + "/games/archives"); }
  catch (e) { if (e.status === 404) throw new Error("Usuário não encontrado no Chess.com."); throw e; }
  const list = arch.archives || [], out = [];
  for (let i = list.length - 1, k = 0; i >= 0 && out.length < n && k < 72; i--, k++) {
    msg("Baixando " + list[i].slice(-7) + "… (" + out.length + " de " + n + ")");
    const j = await getJSON(list[i]);
    const gs = (j.games || []).filter(g => g.rules === "chess" && g.pgn &&
      (speed === "all" || speedOf(g.time_control) === SPEED_PT[speed])).sort((a, b) => b.end_time - a.end_time);
    for (const g of gs) {
      if (out.length >= n) break;
      out.push({ pgn: g.pgn, url: g.url, id: "cc:" + String(g.url).split("/").pop(), t: g.end_time * 1000 });
    }
  }
  return out;
}
async function fetchLI(user, n, speed) {
  const perf = speed === "all" ? "ultraBullet,bullet,blitz,rapid,classical,correspondence" : speed === "daily" ? "correspondence" : speed;
  const r = await fetch("https://lichess.org/api/games/user/" + encodeURIComponent(user) + "?max=" + n +
    "&pgnInJson=true&opening=true&clocks=true&evals=false&perfType=" + perf, { headers: { Accept: "application/x-ndjson" } });
  if (r.status === 404) throw new Error("Usuário não encontrado no Lichess.");
  if (r.status === 429) throw new Error("O Lichess pediu para esperar um minuto antes de baixar de novo.");
  if (!r.ok) throw new Error("HTTP " + r.status);
  const txt = await r.text();
  return txt.split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(g => g.variant === "standard" || !g.variant).map(g => ({
    pgn: g.pgn, url: "https://lichess.org/" + g.id, id: "li:" + g.id, t: g.lastMoveAt || g.createdAt }));
}
const tick = () => new Promise(r => setTimeout(r, 0));
async function run() {
  const user = q("#scUser").value.trim();
  const msg = t => q("#scMsg").textContent = t;
  if (!user) { msg("Digite o nome de usuário."); q("#scUser").focus(); return; }
  if (SC.busy) { msg("Espere a análise da Stockfish terminar (ou clique em Parar)."); return; }
  const n = +q("#scQty").value, speed = q("#scSpeed").value;
  ST.set("qty", n); ST.set("speed", speed); ST.set("mode", SC.mode); ST.set("site", SC.site);
  SC.busy = true; SC.tok++; q("#scGo").disabled = true;
  try {
    msg("Baixando partidas…");
    const raw = SC.site === "chesscom" ? await fetchCC(user, n, speed, msg) : await fetchLI(user, n, speed);
    const metas = raw.map(s => mkMeta(s, user)).filter(Boolean).sort((a, b) => b.t - a.t);
    if (!metas.length) { msg("Nenhuma partida encontrada" + (speed !== "all" ? " nesse ritmo." : ".")); return; }
    SC.user = user; SC.src = null; SC.games = metas; SC.D = null; SC.ai = null;
    if (!await parseAll(msg)) return;
    ST.set("last", { user, site: SC.site, mode: SC.mode, speed, at: Date.now(), games: metas });
    msg(plural(metas.length, "partida baixada", "partidas baixadas") + ".");
    SC.busy = false;
    render();
  } catch (e) {
    msg("Não consegui baixar: " + (e.message || e));
  } finally { SC.busy = false; q("#scGo").disabled = false; }
}
/* partidas vindas de um arquivo PGN (importar.js) */
window.scoutGames = async function (metas, name, mode, note) {
  if (SC.busy) stopDeep();
  SC.tok++; SC.user = name; SC.src = "pgn"; SC.mode = mode; SC.games = metas; SC.D = null; SC.ai = null; SC.B = null;
  ST.set("mode", mode);
  view.hidden = false; document.body.classList.add("scouting");
  q("#scUser").value = ""; syncForm();
  const msg = t => q("#scMsg").textContent = t;
  q("#scOut").innerHTML = "";
  if (!await parseAll(msg)) return;
  ST.set("last", { user: name, site: SC.site, src: SC.src, mode, speed: "all", at: Date.now(), games: metas });
  SC.D = ST.get("deep:" + key(), null); SC.ai = ST.get("ai:" + key(), null);
  render(); msg(note);
};
async function parseAll(msg) {
  const games = SC.games, parsed = [];
  for (let i = 0; i < games.length; i++) {
    if (i % 10 === 0) { msg && msg("Lendo partidas… " + i + " de " + games.length); await tick(); if (SC.games !== games) return false; }
    let g = null; try { g = loadGame(games[i]); g.ph = phases(g); } catch (e) { g = null; }
    parsed.push(g);
  }
  SC.parsed = parsed; SC.B = basics();
  return true;     // false: trocaram de jogador no meio da leitura
}
function restoreLast() {
  const sv = ST.get("last", null);
  if (!sv || !sv.games || !sv.games.length) return;
  SC.user = sv.user; SC.site = sv.site; SC.src = sv.src; SC.mode = sv.mode || SC.mode; SC.games = sv.games;
  const un = sv.src === "pgn" ? "" : sv.user;   // nome do PGN não é usuário de site
  q("#scUser").value = un; syncForm(); q("#scUser").value = un;
  parseAll().then(ok => {
    if (!ok) return;
    const d = ST.get("deep:" + key(), null); if (d) SC.D = d;
    SC.ai = ST.get("ai:" + key(), null);
    render();
    q("#scMsg").textContent = "Análise salva de " + new Date(sv.at).toLocaleDateString("pt-BR") + (sv.src === "pgn" ? ", de arquivo PGN." : ". Clique em Analisar para atualizar.");
  });
}
const key = () => (SC.src || SC.site) + ":" + SC.user.toLowerCase() + ":" + SC.games.length + ":" + (SC.games[0] && SC.games[0].id);

/* ---------------- estatísticas sem engine ---------------- */
function family(name) {
  if (!name) return "Sem nome";
  let s = name.split(":")[0].split(",")[0].trim();
  const m = s.match(/^(.*?\b(Defense|Defence|Opening|Game|Gambit|Attack|System|Variation))\b/i);
  if (m) s = m[1];
  return s;
}
function add(o, out) { o.n++; if (out === "v") { o.w++; o.pts++; } else if (out === "e") { o.d++; o.pts += .5; } else if (out === "d") o.l++; }
const blank = () => ({ n: 0, w: 0, d: 0, l: 0, pts: 0 });
function clockSec(s) { if (!s) return null; return s.split(":").map(Number).reduce((a, b) => a * 60 + b, 0); }
function baseTime(tc) { if (!tc || tc.indexOf("/") >= 0) return null; return +tc.split("+")[0] || null; }
function basics() {
  const B = { all: blank(), col: { w: blank(), b: blank() }, speed: {}, fam: { w: {}, b: {} }, tree: { w: node(null, 0, START), b: node(null, 0, START) },
    vsHi: blank(), vsLo: blank(), lost: {}, won: {}, end: blank(), noEnd: blank(), short: 0, plies: 0,
    time: { known: 0, lossT: 0, winT: 0, low: 0, withClk: 0 }, elo: null, eloFirst: null, oppElo: [] };
  SC.games.forEach((m, i) => {
    const g = SC.parsed[i]; if (!g || m.out === "?") return;
    add(B.all, m.out); add(B.col[m.color], m.out);
    const sp = m.speed || "não informado"; add(B.speed[sp] = B.speed[sp] || blank(), m.out);
    const f = family(m.opening); add(B.fam[m.color][f] = B.fam[m.color][f] || Object.assign(blank(), { name: f, full: {} }), m.out);
    B.fam[m.color][f].full[m.opening] = (B.fam[m.color][f].full[m.opening] || 0) + 1;
    const my = +(m.color === "w" ? m.wElo : m.bElo) || 0, op = +(m.color === "w" ? m.bElo : m.wElo) || 0;
    if (my && B.elo == null) B.elo = my;
    if (my) B.eloFirst = my;
    if (op) { B.oppElo.push(op); if (my) add(op > my + 50 ? B.vsHi : op < my - 50 ? B.vsLo : (B.vsEq = B.vsEq || blank()), m.out); }
    const t = (m.term || "").replace(/^por /, "") || "outro";
    if (m.term) B.time.known++;
    if (m.out === "d") B.lost[t] = (B.lost[t] || 0) + 1;
    if (m.out === "v") B.won[t] = (B.won[t] || 0) + 1;
    if (m.out === "d" && /tempo/.test(t)) B.time.lossT++;
    if (m.out === "v" && /tempo/.test(t)) B.time.winT++;
    if (m.out === "d" && g.plies.length <= 50) B.short++;
    B.plies += g.plies.length;
    add(g.ph.endStart != null ? B.end : B.noEnd, m.out);
    // relógio: chegou a menos de 10% do tempo inicial (ou 15 s)?
    const base = baseTime(m.tc);
    if (g.clocks && base) {
      B.time.withClk++;
      const lim = Math.max(10, Math.min(base * .1, 60));
      if (g.clocks.some((c, k) => g.plies[k].color === m.color && clockSec(c) <= lim)) B.time.low++;
    }
    // árvore
    let nd = B.tree[m.color]; add(nd, m.out); nd.games.push(i);
    for (let k = 0; k < Math.min(MAXP, g.plies.length); k++) {
      const p = g.plies[k];
      let ch = nd.kids[p.san];
      if (!ch) ch = nd.kids[p.san] = node(p.san, k + 1, g.fens[k + 1], p.from + p.to);
      add(ch, m.out); ch.games.push(i); nd = ch;
    }
  });
  ["w", "b"].forEach(c => B.fam[c] = Object.values(B.fam[c]).sort((a, b) => b.n - a.n));
  return B;
}
function node(san, ply, fen, uci) { return Object.assign(blank(), { san, ply, fen, uci, kids: {}, games: [] }); }
const kidsOf = nd => Object.values(nd.kids).sort((a, b) => b.n - a.n || b.pts - a.pts);
/* lance da árvore feito pelo jogador analisado? */
const byP = (nd, c) => (nd.ply % 2 === 1) === (c === "w");
function pathTo(root, target) {
  const out = [];
  (function walk(nd, acc) { if (nd === target) { out.push(...acc); return true; } return kidsOf(nd).some(k => walk(k, acc.concat(k))); })(root, []);
  return out;
}
function lineOf(path) { return path.length ? lineText(path[0].ply, path.map(p => p.san)) : ""; }
/* linhas principais: segue o filho mais jogado enquanto houver pelo menos 2 partidas */
function mainLines(root, c, max) {
  const res = [];
  kidsOf(root).slice(0, max || 4).forEach(first => {
    const path = [first]; let nd = first;
    while (true) { const k = kidsOf(nd)[0]; if (!k || k.n < 2 || k.ply > 14) break; path.push(k); nd = k; }
    res.push({ path, nd, first });
  });
  return res;
}
/* todos os nós com pelo menos `min` partidas */
function allNodes(root, min) {
  const out = [];
  (function walk(nd, path) { kidsOf(nd).forEach(k => { if (k.n >= min) { const p = path.concat(k); out.push({ nd: k, path: p, parent: nd }); walk(k, p); } }); })(root, []);
  return out;
}

/* ---------------- Stockfish (outra instância, não atrapalha a análise da partida aberta) ---------------- */
const ENG = Object.assign(Object.create(Engine), { w: null, name: "", onLine: null });
const evalCache = {};
async function evalFen(fen, depth, ms) {
  const k = fen.split(" ").slice(0, 4).join(" ") + "|" + depth;
  if (evalCache[k]) return evalCache[k];
  const t = terminalEval(fen); if (t) return t;
  const r = await ENG.search(fen, depth, ms);
  return evalCache[k] = r;
}
function moveLoss(before, after, color) { return Math.max(0, winFor(before, color) - winFor(after, color)); }
const accOf = drop => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669));

async function deep() {
  if (SC.busy || !SC.B) return;
  const nG = +(q("#scDeepN") ? q("#scDeepN").value : 20);
  const tok = ++SC.tok; SC.busy = true;
  const msg = t => { const box = q("#scDeepMsg"); if (box && tok === SC.tok) box.textContent = t; };
  const prog = f => { const bar = q("#scDeepBar"); if (bar && tok === SC.tok) bar.style.width = Math.round(100 * f) + "%"; };
  q("#scDeep").disabled = true; q("#scStop").hidden = false;
  try {
    msg("Carregando a Stockfish (na primeira vez demora alguns segundos)…");
    await ENG.load();
    ENG.w.postMessage("setoption name MultiPV value 2");
    const D = { rep: [], best: {}, games: [], at: Date.now() };
    /* 1) repertório: lances frequentes do jogador e posições-chave em que o outro lado joga */
    const todo = [];
    ["w", "b"].forEach(c => {
      allNodes(SC.B.tree[c], 2).forEach(x => { if (x.nd.ply <= 14) todo.push(Object.assign(x, { c })); });
    });
    todo.sort((a, b) => b.nd.n - a.nd.n);
    const mine = todo.filter(x => byP(x.nd, x.c)).slice(0, 30);
    const theirs = todo.filter(x => !byP(x.nd, x.c) && x.nd.n >= 3).slice(0, 14);
    const jobs = mine.length + theirs.length;
    let done = 0;
    for (const x of mine) {
      if (tok !== SC.tok) return;
      msg("Checando o repertório com a Stockfish: posição " + (++done) + " de " + jobs);
      prog(done / jobs * .25);
      const before = await evalFen(x.parent.fen, 14, 3000), after = await evalFen(x.nd.fen, 14, 3000);
      const loss = moveLoss(before, after, x.c);
      const bestUci = before.pv && before.pv[0];
      if (loss >= 6 && bestUci && bestUci.slice(0, 4) !== x.nd.uci) {
        D.rep.push({ c: x.c, path: x.path.map(p => p.san), ply: x.nd.ply, n: x.nd.n, loss, best: uciToSan(x.parent.fen, bestUci), bestUci,
          wb: winFor(before, x.c), wa: winFor(after, x.c), pts: x.nd.pts, fen: x.parent.fen });
      }
    }
    for (const x of theirs) {
      if (tok !== SC.tok) return;
      msg("Procurando as melhores respostas: posição " + (++done) + " de " + jobs);
      prog(done / jobs * .25);
      const e = await evalFen(x.nd.fen, 16, 4000);
      if (e.pv && e.pv[0]) {
        const L = pvToLine(x.nd.fen, e.pv, 5);
        D.best[x.path.map(p => p.san).join(" ")] = { san: L.sans[0], uci: e.pv[0], line: lineText(x.nd.ply + 1, L.sans), e: { c: e.c, m: e.m }, c: x.c };
      }
    }
    /* 2) partidas: cada posição em profundidade 10 */
    const idx = SC.games.map((m, i) => i).filter(i => SC.parsed[i] && SC.games[i].out !== "?").slice(0, nG);
    for (let gi = 0; gi < idx.length; gi++) {
      if (tok !== SC.tok) return;
      const i = idx[gi], m = SC.games[i], g = SC.parsed[i];
      const N = Math.min(g.fens.length, 161);
      let ev = cachedEv(m, g);
      if (!ev) {
        ev = [];
        ENG.w.postMessage("ucinewgame");
        for (let k = 0; k < N; k++) {
          if (tok !== SC.tok) return;
          if (k % 4 === 0) { msg("Analisando a partida " + (gi + 1) + " de " + idx.length + " (lance " + Math.ceil(k / 2) + ")…"); prog(.25 + .75 * (gi + k / N) / idx.length); }
          const r = terminalEval(g.fens[k]) || await ENG.search(g.fens[k], 10, 1500);
          ev.push({ c: r.c, m: r.m, pv: (r.pv || []).slice(0, 1) });
        }
        ST.set("ev:" + m.id, { n: N, ev });
      }
      D.games.push(gameStats(i, ev));
    }
    prog(1);
    SC.D = D;
    ST.set("deep:" + key(), D);
    render(true);
    msg("Pronto: repertório checado e " + plural(D.games.length, "partida analisada", "partidas analisadas") + " com a " + ENG.name + ". Veja Como enfrentar e Fortes e fracos.");
  } catch (e) {
    msg("Erro na análise: " + (e.message || e));
  } finally {
    if (tok === SC.tok) { SC.busy = false; const b = q("#scDeep"); if (b) b.disabled = false; const s = q("#scStop"); if (s) s.hidden = true; }
  }
}
function stopDeep() {
  SC.tok++; SC.busy = false;
  try { if (ENG.w) ENG.w.postMessage("stop"); } catch (e) {}
  const d = q("#scDeep"), s = q("#scStop"), m = q("#scDeepMsg");
  if (d) d.disabled = false; if (s) s.hidden = true; if (m) m.textContent = "Análise interrompida.";
}
function cachedEv(m, g) {
  const N = Math.min(g.fens.length, 161);
  const mine = ST.get("ev:" + m.id, null); if (mine && mine.n === N) return mine.ev;
  const main = typeof LS !== "undefined" && LS.get("an:" + m.id, null); // análise feita no analisador principal
  if (main && main.n === g.fens.length) return main.ev.slice(0, N);
  return null;
}

/* estatísticas de uma partida analisada (do ponto de vista do jogador) */
function gameStats(i, ev) {
  const m = SC.games[i], g = SC.parsed[i], c = m.color, ph = g.ph, N = ev.length;
  const base = baseTime(m.tc), lim = base ? Math.max(10, Math.min(base * .1, 60)) : null;
  const r = { i, ph: { abertura: [], "meio-jogo": [], final: [] }, err: [], oppErr: 0, punished: 0, missed: 0, maxW: 0, minW: 100,
    endW: null, openW: null, tp: { n: 0, e: 0 }, nt: { n: 0, e: 0 } };
  let lastOppErr = false;
  for (let k = 1; k < N; k++) {
    const p = g.plies[k - 1]; if (!p) break;
    const drop = moveLoss(ev[k - 1], ev[k], p.color);
    if (p.color !== c) { lastOppErr = drop >= 10; if (lastOppErr) r.oppErr++; continue; }
    const phase = phaseOf(ph, k);
    r.ph[phase].push(drop);
    const cls = drop >= 15 ? "blunder" : drop >= 10 ? "mistake" : drop >= 5 ? "inacc" : null;
    if (lastOppErr) { if (drop < 3) r.punished++; else if (drop >= 5) r.missed++; }
    if (cls === "blunder" || cls === "mistake") {
      let reason; try { reason = reasonFor(g, ev, k); } catch (e) { reason = { type: "posicional" }; }
      r.err.push({ k, drop: Math.round(drop), cls, phase, type: reason.type, text: reason.text });
    }
    const w = winFor(ev[k - 1], c);
    if (k > 10) { r.maxW = Math.max(r.maxW, w); r.minW = Math.min(r.minW, w); }
    if (g.clocks && lim != null) {
      const s = clockSec(g.clocks[k - 1]), bucket = s != null && s <= lim ? r.tp : r.nt;
      bucket.n++; if (drop >= 10) bucket.e++;
    }
  }
  const o = Math.min(ph.openEnd, N - 1); r.openW = winFor(ev[o], c);
  if (ph.endStart != null && ph.endStart < N) r.endW = winFor(ev[ph.endStart], c);
  ["abertura", "meio-jogo", "final"].forEach(x => { const a = r.ph[x]; r.ph[x] = { n: a.length, acc: a.length ? a.reduce((s, d) => s + accOf(d), 0) / a.length : null,
    bl: a.filter(d => d >= 15).length, mi: a.filter(d => d >= 10 && d < 15).length }; });
  return r;
}

/* ---------------- agregação: pontos fortes e fracos ---------------- */
function areas() {
  const B = SC.B, D = SC.D, A = {};
  const scoreAll = sc(B.all);
  /* aberturas */
  const fams = B.fam.w.concat(B.fam.b).filter(f => f.n >= 3);
  const bestF = fams.slice().sort((a, b) => sc(b) - sc(a))[0], worstF = fams.slice().sort((a, b) => sc(a) - sc(b))[0];
  A.aberturas = { ev: [] };
  if (D && D.games.length) {
    const ow = D.games.map(g => g.openW).filter(x => x != null), avg = ow.reduce((s, x) => s + x, 0) / ow.length;
    const accO = avgAcc("abertura");
    A.aberturas.val = avg;
    A.aberturas.ev.push("Sai da abertura com " + Math.round(avg) + "% de chance média de vitória (50% = posição igual).");
    if (accO != null) A.aberturas.ev.push("Precisão na abertura: " + Math.round(accO) + "%.");
    A.aberturas.tag = avg >= 54 ? "forte" : avg <= 46 ? "fraco" : "media";
  }
  if (D && D.rep.length) A.aberturas.ev.push(plural(D.rep.length, "lance do repertório", "lances do repertório") + " que a Stockfish desaprova (veja em Aberturas).");
  if (bestF && bestF.n >= 3) A.aberturas.ev.push("Melhor resultado: " + bestF.name + " (" + pct(sc(bestF)) + " em " + bestF.n + ").");
  if (worstF && worstF !== bestF && sc(worstF) < scoreAll - .08) A.aberturas.ev.push("Pior resultado: " + worstF.name + " (" + pct(sc(worstF)) + " em " + worstF.n + ").");
  if (!A.aberturas.tag) A.aberturas.tag = worstF && sc(worstF) < .35 ? "fraco" : "na";
  /* táticas, estratégia, finais (com engine) */
  if (D && D.games.length) {
    const G = D.games, nG = G.length, errs = [].concat(...G.map(g => g.err));
    const tact = errs.filter(e => /peca-solta|permite-mate|mate-perdido|captura-perdida/.test(e.type));
    const opp = G.reduce((s, g) => s + g.oppErr, 0), pun = G.reduce((s, g) => s + g.punished, 0), mis = G.reduce((s, g) => s + g.missed, 0);
    const tpg = tact.length / nG;
    A.taticas = { val: Math.max(0, 100 - tpg * 45 - (opp ? mis / opp : 0) * 40), ev: [] };
    A.taticas.ev.push(fmt1(tpg) + " erro(s) tático(s) por partida (peça deixada, captura ou mate não visto)." );
    const cnt = t => tact.filter(e => e.type === t).length;
    if (cnt("peca-solta")) A.taticas.ev.push("Deixou peça sem proteção " + plural(cnt("peca-solta"), "vez", "vezes") + ".");
    if (cnt("captura-perdida")) A.taticas.ev.push("Não viu captura de peça " + plural(cnt("captura-perdida"), "vez", "vezes") + ".");
    if (cnt("mate-perdido") + cnt("permite-mate")) A.taticas.ev.push("Mates não vistos ou permitidos: " + (cnt("mate-perdido") + cnt("permite-mate")) + ".");
    if (opp) A.taticas.ev.push("Puniu " + pct(pun / opp) + " dos erros dos adversários.");
    A.taticas.tag = tpg >= 1 || (opp >= 5 && mis / opp >= .45) ? "fraco" : tpg <= .45 && (!opp || mis / opp <= .25) ? "forte" : "media";
    const accM = avgAcc("meio-jogo"), accE = avgAcc("final"), accO = avgAcc("abertura");
    const pos = errs.filter(e => e.type === "posicional" && e.phase === "meio-jogo").length / nG;
    const accs = [accO, accM, accE].filter(x => x != null), mean = accs.reduce((s, x) => s + x, 0) / accs.length;
    A.estrategia = { val: accM, ev: [] };
    if (accM != null) {
      A.estrategia.ev.push("Precisão no meio-jogo: " + Math.round(accM) + "%.");
      A.estrategia.ev.push(fmt1(pos) + " erro(s) posicional(is) por partida no meio-jogo (sem perda imediata de material).");
      A.estrategia.tag = accM < mean - 3 || pos >= .8 ? "fraco" : accM > mean + 3 && pos <= .4 ? "forte" : "media";
    } else A.estrategia.tag = "na";
    const conv = G.filter(g => g.maxW >= 85), convW = conv.filter(g => SC.games[g.i].out === "v").length;
    const def = G.filter(g => g.minW <= 15), defS = def.filter(g => SC.games[g.i].out !== "d").length;
    A.finais = { val: accE, ev: [] };
    if (accE != null) A.finais.ev.push("Precisão nos finais: " + Math.round(accE) + "%.");
    if (conv.length) A.finais.ev.push("Venceu " + convW + " de " + conv.length + " partidas em que esteve claramente ganhando.");
    if (def.length) A.finais.ev.push("Salvou " + defS + " de " + def.length + " partidas em que esteve claramente perdido.");
    A.finais.tag = accE == null ? "na" : (accE < mean - 3 || (conv.length >= 3 && convW / conv.length < .6)) ? "fraco" : (accE > mean + 3 && (!conv.length || convW / conv.length >= .8)) ? "forte" : "media";
    const tp = G.reduce((s, g) => ({ n: s.n + g.tp.n, e: s.e + g.tp.e }), { n: 0, e: 0 }), nt = G.reduce((s, g) => ({ n: s.n + g.nt.n, e: s.e + g.nt.e }), { n: 0, e: 0 });
    A.tempoEng = tp.n >= 10 && nt.n ? { tp: tp.e / tp.n, nt: nt.e / nt.n } : null;
  } else {
    A.taticas = { tag: "na", ev: ["Precisa da análise com a Stockfish (botão abaixo)."] };
    A.estrategia = { tag: "na", ev: ["Precisa da análise com a Stockfish (botão abaixo)."] };
    A.finais = { tag: "na", ev: [] };
    if (B.short) A.taticas.ev.unshift("Perdeu " + plural(B.short, "partida", "partidas") + " em até 25 lances (sinal de erros táticos cedo).");
  }
  /* finais pelos resultados (sem engine) */
  if (B.end.n >= 3) A.finais.ev.push("Partidas que chegaram ao final: " + B.end.n + ", com " + pct(sc(B.end)) + " de aproveitamento (" + pct(scoreAll) + " no geral).");
  if (A.finais.tag === "na" && B.end.n >= 5) A.finais.tag = sc(B.end) < scoreAll - .1 ? "fraco" : sc(B.end) > scoreAll + .1 ? "forte" : "media";
  /* tempo */
  const T = B.time, lossN = B.all.l || 1;
  A.tempo = { ev: [] };
  if (!T.known && !T.withClk) { A.tempo.tag = "na"; A.tempo.ev.push("As partidas não trazem o relógio nem como terminaram."); return A; }
  if (T.known) A.tempo.ev.push("Perdeu " + plural(T.lossT, "partida", "partidas") + " por tempo (" + pct(T.lossT / lossN) + " das derrotas) e ganhou " + T.winT + " por tempo.");
  if (T.withClk) A.tempo.ev.push("Ficou com o relógio quase zerado em " + pct(T.low / T.withClk) + " das partidas.");
  if (A.tempoEng) A.tempo.ev.push("Com pouco tempo erra " + pct(A.tempoEng.tp) + " dos lances, contra " + pct(A.tempoEng.nt) + " com tempo normal.");
  A.tempo.tag = (T.lossT / lossN >= .25 || (T.withClk >= 5 && T.low / T.withClk >= .4) || (A.tempoEng && A.tempoEng.tp > 2 * A.tempoEng.nt + .03)) ? "fraco"
    : (T.lossT / lossN <= .08 && (!T.withClk || T.low / T.withClk <= .15)) ? "forte" : "media";
  return A;
}
function avgAcc(ph) {
  const G = SC.D ? SC.D.games : []; let s = 0, n = 0;
  G.forEach(g => { const x = g.ph[ph]; if (x.acc != null) { s += x.acc * x.n; n += x.n; } });
  return n ? s / n : null;
}
const fmt1 = x => (Math.round(x * 10) / 10).toString().replace(".", ",");

/* ---------------- recomendações ---------------- */
function recs() {
  const B = SC.B, D = SC.D, out = [], A = areas();
  const me = isMe();
  /* contra as brancas dele / com as pretas: o que o lado de lá jogou e funcionou */
  ["w", "b"].forEach(c => {
    const root = B.tree[c]; if (!root.n) return;
    const side = c === "w" ? "brancas" : "pretas", other = c === "w" ? "pretas" : "brancas";
    const head = me ? "Com as " + side : "Quando ele estiver de " + side + " (você de " + other + ")";
    const items = [];
    if (c === "b") {
      // escolha do 1º lance das brancas contra ele
      const firsts = kidsOf(root).filter(k => k.n >= 3);
      if (firsts.length >= 2 && !me) {
        const worst = firsts.slice().sort((a, b) => sc(a) - sc(b))[0];
        items.push({ cls: "", t: "Comece com 1." + pt(worst.san), html: "Contra 1." + E(pt(worst.san)) + " ele fez " + (sc(worst) < .5 ? "só " : "") + pct(sc(worst)) + " em " + worst.n + " partidas (" + firsts.map(f => "1." + E(pt(f.san)) + ": " + pct(sc(f))).join(", ") + ")." + respOf(worst, c) });
      } else if (firsts.length && me) {
        firsts.forEach(f => items.push({ cls: sc(f) < .45 ? "warn" : "info", t: "Contra 1." + pt(f.san), html: "Você fez " + pct(sc(f)) + " em " + f.n + " partidas." + respOf(f, c) }));
      }
    } else {
      const firsts = kidsOf(root).filter(k => k.n >= 2).slice(0, 3);
      firsts.forEach(f => items.push({ cls: "info", t: (me ? "Quando você abre 1." : "Ele abre 1.") + pt(f.san) + " (" + pct(f.n / root.n) + ")", html: respOf(f, c) }));
    }
    // fraquezas e forças no repertório
    const weak = allNodes(root, 3).filter(x => x.nd.ply >= 2 && sc(x.nd) <= .38).sort((a, b) => sc(a.nd) - sc(b.nd) || b.nd.n - a.nd.n);
    const shown = [];
    weak.forEach(x => {
      if (shown.length >= 3 || shown.some(s => x.path.length > s.path.length && x.path.slice(0, s.path.length).every((p, j) => p === s.path[j]))) return;
      shown.push(x);
      const ours = !byP(x.nd, c); // último lance da linha é do lado de quem enfrenta o jogador
      items.push({ cls: me ? "warn" : "", t: me ? (ours ? "Resposta que seus adversários usam bem contra você" : "Linha em que você pontua mal") : (ours ? "Jogue esta linha" : "Linha em que ele se sai mal"),
        html: lineBtn(x.path, c) + " — " + (me ? "você fez " : "ele fez ") + pct(sc(x.nd)) + " em " + x.nd.n + " partidas (" + x.nd.w + "V " + x.nd.d + "E " + x.nd.l + "D)." + bestHere(x.path, c) });
    });
    // lances do repertório que a Stockfish desaprova
    if (D) D.rep.filter(r => r.c === c).sort((a, b) => b.n * b.loss - a.n * a.loss).slice(0, 4).forEach(r => {
      const path = r.path.map((s, j) => ({ san: s, ply: j + 1 })), last = r.path[r.path.length - 1];
      items.push({ cls: me ? "warn" : "", t: me ? "Lance para revisar: " + moveLabel(r.ply, last) : "Ele erra aqui: " + moveLabel(r.ply, last),
        html: lineBtn(path, c, r.fen, r.bestUci) + " — jogado em " + r.n + " partidas; a Stockfish prefere <b>" + E(moveLabel(r.ply, r.best)) + "</b> (o lance custa cerca de " + Math.round(r.loss) + " pontos de chance de vitória" + (r.loss < 10 ? ", uma imprecisão pequena" : "") + ")." +
          (me ? " Estude essa posição." : r.loss < 10 ? " Vale conhecer a ideia, mas não decide sozinho." : " Se ele repetir, a posição já fica melhor para você.") });
    });
    if (items.length) out.push({ head, items });
  });
  /* estilo de jogo */
  const style = [];
  if (A.taticas.tag === "fraco") style.push(me ? { t: "Treine táticas", html: "Seus erros táticos decidem partidas. Faça problemas todos os dias (temas: peça solta, garfo, cravada, mate em 2) e, antes de cada lance, confira: o que meu adversário ameaça?" }
    : { t: "Mantenha a partida complicada", html: "Ele comete erros táticos com frequência. Evite trocas cedo, mantenha peças no tabuleiro e crie ameaças: posições abertas e com peças ativas aumentam a chance de ele errar." });
  if (A.taticas.tag === "forte" && !me) style.push({ t: "Evite brigas táticas abertas", html: "Taticamente ele é sólido e pune os erros. Prefira posições fechadas e manobras lentas, sem dar alvos." });
  if (A.finais.tag === "fraco") style.push(me ? { t: "Estude finais", html: "Você perde rendimento nos finais. Comece por finais de peões (oposição, quadrado), depois finais de torre (Lucena e Philidor)." }
    : { t: "Troque peças e leve ao final", html: "O rendimento dele cai no final. Com posição igual ou levemente melhor, simplifique: troque damas e leve a partida a um final longo." });
  if (A.finais.tag === "forte" && !me) style.push({ t: "Evite finais contra ele", html: "Ele joga bem os finais. Busque decidir no meio-jogo e evite simplificar sem necessidade." });
  if (A.estrategia.tag === "fraco") style.push(me ? { t: "Plano no meio-jogo", html: "Muitos lances seus pioram a posição sem perder material. Antes de jogar, escolha um plano: qual é minha pior peça? que coluna abrir? onde o rei dele está fraco?" }
    : { t: "Jogue posições de manobra", html: "No meio-jogo ele perde precisão sem erros grosseiros: posições estratégicas, com estrutura fixa de peões e planos lentos, favorecem você." });
  if (A.tempo.tag === "fraco") style.push(me ? { t: "Administre o relógio", html: "Você fica sem tempo com frequência. Jogue a abertura mais rápido (é o que você conhece) e guarde tempo para os momentos críticos; prefira ritmos com incremento." }
    : { t: "Use o relógio contra ele", html: "Ele costuma ficar apertado no tempo. Jogue rápido os lances simples e crie posições que exijam cálculo: o erro tende a aparecer no fim do relógio." });
  if (B.vsHi.n >= 4 && B.vsLo.n >= 4) style.push({ t: me ? "Contra rating maior e menor" : "Contra rating maior e menor", html: (me ? "Você fez " : "Ele fez ") + pct(sc(B.vsHi)) + " contra adversários mais fortes e " + pct(sc(B.vsLo)) + " contra mais fracos." });
  if (style.length) out.push({ head: me ? "Como melhorar" : "Estilo de jogo e plano", items: style.map(s => Object.assign({ cls: "info" }, s)) });
  return out;
}
/* o que o outro lado jogou depois de `nd` e como foi para ele */
function respOf(nd, c) {
  const ks = kidsOf(nd).filter(k => k.n >= 1);
  if (!ks.length) return "";
  if (byP(ks[0], c)) { // a resposta é do jogador analisado
    const main = ks.slice(0, 3).map(k => E(moveLabel(k.ply, k.san)) + " (" + k.n + "x, " + pct(sc(k)) + ")").join(", ");
    return " " + (isMe() ? "Você responde " : "Ele responde ") + main + "." + (ks[0].n >= 2 ? " Linha mais comum: " + lineBtn(mainFrom(ks[0], c), c) + "." : "");
  }
  const lst = ks.slice(0, 4).map(k => E(moveLabel(k.ply, k.san)) + " (" + k.n + "x, " + (isMe() ? "você fez " : "ele fez ") + pct(sc(k)) + ")").join(", ");
  return "Respostas que " + (isMe() ? "você" : "ele") + " já enfrentou: " + lst + "." + (ks[0].n >= 2 ? " Linha mais comum: " + lineBtn(mainFrom(ks[0], c), c) + "." : "");
}
function mainFrom(nd, c) {
  const path = pathTo(SC.B.tree[c], nd); let x = nd;
  while (true) { const k = kidsOf(x)[0]; if (!k || k.n < 2 || k.ply > 14) break; path.push(k); x = k; }
  return path;
}
function bestHere(path, c) {
  const D = SC.D; if (!D) return "";
  const b = D.best[path.map(p => p.san).join(" ")];
  return b && byP(path[path.length - 1], c) ? " Melhor continuação segundo a Stockfish: <b>" + E(b.line) + "</b>." : "";
}
/* tabuleiro do ponto de vista de quem usa o app: contra o adversário você joga com a outra cor */
const flipFor = c => (c === "b") === isMe() ? 1 : 0;
function lineBtn(path, c, fen, arrow) {
  const last = path[path.length - 1];
  return "<button type='button' class='sc-line' data-fen='" + E(fen || last.fen) + "' data-flip='" + flipFor(c) + "'" +
    (arrow ? " data-arrow='" + E(arrow) + "'" : (last.uci ? " data-lm='" + E(last.uci) + "'" : "")) + " data-cap='" + E(lineOf(path)) + "'>" + E(lineOf(path)) + "</button>";
}

/* ---------------- desenho ---------------- */
function wdl(o) {
  if (!o.n) return "";
  return "<span class='wdl' title='" + o.w + " vitórias, " + o.d + " empates, " + o.l + " derrotas'><i class='w' style='width:" + (100 * o.w / o.n) + "%'></i><i class='d' style='width:" + (100 * o.d / o.n) + "%'></i><i class='l' style='width:" + (100 * o.l / o.n) + "%'></i></span>";
}
function card(k, v, s) { return "<div class='sc-card'><div class='k'>" + k + "</div><div class='v'>" + v + "</div><div class='s'>" + (s || "") + "</div></div>"; }
const TABS = [["resumo", "Resumo"], ["aberturas", "Aberturas"], ["plano", ""], ["areas", "Fortes e fracos"], ["partidas", "Partidas"]];
let curTab = "resumo";
function render(keepTab) {
  if (!SC.B) return;
  if (!keepTab) curTab = "resumo";
  const B = SC.B, me = isMe();
  const nav = "<div class='sc-nav' role='tablist'>" + TABS.map(([id, t]) => "<button type='button' role='tab' data-tab='" + id + "' aria-selected='" + (id === curTab) + "'>" + (t || (me ? "Como melhorar" : "Como enfrentar")) + "</button>").join("") + "</div>";
  let h = "<h2 style='margin:16px 0 0;font-size:20px'>" + E(SC.user) + " <span class='muted'>(" + siteName() + ", " + plural(SC.games.length, "partida", "partidas") + ")</span></h2>" + nav;
  h += "<div id='scBody'>" + body() + "</div>";
  q("#scOut").innerHTML = h;
}
function body() {
  switch (curTab) {
    case "aberturas": return secOpenings();
    case "plano": return secPlan();
    case "areas": return secAreas();
    case "partidas": return secGames();
    default: return secSummary();
  }
}
function secSummary() {
  const B = SC.B, me = isMe(), speeds = Object.keys(B.speed).sort((a, b) => B.speed[b].n - B.speed[a].n);
  let h = "<div class='sc-sec'><h2>Resumo</h2><div class='sc-cards'>";
  h += card("Partidas", B.all.n, B.all.w + "V · " + B.all.d + "E · " + B.all.l + "D" + wdl(B.all));
  h += card("Aproveitamento", pct(sc(B.all)), "Brancas " + pct(sc(B.col.w)) + " · Pretas " + pct(sc(B.col.b)));
  if (B.elo) h += card("Rating atual", B.elo, B.eloFirst && B.eloFirst !== B.elo ? (B.elo > B.eloFirst ? "subiu " : "caiu ") + Math.abs(B.elo - B.eloFirst) + " no período" : "");
  if (B.oppElo.length) h += card("Adversários", Math.round(B.oppElo.reduce((s, x) => s + x, 0) / B.oppElo.length), "rating médio");
  h += card("Ritmo", speeds[0] || "?", speeds.map(s => s + ": " + B.speed[s].n).join(" · "));
  h += card("Duração média", Math.round(B.plies / Math.max(1, B.all.n) / 2) + " lances", "");
  h += "</div>";
  const L = Object.entries(B.lost).sort((a, b) => b[1] - a[1]), Wn = Object.entries(B.won).sort((a, b) => b[1] - a[1]);
  if (B.time.known) h += "<h3>Como as partidas terminam</h3><p>" + (me ? "Suas derrotas: " : "Derrotas dele: ") + (L.map(([k, v]) => v + " " + k).join(", ") || "nenhuma") + ".<br>" +
    (me ? "Suas vitórias: " : "Vitórias dele: ") + (Wn.map(([k, v]) => v + " " + k).join(", ") || "nenhuma") + ".</p>";
  const A = areas();
  const fortes = Object.entries(A).filter(([k, v]) => v && v.tag === "forte").map(([k]) => AREA_NAME[k]).filter(Boolean);
  const fracos = Object.entries(A).filter(([k, v]) => v && v.tag === "fraco").map(([k]) => AREA_NAME[k]).filter(Boolean);
  h += "<h3>Em poucas palavras</h3><p>" + repSentence("w") + " " + repSentence("b") + "</p>";
  if (fortes.length || fracos.length) h += "<p>" + (fortes.length ? "<span class='sc-good'>Pontos fortes:</span> " + fortes.join(", ") + ". " : "") + (fracos.length ? "<span class='sc-bad'>Pontos fracos:</span> " + fracos.join(", ") + "." : "") + "</p>";
  h += "</div>";
  h += deepBox();
  h += aiBox();
  return h;
}
const AREA_NAME = { aberturas: "aberturas", taticas: "táticas", estrategia: "estratégia (meio-jogo)", finais: "finais", tempo: "uso do tempo" };
function repSentence(c) {
  const root = SC.B.tree[c]; if (!root.n) return "";
  const me = isMe(), side = c === "w" ? "brancas" : "pretas";
  const ks = kidsOf(root);
  if (c === "w") {
    const f = ks[0]; if (!f) return "";
    return "Com as brancas " + (me ? "você abre" : "abre") + " com 1." + E(pt(f.san)) + " em " + pct(f.n / root.n) + " das partidas" + (ks[1] && ks[1].n >= 2 ? " (às vezes 1." + E(pt(ks[1].san)) + ")" : "") + ".";
  }
  const parts = ks.filter(k => k.n >= 2).slice(0, 3).map(k => { const r = kidsOf(k)[0]; return r ? "contra 1." + E(pt(k.san)) + " " + (me ? "joga" : "responde") + " 1..." + E(pt(r.san)) : ""; }).filter(Boolean);
  const fam = SC.B.fam.b[0];
  return "Com as pretas, " + (parts.join(", ") || "varia bastante") + "." + (fam ? " Abertura mais comum de pretas: " + E(fam.name) + " (" + fam.n + ")." : "");
}
function secOpenings() {
  const B = SC.B, D = SC.D;
  let h = "";
  ["w", "b"].forEach(c => {
    const side = c === "w" ? "brancas" : "pretas", root = B.tree[c];
    h += "<div class='sc-sec'><h2>Com as " + side + " <span class='muted'>(" + root.n + " partidas, " + pct(sc(root)) + ")</span></h2>";
    if (!root.n) { h += "<p class='muted'>Nenhuma partida com as " + side + ".</p></div>"; return; }
    const fams = B.fam[c];
    h += "<h3>Aberturas</h3><table class='sc-t'><thead><tr><th>Abertura</th><th class='n'>Partidas</th><th class='n'>Resultado</th><th></th></tr></thead><tbody>" +
      fams.slice(0, 10).map(f => {
        const vars = Object.entries(f.full).sort((a, b) => b[1] - a[1]).filter(([n]) => n && n !== f.name).slice(0, 3).map(([n, k]) => E(n.replace(f.name, "").replace(/^[:\s,]+/, "")) + " (" + k + ")").join("; ");
        return "<tr><td><b>" + E(f.name) + "</b>" + (vars ? "<br><span class='sc-st'>" + vars + "</span>" : "") + "</td><td class='n'>" + f.n + "</td><td class='n " + (sc(f) >= .6 ? "sc-good" : sc(f) <= .4 ? "sc-bad" : "") + "'>" + pct(sc(f)) + "</td><td>" + wdl(f) + "</td></tr>";
      }).join("") + "</tbody></table>";
    h += "<h3>Variantes (árvore de lances)</h3><p class='sc-st'>Lances em verde são do jogador analisado. Toque num lance para ver a posição. Números: partidas e aproveitamento " + (isMe() ? "seu" : "dele") + ".</p>";
    h += "<div class='sc-tree'>" + treeHTML(root, c, 0) + "</div>";
    if (D) {
      const bad = D.rep.filter(r => r.c === c).sort((a, b) => b.n * b.loss - a.n * a.loss);
      if (bad.length) h += "<h3>Lances do repertório que a Stockfish desaprova</h3>" + bad.map(r => "<div class='sc-rec warn'>" + lineBtn(r.path.map((s, j) => ({ san: s, ply: j + 1 })), c, r.fen, r.bestUci) +
        " <span class='sc-st'>(" + r.n + " partidas)</span><br>Melhor: <b>" + E(moveLabel(r.ply, r.best)) + "</b>; o lance jogado custa ~" + Math.round(r.loss) + " pontos de chance de vitória.</div>").join("");
      else h += "<p class='muted'>A Stockfish não achou lances ruins nas linhas mais repetidas com as " + side + ".</p>";
    } else h += "<p class='muted'>Rode a análise com a Stockfish (em Resumo) para checar os lances do repertório.</p>";
    h += "</div>";
  });
  return h;
}
function treeHTML(nd, c, depth) {
  const ks = kidsOf(nd), total = nd.n;
  const show = ks.filter((k, i) => i < 6 && (k.n >= 2 || depth < 2));
  let h = show.map((k, i) => {
    const mine = byP(k, c);
    const row = "<span class='sc-row'><button type='button' class='sc-mv" + (mine ? " me" : "") + "' data-fen='" + E(k.fen) + "' data-flip='" + flipFor(c) + "' data-lm='" + E(k.uci) + "' data-cap='" + E(lineOf(pathTo(SC.B.tree[c], k))) + "'>" + E(moveLabel(k.ply, k.san)) + "</button>" +
      "<span class='sc-st'>" + k.n + "x" + (total ? " · " + pct(k.n / total) : "") + " · <span class='" + (sc(k) >= .6 ? "sc-good" : sc(k) <= .4 ? "sc-bad" : "") + "'>" + pct(sc(k)) + "</span></span>" + wdl(k) + "</span>";
    const sub = k.ply < MAXP && kidsOf(k).some(x => x.n >= 2 || depth < 1) ? treeHTML(k, c, depth + 1) : "";
    return sub ? "<details" + (i === 0 && depth < 3 ? " open" : "") + "><summary>" + row + "</summary>" + sub + "</details>" : "<div class='leaf'>" + row + "</div>";
  }).join("");
  const rest = ks.length - show.length;
  if (rest > 0) h += "<div class='leaf sc-st'>+ " + plural(rest, "outro lance", "outros lances") + " (" + ks.slice(show.length).reduce((s, k) => s + k.n, 0) + " partidas)</div>";
  return h;
}
function secPlan() {
  const me = isMe(), R = recs();
  let h = "<div class='sc-sec'><h2>" + (me ? "Como melhorar o seu jogo" : "Como enfrentar " + E(SC.user)) + "</h2>";
  if (!SC.D) h += "<p class='muted'>Dica: rode a análise com a Stockfish (em Resumo) para incluir os lances do repertório que ela desaprova, as melhores respostas e os pontos fortes e fracos em táticas e finais.</p>";
  if (!R.length) h += "<p>Poucas partidas para tirar conclusões. Tente baixar mais partidas.</p>";
  R.forEach(g => {
    h += "<h3>" + E(g.head) + "</h3>" + g.items.map(it => "<div class='sc-rec " + (it.cls || "") + "'><b class='t'>" + E(it.t) + "</b>" + it.html + "</div>").join("");
  });
  h += "</div>" + aiBox();
  return h;
}
function secAreas() {
  const A = areas();
  const ord = ["aberturas", "taticas", "estrategia", "finais", "tempo"];
  const TAG = { forte: "ponto forte", fraco: "ponto fraco", media: "na média", na: "sem dados" };
  const TITLE = { aberturas: "Aberturas", taticas: "Táticas", estrategia: "Estratégia (meio-jogo)", finais: "Finais", tempo: "Uso do tempo" };
  let h = "<div class='sc-sec'><h2>Pontos fortes e fracos</h2><p class='sc-st'>Comparação entre as áreas do próprio jogador" + (SC.D ? ", com " + plural(SC.D.games.length, "partida analisada", "partidas analisadas") + " pela Stockfish" : "; sem a análise da Stockfish só dá para avaliar aberturas, finais e tempo pelos resultados") + ".</p><div class='sc-areas'>";
  ord.forEach(k => {
    const a = A[k]; if (!a) return;
    h += "<div class='sc-area'><h3>" + TITLE[k] + " <span class='sc-tag " + a.tag + "'>" + TAG[a.tag] + "</span></h3>" +
      (a.val != null ? "<div class='sc-meter' aria-hidden='true'><i style='width:" + Math.max(3, Math.min(100, a.val)) + "%'></i></div>" : "") +
      "<ul>" + a.ev.map(x => "<li>" + E(x) + "</li>").join("") + "</ul></div>";
  });
  h += "</div>";
  if (SC.D && SC.D.games.length) {
    const errs = [].concat(...SC.D.games.map(g => g.err.map(e => Object.assign({ i: g.i }, e)))).filter(e => e.cls === "blunder").sort((a, b) => b.drop - a.drop).slice(0, 8);
    if (errs.length) h += "<h3>Erros graves mais caros</h3><p class='sc-st'>Toque para abrir a partida no analisador, nesse lance.</p><ul class='sc-glist'>" + errs.map(e => {
      const m = SC.games[e.i], g = SC.parsed[e.i], opp = m.color === "w" ? m.black : m.white;
      return "<li><button type='button' data-open='" + e.i + "' data-ply='" + e.k + "'><span class='res d'>??</span><span><b>" + E(moveLabel(e.k, g.plies[e.k - 1].san)) + "</b> vs " + E(opp) + "<br><span class='sc-st'>" + E(e.phase) + ": " + E(e.text || "") + "</span></span><span class='r'>" + E(m.date) + "<br>−" + e.drop + " pts</span></button></li>";
    }).join("") + "</ul>";
  }
  h += "</div>" + (SC.D ? "" : deepBox());
  return h;
}
function secGames() {
  const L = { v: "V", d: "D", e: "E", "?": "?" };
  return "<div class='sc-sec'><h2>Partidas</h2><p class='sc-st'>Toque numa partida para abrir no analisador.</p><ul class='sc-glist'>" + SC.games.map((m, i) => {
    const opp = m.color === "w" ? m.black : m.white, oe = m.color === "w" ? m.bElo : m.wElo;
    return "<li><button type='button' data-open='" + i + "'><span class='res " + m.out + "'>" + L[m.out] + "</span><span><img src='" + PIECES[m.color + "K"] + "' alt='" + (m.color === "w" ? "brancas" : "pretas") + "' width='16' height='16' style='vertical-align:-2px'> vs " + E(opp) + (oe ? " <span class='sc-st'>(" + E(oe) + ")</span>" : "") +
      "<br><span class='sc-st'>" + E(m.opening || "") + "</span></span><span class='r'>" + E(m.date) + "<br>" + E(m.speed) + "</span></button></li>";
  }).join("") + "</ul></div>";
}
function deepBox() {
  const D = SC.D, n = SC.games.length;
  const opts = [10, 20, 50, 100].filter(x => x <= Math.max(10, n)).map(x => "<option value='" + x + "'" + (x === 20 ? " selected" : "") + ">" + (x >= n ? "todas as " + n : x) + " partidas</option>").join("");
  return "<div class='sc-sec'><h2>Análise profunda com a Stockfish</h2><p>Checa os lances mais repetidos do repertório e analisa as partidas lance a lance para medir táticas, estratégia, finais e erros com pouco tempo. Leva cerca de 10 segundos por partida (roda no seu aparelho).</p>" +
    "<div class='sc-form' style='padding:0;background:none'><label class='sr' for='scDeepN'>Partidas a analisar</label><select id='scDeepN'>" + opts + "</select>" +
    "<button class='btn' id='scDeep' type='button'" + (SC.busy ? " disabled" : "") + ">" + (D ? "Refazer análise" : "Analisar com a Stockfish") + "</button><button class='btn ghost' id='scStop' type='button'" + (SC.busy ? "" : " hidden") + ">Parar</button>" +
    "<div class='sc-prog'><i id='scDeepBar' style='width:" + (D ? 100 : 0) + "%'></i></div><span id='scDeepMsg' class='muted full' role='status' aria-live='polite'>" +
    (D ? "Feita em " + new Date(D.at).toLocaleDateString("pt-BR") + ": " + plural(D.games.length, "partida", "partidas") + "." : "") + "</span></div></div>";
}
function aiBox() {
  const ready = typeof AI !== "undefined" && AI.ready();
  let h = "<div class='sc-sec'><h2>Relatório da IA</h2>";
  if (SC.ai) h += "<div class='sc-ai'>" + mdHTML(SC.ai.text) + "</div><p class='muted'>Escrito por " + E(SC.ai.prov || "IA") + (SC.ai.model ? " (" + E(SC.ai.model) + ")" : "") + ".</p>";
  else h += "<p>A IA gratuita escreve um relatório completo a partir destes números: perfil, aberturas e variantes, " + (isMe() ? "o que estudar" : "como enfrentar") + " e plano de preparação.</p>";
  h += "<button class='btn" + (SC.ai ? " ghost" : "") + "' id='scAI' type='button'>" + (ready ? (SC.ai ? "Escrever de novo" : "Gerar relatório com IA") : "Configurar IA") + "</button> <span id='scAIMsg' class='muted' role='status' aria-live='polite'></span></div>";
  return h;
}
function mdHTML(t) {
  const lines = E(t).replace(/\r/g, "").split("\n"); let h = "", list = false;
  const inl = s => s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|\W)\*([^*]+)\*(?=\W|$)/g, "$1<i>$2</i>");
  lines.forEach(l => {
    const m = l.match(/^\s*#{1,6}\s+(.*)/), b = l.match(/^\s*[-*•]\s+(.*)/) || l.match(/^\s*\d+[.)]\s+(.*)/);
    if (b) { if (!list) { h += "<ul>"; list = true; } h += "<li>" + inl(b[1]) + "</li>"; return; }
    if (list) { h += "</ul>"; list = false; }
    if (m) h += "<h3>" + inl(m[1]) + "</h3>"; else if (l.trim()) h += "<p>" + inl(l) + "</p>";
  });
  if (list) h += "</ul>";
  return h;
}

/* ---------------- IA ---------------- */
function factsAI() {
  const B = SC.B, D = SC.D, A = areas(), me = isMe();
  const L = [];
  L.push("Jogador analisado: " + SC.user + " (" + siteName() + "). " + (me ? "O relatório é para o PRÓPRIO jogador melhorar." : "O relatório é para um ADVERSÁRIO que vai enfrentá-lo e quer se preparar."));
  L.push("Partidas: " + B.all.n + " (" + B.all.w + "V " + B.all.d + "E " + B.all.l + "D), aproveitamento " + pct(sc(B.all)) + "; brancas " + pct(sc(B.col.w)) + " em " + B.col.w.n + ", pretas " + pct(sc(B.col.b)) + " em " + B.col.b.n + ".");
  if (B.elo) L.push("Rating atual: " + B.elo + ".");
  L.push("Ritmos: " + Object.entries(B.speed).map(([k, v]) => k + " " + v.n).join(", ") + ".");
  if (B.time.known) L.push("Derrotas por: " + (Object.entries(B.lost).map(([k, v]) => k + " " + v).join(", ") || "-") + ". Vitórias por: " + (Object.entries(B.won).map(([k, v]) => k + " " + v).join(", ") || "-") + ".");
  ["w", "b"].forEach(c => {
    const side = c === "w" ? "BRANCAS" : "PRETAS", root = B.tree[c];
    L.push("\n" + side + " (" + root.n + " partidas):");
    L.push("Aberturas: " + B.fam[c].slice(0, 8).map(f => f.name + " " + f.n + "x " + pct(sc(f))).join("; "));
    mainLines(root, c, 5).forEach(x => L.push("Linha: " + lineOf(x.path) + " (" + x.first.n + "x no 1º lance, " + x.nd.n + "x até o fim, aproveitamento " + pct(sc(x.nd)) + ")"));
    allNodes(root, 3).filter(x => x.nd.ply >= 2 && (sc(x.nd) <= .38 || sc(x.nd) >= .7)).slice(0, 8)
      .forEach(x => L.push((sc(x.nd) <= .38 ? "Ponto fraco: " : "Ponto forte: ") + lineOf(x.path) + " → " + pct(sc(x.nd)) + " em " + x.nd.n));
    if (D) D.rep.filter(r => r.c === c).slice(0, 5).forEach(r => L.push("Lance duvidoso do repertório (Stockfish): " + lineText(1, r.path) + " — melhor era " + moveLabel(r.ply, r.best) + ", custa " + Math.round(r.loss) + " pontos de chance, jogado " + r.n + "x"));
    if (D) Object.entries(D.best).filter(([k, b]) => b.c === c).slice(0, 6).forEach(([k, b]) => L.push("Melhor resposta (Stockfish) depois de " + lineText(1, k.split(" ")) + ": " + b.line));
  });
  L.push("\nÁREAS (classificação: forte/fraco/media/na = sem dados):");
  Object.entries(A).forEach(([k, a]) => { if (a && a.tag) L.push(k + ": " + a.tag + ". " + a.ev.join(" ")); });
  return L.join("\n");
}
const SC_SYS = "Você é um treinador de xadrez experiente que escreve em português do Brasil, de forma clara e prática, para um jogador amador. " +
  "Use SOMENTE os fatos e lances fornecidos; não invente partidas, números nem lances concretos que não estejam nos dados (pode citar ideias e planos típicos conhecidos das aberturas mencionadas). " +
  "Use a notação em português que aparece nos dados (R=rei, D=dama, T=torre, B=bispo, C=cavalo). " +
  "Formato: títulos com '## ' e listas com '- '. Seções: ## Perfil do jogador; ## Aberturas e variantes (brancas e pretas); ## {SEC}; ## Pontos fortes; ## Pontos fracos; ## Plano de preparação (passos concretos). Até 650 palavras.";
async function genAIReport() {
  if (typeof AI === "undefined") return;
  if (!AI.ready()) { if (typeof openAI === "function") openAI(); return; }
  const b = q("#scAI"), m = q("#scAIMsg");
  b.disabled = true;
  try {
    const sys = SC_SYS.replace("{SEC}", isMe() ? "O que estudar e como melhorar" : "Como enfrentar este adversário (com qual abertura e linha entrar, com cada cor)");
    const r = await AI.ask(typeof guideSys === "function" ? guideSys(sys) : sys, "Escreva o relatório.\n\n" + factsAI(), t => m.textContent = "A IA está escrevendo: " + t);
    SC.ai = { text: r.text, prov: AI.name ? AI.name[r.prov] : r.prov, model: r.model };
    ST.set("ai:" + key(), SC.ai);
    q("#scBody").innerHTML = body();
  } catch (e) {
    m.innerHTML = "<span class='err'>A IA não respondeu (" + E(e.message || e) + "). Tente de novo em alguns minutos.</span>";
  } finally { const bb = q("#scAI"); if (bb) bb.disabled = false; }
}

/* ---------------- mini-tabuleiro ---------------- */
function showPv(el) {
  const fen = el.dataset.fen; if (!fen) return;
  const flip = el.dataset.flip === "1";
  let h = "<button type='button' class='iconbtn x' aria-label='Fechar'>✕</button><div class='bd'>" + staticBoard(fen, { flip, lm: el.dataset.lm ? [el.dataset.lm.slice(0, 2), el.dataset.lm.slice(2, 4)] : null, arrow: el.dataset.arrow || null }) + "</div>";
  h += "<div class='cap'>" + E(el.dataset.cap || "") + (el.dataset.arrow ? "<br><span class='sc-st'>Seta: lance sugerido pela Stockfish.</span>" : "") + "</div>";
  pv.innerHTML = h; pv.hidden = false;
}

/* ---------------- eventos ---------------- */
q("#scBack").addEventListener("click", closeScout);
document.addEventListener("keydown", e => {
  if (view.hidden) return;
  if (e.key === "Escape") { if (!pv.hidden) pv.hidden = true; else if (!q("dialog[open]")) closeScout(); }
  e.stopPropagation();
}, true);
view.addEventListener("change", e => {
  const t = e.target;
  if (t.name === "scMode") { SC.mode = t.value; ST.set("mode", SC.mode); if (SC.mode === "me" && typeof LS !== "undefined" && !q("#scUser").value) q("#scUser").value = LS.get("user", ""); q("#scUser").placeholder = isMe() ? "Seu usuário" : "Usuário do adversário"; if (SC.B) render(true); }
  if (t.name === "scSite") { SC.site = t.value; ST.set("site", SC.site); }
});
q("#scGo").addEventListener("click", run);
q("#scUser").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); run(); } });
view.addEventListener("click", e => {
  const tab = e.target.closest("[data-tab]");
  if (tab) { curTab = tab.dataset.tab; document.querySelectorAll(".sc-nav button").forEach(b => b.setAttribute("aria-selected", b === tab)); q("#scBody").innerHTML = body(); return; }
  const mv = e.target.closest(".sc-mv,.sc-line");
  if (mv) { e.preventDefault(); showPv(mv); return; }
  const op = e.target.closest("[data-open]");
  if (op) {
    const m = SC.games[+op.dataset.open]; if (!m || typeof openGame !== "function") return;
    closeScout(); openGame(Object.assign({}, m, { rival: !isMe() }));
    if (op.dataset.ply) setTimeout(() => { try { show(+op.dataset.ply); } catch (x) {} }, 50);
    return;
  }
  if (e.target.id === "scDeep") return deep();
  if (e.target.id === "scStop") return stopDeep();
  if (e.target.id === "scAI") return genAIReport();
});
pv.addEventListener("click", e => { if (e.target.closest(".x")) pv.hidden = true; });
/* a IA pode ter sido configurada no diálogo: atualiza o botão */
const dlg = q("#aiDlg"); if (dlg) dlg.addEventListener("close", () => { if (!view.hidden && SC.B && q("#scAI")) q("#scBody").innerHTML = body(); });
})();
