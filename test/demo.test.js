// A demonstração cria dados variados e coerentes. Rode com: npm test
process.env.BANCO = ":memory:";
const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { popularDemo, db } = await import("../db.js");
const r = await import("../regras.js");

test("demonstração tem todas as situações e só Instalação/Troca no histórico", () => {
  assert.equal(popularDemo(), true);
  assert.equal(popularDemo(), false); // só popula banco vazio
  const sits = new Set(r.listarPosicoes().map((p) => p.situacao));
  for (const s of ["vencido", "vencendo", "em_dia", "vazia"]) assert.ok(sits.has(s), s);
  const eventos = new Set(r.historico().map((h) => h.evento));
  assert.deepEqual([...eventos].sort(), ["Instalação", "Troca"]);
  assert.ok(r.resumo([]).trocasHoje >= 1);
  assert.ok(db.prepare("SELECT COUNT(*) n FROM usuarios WHERE papel = 'TECNICO'").get().n >= 2);
});

test("a tag NFC de exemplo (04:B7:49:51:D9:2A:81) abre o Eixo principal", () => {
  const lido = r.identificarTag("04:B7:49:51:D9:2A:81");
  assert.equal(lido.tipo, "posicao");
  assert.equal(lido.codigo, "P-0001");
});
