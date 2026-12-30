# 🎭 Hub de Jogos — Impostor, Duplas, Mímica & Perguntas

Um aplicativo web interativo, rápido e responsivo para jogar em grupo com amigos e família — **offline no mesmo celular** ou **online em salas virtuais com PIN de 6 dígitos e QR Code instantâneo**. Construído com estética Neo-Brutalista pop e arquitetura estática modular (zero build tool).

- 🌐 **Versão de produção (Vercel):** https://hub-jogos-iota.vercel.app
- 🧪 **Versão de preview (Cloudflare Pages):** https://hub-jogos-preview.pages.dev
- 🔗 **Repositório principal:** https://github.com/DevAsouzzlv/hub-jogos

---

## ✨ Recursos Principais (`v2.5`)

- **4 Modos de Jogo:** Impostor, Duplas, Mímica e Pergunta & Resposta (Invertida).
- **16 Temas · `5.597` palavras únicas · `143` filtros granulares (8 a 18 categorias por tema):**
  - `Super-herói` (11 filtros, incluindo **⚡ The Flash (CW)** com 51 personagens), `Filmes & Séries` (10 filtros, incluindo **🐺 Teen Wolf (Paramount)** com 56 personagens), `Famosos`, `Comida`, `Objeto`, `Lugar`, `Animal`, `Profissão`, `Jogos & Games`, `Animes & Desenhos`, `Esportes`, `Mitologia & Lendas`, `Música & Ritmos`, `Marcas & Empresas`, `Países & Culturas` (8 filtros cada) e **`Personagens Bíblicos`** (Velho e Novo Testamento, alternável entre *Por Passagens* e *Por Livros* — 18 livros).
  - Busca rápida de categorias nos filtros, indicador de filtro ativo (`⚙️ X/Y`) nos cards e filtro também no modo **Misto**.
- **Dicas equilibradas e 100% únicas em 3 graus (`Difícil` | `Médio` | `Fácil`) para Palavra E Frase:**
  - Todas as **`33.582` palavras-dica** e **`16.791` frases** calibradas nos 3 níveis (tanto no Offline quanto no Online), auditadas com `tools/hint_balance_analyzer.py` (coerência 100% e equilíbrio 100% em todos os 16 temas, zero duplicatas e zero spoilers) e indexadas por **chave composta de tema** para evitar colisões de homônimos.
- **Modo "Segurar para Ver" (*Hold-to-Peek*):** no presencial, a carta só aparece enquanto o dedo pressiona o botão — soltou, escondeu na hora.
- **QR Code instantâneo no Lobby Online:** gerado localmente em SVG (zero dependências externas) apontando direto para `?pin=<PIN>`.
- **Modo Offline completo:** arraste e solte para reordenar jogadores, placar acumulado, apuração de rodada, histórico anti-repetição persistente e sessão salva contra F5 acidental.
- **Modo Online (WebRTC / PeerJS):** salas privadas com PIN de 6 dígitos (CSPRNG), tolerância a queda de 90 s, reconexão automática do host, reenvio de carta privada, chat, cronômetro sincronizado e votação.
- **PWA Offline-First (`v14`):** instalável no Android, iOS e Desktop, com pré-cache dos 16 temas e fallback rápido de 2,5 s em redes fracas.

---

## 🧱 Arquitetura Modular

```text
hub-jogos/
├── index.html              # Shell leve + open graph + assets versionados (?v=14)
├── manifest.webmanifest    # Configuração PWA
├── sw.js                   # Service Worker (Network-First 2,5s + Cache-First data/)
├── css/                    # style.css, online.css, tour.css, animations.css
├── data/
│   ├── modes.json          # Pares de mímica e perguntas invertidas (94 KB)
│   └── themes/*.json       # 16 pacotes independentes carregados sob demanda
├── icons/                  # Ícones PWA e maskable
├── js/
│   ├── data.js             # Manifest leve (~45 KB) + HubDataLoader + CSPRNG hints
│   ├── qr.js               # Gerador local de QR Code SVG (versões 1-6, GF(256))
│   ├── ui-modal.js         # escapeHtml() + modais acessíveis (focus trap)
│   ├── game.js             # Estado, navegação, jogadores (drag-and-drop) e filtros
│   ├── game-online-ui.js   # Interface e callbacks do modo Online (incl. QR Code)
│   ├── game-round.js       # Sorteio assíncrono, Hold-to-Peek, placar e revelação
│   ├── online*.js          # PeerJS, chat, timer e votação
│   ├── filters.js          # Filtros persistentes por tema, livros e Misto
│   ├── supabase.js         # Sincronização opcional em nuvem
│   ├── tour.js             # Tour guiado e tutorial recolhível
│   └── animations.js       # Feedback háptico sutil
└── tools/                  # Ferramentas fora do deploy (.vercelignore)
    ├── ci_cd_bot.py        # Pipeline CI/CD (27 testes E2E, qualidade e deploy CF Pages)
    ├── hint_balance_analyzer.py
    ├── split_data_by_theme.py
    └── generators/         # Scripts geradores históricos por tema
```

> **Performance:** o carregamento inicial caiu de **`5,5 MB` (`js/data.js` monolítico)** para **`~45 KB`** no manifest leve, com cada tema carregado sob demanda e cacheado pela PWA para uso offline.

---

## 🧪 CI/CD e Qualidade

```bash
python3 tools/ci_cd_bot.py ci
python3 tools/hint_balance_analyzer.py --dir data/themes
```
