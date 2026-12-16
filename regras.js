// Regras do negócio: vencimento, painel, histórico, troca e cadastros.
import { db, transacao } from "./db.js";
import { gerarHash } from "./auth.js";

export const DIAS_ALERTA = 7;
const FUSO = "America/Sao_Paulo";
const MS_DIA = 86_400_000;

/** Erro com mensagem para mostrar ao usuário. */
export class ErroRegra extends Error {}
const recusar = (msg) => {
  throw new ErroRegra(msg);
};

// ---------- datas ----------

const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO });
/** Dia de calendário em Brasília, em dias desde 1970 (não depende do fuso da máquina). */
function diaLocal(instante) {
  const [a, m, d] = fmtDia.format(instante).split("-").map(Number);
  return Date.UTC(a, m - 1, d) / MS_DIA;
}

/** "AAAA-MM-DD" de hoje em Brasília. */
export const hojeIso = () => fmtDia.format(new Date());

/** Situação, data de vencimento e dias restantes de uma posição. */
export function calcularVencimento(instaladoEm, vidaUtilDias, agora = new Date()) {
  if (!instaladoEm) return { situacao: "vazia", venceEm: null, dias: null };
  const diaVence = diaLocal(new Date(instaladoEm)) + vidaUtilDias;
  const dias = diaVence - diaLocal(agora);
  const venceEm = new Date(diaVence * MS_DIA + MS_DIA / 2).toISOString();
  const situacao = dias < 0 ? "vencido" : dias <= DIAS_ALERTA ? "vencendo" : "em_dia";
  return { situacao, venceEm, dias };
}

/** Início/fim de um dia "AAAA-MM-DD" em Brasília, como ISO. */
const inicioDoDia = (d) => new Date(`${d}T00:00:00-03:00`).toISOString();
const fimDoDia = (d) => new Date(`${d}T23:59:59.999-03:00`).toISOString();
export const dataValida = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? "") ? v : "");

// ---------- busca ----------

const semAcento = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Todos os termos da busca aparecem em algum dos campos (sem acento, sem maiúsculas). */
export function casaBusca(q, campos) {
  const termos = semAcento(q).split(/\s+/).filter(Boolean);
  if (termos.length === 0) return true;
  const texto = campos.map(semAcento).join(" ");
  return termos.every((t) => texto.includes(t));
}

/** Tag lida do NFC ou digitada: maiúsculas, sem espaços e sem ":" (04:AA:BB vira 04AABB). */
export const normalizarTag = (v) => String(v ?? "").toUpperCase().replace(/[\s:]/g, "");

// ---------- painel ----------

const SQL_ATUAL = `
  SELECT t.* FROM trocas t
  WHERE t.id = (SELECT t2.id FROM trocas t2 WHERE t2.posicao_id = t.posicao_id
                ORDER BY t2.ocorrido_em DESC, t2.id DESC LIMIT 1)`;

// tipo e vida útil da peça instalada; sem peça, os da posição
const SQL_TIPO = `COALESCE(tpc.nome, tp.nome) tipo, COALESCE(tpc.vida_util_dias, tp.vida_util_dias) vida, tp.nome tipo_previsto`;

/** Todas as posições ativas com a peça atual e o vencimento. */
export function listarPosicoes(agora = new Date()) {
  const linhas = db
    .prepare(
      `SELECT p.id, p.codigo, p.nome, m.id maquina_id, m.nome maquina, ${SQL_TIPO},
              a.ocorrido_em instalado_em, pc.id peca_id, pc.codigo peca, pc.numero_serie serie, pc.tag peca_tag
       FROM posicoes p
       JOIN maquinas m ON m.id = p.maquina_id
       JOIN tipos tp ON tp.id = p.tipo_id
       LEFT JOIN (${SQL_ATUAL}) a ON a.posicao_id = p.id
       LEFT JOIN pecas pc ON pc.id = a.peca_id
       LEFT JOIN tipos tpc ON tpc.id = pc.tipo_id
       WHERE p.ativa = 1 AND m.ativa = 1`,
    )
    .all();
  return linhas.map((l) => ({ ...l, ...calcularVencimento(l.instalado_em, l.vida, agora) }));
}

