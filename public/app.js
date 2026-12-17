// Comportamentos no navegador: modais, leitor NFC e seletor de período.

// ---------- modais (<dialog>) ----------
document.addEventListener("click", (e) => {
  const abrir = e.target.closest("[data-abrir]");
  if (abrir) {
    const dlg = document.getElementById(abrir.dataset.abrir);
    const menu = abrir.closest(".menu-acoes");
    if (menu) {
      document.body.append(dlg); // o modal não pode ficar dentro do menu que vai fechar
      menu.open = false;
    }
    dlg?.showModal();
  }
  const fechar = e.target.closest("[data-fechar]");
  if (fechar) fechar.closest("dialog")?.close();
});
// clicar fora do modal fecha
document.addEventListener("click", (e) => {
  if (e.target instanceof HTMLDialogElement) e.target.close();
});

// ---------- filtros: no celular, "Filtros" abre e fecha situação/período/ordem ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-alternar-filtros]");
  if (!b) return;
  const aberto = b.closest("form").classList.toggle("aberto");
  b.setAttribute("aria-expanded", String(aberto));
});

// Partes que se ligam a elementos da página. A versão estática troca a página sem
// recarregar e chama window.ativarPagina() de novo a cada troca.
function ativarPagina() {
  // link da tag NFC: endereço completo deste app (na versão estática, com "#")
  for (const campo of document.querySelectorAll("[data-link-tag]")) {
    const base = window.MODO_ESTATICO ? location.origin + location.pathname + "#" : location.origin;
    campo.value = base + campo.dataset.linkTag;
  }
  // ---------- leitor de tag (NFC no Chrome Android, ou código digitado) ----------
  for (const leitor of document.querySelectorAll("[data-leitor]")) {
    const botao = leitor.querySelector("[data-nfc]");
    const status = leitor.querySelector("[data-status]");
    const campo = leitor.querySelector("input");
    const alvo = leitor.querySelector("[data-alvo]");
    if (!("NDEFReader" in window)) continue;

    botao.hidden = false;
    status.textContent = "Toque no botão e encoste a traseira do celular na tag.";
    botao.addEventListener("click", async () => {
      try {
        const leitorNfc = new NDEFReader();
        await leitorNfc.scan();
        status.textContent = "Lendo… encoste o celular na tag.";
        alvo.classList.add("lendo");
        botao.hidden = true;
        leitorNfc.onreading = (ev) => {
          campo.value = ev.serialNumber; // ex.: 04:aa:bb:cc
          alvo.classList.replace("lendo", "lido");
          navigator.vibrate?.(80);
          leitor.closest("form").requestSubmit();
        };
        leitorNfc.onreadingerror = () => (status.textContent = "Não deu para ler essa tag. Tente de novo ou digite o código.");
      } catch (erro) {
        status.textContent =
          erro.name === "NotAllowedError" ? "Permita o uso de NFC no navegador para ler a tag." : "NFC indisponível. Ligue o NFC do celular ou digite o código.";
      }
    });
  }

  // ---------- seletor de período (um campo, calendário com início e fim) ----------
  const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const deIso = (s) => {
    const [a, m, d] = s.split("-").map(Number);
    return new Date(a, m - 1, d);
  };
  const br = (s) => s.split("-").reverse().join("/");
  const somaDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

  for (const caixa of document.querySelectorAll(".periodo")) {
    const [campoDe, campoAte] = caixa.querySelectorAll("input");
    const rotulo = caixa.dataset.rotulo;
    let mes = campoDe.value ? deIso(campoDe.value) : new Date();
    mes = new Date(mes.getFullYear(), mes.getMonth(), 1);

    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "campo periodo-botao";
    botao.setAttribute("aria-haspopup", "dialog");
    const painel = document.createElement("div");
    painel.className = "periodo-painel";
    painel.setAttribute("role", "dialog");
    painel.setAttribute("aria-label", rotulo);
    painel.hidden = true;
    caixa.append(botao, painel);

    function atualizarBotao() {
      const de = campoDe.value;
      const ate = campoAte.value;
      const texto = de ? `${br(de)} – ${ate ? br(ate) : "…"}` : rotulo;
      botao.innerHTML = `<svg class="icone apagado" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg><span class="periodo-texto${de ? "" : " apagado"}"></span>${de ? '<span class="periodo-limpar" role="button" aria-label="Limpar período">×</span>' : ""}`;
      botao.querySelector(".periodo-texto").textContent = texto;
      botao.setAttribute("aria-label", de ? `${rotulo}: ${texto}` : rotulo);
    }

    function desenhar() {
      const de = campoDe.value;
      const ate = campoAte.value;
      const inicio = somaDias(mes, -mes.getDay());
      const hoje = iso(new Date());
      let dias = "";
      for (let i = 0; i < 42; i++) {
        const d = somaDias(inicio, i);
        const dia = iso(d);
        const classes = ["dia"];
        if (dia === de || dia === ate) classes.push("ponta");
        else if (de && ate && dia > de && dia < ate) classes.push("dentro");
        if (d.getMonth() !== mes.getMonth()) classes.push("fora");
        if (dia === hoje) classes.push("hoje");
        dias += `<button type="button" class="${classes.join(" ")}" data-dia="${dia}" aria-label="${br(dia)}">${d.getDate()}</button>`;
      }
      painel.innerHTML = `
        <div class="periodo-mes"><button type="button" data-mes="-1" aria-label="Mês anterior">‹</button>
          <b>${MESES[mes.getMonth()]} ${mes.getFullYear()}</b><button type="button" data-mes="1" aria-label="Próximo mês">›</button></div>
        <div class="periodo-semana">${["D", "S", "T", "Q", "Q", "S", "S"].map((s) => `<span>${s}</span>`).join("")}</div>
        <div class="periodo-dias">${dias}</div>
        <div class="periodo-atalhos">
          <button type="button" data-atalho="-7">Últimos 7 dias</button><button type="button" data-atalho="-30">Últimos 30 dias</button>
          <button type="button" data-atalho="7">Próximos 7 dias</button><button type="button" data-atalho="30">Próximos 30 dias</button>
        </div>
        ${de && !ate ? '<p class="periodo-dica">Escolha a data final.</p>' : ""}`;
    }

    botao.addEventListener("click", (e) => {
      if (e.target.closest(".periodo-limpar")) {
        campoDe.value = campoAte.value = "";
        atualizarBotao();
        return;
      }
      painel.hidden = !painel.hidden;
      if (!painel.hidden) desenhar();
    });

    painel.addEventListener("click", (e) => {
      const alvo = e.target.closest("button");
      if (!alvo) return;
      if (alvo.dataset.mes) {
        mes = new Date(mes.getFullYear(), mes.getMonth() + Number(alvo.dataset.mes), 1);
      } else if (alvo.dataset.atalho) {
        const n = Number(alvo.dataset.atalho);
        const hoje = new Date();
        campoDe.value = iso(n < 0 ? somaDias(hoje, n) : hoje);
        campoAte.value = iso(n < 0 ? hoje : somaDias(hoje, n));
        painel.hidden = true;
      } else if (alvo.dataset.dia) {
        const dia = alvo.dataset.dia;
        if (!campoDe.value || campoAte.value) {
          campoDe.value = dia;
          campoAte.value = "";
        } else {
          if (dia < campoDe.value) [campoDe.value, campoAte.value] = [dia, campoDe.value];
          else campoAte.value = dia;
          painel.hidden = true;
        }
      }
      atualizarBotao();
      if (!painel.hidden) desenhar();
    });

    document.addEventListener("click", (e) => {
      // composedPath: o dia clicado pode já ter sido redesenhado (saiu do DOM)
      if (!e.composedPath().includes(caixa)) painel.hidden = true;
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") painel.hidden = true;
    });
    atualizarBotao();
  }
}
ativarPagina();
window.ativarPagina = ativarPagina;

