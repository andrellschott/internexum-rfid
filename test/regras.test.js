// Testes das regras. Rode com: npm test  (usa um banco em memória)
process.env.BANCO = ":memory:";
const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { db } = await import("../db.js");
const { gerarHash } = await import("../auth.js");
const r = await import("../regras.js");

// dados fixos dos testes (não dependem da demonstração): 4 posições, a 4 vazia
{
  const DIA = 86_400_000;
  const diasAtras = (n) => new Date(Date.now() - n * DIA).toISOString();
  const g = db.prepare("INSERT INTO usuarios (nome, matricula, senha, papel) VALUES ('Gestor Teste', 'G001', ?, 'GESTOR')").run(gerarHash("x12345")).lastInsertRowid;
  const m = db.prepare("INSERT INTO maquinas (nome) VALUES (?)");
  const prensa = m.run("Prensa Hidráulica 01").lastInsertRowid;
  const esteira = m.run("Esteira Transportadora 02").lastInsertRowid;
  const t = db.prepare("INSERT INTO tipos (nome, vida_util_dias) VALUES (?,?)");
  const rol = t.run("Rolamento 6205", 90).lastInsertRowid;
  const cor = t.run("Correia A42", 180).lastInsertRowid;
  const p = db.prepare("INSERT INTO posicoes (codigo, nome, maquina_id, tipo_id) VALUES (?,?,?,?)");
  [["P-0001", "Eixo principal", prensa, rol], ["P-0002", "Eixo auxiliar", prensa, rol], ["P-0003", "Acionamento", esteira, cor], ["P-0004", "Tensionador", esteira, cor]].forEach((x) => p.run(...x));
  const c = db.prepare("INSERT INTO pecas (codigo, tipo_id) VALUES (?,?)");
  [rol, rol, cor].forEach((tp, i) => c.run(`C-000${i + 1}`, tp));
  const tr = db.prepare("INSERT INTO trocas (posicao_id, peca_id, ocorrido_em, usuario_id) VALUES (?,?,?,?)");
  tr.run(1, 1, diasAtras(100), g);
  tr.run(2, 2, diasAtras(85), g);
  tr.run(3, 3, diasAtras(30), g);
}
const gestor = db.prepare("SELECT * FROM usuarios WHERE matricula = 'G001'").get();
const atual = (posId) => r.detalhePosicao(posId).peca;

test("vencimento: vencido, vencendo e em dia", () => {
  const agora = new Date("2026-12-15T12:00:00-03:00");
  assert.equal(r.calcularVencimento("2026-12-01T12:00:00-03:00", 10, agora).situacao, "vencido");
  assert.equal(r.calcularVencimento("2026-12-10T12:00:00-03:00", 10, agora).dias, 5);
  assert.equal(r.calcularVencimento("2026-12-10T12:00:00-03:00", 10, agora).situacao, "vencendo");
  assert.equal(r.calcularVencimento("2026-12-15T12:00:00-03:00", 90, agora).situacao, "em_dia");
  assert.equal(r.calcularVencimento(null, 90, agora).situacao, "vazia");
});

test("busca ignora acento e maiúsculas", () => {
  assert.ok(r.casaBusca("prensa hidraulica", ["Prensa Hidráulica 01"]));
  assert.ok(!r.casaBusca("esteira", ["Prensa Hidráulica 01"]));
});

test("tag de posição abre a posição; tag desconhecida não", () => {
  db.prepare("UPDATE posicoes SET tag = '04AA01' WHERE codigo = 'P-0001'").run();
  assert.equal(r.identificarTag("04:aa:01").tipo, "posicao");
  assert.equal(r.identificarTag("FFFF").tipo, "desconhecida");
});

test("troca com tag nova cadastra a peça e passa a ser a peça atual", () => {
  const pos = r.detalhePosicao(4); // Tensionador, sem peça
  r.registrarTroca({ posicaoId: pos.id, valor: "04:BB:01", pecaAtualEsperada: "" }, gestor);
  const nova = atual(pos.id);
  assert.match(nova, /^C-\d{4}$/);
  assert.equal(r.historico({ posicaoId: pos.id })[0].evento, "Instalação");
});

