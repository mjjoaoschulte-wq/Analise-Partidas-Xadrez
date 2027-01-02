/* Service worker do Analisador: deixa o app instalável e abre mesmo sem internet.
   - Arquivos do próprio site: busca na rede primeiro (para receber atualizações) e usa a cópia guardada se estiver offline.
   - Stockfish (unpkg): guarda na primeira vez e depois usa a cópia (não muda, versão fixa).
   - Chess.com, Lichess e IA: sempre direto na rede, nunca guardados. */
/* ao publicar, subir o número aqui e em VERSAO no pwa.js (os dois iguais) */
const VERSAO = "xadrez-v10";
const ENGINE = "xadrez-engine-v1";
const BASE = ["./", "./index.html", "./manifest.webmanifest", "./pwa.js", "./adversario.js", "./importar.js", "./aberturas.js",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(BASE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSAO && k !== ENGINE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // "no-cache" confere com o servidor; sem isso o navegador repete a cópia dele por uns 10 minutos depois de publicar
    e.respondWith(fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(VERSAO).then(c => c.put(req, cp)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then(r => r || (req.mode === "navigate" ? caches.match("./index.html") : Response.error()))));
    return;
  }
  if (url.hostname === "unpkg.com" && /\/stockfish@/.test(url.pathname)) {
    e.respondWith(caches.open(ENGINE).then(c => c.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok) c.put(req, r.clone());
      return r;
    }))));
  }
});
