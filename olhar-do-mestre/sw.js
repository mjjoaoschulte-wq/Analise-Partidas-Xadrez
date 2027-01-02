/* Service worker só deste app (escopo /olhar-do-mestre/). Não mexe nas cópias do Analisador:
   apaga apenas caches que começam com "taticas-". Ao publicar, subir o número da VERSAO. */
const VERSAO = "taticas-v1", MOTOR = "taticas-motor-v1";
const BASE = ["./", "./index.html", "./estilo.css", "./app.js", "./dados.js", "./estat.js", "./fontes.js", "./garimpo.js", "./graficos.js", "./motor.js", "./painel.js", "./pecas.js",
  "./relatorio.js", "./tabuleiro.js", "./temas.js", "./treino.js", "./vendor/chess.js", "./manifest.webmanifest", "./arte/capa.jpg", "./arte/cavalo.jpg", "./arte/playfair-700.woff2", "./icons/marca.png", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(BASE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("taticas-") && k !== VERSAO && k !== MOTOR).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const q = e.request, u = new URL(q.url); if (q.method !== "GET") return;
  if (u.origin === location.origin) {
    e.respondWith(fetch(q.url, { cache: "no-cache", credentials: "same-origin" }).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSAO).then(k => k.put(q, c)); } return r; })
      .catch(() => caches.match(q, { ignoreSearch: true }).then(r => r || (q.mode === "navigate" ? caches.match(new URL("./index.html", self.registration.scope).href) : Response.error()))));
  } else if (u.hostname === "unpkg.com" && u.pathname.startsWith("/stockfish@")) {
    e.respondWith(caches.open(MOTOR).then(c => c.match(q).then(h => h || fetch(q).then(r => { if (r.ok) c.put(q, r.clone()); return r; }))));
  }
});
