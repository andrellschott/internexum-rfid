// Peças visuais reaproveitadas em todas as telas: layout, grade, cartão, filtros, modal, leitor de tag.
import { html, cru } from "./html.js";

// ---------- ícones (traços no estilo Lucide) ----------

const ICONES = {
  painel: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  ler: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
  historico: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  maquina: '<path d="M2 20h20M4 20V10l5 3V10l5 3V6l6 4v10"/>',
  tipos: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  posicao: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  usuarios: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  seta: '<path d="m9 18 6-6-6-6"/>',
  voltar: '<path d="m15 18-6-6 6-6"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  opcoes: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  calendario: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  alerta: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  filtro: '<path d="M3 5h18M6 12h12M10 19h4"/>',
  fechar: '<path d="M18 6 6 18M6 6l12 12"/>',
  nfc: '<path d="M6 8.3a6 6 0 0 1 0 7.4M9.5 5.5a10 10 0 0 1 0 13M13 3a14 14 0 0 1 0 18"/>',
};
export const icone = (nome, classe = "icone") =>
  cru(`<svg class="${classe}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[nome]}</svg>`);

// ---------- layout ----------

const MENU_OPERACAO = [
  ["/painel", "Painel", "painel"],
  ["/ler", "Ler tag", "ler"],
  ["/historico", "Histórico", "historico"],
];
const MENU_GESTAO = [
  ["/gestor/maquinas", "Cadastro de máquinas", "maquina"],
  ["/gestor/tipos", "Tipos de peça", "tipos"],
  ["/gestor/posicoes", "Posições", "posicao"],
  ["/gestor/usuarios", "Usuários", "usuarios"],
];

const iniciais = (nome) => nome.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

/** Menu inferior do celular: Ler fica no centro, em destaque. */
function barraInferior(url) {
  const naPagina = (p) => url.split("?")[0] === p;
  const item = (href, rotulo, ic, ativo, extra = "", classe = "") =>
    html`<a href="${href}" class="${classe}${ativo ? " ativo" : ""}" ${ativo ? html`aria-current="page"` : ""}><span class="barra-icone">${icone(ic)}${extra}</span><span>${rotulo}</span></a>`;
  return html`<nav class="barra-inferior" aria-label="Navegação">
    ${item("/painel", "Início", "painel", naPagina("/painel"))}
    ${item("/historico", "Histórico", "historico", naPagina("/historico"))}
    <a href="/ler" class="barra-ler${naPagina("/ler") ? " ativo" : ""}" aria-label="Ler tag"><span class="barra-ler-circulo">${icone("nfc")}</span><span>Ler tag</span></a>
    ${item("/perfil", "Perfil", "perfil", naPagina("/perfil"))}
  </nav>`;
}

export function pagina({ titulo, usuario, atual, url = atual ?? "", conteudo, mensagem }) {
  const item = ([href, rotulo, ic]) =>
    html`<a href="${href}" class="menu-item${atual?.startsWith(href) ? " ativo" : ""}">${icone(ic)}<span>${rotulo}</span></a>`;
  return html`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${titulo ? `${titulo} · ` : ""}Internexum RFID</title>
  <link rel="icon" href="/icon-192.png" />
  <link rel="stylesheet" href="/estilo.css" />
  <script src="/app.js" defer></script>
</head>
<body>
  ${usuario
    ? html`<aside class="menu-lateral" aria-label="Menu lateral">
      <a href="/painel" class="marca"><img src="/logo-internexum.webp" alt="" /><span>Internexum RFID</span></a>
      <p class="menu-secao">Operação</p>
      ${MENU_OPERACAO.map(item)}
      ${usuario.papel === "GESTOR" ? html`<p class="menu-secao">Gestão</p>${MENU_GESTAO.map(item)}` : ""}
      <div class="menu-usuario">
        <span class="avatar">${iniciais(usuario.nome)}</span>
        <span class="menu-usuario-nome"><b>${usuario.nome}</b><small>${usuario.papel === "GESTOR" ? "Gestor" : "Técnico"}</small></span>
        <form method="post" action="/sair"><button class="botao-icone" aria-label="Sair">${icone("sair")}</button></form>
      </div>
    </aside>`
    : ""}
  <main class="${usuario ? "conteudo" : "conteudo-solto"}">
    ${mensagem ? html`<p class="aviso ${mensagem.tipo}" role="${mensagem.tipo === "erro" ? "alert" : "status"}">${mensagem.texto}</p>` : ""}
    ${conteudo}
  </main>
  ${usuario ? barraInferior(url) : ""}
</body>
</html>`;
}

/** Título da página, caminho (Operação / Painel) e botão de ação à direita. */
/**
 * Topo da tela. No celular, a barra (voltar, se houver, e título) fica fixa no alto como
 * num aplicativo, e a ação desce para o conteúdo; no computador, tudo numa linha.
 */
