// Telas de operação: login, painel, ler tag, posição, troca, histórico e perfil.
import { html, cru, data, dataHora } from "./html.js";
import {
  cabecalho, icone, chip, situacao, seloDias, indicador, grade, botaoDetalhes, filtros, leitorTag, vazio, OPCOES_SITUACAO,
} from "./componentes.js";
import { ORDENS } from "../regras.js";

export function telaLogin({ erro, matricula, voltar }) {
  return html`<div class="login">
    <img src="/logo-internexum.webp" alt="Internexum" class="login-logo" />
    <h1>Internexum RFID</h1>
    <p class="caminho">Controle de troca de peças</p>
    <form method="post" action="/login" class="cartao formulario">
      ${erro ? html`<p class="aviso erro" role="alert">${erro}</p>` : ""}
      ${voltar ? html`<input type="hidden" name="voltar" value="${voltar}" />` : ""}
      <label>Matrícula<input class="campo" name="matricula" value="${matricula ?? ""}" autocomplete="username" required autofocus /></label>
      <label>Senha<input class="campo" type="password" name="senha" autocomplete="current-password" required /></label>
      <button class="botao primario largo">Entrar</button>
    </form>
  </div>`;
}

// no celular o Ler fica no menu de baixo; este botão aparece só no computador
const botaoTroca = html`<a href="/ler" class="botao primario so-computador-inline">${icone("mais")} Registrar troca</a>`;

export function telaPainel({ itens, resumo, filtro, usuario }) {
  const primeiroNome = usuario.nome.split(" ")[0];
  return html`
    ${cabecalho({ titulo: "Painel", caminho: html`<span class="so-computador-inline">Operação / Painel</span><span class="so-celular-inline">Olá, ${primeiroNome}</span>`, acao: botaoTroca })}
    <section class="indicadores" aria-label="Indicadores">
      ${indicador("Vencidas", resumo.vencidas, "vermelho", "/painel?situacao=vencido")}
      ${indicador("Vencem em 7 dias", resumo.vencendo, "ambar", "/painel?situacao=vencendo")}
      ${indicador("Em dia", resumo.emDia, "verde", "/painel?situacao=em_dia")}
      ${indicador("Trocas hoje", resumo.trocasHoje, "ciano", "/historico")}
    </section>
    ${filtros({
      acao: "/painel",
      q: filtro.q,
      placeholder: "Buscar máquina, posição ou peça…",
      situacao: { valor: filtro.situacao, opcoes: OPCOES_SITUACAO },
      periodo: { de: filtro.de, ate: filtro.ate, rotulo: "Vence" },
      extra: html`<label><span class="sr">Ordenar por</span><select name="ordem" class="campo">
        ${Object.entries(ORDENS).map(([v, r]) => html`<option value="${v}" ${filtro.ordem === v ? html`selected` : ""}>${r}</option>`)}
      </select></label>`,
    })}
    ${grade({
      itens,
      vazioMsg: "Nenhuma posição encontrada para esse filtro.",
      colunas: [
        { titulo: "Código", valor: (i) => chip(i.codigo) },
        { titulo: "Posição", valor: (i) => html`<b>${i.nome}</b>` },
        { titulo: "Máquina", valor: (i) => html`<a class="link" href="/maquina/${i.maquina_id}">${i.maquina}</a>` },
        { titulo: "Peça", valor: (i) => chip(i.peca) },
        { titulo: "Próxima troca", valor: (i) => data(i.venceEm) },
        { titulo: "Dias", valor: (i) => seloDias(i.dias, i.situacao) },
        { titulo: "Situação", valor: (i) => situacao(i.situacao) },
        { acoes: true, valor: (i) => botaoDetalhes(`/posicao/${i.id}`, `${i.nome} (${i.codigo})`) },
      ],
      // celular: "Eixo principal P-0001   −5" / máquina / peça e vencimento
      linha: (i) => ({
        titulo: html`<b>${i.nome}</b> <span class="apagado">${i.codigo}</span>`,
        direita: i.peca ? seloDias(i.dias, i.situacao) : situacao(i.situacao),
        href: `/posicao/${i.id}`,
        linhas: [i.maquina, i.peca ? html`${i.peca}, vence ${data(i.venceEm)}` : null],
      }),
    })}`;
}

/** Atalhos da tela Ler tag para testar sem uma tag na mão (posições da demonstração). */
const CODIGOS_TESTE = [
  ["P-0001", "Eixo principal, vencida"],
  ["P-0003", "Filtro hidráulico, em dia"],
  ["04A00006", "Tag do Tensionador"],
];

