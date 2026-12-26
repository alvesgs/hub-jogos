/**
 * HUB DE JOGOS - CHAT RÁPIDO E REAÇÕES ONLINE
 * Atualiza somente #online-chat-slot (e seus filhos) in-place,
 * sem nunca recriar #card.innerHTML.
 */

const HubOnlineChat = {
  messages: [],
  isOpen: false,
  unread: 0,
  maxMessages: 60,
  maxLength: 140,
  containerId: "online-chat-slot",
  quickChips: [
    "👀 Suspeito!",
    "🤔 Quem começa?",
    "😂 Boa!",
    "⏳ Calma!",
    "🗳️ Bora votar!"
  ],

  escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  _getEl(id) {
    if (typeof document === "undefined" || typeof document.getElementById !== "function") {
      return null;
    }
    return document.getElementById(id);
  },

  _getMyClientId() {
    if (typeof HubOnline !== "undefined" && typeof HubOnline.getClientId === "function") {
      try {
        return HubOnline.getClientId() || "";
      } catch (e) {
        return "";
      }
    }
    return "";
  },

  _formatTime(ts) {
    const num = Number(ts);
    if (!Number.isFinite(num) || num <= 0) return "";
    const d = new Date(num);
    if (Number.isNaN(d.getTime())) return "";
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  },

  _renderMessageHtml(msg) {
    const kind = msg.kind === "system" ? "system" : "user";
    const text = this.escapeHtml(msg.text);
    const timeStr = this._formatTime(msg.ts);

    if (kind === "system") {
      const timeHtml = timeStr ? ` <span class="chat-msg-time">| ${this.escapeHtml(timeStr)}</span>` : "";
      return `<div class="chat-msg chat-msg-sys" data-msg-id="${this.escapeHtml(msg.id || "")}">${text}${timeHtml}</div>`;
    }

    const myId = this._getMyClientId();
    const isMine = !!(myId && msg.clientId && msg.clientId === myId);
    const senderLabel = isMine ? "Você" : (msg.sender || "Jogador");
    const meta = timeStr
      ? `${this.escapeHtml(senderLabel)} | ${this.escapeHtml(timeStr)}`
      : this.escapeHtml(senderLabel);

    return (
      `<div class="chat-msg${isMine ? " chat-msg-me" : ""}" data-msg-id="${this.escapeHtml(msg.id || "")}">` +
      `<div class="chat-msg-meta">${meta}</div>` +
      `<div class="chat-msg-text">${text}</div>` +
      `</div>`
    );
  },

  _renderMessagesInPlace() {
    const listEl = this._getEl("online-chat-messages");
    if (!listEl) return;

    if (!this.messages.length) {
      listEl.innerHTML = `<div class="chat-msg chat-msg-sys">Nenhuma mensagem ainda | Use uma reação rápida!</div>`;
      return;
    }

    listEl.innerHTML = this.messages.map((m) => this._renderMessageHtml(m)).join("");
    this._scrollToBottom(listEl);
  },

  _scrollToBottom(listEl) {
    const el = listEl || this._getEl("online-chat-messages");
    if (!el) return;
    try {
      if (typeof el.scrollTo === "function") {
        el.scrollTo({ top: el.scrollHeight || 0, behavior: "smooth" });
      } else {
        el.scrollTop = el.scrollHeight || 0;
      }
    } catch (e) {
      el.scrollTop = el.scrollHeight || 0;
    }
  },

  _updateUnreadBadge() {
    const badge = this._getEl("online-chat-unread");
    if (!badge) return;

    if (this.unread > 0) {
      badge.textContent = this.unread > 99 ? "99+" : String(this.unread);
      badge.hidden = false;
      if (badge.classList && typeof badge.classList.remove === "function") {
        badge.classList.remove("hidden");
      }
      if (badge.style) badge.style.display = "";
    } else {
      badge.textContent = "";
      badge.hidden = true;
      if (badge.classList && typeof badge.classList.add === "function") {
        badge.classList.add("hidden");
      }
      if (badge.style) badge.style.display = "none";
    }
  },

  _updatePanelState() {
    const panel = this._getEl("online-chat-panel");
    if (panel && panel.classList) {
      panel.classList.toggle("open", this.isOpen);
    }
    if (panel && typeof panel.setAttribute === "function") {
      panel.setAttribute("aria-hidden", this.isOpen ? "false" : "true");
    }

    const slot = this._getEl(this.containerId);
    const toggleBtn = slot && typeof slot.querySelector === "function"
      ? slot.querySelector(".online-chat-toggle")
      : null;
    if (toggleBtn && typeof toggleBtn.setAttribute === "function") {
      toggleBtn.setAttribute("aria-expanded", this.isOpen ? "true" : "false");
    }
    if (toggleBtn && toggleBtn.classList) {
      toggleBtn.classList.toggle("open", this.isOpen);
    }
  },

  reset() {
    this.messages = [];
    this.unread = 0;
    this.isOpen = false;
    this._updatePanelState();
    this._updateUnreadBadge();
    this._renderMessagesInPlace();
  },

  mount(containerId = "online-chat-slot") {
    this.containerId = containerId || "online-chat-slot";
    const slot = this._getEl(this.containerId);
    if (!slot) return;

    const chipsHtml = this.quickChips
      .map((chip) => {
        const escaped = this.escapeHtml(chip);
        return `<button type="button" class="chat-quick-chip" data-chat-chip="${escaped}">${escaped}</button>`;
      })
      .join("");

    const badgeHiddenAttr = this.unread > 0 ? "" : " hidden";
    const badgeDisplayStyle = this.unread > 0 ? "" : ' style="display:none"';
    const badgeText = this.unread > 0 ? (this.unread > 99 ? "99+" : String(this.unread)) : "";

    slot.innerHTML =
      `<div class="online-chat-wrap">` +
      `<button type="button" class="online-chat-toggle${this.isOpen ? " open" : ""}" data-chat-toggle="1" aria-expanded="${this.isOpen ? "true" : "false"}" aria-controls="online-chat-panel">` +
      `<span>💬 Chat da Sala</span>` +
      `<span id="online-chat-unread" class="online-chat-unread${this.unread > 0 ? "" : " hidden"}"${badgeHiddenAttr}${badgeDisplayStyle}>${badgeText}</span>` +
      `</button>` +
      `<div id="online-chat-panel" class="online-chat-panel${this.isOpen ? " open" : ""}" aria-hidden="${this.isOpen ? "false" : "true"}">` +
      `<div id="online-chat-messages" class="online-chat-messages" role="log" aria-live="polite"></div>` +
      `<div class="chat-quick-chips">${chipsHtml}</div>` +
      `<form class="chat-input-row" data-chat-form="1" novalidate>` +
      `<input id="online-chat-input" type="text" maxlength="${this.maxLength}" placeholder="Mensagem rápida..." autocomplete="off">` +
      `<button type="submit" class="btn-chat-send">Enviar</button>` +
      `</form>` +
      `</div>` +
      `</div>`;

    this.bindEvents(slot);
    this._renderMessagesInPlace();
    this._updateUnreadBadge();
    this._updatePanelState();
  },

  bindEvents(slot) {
    if (!slot || slot._hubChatBound || typeof slot.addEventListener !== "function") {
      return;
    }
    if (slot.dataset && slot.dataset.chatBound === "1") {
      slot._hubChatBound = true;
      return;
    }

    slot._hubChatBound = true;
    if (slot.dataset) {
      slot.dataset.chatBound = "1";
    }

    slot.addEventListener("click", (event) => {
      const target = event && event.target;
      if (!target || typeof target.closest !== "function") return;

      const toggleBtn = target.closest("[data-chat-toggle]");
      if (toggleBtn) {
        if (typeof event.preventDefault === "function") event.preventDefault();
        this.toggle();
        return;
      }

      const chipBtn = target.closest("[data-chat-chip]");
      if (chipBtn) {
        if (typeof event.preventDefault === "function") event.preventDefault();
        const chipText = chipBtn.getAttribute
          ? chipBtn.getAttribute("data-chat-chip")
          : (chipBtn.dataset && chipBtn.dataset.chatChip) || chipBtn.textContent;
        this.send(chipText, "user");
      }
    });

    slot.addEventListener("submit", (event) => {
      const target = event && event.target;
      if (!target) return;
      const isChatForm = typeof target.closest === "function"
        ? !!target.closest("[data-chat-form]")
        : true;
      if (!isChatForm) return;

      if (typeof event.preventDefault === "function") event.preventDefault();
      const input = this._getEl("online-chat-input");
      if (!input) return;
      this.send(input.value, "user");
    });
  },

  onMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    const rawText = String(msg.text == null ? "" : msg.text).trim().slice(0, this.maxLength);
    if (!rawText) return;

    const msgId = msg.id != null ? String(msg.id) : "";
    if (msgId && this.messages.some((existing) => existing && String(existing.id) === msgId)) {
      return;
    }

    const kind = msg.kind === "system" ? "system" : "user";
    const normalized = {
      id: msgId || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sender: String(msg.sender == null ? "Jogador" : msg.sender).trim().slice(0, 24) || "Jogador",
      clientId: msg.clientId != null ? String(msg.clientId) : "",
      text: rawText,
      ts: Number.isFinite(Number(msg.ts)) && Number(msg.ts) > 0 ? Number(msg.ts) : Date.now(),
      kind
    };

    this.messages.push(normalized);
    if (this.messages.length > this.maxMessages) {
      this.messages = this.messages.slice(-this.maxMessages);
    }

    const myId = this._getMyClientId();
    const isMine = !!(myId && normalized.clientId && normalized.clientId === myId);
    if (!this.isOpen && kind !== "system" && !isMine) {
      this.unread += 1;
    }

    this._renderMessagesInPlace();
    this._updateUnreadBadge();
  },

  send(text, kind = "user") {
    const clean = String(text == null ? "" : text).trim().slice(0, this.maxLength);
    if (!clean) return;

    const normalizedKind = kind === "system" ? "system" : "user";
    if (typeof HubOnline !== "undefined" && typeof HubOnline.sendChatMessage === "function") {
      HubOnline.sendChatMessage(clean, normalizedKind);
    }

    const input = this._getEl("online-chat-input");
    if (input) {
      input.value = "";
    }
  },

  toggle() {
    this.isOpen = !this.isOpen;
    if (this.isOpen) {
      this.unread = 0;
    }

    this._updatePanelState();
    this._updateUnreadBadge();

    if (this.isOpen) {
      this._scrollToBottom();
      if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
        try {
          if (window.matchMedia("(pointer: fine)").matches) {
            const input = this._getEl("online-chat-input");
            if (input && typeof input.focus === "function") {
              input.focus();
            }
          }
        } catch (e) {}
      }
    }
  }
};

if (typeof window !== "undefined") {
  window.HubOnlineChat = HubOnlineChat;
}
