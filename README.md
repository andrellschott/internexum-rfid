# Internexum RFID: versão em JavaScript puro

Protótipo de controle de troca de peças por tag NFC. Sem framework, sem build, sem TypeScript.

## Rodar

Precisa só do Node.js 22.13 ou mais novo.

```
npm install
npm start
```

Abra http://localhost:3000. Na primeira vez o banco é criado com dados de demonstração:
- Gestor: `G001` / `gestor123`
- Técnicos: `T001` (Técnico Demo) e `T002` (Carlos Lima), senha `tecnico123`

Outra porta: `PORT=3200 npm start`. Para desenvolver com recarga automática: `npm run dev`. Testes: `npm test`.

## Como está organizado

| Arquivo | O que faz |
|---|---|
| `server.js` | Servidor Express: sessão em cookie e liga as rotas |
| `rotas.js` | Todas as rotas (páginas e formulários), usadas pelo servidor e pela versão estática |
| `db.js` | Abre o banco SQLite (`dados/rfid.db`) |
| `esquema.js` | Tabelas, migrações e dados de demonstração |
| `regras.js` | Regras do negócio: vencimento, painel, histórico, troca, cadastros |
| `auth.js` | Senhas (scrypt) e sessão em cookie assinado |
| `views/` | O HTML de cada tela, montado com template strings (`html.js` escapa tudo) |
| `public/estilo.css` | Todo o visual |
| `public/app.js` | O pouco de JavaScript do navegador: modais, leitura NFC, seletor de período |
| `index.html` e `web/` | Versão estática (GitHub Pages), veja abaixo |

## Banco

Um arquivo SQLite usando o SQLite que já vem no Node (`node:sqlite`). Não instala nada.
Tabelas: `usuarios`, `maquinas`, `tipos`, `posicoes`, `pecas` e `trocas`.

`trocas` é o histórico: cada instalação/troca é uma linha que nunca é alterada nem apagada
(o próprio banco bloqueia). A peça atual de cada posição é a da troca mais recente.

Para zerar os dados: pare o app, apague (ou renomeie) o arquivo `dados/rfid.db` e rode de novo. A demonstração tem 4 máquinas, 11 posições e um histórico de instalações e trocas com datas relativas ao dia de hoje.

## NFC no celular

A leitura NFC funciona no Chrome do Android, e só em `localhost` ou HTTPS. Para testar no celular
com o app rodando no computador: cabo USB + `chrome://inspect/#devices` → Port forwarding da
porta 3000 → abra `http://localhost:3000` no celular. Sem NFC, dá para digitar o código da tag.

## Versão estática (GitHub Pages)

`index.html` abre o mesmo app sem servidor: as rotas, regras e telas rodam no navegador, e o
banco é o mesmo SQLite compilado para o navegador ([sql.js](https://sql.js.org)), guardado no
`localStorage` do aparelho. Os endereços ficam como `#/painel`.

- Mesmos usuários e senhas da demonstração. A senha é conferida no navegador: serve para o protótipo, não é segurança de verdade.
- Cada aparelho tem seus próprios dados. No Perfil, **Restaurar demonstração** apaga o que foi registrado ali.
- Digitar o código da posição (ex.: `P-0001`) funciona em qualquer celular. A leitura NFC, só no Chrome do Android.

Peças que só existem nela: `web/db.js` (SQLite no navegador), `web/auth.js` (senha), `web/express.js`
(um Express mínimo que roda `rotas.js`) e `web/main.js` (troca de página e formulários). Um import map no
`index.html` faz `regras.js` e `rotas.js` usarem `web/db.js` e `web/auth.js` no lugar das versões do Node.

Para testar no computador, sirva a pasta com qualquer servidor de arquivos e abra `index.html`, por exemplo:
`node -e "const e=require(express);e().use(e.static(.)).listen(3300)"` e depois http://localhost:3300.
