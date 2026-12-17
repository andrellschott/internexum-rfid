// Todas as telas e ações do app. Compartilhado pelo servidor (Express) e pela versão
// estática, que roda estas mesmas rotas no navegador com um Express mínimo (web/express.js).
import { db } from "./db.js";
import { conferirSenha } from "./auth.js";
import * as regras from "./regras.js";
import { pagina } from "./views/componentes.js";
import * as telas from "./views/telas.js";
import * as gestor from "./views/gestor.js";

/**
 * Registra as rotas em app. A sessão (req.usuario) vem de quem chama;
 * entrar(res, id) e sair(res) gravam e apagam a sessão.
 */
export function registrarRotas(app, { Router, entrar, sair }) {
  // sem login: vai para o login e, depois de entrar, volta para onde estava (ex.: link gravado na tag)
  const exigirLogin = (req, res, next) => (req.usuario ? next() : res.redirect(`/login?voltar=${encodeURIComponent(req.originalUrl)}`));
  const exigirGestor = (req, res, next) =>
    req.usuario?.papel === "GESTOR" ? next() : res.status(403).send(render(req, { titulo: "Acesso negado", conteudo: "Só o gestor acessa esta tela." }));

  /** Mensagem que sobrevive a um redirect (?ok=… ou ?erro=…). */
  const mensagemDe = (req) =>
    req.query.erro ? { tipo: "erro", texto: req.query.erro } : req.query.ok ? { tipo: "ok", texto: req.query.ok } : null;

  function render(req, { titulo, conteudo }) {
    return String(pagina({ titulo, usuario: req.usuario, atual: req.path, url: req.originalUrl, conteudo, mensagem: mensagemDe(req) }));
  }

  const um = (v) => (Array.isArray(v) ? v[0] : v) ?? "";
  const filtroDe = (req) => ({
    q: um(req.query.q).trim(),
    situacao: um(req.query.situacao),
    de: regras.dataValida(um(req.query.de)),
    ate: regras.dataValida(um(req.query.ate)),
    ordem: regras.ORDENS[um(req.query.ordem)] ? um(req.query.ordem) : "urgencia",
  });

  /**
   * Executa uma ação de formulário e volta para a página de origem.
   * Erro de regra vira mensagem na tela; qualquer outro erro sobe.
   */
  function acao(fn, okMsg) {
    return (req, res) => {
      const voltar = (req.get("referer") ?? "/painel").replace(/[?#].*$/, "");
      try {
        fn(req);
        res.redirect(`${voltar}?ok=${encodeURIComponent(okMsg)}`);
      } catch (e) {
        if (!(e instanceof regras.ErroRegra)) throw e;
        res.redirect(`${voltar}?erro=${encodeURIComponent(e.message)}`);
      }
    };
  }

  // ---------- login ----------

  /** Só endereços internos do app (evita mandar para outro site depois do login). */
  const destino = (v) => {
    const s = um(v);
    return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/login") ? s : "/painel";
  };

  app.get("/login", (req, res) => {
    if (req.usuario) return res.redirect(destino(req.query.voltar));
    res.send(render(req, { titulo: "Entrar", conteudo: telas.telaLogin({ voltar: um(req.query.voltar) }) }));
  });

  app.post("/login", (req, res) => {
    const matricula = String(req.body.matricula ?? "").trim().toUpperCase();
    const u = db.prepare("SELECT * FROM usuarios WHERE matricula = ? AND ativo = 1").get(matricula);
    if (!u || !conferirSenha(String(req.body.senha ?? ""), u.senha)) {
      return res.status(401).send(render(req, { titulo: "Entrar", conteudo: telas.telaLogin({ erro: "Matrícula ou senha incorretas.", matricula, voltar: um(req.body.voltar) }) }));
    }
    entrar(res, u.id);
    res.redirect(destino(req.body.voltar));
  });

  app.post("/sair", (req, res) => {
    sair(res);
    res.redirect("/login");
  });

  // ---------- operação ----------

  app.get("/", (req, res) => res.redirect("/painel"));

  app.get("/painel", exigirLogin, (req, res) => {
    const filtro = filtroDe(req);
    const todas = regras.listarPosicoes();
    res.send(render(req, {
      titulo: "Painel",
      conteudo: telas.telaPainel({ itens: regras.filtrarOrdenar(todas, filtro), resumo: regras.resumo(todas), filtro, usuario: req.usuario }),
    }));
  });

  app.get("/ler", exigirLogin, (req, res) => res.send(render(req, { titulo: "Ler tag", conteudo: telas.telaLer({}) })));

  /** Abre a posição da tag/código lido, ou volta ao Ler tag com o motivo. */
  function abrirLeitura(req, res, valor) {
    const lido = regras.identificarTag(valor);
    if (lido.tipo === "posicao") return res.redirect(`/posicao/${lido.id}`);
    if (lido.tipo === "peca" && lido.posicaoId) return res.redirect(`/posicao/${lido.posicaoId}`);
    const erro = {
      vazio: "Leia ou digite o código da tag.",
      peca: `Peça ${lido.codigo} não está instalada em nenhuma posição.`,
      desconhecida: `Tag ${lido.tag} não está cadastrada.${req.usuario.papel === "GESTOR" ? " Vincule-a a uma posição em Gestão / Posições." : ""}`,
    }[lido.tipo];
    res.send(render(req, { titulo: "Ler tag", conteudo: telas.telaLer({ erro }) }));
  }

  // "teste": botões de código de teste
  app.post("/ler", exigirLogin, (req, res) => abrirLeitura(req, res, req.body.teste || req.body.codigo));

  // link gravado na tag NFC: o celular abre /t/P-0001 (ou /t/<serial da tag>) e cai na posição
  app.get("/t/:codigo", exigirLogin, (req, res) => abrirLeitura(req, res, req.params.codigo));

  function carregarPosicao(req, res) {
    const p = regras.detalhePosicao(Number(req.params.id));
    if (!p) res.status(404).send(render(req, { titulo: "Não encontrada", conteudo: telas.telaNaoEncontrada() }));
    return p;
  }

  // Máquina: cada lugar (posição) dela com a peça instalada agora
  app.get("/maquina/:id", exigirLogin, (req, res) => {
    const m = regras.maquinas.obter(Number(req.params.id));
    if (!m) return res.status(404).send(render(req, { titulo: "Não encontrada", conteudo: telas.telaNaoEncontrada() }));
    const filtro = filtroDe(req);
    const daMaquina = regras.listarPosicoes().filter((p) => p.maquina_id === m.id);
    const itens = regras.filtrarOrdenar(daMaquina, { ...filtro, ordem: filtro.ordem || "posicao" });
    res.send(render(req, { titulo: m.nome, conteudo: telas.telaMaquina({ m, itens, todas: daMaquina, filtro, usuario: req.usuario }) }));
  });

  app.get("/posicao/:id", exigirLogin, (req, res) => {
    const p = carregarPosicao(req, res);
    if (!p) return;
    const filtro = filtroDe(req);
    res.send(render(req, { titulo: p.nome, conteudo: telas.telaPosicao({ p, filtro, itens: regras.historico({ posicaoId: p.id, ...filtro }) }) }));
  });

  app.get("/posicao/:id/troca", exigirLogin, (req, res) => {
    const p = carregarPosicao(req, res);
    if (!p) return;
    const codigo = um(req.query.codigo);
    let previa = null;
    let erro = null; // o ?erro= já aparece no aviso geral da página
    // padrão: formulário direto (peça sem tag). "?ler=1" abre o leitor para a tag da peça.
    if (codigo || !req.query.ler) {
      try {
        previa = regras.previaTroca(p.id, codigo ?? "");
      } catch (e) {
        if (!(e instanceof regras.ErroRegra)) throw e;
        erro = e.message;
      }
    }
    res.send(render(req, { titulo: p.peca ? "Registrar troca" : "Registrar instalação", conteudo: telas.telaTroca({ p, previa, codigo, erro, tipos: regras.tipos.daMaquina(p.maquina_id) }) }));
  });

  app.post("/posicao/:id/troca", exigirLogin, (req, res) => {
    const p = carregarPosicao(req, res);
    if (!p) return;
    try {
      regras.registrarTroca(
        { posicaoId: p.id, valor: req.body.codigo, tipoId: req.body.peca_nao_listada ? "novo" : (req.body.tipo_id ?? ""), novoTipo: { nome: req.body.novo_nome, codigo: req.body.novo_codigo, vida_util_dias: req.body.novo_vida }, numeroSerie: req.body.numero_serie, observacao: req.body.observacao, pecaAtualEsperada: req.body.peca_atual },
        req.usuario,
      );
      res.redirect(`/posicao/${p.id}?ok=${encodeURIComponent("Troca registrada.")}`);
    } catch (e) {
      if (!(e instanceof regras.ErroRegra)) throw e;
      // volta à mesma peça lida (ou ao 1º passo, se não houver)
      const lida = req.body.codigo ? `codigo=${encodeURIComponent(req.body.codigo)}&` : "";
      res.redirect(`/posicao/${p.id}/troca?${lida}erro=${encodeURIComponent(e.message)}`);
    }
  });

  app.get("/historico", exigirLogin, (req, res) => {
    const filtro = filtroDe(req);
    res.send(render(req, { titulo: "Histórico", conteudo: telas.telaHistorico({ filtro, itens: regras.historico(filtro) }) }));
  });

  app.get("/perfil", exigirLogin, (req, res) => res.send(render(req, { titulo: "Perfil", conteudo: telas.telaPerfil({ usuario: req.usuario }) })));

  // ---------- gestão ----------

  const g = Router();
  g.use(exigirLogin, exigirGestor);

  /** Filtro padrão dos cadastros: busca + situação ativa/inativa. */
  function filtrarCadastro(itens, filtro, campos, campoAtivo = "ativa") {
    return itens.filter(
      (i) =>
        (!filtro.situacao || (filtro.situacao === "ativa") === Boolean(i[campoAtivo])) &&
        regras.casaBusca(filtro.q, campos(i)),
    );
  }

  g.get("/maquinas", (req, res) => {
    const filtro = filtroDe(req);
    const itens = filtrarCadastro(regras.maquinas.listar(), filtro, (m) => [m.nome, m.setor]);
    res.send(render(req, { titulo: "Máquinas", conteudo: gestor.telaMaquinas({ itens, filtro }) }));
  });
  g.post("/maquinas", acao((req) => regras.maquinas.salvar(req.body), "Máquina cadastrada."));
  g.post("/maquinas/:id", acao((req) => regras.maquinas.salvar(req.body, Number(req.params.id)), "Máquina salva."));
  g.post("/maquinas/:id/ativa", acao((req) => regras.maquinas.alternar(Number(req.params.id)), "Situação alterada."));

  g.get("/tipos", (req, res) => {
    const filtro = filtroDe(req);
    const itens = regras.tipos.listar().filter((t) => regras.casaBusca(filtro.q, [t.nome]));
    res.send(render(req, { titulo: "Tipos de peça", conteudo: gestor.telaTipos({ itens, filtro }) }));
  });
  g.post("/tipos", acao((req) => regras.tipos.salvar(req.body), "Tipo cadastrado."));
  g.post("/tipos/:id", acao((req) => regras.tipos.salvar(req.body, Number(req.params.id)), "Tipo salvo."));

  g.get("/posicoes", (req, res) => {
    const filtro = filtroDe(req);
    const itens = filtrarCadastro(regras.posicoes.listar(), filtro, (p) => [p.nome, p.codigo, p.maquina, p.tipo]);
    res.send(render(req, {
      titulo: "Posições",
      conteudo: gestor.telaPosicoes({ itens, filtro, maquinas: regras.maquinas.listar(), tipos: regras.tipos.listar() }),
    }));
  });
  g.post("/posicoes", acao((req) => regras.posicoes.criar(req.body), "Posição cadastrada."));
  g.post("/posicoes/:id", acao((req) => regras.posicoes.salvar(req.body, Number(req.params.id)), "Posição salva."));
  g.post("/posicoes/:id/tag", acao((req) => regras.posicoes.vincularTag(Number(req.params.id), req.body.codigo), "Tag vinculada."));
  g.post("/posicoes/:id/ativa", acao((req) => regras.posicoes.alternar(Number(req.params.id)), "Situação alterada."));

  g.get("/usuarios", (req, res) => {
    const filtro = filtroDe(req);
    const itens = filtrarCadastro(regras.usuarios.listar(), filtro, (u) => [u.nome, u.matricula], "ativo");
    res.send(render(req, { titulo: "Usuários", conteudo: gestor.telaUsuarios({ itens, filtro }) }));
  });
  g.post("/usuarios", acao((req) => regras.usuarios.salvar(req.body), "Usuário cadastrado."));
  g.post("/usuarios/:id", acao((req) => regras.usuarios.salvar(req.body, Number(req.params.id)), "Usuário salvo."));
  g.post("/usuarios/:id/senha", acao((req) => regras.usuarios.trocarSenha(Number(req.params.id), req.body.senha), "Senha trocada."));
  g.post("/usuarios/:id/ativo", acao((req) => regras.usuarios.alternar(Number(req.params.id), req.usuario), "Situação alterada."));

  app.use("/gestor", g);

  // ---------- 404 e erros ----------

  app.use((req, res) => res.status(404).send(render(req, { titulo: "Não encontrada", conteudo: telas.telaNaoEncontrada() })));
  app.use((err, req, res, _next) => {
    console.error(err);
    res.status(500).send(render(req, { titulo: "Erro", conteudo: "Algo deu errado. Tente de novo." }));
  });
}
