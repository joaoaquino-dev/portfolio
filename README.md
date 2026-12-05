# João Aquino — Portfólio (Galeria Arquitetônica 3D)

Portfólio cinematográfico em 3D apresentando minha experiência de desenvolvimento no INSS e meus quatro sistemas em produção: **Pellum**, **Studio Dinha Aquino**, **Soma** e **Aquino Code**.

**No ar:** https://joaoaquino-dev.github.io/portfolio/

## Destaques técnicos

- **Galeria arquitetônica 3D em Three.js + GLSL:** iluminação física PBR via `PMREMGenerator`, piso reflexivo em shader customizado, pórticos modernistas, poeira iluminada e pós-processamento com vinheta e grão orgânico.
- **Telas reais em esculturas 3D:** Pellum, Studio Dinha Aquino (dois smartphones 3D) e Soma exibem capturas reais em alta nitidez; o Aquino Code renderiza uma tela 3D dinâmica via `CanvasTexture` que muda ao vivo entre `claude · stream-json` e `agy · JSON-RPC`.
- **Explosão arquitetônica 3D:** clicar em **Explodir arquitetura 3D** separa fisicamente as camadas de cada sistema no espaço e gira a câmera para revelar o banco, RPCs e integrações.
- **Modo leitura + acessibilidade:** alternância em 1 clique para modo editorial 2D claro (também ativado automaticamente sem WebGL), lightbox nativo `<dialog>`, commits ao vivo da API do GitHub e suporte a `prefers-reduced-motion`.

## Estrutura

```text
index.html         Estrutura semântica das 8 cenas da galeria
css/style.css      Tipografia editorial, regra dos terços e modo leitura
js/gallery3d.js    Motor 3D (Three.js, PMREM, shaders GLSL e esculturas reais)
js/main.js         Sincronização scroll-câmera, explosão 3D, lightbox e GitHub API
three.min.js       Three.js servido localmente
assets/            Currículo em PDF e capturas reais dos projetos
v1/                Primeira versão preservada para referência
```

## Rodar localmente

```powershell
python -m http.server 5173
```

## Deploy

Publicado no GitHub Pages a partir da branch `main` (pasta raiz).
