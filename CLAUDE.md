# Drums — regras do projeto

- Responder sempre em português de Portugal, e escrever todos os textos da app em português de Portugal.
- Em cada versão nova, subir `Versão N` no `index.html`, `drums-vN` no `sw.js` e «Versão atual» no `README.md`. Os números têm de coincidir (há testes que confirmam).
- Em cada versão nova, subir também `APPV` e reescrever `NEWS` no `index.html` com um resumo curto, para o utilizador, só das novidades dessa versão. É o que aparece no resumo depois de atualizar (há um teste que confirma que `APPV` é igual a `Versão N`).
- Correr `npm install` uma vez e `npm test` antes de cada commit.
- O site publica-se sozinho no GitHub Pages a partir do ramo `main`.

Ver o `README.md` para as funcionalidades e o `test/app.test.js` para os testes (jsdom).