export function telaLer({ erro }) {
  return html`
    ${cabecalho({ titulo: "Ler tag", caminho: "Operação / Ler tag" })}
    <form method="post" action="/ler" class="cartao formulario estreito centro">
      ${erro ? html`<p class="aviso erro" role="alert">${erro}</p>` : ""}
      ${leitorTag({ titulo: "Aproxime o celular da tag da posição ou da peça" })}
      <div class="codigos-teste">
        <span>Códigos para teste</span>
        ${CODIGOS_TESTE.map(([codigo, rotulo]) => html`<button class="chip-teste" name="teste" value="${codigo}" title="${rotulo}">${codigo}</button>`)}
      </div>
    </form>`;
}

/** Colunas do histórico, usadas na tela de histórico e na posição. */
function gradeHistorico(itens, { naPosicao = false } = {}) {
  return grade({
    itens,
    vazioMsg: "Nenhum registro.",
    colunas: [
      { titulo: "Data", valor: (i) => dataHora(i.ocorrido_em) },
      { titulo: "Evento", valor: (i) => html`<b>${i.evento}</b>` },
      { titulo: "Máquina", valor: (i) => i.maquina },
      { titulo: "Posição", valor: (i) => html`<a class="link" href="/posicao/${i.posicao_id}">${i.posicao}</a> ${chip(i.posicao_codigo)}` },
      { titulo: "O que foi feito", valor: oQueFoiFeito },
      { titulo: "Técnico", valor: (i) => i.tecnico },
      { titulo: "Observação", valor: (i) => i.observacao ?? "" },
    ],
    // celular: "Troca  C-0010 → C-0011" / onde / quem e quando
    linha: (i) => ({
      titulo: html`<span class="evento ${i.evento === "Troca" ? "troca" : "instalacao"}">${i.evento}</span> <span class="linha-texto">${oQueFoiFeito(i)}</span>`,
      direita: data(i.ocorrido_em),
      href: naPosicao ? null : `/posicao/${i.posicao_id}`,
      linhas: [
        naPosicao ? null : html`<b>${i.posicao}</b>, ${i.maquina}`,
        html`${i.tecnico}, às ${hora(i.ocorrido_em)}`,
        i.observacao ? html`<i>${i.observacao}</i>` : null,
      ],
    }),
  });
}
const hora = (iso) => dataHora(iso).split(", ")[1] ?? "";
/** "Saiu SN-2401, entrou SN-2402": pelo nº de série; sem ele, pelo nome da peça. */
const oQueFoiFeito = (i) => {
  const nome = (serie, tipo) => (serie ? `nº ${serie}` : tipo);
  // o selo (Troca/Instalação) já diz o que aconteceu; aqui só a peça
  if (!i.peca_retirada) return `${i.tipo}${i.serie ? `, nº ${i.serie}` : ""}`;
  if (!i.serie && !i.serie_retirada && i.tipo === i.tipo_retirada) return i.tipo;
  return `Saiu ${nome(i.serie_retirada, i.tipo_retirada)}, entrou ${nome(i.serie, i.tipo)}`;
};

export function telaHistorico({ itens, filtro }) {
  return html`
    ${cabecalho({ titulo: "Histórico", caminho: "Operação / Histórico" })}
    ${filtros({ acao: "/historico", q: filtro.q, placeholder: "Buscar máquina, posição, peça ou técnico…", periodo: { de: filtro.de, ate: filtro.ate } })}
    ${gradeHistorico(itens)}`;
}

