// Versão estática: roda as mesmas rotas do servidor dentro do navegador.
// Os endereços viram "#/painel"; formulários e links são tratados aqui.
import { db, popularDemo, salvar, restaurar } from "./db.js";
import { Router, executar } from "./express.js";
import { registrarRotas } from "../rotas.js";

const SESSAO = "internexum-rfid:sessao";
window.MODO_ESTATICO = true; // app.js monta o link da tag com "#"
if (popularDemo()) salvar();

const app = Router();
app.use((req, res, next) => {
  const id = Number(localStorage.getItem(SESSAO));
  req.usuario = id ? db.prepare("SELECT id, nome, matricula, papel FROM usuarios WHERE id = ? AND ativo = 1").get(id) : null;
  next();
});
registrarRotas(app, {
  Router,
  entrar: (_res, id) => localStorage.setItem(SESSAO, String(id)),
  sair: () => localStorage.removeItem(SESSAO),
});

let mostrando = null; // endereço da página na tela (o "referer" das ações)

function ir(url, { metodo = "GET", corpo = [], substituir = false } = {}) {
  if (metodo === "POST" && url === "/restaurar") {
    restaurar();
    localStorage.removeItem(SESSAO);
    location.hash = "#/login";
    location.reload();
    return;
  }
  let r = executar(app, { metodo, url, corpo, referer: mostrando ?? "/painel" });
  if (metodo === "POST") salvar();
  for (let n = 0; r.tipo === "redirect" && n < 5; n++) {
    url = r.url;
    r = executar(app, { metodo: "GET", url, referer: mostrando ?? "/painel" });
  }
  const hash = `#${url}`;
  if (location.hash !== hash) history[substituir ? "replaceState" : "pushState"](null, "", hash);
  mostrar(r.html, url);
}

function mostrar(html, url) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  document.title = doc.title;
  document.body.innerHTML = doc.body.innerHTML;
  // links internos viram "#/…" e imagens apontam para a pasta public/
  for (const a of document.querySelectorAll('a[href^="/"]')) a.setAttribute("href", `#${a.getAttribute("href")}`);
  for (const img of document.querySelectorAll('img[src^="/"]')) img.setAttribute("src", `public${img.getAttribute("src")}`);
  const caminho = url.split("?")[0];
  if (caminho === "/login") dicaLogin();
  if (caminho === "/perfil") botaoRestaurar();
  mostrando = url;
  window.ativarPagina?.();
  window.scrollTo(0, 0);
}

function dicaLogin() {
  document.querySelector("form")?.insertAdjacentHTML(
    "beforeend",
    `<p class="ajuda">Versão de demonstração. Gestor: <b>G001</b> / gestor123. Técnico: <b>T001</b> / tecnico123.</p>`,
  );
}

function botaoRestaurar() {
  document.querySelector(".formulario")?.insertAdjacentHTML(
    "beforeend",
    `<p class="ajuda">Versão de demonstração: os dados ficam só neste aparelho.</p>
     <form method="post" action="/restaurar" onsubmit="return confirm('Apagar o que foi registrado neste aparelho e voltar aos dados de demonstração?')">
       <button class="botao secundario largo">Restaurar demonstração</button>
     </form>`,
  );
}

document.addEventListener("submit", (e) => {
  const form = e.target;
  const acao = form.getAttribute("action") ?? mostrando;
  if (!acao?.startsWith("/") || e.defaultPrevented) return;
  e.preventDefault();
  const dados = [...new FormData(form, e.submitter)].filter(([, v]) => typeof v === "string");
  if ((form.getAttribute("method") ?? "get").toLowerCase() === "post") ir(acao, { metodo: "POST", corpo: dados });
  else ir(`${acao}?${new URLSearchParams(dados)}`);
});

addEventListener("hashchange", () => {
  const url = location.hash.slice(1) || "/";
  if (url !== mostrando) ir(url, { substituir: true });
});

ir(location.hash.slice(1) || "/", { substituir: true });