// ---------- copiar (link da tag) ----------
document.addEventListener("click", async (e) => {
  const botao = e.target.closest("[data-copiar]");
  if (!botao) return;
  const campo = botao.parentElement.querySelector("input");
  try {
    await navigator.clipboard.writeText(campo.value);
  } catch {
    campo.select(); // sem permissão de copiar: deixa selecionado para copiar à mão
    document.execCommand?.("copy");
  }
  botao.textContent = "Copiado";
  setTimeout(() => (botao.textContent = "Copiar"), 2000);
});

// ---------- troca: flag "Peça não listada" troca a lista pelos campos da peça nova ----------
document.addEventListener("change", (e) => {
  const flag = e.target.closest("[data-nao-listada]");
  if (!flag) return;
  const form = flag.form;
  const lista = form.querySelector("[data-escolha-tipo]");
  const caixa = form.querySelector("[data-novo-tipo]");
  caixa.hidden = caixa.disabled = !flag.checked; // desabilitado: não valida nem envia
  lista.disabled = flag.checked;
  lista.closest("label").classList.toggle("apagado", flag.checked);
  if (flag.checked) caixa.querySelector("input").focus();
});

// ---------- menu de ações (⋯): posiciona na tela e fecha ao clicar fora ----------
document.addEventListener("toggle", (e) => {
  const menu = e.target;
  if (!menu.classList?.contains("menu-acoes") || !menu.open) return;
  document.querySelectorAll(".menu-acoes[open]").forEach((m) => m !== menu && (m.open = false));
  const lista = menu.querySelector(".menu-acoes-lista");
  const r = menu.querySelector("summary").getBoundingClientRect();
  lista.style.right = `${document.documentElement.clientWidth - r.right}px`;
  const abaixo = window.innerHeight - r.bottom > lista.offsetHeight + 16;
  lista.style.top = abaixo ? `${r.bottom + 4}px` : "";
  lista.style.bottom = abaixo ? "" : `${window.innerHeight - r.top + 4}px`;
}, true);
document.addEventListener("click", (e) => {
  document.querySelectorAll(".menu-acoes[open]").forEach((m) => !m.contains(e.target) && (m.open = false));
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.querySelectorAll(".menu-acoes[open]").forEach((m) => (m.open = false));
});
window.addEventListener("scroll", () => document.querySelectorAll(".menu-acoes[open]").forEach((m) => (m.open = false)), true);