export function telaMaquina({ m, itens, todas, filtro }) {
  const conta = (sit) => todas.filter((p) => p.situacao === sit).length;
  const tag = (i) => (i.peca ? (i.peca_tag ? "Vinculada" : "Sem tag") : "");
  const pecaCom = (i) => (i.peca ? html`${chip(i.peca)}${i.serie ? html` <span class="apagado">${i.serie}</span>` : ""}` : html`<span class="apagado">Nenhuma</span>`);
  return html`
    ${cabecalho({
      titulo: m.nome,
      caminho: m.setor ? `Máquina / Setor ${m.setor}` : "Máquina",
      voltar: "/painel",
    })}
    ${m.ativa ? "" : html`<p class="aviso erro">Esta máquina está desativada e não aparece no painel.</p>`}
    <section class="indicadores" aria-label="Indicadores">
      ${indicador("Peças na máquina", todas.length, "ciano")}
      ${indicador("Vencidas", conta("vencido"), "vermelho", `/maquina/${m.id}?situacao=vencido`)}
      ${indicador("Vencem em 7 dias", conta("vencendo"), "ambar", `/maquina/${m.id}?situacao=vencendo`)}
      ${indicador("Em dia", conta("em_dia"), "verde", `/maquina/${m.id}?situacao=em_dia`)}
    </section>
    ${filtros({
      acao: `/maquina/${m.id}`,
      q: filtro.q,
      placeholder: "Buscar posição, tipo ou peça…",
      situacao: { valor: filtro.situacao, opcoes: OPCOES_SITUACAO },
    })}
    ${grade({
      itens,
      vazioMsg: todas.length ? "Nenhuma peça encontrada para esse filtro." : "Esta máquina ainda não tem posições cadastradas.",
      colunas: [
        { titulo: "Código", valor: (i) => chip(i.codigo) },
        { titulo: "Posição", valor: (i) => html`<b>${i.nome}</b>` },
        { titulo: "Tipo de peça", valor: (i) => i.tipo },
        { titulo: "Peça instalada", valor: pecaCom },
        { titulo: "Tag da peça", valor: tag },
        { titulo: "Instalada em", valor: (i) => data(i.instalado_em) },
        { titulo: "Próxima troca", valor: (i) => data(i.venceEm) },
        { titulo: "Dias", valor: (i) => seloDias(i.dias, i.situacao) },
        { titulo: "Situação", valor: (i) => situacao(i.situacao) },
        { acoes: true, valor: (i) => botaoDetalhes(`/posicao/${i.id}`, `${i.nome} (${i.codigo})`) },
      ],
      linha: (i) => ({
        titulo: html`<b>${i.nome}</b> <span class="apagado">${i.codigo}</span>`,
        direita: i.peca ? seloDias(i.dias, i.situacao) : situacao(i.situacao),
        href: `/posicao/${i.id}`,
        linhas: [i.tipo, i.peca ? html`${i.peca}${i.serie ? ` (${i.serie})` : ""}, vence ${data(i.venceEm)}` : "Sem peça instalada"],
      }),
    })}`;
}

export function telaPosicao({ p, itens, filtro }) {
  const cartoes = [
    ["Situação", situacao(p.situacao)],
    ["Peça instalada", p.peca ? html`<span data-peca-atual>${p.tipo}</span>${p.serie ? html` <small class="apagado">Nº de série ${p.serie}</small>` : ""}` : html`<span data-peca-atual>Nenhuma</span>`],
    ["Instalada em", data(p.instalado_em)],
    ["Próxima troca", p.venceEm ? html`${data(p.venceEm)} ${seloDias(p.dias, p.situacao)}` : ""],
  ];
  const linkTroca = (classe) => (p.ativa ? html`<a href="/posicao/${p.id}/troca" class="botao primario ${classe}">${icone("mais")} Registrar troca</a>` : "");
  const acao = linkTroca("so-computador-inline");
  const dias = p.dias === null ? "" : p.dias < 0 ? `venceu há ${-p.dias} ${-p.dias === 1 ? "dia" : "dias"}` : p.dias === 0 ? "vence hoje" : `faltam ${p.dias} ${p.dias === 1 ? "dia" : "dias"}`;
  return html`
    ${cabecalho({ titulo: p.nome, caminho: html`<span class="so-computador-inline">Operação / Painel / </span>${p.maquina}`, acao, voltar: "/painel" })}
    <section class="indicadores so-computador-grid" aria-label="Peça atual">
      ${cartoes.map(([r, v]) => html`<div class="cartao indicador"><span class="indicador-rotulo">${r}</span><span class="indicador-valor">${v}</span></div>`)}
    </section>
    <!-- celular: um cartão só com o essencial -->
    <section class="cartao resumo-posicao so-celular" aria-label="Peça atual">
      <div class="resumo-topo">${situacao(p.situacao)}<span class="resumo-dias ${p.situacao}">${dias}</span></div>
      ${p.peca
        ? html`<p class="resumo-peca"><b data-peca-atual>${p.tipo}</b></p>
          ${p.serie ? html`<p class="apagado">Nº de série ${p.serie}</p>` : ""}
          <dl class="resumo-datas"><div><dt>Instalada em</dt><dd>${data(p.instalado_em)}</dd></div><div><dt>Próxima troca</dt><dd>${data(p.venceEm)}</dd></div></dl>`
        : html`<p class="resumo-peca">Nenhuma peça instalada</p><p class="apagado">Esta posição leva ${p.tipo_previsto}</p>`}
    </section>
    ${linkTroca("so-celular largo")}
    <h2 class="titulo-secao">Histórico da posição</h2>
    ${filtros({ acao: `/posicao/${p.id}`, q: filtro.q, placeholder: "Buscar peça, técnico ou observação…", periodo: { de: filtro.de, ate: filtro.ate } })}
    ${gradeHistorico(itens, { naPosicao: true })}`;
}