test("troca de peça vira evento 'Troca' com peça que sai e que entra", () => {
  const antes = atual(3);
  r.registrarTroca({ posicaoId: 3, valor: "04:BB:02", pecaAtualEsperada: antes }, gestor);
  const h = r.historico({ posicaoId: 3 })[0];
  assert.equal(h.evento, "Troca");
  assert.equal(h.peca_retirada, antes);
});

test("bloqueios: peça em outra posição, posição alterada", () => {
  const instaladaNa4 = atual(4);
  assert.throws(() => r.previaTroca(3, instaladaNa4), /está instalada em P-0004/);
  assert.throws(() => r.registrarTroca({ posicaoId: 3, valor: "04:BB:03", pecaAtualEsperada: "C-9999" }, gestor), /mudou/);
});

test("histórico não pode ser alterado nem apagado", () => {
  assert.throws(() => db.prepare("DELETE FROM trocas").run(), /não pode ser apagado/);
  assert.throws(() => db.prepare("UPDATE trocas SET observacao = 'x'").run(), /não pode ser alterado/);
});

test("cadastros recusam duplicados com mensagem clara", () => {
  assert.throws(() => r.tipos.salvar({ nome: "Correia A42", vida_util_dias: 10 }), /Já existe um tipo/);
  assert.throws(() => r.usuarios.salvar({ nome: "X", matricula: "g001", senha: "123456" }), /Já existe um usuário/);
  assert.throws(() => r.posicoes.vincularTag(2, "04:aa:01"), /em uso/);
});

test("tipo de peça tem código opcional, único e em maiúsculas", () => {
  r.tipos.salvar({ nome: "Filtro de ar", codigo: " fil-01 ", vida_util_dias: 30 });
  assert.equal(r.tipos.listar().find((t) => t.nome === "Filtro de ar").codigo, "FIL-01");
  assert.throws(() => r.tipos.salvar({ nome: "Outro filtro", codigo: "FIL-01", vida_util_dias: 30 }), /código/);
  r.tipos.salvar({ nome: "Sem código", vida_util_dias: 10 }); // código é opcional
});

test("posição pode ser editada: nome, máquina e tipo", () => {
  const filtro = r.tipos.listar().find((t) => t.nome === "Filtro de ar");
  const p = r.posicoes.listar().find((x) => x.id === 2);
  r.posicoes.salvar({ nome: "Eixo aux.", maquina_id: p.maquina_id, tipo_id: filtro.id }, 2);
  const depois = r.posicoes.listar().find((x) => x.id === 2);
  assert.equal(depois.nome, "Eixo aux.");
  assert.equal(depois.tipo, "Filtro de ar");
});

test("peça nova pode ser de outro tipo, e o vencimento usa a vida útil dela", () => {
  const filtro = r.tipos.listar().find((t) => t.nome === "Filtro de ar"); // 30 dias
  const antes = atual(3); // posição de Correia A42 (180 dias)
  assert.equal(r.previaTroca(3, "04:DD:01").tipoSugerido, r.detalhePosicao(3).tipo_id);
  r.registrarTroca({ posicaoId: 3, valor: "04:DD:01", tipoId: filtro.id, pecaAtualEsperada: antes }, gestor);
  const p = r.detalhePosicao(3);
  assert.equal(p.tipo, "Filtro de ar");
  assert.equal(p.dias, 30);
});

test("peça já cadastrada de outro tipo entra, com aviso", () => {
  const correia = atual(4); // Correia A42 no Tensionador
  r.registrarTroca({ posicaoId: 4, valor: "04:DD:02", pecaAtualEsperada: correia }, gestor); // libera a correia
  const previa = r.previaTroca(1, correia); // Eixo principal é de Rolamento
  assert.match(previa.aviso, /Correia A42/);
});

