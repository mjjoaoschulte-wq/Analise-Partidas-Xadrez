/* Instalação como aplicativo (Android e iPhone) */
(function () {
  "use strict";
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {}));
  }

  /* Versão nova: o app instalado costuma voltar da memória sem recarregar. Ao abrir e ao voltar para ele,
     compara com a versão publicada e oferece atualizar (recarregar não mexe no que está salvo no aparelho). */
  const VERSAO = "xadrez-v10";   // igual ao do sw.js
  let visto = 0;
  async function conferir() {
    if (document.visibilityState !== "visible" || Date.now() - visto < 60000 || document.getElementById("novaVersao")) return;
    visto = Date.now();
    try {
      const m = /const VERSAO = "([^"]+)"/.exec(await (await fetch("sw.js", { cache: "no-store" })).text());
      if (m && m[1] !== VERSAO) avisar();
    } catch (e) { visto = 0; /* sem internet: confere na próxima vez */ }
  }
  function avisar() {
    const d = document.createElement("div");
    d.id = "novaVersao"; d.setAttribute("role", "status");
    d.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;display:flex;align-items:center;gap:10px;max-width:480px;margin:auto;padding:10px 14px;border-radius:12px;background:#3a3733;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.5);font-size:15px";
    d.innerHTML = '<span style="flex:1">Há uma versão nova do app.</span><button class="btn" type="button">Atualizar</button><button class="iconbtn" type="button" aria-label="Agora não">✕</button>';
    const b = d.querySelectorAll("button");
    b[0].onclick = () => location.reload();
    b[1].onclick = () => d.remove();
    document.body.appendChild(d);
  }
  if (window.isSecureContext) {
    window.addEventListener("load", conferir);
    document.addEventListener("visibilitychange", conferir);
    window.addEventListener("pageshow", conferir);
  }
  document.addEventListener("DOMContentLoaded", () => {
    const d = document.getElementById("aiDlg"); if (!d) return;
    const p = document.createElement("p");
    p.className = "muted"; p.style.cssText = "margin:12px 0 0;font-size:12px"; p.textContent = "Versão do app: " + VERSAO.replace("xadrez-v", "");
    d.appendChild(p);
  });
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (standalone) { document.documentElement.classList.add("app-instalado"); return; }
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  let prompt = null;

  function botao() {
    let b = document.getElementById("instBtn");
    if (b) return b;
    const ai = document.getElementById("aiBtn");
    if (!ai) return null;
    b = document.createElement("button");
    b.id = "instBtn"; b.type = "button"; b.className = "iconbtn";
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3h2v9.2l3.3-3.3 1.4 1.4L12 16 6.3 10.3l1.4-1.4 3.3 3.3zM5 18h14v2H5z"/></svg>Instalar';
    b.addEventListener("click", instalar);
    ai.parentNode.insertBefore(b, ai);
    return b;
  }

  function ajuda(html) {
    let d = document.getElementById("instDlg");
    if (!d) {
      d = document.createElement("dialog");
      d.id = "instDlg"; d.setAttribute("aria-labelledby", "instTitle");
      document.body.appendChild(d);
    }
    d.innerHTML = '<h2 id="instTitle">Instalar no celular</h2>' + html +
      '<div style="text-align:right;margin-top:14px"><button class="btn" type="button" id="instOk">Entendi</button></div>';
    d.querySelector("#instOk").onclick = () => d.close();
    d.showModal();
  }

  async function instalar() {
    if (prompt) {
      prompt.prompt();
      const r = await prompt.userChoice.catch(() => null);
      prompt = null;
      if (r && r.outcome === "accepted") { const b = document.getElementById("instBtn"); if (b) b.remove(); }
      return;
    }
    if (ios) {
      ajuda('<ol style="padding-left:20px;line-height:1.7">' +
        '<li>Abra este site no <b>Safari</b> (no Chrome do iPhone também funciona pelo mesmo botão).</li>' +
        '<li>Toque no botão <b>Compartilhar</b> (o quadrado com a seta para cima).</li>' +
        '<li>Role e toque em <b>Adicionar à Tela de Início</b>, depois em <b>Adicionar</b>.</li></ol>' +
        '<p class="muted">O ícone do cavalo aparece na tela inicial e o app abre em tela cheia, sem a barra do navegador.</p>');
    } else {
      ajuda('<ol style="padding-left:20px;line-height:1.7">' +
        '<li>Abra este site no <b>Chrome</b>.</li>' +
        '<li>Toque no menu <b>⋮</b> (três pontos, no canto de cima).</li>' +
        '<li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li></ol>' +
        '<p class="muted">O ícone do cavalo aparece junto com os seus outros aplicativos.</p>');
    }
  }

  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); prompt = e; botao(); });
  window.addEventListener("appinstalled", () => { const b = document.getElementById("instBtn"); if (b) b.remove(); });
  document.addEventListener("DOMContentLoaded", () => { if (ios || android) botao(); });
})();
