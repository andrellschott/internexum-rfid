// Versão estática: o mesmo SQLite, compilado para o navegador (sql.js), guardado no
// localStorage deste aparelho. Imita a API do node:sqlite que regras.js usa.
import { montarBanco } from "../esquema.js";
import { gerarHash } from "./auth.js";

export const VERSAO_SQLJS = "1.12.0";
const SQL = await window.initSqlJs({ locateFile: (f) => `https://cdn.jsdelivr.net/npm/sql.js@${VERSAO_SQLJS}/dist/${f}` });
const CHAVE = "internexum-rfid:banco";

const paraBase64 = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const deBase64 = (txt) => Uint8Array.from(atob(txt), (c) => c.charCodeAt(0));
// node:sqlite aceita undefined/boolean; sql.js não
const valores = (args) => args.map((v) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v));

class Consulta {
  constructor(bruto, sql) {
    this.bruto = bruto;
    this.sql = sql;
  }
  #com(args, fn) {
    const st = this.bruto.prepare(this.sql);
    try {
      st.bind(valores(args));
      return fn(st);
    } finally {
      st.free();
    }
  }
  get(...args) {
    return this.#com(args, (st) => (st.step() ? st.getAsObject() : undefined));
  }
  all(...args) {
    return this.#com(args, (st) => {
      const linhas = [];
      while (st.step()) linhas.push(st.getAsObject());
      return linhas;
    });
  }
  run(...args) {
    this.bruto.run(this.sql, valores(args));
    return { changes: this.bruto.getRowsModified(), lastInsertRowid: this.bruto.exec("SELECT last_insert_rowid()")[0].values[0][0] };
  }
}

const salvo = localStorage.getItem(CHAVE);
const bruto = new SQL.Database(salvo ? deBase64(salvo) : undefined);

export const db = {
  prepare: (sql) => new Consulta(bruto, sql),
  exec: (sql) => void bruto.exec(sql),
};
db.exec("PRAGMA foreign_keys = ON;");

export const { transacao, popularDemo } = montarBanco(db, gerarHash);

/** Grava o banco no aparelho (depois de cada ação que altera dados). */
export function salvar() {
  const bytes = bruto.export(); // export() reabre o banco e zera os PRAGMAs
  db.exec("PRAGMA foreign_keys = ON;");
  localStorage.setItem(CHAVE, paraBase64(bytes));
}

/** Apaga tudo deste aparelho e volta para a demonstração. */
export function restaurar() {
  localStorage.removeItem(CHAVE);
}
