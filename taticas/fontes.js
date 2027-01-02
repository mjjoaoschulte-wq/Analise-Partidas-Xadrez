/* Partidas públicas do Chess.com e do Lichess, pelo nick. */
const cab = pgn => { const h = {}, re = /\[(\w+)\s+"([^"]*)"\]/g; let m; while ((m = re.exec(pgn))) h[m[1]] = m[2]; return h; };
function abertura(h) {
  if (h.Opening && h.Opening !== "?") return h.Opening;
  if (h.ECOUrl) { let s = h.ECOUrl.split("/").pop() || ""; try { s = decodeURIComponent(s); } catch (e) { /* fica como veio */ } return s.replace(/-\d.*$/, "").replace(/-/g, " ").trim(); }
  return h.ECO || "";
}
function ritmo(tc) {
  if (!tc || tc === "-") return ""; if (tc.includes("/")) return "diária";
  const [b, i] = tc.split("+").map(Number), t = (b || 0) + 40 * (i || 0);
  return t < 180 ? "bullet" : t < 480 ? "blitz" : t < 1500 ? "rápida" : "clássica";
}
function jogo(x, key, nick) {
  const h = cab(x.pgn), u = nick.toLowerCase(), cor = (h.White || "").toLowerCase() === u ? "w" : (h.Black || "").toLowerCase() === u ? "b" : null;
  if (!cor || (h.FEN && !/^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w KQkq/.test(h.FEN))) return null;
  const r = h.Result || "*";
  return { id: key + "|" + x.id, jogador: key, pgn: x.pgn, url: x.url, cor, t: x.t,
    nome: cor === "w" ? h.White : h.Black, opp: (cor === "w" ? h.Black : h.White) || "?", elo: (cor === "w" ? h.WhiteElo : h.BlackElo) || "", oppElo: (cor === "w" ? h.BlackElo : h.WhiteElo) || "",
    res: r === "1/2-1/2" ? "e" : r === "*" ? "?" : (r === "1-0") === (cor === "w") ? "v" : "d", ritmo: ritmo(h.TimeControl), abertura: abertura(h), feito: 0 };
}
async function json(url) { const r = await fetch(url); if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; throw e; } return r.json(); }
const RC = { bullet: "bullet", blitz: "blitz", rapida: "rapid", diaria: "daily" };
const RL = { bullet: "ultraBullet,bullet", blitz: "blitz", rapida: "rapid", classica: "classical", diaria: "correspondence" };

async function chesscom(nick, n, rit, tem, msg) {
  let a;
  try { a = await json("https://api.chess.com/pub/player/" + encodeURIComponent(nick.toLowerCase()) + "/games/archives"); }
  catch (e) { if (e.status === 404) throw new Error("Não achei “" + nick + "” no Chess.com. Confira se o nick está certo."); throw e; }
  const meses = a.archives || [], out = [];
  for (let i = meses.length - 1, k = 0; i >= 0 && out.length < n && k < 48; i--, k++) {
    msg("Lendo " + meses[i].slice(-2) + "/" + meses[i].slice(-7, -3) + "… " + out.length + " de " + n);
    const gs = ((await json(meses[i])).games || []).filter(g => g.rules === "chess" && g.pgn && (!rit || g.time_class === RC[rit])).sort((x, y) => y.end_time - x.end_time);
    for (const g of gs) { const id = "cc:" + String(g.url).split("/").pop(); if (!tem.has(id) && out.length < n) out.push({ id, pgn: g.pgn, url: g.url, t: g.end_time * 1000 }); }
  }
  return out;
}
async function lichess(nick, n, rit, tem, msg) {
  msg("Lendo as partidas do Lichess…");
  const perf = rit ? RL[rit] : Object.values(RL).join(",");
  const r = await fetch("https://lichess.org/api/games/user/" + encodeURIComponent(nick) + "?max=" + Math.min(1000, n + tem.size) + "&pgnInJson=true&opening=true&clocks=true&evals=false&perfType=" + perf,
    { headers: { Accept: "application/x-ndjson" } });
  if (r.status === 404) throw new Error("Não achei “" + nick + "” no Lichess. Confira se o nick está certo.");
  if (r.status === 429) throw new Error("O Lichess pediu uma pausa. Espere um minuto e tente de novo.");
  if (!r.ok) throw new Error("HTTP " + r.status);
  return (await r.text()).split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(g => g.pgn && (!g.variant || g.variant === "standard"))
    .map(g => ({ id: "li:" + g.id, pgn: g.pgn, url: "https://lichess.org/" + g.id, t: g.lastMoveAt || g.createdAt })).filter(g => !tem.has(g.id)).slice(0, n);
}
/* busca n partidas que ainda não estão no app */
export async function buscarPartidas({ site, nick, n, rit, tem, msg }) {
  const key = site + ":" + nick.toLowerCase();
  let raw;
  try { raw = await (site === "li" ? lichess : chesscom)(nick, n, rit, tem, msg); }
  catch (e) {
    if (/fetch|network|load failed/i.test(e.message || "")) throw new Error("Não consegui falar com o " + (site === "li" ? "Lichess" : "Chess.com") + ". Confira a internet e tente de novo.");
    if (/^HTTP 4(03|29)/.test(e.message)) throw new Error("O " + (site === "li" ? "Lichess" : "Chess.com") + " recusou o pedido agora. Espere um minuto e tente de novo.");
    throw e;
  }
  return raw.map(x => jogo(x, key, nick)).filter(Boolean);
}
export const SITE = { cc: "Chess.com", li: "Lichess" };
