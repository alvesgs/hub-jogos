/**
 * HUB DE JOGOS - TOUR GUIADO INTERATIVO
 * Guia o usuário pelas telas reais do aplicativo com recorte de destaque (cutout spotlight)
 * posicionado via getBoundingClientRect() — sem alterar o layout dos elementos reais.
 */

const HubTour = {
  active: false,
  stepIndex: 0,
  _prevState: null,
  _keyHandler: null,
  _repositionHandler: null,
  _currentTarget: null,

  getPreferredFilterTheme() {
    if (typeof THEME_DATABASE !== "undefined" && THEME_DATABASE["Personagens Bíblicos"]) {
      return "Personagens Bíblicos";
    }
    return "Super-herói";
  },

  getSteps() {
    const filterTheme = this.getPreferredFilterTheme();
    return [
      {
        title: "Offline ou Online",
        text: "Escolha jogar passando o mesmo celular (Offline) ou em salas virtuais com PIN de 6 dígitos (Online).",
        prepare() {
          HubGame.gameEnvironment = "offline";
          HubGame.showScreen("inicio", true);
        },
        targetSelector: '#card .grid'
      },
      {
        title: "Escolha o modo",
        text: "Selecione entre Duplas, Impostor, Mímica Secreta ou Pergunta & Resposta.",
        prepare() {
          HubGame.gameEnvironment = "offline";
          if (typeof HubGame.renderModoOffline === "function") {
            HubGame.currentScreen = "modo_offline";
            HubGame.updateVoltarButtonVisibility();
            HubGame.renderModoOffline();
          }
        },
        targetSelector: '#card .grid'
      },
      {
        title: "Jogadores e dicas",
        text: "Adicione os nomes, defina quantos impostores entram e escolha dica por 1 palavra ou frase.",
        prepare() {
          HubGame.modo = "impostor";
          HubGame.showScreen("jogadores", true);
        },
        targetSelector: '#card .opt'
      },
      {
        title: "Temas e Filtro",
        text: "Toque em um tema para começar direto ou clique em ⚙️ Filtro para escolher grupos específicos.",
        prepare() {
          HubGame.showScreen("temas", true);
        },
        targetSelector: `[data-action="open-theme-filter"][data-theme="${filterTheme}"], .btn-filter-shortcut`
      },
      {
        title: "Personalize os grupos",
        text: "Marque só as categorias ou eventos que quiser no sorteio e toque em \"Jogar com Filtro\".",
        prepare() {
          HubGame.filtroTemaAtual = filterTheme;
          HubGame.showScreen("filtro_tema", true);
        },
        targetSelector: '.filter-options-box'
      },
      {
        title: "Volte ao início rápido",
        text: "Toque em \"🎭 Hub de Jogos\" no topo ou em \"← Voltar\" quando quiser trocar de modo. Bom jogo!",
        prepare() {
          // Mantém a tela atual para mostrar o atalho no topo
        },
        targetSelector: '#btn-home-logo, h1'
      }
    ];
  },

  start() {
    if (typeof HubGame === "undefined" || typeof document === "undefined") return;
    if (this.active) this.stop();

    this._prevState = {
      modo: HubGame.modo,
      filtroTemaAtual: HubGame.filtroTemaAtual,
      hadSession: (() => {
        try { return Boolean(localStorage.getItem("hub_session_state_v1")); } catch (e) { return false; }
      })()
    };

    this.active = true;
    this.stepIndex = 0;
    this.createOverlay();

    this._keyHandler = (e) => {
      if (!this.active) return;
      if (e.key === "Escape") {
        this.stop();
      } else if (e.key === "ArrowRight") {
        this.next();
      } else if (e.key === "ArrowLeft") {
        this.prev();
      }
    };
    document.addEventListener("keydown", this._keyHandler);

    this._repositionHandler = () => {
      if (this.active) this.positionSpotlight();
    };
    window.addEventListener("resize", this._repositionHandler);
    window.addEventListener("scroll", this._repositionHandler, true);

    this.renderStep();
  },

  createOverlay() {
    this.removeOverlay();

    // Camada bloqueadora invisível para impedir cliques acidentais fora do tour
    const blocker = document.createElement("div");
    blocker.id = "hub-tour-backdrop";
    blocker.className = "tour-click-blocker";
    document.body.appendChild(blocker);

    // Anel de recorte (cutout spotlight): escurece o redor e deixa o elemento 100% nítido sem mexer no layout
    const ring = document.createElement("div");
    ring.id = "hub-tour-ring";
    ring.className = "tour-spotlight-ring";
    ring.setAttribute("aria-hidden", "true");
    document.body.appendChild(ring);

    const popover = document.createElement("div");
    popover.id = "hub-tour-popover";
    popover.className = "tour-popover";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-live", "polite");
    popover.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tour-action]");
      if (!btn) return;
      const act = btn.getAttribute("data-tour-action");
      if (act === "close") this.stop();
      else if (act === "prev") this.prev();
      else if (act === "next") this.next();
    });
    document.body.appendChild(popover);
  },

  removeOverlay() {
    this._currentTarget = null;
    ["hub-tour-backdrop", "hub-tour-ring", "hub-tour-popover"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
  },

  positionSpotlight() {
    const ring = document.getElementById("hub-tour-ring");
    const popover = document.getElementById("hub-tour-popover");
    const target = this._currentTarget;
    if (!ring) return;

    if (!target || typeof target.getBoundingClientRect !== "function") {
      ring.style.display = "none";
      return;
    }

    const rect = target.getBoundingClientRect();
    const pad = 6;
    ring.style.display = "block";
    ring.style.left = `${Math.max(4, rect.left - pad)}px`;
    ring.style.top = `${Math.max(4, rect.top - pad)}px`;
    ring.style.width = `${rect.width + pad * 2}px`;
    ring.style.height = `${rect.height + pad * 2}px`;

    // Posiciona o popover no topo se o alvo estiver na metade inferior da tela
    if (popover && typeof window !== "undefined") {
      const centerY = rect.top + rect.height / 2;
      popover.classList.toggle("tour-popover-top", centerY > window.innerHeight * 0.52);
    }
  },

  renderStep() {
    const steps = this.getSteps();
    const step = steps[this.stepIndex];
    if (!step) {
      this.stop();
      return;
    }

    if (typeof step.prepare === "function") {
      step.prepare();
    }

    const target = step.targetSelector ? document.querySelector(step.targetSelector) : null;
    this._currentTarget = target;

    if (target && typeof target.scrollIntoView === "function") {
      try {
        target.scrollIntoView({ behavior: "instant", block: "center" });
      } catch (e) {
        try { target.scrollIntoView(); } catch (e2) {}
      }
    }

    const popover = document.getElementById("hub-tour-popover");
    if (!popover) return;

    const isFirst = this.stepIndex === 0;
    const isLast = this.stepIndex === steps.length - 1;

    popover.innerHTML = `
      <div class="tour-popover-head">
        <span class="tour-step-pill">${this.stepIndex + 1} de ${steps.length}</span>
        <button type="button" class="tour-close-btn" data-tour-action="close" aria-label="Fechar tour" title="Fechar tour">✕</button>
      </div>
      <div class="tour-popover-title">${step.title}</div>
      <p class="tour-popover-text">${step.text}</p>
      <div class="tour-popover-actions">
        ${!isFirst ? '<button type="button" class="sec tour-nav-btn" data-tour-action="prev">← Anterior</button>' : '<span></span>'}
        <button type="button" class="btn-confirm tour-nav-btn" data-tour-action="next">${isLast ? 'Começar!' : 'Próximo →'}</button>
      </div>
    `;

    this.positionSpotlight();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => this.positionSpotlight());
    }
  },

  next() {
    const steps = this.getSteps();
    if (this.stepIndex + 1 >= steps.length) {
      this.stop();
    } else {
      this.stepIndex++;
      this.renderStep();
    }
  },

  prev() {
    if (this.stepIndex > 0) {
      this.stepIndex--;
      this.renderStep();
    }
  },

  stop() {
    if (!this.active) return;
    this.active = false;
    this.removeOverlay();

    if (this._keyHandler) {
      document.removeEventListener("keydown", this._keyHandler);
      this._keyHandler = null;
    }
    if (this._repositionHandler) {
      window.removeEventListener("resize", this._repositionHandler);
      window.removeEventListener("scroll", this._repositionHandler, true);
      this._repositionHandler = null;
    }

    if (this._prevState) {
      HubGame.modo = this._prevState.modo;
      HubGame.filtroTemaAtual = this._prevState.filtroTemaAtual;
      if (!this._prevState.hadSession && typeof HubGame.clearSessionState === "function") {
        HubGame.clearSessionState();
      }
      this._prevState = null;
    }

    HubGame.historyStack = [];
    HubGame.showScreen("inicio", true);
  }
};
