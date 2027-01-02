/* Tudo fica guardado no aparelho, em um banco próprio ("minhas-taticas").
   O Analisador de partidas usa outro lugar, então um app não mexe nos dados do outro. */
const BANCO = "minhas-taticas", LOJAS = { jogadores: "key", jogos: "id", taticas: "id", tentativas: "id" };
let db = null;
export const D = { jogadores: [], jogos: [], taticas: [], tentativas: [] };

const abrir = () => new Promise((ok, err) => {
  const r = indexedDB.open(BANCO, 1);
  r.onupgradeneeded = () => { for (const l in LOJAS) if (!r.result.objectStoreNames.contains(l)) r.result.createObjectStore(l, { keyPath: LOJAS[l] }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error);
});
const tx = (lojas, modo, f) => new Promise((ok, err) => {
  const t = db.transaction(lojas, modo); const v = f(t);
  t.oncomplete = () => ok(v && "result" in v ? v.result : undefined); t.onerror = t.onabort = () => err(t.error || new Error("não foi possível gravar"));
});
export let aviso = { gravar: null };
export async function carregar() {
  try {
    db = await abrir();
    for (const l in LOJAS) D[l] = await tx([l], "readonly", t => t.objectStore(l).getAll());
    D.tentativas.sort((a, b) => a.t - b.t);
  } catch (e) { db = null; return false; }
  return true;
}
export async function salvar(loja, itens) {
  const v = Array.isArray(itens) ? itens : [itens], k = LOJAS[loja];
  for (const x of v) { const i = D[loja].findIndex(y => y[k] === x[k]); if (i < 0) D[loja].push(x); else D[loja][i] = x; }
  if (!db) return;
  try { await tx([loja], "readwrite", t => { const s = t.objectStore(loja); v.forEach(x => s.put(x)); }); }
  catch (e) { if (aviso.gravar) aviso.gravar(e); }
}
export async function apagarJogador(key) {
  const fora = {};
  for (const l of ["jogos", "taticas", "tentativas"]) { fora[l] = D[l].filter(x => x.jogador === key).map(x => x.id); D[l] = D[l].filter(x => x.jogador !== key); }
  fora.jogadores = [key]; D.jogadores = D.jogadores.filter(x => x.key !== key);
  if (db) await tx(Object.keys(LOJAS), "readwrite", t => { for (const l in fora) fora[l].forEach(id => t.objectStore(l).delete(id)); });
}
export const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- cópia de segurança ---------- */
export const exportar = () => JSON.stringify({ app: BANCO, versao: 1, em: new Date().toISOString(), ...D });
export async function importar(txt) {
  let j; try { j = JSON.parse(txt); } catch (e) { throw new Error("Esse arquivo não é uma cópia deste app."); }
  if (!j || j.app !== BANCO || !Array.isArray(j.jogadores)) throw new Error("Esse arquivo não é uma cópia deste app.");
  let n = 0;
  for (const l in LOJAS) {
    const k = LOJAS[l], tem = new Map(D[l].map(x => [x[k], x]));
    // não apaga nada: entra o que falta; quando há nos dois, fica o que foi treinado por último
    const entra = (j[l] || []).filter(x => x && typeof x[k] === "string" && (!tem.has(x[k]) ||
      (l === "taticas" && (x.ultima || 0) > (tem.get(x[k]).ultima || 0)) || (l === "jogos" && x.feito && !tem.get(x[k]).feito) ||
      (l === "jogadores" && (x.nt || 0) > (tem.get(x[k]).nt || 0))));
    if (l === "taticas") n = entra.length;
    if (entra.length) await salvar(l, entra);
  }
  D.tentativas.sort((a, b) => a.t - b.t);
  return n;
}
const LS = "mt-";
export const pref = {
  get(k, d) { try { const v = localStorage.getItem(LS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) { /* sem espaço: só não lembra */ } }
};
