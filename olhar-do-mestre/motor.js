/* Stockfish no navegador, com fila: o treino passa na frente da busca de táticas. */
import { Chess } from "./vendor/chess.js";

const MOTORES = [
  { js: "https://unpkg.com/stockfish@19.0.1/bin/stockfish-19-lite-single.js", wasm: "https://unpkg.com/stockfish@19.0.1/bin/stockfish-19-lite-single.wasm" },
  { js: "https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js" }
];

/* chance de vitória em % (fórmula do Lichess); e = { c } centipeões ou { m } mate, do lado que joga */
export function chance(e) {
  if (!e) return 50;
  if (e.m != null) return e.m > 0 ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, e.c));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
export function terminal(fen) { // avaliação de quem joga, quando a partida acabou
  const c = new Chess(fen);
  if (c.isCheckmate()) return { c: null, m: -0.1, fim: "mate", pv: [] };
  if (c.isStalemate() || c.isInsufficientMaterial()) return { c: 0, m: null, fim: "empate", pv: [] };
  return null;
}

export const Motor = {
  w: null, fila: [], rodando: false, linha: null, _carga: null,
  async abrir(m) {
    const r = await fetch(m.js); if (!r.ok) throw new Error("HTTP " + r.status);
    const url = URL.createObjectURL(new Blob([await r.text()], { type: "text/javascript" }));
    return new Promise((ok, err) => {
      let w; try { w = new Worker(m.wasm ? url + "#" + encodeURIComponent(m.wasm) : url); } catch (e) { return err(e); }
      const lim = setTimeout(() => { w.terminate(); err(new Error("tempo esgotado")); }, 30000);
      w.onmessage = ev => {
        const l = String(ev.data || "");
        if (l.includes("uciok")) { w.postMessage("setoption name MultiPV value 2"); w.postMessage("isready"); }
        else if (l.includes("readyok")) { clearTimeout(lim); ok(w); }
      };
      w.onerror = () => { clearTimeout(lim); w.terminate(); err(new Error("o motor não abriu")); };
      w.postMessage("uci");
    });
  },
  carregar() {
    if (this.w) return Promise.resolve();
    if (!this._carga) this._carga = (async () => {
      let ult;
      for (const m of MOTORES) { try { this.w = await this.abrir(m); break; } catch (e) { ult = e; } }
      if (!this.w) throw new Error("Não consegui carregar a Stockfish (" + (ult && ult.message) + "). Confira a internet.");
      this.w.onmessage = ev => this.linha && this.linha(String(ev.data || ""));
      this.w.onerror = () => this.reiniciar();
    })().finally(() => { this._carga = null; });
    return this._carga;
  },
  reiniciar() { // o motor caiu: a busca em andamento falha e a próxima abre outro
    const f = this._falha; try { this.w && this.w.terminate(); } catch (e) { /* já fechado */ }
    this.w = null; this.linha = null; if (f) f(new Error("o motor parou"));
  },
  /* { prof, ms, urgente } -> { c, m, pv, c2, m2, pv2, est } ; est = profundidade em que o melhor lance se firmou */
  buscar(fen, o) {
    return new Promise((ok, err) => {
      const t = { fen, o, ok, err };
      if (o.urgente) this.fila.unshift(t); else this.fila.push(t);
      this.girar();
    });
  },
  async girar() {
    if (this.rodando) return; this.rodando = true;
    while (this.fila.length) {
      const t = this.fila.shift();
      try { await this.carregar(); t.ok(await this.uma(t.fen, t.o)); } catch (e) { t.err(e); }
    }
    this.rodando = false;
  },
  uma(fen, o) {
    return new Promise((ok, err) => {
      const L = {}; let est = 1, ult = "", t1, t2;
      const fim = () => { clearTimeout(t1); clearTimeout(t2); this.linha = null; this._falha = null; };
      this._falha = e => { fim(); err(e); };
      this.linha = l => {
        if (l.startsWith("info") && l.includes(" pv ") && l.includes(" score ") && !/ (lower|upper)bound/.test(l)) {
          const t = l.split(" "), at = k => t[t.indexOf(k) + 1], mpv = t.includes("multipv") ? +at("multipv") : 1, s = t.indexOf("score");
          const pv = t.slice(t.indexOf("pv") + 1, t.indexOf("pv") + 13);
          L[mpv] = { c: t[s + 1] === "cp" ? +t[s + 2] : null, m: t[s + 1] === "mate" ? +t[s + 2] : null, pv };
          if (mpv === 1 && pv[0] !== ult) { ult = pv[0]; est = +at("depth") || 1; }
        } else if (l.startsWith("bestmove")) {
          fim(); const b = l.split(" ")[1], a = L[1] || { c: 0, m: null, pv: [b] }, d = L[2];
          ok({ c: a.c, m: a.m, pv: a.pv, c2: d ? d.c : null, m2: d ? d.m : null, pv2: d ? d.pv : null, est });
        }
      };
      this.w.postMessage("position fen " + fen);
      this.w.postMessage("go depth " + o.prof);
      t1 = setTimeout(() => this.w && this.w.postMessage("stop"), o.ms);
      t2 = setTimeout(() => this.reiniciar(), o.ms + 15000);
    });
  }
};
export const segunda = r => r.pv2 ? { c: r.c2, m: r.m2 } : null;
