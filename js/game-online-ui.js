/**
 * HUB DE JOGOS - INTERFACE E CALLBACKS DO MODO ONLINE
 * Extraído de js/game.js (inclui QR Code instantâneo SVG no lobby).
 */

const HubOnlineUiMixin = {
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

  getOnlineInviteUrl() {
    const pin = String(HubOnline.roomPin || "");
    if (!pin) return "";
    const origin = (typeof window !== "undefined" && window.location && window.location.origin) ? window.location.origin : "";
    const pathname = (typeof window !== "undefined" && window.location && window.location.pathname) ? window.location.pathname : "";
    return `${origin}${pathname}?pin=${encodeURIComponent(pin)}`;
  },

  shareOnlineInvite(btn) {
    const pin = String(HubOnline.roomPin || "");
    if (!pin) return;
    const inviteUrl = this.getOnlineInviteUrl();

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

    const inviteUrl = this.getOnlineInviteUrl();
    const qrOpen = Boolean(this.onlineQrOpen && inviteUrl && typeof HubQR !== "undefined");
    const qrSvg = qrOpen ? HubQR.toSvg(inviteUrl, { size: 184, fg: "#15112b", bg: "#ffffff" }) : "";

    let html = `
      <div class="pin-display-box">
        <div class="pin-display-label">PIN DA SALA</div>
        <div class="pin-digits">${this.escapeHtml(pin)}</div>
        <div class="pin-actions-row pin-actions-row--three">
          <button type="button" class="btn-copy-pin" data-action="online-copy-pin">📋 Copiar</button>
          <button type="button" class="btn-share-invite" data-action="online-share-invite">🔗 Convidar</button>
          <button type="button" class="btn-qr-pin ${qrOpen ? 'is-open' : ''}" data-action="online-toggle-qr" aria-expanded="${qrOpen ? 'true' : 'false'}">📱 QR Code</button>
        </div>
        ${qrOpen ? `
          <div class="pin-qr-panel" role="region" aria-label="QR Code para entrar na sala">
            <div class="pin-qr-frame">${qrSvg}</div>
            <small class="pin-qr-caption">Aponte a câmera para entrar direto na sala</small>
          </div>
        ` : ''}
        <small class="pin-display-sub">Amigos entram digitando este código, pelo link ou QR Code</small>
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
            <div class="opt">
              <span>🎚️ Grau da dica</span>
              <div class="seg">
                <button type="button" class="${this.hintLevel === 'dificil' ? 'on' : ''}" data-action="online-set-hint-level" data-val="dificil">Difícil</button>
                <button type="button" class="${this.hintLevel === 'medio' ? 'on' : ''}" data-action="online-set-hint-level" data-val="medio">Médio</button>
                <button type="button" class="${this.hintLevel === 'facil' ? 'on' : ''}" data-action="online-set-hint-level" data-val="facil">Fácil</button>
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
      const myImpRow = hintRows.find(r => r.isImp && r.name === HubOnline.playerName);
      if (myImpRow && typeof this.buildHintRatingCardHtml === "function") {
        const fallbackSecret = (t.find(r => !r.isImp && r.card && r.card !== "IMPOSTOR") || {}).card || "";
        html += this.buildHintRatingCardHtml({
          playerName: myImpRow.name,
          theme: myImpRow.theme || HubOnline.currentTema || "Geral",
          sub: myImpRow.sub || null,
          word: myImpRow.secretWord || fallbackSecret,
          hint: myImpRow.hint,
          hintType: myImpRow.hintType || this.hintType || "word",
          hintLevel: myImpRow.hintLevel || this.hintLevel || "medio",
          gameMode: activeMode === "duplas" ? "duplas" : "impostor",
          environment: "online",
          roundUid: myImpRow.roundUid || `on-${HubOnline.roomPin || "0"}-${Date.now().toString(36)}`
        });
      }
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
  }
};

if (typeof window !== "undefined") {
  window.HubOnlineUiMixin = HubOnlineUiMixin;
}
