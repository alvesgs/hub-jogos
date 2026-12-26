/**
 * HUB DE JOGOS - MÓDULO DE VOTAÇÃO ONLINE (SECRETA NO SUSPEITO)
 * Atualiza #online-voting-slot in-place sem nunca recriar #card.innerHTML.
 */

var HubOnlineVoting = {
  votes: {}, // { [voterName]: targetName }
  open: false,
  totalPlayers: 0,
  containerId: "online-voting-slot",
  _boundContainer: null,
  _boundHandler: null,

  escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  reset() {
    this.votes = {};
    this.open = false;
    this.totalPlayers = 0;
    this.render();
  },

  onUpdate(payload) {
    if (payload && typeof payload === "object") {
      if (payload.votes && typeof payload.votes === "object") {
        this.votes = Object.assign({}, payload.votes);
      } else if (payload.votes === null) {
        this.votes = {};
      }
      if (typeof payload.open === "boolean") {
        this.open = payload.open;
      }
      if (typeof payload.totalPlayers === "number" && !Number.isNaN(payload.totalPlayers)) {
        this.totalPlayers = payload.totalPlayers;
      }
    }
    this.render();
  },

  toggleOpen() {
    if (typeof HubOnline === "undefined" || !HubOnline.isHost) return;
    if (typeof HubOnline.hostToggleVoting === "function") {
      HubOnline.hostToggleVoting(!this.open);
    }
  },

  vote(targetName) {
    const cleanTarget = String(targetName == null ? "" : targetName).trim();
    if (!cleanTarget) return;
    if (typeof HubOnline !== "undefined" && typeof HubOnline.castVote === "function") {
      HubOnline.castVote(cleanTarget);
    }
  },

  mount(containerId) {
    this.containerId = containerId || "online-voting-slot";
    if (typeof document === "undefined" || typeof document.getElementById !== "function") {
      return;
    }

    const container = document.getElementById(this.containerId);
    if (!container) return;

    if (this._boundContainer !== container || !container._hubVotingBound) {
      if (this._boundContainer && this._boundHandler && typeof this._boundContainer.removeEventListener === "function") {
        this._boundContainer.removeEventListener("click", this._boundHandler);
      }

      const handler = (event) => {
        const el = this._findActionEl(event && event.target, container);
        if (!el) return;
        const action = typeof el.getAttribute === "function"
          ? el.getAttribute("data-vote-action")
          : (el.dataset ? el.dataset.voteAction : "");
        if (action === "toggle-open") {
          this.toggleOpen();
        } else if (action === "cast-vote") {
          const target = typeof el.getAttribute === "function"
            ? el.getAttribute("data-target")
            : (el.dataset ? el.dataset.target : "");
          if (target) this.vote(target);
        }
      };

      if (typeof container.addEventListener === "function") {
        container.addEventListener("click", handler);
      }
      container._hubVotingBound = true;
      this._boundContainer = container;
      this._boundHandler = handler;
    }

    this.render();
  },

  _findActionEl(startNode, stopNode) {
    if (!startNode) return null;
    if (typeof startNode.closest === "function") {
      const found = startNode.closest("[data-vote-action]");
      if (found && (!stopNode || typeof stopNode.contains !== "function" || stopNode.contains(found))) {
        return found;
      }
      return null;
    }
    let node = startNode;
    while (node && node !== stopNode) {
      const hasAction = typeof node.getAttribute === "function"
        ? !!node.getAttribute("data-vote-action")
        : !!(node.dataset && node.dataset.voteAction);
      if (hasAction) return node;
      node = node.parentNode || null;
    }
    return null;
  },

  _getSnapshot() {
    const hasOnline = typeof HubOnline !== "undefined" && HubOnline;
    const isHost = !!(hasOnline && HubOnline.isHost);
    const myName = hasOnline ? String(HubOnline.playerName || "").trim() : "";
    const mode = hasOnline ? String(HubOnline.currentMode || "impostor") : "impostor";
    const rawPlayers = hasOnline && Array.isArray(HubOnline.players) ? HubOnline.players : [];

    const seenNames = new Set();
    const playerNames = [];
    rawPlayers.forEach((p) => {
      const name = String(p && typeof p === "object" ? (p.name || "") : (p || "")).trim();
      if (!name || seenNames.has(name)) return;
      seenNames.add(name);
      playerNames.push(name);
    });

    const votesMap = this.votes && typeof this.votes === "object" ? this.votes : {};
    const voteEntries = Object.keys(votesMap).filter((voter) => {
      return String(votesMap[voter] == null ? "" : votesMap[voter]).trim() !== "";
    });
    const totalVotes = voteEntries.length;
    const totalPlayers = this.totalPlayers > 0 ? this.totalPlayers : playerNames.length;
    const myVote = myName ? String(votesMap[myName] == null ? "" : votesMap[myName]).trim() : "";
    const allVoted = totalPlayers > 0 && totalVotes >= totalPlayers;

    // Em Impostor, Mímica e Pergunta, exclui o próprio jogador se restarem >= 2 alvos
    const excludeSelf = mode === "impostor" || mode === "mimica" || mode === "pergunta";
    const others = playerNames.filter((name) => name !== myName);
    const targets = (excludeSelf && others.length >= 2) ? others : playerNames;

    return {
      isHost,
      myName,
      mode,
      playerNames,
      targets,
      votesMap,
      voteEntries,
      totalVotes,
      totalPlayers,
      myVote,
      allVoted
    };
  },

  _buildTallyHtml(snapshot) {
    const counts = {};
    snapshot.voteEntries.forEach((voter) => {
      const target = String(snapshot.votesMap[voter] == null ? "" : snapshot.votesMap[voter]).trim();
      if (!target) return;
      counts[target] = (counts[target] || 0) + 1;
    });

    const ranked = Object.keys(counts)
      .map((name) => ({ name, count: counts[name] }))
      .sort((a, b) => (b.count - a.count) || a.name.localeCompare(b.name, "pt-BR"));

    if (ranked.length === 0) return "";

    const maxCount = ranked[0].count;
    const topCount = ranked.filter((item) => item.count === maxCount).length;
    const denominator = Math.max(1, snapshot.totalVotes);

    const rowsHtml = ranked.map((entry) => {
      const isTop = maxCount > 0 && entry.count === maxCount;
      const pct = Math.max(8, Math.round((entry.count / denominator) * 100));
      const label = entry.count === 1 ? "voto" : "votos";
      const badge = isTop
        ? (topCount > 1 ? " | ⚖️ Empate" : " | 🏆 Mais votado")
        : "";
      return `
        <div class="online-vote-tally-row${isTop ? " is-top" : ""}">
          <div class="online-vote-tally-meta">
            <span class="online-vote-tally-name">${this.escapeHtml(entry.name)}${badge}</span>
            <span class="online-vote-tally-count">${entry.count} ${label}</span>
          </div>
          <div class="online-vote-bar-track">
            <div class="online-vote-bar" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }).join("");

    return `<div class="online-vote-tally">${rowsHtml}</div>`;
  },

  render() {
    if (typeof document === "undefined" || typeof document.getElementById !== "function") {
      return;
    }

    const container = document.getElementById(this.containerId || "online-voting-slot");
    if (!container) return;

    const snap = this._getSnapshot();
    const showTally = snap.totalVotes > 0 && (!this.open || snap.allVoted);

    let boxClass = "online-voting-box";
    let innerHtml = "";

    if (!this.open) {
      boxClass += snap.totalVotes > 0 ? " is-closed" : " is-idle";

      if (snap.totalVotes > 0) {
        const counterText = snap.totalPlayers > 0
          ? `${snap.totalVotes} de ${snap.totalPlayers} votaram`
          : `${snap.totalVotes} ${snap.totalVotes === 1 ? "voto" : "votos"}`;
        innerHtml += `
          <div class="online-voting-head">
            <span class="online-voting-title">🗳️ Resultado da Votação</span>
            <span class="online-voting-progress">${this.escapeHtml(counterText)}</span>
          </div>
        `;
        innerHtml += this._buildTallyHtml(snap);
        if (snap.myVote) {
          innerHtml += `<div class="online-voting-note">Seu voto: <strong>${this.escapeHtml(snap.myVote)}</strong></div>`;
        }
        if (snap.isHost) {
          innerHtml += `
            <div class="online-voting-actions">
              <button type="button" class="online-vote-toggle" data-vote-action="toggle-open">🗳️ Abrir Votação</button>
            </div>
          `;
        }
      } else if (snap.isHost) {
        innerHtml += `
          <div class="online-voting-actions">
            <button type="button" class="online-vote-toggle" data-vote-action="toggle-open">🗳️ Abrir Votação</button>
          </div>
        `;
      } else {
        innerHtml += `<div class="online-voting-waiting">🗳️ Aguardando votação</div>`;
      }
    } else {
      boxClass += " is-open";
      const counterText = snap.totalPlayers > 0
        ? `${snap.totalVotes} de ${snap.totalPlayers} votaram`
        : `${snap.totalVotes} ${snap.totalVotes === 1 ? "voto" : "votos"}`;
      const ratioText = snap.totalPlayers > 0
        ? `${snap.totalVotes}/${snap.totalPlayers}`
        : `${snap.totalVotes}`;

      innerHtml += `
        <div class="online-voting-head">
          <span class="online-voting-title">🗳️ Votar no Suspeito</span>
          <span class="online-voting-progress">${this.escapeHtml(counterText)} | ${this.escapeHtml(ratioText)}</span>
        </div>
      `;

      if (snap.targets.length > 0) {
        const buttonsHtml = snap.targets.map((name) => {
          const isSelected = snap.myVote === name;
          return `<button type="button" class="online-vote-btn${isSelected ? " is-selected" : ""}" data-vote-action="cast-vote" data-target="${this.escapeHtml(name)}" aria-pressed="${isSelected ? "true" : "false"}">${this.escapeHtml(name)}${isSelected ? " ✓" : ""}</button>`;
        }).join("");
        innerHtml += `<div class="online-vote-grid">${buttonsHtml}</div>`;
      }

      if (showTally) {
        innerHtml += this._buildTallyHtml(snap);
      } else {
        const secretHint = snap.myVote
          ? `Voto secreto registrado: <strong>${this.escapeHtml(snap.myVote)}</strong> | Aguardando os demais (${this.escapeHtml(ratioText)})`
          : `Seu voto é secreto até todos votarem (${this.escapeHtml(ratioText)})`;
        innerHtml += `<div class="online-voting-note">${secretHint}</div>`;
      }

      if (snap.isHost) {
        innerHtml += `
          <div class="online-voting-actions">
            <button type="button" class="online-vote-toggle is-danger" data-vote-action="toggle-open">Encerrar Votação</button>
          </div>
        `;
      }
    }

    let box = typeof container.querySelector === "function"
      ? container.querySelector("#online-voting-box")
      : null;

    if (!box && typeof document.createElement === "function" && typeof container.appendChild === "function") {
      box = document.createElement("div");
      box.id = "online-voting-box";
      container.innerHTML = "";
      container.appendChild(box);
    }

    if (box) {
      box.className = boxClass;
      box.innerHTML = innerHtml;
    } else {
      container.innerHTML = `<div id="online-voting-box" class="${boxClass}">${innerHtml}</div>`;
    }
  }
};

if (typeof window !== "undefined") {
  window.HubOnlineVoting = HubOnlineVoting;
}
