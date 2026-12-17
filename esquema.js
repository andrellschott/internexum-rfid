// Esquema, migrações e dados de demonstração. Compartilhado pelo servidor (node:sqlite)
// e pela versão estática (SQLite no navegador): recebe o banco já aberto.

/** Tag NFC real usada como exemplo na demonstração (NTAG215): fica no Eixo principal (P-0001). */
export const TAG_EXEMPLO = "04B74951D92A81";

/** Cria as tabelas no banco e devolve transacao() e popularDemo() ligados a ele. */
export function montarBanco(db, gerarHash) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id        INTEGER PRIMARY KEY,
    nome      TEXT NOT NULL,
    matricula TEXT NOT NULL UNIQUE,
    senha     TEXT NOT NULL,                -- hash scrypt "sal:hash"
    papel     TEXT NOT NULL CHECK (papel IN ('TECNICO','GESTOR')),
    ativo     INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS maquinas (
    id    INTEGER PRIMARY KEY,
    nome  TEXT NOT NULL,
    setor TEXT,
    ativa INTEGER NOT NULL DEFAULT 1
  );

  -- tipo de peça e quantos dias ela dura
  CREATE TABLE IF NOT EXISTS tipos (
    id             INTEGER PRIMARY KEY,
    nome           TEXT NOT NULL UNIQUE,
    vida_util_dias INTEGER NOT NULL CHECK (vida_util_dias > 0)
  );

  -- lugar da máquina onde a peça vai (tem tag própria)
  CREATE TABLE IF NOT EXISTS posicoes (
    id         INTEGER PRIMARY KEY,
    codigo     TEXT NOT NULL UNIQUE,         -- P-0001
    nome       TEXT NOT NULL,
    maquina_id INTEGER NOT NULL REFERENCES maquinas(id),
    tipo_id    INTEGER NOT NULL REFERENCES tipos(id),
    tag        TEXT UNIQUE,
    ativa      INTEGER NOT NULL DEFAULT 1
  );

  -- a peça física
  CREATE TABLE IF NOT EXISTS pecas (
    id           INTEGER PRIMARY KEY,
    codigo       TEXT NOT NULL UNIQUE,       -- C-0001
    tipo_id      INTEGER NOT NULL REFERENCES tipos(id),
    numero_serie TEXT,
    tag          TEXT UNIQUE,
    criada_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );

  -- histórico: cada linha é uma instalação/troca. Nunca é alterada nem apagada.
  -- A peça atual de uma posição é a da troca mais recente dela.
  CREATE TABLE IF NOT EXISTS trocas (
    id              INTEGER PRIMARY KEY,
    posicao_id      INTEGER NOT NULL REFERENCES posicoes(id),
    peca_id         INTEGER NOT NULL REFERENCES pecas(id),
    peca_retirada_id INTEGER REFERENCES pecas(id),
    ocorrido_em     TEXT NOT NULL,
    registrado_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    usuario_id      INTEGER NOT NULL REFERENCES usuarios(id),
    observacao      TEXT
  );
  CREATE INDEX IF NOT EXISTS trocas_posicao ON trocas(posicao_id, ocorrido_em);

  CREATE TRIGGER IF NOT EXISTS trocas_sem_update BEFORE UPDATE ON trocas
  BEGIN SELECT RAISE(ABORT, 'O histórico não pode ser alterado'); END;
  CREATE TRIGGER IF NOT EXISTS trocas_sem_delete BEFORE DELETE ON trocas
  BEGIN SELECT RAISE(ABORT, 'O histórico não pode ser apagado'); END;
  `);

  // migração: código do tipo de peça (opcional, único)
  if (!db.prepare("PRAGMA table_info(tipos)").all().some((c) => c.name === "codigo")) db.exec("ALTER TABLE tipos ADD COLUMN codigo TEXT");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS tipos_codigo ON tipos(codigo) WHERE codigo IS NOT NULL");

  // demonstração criada antes da tag de exemplo: o Eixo principal troca a tag fictícia pela real
  db.prepare(
    `UPDATE posicoes SET tag = ? WHERE codigo = 'P-0001' AND tag = '04A00001'
       AND NOT EXISTS (SELECT 1 FROM posicoes WHERE tag = ?) AND NOT EXISTS (SELECT 1 FROM pecas WHERE tag = ?)`,
  ).run(TAG_EXEMPLO, TAG_EXEMPLO, TAG_EXEMPLO);

  /** Executa fn numa transação: tudo ou nada. */
  function transacao(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const r = fn();
      db.exec("COMMIT");
      return r;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }

  /** Dados de demonstração, só se o banco estiver vazio. Datas relativas a hoje. */
  function popularDemo() {
    if (db.prepare("SELECT COUNT(*) n FROM usuarios").get().n > 0) return false;
    const DIA = 86_400_000;
    const diasAtras = (n) => new Date(Date.now() - n * DIA - (n ? 3 * 3_600_000 : 0)).toISOString();
    transacao(() => {
      const u = db.prepare("INSERT INTO usuarios (nome, matricula, senha, papel) VALUES (?,?,?,?)");
      const usuarios = [
        u.run("Gestor Demo", "G001", gerarHash("gestor123"), "GESTOR").lastInsertRowid,
        u.run("Técnico Demo", "T001", gerarHash("tecnico123"), "TECNICO").lastInsertRowid,
        u.run("Carlos Lima", "T002", gerarHash("tecnico123"), "TECNICO").lastInsertRowid,
      ];

      const m = db.prepare("INSERT INTO maquinas (nome, setor) VALUES (?,?)");
      const maq = {
        prensa: m.run("Prensa Hidráulica 01", "Estamparia").lastInsertRowid,
        esteira: m.run("Esteira Transportadora 02", "Expedição").lastInsertRowid,
        torno: m.run("Torno CNC 03", "Usinagem").lastInsertRowid,
        compressor: m.run("Compressor 04", "Utilidades").lastInsertRowid,
      };

      const t = db.prepare("INSERT INTO tipos (nome, codigo, vida_util_dias) VALUES (?,?,?)");
      const tipo = {
        rol6205: t.run("Rolamento 6205", "ROL-6205", 90).lastInsertRowid,
        rol6305: t.run("Rolamento 6305", "ROL-6305", 120).lastInsertRowid,
        correia: t.run("Correia A42", "COR-A42", 180).lastInsertRowid,
        filtro: t.run("Filtro de óleo", "FIL-OLEO", 60).lastInsertRowid,
        mangueira: t.run("Mangueira hidráulica", "MAN-HID", 365).lastInsertRowid,
      };

      // posição: [nome, máquina, tipo, tem tag?, há quantos dias cada peça foi instalada (a última é a atual)]
      const posicoes = [
        ["Eixo principal", "prensa", "rol6205", true, [200, 95]], // vencida
        ["Eixo auxiliar", "prensa", "rol6205", true, [150, 84]], // vence em 6 dias
        ["Filtro hidráulico", "prensa", "filtro", true, [130, 70, 10]],
        ["Mangueira de pressão", "prensa", "mangueira", false, [300]],
        ["Acionamento", "esteira", "correia", true, [400, 210, 30]],
        ["Tensionador", "esteira", "correia", true, [175]], // vence em 5 dias
        ["Rolo de retorno", "esteira", "rol6305", false, [125]], // vencida
        ["Fuso", "torno", "rol6305", true, [240, 0]], // trocada hoje
        ["Filtro de óleo", "torno", "filtro", false, []], // sem peça
        ["Correia do motor", "compressor", "correia", true, [90]],
        ["Filtro de óleo", "compressor", "filtro", false, [100, 40]],
      ];

      const p = db.prepare("INSERT INTO posicoes (codigo, nome, maquina_id, tipo_id, tag) VALUES (?,?,?,?,?)");
      const c = db.prepare("INSERT INTO pecas (codigo, tipo_id, numero_serie, tag) VALUES (?,?,?,?)");
      const tr = db.prepare("INSERT INTO trocas (posicao_id, peca_id, peca_retirada_id, ocorrido_em, registrado_em, usuario_id) VALUES (?,?,?,?,?,?)");
      const dois = (n) => String(n).padStart(2, "0");
      let nPeca = 0;
      let vez = 0;
      posicoes.forEach(([nome, mq, tp, temTag, instalacoes], i) => {
        const n = i + 1;
        const posId = p.run(`P-${String(n).padStart(4, "0")}`, nome, maq[mq], tipo[tp], temTag ? (n === 1 ? TAG_EXEMPLO : `04A000${dois(n)}`) : null).lastInsertRowid;
        let anterior = null;
        for (const dias of instalacoes) {
          nPeca++;
          const pecaId = c.run(`C-${String(nPeca).padStart(4, "0")}`, tipo[tp], `SN-${2400 + nPeca}`, `04C000${dois(nPeca)}`).lastInsertRowid;
          const quando = diasAtras(dias);
          tr.run(posId, pecaId, anterior, quando, quando, usuarios[1 + (vez++ % 2)]);
          anterior = pecaId;
        }
      });
    });
    return true;
  }

  return { transacao, popularDemo };
}