/** Troca em dois passos: lê a peça nova; depois confirma (mostrando o que sai e o que entra). */
export function telaTroca({ p, previa, codigo, erro, tipos = [] }) {
  const topo = cabecalho({ titulo: p.peca ? "Registrar troca" : "Registrar instalação", caminho: `${p.maquina} / ${p.nome}`, voltar: `/posicao/${p.id}` });
  const msgErro = erro ? html`<p class="aviso erro" role="alert">${erro}</p>` : "";
  if (!previa) {
    return html`${topo}
      <form method="get" action="/posicao/${p.id}/troca" class="cartao formulario estreito centro">
        ${msgErro}
        ${leitorTag({ titulo: "Leia a tag da peça nova" })}
        <a class="link" href="/posicao/${p.id}/troca">A peça não tem tag? Preencher sem ler</a>
      </form>`;
  }
  const sai = p.peca ? html`${p.tipo}${p.serie ? html` <small class="apagado">Nº de série ${p.serie}</small>` : ""}` : "Nenhuma (posição vazia)";
  const opcaoTipo = (t) =>
    html`<option value="${t.id}" ${t.id === previa.tipoSugerido ? cru("selected") : ""}>${t.codigo ? `${t.nome} (${t.codigo})` : t.nome}</option>`;
  return html`${topo}
    ${msgErro}
    ${previa.aviso ? html`<p class="aviso alerta">${previa.aviso}</p>` : ""}
    <form method="post" action="/posicao/${p.id}/troca" class="cartao formulario form-troca">
      <input type="hidden" name="codigo" value="${codigo ?? ""}" />
      <input type="hidden" name="peca_atual" value="${p.peca ?? ""}" />
      <dl class="resumo-troca">
        <div><dt>Sai</dt><dd>${sai}</dd></div>
        ${previa.tag ? html`<div><dt>Tag lida</dt><dd>${previa.tag}</dd></div>` : ""}
        ${!previa.nova ? html`<div><dt>Entra</dt><dd>Peça ${previa.entra}, já cadastrada</dd></div>` : ""}
      </dl>
      ${previa.nova
        ? html`<h2 class="titulo-secao">Peça que entra</h2>
          <div class="campos-form">
            <label>Qual é a peça?<select class="campo" name="tipo_id" required data-escolha-tipo>${tipos.map(opcaoTipo)}</select></label>
            <label>Número de série (opcional)<input class="campo" name="numero_serie" placeholder="Ex.: o código do fabricante" /></label>
          </div>
          <label class="switch"><input type="checkbox" role="switch" aria-label="Peça não listada" name="peca_nao_listada" value="1" data-nao-listada /> Peça não listada</label>
          <fieldset class="campos-form tres" data-novo-tipo hidden disabled>
            <label>Nome da peça<input class="campo" name="novo_nome" required placeholder="Ex.: Correia Gates XPZ 1250" /></label>
            <label>Código (opcional)<input class="campo" name="novo_codigo" autocapitalize="characters" placeholder="Ex.: GAT-1250" /></label>
            <label>Dura quantos dias?<input class="campo" name="novo_vida" type="number" min="1" required inputmode="numeric" placeholder="Ex.: 180" /></label>
          </fieldset>`
        : ""}
      <label>Observação (opcional)<textarea class="campo" name="observacao" rows="3"></textarea></label>
      <div class="acoes-form">
        <button class="botao primario">${p.peca ? "Confirmar troca" : "Confirmar instalação"}</button>
      </div>
    </form>`;
}

export function telaPerfil({ usuario }) {
  return html`
    ${cabecalho({ titulo: "Perfil", caminho: "Conta" })}
    <div class="cartao formulario estreito">
      <p><b>${usuario.nome}</b></p>
      <p class="caminho">Matrícula ${usuario.matricula} · ${usuario.papel === "GESTOR" ? "Gestor" : "Técnico"}</p>
      ${usuario.papel === "GESTOR"
        ? html`<p class="titulo-secao">Gestão</p>
          <nav class="lista-links">
            <a href="/gestor/maquinas">Cadastro de máquinas</a><a href="/gestor/tipos">Tipos de peça</a>
            <a href="/gestor/posicoes">Posições</a><a href="/gestor/usuarios">Usuários</a>
          </nav>`
        : ""}
      <form method="post" action="/sair"><button class="botao secundario largo">${icone("sair")} Sair</button></form>
    </div>`;
}

export const telaNaoEncontrada = () =>
  html`${cabecalho({ titulo: "Página não encontrada" })}${vazio("O endereço que você abriu não existe ou foi removido.")}<p><a class="link" href="/painel">Voltar ao início</a></p>`;
