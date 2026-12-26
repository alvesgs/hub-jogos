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
  usaDica: true,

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
    } catch (e) {}
  },

  saveData() {
    try {
      localStorage.setItem("hub_nomes_duplas", JSON.stringify(this.jogadoresDuplas));
      localStorage.setItem("hub_nomes_impostor", JSON.stringify(this.jogadoresImpostor));
      localStorage.setItem("hub_nomes_mimica", JSON.stringify(this.jogadoresMimica));
      localStorage.setItem("hub_nomes_pergunta", JSON.stringify(this.jogadoresPergunta));
      localStorage.setItem("hub_hint_type", this.hintType);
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
      cartas: this.cartas.slice(),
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
    this.cartas = snap.cartas.slice();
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
        numImpostoresCustom: this.numImpostoresCustom,
        numImpostoresOutros: this.numImpostoresOutros,
        cartas: this.cartas || [],
        indiceAtual: this.indiceAtual || 0,
        visto: Boolean(this.visto),
        usados: (this.usados || []).slice(-80),
        usadosP: (this.usadosP || []).slice(-80),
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
      if (typeof data.numImpostoresCustom !== "undefined") this.numImpostoresCustom = data.numImpostoresCustom;
      if (typeof data.numImpostoresOutros === "number") this.numImpostoresOutros = data.numImpostoresOutros;
      this.historyStack = Array.isArray(data.historyStack) ? data.historyStack : [];
      this.cartas = Array.isArray(data.cartas) ? data.cartas : [];
      this.indiceAtual = typeof data.indiceAtual === "number" ? data.indiceAtual : 0;
      this.visivel = false; // Privacidade: carta sempre começa escondida após reload
      this.visto = Boolean(data.visto);
      this.usados = Array.isArray(data.usados) ? data.usados : [];
      this.usadosP = Array.isArray(data.usadosP) ? data.usadosP : [];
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

  closeModal() {
    if (this._modalKeyHandler && typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("keydown", this._modalKeyHandler);
      this._modalKeyHandler = null;
    }
    if (typeof document !== "undefined" && typeof document.getElementById === "function") {
      const existing = document.getElementById("hub-modal-backdrop");
      if (existing && typeof existing.remove === "function") {
        existing.remove();
      }
    }
  },

  showAlert(message, options = {}) {
    const title = options.title || "Aviso";
    const okLabel = options.okLabel || "Entendi";

    if (typeof document === "undefined" || typeof document.createElement !== "function" || !document.body) {
      return;
    }

    this.closeModal();

    const backdrop = document.createElement("div");
    backdrop.id = "hub-modal-backdrop";
    backdrop.className = "hub-modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "hub-modal-title");
    backdrop.innerHTML = `
      <div class="hub-modal">
        <button type="button" class="hub-modal-close" data-modal-action="close" aria-label="Fechar">✕</button>
        <div id="hub-modal-title" class="hub-modal-title">${this.escapeHtml(title)}</div>
        <p class="hub-modal-msg">${this.escapeHtml(message)}</p>
        <div class="hub-modal-actions single">
          <button type="button" class="btn-confirm" data-modal-action="close">${this.escapeHtml(okLabel)}</button>
        </div>
      </div>
    `;

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop || (e.target.closest && e.target.closest('[data-modal-action="close"]'))) {
        this.closeModal();
      }
    });

    this._modalKeyHandler = (e) => {
      if (e.key === "Escape") this.closeModal();
    };
    window.addEventListener("keydown", this._modalKeyHandler);
    document.body.appendChild(backdrop);

    const focusBtn = backdrop.querySelector('[data-modal-action="close"].btn-confirm');
    if (focusBtn && typeof focusBtn.focus === "function") focusBtn.focus();
  },

  showConfirm(message, onConfirm, options = {}) {
    const title = options.title || "Confirmar ação";
    const confirmLabel = options.confirmLabel || "Confirmar";
    const cancelLabel = options.cancelLabel || "Cancelar";
    const danger = Boolean(options.danger);

    if (typeof document === "undefined" || typeof document.createElement !== "function" || !document.body) {
      if (typeof onConfirm === "function") onConfirm();
      return;
    }

    this.closeModal();

    const backdrop = document.createElement("div");
    backdrop.id = "hub-modal-backdrop";
    backdrop.className = "hub-modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "hub-modal-title");
    backdrop.innerHTML = `
      <div class="hub-modal">
        <button type="button" class="hub-modal-close" data-modal-action="cancel" aria-label="Fechar">✕</button>
        <div id="hub-modal-title" class="hub-modal-title">${this.escapeHtml(title)}</div>
        <p class="hub-modal-msg">${this.escapeHtml(message)}</p>
        <div class="hub-modal-actions">
          <button type="button" class="sec" data-modal-action="cancel">${this.escapeHtml(cancelLabel)}</button>
          <button type="button" class="hub-modal-confirm ${danger ? "is-danger" : "btn-confirm"}" data-modal-action="confirm">${this.escapeHtml(confirmLabel)}</button>
        </div>
      </div>
    `;

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop || (e.target.closest && e.target.closest('[data-modal-action="cancel"]'))) {
        this.closeModal();
        return;
      }
      if (e.target.closest && e.target.closest('[data-modal-action="confirm"]')) {
        this.closeModal();
        if (typeof onConfirm === "function") onConfirm();
      }
    });

    this._modalKeyHandler = (e) => {
      if (e.key === "Escape") this.closeModal();
    };
    window.addEventListener("keydown", this._modalKeyHandler);
    document.body.appendChild(backdrop);

    const cancelBtn = backdrop.querySelector('[data-modal-action="cancel"].sec');
    if (cancelBtn && typeof cancelBtn.focus === "function") cancelBtn.focus();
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

  // ================= MENU ONLINE ================= //
  normalizeOnlineMode(mode) {
    const valid = ["duplas", "impostor", "mimica", "pergunta"];
    return valid.includes(mode) ? mode : "impostor";
  },

  getOnlineModeMeta(mode) {
    const m = this.normalizeOnlineMode(mode);
    switch (m) {
      case "duplas":
        return {
          mode: "duplas",
          label: "👯 Duplas & Impostores",
          shortLabel: "👯 Duplas",
          minPlayers: 6,
          color: "var(--p)",
          rule: "👯 Duplas & Impostores Online (mín. 6 jogadores): formem pares com palavras iguais enquanto os impostores tentam disfarçar. Deem pistas para achar sua dupla e descobrir os infiltrados."
        };
      case "mimica":
        return {
          mode: "mimica",
          label: "🤫 Mímica Secreta",
          shortLabel: "🤫 Mímica",
          minPlayers: 3,
          color: "var(--g)",
          rule: "🤫 Mímica Secreta Online: ideal para videochamada ou na mesma sala. A maioria recebe uma palavra e o diferente recebe outra parecida — façam mímica na câmera/ao vivo (ou, se estiverem só por áudio, dê 1 pista curta sem falar a palavra) para achar o diferente."
        };
      case "pergunta":
        return {
          mode: "pergunta",
          label: "❓ Pergunta & Resposta",
          shortLabel: "❓ Pergunta",
          minPlayers: 3,
          color: "var(--o)",
          rule: "❓ Pergunta & Resposta Online: cada jogador responde em segredo no próprio celular, mas o infiltrado recebe outra pergunta. Depois a pergunta oficial e as respostas aparecem para o debate!"
        };
      case "impostor":
      default:
        return {
          mode: "impostor",
          label: "🕵️ Modo Impostor",
          shortLabel: "🕵️ Impostor",
          minPlayers: 3,
          color: "var(--b)",
          rule: "🕵️ Modo Impostor Online: todos recebem a mesma palavra, menos o impostor (que recebe só uma dica opcional). Deem pistas por voz ou chamada e votem no suspeito."
        };
    }
  },

  copyOnlinePin(btn) {
    const pin = String(HubOnline.roomPin || "");
    if (!pin) return;

    const showFeedback = () => {
      if (!btn) return;
      if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
      btn.textContent = "✓ PIN copiado!";
      btn.classList.add("copied");
      clearTimeout(this._copyPinTimer);
      this._copyPinTimer = setTimeout(() => {
        if (btn && btn.dataset && btn.dataset.origLabel) {
          btn.textContent = btn.dataset.origLabel;
          btn.classList.remove("copied");
        }
      }, 1800);
    };

    const fallbackCopy = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = pin;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-9999px";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, pin.length);
        const ok = document.execCommand && document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) showFeedback();
      } catch (e) {}
    };

    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(pin).then(showFeedback).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  },

  formatTimerLabel(sec) {
    const n = Number(sec) || 0;
    if (n <= 0) return "Sem tempo";
    if (n % 60 === 0) return `${n / 60}m`;
    return `${n}s`;
  },

  getOnlineTimerDuration() {
    if (typeof HubOnline !== "undefined" && typeof HubOnline.timerDuration === "number") {
      return HubOnline.timerDuration;
    }
    if (typeof HubOnlineTimer !== "undefined" && typeof HubOnlineTimer.durationSec === "number") {
      return HubOnlineTimer.durationSec;
    }
    return 120;
  },

  shareOnlineInvite(btn) {
    const pin = String(HubOnline.roomPin || "");
    if (!pin) return;
    const origin = (typeof window !== "undefined" && window.location && window.location.origin) ? window.location.origin : "";
    const pathname = (typeof window !== "undefined" && window.location && window.location.pathname) ? window.location.pathname : "";
    const inviteUrl = `${origin}${pathname}?pin=${encodeURIComponent(pin)}`;

    const showFeedback = () => {
      if (!btn) return;
      if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
      btn.textContent = "✓ Link copiado!";
      btn.classList.add("copied");
      clearTimeout(this._shareInviteTimer);
      this._shareInviteTimer = setTimeout(() => {
        if (btn && btn.dataset && btn.dataset.origLabel) {
          btn.textContent = btn.dataset.origLabel;
          btn.classList.remove("copied");
        }
      }, 1800);
    };

    const fallbackCopy = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = inviteUrl;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-9999px";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, inviteUrl.length);
        const ok = document.execCommand && document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) showFeedback();
      } catch (e) {}
    };

    const copyLink = () => {
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(inviteUrl).then(showFeedback).catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
    };

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      navigator.share({
        title: "Hub de Jogos - Sala Online",
        text: `Entre na minha sala online! PIN: ${pin}`,
        url: inviteUrl
      }).catch((err) => {
        if (!err || err.name !== "AbortError") copyLink();
      });
    } else {
      copyLink();
    }
  },

  mountOnlineRoundWidgets() {
    if (typeof HubOnlineTimer !== "undefined" && typeof HubOnlineTimer.mount === "function") {
      HubOnlineTimer.mount("online-timer-slot");
    }
    if (typeof HubOnlineVoting !== "undefined" && typeof HubOnlineVoting.mount === "function") {
      HubOnlineVoting.mount("online-voting-slot");
    }
    if (typeof HubOnlineChat !== "undefined" && typeof HubOnlineChat.mount === "function") {
      HubOnlineChat.mount("online-chat-slot");
    }
  },

  renderOnlineMenu() {
    this.elements.subText.textContent = "Crie uma sala ou entre com um código PIN";
    this.hideActionButtons();

    const html = `
      <div class="who" style="margin-bottom: 14px">Salas Virtuais Online</div>
      <div class="grid" style="grid-template-columns: 1fr; gap: 10px;">
        <button class="btn-confirm" data-action="go-online-criar">➕ Criar Nova Sala</button>
        <button class="sec" data-action="go-online-entrar">🔢 Entrar com PIN de 6 dígitos</button>
      </div>
      <details class="online-tutorial-box">
        <summary>
          <span>📖 Como funciona o Modo Online?</span>
          <span class="tutorial-chevron" aria-hidden="true">▾</span>
        </summary>
        <ol class="online-tutorial-steps">
          <li><b>1.</b> Anfitrião cria a sala e gera um <b>PIN de 6 dígitos</b>.</li>
          <li><b>2.</b> Amigos entram com o PIN, cada um no seu celular.</li>
          <li><b>3.</b> Cada pessoa vê sua carta secreta sem passar o aparelho.</li>
          <li><b>4.</b> Conversem pessoalmente ou por chamada e o anfitrião revela o resultado.</li>
        </ol>
      </details>
    `;

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
  },

  renderOnlineCriar() {
    this.elements.subText.textContent = "Digite seu nome para criar a sala";
    this.hideActionButtons();

    const html = `
      <div class="who" style="margin-bottom: 10px">Criar Sala</div>
      <input class="nm" id="online-host-name" maxlength="18" placeholder="Seu apelido no jogo" value="Anfitrião">
      <div style="margin-top: 14px;">
        <button class="btn-confirm" data-action="confirm-create-room">Criar Sala e Gerar PIN →</button>
      </div>
    `;

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
  },

  renderOnlineEntrar() {
    this.elements.subText.textContent = "Digite o PIN de 6 dígitos fornecido pelo anfitrião";
    this.hideActionButtons();
    const prefillPin = this.escapeHtml(this.pendingJoinPin || "");

    const html = `
      <div class="who" style="margin-bottom: 10px">Entrar em uma Sala</div>
      <div style="display: flex; flex-direction: column; gap: 8px;">
        <input class="nm pin-input" id="online-pin-input" type="tel" maxlength="6" placeholder="000000" value="${prefillPin}" style="font-size: 1.8rem; text-align: center; letter-spacing: 6px;">
        <input class="nm" id="online-player-name" maxlength="18" placeholder="Seu apelido">
        <button class="btn-confirm" data-action="confirm-join-room" style="margin-top: 6px;">Conectar à Sala →</button>
      </div>
    `;

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
  },

  renderOnlineLobby() {
    this.hideActionButtons();
    const isHost = HubOnline.isHost;
    const pin = HubOnline.roomPin;
    const players = HubOnline.players || [];
    const activeMode = this.normalizeOnlineMode(HubOnline.currentMode || this.modo);
    const meta = this.getOnlineModeMeta(activeMode);
    this.modo = activeMode;
    HubOnline.currentMode = activeMode;
    if (isHost && activeMode !== "pergunta") {
      this.tema = this.tema || HubOnline.currentTema || "Misto";
      HubOnline.currentTema = this.tema;
    }
    const currTimer = this.getOnlineTimerDuration();
    const timerLabel = this.formatTimerLabel(currTimer);

    this.elements.subText.textContent = isHost
      ? "Compartilhe o PIN com seus amigos para eles entrarem!"
      : "Aguardando o anfitrião iniciar a partida...";

    let html = `
      <div class="pin-display-box">
        <div class="pin-display-label">PIN DA SALA</div>
        <div class="pin-digits">${this.escapeHtml(pin)}</div>
        <div class="pin-actions-row">
          <button type="button" class="btn-copy-pin" data-action="online-copy-pin">📋 Copiar PIN</button>
          <button type="button" class="btn-share-invite" data-action="online-share-invite">🔗 Convidar</button>
        </div>
        <small class="pin-display-sub">Amigos entram digitando este código ou pelo link</small>
      </div>

      <div class="online-mode-banner" style="background: ${meta.color};">
        <div class="online-mode-banner-head">
          <span>MODO ATUAL</span>
          <span class="online-mode-min">mín. ${meta.minPlayers} jogadores</span>
        </div>
        <div class="online-mode-banner-title">${meta.label}</div>
      </div>

      <div class="online-mode-rule">${meta.rule}</div>

      <div class="who" style="margin: 10px 0 6px;">Jogadores Conectados (${players.length})</div>
      <div class="online-players-list">
    `;

    players.forEach(p => {
      const kickBtn = (isHost && !p.isHost)
        ? `<button type="button" class="btn-kick-player" data-action="online-kick-player" data-peer-id="${this.escapeHtml(p.id)}" data-player-name="${this.escapeHtml(p.name)}" aria-label="Remover jogador" title="Remover jogador">✕</button>`
        : "";
      html += `
        <div class="online-player-badge">
          <span>${p.isHost ? '👑' : '🎮'} <b>${this.escapeHtml(p.name)}</b></span>
          <span class="online-player-actions">
            <span class="online-status-dot"></span>
            ${kickBtn}
          </span>
        </div>
      `;
    });

    html += `</div>`;

    if (isHost) {
      const N = players.length;
      const minPlayers = meta.minPlayers;
      const canStart = N >= minPlayers;
      const themeBtnHtml = activeMode === "pergunta"
        ? ""
        : `<button type="button" class="sec online-theme-btn" data-action="online-host-choose-theme" style="margin-top: 0;">🎨 Tema: ${this.escapeHtml(this.tema || "Misto")} (Trocar)</button>`;

      let configHtml = `<div class="online-host-config">`;

      if (activeMode === "duplas") {
        const defaultImp = (N % 2 === 0) ? 2 : 1;
        let currImp = this.numImpostoresCustom;
        if (currImp == null || (currImp % 2) !== (N % 2) || currImp < defaultImp || currImp > N - 4) {
          currImp = defaultImp;
        }
        const canMinus = N >= 6 && (currImp - 2) >= defaultImp;
        const canPlus = N >= 6 && (currImp + 2) <= N - 4;
        configHtml += `
          <div class="opt">
            <span>🕵️ Impostores</span>
            <div class="seg online-imp-stepper">
              <button type="button" data-action="online-set-imp" data-val="${currImp - 2}" ${!canMinus ? 'disabled' : ''} aria-label="Diminuir impostores">−</button>
              <span class="online-imp-val">${currImp}</span>
              <button type="button" data-action="online-set-imp" data-val="${currImp + 2}" ${!canPlus ? 'disabled' : ''} aria-label="Aumentar impostores">+</button>
            </div>
          </div>
        `;
      } else {
        const maxImp = Math.max(1, Math.ceil(N / 2) - 1);
        const currImp = Math.min(this.numImpostoresOutros, maxImp);
        const impLabel = activeMode === "mimica" ? "🎭 Diferentes" : (activeMode === "pergunta" ? "❓ Infiltrados" : "🕵️ Impostores");
        configHtml += `
          <div class="opt">
            <span>${impLabel}</span>
            <div class="seg">
              ${[1, 2, 3].map(n => `
                <button type="button" class="${n === currImp ? 'on' : ''}" data-action="online-set-imp" data-val="${n}" ${n > maxImp ? 'disabled' : ''}>${n}</button>
              `).join("")}
            </div>
          </div>
        `;
      }

      if (activeMode === "impostor" || activeMode === "duplas") {
        configHtml += `
          <div class="opt">
            <span>💡 Dica do impostor</span>
            <div class="seg">
              <button type="button" class="${this.usaDica ? 'on' : ''}" data-action="online-toggle-dica" data-val="1">Com</button>
              <button type="button" class="${!this.usaDica ? 'on' : ''}" data-action="online-toggle-dica" data-val="0">Sem</button>
            </div>
          </div>
        `;
        if (this.usaDica) {
          configHtml += `
            <div class="opt">
              <span>📝 Estilo da dica</span>
              <div class="seg">
                <button type="button" class="${this.hintType === 'word' ? 'on' : ''}" data-action="online-set-hint-type" data-val="word">Palavra</button>
                <button type="button" class="${this.hintType === 'phrase' ? 'on' : ''}" data-action="online-set-hint-type" data-val="phrase">Frase</button>
              </div>
            </div>
          `;
        }
      }

      configHtml += `
        <div class="opt">
          <span>⏱️ Tempo</span>
          <div class="seg">
            ${[{ v: 0, l: "Sem" }, { v: 60, l: "1m" }, { v: 120, l: "2m" }, { v: 180, l: "3m" }].map(opt => `
              <button type="button" class="${currTimer === opt.v ? 'on' : ''}" data-action="online-set-timer" data-val="${opt.v}">${opt.l}</button>
            `).join("")}
          </div>
        </div>
      `;

      configHtml += `</div>`;

      html += `
        <div class="grid" style="grid-template-columns: 1fr; gap: 8px; margin-top: 12px;">
          <button type="button" class="sec" data-action="online-change-mode" style="margin-top: 0;">⚙️ Trocar Modo: ${meta.label}</button>
          ${themeBtnHtml}
          ${configHtml}
          <button type="button" class="btn-confirm btn-online-start" data-action="online-start-game" ${!canStart ? 'disabled' : ''}>${canStart ? '▶️ Começar Jogo!' : `Mínimo de ${minPlayers} jogadores`}</button>
        </div>
      `;
    } else {
      const guestTema = activeMode === "pergunta" ? "Perguntas" : (HubOnline.currentTema || this.tema || "Misto");
      html += `
        <div class="online-guest-meta">
          <span>🎨 Tema: <b>${this.escapeHtml(guestTema)}</b></span>
          <span class="online-meta-sep" aria-hidden="true">|</span>
          <span>⏱️ <b>${this.escapeHtml(timerLabel)}</b></span>
        </div>
        <p class="online-guest-wait">Aguardando o anfitrião iniciar a rodada.</p>
      `;
    }

    html += `<div id="online-chat-slot"></div>`;

    this.elements.card.innerHTML = html;
    this.elements.card.style.background = "";
    if (typeof HubOnlineChat !== "undefined" && typeof HubOnlineChat.mount === "function") {
      HubOnlineChat.mount("online-chat-slot");
    }
  },

  // Celular do Jogador no Modo Online (Client)
  renderOnlineJogoClient() {
    this.hideActionButtons();
    const card = this.elements.card;
    const cardWord = HubOnline.myCard;
    const hint = HubOnline.myHint;
    const isImp = cardWord === "IMPOSTOR";
    const activeMode = this.normalizeOnlineMode(HubOnline.currentMode || (HubOnline.isPerguntaMode ? "pergunta" : this.modo));
    const modeMeta = this.getOnlineModeMeta(activeMode);
    const temaSafe = this.escapeHtml(HubOnline.currentTema || "Geral");
    const startsSafe = this.escapeHtml(HubOnline.startsPlayer || "Anfitrião");
    const playerSafe = this.escapeHtml(HubOnline.playerName || "Jogador");
    const players = HubOnline.players || [];
    const totalPlayers = players.length;
    const seenMap = HubOnline.seenMap || {};
    const seenCount = Object.keys(seenMap).filter(k => seenMap[k]).length;
    const answersMap = HubOnline.playerAnswers || {};
    const answeredCount = players.filter(p => answersMap[p.name] && String(answersMap[p.name]).trim() !== "").length;

    const metaStripHtml = `
      <div class="online-round-meta">
        <span class="online-meta-pill">${modeMeta.shortLabel}</span>
        <span class="online-meta-sep" aria-hidden="true">|</span>
        <span>Tema: <b>${temaSafe}</b></span>
      </div>
      <div class="online-starter-badge">
        🎯 Quem começa: <b>${startsSafe}</b>
      </div>
      <div id="online-timer-slot"></div>
      <div class="online-status-strip">
        <span id="online-seen-status" class="online-status-pill">👁️ ${seenCount}/${totalPlayers} viram a carta</span>
        ${HubOnline.isPerguntaMode ? `<span id="online-answers-progress" class="online-status-pill">✍️ ${answeredCount}/${totalPlayers} responderam</span>` : ""}
      </div>
    `;

    this.elements.subText.textContent = `${modeMeta.shortLabel} | Tema: ${HubOnline.currentTema || "Geral"}`;

    if (HubOnline.gameState === "revealed") {
      this.mostrarTabelaRevelacaoOnline();
      return;
    }

    // Modo Pergunta & Resposta Online
    if (HubOnline.isPerguntaMode) {
      if (HubOnline.gameState === "question_revealed") {
        const officialQ = this.escapeHtml(HubOnline.officialQuestion || HubOnline.perguntaReal);
        card.style.background = "";
        let html = `
          <div class="who-badge" style="background: var(--o); color: #fff;">📢 Pergunta Oficial da Rodada</div>
          ${metaStripHtml}
          <div class="pergunta-box oficial-highlight">
            "${officialQ}"
          </div>

          <div style="margin: 12px 0 6px; text-align: left;">
            <div style="font-size: 0.84rem; font-weight: 800; color: var(--mut); text-transform: uppercase; margin-bottom: 6px;">
              📝 Respostas dos Jogadores:
            </div>
            <div class="pergunta-respostas-list">
              ${players.map(p => {
                const resp = (answersMap[p.name]) ? this.escapeHtml(answersMap[p.name]) : '<i style="color:var(--mut); font-weight:normal;">(não digitou)</i>';
                return `
                  <div class="pergunta-resposta-item">
                    <span class="resp-autor">👤 <b>${this.escapeHtml(p.name)}</b>:</span>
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
              Quem respondeu algo esquisito ou oposto? <b>Debatam e acusem o suspeito!</b>
            </p>
          </div>
        `;
        if (HubOnline.isHost) {
          html += `
            <button class="btn-confirm" data-action="online-host-reveal" style="margin-top: 12px; width: 100%; background: var(--bad); color: #fff;">
              🎭 Revelar quem era o Impostor para Todos
            </button>
          `;
        } else {
          html += `
            <p style="margin-top: 12px; font-weight: 700; color: var(--mut); font-size: 0.9rem;">Aguardando o anfitrião revelar o impostor...</p>
          `;
        }
        html += `<div id="online-voting-slot"></div><div id="online-chat-slot"></div>`;
        card.innerHTML = html;
        this.mountOnlineRoundWidgets();
        return;
      }

      let html = "";
      card.style.background = "";
      if (!this.visivel) {
        html = `
          <div class="who-badge" style="background: var(--o); color: #fff;">❓ Sala Online</div>
          ${metaStripHtml}
          <div class="who" style="margin: 8px 0 12px;">${playerSafe}</div>
          <p style="margin: 8px 0 14px;">Toque no botão abaixo para ver sua pergunta secreta.</p>
          <button class="btn-confirm" data-action="online-toggle-word">👁️ Ver Minha Pergunta</button>
        `;
      } else {
        const myResp = HubOnline.mySubmittedAnswer ? this.escapeHtml(HubOnline.mySubmittedAnswer) : "";
        html = `
          <div class="who-badge" style="background: var(--o); color: #fff;">❓ Sua Pergunta Secreta</div>
          ${metaStripHtml}
          <div class="who" style="margin: 6px 0 10px;">${playerSafe}</div>
          <div class="pergunta-box">${this.escapeHtml(cardWord)}</div>

          <div class="pergunta-input-wrap">
            <label for="input-online-resposta" class="pergunta-input-label">
              ✍️ Digite sua resposta secreta:
            </label>
            <div class="pergunta-input-row">
              <input type="text" id="input-online-resposta" class="pergunta-input-field"
                     placeholder="Digite aqui sua resposta..."
                     value="${myResp}"
                     maxlength="80" autocomplete="off" />
              <button class="btn-confirm" data-action="online-submit-answer" style="padding: 10px 14px; white-space: nowrap;">
                ${HubOnline.mySubmittedAnswer ? 'Atualizar' : 'Salvar'}
              </button>
            </div>
            ${HubOnline.mySubmittedAnswer ? '<p style="color: #27ae60; font-size: 0.8rem; font-weight: 700; margin: 4px 0 0;">✓ Resposta salva em segredo!</p>' : '<small class="pergunta-input-sub">🔒 Sua resposta fica registrada para a rodada.</small>'}
          </div>

          <div class="pergunta-dica dismissible-notice">
            <span>🧠 <b>Pense bem e digite sua resposta.</b> Todas as respostas serão exibidas no momento do debate!</span>
            <button type="button" class="btn-dismiss-notice" data-action="dismiss-notice" aria-label="Fechar aviso" title="Fechar aviso">✕</button>
          </div>
          <button class="sec" data-action="online-toggle-word" style="margin-top: 10px;">🙈 Esconder Pergunta</button>
        `;
      }

      if (HubOnline.isHost) {
        html += `
          <div style="margin-top: 14px; border-top: 2px dashed var(--ink); padding-top: 10px;">
            <p style="font-size: 0.85rem; color: var(--mut); margin-bottom: 8px;">Começa comentando: <b>${startsSafe}</b></p>
            <button class="btn-confirm" data-action="online-pergunta-mostrar-oficial">
              📢 Mostrar Pergunta Oficial
            </button>
          </div>
        `;
      }
      html += `<div id="online-voting-slot"></div><div id="online-chat-slot"></div>`;
      card.innerHTML = html;
      this.mountOnlineRoundWidgets();
      return;
    }

    const mimicaTipHtml = activeMode === "mimica"
      ? `<div class="online-mode-tip">🤫 Faça mímica na câmera ou pessoalmente (em áudio, dê 1 pista curta). Alguém recebeu uma palavra diferente!</div>`
      : "";

    let html = "";
    if (!this.visivel) {
      card.style.background = "";
      html = `
        <div class="who-badge">Sua Carta Online</div>
        ${metaStripHtml}
        <div class="who" style="margin: 8px 0 12px;">${playerSafe}</div>
        <p style="margin: 8px 0 14px;">Toque no botão abaixo para ver sua palavra secreta.</p>
        ${mimicaTipHtml}
        <button class="btn-confirm" data-action="online-toggle-word">👁️ Ver Minha Palavra</button>
      `;
    } else {
      card.style.background = isImp ? "#FFD1DC" : "";
      let hintHtml = "";
      if (isImp && hint) {
        hintHtml = `<div class="impostor-hint-badge">💡 Dica secreta: <b>${this.escapeHtml(hint)}</b></div>`;
      }

      html = `
        <div class="who-badge">Sua Carta Online</div>
        ${metaStripHtml}
        <div class="word ${isImp ? 'imp' : ''}">${this.escapeHtml(cardWord)}</div>
        ${hintHtml}
        ${mimicaTipHtml}
        <button class="sec" data-action="online-toggle-word" style="margin-top: 14px;">🙈 Esconder Palavra</button>
      `;
    }

    if (HubOnline.isHost) {
      html += `
        <div style="margin-top: 14px; border-top: 2px dashed var(--ink); padding-top: 10px;">
          <button class="btn-confirm" data-action="online-host-reveal">📢 Revelar Resultado para Todos</button>
        </div>
      `;
    }
    html += `<div id="online-voting-slot"></div><div id="online-chat-slot"></div>`;
    card.innerHTML = html;
    this.mountOnlineRoundWidgets();
  },

  mostrarTabelaRevelacaoOnline() {
    const card = this.elements.card;
    card.style.background = "";

    const t = HubOnline.tableResults;
    if (!t) return;

    const activeMode = this.normalizeOnlineMode(HubOnline.currentMode || (HubOnline.isPerguntaMode ? "pergunta" : this.modo));
    const modeMeta = this.getOnlineModeMeta(activeMode);
    const temaSafe = this.escapeHtml(HubOnline.currentTema || "Geral");
    const metaStripHtml = `
      <div class="online-round-meta">
        <span class="online-meta-pill">${modeMeta.shortLabel}</span>
        <span class="online-meta-sep" aria-hidden="true">|</span>
        <span>Tema: <b>${temaSafe}</b></span>
      </div>
    `;

    if (HubOnline.isPerguntaMode) {
      const imps = t.filter(r => r.isImp).map(r => this.escapeHtml(r.name));
      const qReal = this.escapeHtml(HubOnline.officialQuestion || HubOnline.perguntaReal || (this.perguntaAtual && this.perguntaAtual.pergunta) || "");
      const qImp = this.escapeHtml(HubOnline.perguntaImpostor || (this.perguntaAtual && this.perguntaAtual.impostor) || "(Pergunta Invertida do Infiltrado)");

      let html = `
        <div class="who success-title" style="margin-bottom: 6px;">🎭 Revelação Final!</div>
        ${metaStripHtml}
        <div class="impostor-badge-reveal">
          🕵️ O Impostor era: <b>${imps.length ? imps.join(' e ') : 'Infiltrado'}</b>
        </div>
        <div style="margin: 10px 0; text-align: left; background: #fff; padding: 12px; border-radius: 10px; border: 2px solid var(--ink); box-shadow: 3px 3px 0 var(--ink);">
          <div style="color: var(--bad); font-size: 0.8rem; font-weight: 800; text-transform: uppercase;">Pergunta que o Infiltrado respondeu:</div>
          <div style="font-weight: 700; font-size: 1.05rem; margin: 4px 0 12px; color: var(--ink);">"${qImp}"</div>
          <div style="color: #27ae60; font-size: 0.8rem; font-weight: 800; text-transform: uppercase;">Pergunta que a Maioria respondeu:</div>
          <div style="font-weight: 700; font-size: 1.05rem; margin-top: 4px; color: var(--ink);">"${qReal}"</div>
        </div>

        <div style="margin: 12px 0 8px; text-align: left;">
          <div style="font-size: 0.84rem; font-weight: 800; color: var(--mut); text-transform: uppercase; margin-bottom: 6px;">
            📝 Respostas Dadas:
          </div>
          <div class="pergunta-respostas-list">
            ${t.map(row => {
              const isImp = row.isImp;
              const resp = (HubOnline.playerAnswers && HubOnline.playerAnswers[row.name]) ? this.escapeHtml(HubOnline.playerAnswers[row.name]) : '<i style="color:var(--mut); font-weight:normal;">(não digitou)</i>';
              return `
                <div class="pergunta-resposta-item ${isImp ? 'is-impostor' : ''}">
                  <span class="resp-autor">${isImp ? '🕵️' : '👤'} <b>${this.escapeHtml(row.name)}</b> ${isImp ? '<b style="color:var(--bad)">(Infiltrado)</b>' : ''}:</span>
                  <span class="resp-balao ${isImp ? 'balao-impostor' : ''}">"${resp}"</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;

      if (HubOnline.isHost) {
        html += `
          <div class="grid" style="grid-template-columns: 1fr; gap: 8px; margin-top: 10px;">
            <button type="button" class="btn-confirm btn-online-start" data-action="online-play-again">
              🎲 Jogar Novamente (Mesmo Tema)
            </button>
            <button type="button" class="sec" data-action="online-host-back-lobby" style="margin-top: 0;">
              🔄 Voltar ao Lobby para Nova Rodada
            </button>
          </div>
        `;
      } else {
        html += `<p style="margin-top: 10px; font-weight: 700;">Aguardando anfitrião iniciar próxima rodada...</p>`;
      }

      card.innerHTML = html;
      return;
    }

    let html = `
      <div class="who" style="margin-bottom: 6px">Partida Encerrada!</div>
      ${metaStripHtml}
      <div class="online-reveal-table-wrap">
        <table>
          <tr><th>Jogador</th><th>Carta</th></tr>
    `;

    t.forEach(row => {
      const isHighlight = !!(
        row.isImp ||
        row.isDif ||
        row.card === "IMPOSTOR" ||
        String(row.card).includes("(Diferente)")
      );
      html += `
        <tr class="${isHighlight ? 'imp' : ''}">
          <td>${this.escapeHtml(row.name)}</td>
          <td><b>${this.escapeHtml(row.card)}</b></td>
        </tr>
      `;
    });

    html += `</table></div>`;

    const hintRows = t.filter(row => row.hint);
    if (hintRows.length) {
      html += `<div class="dicas-resultado">💡 Dica${hintRows.length > 1 ? 's' : ''} do impostor: ${hintRows.map(r => `<b>${this.escapeHtml(r.name)}</b>: ${this.escapeHtml(r.hint)}`).join(' | ')}</div>`;
    }

    if (HubOnline.isHost) {
      html += `
        <div class="grid" style="grid-template-columns: 1fr; gap: 8px; margin-top: 10px;">
          <button type="button" class="btn-confirm btn-online-start" data-action="online-play-again">
            🎲 Jogar Novamente (Mesmo Tema)
          </button>
          <button type="button" class="sec" data-action="online-host-back-lobby" style="margin-top: 0;">
            🔄 Voltar ao Lobby para Nova Rodada
          </button>
        </div>
      `;
    } else {
      html += `<p style="margin-top: 10px; font-weight: 700;">Aguardando anfitrião iniciar próxima rodada...</p>`;
    }

    card.innerHTML = html;
  },

  onOnlineAnswersUpdate(answers) {
    if (this.currentScreen !== "online_jogo_client") return;
    if (typeof HubOnline !== "undefined" && HubOnline.gameState === "playing") {
      const el = typeof document !== "undefined" ? document.getElementById("online-answers-progress") : null;
      if (el) {
        const players = HubOnline.players || [];
        const map = answers || HubOnline.playerAnswers || {};
        const count = players.filter(p => map[p.name] && String(map[p.name]).trim() !== "").length;
        el.textContent = `✍️ ${count}/${players.length} responderam`;
      }
      return;
    }
    this.renderOnlineJogoClient();
  },

  onOnlineSeenUpdate(seenCount, totalPlayers) {
    const el = typeof document !== "undefined" ? document.getElementById("online-seen-status") : null;
    if (!el) return;
    const total = typeof totalPlayers === "number"
      ? totalPlayers
      : (typeof HubOnline !== "undefined" ? (HubOnline.players || []).length : 0);
    const seen = typeof seenCount === "number" ? seenCount : 0;
    el.textContent = `👁️ ${seen}/${total} viram a carta`;
  },

  onOnlineSettingsUpdated(settings) {
    if (!settings) return;
    if (typeof settings.tema === "string" && settings.tema) {
      this.tema = settings.tema;
    }
    if (typeof settings.usaDica === "boolean") {
      this.usaDica = settings.usaDica;
    }
    if (settings.hintType === "word" || settings.hintType === "phrase") {
      this.hintType = settings.hintType;
    }
    if (typeof settings.timerDuration === "number" && typeof HubOnlineTimer !== "undefined") {
      HubOnlineTimer.durationSec = settings.timerDuration;
    }
    if (this.currentScreen === "online_lobby") {
      this.renderOnlineLobby();
    }
  },

  // Callbacks disparados pelo HubOnline
  onOnlinePlayersUpdated(players) {
    if (this.currentScreen === "online_lobby") {
      this.renderOnlineLobby();
    }
  },

  onOnlineModeUpdated(mode) {
    const valid = ["duplas", "impostor", "mimica", "pergunta"];
    if (!valid.includes(mode)) return;
    this.modo = mode;
    HubOnline.currentMode = mode;
    if (this.currentScreen === "online_lobby") {
      this.renderOnlineLobby();
    }
  },

  onOnlineGameStarted(data) {
    this.visivel = false;
    if (typeof HubOnlineVoting !== "undefined" && typeof HubOnlineVoting.reset === "function") {
      HubOnlineVoting.reset();
    }
    this.showScreen("online_jogo_client");
  },

  onOnlineGameRevealed(data) {
    if (typeof HubOnlineTimer !== "undefined" && typeof HubOnlineTimer.stop === "function") {
      HubOnlineTimer.stop();
    }
    HubOnline.tableResults = data.table;
    this.renderOnlineJogoClient();
  },

  onOnlineShowOfficialQuestion(question) {
    this.renderOnlineJogoClient();
  },

  onOnlineBackToLobby() {
    if (typeof HubOnlineTimer !== "undefined" && typeof HubOnlineTimer.stop === "function") {
      HubOnlineTimer.stop();
    }
    if (typeof HubOnlineVoting !== "undefined" && typeof HubOnlineVoting.reset === "function") {
      HubOnlineVoting.reset();
    }
    this.showScreen("online_lobby");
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
            <button class="${this.hintType === 'word' ? 'on' : ''}" data-action="set-hint-type" data-val="word" title="Apenas 1 palavra sutil e difícil">Palavra</button>
            <button class="${this.hintType === 'phrase' ? 'on' : ''}" data-action="set-hint-type" data-val="phrase" title="Uma frase curta e enigmática">Frase</button>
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
      html += `
        <div class="theme-btn-wrapper">
          <button class="tema" data-action="select-tema" data-tema="${t}" style="border-left: 8px solid ${themeObj.color};">
            <span class="theme-icon">${themeObj.icon || "🎯"}</span>
            <span class="theme-name">${t}</span>
            <small style="font-size: 0.72rem; opacity: 0.7; font-weight: 700;">${count} palavras</small>
          </button>
          <button class="btn-filter-shortcut" data-action="open-theme-filter" data-theme="${t}" title="Filtrar categorias de ${t}">⚙️ Filtro</button>
        </div>
      `;
    });

    const totalThemes = Object.keys(THEME_DATABASE).length;
    const activeMistoThemes = GameFilters.getActiveMistoThemesCount();
    const mistoSubtitle = activeMistoThemes === totalThemes
      ? "Todos os temas ativos"
      : `${activeMistoThemes} de ${totalThemes} temas`;

    html += `
      <div class="theme-btn-wrapper">
        <button class="tema" data-action="select-tema" data-tema="Misto" style="border-left: 8px solid var(--ink); background: var(--ink); color: #fff;">
          <span class="theme-icon">🎲</span>
          <span class="theme-name">Misto</span>
          <small style="font-size: 0.72rem; opacity: 0.85; font-weight: 700;">${mistoSubtitle}</small>
        </button>
        <button class="btn-filter-shortcut" data-action="open-misto-filter" title="Escolher quais temas entram no Misto">⚙️ Filtro</button>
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
    const totalWords = GameFilters.getActiveWordsCount("Misto");

    let chipsHtml = "";
    themes.forEach(tName => {
      const themeObj = THEME_DATABASE[tName];
      const isActive = GameFilters.isMistoThemeActive(tName);
      const activeWords = GameFilters.getActiveWordsCount(tName);

      chipsHtml += `
        <label class="filter-chip ${isActive ? 'active' : ''}">
          <input type="checkbox" data-misto-theme="${tName}" ${isActive ? 'checked' : ''}>
          <span class="chip-badge">${themeObj.icon || "🎯"}</span>
          <div class="chip-info">
            <b>${tName}</b>
            <small>${activeWords} palavras ativas</small>
          </div>
        </label>
      `;
    });

    const html = `
      <div class="who" style="margin-bottom: 6px">🎲 Filtro: Misto</div>
      <p style="margin-bottom: 10px; font-size: 0.9rem;">Marque os temas que entram no sorteio e desmarque os que ficam de fora:</p>

      <div class="grid" style="grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px;">
        <button class="sec" data-action="misto-filter-all">✓ Marcar Todos</button>
        <button class="sec" data-action="misto-filter-clear">✕ Limpar</button>
      </div>

      <div class="filter-options-box">
        ${chipsHtml}
      </div>

      <div class="filter-count-badge" id="misto-filter-count-badge">
        ${activeThemesCount > 0 && totalWords > 0
          ? `🎲 <b>${activeThemesCount}</b> tema${activeThemesCount === 1 ? '' : 's'} | <b>${totalWords}</b> palavras ativas`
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
    const totalWords = GameFilters.getActiveWordsCount("Misto");

    const inputs = card.querySelectorAll('input[data-misto-theme]');
    inputs.forEach(inp => {
      const tName = inp.getAttribute("data-misto-theme");
      const active = GameFilters.isMistoThemeActive(tName);
      inp.checked = active;
      const chip = inp.closest(".filter-chip");
      if (chip) chip.classList.toggle("active", active);
    });

    const badge = card.querySelector("#misto-filter-count-badge");
    if (badge) {
      badge.innerHTML = activeThemesCount > 0 && totalWords > 0
        ? `🎲 <b>${activeThemesCount}</b> tema${activeThemesCount === 1 ? '' : 's'} | <b>${totalWords}</b> palavras ativas`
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
    const filterMode = hasBooks ? GameFilters.getThemeFilterMode(tema) : "passages";
    this.elements.subText.textContent = hasBooks
      ? (filterMode === "books" ? `Escolha os livros de ${tema}` : `Escolha as passagens de ${tema}`)
      : `Personalize as categorias de ${tema}`;
    this.hideActionButtons();

    const totalActive = GameFilters.getActiveWordsCount(tema);

    let modeSwitchHtml = "";
    let testamentRowHtml = "";
    let chipsHtml = "";

    const buildSubChip = (subKey) => {
      const sub = (themeObj.subcategories || {})[subKey];
      const isActive = GameFilters.isSubActive(tema, subKey);
      const subItemsCount = themeObj.items.filter(it => it.sub === subKey).length;
      return `
        <label class="filter-chip ${isActive ? 'active' : ''}">
          <input type="checkbox" data-filter-theme="${tema}" data-filter-sub="${subKey}" ${isActive ? 'checked' : ''}>
          <span class="chip-badge">${sub.icon || "🎯"}</span>
          <div class="chip-info">
            <b>${sub.label} <small>(${subItemsCount})</small></b>
            <small>${sub.desc}</small>
          </div>
        </label>
      `;
    };

    const buildBookChip = (bookKey) => {
      const book = (themeObj.books || {})[bookKey];
      const isActive = GameFilters.isBookActive(tema, bookKey);
      const bookItemsCount = themeObj.items.filter(it => it.book === bookKey).length;
      return `
        <label class="filter-chip ${isActive ? 'active' : ''}">
          <input type="checkbox" data-filter-book-theme="${tema}" data-filter-book="${bookKey}" ${isActive ? 'checked' : ''}>
          <span class="chip-badge">${book.icon || "📕"}</span>
          <div class="chip-info">
            <b>${book.label} <small>(${bookItemsCount})</small></b>
            <small>${book.desc}</small>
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
    } else {
      const subcategories = themeObj.subcategories || {};
      chipsHtml = Object.keys(subcategories).map(buildSubChip).join("");
    }

    const subtitle = hasBooks
      ? (filterMode === "books"
          ? "Marque os livros bíblicos ou alterne Velho/Novo Testamento:"
          : "Marque as passagens ou alterne Velho/Novo Testamento:")
      : "Escolha quais grupos você deseja no sorteio:";

    const html = `
      <div class="who" style="margin-bottom: 6px">${themeObj.icon || "🎯"} Filtro: ${tema}</div>
      <p style="margin-bottom: 10px; font-size: 0.9rem;">${subtitle}</p>
      ${modeSwitchHtml}
      ${testamentRowHtml}

      <div class="grid" style="grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px;">
        <button class="sec" data-action="filter-all-theme">✓ Marcar Todas</button>
        <button class="sec" data-action="filter-clear-theme">✕ Limpar</button>
      </div>

      <div class="filter-options-box">
        ${chipsHtml}
      </div>

      <div class="filter-count-badge" id="filter-count-badge">
        ${totalActive > 0 ? `🎯 <b>${totalActive}</b> palavras ativas no sorteio` : `⚠️ Selecione ao menos 1 categoria para jogar`}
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
    const totalActive = GameFilters.getActiveWordsCount(tema);

    const subInputs = card.querySelectorAll('input[data-filter-theme][data-filter-sub]');
    subInputs.forEach(inp => {
      const subKey = inp.getAttribute("data-filter-sub");
      const active = GameFilters.isSubActive(tema, subKey);
      inp.checked = active;
      const chip = inp.closest(".filter-chip");
      if (chip) chip.classList.toggle("active", active);
    });

    const bookInputs = card.querySelectorAll('input[data-filter-book-theme][data-filter-book]');
    bookInputs.forEach(inp => {
      const bookKey = inp.getAttribute("data-filter-book");
      const active = GameFilters.isBookActive(tema, bookKey);
      inp.checked = active;
      const chip = inp.closest(".filter-chip");
      if (chip) chip.classList.toggle("active", active);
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
        ? `🎯 <b>${totalActive}</b> palavras ativas no sorteio`
        : `⚠️ Selecione ao menos 1 categoria para jogar`;
    }

    const playBtn = card.querySelector('[data-action="filter-play-theme"]');
    if (playBtn) {
      playBtn.disabled = totalActive === 0;
    }
  },

  // ================= SORTEIO ================= //
  iniciarPartida(temaEscolhido) {
    this.tema = temaEscolhido;
    this.lastInterruptedRound = null;
    this.sessionRestoredBanner = false;

    if (this.gameEnvironment === "online") {
      this.iniciarPartidaOnline();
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
      return parEscolhido;
    }

    const fallbackPool = this.getPoolSeguro(tema, 2);
    const picks = this.shuffle(fallbackPool).slice(0, 2);
    return `${picks[0]}|${picks[1]}`;
  },

  sortearPadrao() {
    const players = this.getPlayers();
    const N = players.length;
    const nimp = (this.modo === "impostor") ? this.getOtherImpCount() : this.getDuplasImpCount();
    const npar = (this.modo === "impostor") ? 1 : (N - nimp) / 2;
    const pool = this.getPoolSeguro(this.tema, npar);

    let livres = pool.filter(w => this.usados.indexOf(w) < 0);
    if (livres.length < npar) {
      this.usados = [];
      livres = pool.slice();
    }

    const sorteadas = this.shuffle(livres).slice(0, npar);
    this.usados = this.usados.concat(this.modo === "impostor" ? [sorteadas[0]] : sorteadas);

    let candidatos = players.filter(p => p !== this.ultInicia);
    if (!candidatos.length) candidatos = players.slice();
    this.inicia = candidatos[this.randomInt(candidatos.length)];
    this.ultInicia = this.inicia;

    let arr = [];
    if (this.modo === "impostor") {
      for (let q = 0; q < N - nimp; q++) arr.push(sorteadas[0]);
    } else {
      sorteadas.forEach(w => arr.push(w, w));
    }
    for (let q2 = 0; q2 < nimp; q2++) arr.push("IMPOSTOR");

    let shuffled = this.shuffle(arr);
    for (let attempt = 0; attempt < 30; attempt++) {
      let repetido = false;
      shuffled.forEach((c, idx) => {
        if (c === "IMPOSTOR" && this.ultImp.indexOf(players[idx]) >= 0) {
          repetido = true;
        }
      });
      if (!repetido) break;
      shuffled = this.shuffle(arr);
    }

    this.cartas = shuffled;
    this.ultImp = [];
    this.cartas.forEach((c, idx) => {
      if (c === "IMPOSTOR") this.ultImp.push(players[idx]);
    });

    // Dicas dos impostores: CADA IMPOSTOR RECEBE UMA DICA DIFERENTE E INDIVIDUAL!
    this.dicasI = [];
    const usedHintsThisRound = [];
    let impIndex = 0;
    const sortWords = this.shuffle(sorteadas.slice());
    this.cartas.forEach((c, idx) => {
      if (c === "IMPOSTOR") {
        const wordKey = (this.modo === "impostor") ? sorteadas[0] : sortWords[impIndex % sortWords.length];
        const uniqueHint = getHintForWord(wordKey, this.hintType, impIndex, usedHintsThisRound);
        this.dicasI[idx] = uniqueHint;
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

    let arr = [];
    for (let q = 0; q < N - nI; q++) arr.push(ab[0]);
    for (let q2 = 0; q2 < nI; q2++) arr.push(ab[1]);

    let tries = 0;
    let ixs = [];
    do {
      this.cartas = this.shuffle(arr.slice());
      ixs = [];
      this.cartas.forEach((c, k) => {
        if (c === ab[1]) ixs.push(k);
      });
      tries++;
    } while (tries < 30 && ixs.some(k => this.ultImp.indexOf(players[k]) >= 0));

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
    this.perguntaAtual = escolhida;
    this.perguntaEtapa = "cartas";

    let cand = players.filter(x => x !== this.ultInicia);
    if (!cand.length) cand = players.slice();
    this.inicia = cand[this.randomInt(cand.length)];
    this.ultInicia = this.inicia;

    let indices = [];
    for (let i = 0; i < N; i++) indices.push(i);
    let shuffledIndices = this.shuffle(indices);
    for (let attempt = 0; attempt < 20; attempt++) {
      const imps = shuffledIndices.slice(0, nI).map(k => players[k]);
      if (!imps.some(p => this.ultImp.indexOf(p) >= 0)) break;
      shuffledIndices = this.shuffle(indices);
    }
    const impIndices = shuffledIndices.slice(0, nI);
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

  escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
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
      this.perguntaAtual = escolhida;

      let cand = players.map(p => p.name);
      const starts = cand[this.randomInt(cand.length)];

      let indices = [];
      for (let i = 0; i < N; i++) indices.push(i);
      let shuffledIndices = this.shuffle(indices);
      const impIndices = shuffledIndices.slice(0, nimp);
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

      let arr = [];
      for (let q = 0; q < N - nI; q++) arr.push(ab[0]);
      for (let q2 = 0; q2 < nI; q2++) arr.push(ab[1]);

      const shuffledCards = this.shuffle(arr);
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
      this.usados = [];
      livres = pool.slice();
    }

    const sorteadas = this.shuffle(livres).slice(0, npar);
    this.usados = this.usados.concat(this.modo === "impostor" ? [sorteadas[0]] : sorteadas);

    let cand = players.map(p => p.name);
    const starts = cand[this.randomInt(cand.length)];

    let arr = [];
    if (this.modo === "impostor") {
      for (let q = 0; q < N - nimp; q++) arr.push(sorteadas[0]);
    } else {
      sorteadas.forEach(w => arr.push(w, w));
    }
    for (let q2 = 0; q2 < nimp; q2++) arr.push("IMPOSTOR");

    let shuffledCards = this.shuffle(arr);
    const assignedMap = {};
    const tableResults = [];

    let impIndexOnline = 0;
    const usedHintsOnline = [];
    const sortWords = this.shuffle(sorteadas.slice());
    players.forEach((p, idx) => {
      const card = shuffledCards[idx];
      let hint = null;
      if (card === "IMPOSTOR" && this.usaDica) {
        const wordKey = (this.modo === "impostor") ? sorteadas[0] : sortWords[impIndexOnline % sortWords.length];
        hint = getHintForWord(wordKey, this.hintType, impIndexOnline, usedHintsOnline);
        usedHintsOnline.push(hint);
        impIndexOnline++;
      }
      assignedMap[p.id] = { card: card, hint: hint };
      tableResults.push({
        name: p.name,
        card: card,
        hint: hint,
        isImp: card === "IMPOSTOR"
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
        <div class="word starter-word">${this.inicia}</div>
      `;

      proxBtn.style.display = "none";
      mainBtn.style.display = "none";
      againBtn.style.display = "block";
      trocarBtn.style.display = "block";
      revelarBtn.style.display = "block";
      return;
    }

    mainBtn.style.display = "block";
    proxBtn.style.display = "block";
    proxBtn.disabled = !this.visto;
    proxBtn.style.opacity = this.visto ? "1" : "0.4";

    const jogadorNome = players[this.indiceAtual];

    if (!this.visivel) {
      card.style.background = "";
      card.innerHTML = `
        <div class="who">${jogadorNome}</div>
        <p style="margin: 8px 0 0">
          ${this.visto ? 'Pronto! Agora passe para a próxima pessoa.' : 'Só você deve olhar a tela'}
        </p>
      `;
      mainBtn.textContent = `Ver palavra de ${jogadorNome}`;
    } else {
      const isImp = this.cartas[this.indiceAtual] === "IMPOSTOR";
      if (isImp) {
        card.style.background = "#FFD1DC";
      } else {
        card.style.background = "";
      }

      let extraDicaHtml = "";
      if (isImp && this.usaDica) {
        const hintText = this.dicasI[this.indiceAtual];
        extraDicaHtml = `
          <div class="impostor-hint-badge">
            Dica: <b>${hintText}</b>
          </div>
        `;
      }

      card.innerHTML = `
        <div class="who" style="margin-bottom: 10px">${jogadorNome}</div>
        <div class="word ${isImp ? 'imp' : ''}">${this.cartas[this.indiceAtual]}</div>
        ${extraDicaHtml}
      `;
      mainBtn.textContent = "Esconder palavra";
    }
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
          🕵️ O Impostor era: <b>${this.ultImp.join(' e ')}</b>
        </div>
        <div style="margin: 10px 0; text-align: left; background: #fff; padding: 12px; border-radius: 10px; border: 2px solid var(--ink); box-shadow: 3px 3px 0 var(--ink);">
          <div style="color: var(--bad); font-size: 0.8rem; font-weight: 800; text-transform: uppercase;">Pergunta que o Infiltrado respondeu:</div>
          <div style="font-weight: 700; font-size: 1.05rem; margin: 4px 0 12px; color: var(--ink);">"${this.perguntaAtual.impostor}"</div>
          <div style="color: #27ae60; font-size: 0.8rem; font-weight: 800; text-transform: uppercase;">Pergunta que a Maioria respondeu:</div>
          <div style="font-weight: 700; font-size: 1.05rem; margin-top: 4px; color: var(--ink);">"${this.perguntaAtual.pergunta}"</div>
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
                  <span class="resp-autor">${isImp ? '🕵️' : '👤'} <b>${p}</b> ${isImp ? '<b style="color:var(--bad)">(Infiltrado)</b>' : ''}:</span>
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
            <td>${this.mmDif.map(k => this.jogadoresMimica[k]).join(' e ')}</td>
            <td>${this.mmPal[1]}</td>
            <td>${this.mmPal[0]}</td>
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
      if (this.usaDica) {
        dicasTxt = `<div class="dicas-resultado">Dica${ids.length > 1 ? 's' : ''}: ` +
          ids.map(k => `${this.jogadoresImpostor[k]}: ${this.dicasI[k]}`).join(' | ') +
          `</div>`;
      }

      card.innerHTML = `
        <table>
          <tr><th>Impostor${ids.length > 1 ? 'es' : ''}</th><th>Palavra</th></tr>
          <tr class="imp">
            <td>${ids.map(k => this.jogadoresImpostor[k]).join(' e ')}</td>
            <td>${palavra}</td>
          </tr>
        </table>
        ${dicasTxt}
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
        dd.push(`${pNome}: ${this.dicasI[k]}`);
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
    Object.keys(grupos).forEach(w => {
      html += `<tr><td>${n}</td><td>${grupos[w].join(' e ')}</td><td>${w}</td></tr>`;
      n++;
    });

    html += `
      <tr class="imp">
        <td>⚠️</td>
        <td>${imp.join(' e ')}</td>
        <td>IMPOSTOR${imp.length > 1 ? 'ES' : ''}</td>
      </tr>
      </table>
    `;

    if (this.usaDica && dd.length) {
      html += `<div class="dicas-resultado">Dica${dd.length > 1 ? 's' : ''} do impostor: ${dd.join(' | ')}</div>`;
    }

    card.innerHTML = html;
  },

  // ================= EVENT HANDLERS GLOBAIS ================= //
  bindGlobalEvents() {
    if (this.elements.voltarBtn) {
      this.elements.voltarBtn.addEventListener("click", () => this.goBack());
    }

    if (this.elements.homeLogoBtn) {
      this.elements.homeLogoBtn.addEventListener("click", () => this.goHome());
    }

    this.elements.mainBtn.addEventListener("click", () => {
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
      this.mostrarTabelaRevelacao();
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

    this.bindPlayerDragEvents();
  }
};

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

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startHubGame);
} else {
  startHubGame();
}
