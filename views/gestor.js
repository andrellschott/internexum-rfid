// Telas do gestor: máquinas, tipos de peça, posições e usuários.
// Padrão: botão "Novo…" abre modal; a grade lista; ações da linha abrem modal ou alternam ativo.
import { html, cru } from "./html.js";
import { cabecalho, icone, chip, grade, filtros, botaoModal, leitorTag, cadastroAtivo, menuAcoes } from "./componentes.js";

const OPCOES_ATIVO = [
  ["ativa", "Ativa"],
  ["inativa", "Inativa"],
];

const botaoNovo = (rotulo, titulo, conteudo) =>
  botaoModal({ rotulo: html`${icone("mais")} ${rotulo}`, titulo, conteudo, classe: "botao primario" });

const botaoAlternar = (acao, ativo) =>
  html`<form method="post" action="${acao}" class="em-linha"><button class="botao-grade${ativo ? " perigo" : ""}">${ativo ? "Desativar" : "Ativar"}</button></form>`;

const campo = (rotulo, nome, valor = "", extra = "") =>
  html`<label>${rotulo}<input class="campo" name="${nome}" value="${valor ?? ""}" ${cru(extra)} /></label>`;

const selecao = (rotulo, nome, opcoes, valor) =>
  html`<label>${rotulo}<select class="campo" name="${nome}" required>
    <option value="">Selecione…</option>
    ${opcoes.map(([v, r]) => html`<option value="${v}" ${String(valor) === String(v) ? cru("selected") : ""}>${r}</option>`)}
  </select></label>`;

const formulario = (acao, campos, botao) =>
  html`<form method="post" action="${acao}" class="formulario">${campos}<button class="botao primario largo">${botao}</button></form>`;

/** "Correia A42 (COR-A42)" */
export const nomeTipo = (t) => (t.codigo ? `${t.nome} (${t.codigo})` : t.nome);

const acoes = menuAcoes;

// ---------- máquinas ----------

export function telaMaquinas({ itens, filtro }) {
  const form = (m) =>
    formulario(m ? `/gestor/maquinas/${m.id}` : "/gestor/maquinas", [campo("Nome", "nome", m?.nome, "required"), campo("Setor (opcional)", "setor", m?.setor)], m ? "Salvar" : "Cadastrar máquina");
  const acoesDe = (m) =>
    acoes(
      m.nome,
      html`<a class="botao-grade" href="/maquina/${m.id}" aria-label="Ver peças de ${m.nome}">Ver peças</a>`,
      botaoModal({ rotulo: "Editar", rotuloAcessivel: `Editar ${m.nome}`, titulo: `Editar máquina`, conteudo: form(m) }),
      botaoAlternar(`/gestor/maquinas/${m.id}/ativa`, m.ativa),
    );
  return html`
    ${cabecalho({ titulo: "Cadastro de máquinas", caminho: "Gestão / Cadastro de máquinas", acao: botaoNovo("Nova máquina", "Nova máquina", form()) })}
    ${filtros({ acao: "/gestor/maquinas", q: filtro.q, placeholder: "Buscar máquina ou setor…", situacao: { valor: filtro.situacao, opcoes: OPCOES_ATIVO } })}
    ${grade({
      itens,
      vazioMsg: "Nenhuma máquina encontrada.",
      colunas: [
        { titulo: "Máquina", valor: (m) => html`<a class="link" href="/maquina/${m.id}"><b>${m.nome}</b></a>` },
        { titulo: "Setor", valor: (m) => m.setor ?? "" },
        { titulo: "Situação", valor: (m) => cadastroAtivo(m.ativa) },
        { acoes: true, valor: acoesDe },
      ],
      cartao: (m) => ({ titulo: m.nome, campos: [["Setor", m.setor ?? ""], ["Situação", cadastroAtivo(m.ativa)]], lateral: acoesDe(m) }),
    })}`;
}

// ---------- tipos de peça ----------

