// Senhas com scrypt e sessão num cookie assinado (HMAC). Só usa o módulo crypto do Node.
import { scryptSync, randomBytes, timingSafeEqual, createHmac } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";

export function gerarHash(senha) {
  const sal = randomBytes(16).toString("hex");
  return `${sal}:${scryptSync(senha, sal, 32).toString("hex")}`;
}

export function conferirSenha(senha, guardado) {
  const [sal, hash] = String(guardado).split(":");
  if (!sal || !hash) return false;
  const a = scryptSync(senha, sal, 32);
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

// segredo da assinatura: variável de ambiente ou um arquivo criado na primeira execução
function segredo() {
  if (process.env.SEGREDO) return process.env.SEGREDO;
  const arq = "dados/.segredo";
  if (!existsSync(arq)) {
    mkdirSync("dados", { recursive: true });
    writeFileSync(arq, randomBytes(32).toString("hex"));
  }
  return readFileSync(arq, "utf8");
}
const SEGREDO = segredo();
const DURACAO_MS = 12 * 60 * 60 * 1000; // 12 horas

const assinar = (txt) => createHmac("sha256", SEGREDO).update(txt).digest("base64url");

export function criarSessao(usuarioId) {
  const dados = Buffer.from(JSON.stringify({ id: usuarioId, exp: Date.now() + DURACAO_MS })).toString("base64url");
  return `${dados}.${assinar(dados)}`;
}

/** Devolve o id do usuário da sessão, ou null se inválida/expirada. */
export function lerSessao(valor) {
  if (!valor) return null;
  const [dados, assinatura] = String(valor).split(".");
  if (!dados || !assinatura) return null;
  const esperada = Buffer.from(assinar(dados));
  const recebida = Buffer.from(assinatura);
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return null;
  try {
    const { id, exp } = JSON.parse(Buffer.from(dados, "base64url").toString());
    return exp > Date.now() ? id : null;
  } catch {
    return null;
  }
}

export function lerCookies(req) {
  const saida = {};
  for (const parte of (req.headers.cookie ?? "").split(";")) {
    const i = parte.indexOf("=");
    if (i > 0) saida[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim());
  }
  return saida;
}
