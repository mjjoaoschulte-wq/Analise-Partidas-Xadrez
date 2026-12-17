/* Instalação como aplicativo (Android e iPhone) */
(function () {
  "use strict";
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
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