export function telaTipos({ itens, filtro }) {
  const form = (t) =>
    formulario(
      t ? `/gestor/tipos/${t.id}` : "/gestor/tipos",
      [campo("Nome", "nome", t?.nome, "required"), campo("Código (opcional)", "codigo", t?.codigo, 'placeholder="Ex.: ROL-6205" autocapitalize="characters"'), campo("Vida útil (dias)", "vida_util_dias", t?.vida_util_dias, 'type="number" min="1" required')],
      t ? "Salvar" : "Cadastrar tipo",
    );
  const acoesDe = (t) => acoes(t.nome, botaoModal({ rotulo: "Editar", rotuloAcessivel: `Editar ${t.nome}`, titulo: "Editar tipo de peça", conteudo: form(t) }));
  return html`
    ${cabecalho({ titulo: "Tipos de peça", caminho: "Gestão / Tipos de peça", acao: botaoNovo("Novo tipo", "Novo tipo de peça", form()) })}
    ${filtros({ acao: "/gestor/tipos", q: filtro.q, placeholder: "Buscar tipo de peça…" })}
    ${grade({
      itens,
      vazioMsg: "Nenhum tipo encontrado.",
      colunas: [
        { titulo: "Tipo de peça", valor: (t) => html`<b>${t.nome}</b>` },
        { titulo: "Código", valor: (t) => chip(t.codigo) },
        { titulo: "Vida útil", valor: (t) => `${t.vida_util_dias} dias` },
        { acoes: true, valor: acoesDe },
      ],
      cartao: (t) => ({ titulo: t.nome, codigo: t.codigo, campos: [["Vida útil", `${t.vida_util_dias} dias`]], lateral: acoesDe(t) }),
    })}`;
}

// ---------- posições ----------

export function telaPosicoes({ itens, filtro, maquinas, tipos }) {
  const form = (p) =>
    formulario(
      p ? `/gestor/posicoes/${p.id}` : "/gestor/posicoes",
      [
        campo("Nome", "nome", p?.nome, 'required placeholder="Ex.: Eixo principal"'),
        selecao("Máquina", "maquina_id", maquinas.filter((m) => m.ativa || m.id === p?.maquina_id).map((m) => [m.id, m.nome]), p?.maquina_id),
        selecao("Tipo de peça que vai aqui", "tipo_id", tipos.map((t) => [t.id, nomeTipo(t)]), p?.tipo_id),
        p ? "" : campo("Código da tag (opcional)", "tag"),
      ],
      p ? "Salvar" : "Cadastrar posição",
    );
  // com tag já vinculada, a mesma opção troca a tag (ex.: tag perdida ou danificada)
  const vincular = (p) =>
    botaoModal({
      rotulo: p.tag ? "Trocar tag" : "Vincular tag",
      rotuloAcessivel: `${p.tag ? "Trocar tag de" : "Vincular tag a"} ${p.nome}`,
      titulo: p.tag ? "Trocar tag" : "Vincular tag",
      conteudo: html`<form method="post" action="/gestor/posicoes/${p.id}/tag" class="formulario">
        ${p.tag ? html`<p class="ajuda">Tag atual: <b>${p.tag}</b>. A nova tag substitui esta.</p>` : ""}
        ${leitorTag({ titulo: p.tag ? "Leia a nova tag" : "Leia a tag a vincular" })}
      </form>`,
    });
  // link para gravar na tag NFC: encostar o celular abre esta posição (o endereço completo é montado no navegador)
  const linkTag = (p) =>
    botaoModal({
      rotulo: "Link para a tag",
      rotuloAcessivel: `Link para a tag de ${p.nome}`,
      titulo: "Link para a tag",
      conteudo: html`<div class="formulario">
        <p class="ajuda">Grave este link na tag NFC da posição <b>${p.nome}</b> (${p.codigo}) como um registro de URL, por exemplo com o app NFC Tools. Ao encostar o celular na tag, ele abre esta posição.</p>
        <div class="leitor-digitar"><input class="campo" readonly data-link-tag="/t/${p.codigo}" aria-label="Link para a tag" /><button type="button" class="botao secundario" data-copiar>Copiar</button></div>
      </div>`,
    });
  const acoesDe = (p) => acoes(
    p.nome,
    botaoModal({ rotulo: "Editar", rotuloAcessivel: `Editar ${p.nome}`, titulo: "Editar posição", conteudo: form(p) }),
    linkTag(p),
    vincular(p),
    botaoAlternar(`/gestor/posicoes/${p.id}/ativa`, p.ativa));
  return html`
    ${cabecalho({ titulo: "Posições", caminho: "Gestão / Posições", acao: botaoNovo("Nova posição", "Nova posição", form()) })}
    ${filtros({ acao: "/gestor/posicoes", q: filtro.q, placeholder: "Buscar posição, código, máquina ou tipo…", situacao: { valor: filtro.situacao, opcoes: OPCOES_ATIVO } })}
    ${grade({
      itens,
      vazioMsg: "Nenhuma posição encontrada.",
      colunas: [
        { titulo: "Código", valor: (p) => chip(p.codigo) },
        { titulo: "Posição", valor: (p) => html`<b>${p.nome}</b>` },
        { titulo: "Máquina", valor: (p) => p.maquina },
        { titulo: "Tipo de peça", valor: (p) => p.tipo },
        { titulo: "Tag", valor: (p) => (p.tag ? "Vinculada" : "Sem tag") },
        { titulo: "Situação", valor: (p) => cadastroAtivo(p.ativa) },
        { acoes: true, valor: acoesDe },
      ],
      cartao: (p) => ({
        titulo: p.nome,
        codigo: p.codigo,
        campos: [["Máquina", p.maquina], ["Tipo de peça", p.tipo], ["Tag", p.tag ? "Vinculada" : "Sem tag"], ["Situação", cadastroAtivo(p.ativa)]],
        lateral: acoesDe(p),
      }),
    })}`;
}

