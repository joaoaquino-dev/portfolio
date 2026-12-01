# João Aquino · Portfólio

Site pessoal com meus produtos em produção: **Soma**, **Pellum** e **Studio Dinha Aquino**.
HTML, CSS e JavaScript puros, sem etapa de build.

**No ar:** https://joaoaquino-dev.github.io/portfolio/

## Destaques

- Rolagem cinematográfica com GSAP ScrollTrigger e Lenis: zoom através da letra, galeria horizontal fixada, texto que acende palavra por palavra.
- Grade de pontos em canvas que se curva ao redor do cursor.
- **Commits ao vivo:** cada projeto mostra o total de commits e a data do último, lidos da API pública do GitHub a cada visita (com cache de 30 min). Se a API falhar, ficam os números escritos no HTML.
- Página completa sem JavaScript ou com "reduzir movimento" ativado.

## Estrutura

```
index.html        Marcação de todas as seções, em ordem e comentadas
css/style.css     Tokens de cor no topo + estilos por seção (índice no início)
js/main.js        Um módulo por recurso, todos iniciados em boot()
assets/           Prints dos projetos
```

## Identidade visual

| Token | Cor | Uso |
|---|---|---|
| `--bg` | `#f3f2ee` | papel (fundo) |
| `--fg` | `#0e0e10` | tinta (texto) |
| `--accent` | `#2b2bff` | ultramarino, a cor da marca |
| `--signal` | `#ff5b2e` | laranja, só em detalhes |

Tipografia: Bricolage Grotesque (títulos), Manrope (texto), JetBrains Mono (rótulos).

## Rodar localmente

```powershell
python -m http.server 5173
```

## Editar conteúdo

- Projetos: blocos `<article class="panel">` em `index.html`
- Commits ao vivo: atributo `data-repo` em `.p-stats` (formato `dono/repositorio`, precisa ser público)
- Números: `.cell b[data-n]`
- Stack: botões `.chip` dentro de cada `.layer`; a descrição fica em `data-role`
- Cores: tokens no topo de `css/style.css`

## Deploy

GitHub Pages a partir da branch `main`, pasta raiz. Todo push na `main` publica.
