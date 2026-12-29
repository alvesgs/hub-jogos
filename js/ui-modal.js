/**
 * HUB DE JOGOS - MODAIS INTERNOS ACESSÍVEIS & SANITIZAÇÃO HTML
 * Extraído de js/game.js para modularização limpa.
 */

const HubModal = {
  _modalKeyHandler: null,
  _modalPrevFocus: null,

  escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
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
    if (this._modalPrevFocus && typeof this._modalPrevFocus.focus === "function") {
      try { this._modalPrevFocus.focus(); } catch (e) {}
    }
    this._modalPrevFocus = null;
  },

  _bindModalTrap(backdrop) {
    this._modalKeyHandler = (e) => {
      if (e.key === "Escape") {
        this.closeModal();
        return;
      }
      if (e.key === "Tab" && typeof backdrop.querySelectorAll === "function") {
        const focusables = Array.from(backdrop.querySelectorAll("button:not([disabled]), [href], input:not([disabled])"));
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", this._modalKeyHandler);
  },

  showAlert(message, options = {}) {
    const title = options.title || "Aviso";
    const okLabel = options.okLabel || "Entendi";

    if (typeof document === "undefined" || typeof document.createElement !== "function" || !document.body) {
      return;
    }

    this._modalPrevFocus = document.activeElement || null;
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

    this._bindModalTrap(backdrop);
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

    this._modalPrevFocus = document.activeElement || null;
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

    this._bindModalTrap(backdrop);
    document.body.appendChild(backdrop);

    const cancelBtn = backdrop.querySelector('[data-modal-action="cancel"].sec');
    if (cancelBtn && typeof cancelBtn.focus === "function") cancelBtn.focus();
  }
};

if (typeof window !== "undefined") {
  window.HubModal = HubModal;
}