export const ORDENS = {
  urgencia: "Mais urgente",
  distante: "Mais distante",
  maquina: "Máquina A–Z",
  posicao: "Posição A–Z",
  instalacao: "Instalada recente",
};
const PESO = { vencido: 0, vencendo: 1, em_dia: 2, vazia: 3 };
const nulosNoFim = (a, b, f) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : f(a, b));

export function filtrarOrdenar(itens, { q, situacao, de, ate, ordem }) {
  const ini = de ? new Date(inicioDoDia(de)).getTime() : null;
  const fim = ate ? new Date(fimDoDia(ate)).getTime() : null;
  const filtrados = itens.filter((i) => {
    if (situacao && i.situacao !== situacao) return false;
    if (ini !== null || fim !== null) {
      if (!i.venceEm) return false;
      const t = new Date(i.venceEm).getTime();
      if ((ini !== null && t < ini) || (fim !== null && t > fim)) return false;
    }
    return casaBusca(q, [i.maquina, i.nome, i.codigo, i.peca, i.tipo]);
  });
  const cmp = {
    urgencia: (a, b) => PESO[a.situacao] - PESO[b.situacao] || nulosNoFim(a.dias, b.dias, (x, y) => x - y),
    distante: (a, b) => nulosNoFim(a.dias, b.dias, (x, y) => y - x),
    maquina: (a, b) => a.maquina.localeCompare(b.maquina, "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR"),
    posicao: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
    instalacao: (a, b) => nulosNoFim(a.instalado_em, b.instalado_em, (x, y) => y.localeCompare(x)),
  }[ordem] ?? (() => 0);
  return filtrados.sort(cmp);
}

export function resumo(itens) {
  const conta = (s) => itens.filter((i) => i.situacao === s).length;
  const hoje = hojeIso();
  const trocasHoje = db
    .prepare("SELECT COUNT(*) n FROM trocas WHERE ocorrido_em >= ? AND ocorrido_em <= ?")
    .get(inicioDoDia(hoje), fimDoDia(hoje)).n;
  return { vencidas: conta("vencido"), vencendo: conta("vencendo"), emDia: conta("em_dia"), trocasHoje };
}

// ---------- posição e histórico ----------

export function detalhePosicao(id, agora = new Date()) {
  const p = db
    .prepare(
      `SELECT p.*, m.nome maquina, ${SQL_TIPO},
              a.ocorrido_em instalado_em, pc.id peca_id, pc.codigo peca, pc.numero_serie serie
       FROM posicoes p
       JOIN maquinas m ON m.id = p.maquina_id
       JOIN tipos tp ON tp.id = p.tipo_id
       LEFT JOIN (${SQL_ATUAL}) a ON a.posicao_id = p.id
       LEFT JOIN pecas pc ON pc.id = a.peca_id
       LEFT JOIN tipos tpc ON tpc.id = pc.tipo_id
       WHERE p.id = ?`,
    )
    .get(id);
  return p ? { ...p, ...calcularVencimento(p.instalado_em, p.vida, agora) } : null;
}

