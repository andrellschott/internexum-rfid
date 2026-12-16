// Internexum RFID: servidor. Rode com: node server.js  (abre em http://localhost:3000)
import express from "express";
import { db, popularDemo } from "./db.js";
import { criarSessao, lerSessao, lerCookies } from "./auth.js";
import { registrarRotas } from "./rotas.js";

const PORTA = Number(process.env.PORT ?? 3000);
if (popularDemo()) console.log("Banco novo: dados de demonstração criados (G001/gestor123, T001/tecnico123).");

const app = express();
app.disable("x-powered-by");
app.use(express.urlencoded({ extended: false }));
app.use(express.static("public"));

// sessão num cookie assinado
app.use((req, res, next) => {
  const id = lerSessao(lerCookies(req).sessao);
  req.usuario = id ? db.prepare("SELECT id, nome, matricula, papel FROM usuarios WHERE id = ? AND ativo = 1").get(id) : null;
  next();
});

registrarRotas(app, {
  Router: express.Router,
  entrar: (res, id) => res.setHeader("Set-Cookie", `sessao=${criarSessao(id)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200`),
  sair: (res) => res.setHeader("Set-Cookie", "sessao=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"),
});

app.listen(PORTA, () => console.log(`Internexum RFID rodando em http://localhost:${PORTA}`));