test("instalação pode cadastrar na hora uma peça que não está na lista", () => {
  const antes = atual(4);
  r.registrarTroca(
    { posicaoId: 4, valor: "04:EE:01", tipoId: "novo", novoTipo: { nome: "Correia Gates XPZ 1250", codigo: "gat-1250", vida_util_dias: "45" }, pecaAtualEsperada: antes },
    gestor,
  );
  const p = r.detalhePosicao(4);
  assert.equal(p.tipo, "Correia Gates XPZ 1250");
  assert.equal(p.dias, 45);
  assert.equal(r.tipos.listar().find((t) => t.nome === "Correia Gates XPZ 1250").codigo, "GAT-1250");
  // dados inválidos não deixam nada pela metade
  const depois = atual(4);
  assert.throws(() => r.registrarTroca({ posicaoId: 4, valor: "04:EE:02", tipoId: "novo", novoTipo: { nome: "", vida_util_dias: "10" }, pecaAtualEsperada: depois }, gestor), /nome/);
  assert.equal(atual(4), depois);
  assert.equal(r.identificarTag("04:EE:02").tipo, "desconhecida");
});

test("sem escolher a peça, a instalação é recusada", () => {
  const antes = atual(4);
  assert.throws(() => r.registrarTroca({ posicaoId: 4, valor: "04:EE:03", tipoId: "", pecaAtualEsperada: antes }, gestor), /Escolha/);
});

test("trocas hoje conta pela data em que a troca aconteceu", () => {
  const antes = r.resumo([]).trocasHoje;
  db.prepare("INSERT INTO trocas (posicao_id, peca_id, ocorrido_em, usuario_id) VALUES (2, 2, ?, 1)").run(new Date(Date.now() - 5 * 86_400_000).toISOString());
  assert.equal(r.resumo([]).trocasHoje, antes); // registrada hoje, mas aconteceu há 5 dias
});

test("troca sem tag na peça: registra pelo tipo e nº de série", () => {
  const antes = atual(4);
  const previa = r.previaTroca(4, "");
  assert.equal(previa.nova, true);
  assert.equal(previa.tag, null);
  const id = r.registrarTroca({ posicaoId: 4, valor: "", tipoId: String(r.detalhePosicao(4).tipo_id), numeroSerie: "SN-SEMTAG", pecaAtualEsperada: antes }, gestor);
  const peca = db.prepare("SELECT tag, numero_serie, codigo FROM pecas WHERE id = ?").get(id);
  assert.equal(peca.tag, null);
  assert.equal(peca.numero_serie, "SN-SEMTAG");
  assert.equal(atual(4), peca.codigo);
  // duas peças sem tag não colidem
  r.registrarTroca({ posicaoId: 4, valor: "", tipoId: String(r.detalhePosicao(4).tipo_id), pecaAtualEsperada: peca.codigo }, gestor);
});

test("tipos da máquina: só os das posições dela e das peças já instaladas ali", () => {
  const torno = db.prepare("INSERT INTO maquinas (nome) VALUES ('Torno Teste')").run().lastInsertRowid;
  const fuso = db.prepare("INSERT INTO tipos (nome, vida_util_dias) VALUES ('Fuso de esferas', 200)").run().lastInsertRowid;
  const pos = db.prepare("INSERT INTO posicoes (codigo, nome, maquina_id, tipo_id) VALUES ('P-0090','Fuso',?,?)").run(torno, fuso).lastInsertRowid;
  assert.deepEqual(r.tipos.daMaquina(torno).map((t) => t.nome), ["Fuso de esferas"]);
  // peça de outro tipo instalada ali passa a aparecer também
  const rol = db.prepare("SELECT id FROM tipos WHERE nome = 'Rolamento 6205'").get().id;
  r.registrarTroca({ posicaoId: pos, valor: "", tipoId: String(rol), pecaAtualEsperada: "" }, gestor);
  assert.deepEqual(r.tipos.daMaquina(torno).map((t) => t.nome), ["Fuso de esferas", "Rolamento 6205"]);
});

test("trocar a tag de uma posição que já tem tag", () => {
  r.posicoes.vincularTag(1, "04:AA:00:01");
  r.posicoes.vincularTag(1, "04:AA:00:02");
  assert.equal(r.identificarTag("04AA0002").id, 1);
  assert.equal(r.identificarTag("04AA0001").tipo, "desconhecida");
});
