# 🎭 Hub de Jogos — Impostor, Duplas, Mímica & Perguntas

Um aplicativo web interativo, rápido e responsivo para jogar em grupo com amigos e família — **offline no mesmo celular** ou **online em salas virtuais com PIN de 6 dígitos e QR Code instantâneo**. Construído com estética Neo-Brutalista pop e arquitetura estática modular (zero build tool).

- 🌐 **Versão de produção (Vercel):** https://hub-jogos-iota.vercel.app
- 🧪 **Versão de preview (Cloudflare Pages):** https://hub-jogos-preview.pages.dev
- 🔗 **Repositório principal:** https://github.com/DevAsouzzlv/hub-jogos

---

## ✨ Recursos Principais (`v2.8`)

- **4 Modos de Jogo:** Impostor, Duplas, Mímica e Pergunta & Resposta (Invertida).
- **16 Temas · `5.619` palavras únicas · `143` filtros granulares + `⭐ Só Mais Famosas` + `Por Streaming`:**
  - **⭐ Filtro "Só palavras mais famosas":** botão rápido dentro dos filtros de cada tema (e no modo **Misto**) que restringe o sorteio às **`2.329` palavras mais conhecidas** pelo público geral (cerca de 41% de cada tema, com cobertura garantida em todas as 143 subcategorias, 18 livros bíblicos e 7 streamings), persistido em `localStorage` e com contagem atualizada sem perder o scroll.
  - `Super-herói` (11 filtros, incluindo **⚡ The Flash (CW)** com 51 personagens e elenco de **Vingadores: Doomsday**), `Filmes & Séries` (alternável entre **`🎬 Por Gênero`** com 10 categorias incl. **🐺 Teen Wolf (Paramount)** e **`📺 Por Streaming`** — **Disney+**, **Netflix**, **HBO/Max**, **Paramount+**, **Prime Video**, **Apple TV+/Outros** e **Cinema & Clássicos**, incl. **Vingadores: Doomsday**), `Personagens Bíblicos` (Velho e Novo Testamento, alternável entre *Por Passagens* e *Por Livros* — 18 livros) e os outros 13 temas com 8 categorias cada.
  - Busca rápida de categorias nos filtros, indicador de filtro ativo (`⚙️ X/Y` ou `⭐ Famosas`) nos cards e filtro também no modo **Misto**.
- **Dicas equilibradas, relacionais e 100% únicas em 3 graus (`Difícil` | `Médio` | `Fácil`) para Palavra E Frase:**
  - **`33.714` palavras-dica** e **`16.857` frases** revisadas por 5 agentes juízes (`2.034` frases reescritas com referências relacionais claras sem spoiler), auditadas com `tools/hint_balance_analyzer.py` (coerência 100% e equilíbrio 100% nos 16 temas, zero duplicatas e zero spoilers).
- **Avaliação das dicas pelo Impostor (1 a 5 estrelas) + Banco Supabase:**
  - Ao revelar a rodada (Offline e Online), o impostor avalia a dica de **1 a 5 estrelas** (com tags opcionais: *Equilibrada*, *Fácil demais*, *Difícil demais*, *Sem sentido*), gravando na tabela `hint_ratings` do Supabase (com fila offline automática) para análise contínua de padrões via `tools/analyze_hint_ratings.py`.
- **Modo "Segurar para Ver" (*Hold-to-Peek*):** no presencial, a carta só aparece enquanto o dedo pressiona o botão — soltou, escondeu na hora.
- **QR Code instantâneo no Lobby Online:** gerado localmente em SVG (zero dependências externas) apontando direto para `?pin=<PIN>`.
- **Modo Offline completo:** arraste e solte para reordenar jogadores, placar acumulado, apuração de rodada, histórico anti-repetição persistente e sessão salva contra F5 acidental.
- **Modo Online (WebRTC / PeerJS):** salas privadas com PIN de 6 dígitos (CSPRNG), tolerância a queda de 90 s, reconexão automática do host, reenvio de carta privada, chat, cronômetro sincronizado e votação.
- **PWA Offline-First (`v17`):** instalável no Android, iOS e Desktop, com pré-cache dos 16 temas e fallback rápido de 2,5 s em redes fracas.

---

## 🧱 Arquitetura Modular

```text
hub-jogos/
├── index.html              # Shell leve + open graph + assets versionados (?v=17)
├── manifest.webmanifest    # Configuração PWA
├── sw.js                   # Service Worker (Network-First 2,5s + Cache-First data/)
├── css/                    # style.css, online.css, tour.css, animations.css
├── data/
│   ├── modes.json          # Pares de mímica e perguntas invertidas (94 KB)
│   └── themes/*.json       # 16 pacotes independentes carregados sob demanda
├── icons/                  # Ícones PWA e maskable
├── js/
│   ├── data.js             # Manifest leve (~52 KB) + HubDataLoader + CSPRNG hints
│   ├── qr.js               # Gerador local de QR Code SVG (versões 1-6, GF(256))
│   ├── ui-modal.js         # escapeHtml() + modais acessíveis (focus trap)
│   ├── game.js             # Estado, navegação, jogadores (drag-and-drop) e filtros
│   ├── game-online-ui.js   # Interface e callbacks do modo Online (incl. QR Code)
│   ├── game-round.js       # Sorteio assíncrono, Hold-to-Peek, placar, revelação e notas
│   ├── online*.js          # PeerJS, chat, timer e votação
│   ├── filters.js          # Filtros persistentes (gênero, streaming, livros, Misto e Mais Famosas)
│   ├── supabase.js         # Sincronização em nuvem + envio/fila offline de hint_ratings
│   ├── tour.js             # Tour guiado e tutorial recolhível
│   └── animations.js       # Feedback háptico sutil
└── tools/                  # Ferramentas fora do deploy (.vercelignore)
    ├── ci_cd_bot.py        # Pipeline CI/CD (30 testes E2E, qualidade e deploy CF Pages)
    ├── analyze_hint_ratings.py # Análise de padrões das dicas avaliadas no Supabase
    ├── hint_balance_analyzer.py
    ├── split_data_by_theme.py
    └── generators/         # Scripts geradores históricos por tema
```

> **Performance:** o carregamento inicial caiu de **`5,5 MB` (`js/data.js` monolítico)** para **`~52 KB`** no manifest leve, com cada tema carregado sob demanda e cacheado pela PWA para uso offline.

---

## 🧪 CI/CD e Qualidade

```bash
python3 tools/ci_cd_bot.py ci
python3 tools/hint_balance_analyzer.py --dir data/themes
```
