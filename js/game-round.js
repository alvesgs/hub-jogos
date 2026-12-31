/**
 * HUB DE JOGOS - MOTOR DE SORTEIO, HISTÓRICO, PLACAR E REVELAÇÃO OFFLINE/ONLINE
 * Extraído de js/game.js (com carregamento assíncrono por tema e Hold-to-Peek).
 */

const HubRoundMixin = {
  // ================= SORTEIO ================= //
  _getMissingRoundPromises(temaEscolhido) {
    if (typeof HubDataLoader === "undefined") return [];
    const needsAllThemes = this.modo !== "pergunta" && temaEscolhido === "Misto";
    const needsSingleTheme = this.modo !== "pergunta" && temaEscolhido && temaEscolhido !== "Misto";
    const needsModes = this.modo === "mimica" || this.modo === "pergunta";

    const promises = [];
    if (needsAllThemes) {
      const anyUnloaded = Object.keys(THEME_DATABASE).some(t => !THEME_DATABASE[t]._loaded);
      if (anyUnloaded) promises.push(HubDataLoader.ensureAllThemesLoaded());
    } else if (needsSingleTheme && THEME_DATABASE[temaEscolhido] && !THEME_DATABASE[temaEscolhido]._loaded) {
      promises.push(HubDataLoader.ensureThemeLoaded(temaEscolhido));
    }
    if (needsModes && !HubDataLoader._modesLoaded) {
      promises.push(HubDataLoader.ensureModesLoaded());
    }
    return promises;
  },

  _runRoundStart() {
    if (this.gameEnvironment === "online") {
      this._runOnlineRoundStart();
      return;
    }
    if (this.modo === "mimica") {
      this.sortearMimica();
    } else if (this.modo === "pergunta") {
      this.sortearPergunta();
    } else {
      this.sortearPadrao();
    }
  },

  iniciarPartida(temaEscolhido) {
    this.tema = temaEscolhido;
    this.lastInterruptedRound = null;
    this.sessionRestoredBanner = false;

    const pending = this._getMissingRoundPromises(temaEscolhido);
    if (pending.length) {
      if (this.elements && this.elements.card && this.gameEnvironment !== "online") {
        this.hideActionButtons();
        this.elements.card.style.background = "";
        this.elements.card.innerHTML = `<div class="who">Carregando ${this.escapeHtml(temaEscolhido || "tema")}...</div>`;
      }
      return Promise.all(pending)
        .then(() => this._runRoundStart())
        .catch(() => {
          this.showAlert("Não foi possível carregar este tema agora. Verifique sua conexão e tente novamente.", { title: "Falha ao carregar" });
        });
    }

    this._runRoundStart();
  },

  getPoolSeguro(tema, minNeeded) {
    let pool = GameFilters.getWordsForTheme(tema).slice();
    if (pool.length < minNeeded && tema === "Misto") {
      const set = new Set(pool);
      GameFilters.getActiveMistoThemes().forEach(t => {
        if (THEME_DATABASE[t]) {
          THEME_DATABASE[t].items.forEach(it => {
            if (!set.has(it.name)) {
              pool.push(it.name);
              set.add(it.name);
            }
          });
        }
      });
    } else if (pool.length < minNeeded && tema !== "Misto" && THEME_DATABASE[tema]) {
      const set = new Set(pool);
      THEME_DATABASE[tema].items.forEach(it => {
        if (!set.has(it.name)) {
          pool.push(it.name);
          set.add(it.name);
        }
      });
    }
    if (pool.length < minNeeded) {
      const set = new Set(pool);
      Object.keys(THEME_DATABASE).forEach(t => {
        THEME_DATABASE[t].items.forEach(it => {
          if (!set.has(it.name)) {
            pool.push(it.name);
            set.add(it.name);
          }
        });
      });
    }
    return pool;
  },

  escolherParMimica(tema) {
    const totPool = GameFilters.getWordsForTheme(tema);
    const validSet = new Set(totPool);
    let lista = GameFilters.getPairsForTheme(tema);
    const activeMistoSet = tema === "Misto" ? new Set(GameFilters.getActiveMistoThemes()) : null;

    if (!lista.length) {
      const rawPairs = tema === "Misto"
        ? Object.keys(PARES).filter(k => activeMistoSet.has(k)).reduce((acc, k) => acc.concat(PARES[k] || []), [])
        : (PARES[tema] || []);
      // Tenta pares onde ao menos uma palavra pertence ao filtro ativo
      lista = rawPairs.filter(p => {
        const parts = p.split("|");
        return parts.length === 2 && (validSet.has(parts[0]) || validSet.has(parts[1]));
      });
    }

    if (!lista.length && totPool.length >= 2) {
      // Fallback respeitando 100% o filtro escolhido: combina 2 palavras distintas do filtro
      const picks = this.shuffle(totPool).slice(0, 2);
      return `${picks[0]}|${picks[1]}`;
    }

    if (!lista.length) {
      lista = tema === "Misto"
        ? Object.keys(PARES).filter(k => activeMistoSet.has(k)).reduce((acc, k) => acc.concat(PARES[k] || []), [])
        : (PARES[tema] || []);
    }

    if (!lista.length) {
      lista = Object.keys(PARES).reduce((acc, k) => acc.concat(PARES[k] || []), []);
    }

    let livres = lista.filter(p => this.usadosP.indexOf(p) < 0);
    if (!livres.length) {
      this.usadosP = [];
      livres = lista.slice();
    }

    const parEscolhido = livres[this.randomInt(livres.length)];
    if (parEscolhido) {
      this.usadosP.push(parEscolhido);
    this.salvarHistorico();
      return parEscolhido;
    }

    const fallbackPool = this.getPoolSeguro(tema, 2);
    const picks = this.shuffle(fallbackPool).slice(0, 2);
    return `${picks[0]}|${picks[1]}`;
  },

  // ================= SORTEIO, HISTÓRICO E PLACAR ================= //
  // Quem foi impostor na rodada anterior pode repetir, só que com chance menor.
  // (Excluir de vez entregava um inocente de graça ao grupo.)
  PESO_REPETE_IMPOSTOR: 0.4,

  sortearImpostores(nomes, qtd) {
    const restantes = nomes.map((nome, idx) => ({
      idx, peso: this.ultImp.indexOf(nome) >= 0 ? this.PESO_REPETE_IMPOSTOR : 1
    }));
    const escolhidos = [];
    while (escolhidos.length < qtd && restantes.length) {
      const total = restantes.reduce((s, r) => s + r.peso, 0);
      let alvo = (this.randomInt(1000000) / 1000000) * total;
      let k = 0;
      while (k < restantes.length - 1 && alvo >= restantes[k].peso) {
        alvo -= restantes[k].peso;
        k++;
      }
      escolhidos.push(restantes.splice(k, 1)[0].idx);
    }
    return escolhidos.sort((a, b) => a - b);
  },

  // Coloca as cartas de impostor nos índices sorteados e embaralha o resto
  distribuirCartas(total, impIdx, cartaImp, outras) {
    const resto = this.shuffle(outras);
    const cartas = [];
    for (let i = 0; i < total; i++) cartas.push(impIdx.indexOf(i) >= 0 ? cartaImp : resto.pop());
    return cartas;
  },

  // Descobre de que tema veio a palavra (importante para nomes repetidos no Misto)
  temaDaPalavra(palavra) {
    if (this.tema && this.tema !== "Misto" && THEME_DATABASE[this.tema]) return this.tema;
    return GameFilters.getActiveMistoThemes().find(t =>
      THEME_DATABASE[t] && THEME_DATABASE[t].items.some(it => it.name === palavra)
    ) || null;
  },

  salvarHistorico() {
    try {
      localStorage.setItem("hub_historico_v1", JSON.stringify({ usados: this.usados, usadosP: this.usadosP }));
    } catch (e) {}
  },

  zerarHistorico() {
    this.usados = [];
    this.usadosP = [];
    this.salvarHistorico();
    this.saveSessionState();
  },

  salvarPlacar() {
    try { localStorage.setItem("hub_placar_v1", JSON.stringify(this.placar)); } catch (e) {}
  },

  somarPontos(nome, pts) {
    this.placar[nome] = (this.placar[nome] || 0) + pts;
  },

  nomesImpostores() {
    const players = this.getPlayers();
    return this.cartas.map((c, k) => (c === "IMPOSTOR" ? players[k] : null)).filter(n => n !== null);
  },

  gruposDuplas() {
    const players = this.getPlayers();
    const grupos = {};
    this.cartas.forEach((c, k) => {
      if (c !== "IMPOSTOR") (grupos[c] = grupos[c] || []).push(players[k]);
    });
    return Object.keys(grupos).map(w => grupos[w]);
  },

  // Impostor: escapou = 2 | pego = 0 | pego e acertou a palavra = 1.
  //           Cada inocente ganha 1 se TODOS os impostores forem pegos e nenhum acertar o chute.
  // Duplas:   1 para cada pessoa da dupla que se achou | 2 por impostor que escapou.
  pontuarRodada() {
    if (this.rodadaPontuada) return;
    const imps = this.nomesImpostores();
    if (this.modo === "impostor") {
      let inocentesPontuam = true;
      imps.forEach((n, i) => {
        const r = this.apuracao["i" + i] || "pego";
        if (r !== "pego") inocentesPontuam = false;
        this.somarPontos(n, r === "escapou" ? 2 : (r === "chute" ? 1 : 0));
      });
      this.getPlayers().filter((p, k) => this.cartas[k] !== "IMPOSTOR")
        .forEach(p => this.somarPontos(p, inocentesPontuam ? 1 : 0));
    } else {
      imps.forEach((n, i) => this.somarPontos(n, this.apuracao["i" + i] === "escapou" ? 2 : 0));
      this.gruposDuplas().forEach((par, i) => {
        par.forEach(p => this.somarPontos(p, this.apuracao["d" + i] === "achou" ? 1 : 0));
      });
    }
    this.rodadaPontuada = true;
    this.salvarPlacar();
    this.saveSessionState();
  },

  placarHtml() {
    const linhas = Object.keys(this.placar).sort((a, b) => this.placar[b] - this.placar[a] || a.localeCompare(b));
    if (!linhas.length) return "";
    return `
      <div class="who" style="margin-top: 16px">🏆 Placar</div>
      <table>${linhas.map(n => `<tr><td>${this.escapeHtml(n)}</td><td><b>${this.placar[n]}</b></td></tr>`).join("")}</table>
      <button class="sec" data-action="zerar-placar" style="margin-top: 8px">Zerar placar</button>`;
  },

  // Tela entre "Revelar" e o resultado. No Impostor a palavra segue oculta para o chute final.
  renderApuracao() {
    const imps = this.nomesImpostores();
    const linha = (chave, titulo, opcoes, padrao) => `
      <div style="margin: 12px 0; text-align: left">
        <b>${titulo}</b>
        <div class="seg" style="flex-wrap: wrap; margin-top: 6px">
          ${opcoes.map(o => `<button class="${(this.apuracao[chave] || padrao) === o[0] ? "on" : ""}" data-action="apurar" data-key="${chave}" data-val="${o[0]}">${o[1]}</button>`).join("")}
        </div>
      </div>`;
    const ehImpostor = this.modo === "impostor";
    let html = `<div class="who">${ehImpostor ? "🎯 Chute final" : "🧾 Quem se deu bem?"}</div>`;
    html += ehImpostor
      ? `<p style="margin: 8px 0">Impostor descoberto tem <b>uma chance</b> de adivinhar a palavra. Se acertar, ganha 1 e os inocentes não pontuam. Não contem ainda!</p>`
      : `<p style="margin: 8px 0">Marquem as duplas que se acharam e os impostores que escaparam.</p>`;
    imps.forEach((n, i) => {
      const ops = [["pego", "Pego"], ["escapou", "Escapou (+2)"]];
      if (ehImpostor) ops.splice(1, 0, ["chute", "Pego, acertou (+1)"]);
      html += linha("i" + i, "🕵️ " + this.escapeHtml(n), ops, "pego");
    });
    if (!ehImpostor) {
      this.gruposDuplas().forEach((par, i) => {
        html += linha("d" + i, "👥 " + par.map(p => this.escapeHtml(p)).join(" e "), [["nao", "Não se achou"], ["achou", "Se achou (+1)"]], "nao");
      });
    }
    html += `
      <button class="btn-confirm" data-action="apurar-somar" style="width: 100%">Somar pontos e ver resultado</button>
      <button class="sec" data-action="apurar-pular" style="width: 100%; margin-top: 8px">Só ver o resultado</button>`;
    this.elements.card.style.background = "";
    this.elements.card.innerHTML = html;
  },

  mostrarResultadoComPlacar() {
    this.mostrarTabelaRevelacao();
    this.elements.card.innerHTML += this.placarHtml();
  },

  sortearPadrao() {
    const players = this.getPlayers();
    const N = players.length;
    const nimp = (this.modo === "impostor") ? this.getOtherImpCount() : this.getDuplasImpCount();
    const npar = (this.modo === "impostor") ? 1 : (N - nimp) / 2;
    const pool = this.getPoolSeguro(this.tema, npar);

    let livres = pool.filter(w => this.usados.indexOf(w) < 0);
    if (livres.length < npar) {
      // Acabaram as palavras deste tema: libera só elas, sem apagar os outros temas
      const noPool = new Set(pool);
      this.usados = this.usados.filter(w => !noPool.has(w));
      livres = pool.slice();
    }

    const sorteadas = this.shuffle(livres).slice(0, npar);
    this.usados = this.usados.concat(this.modo === "impostor" ? [sorteadas[0]] : sorteadas);
    this.salvarHistorico();

    let candidatos = players.filter(p => p !== this.ultInicia);
    if (!candidatos.length) candidatos = players.slice();
    this.inicia = candidatos[this.randomInt(candidatos.length)];
    this.ultInicia = this.inicia;

    const outras = [];
    if (this.modo === "impostor") {
      for (let q = 0; q < N - nimp; q++) outras.push(sorteadas[0]);
    } else {
      sorteadas.forEach(w => outras.push(w, w));
    }
    this.cartas = this.distribuirCartas(N, this.sortearImpostores(players, nimp), "IMPOSTOR", outras);
    this.apuracao = {};
    this.rodadaPontuada = false;
    this.ultImp = [];
    this.cartas.forEach((c, idx) => {
      if (c === "IMPOSTOR") this.ultImp.push(players[idx]);
    });

    // Dicas dos impostores: CADA IMPOSTOR RECEBE UMA DICA DIFERENTE E INDIVIDUAL!
    this.roundUid = `${Date.now().toString(36)}-${this.randomInt(1000000).toString(36)}`;
    this.dicasI = [];
    this.dicasMeta = [];
    const usedHintsThisRound = [];
    let impIndex = 0;
    const sortWords = this.shuffle(sorteadas.slice());
    this.cartas.forEach((c, idx) => {
      if (c === "IMPOSTOR") {
        const wordKey = (this.modo === "impostor") ? sorteadas[0] : sortWords[impIndex % sortWords.length];
        const wordTheme = this.temaDaPalavra(wordKey) || this.tema || "Geral";
        const uniqueHint = getHintForWord(wordKey, this.hintType, impIndex, usedHintsThisRound, this.hintLevel, wordTheme);
        const itemObj = THEME_DATABASE[wordTheme] && THEME_DATABASE[wordTheme].items
          ? THEME_DATABASE[wordTheme].items.find(it => it.name === wordKey)
          : null;
        this.dicasI[idx] = uniqueHint;
        this.dicasMeta[idx] = {
          theme: wordTheme,
          sub: (itemObj && (itemObj.sub || itemObj.platform)) || null,
          word: wordKey,
          hint: uniqueHint,
          hintType: this.hintType,
          hintLevel: this.hintLevel,
          gameMode: this.modo,
          environment: "offline",
          roundUid: this.roundUid
        };
        usedHintsThisRound.push(uniqueHint);
        impIndex++;
      }
    });

    this.indiceAtual = 0;
    this.visivel = false;
    this.visto = false;
    this.showScreen("jogo");
  },

  sortearMimica() {
    const parEscolhido = this.escolherParMimica(this.tema);

    let ab = parEscolhido.split("|");
    if (this.randomInt(2) === 1) ab = [ab[1], ab[0]];

    const players = this.getPlayers();
    const N = players.length;
    const nI = this.getOtherImpCount();

    const ixs = this.sortearImpostores(players, nI);
    this.cartas = this.distribuirCartas(N, ixs, ab[1], new Array(N - nI).fill(ab[0]));

    this.ultImp = ixs.map(k => players[k]);
    this.mmDif = ixs;
    this.mmPal = ab;

    let cand = players.filter(x => x !== this.ultInicia);
    if (!cand.length) cand = players.slice();
    this.inicia = cand[this.randomInt(cand.length)];
    this.ultInicia = this.inicia;

    this.dicasI = [];
    this.indiceAtual = 0;
    this.visivel = false;
    this.visto = false;
    this.showScreen("jogo");
  },

  sortearPergunta() {
    const questions = typeof getPerguntasInvertidas === "function" ? getPerguntasInvertidas() : (typeof PERGUNTAS_INVERTIDAS !== "undefined" ? PERGUNTAS_INVERTIDAS : []);
    const players = this.getPlayers();
    const N = players.length;
    const nI = this.getOtherImpCount();

    let livres = questions.filter((q, idx) => this.usadosP.indexOf(idx) < 0);
    if (!livres.length) {
      this.usadosP = [];
      livres = questions.slice();
    }

    const escolhida = livres[this.randomInt(livres.length)];
    const qIdx = questions.indexOf(escolhida);
    this.usadosP.push(qIdx);
    this.salvarHistorico();
    this.perguntaAtual = escolhida;
    this.perguntaEtapa = "cartas";

    let cand = players.filter(x => x !== this.ultInicia);
    if (!cand.length) cand = players.slice();
    this.inicia = cand[this.randomInt(cand.length)];
    this.ultInicia = this.inicia;

    const impIndices = this.sortearImpostores(players, nI);
    this.ultImp = impIndices.map(k => players[k]);

    this.cartas = [];
    players.forEach((p, idx) => {
      const isImp = impIndices.indexOf(idx) >= 0;
      this.cartas.push({
        isImp: isImp,
        pergunta: isImp ? escolhida.impostor : escolhida.pergunta,
        jogador: p
      });
    });

    this.respostasPergunta = {};
    this.dicasI = [];
    this.indiceAtual = 0;
    this.visivel = false;
    this.visto = false;
    this.showScreen("jogo");
  },

  salvarRespostaAtual() {
    const inp = document.getElementById("input-resposta-pergunta");
    if (inp) {
      const players = this.getPlayers();
      const jogador = players[this.indiceAtual];
      if (jogador) {
        if (!this.respostasPergunta) this.respostasPergunta = {};
        this.respostasPergunta[jogador] = inp.value.trim();
        this.saveSessionState();
      }
    }
  },

  // Sorteio Online (distribuição privada entre os celulares)
  iniciarPartidaOnline() {
    const pending = this._getMissingRoundPromises(this.tema);
    if (pending.length) {
      return Promise.all(pending)
        .then(() => this._runOnlineRoundStart())
        .catch(() => {
          this.showAlert("Não foi possível carregar os dados da rodada agora.", { title: "Falha ao carregar" });
        });
    }
    this._runOnlineRoundStart();
  },

  _runOnlineRoundStart() {
    if (typeof HubOnlineVoting !== "undefined" && typeof HubOnlineVoting.reset === "function") {
      HubOnlineVoting.reset();
    }
    const timerSec = this.getOnlineTimerDuration();
    const startTimer = () => {
      if (typeof HubOnlineTimer !== "undefined" && typeof HubOnlineTimer.start === "function") {
        HubOnlineTimer.start(timerSec);
      }
    };

    if (this.modo === "pergunta") {
      const questions = typeof getPerguntasInvertidas === "function" ? getPerguntasInvertidas() : (typeof PERGUNTAS_INVERTIDAS !== "undefined" ? PERGUNTAS_INVERTIDAS : []);
      const players = HubOnline.players;
      const N = players.length;
      const nimp = this.getOtherImpCount();

      let livres = questions.filter((q, idx) => this.usadosP.indexOf(idx) < 0);
      if (!livres.length) {
        this.usadosP = [];
        livres = questions.slice();
      }
      const escolhida = livres[this.randomInt(livres.length)];
      const qIdx = questions.indexOf(escolhida);
      this.usadosP.push(qIdx);
    this.salvarHistorico();
      this.perguntaAtual = escolhida;

      let cand = players.map(p => p.name);
      const starts = cand[this.randomInt(cand.length)];

      const impIndices = this.sortearImpostores(players.map(p => p.name), nimp);
      this.ultImp = impIndices.map(k => players[k].name);

      const assignedMap = {};
      const tableResults = [];

      players.forEach((p, idx) => {
        const isImp = impIndices.indexOf(idx) >= 0;
        const pPergunta = isImp ? escolhida.impostor : escolhida.pergunta;
        assignedMap[p.id] = {
          card: pPergunta,
          hint: null,
          isImp: isImp,
          isPerguntaMode: true,
          perguntaReal: escolhida.pergunta,
          perguntaImpostor: escolhida.impostor
        };
        tableResults.push({
          name: p.name,
          card: isImp ? `IMPOSTOR (${pPergunta})` : `OFICIAL (${pPergunta})`,
          isImp: isImp
        });
      });

      HubOnline.hostDistributeCards(assignedMap, starts, "Pergunta & Resposta", tableResults, this.modo, {
        perguntaReal: escolhida.pergunta,
        perguntaImpostor: escolhida.impostor
      });
      startTimer();
      this.visivel = false;
      this.showScreen("online_jogo_client");
      return;
    }

    this.tema = this.tema || "Misto";

    if (this.modo === "mimica") {
      const parEscolhido = this.escolherParMimica(this.tema);
      let ab = parEscolhido.split("|");
      if (this.randomInt(2) === 1) ab = [ab[1], ab[0]];

      const players = HubOnline.players;
      const N = players.length;
      const nI = this.getOtherImpCount();

      const difIdx = this.sortearImpostores(players.map(p => p.name), nI);
      this.ultImp = difIdx.map(k => players[k].name);
      const shuffledCards = this.distribuirCartas(N, difIdx, ab[1], new Array(N - nI).fill(ab[0]));
      const starts = players[this.randomInt(N)].name;
      const assignedMap = {};
      const tableResults = [];

      players.forEach((p, idx) => {
        const card = shuffledCards[idx];
        const isDif = card === ab[1];
        assignedMap[p.id] = { card: card, hint: null, isDif: isDif };
        tableResults.push({
          name: p.name,
          card: isDif ? `${card} (Diferente)` : card,
          isDif: isDif
        });
      });

      HubOnline.hostDistributeCards(assignedMap, starts, this.tema, tableResults, this.modo);
      startTimer();
      this.visivel = false;
      this.showScreen("online_jogo_client");
      return;
    }

    const players = HubOnline.players;
    const N = players.length;
    const nimp = (this.modo === "impostor") ? this.getOtherImpCount() : this.getDuplasImpCount();
    const npar = (this.modo === "impostor") ? 1 : (N - nimp) / 2;
    const pool = this.getPoolSeguro(this.tema, npar);

    let livres = pool.filter(w => this.usados.indexOf(w) < 0);
    if (livres.length < npar) {
      // Acabaram as palavras deste tema: libera só elas, sem apagar os outros temas
      const noPool = new Set(pool);
      this.usados = this.usados.filter(w => !noPool.has(w));
      livres = pool.slice();
    }

    const sorteadas = this.shuffle(livres).slice(0, npar);
    this.usados = this.usados.concat(this.modo === "impostor" ? [sorteadas[0]] : sorteadas);
    this.salvarHistorico();

    let cand = players.map(p => p.name);
    const starts = cand[this.randomInt(cand.length)];

    const outras = [];
    if (this.modo === "impostor") {
      for (let q = 0; q < N - nimp; q++) outras.push(sorteadas[0]);
    } else {
      sorteadas.forEach(w => outras.push(w, w));
    }
    const impIdx = this.sortearImpostores(players.map(p => p.name), nimp);
    this.ultImp = impIdx.map(k => players[k].name);
    const shuffledCards = this.distribuirCartas(N, impIdx, "IMPOSTOR", outras);
    const assignedMap = {};
    const tableResults = [];

    const onlineRoundUid = `on-${HubOnline.roomPin || "0"}-${Date.now().toString(36)}-${this.randomInt(10000).toString(36)}`;
    let impIndexOnline = 0;
    const usedHintsOnline = [];
    const sortWords = this.shuffle(sorteadas.slice());
    players.forEach((p, idx) => {
      const card = shuffledCards[idx];
      let hint = null;
      let secretWord = null;
      let wordTheme = null;
      let wordSub = null;
      if (card === "IMPOSTOR" && this.usaDica) {
        const wordKey = (this.modo === "impostor") ? sorteadas[0] : sortWords[impIndexOnline % sortWords.length];
        secretWord = wordKey;
        wordTheme = this.temaDaPalavra(wordKey) || this.tema || "Geral";
        const itemObj = THEME_DATABASE[wordTheme] && THEME_DATABASE[wordTheme].items
          ? THEME_DATABASE[wordTheme].items.find(it => it.name === wordKey)
          : null;
        wordSub = (itemObj && (itemObj.sub || itemObj.platform)) || null;
        hint = getHintForWord(wordKey, this.hintType, impIndexOnline, usedHintsOnline, this.hintLevel, wordTheme);
        usedHintsOnline.push(hint);
        impIndexOnline++;
      }
      assignedMap[p.id] = { card: card, hint: hint };
      tableResults.push({
        name: p.name,
        card: card,
        hint: hint,
        isImp: card === "IMPOSTOR",
        secretWord: secretWord,
        theme: wordTheme,
        sub: wordSub,
        hintType: hint ? this.hintType : null,
        hintLevel: hint ? this.hintLevel : null,
        roundUid: hint ? onlineRoundUid : null
      });
    });

    HubOnline.hostDistributeCards(assignedMap, starts, this.tema, tableResults, this.modo);
    startTimer();
    this.visivel = false;
    this.showScreen("online_jogo_client");
  },

  // ================= RENDERIZAÇÃO DA RODADA OFFLINE ================= //
  renderJogo() {
    const players = this.getPlayers();
    const card = this.elements.card;
    const mainBtn = this.elements.mainBtn;
    const proxBtn = this.elements.proxBtn;
    const againBtn = this.elements.againBtn;
    const trocarBtn = this.elements.trocarBtn;
    const revelarBtn = this.elements.revelarBtn;

    againBtn.style.display = "none";
    trocarBtn.style.display = "none";
    revelarBtn.style.display = "none";

    if (this.modo === "pergunta") {
      this.elements.subText.textContent = "Passe o celular para cada jogador responder em segredo";
    } else if (this.indiceAtual >= players.length) {
      this.elements.subText.textContent = `Tema: ${this.tema || "Geral"} | Hora de jogar e debater`;
    } else {
      this.elements.subText.textContent = `Tema: ${this.tema || "Geral"} | Passe o celular em segredo`;
    }

    // MODO PERGUNTA & RESPOSTA (INVERTIDO / IMPOSTOR)
    if (this.modo === "pergunta") {
      // Quando todos os jogadores já viram a tela
      if (this.indiceAtual >= players.length) {
        card.style.background = "";
        mainBtn.style.display = "none";
        proxBtn.style.display = "none";

        // Etapa 2: Pergunta oficial revelada na tela (antes de revelar quem é o impostor)
        if (this.perguntaEtapa === "pergunta_revelada") {
          this.elements.subText.textContent = "Debatam quem respondeu uma pergunta diferente!";
          card.innerHTML = `
            <div class="who-badge" style="background: var(--o); color: #fff;">📢 Pergunta Oficial da Rodada</div>
            <div class="pergunta-box oficial-highlight">
              "${this.perguntaAtual.pergunta}"
            </div>

            <div style="margin: 12px 0 6px; text-align: left;">
              <div style="font-size: 0.84rem; font-weight: 800; color: var(--mut); text-transform: uppercase; margin-bottom: 6px;">
                📝 Respostas dos Jogadores:
              </div>
              <div class="pergunta-respostas-list">
                ${players.map(p => {
                  const resp = (this.respostasPergunta && this.respostasPergunta[p]) ? this.escapeHtml(this.respostasPergunta[p]) : '<i style="color:var(--mut); font-weight:normal;">(não digitou)</i>';
                  return `
                    <div class="pergunta-resposta-item">
                      <span class="resp-autor">👤 <b>${p}</b>:</span>
                      <span class="resp-balao">"${resp}"</span>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>

            <div class="pergunta-debate-box">
              <p style="font-size: 1.05rem; font-weight: 800; margin-bottom: 6px; color: var(--ink);">🕵️ Quem é o Impostor?</p>
              <p style="font-size: 0.92rem; color: var(--mut); line-height: 1.45; margin: 0;">
                Essa foi a pergunta que a maioria respondeu!<br>
                Olhem as respostas digitadas acima: <b>quem respondeu algo suspeito ou que não faz sentido?</b><br>
                <b>Debatam e acusem o suspeito antes de revelar!</b>
              </p>
            </div>
            <button class="btn-confirm" data-action="pergunta-revelar-impostor" style="margin-top: 10px; width: 100%; background: var(--bad); color: #fff;">
              🎭 Revelar quem era o Impostor
            </button>
          `;
          return;
        }

        // Etapa 3: Resultado e revelação do impostor
        if (this.perguntaEtapa === "resultado") {
          this.mostrarTabelaRevelacao();
          return;
        }

        // Etapa 1: Fase de ver as respostas digitadas
        this.elements.subText.textContent = "Vejam as respostas registradas de cada um!";
        card.innerHTML = `
          <div class="who-badge" style="background: var(--o); color: #fff;">📝 Respostas Registradas</div>
          <div class="who success-title" style="margin: 8px 0 4px;">Todos já responderam!</div>
          <p style="font-size: 0.92rem; color: var(--mut); margin: 0 0 10px;">
            Confira abaixo as respostas que cada jogador digitou:
          </p>
          <div class="pergunta-respostas-list">
            ${players.map(p => {
              const resp = (this.respostasPergunta && this.respostasPergunta[p]) ? this.escapeHtml(this.respostasPergunta[p]) : '<i style="color:var(--mut); font-weight:normal;">(não digitou)</i>';
              return `
                <div class="pergunta-resposta-item">
                  <span class="resp-autor">👤 <b>${p}</b>:</span>
                  <span class="resp-balao">"${resp}"</span>
                </div>
              `;
            }).join('')}
          </div>
          <div class="pergunta-phase-box" style="margin-top: 10px;">
            <div style="color: var(--mut); font-size: 0.85rem; font-weight: 700;">QUEM COMEÇA COMENTANDO/JUSTIFICANDO:</div>
            <div class="word starter-word" style="font-size: 1.45rem; margin: 4px 0 8px;">${this.inicia}</div>
            <p style="font-size: 0.9rem; line-height: 1.4; margin: 0;">
              👀 Leiam as respostas na tela! Quando todos tiverem visto,<br>
              toquem abaixo para mostrar a <b>Pergunta Oficial</b> e descobrir quem se entregou!
            </p>
          </div>
          <button class="btn-confirm" data-action="pergunta-mostrar-oficial" style="margin-top: 14px; width: 100%;">
            📢 Revelar Pergunta Oficial da Rodada
          </button>
        `;
        return;
      }

      // Passa celular: cada um vê sua pergunta secreta
      mainBtn.style.display = "block";
      proxBtn.style.display = "block";
      proxBtn.disabled = !this.visto;
      proxBtn.style.opacity = this.visto ? "1" : "0.4";

      const jogadorNome = players[this.indiceAtual];
      const cObj = this.cartas[this.indiceAtual];

      if (!this.visivel) {
        card.style.background = "";
        card.innerHTML = `
          <div class="who-badge" style="background: var(--o); color: #fff;">❓ Pergunta Secreta</div>
          <div class="who" style="margin: 8px 0 6px;">${jogadorNome}</div>
          <p style="margin: 8px 0 0">
            ${this.visto ? 'Pronto! Agora passe para a próxima pessoa.' : 'Só você deve olhar a tela agora.'}
          </p>
        `;
        mainBtn.textContent = `Ver pergunta de ${jogadorNome}`;
      } else {
        card.style.background = ""; // Fundo neutro sem entregar nada visualmente!
        const respSalva = (this.respostasPergunta && this.respostasPergunta[jogadorNome]) ? this.escapeHtml(this.respostasPergunta[jogadorNome]) : "";
        card.innerHTML = `
          <div class="who-badge" style="background: var(--o); color: #fff;">❓ Sua Pergunta Secreta</div>
          <div class="who" style="margin: 6px 0 10px;">${jogadorNome}</div>
          <div class="pergunta-box">${cObj.pergunta}</div>

          <div class="pergunta-input-wrap">
            <label for="input-resposta-pergunta" class="pergunta-input-label">
              ✍️ Digite sua resposta secreta:
            </label>
            <div class="pergunta-input-row">
              <input type="text" id="input-resposta-pergunta" class="pergunta-input-field"
                     placeholder="Digite aqui sua resposta..."
                     value="${respSalva}"
                     maxlength="80" autocomplete="off" />
            </div>
            <small class="pergunta-input-sub">
              🔒 Digite e toque em <b>Esconder pergunta</b> para passar o celular!
            </small>
          </div>

          <div class="pergunta-dica dismissible-notice">
            <span>🧠 <b>Pense bem e digite sua resposta.</b> Não fale nada agora! Todas as respostas serão exibidas juntas na tela no momento do debate.</span>
            <button type="button" class="btn-dismiss-notice" data-action="dismiss-notice" aria-label="Fechar aviso" title="Fechar aviso">✕</button>
          </div>
        `;
        mainBtn.textContent = "Esconder pergunta";
      }
      return;
    }

    // Todos viram
    if (this.indiceAtual >= players.length) {
      card.style.background = "";

      let instrucao = "";
      if (this.modo === "mimica") {
        instrucao = "Façam a mímica da sua palavra, um de cada vez, e descubram quem recebeu a palavra diferente!";
      } else if (this.modo === "impostor") {
        instrucao = "Agora deem dicas e descubram quem é o impostor!";
      } else {
        instrucao = "Agora deem dicas e achem sua dupla!";
      }

      card.innerHTML = `
        <div class="who success-title">Todos já viram!</div>
        <p style="margin: 8px 0 14px">${instrucao}</p>
        <div style="color: var(--mut); font-size: 0.9rem">Quem começa:</div>
        <div class="word starter-word">${this.escapeHtml(this.inicia)}</div>
      `;

      proxBtn.style.display = "none";
      mainBtn.style.display = "none";
      mainBtn.classList.remove("is-hold-peek", "is-holding");
      againBtn.style.display = "block";
      trocarBtn.style.display = "block";
      revelarBtn.style.display = "block";
      return;
    }

    mainBtn.style.display = "block";
    proxBtn.style.display = "block";
    proxBtn.disabled = !this.visto;
    proxBtn.style.opacity = this.visto ? "1" : "0.4";

    const useHold = Boolean(this.holdToPeek && this.modo !== "pergunta");
    mainBtn.classList.toggle("is-hold-peek", useHold);
    mainBtn.classList.toggle("is-holding", useHold && this.visivel);

    const jogadorNome = players[this.indiceAtual];
    const jogadorSafe = this.escapeHtml(jogadorNome);

    if (!this.visivel) {
      card.style.background = "";
      card.innerHTML = `
        <div class="who">${jogadorSafe}</div>
        <p style="margin: 8px 0 0">
          ${this.visto ? 'Pronto! Agora passe para a próxima pessoa.' : (useHold ? 'Segure o botão abaixo para olhar sem deixar aberto' : 'Só você deve olhar a tela')}
        </p>
      `;
      mainBtn.textContent = useHold ? `Segure para ver (${jogadorNome})` : `Ver palavra de ${jogadorNome}`;
    } else {
      const isImp = this.cartas[this.indiceAtual] === "IMPOSTOR";
      if (isImp) {
        card.style.background = "#FFD1DC";
      } else {
        card.style.background = "";
      }

      let extraDicaHtml = "";
      if (isImp && this.usaDica) {
        const hintText = this.escapeHtml(this.dicasI[this.indiceAtual]);
        extraDicaHtml = `
          <div class="impostor-hint-badge">
            💡 Dica: <b>${hintText}</b>
          </div>
        `;
      }

      card.innerHTML = `
        <div class="who" style="margin-bottom: 10px">${jogadorSafe}</div>
        <div class="word ${isImp ? 'imp' : ''}">${this.escapeHtml(this.cartas[this.indiceAtual])}</div>
        ${extraDicaHtml}
      `;
      mainBtn.textContent = useHold ? "Solte para esconder" : "Esconder palavra";
    }
  },

  buildHintRatingCardHtml(meta) {
    if (!meta || !meta.hint || !meta.word) return "";
    const esc = (v) => this.escapeHtml(v == null ? "" : String(v));
    const whoLabel = meta.playerName ? ` de <b>${esc(meta.playerName)}</b>` : "";
    const levelLabel = { dificil: "Difícil", medio: "Médio", facil: "Fácil" }[meta.hintLevel] || "Médio";
    const typeLabel = meta.hintType === "phrase" ? "Frase" : "Palavra";
    return `
      <div class="hint-rating-card"
           data-theme="${esc(meta.theme || "Geral")}"
           data-sub="${esc(meta.sub || "")}"
           data-word="${esc(meta.word)}"
           data-hint="${esc(meta.hint)}"
           data-hint-type="${esc(meta.hintType || "word")}"
           data-hint-level="${esc(meta.hintLevel || "medio")}"
           data-game-mode="${esc(meta.gameMode || "impostor")}"
           data-env="${esc(meta.environment || "offline")}"
           data-round-uid="${esc(meta.roundUid || "")}"
           data-selected-tag="">
        <div class="hint-rating-head">⭐ Impostor, avalie a dica${whoLabel} (${typeLabel} | ${levelLabel})</div>
        <div class="hint-rating-tags" role="group" aria-label="Motivo opcional da avaliação">
          <button type="button" class="rating-tag-btn" data-action="rate-hint-tag" data-tag="equilibrada">🎯 Equilibrada</button>
          <button type="button" class="rating-tag-btn" data-action="rate-hint-tag" data-tag="muito_facil">⚡ Fácil demais</button>
          <button type="button" class="rating-tag-btn" data-action="rate-hint-tag" data-tag="muito_dificil">🧩 Difícil demais</button>
          <button type="button" class="rating-tag-btn" data-action="rate-hint-tag" data-tag="nao_faz_sentido">❓ Sem sentido</button>
        </div>
        <div class="hint-rating-stars" role="radiogroup" aria-label="Avaliar dica de 1 a 5 estrelas">
          ${[1, 2, 3, 4, 5].map(s => `<button type="button" class="star-btn" data-action="rate-hint" data-stars="${s}" aria-label="${s} estrela${s > 1 ? 's' : ''}" title="${s} estrela${s > 1 ? 's' : ''}">☆</button>`).join("")}
        </div>
        <div class="hint-rating-status" aria-live="polite">Toque em 1 a 5 estrelas para salvar no banco</div>
      </div>
    `;
  },

  // ================= REVELAR RESULTADOS OFFLINE ================= //
  mostrarTabelaRevelacao() {
    const card = this.elements.card;
    card.style.background = "";

    if (this.modo === "pergunta") {
      const players = this.getPlayers();
      card.innerHTML = `
        <div class="who success-title" style="margin-bottom: 8px;">🎭 Revelação Final!</div>
        <div class="impostor-badge-reveal">
          🕵️ O Impostor era: <b>${this.ultImp.map(n => this.escapeHtml(n)).join(' e ')}</b>
        </div>
        <div style="margin: 10px 0; text-align: left; background: #fff; padding: 12px; border-radius: 10px; border: 2px solid var(--ink); box-shadow: 3px 3px 0 var(--ink);">
          <div style="color: var(--bad); font-size: 0.8rem; font-weight: 800; text-transform: uppercase;">Pergunta que o Infiltrado respondeu:</div>
          <div style="font-weight: 700; font-size: 1.05rem; margin: 4px 0 12px; color: var(--ink);">"${this.escapeHtml(this.perguntaAtual.impostor)}"</div>
          <div style="color: #27ae60; font-size: 0.8rem; font-weight: 800; text-transform: uppercase;">Pergunta que a Maioria respondeu:</div>
          <div style="font-weight: 700; font-size: 1.05rem; margin-top: 4px; color: var(--ink);">"${this.escapeHtml(this.perguntaAtual.pergunta)}"</div>
        </div>

        <div style="margin: 12px 0 8px; text-align: left;">
          <div style="font-size: 0.84rem; font-weight: 800; color: var(--mut); text-transform: uppercase; margin-bottom: 6px;">
            📝 Respostas Dadas:
          </div>
          <div class="pergunta-respostas-list">
            ${players.map(p => {
              const isImp = this.ultImp.indexOf(p) >= 0;
              const resp = (this.respostasPergunta && this.respostasPergunta[p]) ? this.escapeHtml(this.respostasPergunta[p]) : '<i style="color:var(--mut); font-weight:normal;">(não digitou)</i>';
              return `
                <div class="pergunta-resposta-item ${isImp ? 'is-impostor' : ''}">
                  <span class="resp-autor">${isImp ? '🕵️' : '👤'} <b>${this.escapeHtml(p)}</b> ${isImp ? '<b style="color:var(--bad)">(Infiltrado)</b>' : ''}:</span>
                  <span class="resp-balao ${isImp ? 'balao-impostor' : ''}">"${resp}"</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="grid" style="grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px;">
          <button class="btn-confirm" data-action="pergunta-jogar-novamente">🎲 Nova Pergunta</button>
          <button class="sec" data-action="nav-modo">🔄 Trocar Modo</button>
        </div>
      `;
      this.elements.proxBtn.style.display = "none";
      this.elements.mainBtn.style.display = "none";
      this.elements.againBtn.style.display = "none";
      this.elements.trocarBtn.style.display = "none";
      this.elements.revelarBtn.style.display = "none";
      return;
    }

    if (this.modo === "mimica") {
      card.innerHTML = `
        <table>
          <tr><th>Impostor(es)</th><th>Palavra dele</th><th>Palavra do grupo</th></tr>
          <tr class="imp">
            <td>${this.mmDif.map(k => this.escapeHtml(this.jogadoresMimica[k])).join(' e ')}</td>
            <td>${this.escapeHtml(this.mmPal[1])}</td>
            <td>${this.escapeHtml(this.mmPal[0])}</td>
          </tr>
        </table>
      `;
      return;
    }

    if (this.modo === "impostor") {
      const ids = [];
      let palavra = "";
      this.cartas.forEach((c, k) => {
        if (c === "IMPOSTOR") ids.push(k);
        else if (!palavra) palavra = c;
      });

      let dicasTxt = "";
      let ratingCardsHtml = "";
      if (this.usaDica && ids.length) {
        if (ids.length === 1) {
          const k = ids[0];
          dicasTxt = `<div class="dicas-resultado">💡 Dica de ${this.escapeHtml(this.jogadoresImpostor[k])}: <b>${this.escapeHtml(this.dicasI[k])}</b></div>`;
        } else {
          dicasTxt = `<div class="dicas-resultado">💡 Dicas — ` +
            ids.map(k => `${this.escapeHtml(this.jogadoresImpostor[k])}: <b>${this.escapeHtml(this.dicasI[k])}</b>`).join(' | ') +
            `</div>`;
        }
        ratingCardsHtml = ids.map(k => {
          const m = (this.dicasMeta && this.dicasMeta[k]) || {};
          return this.buildHintRatingCardHtml({
            playerName: this.jogadoresImpostor[k],
            theme: m.theme || this.tema || "Geral",
            sub: m.sub || null,
            word: m.word || palavra,
            hint: this.dicasI[k],
            hintType: m.hintType || this.hintType || "word",
            hintLevel: m.hintLevel || this.hintLevel || "medio",
            gameMode: "impostor",
            environment: "offline",
            roundUid: m.roundUid || this.roundUid || ""
          });
        }).join("");
      }

      card.innerHTML = `
        <table>
          <tr><th>Impostor${ids.length > 1 ? 'es' : ''}</th><th>Palavra</th></tr>
          <tr class="imp">
            <td>${ids.map(k => this.escapeHtml(this.jogadoresImpostor[k])).join(' e ')}</td>
            <td>${this.escapeHtml(palavra)}</td>
          </tr>
        </table>
        ${dicasTxt}
        ${ratingCardsHtml}
      `;
      return;
    }

    // Modo Duplas
    const grupos = {};
    const imp = [];
    const dd = [];

    this.cartas.forEach((c, k) => {
      const pNome = this.jogadoresDuplas[k];
      if (c === "IMPOSTOR") {
        imp.push(pNome);
        dd.push({ idx: k, nome: pNome, dica: this.dicasI[k] });
      } else {
        if (!grupos[c]) grupos[c] = [];
        grupos[c].push(pNome);
      }
    });

    let html = `
      <table>
        <tr><th>Dupla</th><th>Pessoas</th><th>Palavra</th></tr>
    `;

    let n = 1;
    const allWords = Object.keys(grupos);
    allWords.forEach(w => {
      html += `<tr><td>${n}</td><td>${grupos[w].map(p => this.escapeHtml(p)).join(' e ')}</td><td>${this.escapeHtml(w)}</td></tr>`;
      n++;
    });

    html += `
      <tr class="imp">
        <td>⚠️</td>
        <td>${imp.map(p => this.escapeHtml(p)).join(' e ')}</td>
        <td>IMPOSTOR${imp.length > 1 ? 'ES' : ''}</td>
      </tr>
      </table>
    `;

    if (this.usaDica && dd.length) {
      if (dd.length === 1) {
        html += `<div class="dicas-resultado">💡 Dica de ${this.escapeHtml(dd[0].nome)}: <b>${this.escapeHtml(dd[0].dica)}</b></div>`;
      } else {
        html += `<div class="dicas-resultado">💡 Dicas — ${dd.map(x => `${this.escapeHtml(x.nome)}: <b>${this.escapeHtml(x.dica)}</b>`).join(' | ')}</div>`;
      }
      html += dd.map(x => {
        const m = (this.dicasMeta && this.dicasMeta[x.idx]) || {};
        return this.buildHintRatingCardHtml({
          playerName: x.nome,
          theme: m.theme || this.tema || "Geral",
          sub: m.sub || null,
          word: m.word || allWords[0] || "",
          hint: x.dica,
          hintType: m.hintType || this.hintType || "word",
          hintLevel: m.hintLevel || this.hintLevel || "medio",
          gameMode: "duplas",
          environment: "offline",
          roundUid: m.roundUid || this.roundUid || ""
        });
      }).join("");
    }

    card.innerHTML = html;
  }
};

if (typeof window !== "undefined") {
  window.HubRoundMixin = HubRoundMixin;
}
