/* ============================================================
   Importar partidas de arquivos PGN (Chess-Results, ChessBase, etc.)
   - lê um ou mais arquivos, com quantas partidas houver em cada um
   - junta as partidas de cada jogador pelo ID FIDE ou pelo nome
     ("Silva, João" = "Joao Silva") e pergunta qual deles analisar
   - manda as partidas para a lista principal ou para a tela Adversários
   Nada sai do aparelho: os arquivos são lidos aqui mesmo.
   Usa do app principal (index.html): S, LS, loadGame, renderList, openGame,
   saveGames, setTab, openingFromHeaders, speedOf, termPt.
   ============================================================ */
(function () {
"use strict";
if (typeof loadGame !== "function" || typeof S === "undefined") return;
const q = s => document.querySelector(s);
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nGames = n => n + (n === 1 ? " partida" : " partidas");
const tick = () => new Promise(r => setTimeout(r, 0));
const MAX = 300;          // mais que isso não cabe com folga no armazenamento do navegador
const MAX_MB = 40;
const LISTED = 60;        // jogadores mostrados por vez; a busca acha os outros

/* ---------------- leitura do PGN ---------------- */
async function readText(file) {
  const buf = await file.arrayBuffer(), b = new Uint8Array(buf);
  if (b[0] === 0x50 && b[1] === 0x4B && b[2] === 3) throw new Error("“" + file.name + "” é um arquivo ZIP. Descompacte e escolha o PGN que está dentro dele.");
  if ((b[0] === 0xFF && b[1] === 0xFE) || (b[0] === 0xFE && b[1] === 0xFF)) return new TextDecoder(b[0] === 0xFF ? "utf-16le" : "utf-16be").decode(buf);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch (e) { return new TextDecoder("windows-1252").decode(buf); } // programas antigos: acentos em Latin-1
}
const TAG = /^\s*\[\s*(\w+)\s+"(.*)"\s*\]\s*$/;
/* separa o arquivo em partidas: [{ h: etiquetas, body: lances }] */
function splitPgn(txt) {
  const out = []; let cur = null, inCom = false;
  txt.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/).forEach(ln => {
    const m = TAG.exec(ln);
    if (m && inCom && /^event$/i.test(m[1])) inCom = false; // comentário que ficou sem fechar
    if (m && !inCom) {
      if (!cur || cur.body.length) out.push(cur = { h: {}, body: [] });
      cur.h[m[1].toLowerCase()] = m[2].replace(/\\(["\\])/g, "$1").trim();
      return;
    }
    if (!ln.trim() || (ln[0] === "%" && !inCom)) return;
    if (!cur) out.push(cur = { h: {}, body: [] });
    cur.body.push(ln);
    for (const ch of inCom ? ln : ln.replace(/;.*$/, "")) { if (ch === "{") inCom = true; else if (ch === "}") inCom = false; }
  });
  return out.map(g => ({ h: g.h, body: g.body.join("\n") }));
}
/* só a linha principal: tira variantes, símbolos e comentários (guarda o relógio) */
function cleanMoves(body) {
  let s = body.replace(/\{([^}]*)(\}|$)/g, (m, c) => { const k = c.match(/%clk\s+[\d:.]+/); return k ? " \u0001" + k[0] + "\u0002 " : " "; });
  s = s.replace(/;[^\n]*/g, " ");
  for (let p = ""; p !== s;) { p = s; s = s.replace(/\([^()]*\)/g, " "); }
  s = s.replace(/\$\d+/g, " ").replace(/[!?]+/g, " ").replace(/\be\.p\.?/g, " ").replace(/\b0-0-0/g, "O-O-O").replace(/\b0-0(?!-)/g, "O-O");
  let res = null;
  s = s.replace(/(^|\s)(1-0|0-1|1\/2-1\/2|½-½|\*)(?=\s|$)/g, (m, a, r) => { res = r === "½-½" ? "1/2-1/2" : r; return " "; });
  s = s.replace(/\u0001/g, "{[").replace(/\u0002/g, "]}").replace(/\s+/g, " ").trim();
  return { moves: s, res, some: /[a-hKQRBNO]/.test(s.replace(/\{[^}]*\}/g, "")) };
}
function resultOf(h, res) {
  const r = (h.result || "").replace(/\s/g, "").replace("½-½", "1/2-1/2");
  return /^(1-0|0-1|1\/2-1\/2)$/.test(r) ? r : res || "*";
}
/* "2024.03.??" -> { iso: "2024-03", t } */
function dateOf(h) {
  const m = [h.utcdate, h.date, h.eventdate].map(x => /^(\d{4})(?:\D(\d\d?|\?\?))?(?:\D(\d\d?|\?\?))?/.exec(x || "")).find(Boolean);
  if (!m) return { iso: "", t: 0 };
  const mo = +m[2] || 0, d = mo ? +m[3] || 0 : 0, p = x => String(x).padStart(2, "0");
  return { iso: m[1] + (mo ? "-" + p(mo) : "") + (d ? "-" + p(d) : ""), t: Date.UTC(+m[1], (mo || 1) - 1, d || 1) };
}
/* ritmo em segundos ("5400+30"); arquivos de torneio às vezes trazem minutos ("90+30") ou etapas ("40/5400+30:1800+30") */
function timeControl(h) {
  const tc = (h.timecontrol || "").replace(/\s/g, "");
  if (/^1\/\d+$/.test(tc)) return tc;                       // por correspondência
  const m = /^(?:\d+\/)?(\d+)(?:\+(\d+))?(?::.*)?$/.exec(tc);
  if (!m) return "";
  let base = +m[1]; const online = /chess\.com|lichess/i.test((h.site || "") + (h.link || "") + (h.event || ""));
  if (!online && base <= 120) base *= 60;
  return base + "+" + (+m[2] || 0);
}
function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/* ---------------- quem é quem ---------------- */
const tokens = n => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const nameKey = n => tokens(n).sort().join(" ");
const fideOf = (h, side) => { const v = (h[side + "fideid"] || h[side + "fide"] || "").replace(/\D/g, ""); return /^0*$/.test(v) ? "" : v; };
function readGame(g, stat) {
  const h = g.h, mv = cleanMoves(g.body);
  if (!h.white && !h.black) { if (mv.some) stat.noName++; return null; }
  if (!mv.some) { stat.empty++; return null; }
  if ((h.fen && !/^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w KQkq/.test(h.fen)) || /960|fischer/i.test(h.variant || "")) { stat.setup++; return null; }
  const d = dateOf(h);
  return { h, moves: mv.moves, res: resultOf(h, mv.res), date: d.iso, t: d.t, round: parseFloat(h.round) || 0,
    id: "pgn:" + hash([nameKey(h.white || ""), nameKey(h.black || ""), d.iso, mv.moves.replace(/\{[^}]*\}|\d+\.+|\s/g, "")].join("|")) };
}
function playersOf(games) {
  const ids = {};       // nome -> IDs FIDE vistos com ele
  games.forEach(g => ["white", "black"].forEach(s => {
    const k = nameKey(g.h[s] || ""), f = fideOf(g.h, s);
    if (k) { ids[k] = ids[k] || new Set(); if (f) ids[k].add(f); }
  }));
  const P = {};
  games.forEach((g, i) => ["white", "black"].forEach(s => {
    const name = g.h[s] || "", k = nameKey(name); if (!k) return;
    let f = fideOf(g.h, s);
    if (!f && ids[k].size === 1) f = [...ids[k]][0];   // partida sem ID, mas o nome só aparece com um
    const id = f ? "f:" + f : "n:" + k;
    const p = P[id] = P[id] || { id, fide: f, names: {}, keys: new Set(), side: new Map(), elo: 0, eloT: -1 };
    if (p.side.has(i)) return;
    p.names[name] = (p.names[name] || 0) + 1; p.keys.add(k); p.side.set(i, s === "white" ? "w" : "b");
    const elo = parseInt(g.h[s + "elo"], 10) || 0;
    if (elo && g.t > p.eloT) { p.elo = elo; p.eloT = g.t; }
  }));
  return Object.values(P).map(p => {
    p.name = Object.keys(p.names).sort((a, b) => p.names[b] - p.names[a] || b.length - a.length)[0];
    p.n = p.side.size; p.find = [...p.keys].join(" ") + " " + p.fide;
    return p;
  }).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}
/* "Silva, J" e "Silva, Joao P" podem ser "Silva, Joao": só sugere, quem decide é o usuário */
function sameish(a, b) {
  const [s, l] = a.split(" ").length <= b.split(" ").length ? [a.split(" "), b.split(" ")] : [b.split(" "), a.split(" ")];
  if (s.length < 2) return false;
  const free = l.slice(); let full = 0;
  return s.slice().sort((x, y) => y.length - x.length).every(t => {
    let i = free.indexOf(t);
    if (i >= 0 && t.length >= 3) full++;
    if (i < 0) i = free.findIndex(x => (x.length === 1 || t.length === 1 || Math.min(x.length, t.length) >= 3) && (x.startsWith(t) || t.startsWith(x)));
    if (i < 0) return false;
    free.splice(i, 1); return true;
  }) && full > 0;
}
function similar(p, all) {
  return all.filter(o => o !== p && !(o.fide && p.fide) && [...o.keys].some(k => [...p.keys].some(x => sameish(x, k))) &&
    ![...o.side.keys()].some(i => p.side.has(i))).slice(0, 5);   // quem jogou contra ele não é ele
}

/* ---------------- nome da abertura pela posição ---------------- */
let BOOK = null;
function loadBook() {
  if (BOOK) return Promise.resolve();
  return new Promise(done => {
    const s = document.createElement("script"); s.src = "aberturas.js";
    s.onload = () => {
      BOOK = new Map();
      (window.ABERTURAS_TXT || "").split("\n").forEach(l => { const i = l.lastIndexOf("|"); l.slice(i + 1).split(" ").forEach(c => BOOK.set(c, l.slice(0, i))); });
      delete window.ABERTURAS_TXT; done();
    };
    s.onerror = () => { s.remove(); done(); };   // sem o arquivo, fica o código ECO
    document.head.appendChild(s);
  });
}
function bookName(fens) {
  if (!BOOK) return "";
  for (let k = Math.min(fens.length - 1, 36); k > 0; k--) { const n = BOOK.get(hash(fens[k].split(" ").slice(0, 2).join(" "))); if (n) return n; }
  return "";
}

/* ---------------- partida no formato do app ---------------- */
function toMeta(g, color, name, rival) {
  const h = g.h, v = s => String(s || "").replace(/["\\]/g, "'");
  const H = { Event: h.event, Site: h.site, Date: h.date, Round: h.round, White: color === "w" ? name : h.white || "?", Black: color === "b" ? name : h.black || "?",
    Result: g.res, WhiteElo: +h.whiteelo ? h.whiteelo : "", BlackElo: +h.blackelo ? h.blackelo : "", ECO: h.eco, Opening: h.opening, ECOUrl: h.ecourl,
    TimeControl: timeControl(h), Termination: h.termination };
  const pgn = Object.keys(H).filter(k => H[k]).map(k => "[" + k + ' "' + v(H[k]) + '"]').join("\n") + "\n\n" + g.moves + " " + g.res;
  const out = g.res === "1/2-1/2" ? "e" : g.res === "*" ? "?" : (g.res === "1-0") === (color === "w") ? "v" : "d";
  const m = { id: g.id, url: /^https?:\/\//.test(h.link || h.site || "") ? h.link || h.site : "", pgn, white: H.White, black: H.Black, wElo: H.WhiteElo || "", bElo: H.BlackElo || "",
    result: g.res, out, color, date: g.date, t: g.t, opening: "", speed: speedOf(H.TimeControl), term: termPt(H), tc: H.TimeControl };
  if (rival) m.rival = true;   // partidas de adversário não entram em "Treinar meus erros"
  const lg = loadGame(m);      // lance ilegível: dá erro e a partida fica de fora
  if (!lg.plies.length) throw new Error("sem lances");
  const op = openingFromHeaders(H);
  m.opening = op && op !== h.eco ? op : bookName(lg.fens) || op;
  return m;
}

/* ---------------- tela ---------------- */
const css = document.createElement("style");
css.textContent = `
.impfile{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none}
@media (max-width:600px){.dl #qty{flex:1 1 25%}.dl #dlBtn{flex:1 1 32%;white-space:nowrap}#impBtn{flex:none;padding:8px 10px}}
#impDlg h2{margin:0 0 6px}
#impDlg p{margin:6px 0}
#impList{max-height:min(38vh,330px);overflow:auto;border:1px solid var(--line);border-radius:8px;margin-top:8px;-webkit-overflow-scrolling:touch}
#impList label,#impSame label{display:flex;gap:10px;align-items:center;margin:0;padding:10px;font-weight:400;font-size:15px;cursor:pointer;border-bottom:1px solid var(--line)}
#impList label:last-child{border-bottom:0}
#impList label:has(input:checked){background:rgba(129,182,76,.15)}
#impDlg input[type=radio],#impDlg input[type=checkbox]{width:18px;height:18px;flex:none;margin:0;accent-color:var(--green)}
#impList .nm,#impSame .nm{flex:1;min-width:0;overflow-wrap:anywhere}
#impList small{display:block;color:var(--muted)}
#impList .ct,#impSame .ct{color:var(--muted);font-size:13px;white-space:nowrap}
#impSame{background:var(--panel2);border-radius:8px;padding:8px 10px;margin-top:10px;font-size:14px}
#impSame label{padding:8px 0;border:0}
#impDlg .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;justify-content:flex-end}
#impDlg .acts .btn{flex:1 1 200px}
#impDlg .acts #impNo{flex:0 0 auto}
`;
document.head.appendChild(css);
const file = document.createElement("input");
/* sem "accept": o iPhone não conhece .pgn e deixaria o arquivo apagado na lista */
file.type = "file"; file.multiple = true; file.className = "impfile"; file.id = "impFile"; file.tabIndex = -1; file.setAttribute("aria-label", "Arquivos PGN");
document.body.appendChild(file);
const dlg = document.createElement("dialog");
dlg.id = "impDlg"; dlg.setAttribute("aria-labelledby", "impTitle");
document.body.appendChild(dlg);
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 6.5 8.5l1.4 1.4L11 6.8V16h2V6.8l3.1 3.1 1.4-1.4zM4 15v5h16v-5h-2v3H6v-3z"/></svg>';
let I = null, from = "main";

function pick(where) { from = where; file.value = ""; file.click(); }
function addButtons() {
  const dl = q("#dlBtn");
  if (dl) {
    dl.insertAdjacentHTML("afterend", '<button class="iconbtn" id="impBtn" type="button" aria-label="Importar arquivo PGN" title="Importar partidas de um arquivo PGN">' + ICON + "PGN</button>");
    q("#impBtn").addEventListener("click", () => pick("main"));
  }
  const go = q("#scGo");
  if (go) {
    go.insertAdjacentHTML("afterend", '<button class="iconbtn" id="scImp" type="button" title="Usar partidas de um arquivo PGN">' + ICON + "Arquivo PGN</button>");
    q("#scImp").addEventListener("click", () => pick("scout"));
  }
}
addButtons();

const say = html => {
  dlg.innerHTML = "<h2 id='impTitle'>Importar partidas</h2><p role='status'>" + html + "</p><div class='acts'><button class='btn ghost' id='impNo' type='button'>Fechar</button></div>";
  if (!dlg.open) dlg.showModal();
};
file.addEventListener("change", async () => {
  const files = [...file.files]; if (!files.length) return;
  const run = I = { games: [], players: [], stat: { empty: 0, setup: 0, noName: 0, dup: 0, bad: 0 }, sel: null };
  say("Lendo o arquivo…"); await tick();
  try {
    const seen = new Set();
    for (const f of files) {
      if (f.size > MAX_MB * 1048576) throw new Error("“" + f.name + "” passa de " + MAX_MB + " MB. Baixe só as partidas do jogador.");
      const raw = splitPgn(await readText(f));
      for (let i = 0; i < raw.length; i++) {
        if (i % 500 === 499) { await tick(); if (I !== run) return; }
        const g = readGame(raw[i], run.stat); if (!g) continue;
        if (seen.has(g.id)) { run.stat.dup++; continue; }
        seen.add(g.id); run.games.push(g);
      }
    }
    if (I !== run) return;      // fechou a janela ou escolheu outro arquivo
    run.players = playersOf(run.games);
    if (!run.players.length) return say("Não achei partidas com lances " + (files.length > 1 ? "nesses arquivos" : "nesse arquivo") + "." + (skipped() ? " " + skipped() : " Confira se é um arquivo PGN."));
    const [a, b] = run.players;
    if (!b || a.n > b.n) run.sel = a;     // só sugere quando um jogador aparece mais que todos
    draw();
  } catch (e) { if (I === run) say("<span class='err'>" + E(e.message || e) + "</span>"); }
});
function skipped() {
  const s = I.stat, L = [];
  if (s.dup) L.push(s.dup + (s.dup > 1 ? " repetidas" : " repetida"));
  if (s.empty) L.push(s.empty + " sem lances");
  if (s.setup) L.push(s.setup + " com posição inicial diferente");
  if (s.noName) L.push(s.noName + " sem o nome dos jogadores");
  if (s.bad) L.push(s.bad + " com lances ilegíveis");
  return L.length ? "Ficaram de fora: " + L.join(", ") + "." : "";
}
function draw() {
  const sk = skipped(), me = from === "scout" && q("input[name=scMode]:checked") && q("input[name=scMode]:checked").value === "me";
  const find = I.players.some(p => p.fide) ? "Buscar por nome ou ID FIDE" : "Buscar por nome";   // o Chess-Results não põe o ID no arquivo
  dlg.innerHTML = "<h2 id='impTitle'>Qual jogador você quer analisar?</h2><p class='muted'>" + nGames(I.games.length) + " no total. " +
    (I.sel ? "Já marquei quem aparece em mais partidas; troque se for outro." : "Escolha um jogador da lista.") + (sk ? " " + sk : "") + "</p>" +
    "<label class='sr' for='impQ'>" + find + "</label><input type='text' id='impQ' placeholder='" + find + "' autocomplete='off' autocapitalize='off' spellcheck='false'>" +
    "<div id='impList' role='radiogroup' aria-labelledby='impTitle'></div><div id='impSame' hidden></div>" +
    "<div id='impMsg' class='muted' role='status' aria-live='polite' style='margin-top:8px'></div><div class='acts'><button class='btn ghost' id='impNo' type='button'>Cancelar</button>" +
    (from === "scout" ? "<button class='btn' data-go='" + (me ? "scout-me" : "scout-opp") + "' type='button'>" + (me ? "Analisar meu jogo" : "Estudar adversário") + "</button>"
      : "<button class='btn' data-go='main' type='button'>Sou eu: ver partidas</button><button class='btn' data-go='scout-opp' type='button'>É adversário: estudar</button>") + "</div>";
  drawList(); drawSame();
}
function drawList() {
  const want = tokens(q("#impQ").value), hit = I.players.filter(p => want.every(t => p.find.indexOf(t) >= 0));
  q("#impList").innerHTML = hit.slice(0, LISTED).map(p => "<label><input type='radio' name='impP' value='" + E(p.id) + "'" + (p === I.sel ? " checked" : "") + "><span class='nm'>" + E(p.name) +
    (p.fide || p.elo ? "<small>" + [p.fide && "FIDE " + E(p.fide), p.elo && "rating " + p.elo].filter(Boolean).join(" · ") + "</small>" : "") + "</span><span class='ct'>" + nGames(p.n) + "</span></label>").join("") +
    (hit.length > LISTED ? "<p class='muted' style='padding:4px 10px'>E mais " + (hit.length - LISTED) + ". Use a busca para achar.</p>" : "") || "<p class='muted' style='padding:4px 10px'>Nenhum jogador com esse nome ou ID.</p>";
  syncGo();
}
function drawSame() {
  const box = q("#impSame"), L = I.sel ? similar(I.sel, I.players) : [];
  box.hidden = !L.length;
  box.innerHTML = L.length ? "Pode ser o mesmo jogador com outra grafia. Marque para juntar:" + L.map(p => "<label><input type='checkbox' value='" + E(p.id) + "'><span class='nm'>" + E(p.name) + "</span><span class='ct'>" + nGames(p.n) + "</span></label>").join("") : "";
}
const syncGo = () => dlg.querySelectorAll("[data-go]").forEach(b => b.disabled = !I.sel);

async function finish(go) {
  const run = I, p = run.sel, rival = go === "scout-opp", side = new Map(p.side), msg = t => { const m = q("#impMsg"); if (m) m.textContent = t; };
  dlg.querySelectorAll("#impSame input:checked").forEach(c => run.players.find(o => o.id === c.value).side.forEach((s, i) => { if (!side.has(i)) side.set(i, s); }));
  dlg.querySelectorAll("button:not(#impNo),input").forEach(x => x.disabled = true);
  msg("Preparando as partidas…");
  await loadBook();
  const order = [...side.keys()].map(i => run.games[i]).map((g, k) => ({ g, k, c: [...side.values()][k] }))
    .sort((a, b) => b.g.t - a.g.t || b.g.round - a.g.round || a.k - b.k);
  const metas = []; run.stat.bad = 0; let tried = 0;
  for (const x of order) {
    if (metas.length >= MAX) break;
    if (tried++ % 10 === 0) { msg("Preparando as partidas… " + metas.length + " de " + Math.min(order.length, MAX)); await tick(); if (I !== run) return; }
    try { metas.push(toMeta(x.g, x.c, p.name, rival)); } catch (e) { run.stat.bad++; }
  }
  if (!metas.length) return say("Não consegui ler os lances das partidas de " + E(p.name) + ". O arquivo pode estar com defeito.");
  const left = order.length - tried;
  const note = nGames(metas.length) + (metas.length === 1 ? " importada." : " importadas.") + (left > 0 ? " São as mais recentes; o limite é " + MAX + " por vez." : "") +
    (run.stat.bad ? " " + run.stat.bad + (run.stat.bad > 1 ? " ficaram" : " ficou") + " de fora por ter lances ilegíveis." : "");
  I = null; dlg.close();
  if (go === "main") {
    S.userName = p.name; S.src = "pgn"; S.games = metas;
    renderList(); saveGames(); q("#dlMsg").textContent = note;
    if (metas.length === 1) openGame(metas[0]); else { setTab("games"); if (window.innerWidth <= 900) q("#right").scrollIntoView({ behavior: "smooth" }); }
  } else window.scoutGames(metas, p.name, go === "scout-me" ? "me" : "opp", note);
}

dlg.addEventListener("input", e => {
  if (e.target.id === "impQ") return drawList();
  if (e.target.name === "impP") { I.sel = I.players.find(p => p.id === e.target.value); drawSame(); syncGo(); }
});
dlg.addEventListener("click", e => {
  if (e.target.id === "impNo") return dlg.close();
  const go = e.target.closest("[data-go]"); if (go && I && I.sel) finish(go.dataset.go);
});
dlg.addEventListener("close", () => { I = null; dlg.innerHTML = ""; });
})();