export function historico({ posicaoId, q, de, ate } = {}) {
  const onde = [];
  const args = [];
  if (posicaoId) {
    onde.push("t.posicao_id = ?");
    args.push(posicaoId);
  }
  if (de) {
    onde.push("t.ocorrido_em >= ?");
    args.push(inicioDoDia(de));
  }
  if (ate) {
    onde.push("t.ocorrido_em <= ?");
    args.push(fimDoDia(ate));
  }
  const linhas = db
    .prepare(
      `SELECT t.id, t.ocorrido_em, t.observacao, t.posicao_id,
              p.nome posicao, p.codigo posicao_codigo, m.nome maquina,
              pc.codigo peca, pc.numero_serie serie, tpc.nome tipo,
              pr.codigo peca_retirada, pr.numero_serie serie_retirada, tpr.nome tipo_retirada, u.nome tecnico
       FROM trocas t
       JOIN posicoes p ON p.id = t.posicao_id
       JOIN maquinas m ON m.id = p.maquina_id
       JOIN pecas pc ON pc.id = t.peca_id
       JOIN tipos tpc ON tpc.id = pc.tipo_id
       LEFT JOIN pecas pr ON pr.id = t.peca_retirada_id
       LEFT JOIN tipos tpr ON tpr.id = pr.tipo_id
       JOIN usuarios u ON u.id = t.usuario_id
       ${onde.length ? "WHERE " + onde.join(" AND ") : ""}
       ORDER BY t.ocorrido_em DESC, t.id DESC`,
    )
    .all(...args);
  return linhas
    .map((l) => ({ ...l, evento: l.peca_retirada ? "Troca" : "Instalação" }))
    .filter((l) => casaBusca(q, [l.maquina, l.posicao, l.posicao_codigo, l.peca, l.peca_retirada, l.serie, l.serie_retirada, l.tipo, l.tecnico, l.observacao]));
}

// ---------- leitura de tag ----------

/** O que é essa tag/código: uma posição, uma peça, ou nada cadastrado. */
export function identificarTag(valor) {
  const tag = normalizarTag(valor);
  if (!tag) return { tipo: "vazio" };
  const pos = db.prepare("SELECT id, codigo, nome FROM posicoes WHERE tag = ? OR codigo = ?").get(tag, tag);
  if (pos) return { tipo: "posicao", ...pos };
  const peca = db.prepare("SELECT id, codigo FROM pecas WHERE tag = ? OR codigo = ?").get(tag, tag);
  if (peca) {
    const onde = db.prepare(`SELECT a.posicao_id FROM (${SQL_ATUAL}) a WHERE a.peca_id = ?`).get(peca.id);
    return { tipo: "peca", ...peca, posicaoId: onde?.posicao_id ?? null };
  }
  return { tipo: "desconhecida", tag };
}

/** Prévia da troca: qual peça sai e qual entra (ou se a peça será cadastrada). Sem valor, peça nova sem tag. */
export function previaTroca(posicaoId, valor) {
  const pos = detalhePosicao(posicaoId);
  if (!pos) recusar("Posição não encontrada.");
  const lido = identificarTag(valor);
  // sem tag na peça: a peça é cadastrada só pelo tipo e nº de série
  if (lido.tipo === "vazio") return { nova: true, tag: null, sai: pos.peca, tipoSugerido: pos.tipo_id };
  if (lido.tipo === "posicao") recusar("Essa tag é de uma posição, não de uma peça.");
  if (lido.tipo === "desconhecida") {
    if (/^C-\d+$/.test(lido.tag)) recusar(`Peça ${lido.tag} não existe.`);
    return { nova: true, tag: lido.tag, sai: pos.peca, tipoSugerido: pos.tipo_id };
  }
  const peca = db.prepare("SELECT p.*, t.nome tipo FROM pecas p JOIN tipos t ON t.id = p.tipo_id WHERE p.id = ?").get(lido.id);
  if (lido.posicaoId === pos.id) recusar(`A peça ${peca.codigo} já está nesta posição.`);
  if (lido.posicaoId) {
    const outra = db.prepare("SELECT codigo FROM posicoes WHERE id = ?").get(lido.posicaoId);
    recusar(`A peça ${peca.codigo} está instalada em ${outra.codigo}. Retire-a de lá antes.`);
  }
  const aviso = peca.tipo_id !== pos.tipo_id ? `A peça ${peca.codigo} é ${peca.tipo}, e esta posição normalmente leva ${pos.tipo_previsto}.` : null;
  return { nova: false, entra: peca.codigo, sai: pos.peca, aviso };
}