export function cabecalho({ titulo, caminho, acao, voltar }) {
  return html`<header class="cabecalho">
    <div class="cabecalho-barra">
      ${voltar ? html`<a href="${voltar}" class="botao-icone voltar" aria-label="Voltar">${icone("voltar")}</a>` : ""}
      <div class="cabecalho-texto"><h1>${titulo}</h1>${caminho ? html`<p class="caminho">${caminho}</p>` : ""}</div>
    </div>
    ${acao ? html`<div class="cabecalho-acao">${acao}</div>` : ""}
  </header>`;
}

// ---------- pequenos ----------

export const chip = (t) => (t ? html`<span class="chip">${t}</span>` : "");

const ROTULO_SITUACAO = { vencido: "Vencida", vencendo: "Vence em breve", em_dia: "Em dia", vazia: "Sem peça" };
export const situacao = (s) => html`<span class="situacao ${s}"><i></i>${ROTULO_SITUACAO[s]}</span>`;
export const OPCOES_SITUACAO = [
  ["vencido", "Vencida"],
  ["vencendo", "Vence em breve"],
  ["em_dia", "Em dia"],
];

/** Dias restantes num selo; negativo vira "−N". */
export const seloDias = (dias, s) => (dias === null ? "" : html`<span class="selo ${s}">${dias < 0 ? `−${-dias}` : dias}</span>`);

export const cadastroAtivo = (ativo) => (ativo ? "Ativa" : html`<span class="inativa">Inativa</span>`);

export function indicador(rotulo, valor, cor, href) {
  const corpo = html`<span class="indicador-rotulo"><i class="bolinha ${cor}"></i>${rotulo}</span><b>${valor}</b>`;
  return href ? html`<a class="cartao indicador" href="${href}">${corpo}</a>` : html`<div class="cartao indicador">${corpo}</div>`;
}

export const vazio = (msg) => html`<p class="vazio">${msg}</p>`;

// ---------- grade (computador) + cartões (celular) ----------

/**
 * Mesma lista em dois formatos: tabela a partir de 900px, cartões abaixo disso.
 * colunas: [{ titulo, valor: (item) => conteúdo, acoes?: true }]
 * cartao: (item) => { titulo, codigo, lateral, href, campos: [[rotulo, valor]], acoes }
 */
export function grade({ itens, colunas, cartao, linha, vazioMsg = "Nenhum registro." }) {
  if (itens.length === 0) return vazio(vazioMsg);
  return html`<div class="tabela-caixa so-computador"><table>
      <thead><tr>${colunas.map((c) => html`<th class="${c.acoes ? "col-acoes" : ""}">${c.acoes ? html`<span class="sr">Ações</span>` : c.titulo}</th>`)}</tr></thead>
      <tbody>${itens.map((i) => html`<tr>${colunas.map((c) => html`<td class="${c.acoes ? "col-acoes" : ""}">${c.valor(i)}</td>`)}</tr>`)}</tbody>
    </table></div>
    ${linha
      ? html`<ul class="lista-movel so-celular">${itens.map((i) => linhaMovel(linha(i)))}</ul>`
      : html`<ul class="cartoes so-celular">${itens.map((i) => cartaoMovel(cartao(i)))}</ul>`}`;
}

export function cartaoMovel({ titulo, codigo, lateral, href, campos = [], acoes }) {
  const corpo = html`<div class="cartao-topo"><p class="cartao-titulo">${titulo} ${codigo ? chip(codigo) : ""}</p>${lateral ?? ""}${href ? icone("seta", "icone apagado") : ""}</div>
    ${campos.length ? html`<dl class="cartao-campos">${campos.map(([r, v]) => html`<div><dt>${r}</dt><dd>${v}</dd></div>`)}</dl>` : ""}
    ${acoes ? html`<div class="cartao-acoes">${acoes}</div>` : ""}`;
  return html`<li>${href ? html`<a class="cartao cartao-movel" href="${href}">${corpo}</a>` : html`<div class="cartao cartao-movel">${corpo}</div>`}</li>`;
}

/**
 * Linha compacta da lista do celular: título e um destaque à direita, depois até
 * duas linhas de apoio em cinza. Tudo dentro de um único cartão, separado por linhas finas.
 */
export function linhaMovel({ titulo, direita, linhas = [], href }) {
  const corpo = html`<div class="linha-topo"><span class="linha-titulo">${titulo}</span>${direita ? html`<span class="linha-direita">${direita}</span>` : ""}</div>
    ${linhas.filter(Boolean).map((l) => html`<p class="linha-apoio">${l}</p>`)}`;
  return html`<li>${href ? html`<a class="linha" href="${href}">${corpo}${icone("seta", "icone linha-seta")}</a>` : html`<div class="linha">${corpo}</div>`}</li>`;
}

