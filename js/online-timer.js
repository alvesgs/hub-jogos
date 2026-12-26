/**
 * HUB DE JOGOS - TEMPORIZADOR SINCRONIZADO ONLINE
 * Atualiza #online-timer-bar in-place dentro de #online-timer-slot
 * sem nunca recriar #card.innerHTML.
 */

const HubOnlineTimer = {
  durationSec: 120, // 0 = Sem tempo | 60 = 1 min | 120 = 2 min | 180 = 3 min
  endsAt: null,     // timestamp ms
  remainingSec: 0,
  running: false,
  _interval: null,
  _expired: false,
  _containerId: "online-timer-slot",

  _isHost() {
    return typeof HubOnline !== "undefined" && !!HubOnline.isHost;
  },

  _canControl() {
    if (typeof HubOnline === "undefined") return true;
    if (HubOnline.isOnline === true && HubOnline.isHost === false) return false;
    return true;
  },

  _computeRemaining() {
    if (!this.endsAt) return Math.max(0, Math.round(Number(this.remainingSec) || 0));
    return Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000));
  },

  _clearInterval() {
    if (this._interval !== null && this._interval !== undefined) {
      if (typeof clearInterval === "function") {
        clearInterval(this._interval);
      }
      this._interval = null;
    }
  },

  _startInterval() {
    this._clearInterval();
    if (typeof setInterval !== "function") return;
    this._interval = setInterval(() => {
      this._tick();
    }, 1000);
    if (this._interval && typeof this._interval.unref === "function") {
      this._interval.unref();
    }
  },

  _tick() {
    if (!this.running || !this.endsAt) {
      this._clearInterval();
      return;
    }
    const rem = this._computeRemaining();
    this.remainingSec = rem;
    if (rem <= 0) {
      this._clearInterval();
      this.running = false;
      this.endsAt = null;
      this.remainingSec = 0;
      this._expired = true;
    }
    this.renderBar();
  },

  _broadcast(payload) {
    if (typeof HubOnline !== "undefined" && typeof HubOnline.broadcastTimerSync === "function") {
      HubOnline.broadcastTimerSync(payload);
    }
  },

  _buildPayload() {
    return {
      endsAt: this.endsAt,
      durationSec: this.durationSec,
      running: this.running,
      remainingSec: this.remainingSec
    };
  },

  format(sec) {
    const safe = Math.max(0, Math.floor(Number(sec) || 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  },

  start(durationSec) {
    if (!this._canControl()) return;
    const raw = durationSec === undefined ? this.durationSec : Number(durationSec);
    const dur = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;

    this._clearInterval();
    this._expired = false;

    if (dur <= 0) {
      this.durationSec = 0;
      this.endsAt = null;
      this.remainingSec = 0;
      this.running = false;
      this.renderBar();
      this._broadcast({
        endsAt: null,
        durationSec: 0,
        running: false,
        remainingSec: 0
      });
      return;
    }

    this.durationSec = dur;
    this.remainingSec = dur;
    this.endsAt = Date.now() + dur * 1000;
    this.running = true;
    this._startInterval();
    this.renderBar();
    this._broadcast(this._buildPayload());
  },

  pause() {
    if (!this._canControl() || !this.running) return;
    const rem = this._computeRemaining();
    this._clearInterval();
    this.remainingSec = rem;
    this.running = false;
    this.endsAt = null;
    this._expired = rem <= 0 && this.durationSec > 0;
    this.renderBar();
    this._broadcast(this._buildPayload());
  },

  resume() {
    if (!this._canControl() || this.running) return;
    const rem = Math.max(0, Math.round(Number(this.remainingSec) || 0));
    if (rem <= 0) return;
    this._clearInterval();
    this.remainingSec = rem;
    this.endsAt = Date.now() + rem * 1000;
    this.running = true;
    this._expired = false;
    this._startInterval();
    this.renderBar();
    this._broadcast(this._buildPayload());
  },

  addSeconds(extra = 30) {
    if (!this._canControl()) return;
    const delta = Math.round(Number(extra));
    if (!Number.isFinite(delta) || delta === 0) return;

    if (this.running && this.endsAt) {
      const base = Math.max(this.endsAt, Date.now());
      this.endsAt = base + delta * 1000;
      const rem = this._computeRemaining();
      this.remainingSec = rem;
      if (rem <= 0) {
        this._clearInterval();
        this.running = false;
        this.endsAt = null;
        this.remainingSec = 0;
        this._expired = this.durationSec > 0;
      } else {
        this.durationSec = Math.max(this.durationSec, rem);
        this._expired = false;
        if (!this._interval) this._startInterval();
      }
    } else {
      const baseRem = Math.max(0, Math.round(Number(this.remainingSec) || 0));
      const nextRem = Math.max(0, baseRem + delta);
      this.remainingSec = nextRem;
      if (nextRem > 0) {
        this.durationSec = Math.max(this.durationSec, nextRem);
        if (this._expired) {
          this._expired = false;
          this.endsAt = Date.now() + nextRem * 1000;
          this.running = true;
          this._startInterval();
        }
      }
    }

    this.renderBar();
    this._broadcast(this._buildPayload());
  },

  stop() {
    this._clearInterval();
    this.running = false;
    this.endsAt = null;
    this.remainingSec = 0;
    this._expired = false;
    this.renderBar();
  },

  onSync(payload) {
    if (!payload || typeof payload !== "object") return;
    const wasActive = this.running || this._expired || this.remainingSec > 0;
    const prevDuration = this.durationSec;

    this._clearInterval();

    if (payload.durationSec !== undefined && payload.durationSec !== null) {
      const parsedDur = Number(payload.durationSec);
      this.durationSec = Number.isFinite(parsedDur) ? Math.max(0, Math.round(parsedDur)) : 0;
    }

    const running = Boolean(payload.running);
    const parsedEnds = payload.endsAt !== null && payload.endsAt !== undefined ? Number(payload.endsAt) : NaN;
    const endsAt = Number.isFinite(parsedEnds) && parsedEnds > 0 ? parsedEnds : null;
    const parsedRem = Number(payload.remainingSec);
    const remInput = Number.isFinite(parsedRem) ? Math.max(0, Math.round(parsedRem)) : 0;

    if (this.durationSec <= 0 && !running && remInput <= 0 && !endsAt) {
      this.running = false;
      this.endsAt = null;
      this.remainingSec = 0;
      this._expired = false;
    } else if (running && endsAt) {
      const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      if (rem > 0) {
        this.running = true;
        this.endsAt = endsAt;
        this.remainingSec = rem;
        this._expired = false;
        this._startInterval();
      } else {
        this.running = false;
        this.endsAt = null;
        this.remainingSec = 0;
        this._expired = true;
      }
    } else if (running && !endsAt && remInput > 0) {
      this.running = true;
      this.endsAt = Date.now() + remInput * 1000;
      this.remainingSec = remInput;
      this._expired = false;
      this._startInterval();
    } else if (!running && remInput > 0) {
      this.running = false;
      this.endsAt = null;
      this.remainingSec = remInput;
      this._expired = false;
    } else {
      this.running = false;
      this.endsAt = null;
      this.remainingSec = 0;
      this._expired = Boolean(payload.expired || (wasActive && (this.durationSec > 0 || prevDuration > 0)));
    }

    this.renderBar();
  },

  bindEvents(slot) {
    if (!slot || typeof slot.addEventListener !== "function") return;
    const alreadyBound = slot.dataset ? slot.dataset.timerBound === "1" : !!slot._timerBound;
    if (alreadyBound) return;

    if (slot.dataset) slot.dataset.timerBound = "1";
    else slot._timerBound = true;

    slot.addEventListener("click", (e) => {
      const target = e && e.target && typeof e.target.closest === "function"
        ? e.target.closest("[data-timer-action]")
        : null;
      if (!target || !this._isHost()) return;
      const action = target.getAttribute("data-timer-action");
      if (action === "pause") this.pause();
      else if (action === "resume") this.resume();
      else if (action === "add30") this.addSeconds(30);
    });
  },

  mount(containerId = "online-timer-slot") {
    this._containerId = containerId || "online-timer-slot";
    if (typeof document === "undefined") return;
    const slot = document.getElementById(this._containerId);
    if (!slot) return;

    this.bindEvents(slot);
    if (this.running && this.endsAt && !this._interval) {
      this._startInterval();
    }
    this.renderBar();
  },

  renderBar() {
    if (typeof document === "undefined") return;
    const slot = document.getElementById(this._containerId || "online-timer-slot");
    if (!slot) return;

    const isHost = this._isHost();
    const liveRem = this.running && this.endsAt
      ? this._computeRemaining()
      : Math.max(0, Math.round(Number(this.remainingSec) || 0));

    let state = "free";
    let clockText = "⏱️ Tempo livre";
    const classes = ["online-timer-bar"];

    if (this.running && liveRem > 0) {
      state = "running";
      clockText = `⏱️ ${this.format(liveRem)}`;
      if (liveRem <= 30) classes.push("is-warning");
    } else if (this._expired) {
      state = "expired";
      clockText = "⏰ Tempo esgotado! Hora de votar!";
      classes.push("is-expired");
    } else if (!this.running && liveRem > 0) {
      state = "paused";
      clockText = `⏱️ ${this.format(liveRem)} | Pausado`;
      classes.push("is-paused");
      if (liveRem <= 30) classes.push("is-warning");
    } else {
      state = "free";
      classes.push("is-free");
    }

    const controlsKey = isHost ? `host:${state}` : "guest";

    // Fallback simples para mocks mínimos de DOM sem createElement
    if (typeof document.createElement !== "function") {
      let controlsHtml = "";
      if (isHost && state !== "free") {
        if (state === "running") {
          controlsHtml =
            `<span class="online-timer-controls">` +
            `<button type="button" class="online-timer-btn" data-timer-action="pause">⏸️ Pausar</button>` +
            `<button type="button" class="online-timer-btn" data-timer-action="add30">+30s</button>` +
            `</span>`;
        } else if (state === "paused") {
          controlsHtml =
            `<span class="online-timer-controls">` +
            `<button type="button" class="online-timer-btn" data-timer-action="resume">▶️ Retomar</button>` +
            `<button type="button" class="online-timer-btn" data-timer-action="add30">+30s</button>` +
            `</span>`;
        } else if (state === "expired") {
          controlsHtml =
            `<span class="online-timer-controls">` +
            `<button type="button" class="online-timer-btn" data-timer-action="add30">+30s</button>` +
            `</span>`;
        }
      }
      slot.innerHTML =
        `<div id="online-timer-bar" class="${classes.join(" ")}">` +
        `<span class="online-timer-clock" role="${state === "expired" ? "alert" : "timer"}">${clockText}</span>` +
        controlsHtml +
        `</div>`;
      return;
    }

    let bar = document.getElementById("online-timer-bar");
    if (!bar || (bar.parentNode && bar.parentNode !== slot)) {
      slot.innerHTML = "";
      bar = document.createElement("div");
      bar.id = "online-timer-bar";
      slot.appendChild(bar);
    }

    bar.className = classes.join(" ");

    let clockEl = bar.querySelector ? bar.querySelector(".online-timer-clock") : null;
    if (!clockEl) {
      clockEl = document.createElement("span");
      clockEl.className = "online-timer-clock";
      bar.appendChild(clockEl);
    }
    clockEl.setAttribute("role", state === "expired" ? "alert" : "timer");
    clockEl.textContent = clockText;

    const prevKey = bar.getAttribute ? bar.getAttribute("data-controls-key") : bar._controlsKey;
    if (prevKey !== controlsKey) {
      if (bar.setAttribute) bar.setAttribute("data-controls-key", controlsKey);
      bar._controlsKey = controlsKey;

      let controlsEl = bar.querySelector ? bar.querySelector(".online-timer-controls") : null;
      if (isHost && state !== "free") {
        if (!controlsEl) {
          controlsEl = document.createElement("span");
          controlsEl.className = "online-timer-controls";
          bar.appendChild(controlsEl);
        }
        controlsEl.innerHTML = "";

        if (state === "running") {
          const pauseBtn = document.createElement("button");
          pauseBtn.type = "button";
          pauseBtn.className = "online-timer-btn";
          pauseBtn.setAttribute("data-timer-action", "pause");
          pauseBtn.textContent = "⏸️ Pausar";
          controlsEl.appendChild(pauseBtn);
        } else if (state === "paused") {
          const resumeBtn = document.createElement("button");
          resumeBtn.type = "button";
          resumeBtn.className = "online-timer-btn";
          resumeBtn.setAttribute("data-timer-action", "resume");
          resumeBtn.textContent = "▶️ Retomar";
          controlsEl.appendChild(resumeBtn);
        }

        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "online-timer-btn";
        addBtn.setAttribute("data-timer-action", "add30");
        addBtn.textContent = "+30s";
        controlsEl.appendChild(addBtn);
      } else if (controlsEl && controlsEl.parentNode) {
        controlsEl.parentNode.removeChild(controlsEl);
      }
    }
  }
};

if (typeof window !== "undefined") {
  window.HubOnlineTimer = HubOnlineTimer;
}
