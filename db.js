// Banco: um arquivo SQLite (dados/rfid.db), aberto com o SQLite que já vem no Node.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { gerarHash } from "./auth.js";
import { montarBanco } from "./esquema.js";

const ARQUIVO = process.env.BANCO ?? "dados/rfid.db";
if (ARQUIVO !== ":memory:") mkdirSync(dirname(ARQUIVO), { recursive: true });

export const db = new DatabaseSync(ARQUIVO);
db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");

export const { transacao, popularDemo } = montarBanco(db, gerarHash);
