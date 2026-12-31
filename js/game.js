/**
 * HUB DE JOGOS - LÓGICA PRINCIPAL (OFFLINE & ONLINE)
 * Suporte a:
 * - Modo Offline (Passa celular) e Modo Online (PIN de 6 dígitos)
 * - Tipo de Dica do Impostor: "word" (palavra única difícil) ou "phrase" (frase curta enigmática)
 * - Dicas concisas sem frases compridas desnecessárias
 * - Botão de Voltar em todas as etapas
 */

const HubGame = {
  // Configurações
  gameEnvironment: "offline", // "offline" | "online"
  modo: "duplas",             // "duplas" | "impostor" | "mimica"
  tema: null,
  filtroTemaAtual: "Super-herói",
  hintType: "word",           // "word" (1 palavra sutil) | "phrase" (frase curta enigmática)
  hintLevel: "medio",         // "dificil" | "medio" | "facil"
  usaDica: true,
  holdToPeek: false,          // false (Toque) | true (Segurar para Ver)
  onlineQrOpen: false,

  // Estado da rodada Offline
  cartas: [],
  indiceAtual: 0,
  visivel: false,
  visto: false,
  usados: [],
  usadosP: [],
  inicia: "",
  ultInicia: "",
  ultImp: [],
  dicasI: [],
  numImpostoresCustom: null,
  numImpostoresOutros: 1,

  // Placar offline (acumulado por nome) e apuração da rodada
  placar: {},
  apuracao: {},
  rodadaPontuada: false,

  // Jogadores locais (Offline)
  jogadoresDuplas: ["Arthur", "Vitor", "João Pedro", "Coro", "Bia", "Ana Vitória", "Vinícius", "Gustavo"],
  jogadoresImpostor: ["Arthur", "Vitor", "João Pedro", "Coro", "Bia"],
  jogadoresMimica: ["Arthur", "Vitor", "João Pedro", "Coro", "Bia"],
  jogadoresPergunta: ["Arthur", "Vitor", "João Pedro", "Coro", "Bia"],

  // Estado Pergunta & Resposta (Invertido)
  perguntaAtual: null,
  perguntaEtapa: "cartas", // "cartas" | "falar" | "pergunta_revelada" | "resultado"

  // Estado Mímica
  mm: { placar: [], vez: 0, palavra: "", t: 60, timer: null, usados: [] },
  mmDif: [],
  mmPal: [],

  // Navegação
  historyStack: [],
  currentScreen: "inicio",
  elements: {},

  // Memória Persistente (sobrevive a F5 / sair sem querer / botão voltar)
  sessionStorageKey: "hub_session_state_v1",
  sessionTtlMs: 6 * 60 * 60 * 1000, // 6 horas
  sessionRestoredBanner: false,
  lastInterruptedRound: null,
  _navGuardsBound: false,
  _handlingPopState: false,
  pendingJoinPin: "",

  init() {
    this.cacheElements();
    this.loadSavedData();
    if (typeof GameFilters !== "undefined" && typeof GameFilters.init === "function") {
      GameFilters.init();
    }
    this.bindGlobalEvents();
    this.bindBrowserNavigationGuards();
    if (typeof window !== "undefined" && window.location && window.location.search) {
      try {
        const params = new URLSearchParams(window.location.search);
        const pinParam = (params.get("pin") || "").trim();
        if (/^\d{6}$/.test(pinParam)) {
          this.gameEnvironment = "online";
          this.pendingJoinPin = pinParam;
          if (window.history && typeof window.history.replaceState === "function") {
            window.history.replaceState({}, "", window.location.pathname || "/");
          }
          this.showScreen("online_entrar", true);
          return;
        }
      } catch (e) {}
    }
    if (!this.restoreSessionState()) {
      this.showScreen("inicio", true);
    }
    if (typeof HubDataLoader !== "undefined" && typeof HubDataLoader.prewarmInIdle === "function") {
      HubDataLoader.prewarmInIdle();
    }
  },

  cacheElements() {
    this.elements = {
      card: document.getElementById("card"),
      mainBtn: document.getElementById("main"),
      proxBtn: document.getElementById("prox"),
      revelarBtn: document.getElementById("revelar"),
      againBtn: document.getElementById("again"),
      trocarBtn: document.getElementById("trocar"),
      voltarBtn: document.getElementById("btn-voltar"),
      homeLogoBtn: document.getElementById("btn-home-logo"),
      subText: document.getElementById("sub"),
      topNav: document.getElementById("top-nav")
    };
  },

  loadSavedData() {
    try {
      const d = JSON.parse(localStorage.getItem("hub_nomes_duplas"));
      if (d && d.length >= 6) this.jogadoresDuplas = d;
    } catch (e) {}

    try {
      const im = JSON.parse(localStorage.getItem("hub_nomes_impostor"));
      if (im && im.length >= 3) this.jogadoresImpostor = im;
    } catch (e) {}

    try {
      const mi = JSON.parse(localStorage.getItem("hub_nomes_mimica"));
      if (mi && mi.length >= 3) this.jogadoresMimica = mi;
    } catch (e) {}

    try {
      const pq = JSON.parse(localStorage.getItem("hub_nomes_pergunta"));
      if (pq && pq.length >= 3) this.jogadoresPergunta = pq;
    } catch (e) {}

    try {
      const ht = localStorage.getItem("hub_hint_type");
      if (ht) this.hintType = ht;
      const hist = JSON.parse(localStorage.getItem("hub_historico_v1") || "{}");
      if (Array.isArray(hist.usados)) this.usados = hist.usados;
      if (Array.isArray(hist.usadosP)) this.usadosP = hist.usadosP;
      const pl = JSON.parse(localStorage.getItem("hub_placar_v1") || "{}");
      if (pl && typeof pl === "object" && !Array.isArray(pl)) this.placar = pl;
      const hl = localStorage.getItem("hub_hint_level");
      if (["dificil", "medio", "facil"].includes(hl)) this.hintLevel = hl;
      const hp = localStorage.getItem("hub_hold_to_peek");
      if (hp === "1" || hp === "0") this.holdToPeek = hp === "1";
    } catch (e) {}
  },

  saveData() {
    try {
      localStorage.setItem("hub_nomes_duplas", JSON.stringify(this.jogadoresDuplas));
      localStorage.setItem("hub_nomes_impostor", JSON.stringify(this.jogadoresImpostor));
      localStorage.setItem("hub_nomes_mimica", JSON.stringify(this.jogadoresMimica));
      localStorage.setItem("hub_nomes_pergunta", JSON.stringify(this.jogadoresPergunta));
      localStorage.setItem("hub_hint_type", this.hintType);
      localStorage.setItem("hub_hint_level", this.hintLevel);
      localStorage.setItem("hub_hold_to_peek", this.holdToPeek ? "1" : "0");
    } catch (e) {}
    this.saveSessionState();
  },

  snapshotCurrentRound() {
    if (!this.cartas || !this.cartas.length) return null;
    return {
      modo: this.modo,
      tema: this.tema,
      usaDica: this.usaDica,
      hintType: this.hintType,
      hintLevel: this.hintLevel,
      cartas: this.cartas.slice(),
      apuracao: this.apuracao,
      rodadaPontuada: this.rodadaPontuada,
      indiceAtual: this.indiceAtual,
      visto: this.visto,
      inicia: this.inicia,
      ultInicia: this.ultInicia,
      ultImp: (this.ultImp || []).slice(),
      dicasI: (this.dicasI || []).slice(),
      mmDif: (this.mmDif || []).slice(),
      mmPal: (this.mmPal || []).slice(),
      perguntaAtual: this.perguntaAtual,
      perguntaEtapa: this.perguntaEtapa,
      respostasPergunta: this.respostasPergunta ? Object.assign({}, this.respostasPergunta) : {}
    };
  },

  resumeInterruptedRound() {
    const snap = this.lastInterruptedRound;
    if (!snap || !snap.cartas || !snap.cartas.length) return false;
    this.gameEnvironment = "offline";
    this.modo = snap.modo;
    this.tema = snap.tema;
    this.usaDica = snap.usaDica;
    this.hintType = snap.hintType || this.hintType;
    if (["dificil", "medio", "facil"].includes(snap.hintLevel)) this.hintLevel = snap.hintLevel;
    this.cartas = snap.cartas.slice();
    this.apuracao = snap.apuracao || {};
    this.rodadaPontuada = Boolean(snap.rodadaPontuada);
    this.indiceAtual = snap.indiceAtual || 0;
    this.visivel = false; // Nunca expõe palavra secreta ao retomar
    this.visto = Boolean(snap.visto);
    this.inicia = snap.inicia || "";
    this.ultInicia = snap.ultInicia || "";
    this.ultImp = (snap.ultImp || []).slice();
    this.dicasI = (snap.dicasI || []).slice();
    this.mmDif = (snap.mmDif || []).slice();
    this.mmPal = (snap.mmPal || []).slice();
    this.perguntaAtual = snap.perguntaAtual || null;
    this.perguntaEtapa = snap.perguntaEtapa || "cartas";
    this.respostasPergunta = snap.respostasPergunta ? Object.assign({}, snap.respostasPergunta) : {};
    this.lastInterruptedRound = null;
    this.showScreen("jogo", true);
    return true;
  },

  saveSessionState() {
    try {
      if (this.gameEnvironment !== "offline") return;
      const restorable = ["modo_offline", "jogadores", "temas", "filtro_tema", "filtro_misto", "jogo"];
      if (!restorable.includes(this.currentScreen) && !this.lastInterruptedRound) {
        localStorage.removeItem(this.sessionStorageKey);
        return;
      }
      const payload = {
        timestamp: Date.now(),
        currentScreen: this.currentScreen,
        historyStack: (this.historyStack || []).slice(-10),
        modo: this.modo,
        tema: this.tema,
        filtroTemaAtual: this.filtroTemaAtual,
        usaDica: this.usaDica,
        hintType: this.hintType,
        hintLevel: this.hintLevel,
        numImpostoresCustom: this.numImpostoresCustom,
        numImpostoresOutros: this.numImpostoresOutros,
        cartas: this.cartas || [],
        indiceAtual: this.indiceAtual || 0,
        visto: Boolean(this.visto),
        apuracao: this.apuracao,
        rodadaPontuada: this.rodadaPontuada,
        inicia: this.inicia || "",
        ultInicia: this.ultInicia || "",
        ultImp: this.ultImp || [],
        dicasI: this.dicasI || [],
        mmDif: this.mmDif || [],
        mmPal: this.mmPal || [],
        perguntaAtual: this.perguntaAtual || null,
        perguntaEtapa: this.perguntaEtapa || "cartas",
        respostasPergunta: this.respostasPergunta || {},
        lastInterruptedRound: this.lastInterruptedRound || null
      };
      localStorage.setItem(this.sessionStorageKey, JSON.stringify(payload));
    } catch (e) {}
  },

  clearSessionState() {
    this.lastInterruptedRound = null;
    this.sessionRestoredBanner = false;
    try {
      localStorage.removeItem(this.sessionStorageKey);
    } catch (e) {}
  },

  restoreSessionState() {
    try {
      const raw = localStorage.getItem(this.sessionStorageKey);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !data.timestamp || (Date.now() - data.timestamp) > this.sessionTtlMs) {
        this.clearSessionState();
        return false;
      }

      this.gameEnvironment = "offline";
      if (data.modo) this.modo = data.modo;
      if (typeof data.tema !== "undefined") this.tema = data.tema;
      if (data.filtroTemaAtual) this.filtroTemaAtual = data.filtroTemaAtual;
      if (typeof data.usaDica === "boolean") this.usaDica = data.usaDica;
      if (data.hintType) this.hintType = data.hintType;
      if (["dificil", "medio", "facil"].includes(data.hintLevel)) this.hintLevel = data.hintLevel;
      if (typeof data.numImpostoresCustom !== "undefined") this.numImpostoresCustom = data.numImpostoresCustom;
      if (typeof data.numImpostoresOutros === "number") this.numImpostoresOutros = data.numImpostoresOutros;
      this.historyStack = Array.isArray(data.historyStack) ? data.historyStack : [];
      this.cartas = Array.isArray(data.cartas) ? data.cartas : [];
      this.indiceAtual = typeof data.indiceAtual === "number" ? data.indiceAtual : 0;
      this.visivel = false; // Privacidade: carta sempre começa escondida após reload
      this.visto = Boolean(data.visto);
      this.apuracao = data.apuracao || {};
      this.rodadaPontuada = Boolean(data.rodadaPontuada);
      this.inicia = data.inicia || "";
      this.ultInicia = data.ultInicia || "";
      this.ultImp = Array.isArray(data.ultImp) ? data.ultImp : [];
      this.dicasI = Array.isArray(data.dicasI) ? data.dicasI : [];
      this.mmDif = Array.isArray(data.mmDif) ? data.mmDif : [];
      this.mmPal = Array.isArray(data.mmPal) ? data.mmPal : [];
      this.perguntaAtual = data.perguntaAtual || null;
      this.perguntaEtapa = data.perguntaEtapa || "cartas";
      this.respostasPergunta = data.respostasPergunta || {};
      this.lastInterruptedRound = data.lastInterruptedRound || null;

      const validScreens = ["modo_offline", "jogadores", "temas", "filtro_tema", "filtro_misto", "jogo"];
      if (!validScreens.includes(data.currentScreen)) {
        return false;
      }
      if (data.currentScreen === "jogo") {
        if (!this.cartas.length || (this.modo === "pergunta" && !this.perguntaAtual)) {
          return false;
        }
      }

      this.sessionRestoredBanner = true;
      this.showScreen(data.currentScreen, true);
      return true;
    } catch (e) {
      this.clearSessionState();
      return false;
    }
  },

  bindBrowserNavigationGuards() {
    if (this._navGuardsBound || typeof window === "undefined" || !window.addEventListener) return;
    this._navGuardsBound = true;

    // Intercepta botão Voltar físico do celular/navegador para não fechar o jogo sem querer
    window.addEventListener("popstate", () => {
      if (this.currentScreen && this.currentScreen !== "inicio") {
        this._handlingPopState = true;
        const prevScreen = this.currentScreen;
        this.goBack();
        this._handlingPopState = false;
        // Se o usuário cancelou a saída da partida, reempilha o estado no histórico
        if (this.currentScreen === prevScreen && window.history && window.history.pushState) {
          try {
            window.history.pushState({ hubScreen: this.currentScreen }, "");
          } catch (e) {}
        }
      }
    });

    // Aviso nativo do navegador ao tentar fechar/recarregar durante partida ativa
    window.addEventListener("beforeunload", (e) => {
      const inActiveRound = (this.currentScreen === "jogo") || (typeof HubOnline !== "undefined" && HubOnline.isOnline);
      if (inActiveRound) {
        this.saveSessionState();
        e.preventDefault();
        e.returnValue = "";
      }
    });
  },

  injectSessionControls() {
    const card = this.elements.card;
    if (!card) return;
    let prefix = "";

    if (this.sessionRestoredBanner && this.currentScreen !== "inicio") {
      prefix += `
        <div class="session-banner dismissible-notice">
          <span>💾 Sessão recuperada automaticamente</span>
          <div class="session-banner-actions">
            <button type="button" class="sec" data-action="reset-session">Reiniciar</button>
            <button type="button" class="btn-dismiss-notice" data-action="dismiss-notice" aria-label="Fechar aviso" title="Fechar aviso">✕</button>
          </div>
        </div>
      `;
      this.sessionRestoredBanner = false;
    }

    const canShowResume = ["inicio", "modo_offline", "jogadores", "temas"].includes(this.currentScreen);
    if (canShowResume && this.lastInterruptedRound && this.lastInterruptedRound.cartas && this.lastInterruptedRound.cartas.length) {
      const lbl = this.lastInterruptedRound.tema || this.lastInterruptedRound.modo || "Partida";
      prefix += `
        <div class="resume-banner dismissible-notice">
          <button type="button" class="btn-resume-round" data-action="resume-interrupted">
            ↩️ Retomar partida interrompida (${this.escapeHtml(lbl)})
          </button>
          <button type="button" class="btn-dismiss-notice" data-action="dismiss-interrupted" aria-label="Fechar aviso" title="Descartar partida interrompida">✕</button>
        </div>
      `;
    }

    if (prefix) {
      card.innerHTML = prefix + card.innerHTML;
    }
  },

  getPlayers() {
    if (this.gameEnvironment === "online") {
      return HubOnline.players.map(p => p.name);
    }
    if (this.modo === "impostor") return this.jogadoresImpostor;
    if (this.modo === "mimica") return this.jogadoresMimica;
    if (this.modo === "pergunta") return this.jogadoresPergunta;
    return this.jogadoresDuplas;
  },

  setPlayers(arr) {
    if (this.modo === "impostor") this.jogadoresImpostor = arr;
    else if (this.modo === "mimica") this.jogadoresMimica = arr;
    else if (this.modo === "pergunta") this.jogadoresPergunta = arr;
    else this.jogadoresDuplas = arr;
    this.saveData();
  },

  getDuplasImpCount() {
    const N = this.getPlayers().length;
    const defaultImp = (N % 2 === 0) ? 2 : 1;
    let v = this.numImpostoresCustom;
    if (v == null || (v % 2) !== (N % 2) || v < defaultImp || v > N - 4) {
      v = defaultImp;
    }
    return v;
  },

  getOtherImpCount() {
    const N = this.getPlayers().length;
    const max = Math.max(1, Math.ceil(N / 2) - 1);
    return Math.min(this.numImpostoresOutros, max);
  },

  randomInt(n) {
    try {
      const b = new Uint32Array(1);
      crypto.getRandomValues(b);
      return b[0] % n;
    } catch (e) {
      return Math.floor(Math.random() * n);
    }
  },

  shuffle(array) {
    const arr = array.slice();
    for (let k = arr.length - 1; k > 0; k--) {
      const j = this.randomInt(k + 1);
      const temp = arr[k];
      arr[k] = arr[j];
      arr[j] = temp;
    }
    return arr;
  },

  // ================= NAVEGAÇÃO E BOTÃO VOLTAR ================= //
  showScreen(screenName, skipHistory = false) {
    if (this.currentScreen === "filtro_tema" && screenName !== "filtro_tema" && typeof GameFilters !== "undefined" && typeof GameFilters.ensureAtLeastOne === "function") {
      GameFilters.ensureAtLeastOne(this.filtroTemaAtual);
    }
    if (this.currentScreen === "filtro_misto" && screenName !== "filtro_misto" && typeof GameFilters !== "undefined" && typeof GameFilters.ensureAtLeastOneMisto === "function") {
      GameFilters.ensureAtLeastOneMisto();
    }
    if (!skipHistory && this.currentScreen && this.currentScreen !== screenName) {
      this.historyStack.push(this.currentScreen);
    }
    this.currentScreen = screenName;
    this.updateVoltarButtonVisibility();

    if (screenName !== "inicio" && !this._handlingPopState && typeof window !== "undefined" && window.history && window.history.pushState) {
      try {
        window.history.pushState({ hubScreen: screenName }, "");
      } catch (e) {}
    }

    if (this.mm.timer) {
      clearInterval(this.mm.timer);
      this.mm.timer = null;
    }

    switch (screenName) {
      case "inicio":
        this.renderInicio();
        break;
      case "modo_offline":
        this.renderModoOffline();
        break;
      case "online_menu":
        this.renderOnlineMenu();
        break;
      case "online_criar":
        this.renderOnlineCriar();
        break;
      case "online_entrar":
        this.renderOnlineEntrar();
        break;
      case "online_lobby":
        this.renderOnlineLobby();
        break;
      case "online_jogo_client":
        this.renderOnlineJogoClient();
        break;
      case "jogadores":
        this.renderJogadores();
        break;
      case "temas":
        this.renderTemas();
        break;
      case "filtro_tema":
      case "filtro_herois":
        this.renderFiltroTema();
        break;
      case "filtro_misto":
        this.renderFiltroMisto();
        break;
      case "jogo":
        this.renderJogo();
        break;
    }

    this.injectSessionControls();
    this.saveSessionState();
  },

  goBack() {
    // Se estiver em jogo online
    if (HubOnline.isOnline && (this.currentScreen === "online_lobby" || this.currentScreen === "online_jogo_client")) {
      this.showConfirm(
        "Você será desconectado da sala atual.",
        () => {
          HubOnline.leaveRoom();
          this.showScreen("inicio", true);
        },
        { title: "Sair da sala online?", confirmLabel: "Sair", cancelLabel: "Ficar", danger: true }
      );
      return;
    }

    // Se estiver em jogo offline: pede confirmação e guarda snapshot caso o clique tenha sido sem querer
    if (this.currentScreen === "jogo") {
      const targetScreen = this.modo === "pergunta" ? "jogadores" : "temas";
      const msg = this.modo === "pergunta"
        ? "Deseja pausar a partida e voltar aos jogadores?"
        : "Deseja pausar a partida e voltar aos temas?";
      this.showConfirm(
        msg,
        () => {
          this.lastInterruptedRound = this.snapshotCurrentRound();
          this.showScreen(targetScreen, true);
        },
        { title: "Interromper partida?", confirmLabel: "Interromper", cancelLabel: "Continuar", danger: true }
      );
      return;
    }

    if (this.historyStack.length > 0) {
      const prev = this.historyStack.pop();
      this.showScreen(prev, true);
    } else {
      this.showScreen("inicio", true);
    }
  },

  goHome() {
    // Se já estiver exibindo a tela inicial ("Escolha como jogar"), não faz nada
    const isAlreadyHome = this.currentScreen === "inicio" &&
      (!this.elements.card || typeof this.elements.card.querySelector !== "function" || this.elements.card.querySelector('[data-action="choose-env"]'));
    if (isAlreadyHome) return;

    if (HubOnline.isOnline && (this.currentScreen === "online_lobby" || this.currentScreen === "online_jogo_client")) {
      this.showConfirm(
        "Você será desconectado da sala atual e voltará para o início.",
        () => {
          HubOnline.leaveRoom();
          this.historyStack = [];
          this.showScreen("inicio", true);
        },
        { title: "Sair da sala online?", confirmLabel: "Ir ao início", cancelLabel: "Ficar", danger: true }
      );
      return;
    } else if (this.currentScreen === "jogo") {
      this.showConfirm(
        "A partida atual será pausada e poderá ser retomada depois.",
        () => {
          if (typeof this.snapshotCurrentRound === "function") {
            this.lastInterruptedRound = this.snapshotCurrentRound();
          }
          this.historyStack = [];
          this.showScreen("inicio", true);
        },
        { title: "Voltar ao início?", confirmLabel: "Ir ao início", cancelLabel: "Continuar", danger: true }
      );
      return;
    }

    this.historyStack = [];
    this.showScreen("inicio", true);
  },

  updateVoltarButtonVisibility() {
    if (!this.elements.voltarBtn) return;
    this.elements.voltarBtn.style.display = (this.currentScreen === "inicio") ? "none" : "inline-flex";
  },

  hideActionButtons() {
    this.elements.mainBtn.style.display = "none";
    this.elements.proxBtn.style.display = "none";
    this.elements.revelarBtn.style.display = "none";
    this.elements.againBtn.style.display = "none";
    this.elements.trocarBtn.style.display = "none";
  },

  // ================= TELA INICIAL (OFFLINE OU ONLINE) ================= //
  renderInicio() {
    this.historyStack = [];
    this.onlineQrOpen = false;
    HubOnline.leaveRoom();
    this.elements.subText.textContent = "Como vocês vão jogar hoje?";
    this.hideActionButtons();

    const html = `
      <div class="who" style="margin-bottom: 12px">Escolha como jogar</div>
      <div class="grid" style="grid-template-columns: 1fr; gap: 12px">
        <button class="modo" data-action="choose-env" data-val="offline" style="background: var(--p);">
          <span class="em">📱</span>
          <div>
            <b>Modo Offline (Mesmo celular)</b>
            <small>Passe o celular de mão em mão | Sem internet necessária</small>
          </div>
        </button>
        <button class="modo" data-action="choose-env" data-val="online" style="background: var(--b);">
          <span class="em">🌐</span>
          <div>
            <b>Modo Online (Salas Virtuais)</b>
            <small>Cada um no seu celular com PIN de 6 dígitos | Jogue com amigos de qualquer lugar!</small>
          </div>
        </button>
      </div>
      <div class="home-help-links">
        <button type="button" class="home-text-link" data-action="start-tour">Tour guiado</button>
        <span class="home-help-sep" aria-hidden="true">|</span>
        <button type="button" class="home-text-link" data-action="toggle-tutorial" aria-expanded="false">Como jogar</button>
      </div>
      <section class="home-tutorial" id="home-tutorial" hidden>
        <div class="home-tutorial-head">
          <span>Escolha um modo para ver como jogar</span>
          <button type="button" class="home-tutorial-close" data-action="toggle-tutorial" aria-label="Fechar tutorial" title="Fechar tutorial">✕</button>
        </div>
        <details class="tutorial-item" name="hub-tutorial">
          <summary><span>🕵️ Modo Impostor</span><span class="tutorial-chevron" aria-hidden="true">▾</span></summary>
          <p>Todos veem a mesma palavra, menos o impostor (que recebe só uma dica). Cada um dá uma pista sem entregar a palavra e depois votam no suspeito.</p>
        </details>
        <details class="tutorial-item" name="hub-tutorial">
          <summary><span>👯 Duplas &amp; Impostores</span><span class="tutorial-chevron" aria-hidden="true">▾</span></summary>
          <p>Jogadores formam pares com palavras iguais enquanto impostores tentam disfarçar. Deem dicas curtas para achar sua dupla e descobrir os infiltrados.</p>
        </details>
        <details class="tutorial-item" name="hub-tutorial">
          <summary><span>🤫 Mímica Secreta</span><span class="tutorial-chevron" aria-hidden="true">▾</span></summary>
          <p>A maioria recebe uma palavra e o diferente recebe outra bem parecida. Façam mímica um por vez para descobrir quem recebeu a palavra trocada.</p>
        </details>
        <details class="tutorial-item" name="hub-tutorial">
          <summary><span>❓ Pergunta &amp; Resposta</span><span class="tutorial-chevron" aria-hidden="true">▾</span></summary>
          <p>Cada um lê sua pergunta e digita a resposta em segredo, mas o infiltrado recebe outra pergunta. Depois a pergunta oficial aparece e vocês apontam quem respondeu fora do contexto.</p>
        </details>
        <p class="home-tutorial-foot">📱 Offline: passe o celular | 🌐 Online: sala com PIN</p>
      </section>
    `;

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
  },

  // ================= MODO OFFLINE: ESCOLHA DE MODO ================= //
  renderModoOffline() {
    this.elements.subText.textContent = "Escolha as regras da rodada";
    this.hideActionButtons();

    const html = `
      <div class="who" style="margin-bottom: 12px">Escolha o modo de jogo</div>
      <div class="grid" style="grid-template-columns: 1fr; gap: 12px">
        <button class="modo" data-action="set-modo" data-value="duplas" style="background: var(--p);">
          <span class="em">👯</span>
          <div>
            <b>Duplas & Impostores</b>
            <small>6 a 20 jogadores | Forme pares secretos e cace os farsantes</small>
          </div>
        </button>
        <button class="modo" data-action="set-modo" data-value="impostor" style="background: var(--b);">
          <span class="em">🕵️</span>
          <div>
            <b>Modo Impostor</b>
            <small>3 a 20 jogadores | Todos sabem a palavra, menos os espiões</small>
          </div>
        </button>
        <button class="modo" data-action="set-modo" data-value="mimica" style="background: var(--g);">
          <span class="em">🤫</span>
          <div>
            <b>Mímica Secreta</b>
            <small>3 a 20 jogadores | Palavras semelhantes, descubra o diferente</small>
          </div>
        </button>
        <button class="modo" data-action="set-modo" data-value="pergunta" style="background: var(--o);">
          <span class="em">❓</span>
          <div>
            <b>Pergunta & Resposta (Infiltrado)</b>
            <small>3 a 20 jogadores | Responda sua pergunta, mas o infiltrado tem outra</small>
          </div>
        </button>
      </div>
    `;

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
  },

  // ================= JOGADORES & CONFIGURAÇÃO DA DICA ================= //
  renderJogadores() {
    const modoTitle = this.modo === "pergunta" ? "PERGUNTA & RESPOSTA" : this.modo.toUpperCase();
    this.elements.subText.textContent = `Configurando jogadores (${modoTitle})`;
    this.hideActionButtons();

    const players = this.getPlayers();

    let html = `
      <div class="who" style="margin-bottom: 4px">Quem vai jogar? (${players.length})</div>
      <p class="players-reorder-hint">Segure <b>⋮⋮</b> e arraste para mudar a ordem</p>
      <div class="players-list-scroll">
    `;

    players.forEach((p, idx) => {
      const safeName = this.escapeHtml(p);
      html += `
        <div class="player-input-row" data-player-row="${idx}">
          <button type="button" class="btn-drag-handle" aria-label="Segure e arraste para reordenar ${safeName || `Jogador ${idx + 1}`}" title="Segure e arraste para reordenar">⋮⋮</button>
          <input class="nm" maxlength="20" placeholder="Jogador ${idx + 1}" value="${safeName}" data-index="${idx}">
          <button class="sec btn-remove" data-action="rem-player" data-index="${idx}" aria-label="Remover jogador">✕</button>
        </div>
      `;
    });

    html += `</div>`;

    // Duplas
    if (this.modo === "duplas") {
      const impCount = this.getDuplasImpCount();
      const numDuplas = (players.length - impCount) / 2;
      html += `
        <div class="game-info-badge">
          <span>🎯 <b>${numDuplas}</b> duplas de palavras</span>
          <span>🕵️ <b>${impCount}</b> impostor${impCount > 1 ? "es" : ""}</span>
        </div>
        <div class="stepper-row">
          <button class="sec" data-action="imp-step" data-delta="-1">−</button>
          <div class="who">Impostores: ${impCount}</div>
          <button class="sec" data-action="imp-step" data-delta="1">+</button>
        </div>
      `;
    }

    // Modo Pergunta & Resposta (Invertido)
    if (this.modo === "pergunta") {
      const impCount = this.getOtherImpCount();
      html += `
        <div class="game-info-badge">
          <span>❓ <b>Pergunta Secreta</b></span>
          <span>🕵️ <b>${impCount}</b> infiltrado${impCount > 1 ? "s" : ""}</span>
        </div>
        <div class="notice-box dismissible-notice">
          <span>💡 <b>Regra do Jogo:</b> Cada pessoa vê uma pergunta secreta no celular. O infiltrado recebe uma pergunta parecida ou oposta sem saber! Depois todos falam sua resposta e tentam descobrir quem recebeu a pergunta diferente!</span>
          <button type="button" class="btn-dismiss-notice" data-action="dismiss-notice" aria-label="Fechar aviso" title="Fechar aviso">✕</button>
        </div>
      `;
    }

    // Configuração do Tipo de Dica (Palavra difícil vs Frase curta) - Apenas para Duplas e Impostor
    if (this.modo !== "mimica" && this.modo !== "pergunta") {
      html += `
        <div class="opt">
          <span>💡 Dica do impostor</span>
          <div class="seg">
            <button class="${this.usaDica ? 'on' : ''}" data-action="toggle-dica" data-val="1">Com</button>
            <button class="${!this.usaDica ? 'on' : ''}" data-action="toggle-dica" data-val="0">Sem</button>
          </div>
        </div>

        <div class="opt" style="${!this.usaDica ? 'opacity: 0.4; pointer-events: none;' : ''}">
          <span>📝 Estilo da dica</span>
          <div class="seg">
            <button class="${this.hintType === 'word' ? 'on' : ''}" data-action="set-hint-type" data-val="word" title="Apenas 1 palavra sutil">Palavra</button>
            <button class="${this.hintType === 'phrase' ? 'on' : ''}" data-action="set-hint-type" data-val="phrase" title="Uma frase curta ajustada ao grau escolhido">Frase</button>
          </div>
        </div>
        <div class="opt" style="${!this.usaDica ? 'opacity: 0.4; pointer-events: none;' : ''}">
          <span>🎚️ Grau da dica</span>
          <div class="seg">
            <button class="${this.hintLevel === 'dificil' ? 'on' : ''}" data-action="set-hint-level" data-val="dificil" title="Pista mais sutil e indireta">Difícil</button>
            <button class="${this.hintLevel === 'medio' ? 'on' : ''}" data-action="set-hint-level" data-val="medio" title="Equilíbrio clássico do jogo">Médio</button>
            <button class="${this.hintLevel === 'facil' ? 'on' : ''}" data-action="set-hint-level" data-val="facil" title="Pista mais clara e direta sem entregar o nome">Fácil</button>
          </div>
        </div>
      `;
    }

    if (this.modo !== "pergunta") {
      html += `
        <div class="opt">
          <span>👆 Ver carta</span>
          <div class="seg">
            <button class="${!this.holdToPeek ? 'on' : ''}" data-action="set-hold-peek" data-val="0" title="Toque para mostrar e toque novamente para esconder">Toque</button>
            <button class="${this.holdToPeek ? 'on' : ''}" data-action="set-hold-peek" data-val="1" title="A carta só aparece enquanto você segura o botão">Segurar</button>
          </div>
        </div>
      `;
    }

    if (this.modo !== "duplas") {
      const maxImp = Math.max(1, Math.ceil(players.length / 2) - 1);
      const currImp = this.getOtherImpCount();
      const impLabel = this.modo === "mimica" ? "🎭 Diferentes" : (this.modo === "pergunta" ? "❓ Infiltrados" : "🕵️ Impostores");
      html += `
        <div class="opt">
          <span>${impLabel}</span>
          <div class="seg">
      `;
      for (let n = 1; n <= 3; n++) {
        html += `
          <button class="${n === currImp ? 'on' : ''}" data-action="set-other-imp" data-val="${n}" ${n > maxImp ? 'disabled' : ''}>
            ${n}
          </button>
        `;
      }
      html += `</div></div>`;
    }

    const btnConfirmText = this.modo === "pergunta" ? "Iniciar Rodada de Perguntas" : "Continuar para Temas →";
    html += `
      <div class="grid" style="grid-template-columns: 1fr; margin-top: 14px; gap: 8px">
        <button class="sec" data-action="add-player" ${players.length >= 20 ? 'disabled' : ''}>+ Adicionar jogador</button>
        <button class="btn-confirm" data-action="confirm-players">${btnConfirmText}</button>
        ${(this.usados.length + this.usadosP.length) ? `<button class="sec" data-action="zerar-historico">♻️ Zerar palavras já usadas (${this.usados.length + this.usadosP.length})</button>` : ""}
      </div>
    `;

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
  },

  syncPlayerRowIndices() {
    const card = this.elements.card;
    if (!card || typeof card.querySelectorAll !== "function") return;
    const rows = card.querySelectorAll(".players-list-scroll .player-input-row");
    rows.forEach((row, idx) => {
      row.setAttribute("data-player-row", String(idx));
      const inp = row.querySelector("input.nm");
      if (inp) {
        inp.setAttribute("data-index", String(idx));
        inp.setAttribute("placeholder", `Jogador ${idx + 1}`);
      }
      const remBtn = row.querySelector(".btn-remove");
      if (remBtn) {
        remBtn.setAttribute("data-index", String(idx));
      }
    });
  },

  bindPlayerDragEvents() {
    if (this._playerDragBound || !this.elements.card || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    this._playerDragBound = true;

    let dragState = null;

    const finishDrag = (e) => {
      if (!dragState) return;
      if (e && typeof e.pointerId === "number" && e.pointerId !== dragState.pointerId) return;

      const { row, list, handle, pointerId } = dragState;
      row.classList.remove("is-dragging");
      list.classList.remove("is-reordering");
      if (handle && typeof handle.releasePointerCapture === "function") {
        try { handle.releasePointerCapture(pointerId); } catch (err) {}
      }
      dragState = null;

      this.syncPlayerRowIndices();
      this.readPlayerInputs();
    };

    this.elements.card.addEventListener("pointerdown", (e) => {
      const handle = e.target && e.target.closest ? e.target.closest(".btn-drag-handle") : null;
      if (!handle) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      const row = handle.closest(".player-input-row");
      const list = row ? row.closest(".players-list-scroll") : null;
      if (!row || !list) return;

      e.preventDefault();
      if (document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("nm")) {
        document.activeElement.blur();
      }
      if (typeof handle.setPointerCapture === "function") {
        try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      }

      row.classList.add("is-dragging");
      list.classList.add("is-reordering");
      dragState = { pointerId: e.pointerId, handle, row, list };
    });

    window.addEventListener("pointermove", (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      if (e.cancelable) e.preventDefault();

      const { row, list } = dragState;
      const listRect = list.getBoundingClientRect();
      const edge = 30;
      if (e.clientY < listRect.top + edge) {
        list.scrollTop -= 8;
      } else if (e.clientY > listRect.bottom - edge) {
        list.scrollTop += 8;
      }

      const siblings = Array.from(list.querySelectorAll(".player-input-row")).filter(el => el !== row);
      let insertBeforeEl = null;
      for (let i = 0; i < siblings.length; i++) {
        const rect = siblings[i].getBoundingClientRect();
        if (e.clientY < rect.top + rect.height / 2) {
          insertBeforeEl = siblings[i];
          break;
        }
      }

      if (insertBeforeEl) {
        if (row.nextElementSibling !== insertBeforeEl) {
          list.insertBefore(row, insertBeforeEl);
        }
      } else if (list.lastElementChild !== row) {
        list.appendChild(row);
      }
    }, { passive: false });

    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);

    // Suporte por teclado (Setas Cima/Baixo na alça ⋮⋮) para acessibilidade
    this.elements.card.addEventListener("keydown", (e) => {
      const handle = e.target && e.target.closest ? e.target.closest(".btn-drag-handle") : null;
      if (!handle || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;

      const row = handle.closest(".player-input-row");
      const list = row ? row.closest(".players-list-scroll") : null;
      if (!row || !list) return;

      e.preventDefault();
      if (e.key === "ArrowUp" && row.previousElementSibling) {
        list.insertBefore(row, row.previousElementSibling);
      } else if (e.key === "ArrowDown" && row.nextElementSibling) {
        list.insertBefore(row.nextElementSibling, row);
      } else {
        return;
      }

      this.syncPlayerRowIndices();
      this.readPlayerInputs();
      handle.focus();
    });
  },

  readPlayerInputs() {
    const inputs = document.querySelectorAll(".nm");
    const updated = [];
    inputs.forEach((inp, idx) => {
      const val = inp.value.replace(/[<>&"]/g, "").trim();
      updated.push(val || `Jogador ${idx + 1}`);
    });
    this.setPlayers(updated);
  },

  // ================= ESCOLHA DO TEMA ================= //
  renderTemas() {
    this.elements.subText.textContent = "Escolha um tema ou abra o filtro de categorias";
    this.hideActionButtons();

    let html = `
      <div class="who" style="margin-bottom: 12px">Escolha o tema</div>
      <div class="grid theme-grid">
    `;

    Object.keys(THEME_DATABASE).forEach(t => {
      const themeObj = THEME_DATABASE[t];
      const count = GameFilters.getActiveWordsCount(t);
      const tMode = typeof GameFilters.getThemeFilterMode === "function" ? GameFilters.getThemeFilterMode(t) : "passages";
      const catState = tMode === "books"
        ? GameFilters.bookFiltersState[t]
        : (tMode === "platforms" ? GameFilters.platformFiltersState[t] : GameFilters.filtersState[t]);
      const totalCats = catState ? Object.keys(catState).length : 0;
      const activeCats = catState ? Object.values(catState).filter(Boolean).length : 0;
      const isFamous = typeof GameFilters.isFamousOnly === "function" && GameFilters.isFamousOnly(t);
      const hasCatCustom = totalCats > 0 && activeCats < totalCats;
      const isCustomized = hasCatCustom || isFamous;
      const filterBtnLabel = isFamous
        ? (hasCatCustom ? `⭐ ${activeCats}/${totalCats}` : "⭐ Famosas")
        : (hasCatCustom ? `⚙️ ${activeCats}/${totalCats}` : "⚙️ Filtro");
      html += `
        <div class="theme-btn-wrapper">
          <button class="tema" data-action="select-tema" data-tema="${t}" style="border-left: 8px solid ${themeObj.color};">
            <span class="theme-icon">${themeObj.icon || "🎯"}</span>
            <span class="theme-name">${t}</span>
            <small style="font-size: 0.72rem; opacity: 0.7; font-weight: 700;">${count} ${isFamous ? "famosas" : "palavras"}</small>
          </button>
          <button class="btn-filter-shortcut${isCustomized ? ' customized' : ''}" data-action="open-theme-filter" data-theme="${t}" title="Filtrar categorias de ${t}">${filterBtnLabel}</button>
        </div>
      `;
    });

    const totalThemes = Object.keys(THEME_DATABASE).length;
    const activeMistoThemes = GameFilters.getActiveMistoThemesCount();
    const mistoFamous = typeof GameFilters.isFamousOnly === "function" && GameFilters.isFamousOnly("Misto");
    const mistoCatCustom = totalThemes > 0 && activeMistoThemes < totalThemes;
    const mistoCustomized = mistoCatCustom || mistoFamous;
    const mistoSubtitle = mistoFamous
      ? (mistoCatCustom ? `⭐ Famosas | ${activeMistoThemes}/${totalThemes} temas` : "⭐ Só palavras mais famosas")
      : (!mistoCatCustom ? "Todos os temas ativos" : `${activeMistoThemes} de ${totalThemes} temas`);
    const mistoBtnLabel = mistoFamous
      ? (mistoCatCustom ? `⭐ ${activeMistoThemes}/${totalThemes}` : "⭐ Famosas")
      : (mistoCatCustom ? `⚙️ ${activeMistoThemes}/${totalThemes}` : "⚙️ Filtro");

    html += `
      <div class="theme-btn-wrapper">
        <button class="tema" data-action="select-tema" data-tema="Misto" style="border-left: 8px solid var(--ink); background: var(--ink); color: #fff;">
          <span class="theme-icon">🎲</span>
          <span class="theme-name">Misto</span>
          <small style="font-size: 0.72rem; opacity: 0.85; font-weight: 700;">${mistoSubtitle}</small>
        </button>
        <button class="btn-filter-shortcut${mistoCustomized ? ' customized' : ''}" data-action="open-misto-filter" title="Escolher quais temas entram no Misto">${mistoBtnLabel}</button>
      </div>
    `;

    html += `</div>`;

    if (this.gameEnvironment === "offline") {
      html += `
        <div class="menu-bottom-actions">
          <button class="sec" data-action="nav-jogadores">👥 Jogadores (${this.getPlayers().length})</button>
          <button class="sec" data-action="nav-modo">🔄 Modo (${this.modo})</button>
        </div>
      `;
    }

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
  },

  // ================= FILTRO DO MODO MISTO ================= //
  renderFiltroMisto() {
    this.elements.subText.textContent = "Escolha quais temas entram no modo Misto";
    this.hideActionButtons();

    const themes = Object.keys(THEME_DATABASE);
    const activeThemesCount = GameFilters.getActiveMistoThemesCount();
    const mistoFamous = typeof GameFilters.isFamousOnly === "function" && GameFilters.isFamousOnly("Misto");
    const totalWords = GameFilters.getActiveWordsCount("Misto");

    let chipsHtml = "";
    themes.forEach(tName => {
      const themeObj = THEME_DATABASE[tName];
      const isActive = GameFilters.isMistoThemeActive(tName);
      const activeWords = GameFilters.getActiveWordsCount(tName, mistoFamous);

      chipsHtml += `
        <label class="filter-chip ${isActive ? 'active' : ''}">
          <input type="checkbox" data-misto-theme="${tName}" ${isActive ? 'checked' : ''}>
          <span class="chip-badge">${themeObj.icon || "🎯"}</span>
          <div class="chip-info">
            <b>${tName}</b>
            <small class="misto-chip-count">${activeWords} ${mistoFamous ? "palavras famosas" : "palavras ativas"}</small>
          </div>
        </label>
      `;
    });

    const html = `
      <div class="who" style="margin-bottom: 6px">🎲 Filtro: Misto</div>
      <p style="margin-bottom: 10px; font-size: 0.9rem;">Marque os temas que entram no sorteio e desmarque os que ficam de fora:</p>

      <button type="button" class="filter-famous-toggle${mistoFamous ? ' on' : ''}" data-action="misto-toggle-famous" aria-pressed="${mistoFamous ? 'true' : 'false'}">
        <span class="famous-toggle-left">
          <span class="famous-toggle-icon">⭐</span>
          <span class="famous-toggle-text">
            <b>Só palavras mais famosas</b>
            <small>${mistoFamous ? "Mostrando apenas as mais conhecidas" : "Ative para filtrar só as mais conhecidas"}</small>
          </span>
        </span>
        <span class="famous-toggle-pill">${mistoFamous ? "ATIVADO" : "TODAS"}</span>
      </button>

      <div class="grid" style="grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px;">
        <button class="sec" data-action="misto-filter-all">✓ Marcar Todos</button>
        <button class="sec" data-action="misto-filter-clear">✕ Limpar</button>
      </div>

      <div class="filter-options-box">
        ${chipsHtml}
      </div>

      <div class="filter-count-badge" id="misto-filter-count-badge">
        ${activeThemesCount > 0 && totalWords > 0
          ? `${mistoFamous ? '⭐' : '🎲'} <b>${activeThemesCount}</b> tema${activeThemesCount === 1 ? '' : 's'} | <b>${totalWords}</b> ${mistoFamous ? 'palavras famosas' : 'palavras ativas'}`
          : `⚠️ Selecione ao menos 1 tema para jogar`}
      </div>

      <div class="grid" style="grid-template-columns: 1fr; gap: 8px; margin-top: 12px">
        <button class="btn-confirm" data-action="misto-filter-play" ${activeThemesCount === 0 || totalWords === 0 ? 'disabled' : ''}>Jogar Misto →</button>
      </div>
    `;

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
  },

  // Atualiza checkboxes, destaque e contador do Misto in-place sem resetar o scroll
  syncFiltroMistoUI() {
    const card = this.elements.card;
    if (!card) return;
    const activeThemesCount = GameFilters.getActiveMistoThemesCount();
    const mistoFamous = typeof GameFilters.isFamousOnly === "function" && GameFilters.isFamousOnly("Misto");
    const totalWords = GameFilters.getActiveWordsCount("Misto");

    const famousBtn = card.querySelector('[data-action="misto-toggle-famous"]');
    if (famousBtn) {
      famousBtn.classList.toggle("on", mistoFamous);
      famousBtn.setAttribute("aria-pressed", mistoFamous ? "true" : "false");
      const subEl = famousBtn.querySelector(".famous-toggle-text small");
      if (subEl) subEl.textContent = mistoFamous ? "Mostrando apenas as mais conhecidas" : "Ative para filtrar só as mais conhecidas";
      const pillEl = famousBtn.querySelector(".famous-toggle-pill");
      if (pillEl) pillEl.textContent = mistoFamous ? "ATIVADO" : "TODAS";
    }

    const inputs = card.querySelectorAll('input[data-misto-theme]');
    inputs.forEach(inp => {
      const tName = inp.getAttribute("data-misto-theme");
      const active = GameFilters.isMistoThemeActive(tName);
      inp.checked = active;
      const chip = inp.closest(".filter-chip");
      if (chip) {
        chip.classList.toggle("active", active);
        const countEl = chip.querySelector(".misto-chip-count");
        if (countEl) {
          const activeWords = GameFilters.getActiveWordsCount(tName, mistoFamous);
          countEl.textContent = `${activeWords} ${mistoFamous ? "palavras famosas" : "palavras ativas"}`;
        }
      }
    });

    const badge = card.querySelector("#misto-filter-count-badge");
    if (badge) {
      badge.innerHTML = activeThemesCount > 0 && totalWords > 0
        ? `${mistoFamous ? '⭐' : '🎲'} <b>${activeThemesCount}</b> tema${activeThemesCount === 1 ? '' : 's'} | <b>${totalWords}</b> ${mistoFamous ? 'palavras famosas' : 'palavras ativas'}`
        : `⚠️ Selecione ao menos 1 tema para jogar`;
    }

    const playBtn = card.querySelector('[data-action="misto-filter-play"]');
    if (playBtn) {
      playBtn.disabled = activeThemesCount === 0 || totalWords === 0;
    }
  },

  // ================= FILTRO DE QUALQUER TEMA ================= //
  renderFiltroTema() {
    const tema = this.filtroTemaAtual || "Super-herói";
    const themeObj = THEME_DATABASE[tema];
    if (!themeObj) {
      this.showScreen("temas");
      return;
    }

    const hasBooks = typeof GameFilters.hasBooks === "function" && GameFilters.hasBooks(tema);
    const hasPlatforms = typeof GameFilters.hasPlatforms === "function" && GameFilters.hasPlatforms(tema);
    const filterMode = (hasBooks || hasPlatforms) ? GameFilters.getThemeFilterMode(tema) : "passages";
    const famousOn = typeof GameFilters.isFamousOnly === "function" && GameFilters.isFamousOnly(tema);
    this.elements.subText.textContent = hasBooks
      ? (filterMode === "books" ? `Escolha os livros de ${tema}` : `Escolha as passagens de ${tema}`)
      : (hasPlatforms && filterMode === "platforms" ? `Escolha o streaming/estúdio em ${tema}` : `Personalize as categorias de ${tema}`);
    this.hideActionButtons();

    const totalActive = GameFilters.getActiveWordsCount(tema);

    let modeSwitchHtml = "";
    let testamentRowHtml = "";
    let chipsHtml = "";

    const buildSubChip = (subKey) => {
      const sub = (themeObj.subcategories || {})[subKey];
      const isActive = GameFilters.isSubActive(tema, subKey);
      const subItemsCount = typeof GameFilters.getCategoryItemCount === "function"
        ? GameFilters.getCategoryItemCount(tema, subKey, "passages")
        : (themeObj._loaded ? themeObj.items.filter(it => it.sub === subKey).length : ((themeObj.subCounts && themeObj.subCounts[subKey]) || 0));
      return `
        <label class="filter-chip ${isActive ? 'active' : ''}">
          <input type="checkbox" data-filter-theme="${tema}" data-filter-sub="${subKey}" ${isActive ? 'checked' : ''}>
          <span class="chip-badge">${sub.icon || "🎯"}</span>
          <div class="chip-info">
            <b>${sub.label} <small class="chip-count">(${subItemsCount})</small></b>
            <small>${sub.desc}</small>
          </div>
        </label>
      `;
    };

    const buildBookChip = (bookKey) => {
      const book = (themeObj.books || {})[bookKey];
      const isActive = GameFilters.isBookActive(tema, bookKey);
      const bookItemsCount = typeof GameFilters.getCategoryItemCount === "function"
        ? GameFilters.getCategoryItemCount(tema, bookKey, "books")
        : (themeObj._loaded ? themeObj.items.filter(it => it.book === bookKey).length : ((themeObj.bookCounts && themeObj.bookCounts[bookKey]) || 0));
      return `
        <label class="filter-chip ${isActive ? 'active' : ''}">
          <input type="checkbox" data-filter-book-theme="${tema}" data-filter-book="${bookKey}" ${isActive ? 'checked' : ''}>
          <span class="chip-badge">${book.icon || "📕"}</span>
          <div class="chip-info">
            <b>${book.label} <small class="chip-count">(${bookItemsCount})</small></b>
            <small>${book.desc}</small>
          </div>
        </label>
      `;
    };

    const buildPlatformChip = (platKey) => {
      const plat = (themeObj.platforms || {})[platKey];
      const isActive = GameFilters.isPlatformActive(tema, platKey);
      const platItemsCount = typeof GameFilters.getCategoryItemCount === "function"
        ? GameFilters.getCategoryItemCount(tema, platKey, "platforms")
        : (themeObj._loaded ? themeObj.items.filter(it => it.platform === platKey).length : ((themeObj.platformCounts && themeObj.platformCounts[platKey]) || 0));
      return `
        <label class="filter-chip ${isActive ? 'active' : ''}">
          <input type="checkbox" data-filter-platform-theme="${tema}" data-filter-platform="${platKey}" ${isActive ? 'checked' : ''}>
          <span class="chip-badge">${plat.icon || "📺"}</span>
          <div class="chip-info">
            <b>${plat.label} <small class="chip-count">(${platItemsCount})</small></b>
            <small>${plat.desc}</small>
          </div>
        </label>
      `;
    };

    if (hasBooks) {
      const atAllOn = GameFilters.isTestamentAllActive(tema, "AT");
      const ntAllOn = GameFilters.isTestamentAllActive(tema, "NT");

      modeSwitchHtml = `
        <div class="filter-mode-switch" role="tablist" aria-label="Modo de filtro">
          <button type="button" class="${filterMode === 'passages' ? 'on' : ''}" data-action="filter-mode-switch" data-mode="passages">📖 Por Passagens</button>
          <button type="button" class="${filterMode === 'books' ? 'on' : ''}" data-action="filter-mode-switch" data-mode="books">📚 Por Livros</button>
        </div>
      `;

      testamentRowHtml = `
        <div class="filter-testament-row">
          <button type="button" class="${atAllOn ? 'on' : ''}" data-action="filter-toggle-testament" data-testament="AT">📜 Velho Testamento</button>
          <button type="button" class="${ntAllOn ? 'on' : ''}" data-action="filter-toggle-testament" data-testament="NT">✝️ Novo Testamento</button>
        </div>
      `;

      const map = filterMode === "books" ? (themeObj.books || {}) : (themeObj.subcategories || {});
      const atKeys = Object.keys(map).filter(k => map[k] && map[k].testament === "AT");
      const ntKeys = Object.keys(map).filter(k => map[k] && map[k].testament === "NT");
      const builder = filterMode === "books" ? buildBookChip : buildSubChip;

      if (atKeys.length) {
        chipsHtml += `<div class="filter-group-heading">📜 Velho Testamento</div>`;
        chipsHtml += atKeys.map(builder).join("");
      }
      if (ntKeys.length) {
        chipsHtml += `<div class="filter-group-heading">✝️ Novo Testamento</div>`;
        chipsHtml += ntKeys.map(builder).join("");
      }
    } else if (hasPlatforms) {
      modeSwitchHtml = `
        <div class="filter-mode-switch" role="tablist" aria-label="Modo de filtro">
          <button type="button" class="${filterMode !== 'platforms' ? 'on' : ''}" data-action="filter-mode-switch" data-mode="passages">🎬 Por Gênero</button>
          <button type="button" class="${filterMode === 'platforms' ? 'on' : ''}" data-action="filter-mode-switch" data-mode="platforms">📺 Por Streaming</button>
        </div>
      `;
      if (filterMode === "platforms") {
        chipsHtml = Object.keys(themeObj.platforms || {}).map(buildPlatformChip).join("");
      } else {
        chipsHtml = Object.keys(themeObj.subcategories || {}).map(buildSubChip).join("");
      }
    } else {
      const subcategories = themeObj.subcategories || {};
      chipsHtml = Object.keys(subcategories).map(buildSubChip).join("");
    }

    const subtitle = hasBooks
      ? (filterMode === "books"
          ? "Marque os livros bíblicos ou alterne Velho/Novo Testamento:"
          : "Marque as passagens ou alterne Velho/Novo Testamento:")
      : (hasPlatforms && filterMode === "platforms"
          ? "Jogue só com Disney+, Netflix, HBO/Max, Paramount+ ou misture:"
          : "Escolha quais grupos você deseja no sorteio:");

    const categoryCount = hasBooks
      ? Object.keys(filterMode === "books" ? (themeObj.books || {}) : (themeObj.subcategories || {})).length
      : (hasPlatforms && filterMode === "platforms"
          ? Object.keys(themeObj.platforms || {}).length
          : Object.keys(themeObj.subcategories || {}).length);
    const searchHtml = categoryCount >= 7
      ? `<div class="filter-search-wrap"><input type="search" class="filter-search-input" data-action="filter-search" placeholder="🔎 Buscar categoria..." autocomplete="off" aria-label="Buscar categoria do filtro"></div>`
      : "";

    const html = `
      <div class="who" style="margin-bottom: 6px">${themeObj.icon || "🎯"} Filtro: ${tema}</div>
      <p style="margin-bottom: 10px; font-size: 0.9rem;">${subtitle}</p>
      ${modeSwitchHtml}
      ${testamentRowHtml}

      <button type="button" class="filter-famous-toggle${famousOn ? ' on' : ''}" data-action="filter-toggle-famous" aria-pressed="${famousOn ? 'true' : 'false'}">
        <span class="famous-toggle-left">
          <span class="famous-toggle-icon">⭐</span>
          <span class="famous-toggle-text">
            <b>Só palavras mais famosas</b>
            <small>${famousOn ? "Mostrando apenas as mais conhecidas" : "Ative para filtrar só as mais conhecidas"}</small>
          </span>
        </span>
        <span class="famous-toggle-pill">${famousOn ? "ATIVADO" : "TODAS"}</span>
      </button>

      <div class="grid" style="grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px;">
        <button class="sec" data-action="filter-all-theme">✓ Marcar Todas</button>
        <button class="sec" data-action="filter-clear-theme">✕ Limpar</button>
      </div>
      ${searchHtml}

      <div class="filter-options-box">
        ${chipsHtml}
      </div>

      <div class="filter-count-badge" id="filter-count-badge">
        ${totalActive > 0
          ? `${famousOn ? '⭐' : '🎯'} <b>${totalActive}</b> ${famousOn ? 'palavras famosas ativas' : 'palavras ativas'} no sorteio`
          : `⚠️ Selecione ao menos 1 categoria para jogar`}
      </div>

      <div class="grid" style="grid-template-columns: 1fr; gap: 8px; margin-top: 12px">
        <button class="btn-confirm" data-action="filter-play-theme" ${totalActive === 0 ? 'disabled' : ''}>Jogar com Filtro →</button>
      </div>
    `;

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
  },

  // Atualiza checkboxes, destaque e contador in-place para NÃO resetar o scroll da lista
  syncFiltroTemaUI(tema) {
    const card = this.elements.card;
    if (!card) return;
    const famousOn = typeof GameFilters.isFamousOnly === "function" && GameFilters.isFamousOnly(tema);
    const totalActive = GameFilters.getActiveWordsCount(tema);

    const famousBtn = card.querySelector('[data-action="filter-toggle-famous"]');
    if (famousBtn) {
      famousBtn.classList.toggle("on", famousOn);
      famousBtn.setAttribute("aria-pressed", famousOn ? "true" : "false");
      const subEl = famousBtn.querySelector(".famous-toggle-text small");
      if (subEl) subEl.textContent = famousOn ? "Mostrando apenas as mais conhecidas" : "Ative para filtrar só as mais conhecidas";
      const pillEl = famousBtn.querySelector(".famous-toggle-pill");
      if (pillEl) pillEl.textContent = famousOn ? "ATIVADO" : "TODAS";
    }

    const subInputs = card.querySelectorAll('input[data-filter-theme][data-filter-sub]');
    subInputs.forEach(inp => {
      const subKey = inp.getAttribute("data-filter-sub");
      const active = GameFilters.isSubActive(tema, subKey);
      inp.checked = active;
      const chip = inp.closest(".filter-chip");
      if (chip) {
        chip.classList.toggle("active", active);
        const countEl = chip.querySelector(".chip-count");
        if (countEl && typeof GameFilters.getCategoryItemCount === "function") {
          countEl.textContent = `(${GameFilters.getCategoryItemCount(tema, subKey, "passages")})`;
        }
      }
    });

    const bookInputs = card.querySelectorAll('input[data-filter-book-theme][data-filter-book]');
    bookInputs.forEach(inp => {
      const bookKey = inp.getAttribute("data-filter-book");
      const active = GameFilters.isBookActive(tema, bookKey);
      inp.checked = active;
      const chip = inp.closest(".filter-chip");
      if (chip) {
        chip.classList.toggle("active", active);
        const countEl = chip.querySelector(".chip-count");
        if (countEl && typeof GameFilters.getCategoryItemCount === "function") {
          countEl.textContent = `(${GameFilters.getCategoryItemCount(tema, bookKey, "books")})`;
        }
      }
    });

    const platInputs = card.querySelectorAll('input[data-filter-platform-theme][data-filter-platform]');
    platInputs.forEach(inp => {
      const platKey = inp.getAttribute("data-filter-platform");
      const active = GameFilters.isPlatformActive(tema, platKey);
      inp.checked = active;
      const chip = inp.closest(".filter-chip");
      if (chip) {
        chip.classList.toggle("active", active);
        const countEl = chip.querySelector(".chip-count");
        if (countEl && typeof GameFilters.getCategoryItemCount === "function") {
          countEl.textContent = `(${GameFilters.getCategoryItemCount(tema, platKey, "platforms")})`;
        }
      }
    });

    if (typeof GameFilters.hasBooks === "function" && GameFilters.hasBooks(tema)) {
      const atBtn = card.querySelector('[data-action="filter-toggle-testament"][data-testament="AT"]');
      const ntBtn = card.querySelector('[data-action="filter-toggle-testament"][data-testament="NT"]');
      if (atBtn) atBtn.classList.toggle("on", GameFilters.isTestamentAllActive(tema, "AT"));
      if (ntBtn) ntBtn.classList.toggle("on", GameFilters.isTestamentAllActive(tema, "NT"));
    }

    const badge = card.querySelector(".filter-count-badge");
    if (badge) {
      badge.innerHTML = totalActive > 0
        ? `${famousOn ? '⭐' : '🎯'} <b>${totalActive}</b> ${famousOn ? 'palavras famosas ativas' : 'palavras ativas'} no sorteio`
        : `⚠️ Selecione ao menos 1 categoria para jogar`;
    }

    const playBtn = card.querySelector('[data-action="filter-play-theme"]');
    if (playBtn) {
      playBtn.disabled = totalActive === 0;
    }
  },

  // ================= EVENT HANDLERS GLOBAIS ================= //
  bindGlobalEvents() {
    if (this.elements.voltarBtn) {
      this.elements.voltarBtn.addEventListener("click", () => this.goBack());
    }

    if (this.elements.homeLogoBtn) {
      this.elements.homeLogoBtn.addEventListener("click", () => this.goHome());
    }

    const releaseHoldPeek = () => {
      if (!this._holdingPeek) return;
      this._holdingPeek = false;
      this.visivel = false;
      this.visto = true;
      this.renderJogo();
      this.saveSessionState();
    };

    const startHoldPeek = (e) => {
      if (!this.holdToPeek || this.modo === "pergunta") return;
      if (this.currentScreen !== "jogo" || this.indiceAtual >= this.getPlayers().length) return;
      if (e && typeof e.preventDefault === "function") e.preventDefault();
      if (e && e.pointerId != null && typeof this.elements.mainBtn.setPointerCapture === "function") {
        try { this.elements.mainBtn.setPointerCapture(e.pointerId); } catch (err) {}
      }
      this._holdingPeek = true;
      this.visivel = true;
      this.visto = true;
      this.renderJogo();
    };

    this.elements.mainBtn.addEventListener("pointerdown", startHoldPeek);
    this.elements.mainBtn.addEventListener("pointerup", releaseHoldPeek);
    this.elements.mainBtn.addEventListener("pointercancel", releaseHoldPeek);
    this.elements.mainBtn.addEventListener("lostpointercapture", releaseHoldPeek);
    this.elements.mainBtn.addEventListener("keydown", (e) => {
      if (!this.holdToPeek || this.modo === "pergunta") return;
      if (e.key === " " || e.key === "Enter") {
        if (!e.repeat) startHoldPeek(e);
      }
    });
    this.elements.mainBtn.addEventListener("keyup", (e) => {
      if (!this.holdToPeek || this.modo === "pergunta") return;
      if (e.key === " " || e.key === "Enter") {
        releaseHoldPeek();
      }
    });
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("blur", releaseHoldPeek);
    }

    this.elements.mainBtn.addEventListener("click", () => {
      if (this.holdToPeek && this.modo !== "pergunta") return;
      if (this.modo === "pergunta" && this.visivel) {
        this.salvarRespostaAtual();
      }
      if (!this.visivel) {
        this.visivel = true;
      } else {
        this.visivel = false;
        this.visto = true;
      }
      this.renderJogo();
      this.saveSessionState();
    });

    this.elements.proxBtn.addEventListener("click", () => {
      if (!this.visto || this.visivel) return;
      if (this.modo === "pergunta") {
        this.salvarRespostaAtual();
      }
      this.indiceAtual++;
      this.visto = false;
      this.visivel = false;
      this.renderJogo();
      this.saveSessionState();
    });

    this.elements.againBtn.addEventListener("click", () => {
      if (this.tema) this.iniciarPartida(this.tema);
    });

    this.elements.trocarBtn.addEventListener("click", () => {
      this.showScreen("temas");
    });

    this.elements.revelarBtn.addEventListener("click", () => {
      const temPlacar = this.modo === "impostor" || this.modo === "duplas";
      if (temPlacar && !this.rodadaPontuada) this.renderApuracao();
      else if (temPlacar) this.mostrarResultadoComPlacar();
      else this.mostrarTabelaRevelacao();
      this.elements.revelarBtn.style.display = "none";
    });

    // Captura digitação em tempo real e tecla Enter nos inputs de resposta
    this.elements.card.addEventListener("input", (e) => {
      if (e.target && e.target.id === "input-resposta-pergunta") {
        const players = this.getPlayers();
        const jogador = players[this.indiceAtual];
        if (jogador) {
          if (!this.respostasPergunta) this.respostasPergunta = {};
          this.respostasPergunta[jogador] = e.target.value;
        }
      }
    });

    this.elements.card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target && e.target.id === "input-resposta-pergunta") {
        e.preventDefault();
        this.salvarRespostaAtual();
        this.elements.mainBtn.click();
      } else if (e.key === "Enter" && e.target && e.target.id === "input-online-resposta") {
        e.preventDefault();
        const val = e.target.value.trim();
        HubOnline.submitAnswer(val);
        this.renderOnlineJogoClient();
      }
    });

    // Delegação de cliques
    this.elements.card.addEventListener("click", (e) => {
      const target = e.target.closest("[data-action]") || e.target;
      const action = target.getAttribute ? target.getAttribute("data-action") : null;
      if (!action) return;

      switch (action) {
        case "choose-env":
          const env = target.getAttribute("data-val");
          this.gameEnvironment = env;
          if (env === "online") {
            this.modo = this.normalizeOnlineMode(this.modo);
            HubOnline.currentMode = this.modo;
            this.showScreen("online_menu");
          } else {
            this.showScreen("modo_offline");
          }
          break;

        case "go-online-criar":
          this.showScreen("online_criar");
          break;

        case "go-online-entrar":
          this.showScreen("online_entrar");
          break;

        case "confirm-create-room": {
          if (typeof HubOnline !== "undefined" && HubOnline.isConnecting) return;
          this.gameEnvironment = "online";
          this.modo = this.normalizeOnlineMode(this.modo);
          this.tema = this.tema || "Misto";
          HubOnline.currentMode = this.modo;
          HubOnline.currentTema = this.tema;
          HubOnline.usaDica = this.usaDica;
          HubOnline.hintType = this.hintType;
          const hostName = document.getElementById("online-host-name").value;
          const origLabel = target.textContent;
          target.disabled = true;
          target.textContent = "⏳ Conectando...";
          const restoreBtn = () => {
            target.disabled = false;
            target.textContent = origLabel;
          };
          HubOnline.createRoom(
            hostName,
            () => {
              restoreBtn();
              this.showScreen("online_lobby");
            },
            (err) => {
              restoreBtn();
              this.showAlert(err, { title: "Erro ao criar sala" });
            }
          );
          break;
        }

        case "confirm-join-room": {
          if (typeof HubOnline !== "undefined" && HubOnline.isConnecting) return;
          const pinVal = (document.getElementById("online-pin-input").value || "").trim();
          const pNameVal = document.getElementById("online-player-name").value;
          if (!pinVal || pinVal.length < 6) {
            this.showAlert("Digite o PIN de 6 dígitos completo.", { title: "PIN incompleto" });
            return;
          }
          this.gameEnvironment = "online";
          const origLabel = target.textContent;
          target.disabled = true;
          target.textContent = "⏳ Conectando...";
          const restoreBtn = () => {
            target.disabled = false;
            target.textContent = origLabel;
          };
          HubOnline.joinRoom(
            pinVal,
            pNameVal,
            (data) => {
              restoreBtn();
              this.pendingJoinPin = "";
              if (data) {
                if (data.mode) this.modo = this.normalizeOnlineMode(data.mode);
                if (data.tema) this.tema = data.tema;
                if (typeof data.usaDica === "boolean") this.usaDica = data.usaDica;
                if (data.hintType === "word" || data.hintType === "phrase") this.hintType = data.hintType;
                if (typeof data.timerDuration === "number" && typeof HubOnlineTimer !== "undefined") {
                  HubOnlineTimer.durationSec = data.timerDuration;
                }
              }
              this.showScreen("online_lobby");
            },
            (err) => {
              restoreBtn();
              this.showAlert(err, { title: "Não foi possível entrar" });
            }
          );
          break;
        }

        case "online-copy-pin":
          this.copyOnlinePin(target);
          break;

        case "online-share-invite":
          this.shareOnlineInvite(target);
          break;

        case "online-toggle-qr":
          this.onlineQrOpen = !this.onlineQrOpen;
          this.renderOnlineLobby();
          break;

        case "online-kick-player": {
          const peerId = target.getAttribute("data-peer-id");
          const pName = target.getAttribute("data-player-name") || "este jogador";
          if (!peerId) break;
          this.showConfirm(
            `Remover "${pName}" da sala?`,
            () => {
              if (typeof HubOnline !== "undefined" && typeof HubOnline.kickPlayer === "function") {
                HubOnline.kickPlayer(peerId);
              }
            },
            { title: "Remover jogador?", confirmLabel: "Remover", cancelLabel: "Cancelar", danger: true }
          );
          break;
        }

        case "online-change-mode": {
          const modos = ["duplas", "impostor", "mimica", "pergunta"];
          const currentIdx = modos.indexOf(this.normalizeOnlineMode(HubOnline.currentMode || this.modo));
          const nextModo = modos[(currentIdx + 1) % modos.length];
          this.modo = nextModo;
          HubOnline.hostUpdateMode(nextModo);
          this.renderOnlineLobby();
          break;
        }

        case "online-set-imp": {
          const val = parseInt(target.getAttribute("data-val"), 10);
          const N = (HubOnline.players || []).length;
          if (!Number.isFinite(val)) break;
          if (this.modo === "duplas") {
            const minAllowed = (N % 2 === 0) ? 2 : 1;
            const maxAllowed = N - 4;
            if (N >= 6 && val >= minAllowed && val <= maxAllowed && (val % 2) === (N % 2)) {
              this.numImpostoresCustom = val;
            }
          } else {
            const maxImp = Math.max(1, Math.ceil(N / 2) - 1);
            if (val >= 1 && val <= maxImp) {
              this.numImpostoresOutros = val;
            }
          }
          this.renderOnlineLobby();
          break;
        }

        case "online-toggle-dica":
          this.usaDica = target.getAttribute("data-val") === "1";
          HubOnline.usaDica = this.usaDica;
          if (typeof HubOnline.hostUpdateSettings === "function") {
            HubOnline.hostUpdateSettings({ usaDica: this.usaDica });
          }
          this.renderOnlineLobby();
          break;

        case "online-set-hint-level":
          this.hintLevel = target.getAttribute("data-val");
          this.saveData();
          this.renderOnlineLobby();
          break;

        case "online-set-hint-type":
          this.hintType = target.getAttribute("data-val") === "phrase" ? "phrase" : "word";
          HubOnline.hintType = this.hintType;
          if (typeof HubOnline.hostUpdateSettings === "function") {
            HubOnline.hostUpdateSettings({ hintType: this.hintType });
          }
          this.saveData();
          this.renderOnlineLobby();
          break;

        case "online-set-timer": {
          const val = parseInt(target.getAttribute("data-val"), 10);
          if (!Number.isFinite(val) || val < 0) break;
          if (typeof HubOnline !== "undefined") {
            HubOnline.timerDuration = val;
            if (typeof HubOnline.hostUpdateSettings === "function") {
              HubOnline.hostUpdateSettings({ timerDuration: val });
            }
          }
          if (typeof HubOnlineTimer !== "undefined") {
            HubOnlineTimer.durationSec = val;
          }
          this.renderOnlineLobby();
          break;
        }

        case "online-pergunta-mostrar-oficial":
          const qText = this.perguntaAtual ? this.perguntaAtual.pergunta : HubOnline.perguntaReal;
          HubOnline.hostShowOfficialQuestion(qText);
          this.renderOnlineJogoClient();
          break;

        case "online-submit-answer":
          const inpOnline = document.getElementById("input-online-resposta");
          if (inpOnline) {
            HubOnline.submitAnswer(inpOnline.value);
            this.renderOnlineJogoClient();
          }
          break;

        case "salvar-resposta-pergunta":
          this.salvarRespostaAtual();
          this.elements.mainBtn.click();
          break;

        case "pergunta-mostrar-oficial":
          this.perguntaEtapa = "pergunta_revelada";
          this.renderJogo();
          this.saveSessionState();
          break;

        case "pergunta-revelar-impostor":
          this.perguntaEtapa = "resultado";
          this.renderJogo();
          this.saveSessionState();
          break;

        case "pergunta-jogar-novamente":
          this.sortearPergunta();
          break;

        case "online-host-choose-theme": {
          const activeMode = this.normalizeOnlineMode(HubOnline.currentMode || this.modo);
          this.modo = activeMode;
          if (activeMode === "pergunta") {
            const minPlayers = activeMode === "duplas" ? 6 : 3;
            if ((HubOnline.players || []).length < minPlayers) return;
            this.iniciarPartida("Perguntas");
          } else {
            this.showScreen("temas");
          }
          break;
        }

        case "online-start-game":
        case "online-play-again": {
          const activeMode = this.normalizeOnlineMode(HubOnline.currentMode || this.modo);
          const minPlayers = activeMode === "duplas" ? 6 : 3;
          if ((HubOnline.players || []).length < minPlayers) return;
          this.modo = activeMode;
          const targetTema = activeMode === "pergunta"
            ? "Perguntas"
            : (this.tema || (typeof HubOnline !== "undefined" ? HubOnline.currentTema : null) || "Misto");
          this.iniciarPartida(targetTema);
          break;
        }

        case "online-toggle-word":
          this.visivel = !this.visivel;
          if (this.visivel && typeof HubOnline !== "undefined" && typeof HubOnline.markCardSeen === "function") {
            HubOnline.markCardSeen();
          }
          this.renderOnlineJogoClient();
          break;

        case "online-host-reveal":
          HubOnline.hostRevealGame();
          break;

        case "online-host-back-lobby":
          if (typeof HubOnlineTimer !== "undefined" && typeof HubOnlineTimer.stop === "function") {
            HubOnlineTimer.stop();
          }
          if (typeof HubOnlineVoting !== "undefined" && typeof HubOnlineVoting.reset === "function") {
            HubOnlineVoting.reset();
          }
          HubOnline.hostBackToLobby();
          this.showScreen("online_lobby");
          break;

        case "set-modo":
          this.modo = target.getAttribute("data-value");
          this.showScreen("jogadores");
          break;

        case "add-player":
          this.readPlayerInputs();
          const pList = this.getPlayers();
          if (pList.length < 20) {
            pList.push("");
            this.setPlayers(pList);
          }
          this.renderJogadores();
          break;

        case "rem-player":
          this.readPlayerInputs();
          const pListRem = this.getPlayers();
          const minP = this.modo === "duplas" ? 6 : 3;
          if (pListRem.length > minP) {
            const idx = parseInt(target.getAttribute("data-index"), 10);
            pListRem.splice(idx, 1);
            this.setPlayers(pListRem);
          }
          this.renderJogadores();
          break;

        case "imp-step":
          this.readPlayerInputs();
          const delta = parseInt(target.getAttribute("data-delta"), 10);
          const curr = this.getDuplasImpCount();
          const N = this.getPlayers().length;
          const minAllowed = (N % 2 === 0) ? 2 : 1;
          let nextVal = curr + 2 * delta;
          if (nextVal >= minAllowed && nextVal <= N - 4) {
            this.numImpostoresCustom = nextVal;
          }
          this.renderJogadores();
          break;

        case "toggle-dica":
          this.readPlayerInputs();
          this.usaDica = target.getAttribute("data-val") === "1";
          this.renderJogadores();
          break;

        case "apurar":
          this.apuracao[target.getAttribute("data-key")] = target.getAttribute("data-val");
          this.renderApuracao();
          break;

        case "apurar-somar":
          this.pontuarRodada();
          this.mostrarResultadoComPlacar();
          break;

        case "apurar-pular":
          this.mostrarResultadoComPlacar();
          break;

        case "zerar-placar":
          this.showConfirm("Zerar os pontos de todo mundo?", () => {
            this.placar = {};
            this.salvarPlacar();
            this.mostrarTabelaRevelacao();
          });
          break;

        case "zerar-historico":
          this.readPlayerInputs();
          this.showConfirm("Liberar de novo todas as palavras que já saíram?", () => {
            this.zerarHistorico();
            this.renderJogadores();
          });
          break;

        case "set-hint-level":
          this.readPlayerInputs();
          this.hintLevel = target.getAttribute("data-val");
          this.saveData();
          this.renderJogadores();
          break;

        case "set-hold-peek":
          this.readPlayerInputs();
          this.holdToPeek = target.getAttribute("data-val") === "1";
          this.saveData();
          this.renderJogadores();
          break;

        case "set-hint-type":
          this.readPlayerInputs();
          this.hintType = target.getAttribute("data-val"); // "word" ou "phrase"
          this.saveData();
          this.renderJogadores();
          break;

        case "set-other-imp":
          this.readPlayerInputs();
          this.numImpostoresOutros = parseInt(target.getAttribute("data-val"), 10);
          this.renderJogadores();
          break;

        case "confirm-players":
          this.readPlayerInputs();
          const pListConf = this.getPlayers();
          const minPConf = this.modo === "duplas" ? 6 : 3;
          if (pListConf.length < minPConf) {
            this.showAlert(
              `O modo ${this.modo === "pergunta" ? "PERGUNTA & RESPOSTA" : this.modo.toUpperCase()} precisa de pelo menos ${minPConf} jogadores!`,
              { title: "Jogadores insuficientes" }
            );
            return;
          }
          if (this.modo === "pergunta") {
            this.iniciarPartida("Perguntas");
          } else {
            this.showScreen("temas");
          }
          break;

        case "select-tema": {
          const tName = target.getAttribute("data-tema");
          if (this.gameEnvironment === "online" && this.currentScreen !== "online_lobby") {
            this.tema = tName;
            if (typeof HubOnline !== "undefined") {
              HubOnline.currentTema = tName;
              if (typeof HubOnline.hostUpdateSettings === "function") {
                HubOnline.hostUpdateSettings({ tema: tName });
              }
            }
            this.showScreen("online_lobby");
          } else {
            this.iniciarPartida(tName);
          }
          break;
        }

        case "open-theme-filter":
          this.filtroTemaAtual = target.getAttribute("data-theme");
          this.showScreen("filtro_tema");
          break;

        case "open-misto-filter":
          this.showScreen("filtro_misto");
          break;

        case "misto-toggle-famous":
          if (typeof GameFilters.toggleFamousOnly === "function") {
            GameFilters.toggleFamousOnly("Misto");
            this.syncFiltroMistoUI();
          }
          break;

        case "misto-filter-all":
          GameFilters.selectAllMisto();
          this.syncFiltroMistoUI();
          break;

        case "misto-filter-clear":
          GameFilters.clearAllMisto();
          this.syncFiltroMistoUI();
          break;

        case "misto-filter-play":
          if (GameFilters.getActiveMistoThemesCount() > 0 && GameFilters.getActiveWordsCount("Misto") > 0) {
            if (this.gameEnvironment === "online" && this.currentScreen !== "online_lobby") {
              this.tema = "Misto";
              if (typeof HubOnline !== "undefined") {
                HubOnline.currentTema = "Misto";
                if (typeof HubOnline.hostUpdateSettings === "function") {
                  HubOnline.hostUpdateSettings({ tema: "Misto" });
                }
              }
              this.showScreen("online_lobby");
            } else {
              this.iniciarPartida("Misto");
            }
          }
          break;

        case "open-hero-filter":
          this.filtroTemaAtual = "Super-herói";
          this.showScreen("filtro_tema");
          break;

        case "nav-jogadores":
          this.showScreen("jogadores");
          break;

        case "nav-modo":
          this.showScreen("modo_offline");
          break;

        case "filter-mode-switch": {
          const mode = target.getAttribute("data-mode");
          GameFilters.setThemeFilterMode(this.filtroTemaAtual, mode);
          this.renderFiltroTema();
          break;
        }

        case "filter-toggle-testament": {
          const testament = target.getAttribute("data-testament");
          GameFilters.toggleTestament(this.filtroTemaAtual, testament);
          this.syncFiltroTemaUI(this.filtroTemaAtual);
          break;
        }

        case "filter-toggle-famous":
          if (typeof GameFilters.toggleFamousOnly === "function") {
            GameFilters.toggleFamousOnly(this.filtroTemaAtual);
            this.syncFiltroTemaUI(this.filtroTemaAtual);
          }
          break;

        case "filter-all-theme":
          GameFilters.selectAll(this.filtroTemaAtual);
          this.syncFiltroTemaUI(this.filtroTemaAtual);
          break;

        case "filter-clear-theme":
          GameFilters.clearAll(this.filtroTemaAtual);
          this.syncFiltroTemaUI(this.filtroTemaAtual);
          break;

        case "filter-play-theme":
          if (GameFilters.getActiveWordsCount(this.filtroTemaAtual) > 0) {
            if (this.gameEnvironment === "online" && this.currentScreen !== "online_lobby") {
              this.tema = this.filtroTemaAtual;
              if (typeof HubOnline !== "undefined") {
                HubOnline.currentTema = this.filtroTemaAtual;
                if (typeof HubOnline.hostUpdateSettings === "function") {
                  HubOnline.hostUpdateSettings({ tema: this.filtroTemaAtual });
                }
              }
              this.showScreen("online_lobby");
            } else {
              this.iniciarPartida(this.filtroTemaAtual);
            }
          }
          break;

        case "filter-all":
          GameFilters.selectAll(this.filtroTemaAtual || "Super-herói");
          this.syncFiltroTemaUI(this.filtroTemaAtual || "Super-herói");
          break;

        case "filter-play":
          if (GameFilters.getActiveWordsCount(this.filtroTemaAtual || "Super-herói") > 0) {
            const chosenTema = this.filtroTemaAtual || "Super-herói";
            if (this.gameEnvironment === "online" && this.currentScreen !== "online_lobby") {
              this.tema = chosenTema;
              if (typeof HubOnline !== "undefined") {
                HubOnline.currentTema = chosenTema;
                if (typeof HubOnline.hostUpdateSettings === "function") {
                  HubOnline.hostUpdateSettings({ tema: chosenTema });
                }
              }
              this.showScreen("online_lobby");
            } else {
              this.iniciarPartida(chosenTema);
            }
          }
          break;

        case "reset-session":
          this.clearSessionState();
          this.showScreen("inicio", true);
          break;

        case "resume-interrupted":
          this.resumeInterruptedRound();
          break;

        case "dismiss-notice": {
          const box = target.closest ? target.closest(".dismissible-notice") : null;
          if (box && typeof box.remove === "function") {
            box.remove();
          }
          break;
        }

        case "dismiss-interrupted": {
          this.lastInterruptedRound = null;
          this.saveSessionState();
          const box = target.closest ? target.closest(".dismissible-notice") : null;
          if (box && typeof box.remove === "function") {
            box.remove();
          }
          break;
        }

        case "start-tour":
          if (typeof HubTour !== "undefined" && typeof HubTour.start === "function") {
            HubTour.start();
          }
          break;

        case "rate-hint-tag": {
          const rCard = target.closest ? target.closest(".hint-rating-card") : null;
          if (!rCard || rCard.getAttribute("data-rated") === "1") break;
          const tag = target.getAttribute("data-tag") || "";
          const prev = rCard.getAttribute("data-selected-tag") || "";
          const nextTag = prev === tag ? "" : tag;
          rCard.setAttribute("data-selected-tag", nextTag);
          if (typeof rCard.querySelectorAll === "function") {
            rCard.querySelectorAll(".rating-tag-btn").forEach(b => {
              b.classList.toggle("on", b.getAttribute("data-tag") === nextTag);
            });
          }
          break;
        }

        case "rate-hint": {
          const rCard = target.closest ? target.closest(".hint-rating-card") : null;
          if (!rCard || rCard.getAttribute("data-rated") === "1") break;
          const stars = parseInt(target.getAttribute("data-stars"), 10);
          if (!(stars >= 1 && stars <= 5)) break;
          rCard.setAttribute("data-rated", "1");
          if (typeof rCard.querySelectorAll === "function") {
            rCard.querySelectorAll(".star-btn").forEach(btn => {
              const s = parseInt(btn.getAttribute("data-stars"), 10);
              const filled = s <= stars;
              btn.classList.toggle("filled", filled);
              btn.textContent = filled ? "★" : "☆";
              btn.disabled = true;
            });
            rCard.querySelectorAll(".rating-tag-btn").forEach(btn => { btn.disabled = true; });
          }
          const statusEl = typeof rCard.querySelector === "function" ? rCard.querySelector(".hint-rating-status") : null;
          if (statusEl) statusEl.textContent = `Enviando nota ${stars}/5...`;
          const payload = {
            theme: rCard.getAttribute("data-theme"),
            sub: rCard.getAttribute("data-sub") || null,
            word: rCard.getAttribute("data-word"),
            hint_text: rCard.getAttribute("data-hint"),
            hint_type: rCard.getAttribute("data-hint-type"),
            hint_level: rCard.getAttribute("data-hint-level"),
            game_mode: rCard.getAttribute("data-game-mode"),
            environment: rCard.getAttribute("data-env"),
            round_uid: rCard.getAttribute("data-round-uid") || null,
            feedback_tag: rCard.getAttribute("data-selected-tag") || null,
            stars
          };
          if (typeof HubSupabase !== "undefined" && typeof HubSupabase.submitHintRating === "function") {
            HubSupabase.submitHintRating(payload).then(res => {
              if (!statusEl) return;
              if (res && res.synced) {
                statusEl.textContent = `✅ Nota ${stars}/5 salva no banco! Obrigado por ajudar a melhorar as dicas.`;
              } else {
                statusEl.textContent = `💾 Nota ${stars}/5 salva offline (será enviada ao banco ao reconectar).`;
              }
            }).catch(() => {
              if (statusEl) statusEl.textContent = `💾 Nota ${stars}/5 salva localmente.`;
            });
          } else if (statusEl) {
            statusEl.textContent = `✅ Nota ${stars}/5 registrada!`;
          }
          break;
        }

        case "toggle-tutorial": {
          const panel = document.getElementById("home-tutorial");
          if (panel) {
            const willOpen = panel.hidden;
            panel.hidden = !willOpen;
            const linkBtn = this.elements.card.querySelector('.home-text-link[data-action="toggle-tutorial"]');
            if (linkBtn) linkBtn.setAttribute("aria-expanded", String(willOpen));
          }
          break;
        }
      }
    });

    // Garante accordion exclusivo no tutorial escrito (um modo aberto por vez)
    this.elements.card.addEventListener("toggle", (e) => {
      if (e.target && e.target.classList && e.target.classList.contains("tutorial-item") && e.target.open) {
        const panel = document.getElementById("home-tutorial");
        if (panel) {
          panel.querySelectorAll("details.tutorial-item[open]").forEach(d => {
            if (d !== e.target) d.open = false;
          });
        }
      }
    }, true);

    this.elements.card.addEventListener("change", (e) => {
      if (e.target.matches("[data-filter-theme][data-filter-sub]")) {
        const t = e.target.getAttribute("data-filter-theme");
        const s = e.target.getAttribute("data-filter-sub");
        GameFilters.toggleFilter(t, s);
        this.syncFiltroTemaUI(t);
      } else if (e.target.matches("[data-filter-book-theme][data-filter-book]")) {
        const t = e.target.getAttribute("data-filter-book-theme");
        const b = e.target.getAttribute("data-filter-book");
        GameFilters.toggleBookFilter(t, b);
        this.syncFiltroTemaUI(t);
      } else if (e.target.matches("[data-filter-platform-theme][data-filter-platform]")) {
        const t = e.target.getAttribute("data-filter-platform-theme");
        const p = e.target.getAttribute("data-filter-platform");
        GameFilters.togglePlatformFilter(t, p);
        this.syncFiltroTemaUI(t);
      } else if (e.target.matches("[data-misto-theme]")) {
        const t = e.target.getAttribute("data-misto-theme");
        GameFilters.toggleMistoTheme(t);
        this.syncFiltroMistoUI();
      } else if (e.target.matches("[data-universe]")) {
        const uni = e.target.getAttribute("data-universe");
        GameFilters.toggleFilter("Super-herói", uni);
        this.syncFiltroTemaUI("Super-herói");
      }
    });

    this.elements.card.addEventListener("input", (e) => {
      if (e.target && e.target.matches('[data-action="filter-search"]')) {
        const q = (e.target.value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
        const box = this.elements.card.querySelector(".filter-options-box");
        if (!box) return;
        box.querySelectorAll(".filter-chip").forEach((chip) => {
          const txt = (chip.textContent || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
          chip.style.display = (!q || txt.includes(q)) ? "" : "none";
        });
        box.querySelectorAll(".filter-group-heading").forEach((h) => {
          if (!q) {
            h.style.display = "";
            return;
          }
          let next = h.nextElementSibling;
          let anyVis = false;
          while (next && !next.classList.contains("filter-group-heading")) {
            if (next.classList.contains("filter-chip") && next.style.display !== "none") {
              anyVis = true;
              break;
            }
            next = next.nextElementSibling;
          }
          h.style.display = anyVis ? "" : "none";
        });
      }
    });

    this.bindPlayerDragEvents();
  }
};

Object.assign(
  HubGame,
  typeof HubModal !== "undefined" ? HubModal : {},
  typeof HubOnlineUiMixin !== "undefined" ? HubOnlineUiMixin : {},
  typeof HubRoundMixin !== "undefined" ? HubRoundMixin : {}
);

function startHubGame() {
  try {
    HubGame.init();
  } catch (err) {
    console.error("Erro ao inicializar HubGame:", err);
    try {
      HubGame.cacheElements();
      HubGame.renderInicio();
    } catch (e) {}
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startHubGame);
  } else {
    startHubGame();
  }
}
