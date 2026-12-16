// Um Express mínimo para rodar rotas.js no navegador: get/post/use, Router,
// parâmetros (:id), middlewares e tratador de erro (4 argumentos).

function compilar(caminho, exato) {
  const chaves = [];
  const fonte = caminho.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:(\w+)/g, (_, k) => (chaves.push(k), "([^/]+)"));
  return { re: new RegExp(`^${fonte}${exato ? "/?$" : "(?=/|$)"}`), chaves };
}

export function Router() {
  const pilha = [];
  const r = {
    pilha,
    use(...args) {
      const caminho = typeof args[0] === "string" ? args.shift() : "/";
      for (const fn of args) pilha.push({ metodo: null, ...compilar(caminho === "/" ? "" : caminho, false), fn });
      return r;
    },
  };
  for (const metodo of ["get", "post"]) {
    r[metodo] = (caminho, ...fns) => {
      for (const fn of fns) pilha.push({ metodo: metodo.toUpperCase(), ...compilar(caminho, true), fn });
      return r;
    };
  }
  return r;
}

/** Percorre a pilha como o Express: next() segue, next(erro) pula para os tratadores de erro. */
function percorrer(router, req, res, base, fim) {
  let i = 0;
  const next = (erro) => {
    if (res.terminou) return;
    const camada = router.pilha[i++];
    if (!camada) return fim(erro);
    if (camada.metodo && camada.metodo !== req.method) return next(erro);
    const resto = req.path.slice(base.length) || "/";
    const achou = camada.re.exec(resto);
    if (!achou) return next(erro);
    camada.chaves.forEach((k, j) => (req.params[k] = decodeURIComponent(achou[j + 1])));
    const fn = camada.fn;
    try {
      if (fn.pilha) return percorrer(fn, req, res, base + achou[0], next); // sub-router montado
      if (erro) return fn.length === 4 ? fn(erro, req, res, next) : next(erro);
      if (fn.length === 4) return next();
      fn(req, res, next);
    } catch (e) {
      next(e);
    }
  };
  next();
}

const objeto = (pares) => {
  const o = {};
  for (const [k, v] of pares) o[k] = k in o ? [].concat(o[k], v) : v;
  return o;
};

/** Roda uma requisição e devolve { tipo: "html", html, status } ou { tipo: "redirect", url }. */
export function executar(app, { metodo, url, corpo = [], referer }) {
  const [path, busca = ""] = url.split("?");
  const req = {
    method: metodo,
    path,
    originalUrl: url,
    query: objeto(new URLSearchParams(busca)),
    body: objeto(corpo),
    params: {},
    get: (h) => (h.toLowerCase() === "referer" ? referer : undefined),
  };
  let saida = null;
  const res = {
    terminou: false,
    statusCode: 200,
    status(c) {
      res.statusCode = c;
      return res;
    },
    send(html) {
      res.terminou = true;
      saida = { tipo: "html", html: String(html), status: res.statusCode };
    },
    redirect(destino) {
      res.terminou = true;
      saida = { tipo: "redirect", url: destino };
    },
    setHeader() {},
  };
  percorrer(app, req, res, "", (erro) => {
    if (erro) throw erro;
  });
  return saida ?? { tipo: "html", html: "Página não encontrada", status: 404 };
}
