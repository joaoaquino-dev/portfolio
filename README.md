# João Aquino — Portfólio

Site pessoal apresentando minha experiência de desenvolvimento no INSS e meus quatro produtos em produção: **Pellum**, **Studio Dinha Aquino**, **Soma** e **Aquino Code**.

**No ar:** https://joaoaquino-dev.github.io/portfolio/

## Princípios deste portfólio

- **HTML, CSS e JavaScript puros**, sem etapa de build e sem dependências externas.
- **Carregamento imediato:** sem tela de carregamento artificial, com dimensões explícitas em todas as imagens para evitar layout shift (CLS).
- **Telas reais + arquitetura:** cada projeto mostra capturas reais do sistema (com ampliação em `<dialog>` nativo) e um painel técnico com as decisões de banco de dados, segurança e entrega.
- **Atividade real do GitHub:** número de commits e data da última atualização lidos da API pública do GitHub com cache de 30 minutos em `sessionStorage` e fallback estático no HTML.
- **Acessibilidade e tema:** suporte a modo claro/escuro respeitando `prefers-color-scheme`, navegação por teclado nas abas e respeito a `prefers-reduced-motion`.

## Estrutura

```text
index.html        Estrutura semântica das seções
css/style.css     Tokens de cor/tema, tipografia e layout responsivo
js/main.js        Tema, abas de arquitetura, demo de protocolo, lightbox e GitHub API
assets/           Currículo em PDF e telas reais dos projetos
v1/               Versão anterior preservada para referência
```

## Rodar localmente

```powershell
python -m http.server 5173
```

Depois abra `http://127.0.0.1:5173`.

## Deploy

Publicado no GitHub Pages a partir da branch `main` (pasta raiz).