/** Registra a troca (cadastrando a peça nova se a tag for desconhecida). Tudo numa transação. */
export function registrarTroca({ posicaoId, valor, tipoId, novoTipo, numeroSerie, observacao, pecaAtualEsperada }, usuario) {
  return transacao(() => {
    const pos = detalhePosicao(posicaoId);
    if (!pos || !pos.ativa) recusar("Posição inativa ou inexistente.");
    // outro técnico pode ter trocado enquanto esta tela estava aberta
    if ((pos.peca ?? "") !== (pecaAtualEsperada ?? "")) recusar("A posição mudou desde que você abriu a tela. Confira e tente de novo.");
    const previa = previaTroca(posicaoId, valor);
    let pecaId;
    if (previa.nova) {
      // "novo": peça que não está na lista, cadastrada aqui mesmo. Sem tipoId (uso interno), vale o da posição.
      const tipo = tipoId === "novo" ? tipos.salvar(novoTipo ?? {}) : tipoId === undefined ? pos.tipo_id : Number(tipoId);
      if (!db.prepare("SELECT 1 FROM tipos WHERE id = ?").get(tipo)) recusar("Escolha qual é a peça.");
      pecaId = db
        .prepare("INSERT INTO pecas (codigo, tipo_id, numero_serie, tag) VALUES ('tmp', ?, ?, ?)")
        .run(tipo, numeroSerie?.trim() || null, previa.tag).lastInsertRowid;
      db.prepare("UPDATE pecas SET codigo = ? WHERE id = ?").run(`C-${String(pecaId).padStart(4, "0")}`, pecaId);
    } else {
      pecaId = identificarTag(valor).id;
    }
    db.prepare(
      "INSERT INTO trocas (posicao_id, peca_id, peca_retirada_id, ocorrido_em, usuario_id, observacao) VALUES (?,?,?,?,?,?)",
    ).run(pos.id, pecaId, pos.peca_id ?? null, new Date().toISOString(), usuario.id, observacao?.trim() || null);
    return pecaId;
  });
}

// ---------- cadastros (gestor) ----------

const texto = (v, nome) => {
  const s = String(v ?? "").trim();
  if (!s) recusar(`Informe ${nome}.`);
  return s;
};
/** Converte violação de UNIQUE do SQLite em mensagem legível. */
function unico(fn, msg) {
  try {
    return fn();
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) recusar(msg);
    throw e;
  }
}

export const maquinas = {
  listar: () => db.prepare("SELECT * FROM maquinas ORDER BY nome").all(),
  obter: (id) => db.prepare("SELECT * FROM maquinas WHERE id = ?").get(id),
  salvar: (d, id) => {
    const nome = texto(d.nome, "o nome");
    const setor = String(d.setor ?? "").trim() || null;
    if (id) db.prepare("UPDATE maquinas SET nome = ?, setor = ? WHERE id = ?").run(nome, setor, id);
    else db.prepare("INSERT INTO maquinas (nome, setor) VALUES (?,?)").run(nome, setor);
  },
  alternar: (id) => db.prepare("UPDATE maquinas SET ativa = 1 - ativa WHERE id = ?").run(id),
};

export const tipos = {
  listar: () => db.prepare("SELECT * FROM tipos ORDER BY nome").all(),
  /** Tipos usados na máquina: os das posições dela e os das peças que já foram instaladas ali. */
  daMaquina: (maquinaId) =>
    db
      .prepare(
        `SELECT * FROM tipos WHERE id IN (
           SELECT tipo_id FROM posicoes WHERE maquina_id = ?
           UNION SELECT pc.tipo_id FROM trocas t JOIN posicoes p ON p.id = t.posicao_id JOIN pecas pc ON pc.id = t.peca_id WHERE p.maquina_id = ?
         ) ORDER BY nome`,
      )
      .all(maquinaId, maquinaId),
  salvar: (d, id) => {
    const nome = texto(d.nome, "o nome");
    const codigo = String(d.codigo ?? "").trim().toUpperCase() || null;
    const vida = Number(d.vida_util_dias);
    if (!Number.isInteger(vida) || vida < 1) recusar("A vida útil precisa ser um número inteiro de dias.");
    if (codigo && db.prepare("SELECT 1 FROM tipos WHERE codigo = ? AND id IS NOT ?").get(codigo, id ?? null)) recusar("Já existe um tipo com esse código.");
    return unico(() => {
      if (id) return db.prepare("UPDATE tipos SET nome = ?, codigo = ?, vida_util_dias = ? WHERE id = ?").run(nome, codigo, vida, id), id;
      return Number(db.prepare("INSERT INTO tipos (nome, codigo, vida_util_dias) VALUES (?,?,?)").run(nome, codigo, vida).lastInsertRowid);
    }, "Já existe um tipo com esse nome.");
  },
};

