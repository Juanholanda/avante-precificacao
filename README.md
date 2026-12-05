# Avante Motors · Preço e resultado

Programa de precificação e resultado mensal da Avante Motors, mantido pela Carimar Contabilidade.

Endereço: **https://avante.carimar.com.br**

## Onde ficam os dados

O servidor só entrega o programa. Carros, vendas e custos ficam guardados **no navegador de quem usa**
(localStorage). Nenhum dado da loja passa por este repositório.

O navegador separa os dados por endereço. Use sempre `https://avante.carimar.com.br`,
nunca o endereço `github.io`, senão os dados aparecem vazios.

## Publicar uma versão nova

1. Altere o `index.html`.
2. Aumente a versão nos **dois lugares**, no formato ano.mês.dia (`2026.12.20`, ou `2026.12.20-2` no mesmo dia):
   - `index.html`: `const APP_VERSION='...'`
   - `versao.json`: `"versao": "..."`
3. (Opcional) Atualize a lista `NOVIDADES` no `index.html`. Ela aparece uma vez para o cliente.
4. Rode os testes e envie para a branch `main`. O GitHub Pages publica sozinho em 1 a 2 minutos.

Quem estiver com o programa aberto vê o aviso **"Saiu uma versão nova do programa — Atualizar agora"**
em até 30 minutos, ou ao voltar para a aba. O GitHub Pages guarda cópia por até 10 minutos, então um F5
logo depois da publicação pode ainda trazer a versão anterior.

## Testes

```bash
node testes/testes.js index.html
```

Precisa do Node e do Playwright com o Chromium. São 53 conferências: impostos com conta feita à mão, preço,
mês proporcional, simulador, teclado, datas, cópia de segurança, planilha, contraste, celular, impressão e
aviso de versão nova. Para testar também a leitura dos dados da versão antiga, passe o arquivo antigo como segundo argumento.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `index.html` | O programa inteiro (inclui a biblioteca SheetJS 0.20.3). |
| `versao.json` | Versão publicada, lida pelo programa para avisar que saiu atualização. |
| `CNAME` | Endereço próprio `avante.carimar.com.br`. |
| `.nojekyll` | Publica os arquivos como estão. |
| `testes/` | Testes automáticos. |