/** Botão "Detalhes" das grades. */
export const botaoDetalhes = (href, rotulo) =>
  html`<a class="botao-grade" href="${href}" aria-label="Ver detalhes de ${rotulo}">Detalhes${icone("seta", "icone pequeno")}</a>`;

// ---------- filtros ----------

/**
 * Barra de filtros padrão: busca, situação e período (cada um opcional), enviada por GET.
 */
export function filtros({ acao, q, placeholder, situacao: sit, periodo, extra }) {
  const ativos = [sit?.valor, periodo?.de || periodo?.ate].filter(Boolean).length;
  const preenchido = q || ativos;
  const temMais = sit || periodo || extra;
  // No celular: busca + botão "Filtros" (abre situação, período e ordem). No computador: tudo numa linha.
  return html`<form method="get" action="${acao}" class="filtros${ativos ? " aberto" : ""}" role="search">
    <div class="filtros-linha">
      <label class="campo-busca">${icone("busca")}<span class="sr">Buscar</span><input name="q" value="${q}" placeholder="${placeholder}" enterkeyhint="search" /></label>
      ${temMais
        ? html`<button type="button" class="botao-filtros so-celular" data-alternar-filtros aria-expanded="${ativos ? "true" : "false"}">${icone("filtro")}<span>Filtros</span>${ativos ? html`<b class="contador">${ativos}</b>` : ""}</button>`
        : html`<button class="botao secundario so-celular">Buscar</button>`}
    </div>
    ${temMais
      ? html`<div class="filtros-mais">
      ${sit
        ? html`<label><span class="sr">Situação</span><select name="situacao" class="campo">
            <option value="">Situação</option>
            ${sit.opcoes.map(([v, r]) => html`<option value="${v}" ${sit.valor === v ? cru("selected") : ""}>${r}</option>`)}
          </select></label>`
        : ""}
      ${periodo
        ? html`<div class="periodo" data-rotulo="${periodo.rotulo ?? "Período"}">
            <input type="hidden" name="de" value="${periodo.de}" /><input type="hidden" name="ate" value="${periodo.ate}" />
          </div>`
        : ""}
      ${extra ?? ""}
      <button class="botao primario botao-filtrar">Filtrar</button>
      ${preenchido ? html`<a class="link-limpar" href="${acao}">Limpar</a>` : ""}
    </div>`
      : preenchido ? html`<a class="link-limpar so-computador-inline" href="${acao}">Limpar</a>` : ""}
  </form>`;
}

// ---------- modal ----------

let contadorModal = 0;
/** Botão que abre um <dialog> com o conteúdo. */
export function botaoModal({ rotulo, titulo, conteudo, classe = "botao-grade", rotuloAcessivel }) {
  const id = `modal-${++contadorModal}`;
  return html`<button type="button" class="${classe}" data-abrir="${id}" ${rotuloAcessivel ? html`aria-label="${rotuloAcessivel}"` : ""}>${rotulo}</button>
    <dialog id="${id}" class="modal" aria-labelledby="${id}-t">
      <div class="modal-topo"><h2 id="${id}-t">${titulo}</h2><button type="button" class="botao-icone" data-fechar aria-label="Fechar">${icone("fechar")}</button></div>
      ${conteudo}
    </dialog>`;
}

// ---------- menu de ações da linha (⋯) ----------

/** Botão "⋯" que abre a lista de ações da linha (Editar, Vincular tag, Desativar…). */
export const menuAcoes = (rotulo, ...itens) =>
  html`<details class="menu-acoes"><summary class="botao-icone" aria-label="Ações de ${rotulo}" title="Ações">${icone("opcoes")}</summary><div class="menu-acoes-lista">${itens}</div></details>`;

// ---------- leitor de tag ----------

/**
 * Lê a tag pelo NFC (Chrome Android) ou pelo código digitado. Ao ler, preenche o campo
 * "name" e envia o formulário em que está.
 */
export function leitorTag({ name = "codigo", titulo = "Leia a tag" }) {
  return html`<div class="leitor" data-leitor>
    <div class="leitor-alvo" data-alvo>${icone("nfc", "icone leitor-icone")}</div>
    <p class="leitor-titulo">${titulo}</p>
    <p class="leitor-status" data-status>Este navegador não lê NFC. Digite o código impresso na tag.</p>
    <button type="button" class="botao primario largo leitor-nfc" data-nfc hidden>${icone("nfc")} Aproximar tag</button>
    <p class="leitor-ou"><span>ou digite o código</span></p>
    <div class="leitor-digitar"><input class="campo" name="${name}" placeholder="Ex.: P-0001 ou 04:A1:B2" autocomplete="off" autocapitalize="characters" enterkeyhint="go" aria-label="Código da tag" /><button class="botao secundario">OK</button></div>
  </div>`;
}