export const posicoes = {
  listar: () =>
    db
      .prepare(
        `SELECT p.*, m.nome maquina, t.nome tipo FROM posicoes p
         JOIN maquinas m ON m.id = p.maquina_id JOIN tipos t ON t.id = p.tipo_id
         ORDER BY m.nome, p.nome`,
      )
      .all(),
  criar: (d) =>
    transacao(() => {
      const nome = texto(d.nome, "o nome");
      const maquinaId = Number(d.maquina_id);
      const tipoId = Number(d.tipo_id);
      if (!maquinaId || !tipoId) recusar("Escolha a máquina e o tipo de peça.");
      const tag = normalizarTag(d.tag) || null;
      unico(() => {
        const id = db.prepare("INSERT INTO posicoes (codigo, nome, maquina_id, tipo_id, tag) VALUES ('tmp',?,?,?,?)").run(nome, maquinaId, tipoId, tag).lastInsertRowid;
        db.prepare("UPDATE posicoes SET codigo = ? WHERE id = ?").run(`P-${String(id).padStart(4, "0")}`, id);
      }, "Essa tag já está em uso.");
    }),
  salvar: (d, id) => {
    const nome = texto(d.nome, "o nome");
    const maquinaId = Number(d.maquina_id);
    const tipoId = Number(d.tipo_id);
    if (!maquinaId || !tipoId) recusar("Escolha a máquina e o tipo de peça.");
    db.prepare("UPDATE posicoes SET nome = ?, maquina_id = ?, tipo_id = ? WHERE id = ?").run(nome, maquinaId, tipoId, id);
  },
  vincularTag: (id, valor) => {
    const tag = normalizarTag(valor);
    if (!tag) recusar("Leia ou digite a tag.");
    if (db.prepare("SELECT 1 FROM pecas WHERE tag = ?").get(tag)) recusar("Essa tag já é de uma peça.");
    unico(() => db.prepare("UPDATE posicoes SET tag = ? WHERE id = ?").run(tag, id), "Essa tag já está em uso.");
  },
  alternar: (id) => db.prepare("UPDATE posicoes SET ativa = 1 - ativa WHERE id = ?").run(id),
};

export const usuarios = {
  listar: () => db.prepare("SELECT id, nome, matricula, papel, ativo FROM usuarios ORDER BY nome").all(),
  salvar: (d, id) => {
    const nome = texto(d.nome, "o nome");
    const matricula = texto(d.matricula, "a matrícula").toUpperCase();
    const papel = d.papel === "GESTOR" ? "GESTOR" : "TECNICO";
    unico(() => {
      if (id) db.prepare("UPDATE usuarios SET nome = ?, matricula = ?, papel = ? WHERE id = ?").run(nome, matricula, papel, id);
      else {
        const senha = String(d.senha ?? "");
        if (senha.length < 6) recusar("A senha precisa ter pelo menos 6 caracteres.");
        db.prepare("INSERT INTO usuarios (nome, matricula, senha, papel) VALUES (?,?,?,?)").run(nome, matricula, gerarHash(senha), papel);
      }
    }, "Já existe um usuário com essa matrícula.");
  },
  trocarSenha: (id, senha) => {
    if (String(senha ?? "").length < 6) recusar("A senha precisa ter pelo menos 6 caracteres.");
    db.prepare("UPDATE usuarios SET senha = ? WHERE id = ?").run(gerarHash(senha), id);
  },
  alternar: (id, atual) => {
    if (Number(id) === atual.id) recusar("Você não pode desativar o seu próprio usuário.");
    db.prepare("UPDATE usuarios SET ativo = 1 - ativo WHERE id = ?").run(id);
  },
};
