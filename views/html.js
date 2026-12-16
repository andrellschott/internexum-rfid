// Montagem de HTML com template strings. Tudo que entra por ${...} é escapado,
// exceto o que já veio de html`...` (ou de cru()), para evitar injeção de HTML.

class Html {
  constructor(texto) {
    this.texto = texto;
  }
  toString() {
    return this.texto;
  }
}

const escapar = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function valor(v) {
  if (v === null || v === undefined || v === false) return "";
  if (Array.isArray(v)) return v.map(valor).join("");
  if (v instanceof Html) return v.texto;
  return escapar(v);
}

export function html(partes, ...valores) {
  let s = partes[0];
  valores.forEach((v, i) => (s += valor(v) + partes[i + 1]));
  return new Html(s);
}

/** HTML já pronto, sem escapar (use só com texto fixo). */
export const cru = (s) => new Html(s);

// ---------- formatação ----------

const FUSO = "America/Sao_Paulo";
const fData = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" });
const fDataHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" });
export const data = (iso) => (iso ? fData.format(new Date(iso)) : "");
export const dataHora = (iso) => (iso ? fDataHora.format(new Date(iso)) : "");