// ---------- usuários ----------

const PAPEIS = [
  ["TECNICO", "Técnico"],
  ["GESTOR", "Gestor"],
];
const nomePapel = (p) => (p === "GESTOR" ? "Gestor" : "Técnico");

export function telaUsuarios({ itens, filtro }) {
  const form = (u) =>
    formulario(
      u ? `/gestor/usuarios/${u.id}` : "/gestor/usuarios",
      [
        campo("Nome", "nome", u?.nome, "required"),
        campo("Matrícula", "matricula", u?.matricula, "required"),
        selecao("Papel", "papel", PAPEIS, u?.papel ?? "TECNICO"),
        u ? "" : campo("Senha inicial", "senha", "", 'type="password" minlength="6" required'),
      ],
      u ? "Salvar" : "Cadastrar usuário",
    );
  const senha = (u) =>
    formulario(`/gestor/usuarios/${u.id}/senha`, [campo("Nova senha", "senha", "", 'type="password" minlength="6" required')], "Trocar senha");
  const acoesDe = (u) =>
    acoes(
      u.nome,
      botaoModal({ rotulo: "Editar", rotuloAcessivel: `Editar ${u.nome}`, titulo: "Editar usuário", conteudo: form(u) }),
      botaoModal({ rotulo: "Trocar senha", rotuloAcessivel: `Trocar senha de ${u.nome}`, titulo: `Senha de ${u.nome}`, conteudo: senha(u) }),
      botaoAlternar(`/gestor/usuarios/${u.id}/ativo`, u.ativo),
    );
  return html`
    ${cabecalho({ titulo: "Usuários", caminho: "Gestão / Usuários", acao: botaoNovo("Novo usuário", "Novo usuário", form()) })}
    ${filtros({ acao: "/gestor/usuarios", q: filtro.q, placeholder: "Buscar nome ou matrícula…", situacao: { valor: filtro.situacao, opcoes: OPCOES_ATIVO } })}
    ${grade({
      itens,
      vazioMsg: "Nenhum usuário encontrado.",
      colunas: [
        { titulo: "Nome", valor: (u) => html`<b>${u.nome}</b>` },
        { titulo: "Matrícula", valor: (u) => u.matricula },
        { titulo: "Papel", valor: (u) => nomePapel(u.papel) },
        { titulo: "Situação", valor: (u) => cadastroAtivo(u.ativo) },
        { acoes: true, valor: acoesDe },
      ],
      cartao: (u) => ({
        titulo: u.nome,
        campos: [["Matrícula", u.matricula], ["Papel", nomePapel(u.papel)], ["Situação", cadastroAtivo(u.ativo)]],
        lateral: acoesDe(u),
      }),
    })}`;
}
