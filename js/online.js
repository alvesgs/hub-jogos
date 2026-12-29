/**
 * HUB DE JOGOS - MÓDULO ONLINE (SALAS VIRTUAIS VIA PIN DE 6 DÍGITOS)
 * Conexão direta em tempo real (PeerJS WebRTC).
 * Funciona globalmente em qualquer celular sem custo de servidor.
 */

const HubOnline = {
  isOnline: false,
  isHost: false,
  isConnecting: false,
  roomPin: null,
  playerName: "",
  clientId: null,
  _memoryClientId: null,
  peer: null,
  _connectTimeout: null,
  _heartbeatInterval: null,
  _lastChatAt: {},
  connections: {}, // host: { peerId: conn }
  hostConn: null,  // client: conn to host
  players: [],     // [{ id, clientId, name, isHost, conn?, lastSeen? }]
  myCard: null,
  myHint: null,
  myCardData: null,
  isPerguntaMode: false,
  perguntaReal: "",
  perguntaImpostor: "",
  officialQuestion: null,
  tableResults: null,
  gameState: "lobby", // "lobby" | "playing" | "question_revealed" | "revealed"
  currentMode: "impostor",
  currentTema: null,
  startsPlayer: "",
  usaDica: true,
  hintType: "word",
  timerDuration: 120,
  seenMap: {},       // { [playerId]: boolean }
  votes: {},         // { [voterName]: targetName }
  votingOpen: false,
  playerAnswers: {}, // { playerName: text }
  _cartasPrivadas: {}, // host: { clientId: mensagem da carta }, para reenviar a quem voltar
  TOLERANCIA_QUEDA_MS: 90000,
  mySubmittedAnswer: "",

  // Identidade persistente do aparelho/aba (fallback em memória se sessionStorage não existir)
  getClientId() {
    if (typeof sessionStorage !== "undefined") {
      try {
        const stored = sessionStorage.getItem("hub_online_client_id");
        if (stored && stored.trim()) {
          this.clientId = stored.trim();
          return this.clientId;
        }
      } catch (e) {}
    }

    if (this.clientId && String(this.clientId).trim()) {
      return this.clientId;
    }

    if (this._memoryClientId) {
      this.clientId = this._memoryClientId;
      return this.clientId;
    }

    const generated = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    if (typeof sessionStorage !== "undefined") {
      try {
        sessionStorage.setItem("hub_online_client_id", generated);
      } catch (e) {
        this._memoryClientId = generated;
      }
    } else {
      this._memoryClientId = generated;
    }

    this.clientId = generated;
    return this.clientId;
  },

  // Gera um PIN numérico aleatório de 6 dígitos usando CSPRNG
  generatePin() {
    if (typeof _secureRandIndex === "function") {
      return (100000 + _secureRandIndex(900000)).toString();
    }
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return (100000 + (buf[0] % 900000)).toString();
    }
    return Math.floor(100000 + Math.random() * 900000).toString();
  },

  getPeerIdForPin(pin) {
    return `hubgames-room-${pin}`;
  },

  _clearConnectTimeout() {
    if (this._connectTimeout) {
      clearTimeout(this._connectTimeout);
      this._connectTimeout = null;
    }
  },

  _clearHeartbeat() {
    if (this._heartbeatInterval) {
      clearInterval(this._heartbeatInterval);
      this._heartbeatInterval = null;
    }
  },

  _destroyPeer() {
    if (this.peer) {
      const oldPeer = this.peer;
      this.peer = null;
      try {
        oldPeer.destroy();
      } catch (e) {}
    }
  },

  _getChatModule() {
    if (typeof window !== "undefined" && window.HubOnlineChat) return window.HubOnlineChat;
    if (typeof HubOnlineChat !== "undefined") return HubOnlineChat;
    return null;
  },

  _getTimerModule() {
    if (typeof window !== "undefined" && window.HubOnlineTimer) return window.HubOnlineTimer;
    if (typeof HubOnlineTimer !== "undefined") return HubOnlineTimer;
    return null;
  },

  _getVotingModule() {
    if (typeof window !== "undefined" && window.HubOnlineVoting) return window.HubOnlineVoting;
    if (typeof HubOnlineVoting !== "undefined") return HubOnlineVoting;
    return null;
  },

  _safeNotifyAlert(message, title = "Conexão Online") {
    if (typeof HubGame !== "undefined" && typeof HubGame.showAlert === "function") {
      HubGame.showAlert(message, { title });
    }
  },

  _emitSystemChat(text) {
    const clean = String(text || "").trim().slice(0, 140);
    if (!clean) return;
    const msg = {
      id: `sys_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      sender: "Sistema",
      clientId: "system",
      text: clean,
      ts: Date.now(),
      kind: "system"
    };
    this.broadcast({
      type: "CHAT_MSG",
      id: msg.id,
      sender: msg.sender,
      clientId: msg.clientId,
      text: msg.text,
      ts: msg.ts,
      kind: msg.kind
    });
    const chatMod = this._getChatModule();
    if (chatMod && typeof chatMod.onMessage === "function") {
      chatMod.onMessage(msg);
    }
  },

  updateTopBadge() {
    if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
    const badge = document.getElementById("supabase-status");
    if (!badge) return;

    if (this.isOnline && this.roomPin) {
      badge.textContent = `🟢 Sala ${this.roomPin}`;
      badge.title = `Conectado à sala online ${this.roomPin}`;
      badge.style.color = "#27ae60";
    } else if (typeof HubSupabase !== "undefined" && typeof HubSupabase.updateStatusBadge === "function") {
      HubSupabase.updateStatusBadge(!!HubSupabase.isOnline);
    } else {
      badge.textContent = "⚡ Offline";
      badge.title = "Modo Offline ativo (Banco local)";
      badge.style.color = "var(--mut)";
    }
  },

  _startHeartbeat() {
    this._clearHeartbeat();
    this._heartbeatInterval = setInterval(() => {
      if (!this.isOnline || !this.isHost) {
        this._clearHeartbeat();
        return;
      }
      const now = Date.now();
      // Em partida, quem parou de responder fica com a vaga guardada por um tempo
      this.players.forEach(p => {
        if (!p.isHost && !p.offlineSince && this.gameState !== "lobby" && (now - (p.lastSeen || now)) > 25000) {
          this._marcarQueda(p);
        }
      });
      const stalePlayers = this.players.filter(p => !p.isHost && (p.offlineSince
        ? (now - p.offlineSince) > this.TOLERANCIA_QUEDA_MS
        : (now - (p.lastSeen || now)) > 25000));

      if (stalePlayers.length > 0) {
        stalePlayers.forEach(p => {
          const conn = p.conn || this.connections[p.id];
          delete this.connections[p.id];
          delete this.seenMap[p.id];
          this.players = this.players.filter(item => item.id !== p.id);
          if (conn) {
            try { conn.close(); } catch (e) {}
          }
        });
        this.broadcastPlayersList();
        this.broadcastSeenUpdate();
        if (typeof HubGame !== "undefined" && typeof HubGame.onOnlinePlayersUpdated === "function") {
          HubGame.onOnlinePlayersUpdated(this.players);
        }
      }

      this.players.forEach(p => {
        if (p.isHost) return;
        const conn = p.conn || this.connections[p.id];
        if (conn && conn.open) {
          try {
            conn.send({ type: "PING", ts: now });
          } catch (e) {}
        }
      });
    }, 8000);
  },

  // ================= CRIAÇÃO DE SALA (HOST) ================= //
  createRoom(hostName, onReady, onError, _attempt = 0) {
    if (this.isConnecting && _attempt === 0) return;
    const safeReady = typeof onReady === "function" ? onReady : () => {};
    const safeError = typeof onError === "function" ? onError : () => {};
    const validModes = ["duplas", "impostor", "mimica", "pergunta"];

    this._clearConnectTimeout();
    this._clearHeartbeat();
    this._destroyPeer();

    this.isConnecting = true;
    this.isOnline = true;
    this.isHost = true;
    this.playerName = String(hostName || "").trim() || "Anfitrião";
    this.roomPin = this.generatePin();
    this.connections = {};
    this.hostConn = null;
    this.players = [{
      id: "host",
      clientId: this.getClientId(),
      name: this.playerName,
      isHost: true,
      lastSeen: Date.now()
    }];
    this.gameState = "lobby";
    if (!validModes.includes(this.currentMode)) this.currentMode = "impostor";
    this.startsPlayer = "";
    this.myCard = null;
    this.myHint = null;
    this.myCardData = null;
    this.isPerguntaMode = false;
    this.perguntaReal = "";
    this.perguntaImpostor = "";
    this.officialQuestion = null;
    this.tableResults = null;
    this.seenMap = {};
    this.votes = {};
    this.votingOpen = false;
    this.playerAnswers = {};
    this.mySubmittedAnswer = "";
    this._lastChatAt = {};

    const hostPeerId = this.getPeerIdForPin(this.roomPin);

    if (typeof Peer === "undefined") {
      this.isConnecting = false;
      this.isOnline = false;
      this.isHost = false;
      this.roomPin = null;
      this.updateTopBadge();
      safeError("Biblioteca de conexão não carregada. Verifique sua conexão com a internet.");
      return;
    }

    let settled = false;
    this._connectTimeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      this._clearConnectTimeout();
      this.isConnecting = false;
      this._destroyPeer();
      this.isOnline = false;
      this.isHost = false;
      this.roomPin = null;
      this.players = [];
      this.updateTopBadge();
      safeError("Tempo esgotado ao conectar. Verifique o PIN e se o anfitrião está com a sala aberta.");
    }, 10000);

    try {
      const activePeer = new Peer(hostPeerId, {
        debug: 1,
        config: {
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:global.stun.twilio.com:3478" }
          ]
        }
      });
      this.peer = activePeer;

      activePeer.on("open", (id) => {
        if (this.peer !== activePeer || settled) return;
        settled = true;
        this._clearConnectTimeout();
        this.isConnecting = false;
        this._startHeartbeat();
        this.updateTopBadge();
        console.log("Sala criada com sucesso! PIN:", this.roomPin, "Peer ID:", id);
        safeReady(this.roomPin);
      });

      activePeer.on("connection", (conn) => {
        if (this.peer !== activePeer) return;
        this.handleHostIncomingConnection(conn);
      });

      // Sem isto, uma oscilação de rede no anfitrião impede qualquer um de voltar
      activePeer.on("disconnected", () => {
        setTimeout(() => {
          if (this.peer !== activePeer || activePeer.destroyed) return;
          try { activePeer.reconnect(); } catch (e) {}
        }, 2000);
      });

      activePeer.on("error", (err) => {
        if (this.peer !== activePeer || settled) return;
        console.error("Erro no Peer Host:", err);
        this._clearConnectTimeout();
        if (err && err.type === "unavailable-id") {
          if (_attempt < 3) {
            settled = true;
            this.createRoom(hostName, safeReady, safeError, _attempt + 1);
          } else {
            settled = true;
            this.isConnecting = false;
            this._destroyPeer();
            this.isOnline = false;
            this.isHost = false;
            this.roomPin = null;
            this.players = [];
            this.updateTopBadge();
            safeError("Não foi possível gerar um PIN disponível. Tente novamente.");
          }
        } else {
          settled = true;
          this.isConnecting = false;
          this._destroyPeer();
          this.isOnline = false;
          this.isHost = false;
          this.roomPin = null;
          this.players = [];
          this.updateTopBadge();
          safeError("Falha ao criar sala. Verifique sua internet.");
        }
      });
    } catch (e) {
      if (settled) return;
      settled = true;
      this._clearConnectTimeout();
      this.isConnecting = false;
      this._destroyPeer();
      this.isOnline = false;
      this.isHost = false;
      this.roomPin = null;
      this.players = [];
      this.updateTopBadge();
      safeError("Erro inesperado ao criar sala: " + e.message);
    }
  },

  handleHostIncomingConnection(conn) {
    if (!conn) return;

    conn.on("data", (data) => {
      this.handleHostReceivedData(conn, data);
    });

    conn.on("close", () => {
      this.removePlayerByConn(conn);
    });

    conn.on("error", () => {
      this.removePlayerByConn(conn);
    });
  },

  handleHostReceivedData(conn, data) {
    if (!data || !data.type) return;

    const now = Date.now();
    const senderPlayer = this.players.find(p => p.id === conn.peer);
    if (senderPlayer) {
      senderPlayer.lastSeen = now;
    }

    if (data.type === "PONG") {
      return;
    }

    if (data.type === "LEAVE_ROOM") { // saída de propósito: não guarda a vaga
      if (senderPlayer && !senderPlayer.isHost) {
        delete this.connections[senderPlayer.id];
        delete this.seenMap[senderPlayer.id];
        this.players = this.players.filter(p => p !== senderPlayer);
        this.broadcastPlayersList();
        this.broadcastSeenUpdate();
        if (typeof HubGame !== "undefined" && typeof HubGame.onOnlinePlayersUpdated === "function") {
          HubGame.onOnlinePlayersUpdated(this.players);
        }
      }
      return;
    }

    if (data.type === "CHAT_MSG") {
      const clean = String(data.text || "").trim().slice(0, 140);
      if (!clean) return;
      const clientKey = (senderPlayer && senderPlayer.clientId) || data.clientId || conn.peer;
      const rateKey = `chat_${clientKey}`;
      if (now - (this._lastChatAt[rateKey] || 0) < 600) {
        return;
      }
      this._lastChatAt[rateKey] = now;

      const senderName = senderPlayer
        ? senderPlayer.name
        : (String(data.sender || "Jogador").trim().slice(0, 18) || "Jogador");
      const msg = {
        id: `m_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        sender: senderName,
        clientId: clientKey,
        text: clean,
        ts: now,
        kind: data.kind === "system" ? "user" : (data.kind || "user")
      };

      this.broadcast({
        type: "CHAT_MSG",
        id: msg.id,
        sender: msg.sender,
        clientId: msg.clientId,
        text: msg.text,
        ts: msg.ts,
        kind: msg.kind
      });
      const chatMod = this._getChatModule();
      if (chatMod && typeof chatMod.onMessage === "function") {
        chatMod.onMessage(msg);
      }
      return;
    }

    if (data.type === "PLAYER_SEEN_CARD") {
      const targetPlayer = senderPlayer || (data.clientId ? this.players.find(p => !p.isHost && p.clientId === data.clientId) : null);
      if (targetPlayer) {
        this.seenMap[targetPlayer.id] = true;
      }
      this.broadcastSeenUpdate();
      return;
    }

    if (data.type === "VOTE_CAST") {
      if (!this.votingOpen) return;
      const voterName = senderPlayer ? senderPlayer.name : String(data.voterName || "").trim();
      const targetName = String(data.targetName || data.target || "").trim();
      if (!voterName || !targetName) return;
      this.votes[voterName] = targetName;
      this.broadcastVotesUpdate();
      return;
    }

    if (data.type === "SUBMIT_ANSWER") {
      if (!this.playerAnswers) this.playerAnswers = {};
      const authorName = senderPlayer ? senderPlayer.name : data.playerName;
      if (authorName) {
        this.playerAnswers[authorName] = String(data.answer || "").trim();
      }
      this.broadcast({
        type: "ANSWERS_UPDATE",
        answers: this.playerAnswers
      });
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineAnswersUpdate === "function") {
        HubGame.onOnlineAnswersUpdate(this.playerAnswers);
      }
      return;
    }

    if (data.type === "JOIN_ROOM") {
      const incomingClientId = (data.clientId && typeof data.clientId === "string") ? data.clientId.trim() : "";
      const rawName = String(data.name || "").trim().slice(0, 18) || "Jogador";
      const existingPlayer = incomingClientId
        ? this.players.find(p => !p.isHost && p.clientId && p.clientId === incomingClientId)
        : null;

      // Reconexão/reenvio do mesmo dispositivo/aba: substitui in-place sem duplicar nem adicionar "(2)"
      if (existingPlayer) {
        const oldId = existingPlayer.id;
        const oldConn = existingPlayer.conn || this.connections[oldId];
        const keptName = (existingPlayer.name && existingPlayer.name.trim()) ? existingPlayer.name : rawName;

        existingPlayer.id = conn.peer;
        existingPlayer.name = keptName;
        existingPlayer.conn = conn;
        existingPlayer.lastSeen = now;
        const voltou = !!existingPlayer.offlineSince;
        existingPlayer.offlineSince = null;

        if (oldId && oldId !== conn.peer) {
          delete this.connections[oldId];
          if (Object.prototype.hasOwnProperty.call(this.seenMap, oldId)) {
            this.seenMap[conn.peer] = this.seenMap[oldId];
            delete this.seenMap[oldId];
          }
        }
        this.connections[conn.peer] = conn;

        if (oldConn && oldConn !== conn) {
          try { oldConn.close(); } catch (e) {}
        }

        conn.send({
          type: "JOIN_SUCCESS",
          pin: this.roomPin,
          players: this.getPublicPlayersList(),
          gameState: this.gameState,
          mode: this.currentMode,
          tema: this.currentTema,
          timerDuration: this.timerDuration,
          usaDica: this.usaDica,
          hintType: this.hintType,
          playerName: keptName
        });
        this._reenviarPartida(existingPlayer, conn);
        if (voltou) this._emitSystemChat(`✅ ${keptName} voltou`);

        this.broadcastPlayersList();
        if (oldId && oldId !== conn.peer) {
          this.broadcastSeenUpdate();
        }
        if (typeof HubGame !== "undefined" && typeof HubGame.onOnlinePlayersUpdated === "function") {
          HubGame.onOnlinePlayersUpdated(this.players);
        }
        return;
      }

      if (this.gameState !== "lobby") {
        conn.send({
          type: "JOIN_ERROR",
          message: "Partida já em andamento. Aguarde voltar ao lobby."
        });
        return;
      }

      // ClientId diferente: deduplique apenas apelido repetido
      const existingNames = new Set(this.players.map(p => String(p.name || "").trim().toLowerCase()));
      let pName = rawName;
      if (existingNames.has(pName.toLowerCase())) {
        let suffix = 2;
        while (existingNames.has(`${rawName} (${suffix})`.toLowerCase())) {
          suffix++;
        }
        pName = `${rawName} (${suffix})`;
      }

      const playerObj = {
        id: conn.peer,
        clientId: incomingClientId || conn.peer,
        name: pName,
        isHost: false,
        conn: conn,
        lastSeen: now
      };

      this.connections[conn.peer] = conn;
      this.players.push(playerObj);

      conn.send({
        type: "JOIN_SUCCESS",
        pin: this.roomPin,
        players: this.getPublicPlayersList(),
        gameState: this.gameState,
        mode: this.currentMode,
        tema: this.currentTema,
        timerDuration: this.timerDuration,
        usaDica: this.usaDica,
        hintType: this.hintType,
        playerName: pName
      });

      this.broadcastPlayersList();
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlinePlayersUpdated === "function") {
        HubGame.onOnlinePlayersUpdated(this.players);
      }
      this._emitSystemChat(`🎮 ${pName} entrou na sala`);
    }
  },

  kickPlayer(playerId) {
    if (!this.isHost || !playerId) return false;
    const target = this.players.find(p => !p.isHost && p.id === playerId);
    if (!target) return false;

    const conn = target.conn || this.connections[playerId];
    delete this.connections[playerId];
    delete this.seenMap[playerId];
    this.players = this.players.filter(p => p.id !== playerId);

    if (conn) {
      try {
        if (conn.open) {
          conn.send({
            type: "KICKED",
            message: "Você foi removido pelo anfitrião."
          });
        }
      } catch (e) {}
      try {
        conn.close();
      } catch (e) {}
    }

    this.broadcastPlayersList();
    this.broadcastSeenUpdate();
    if (typeof HubGame !== "undefined" && typeof HubGame.onOnlinePlayersUpdated === "function") {
      HubGame.onOnlinePlayersUpdated(this.players);
    }
    return true;
  },

  // ================= QUEDA E RECONEXÃO ================= //
  _marcarQueda(p) {
    if (p.offlineSince) return;
    p.offlineSince = Date.now();
    this._emitSystemChat(`📶 ${p.name} caiu. A vaga fica guardada por ${Math.round(this.TOLERANCIA_QUEDA_MS / 1000)} s`);
  },

  // Devolve a quem voltou a própria carta e o ponto em que a partida está
  _reenviarPartida(p, conn) {
    const carta = this._cartasPrivadas[p.clientId];
    if (this.gameState === "lobby" || !carta) return;
    conn.send(carta);
    const timerMod = this._getTimerModule();
    if (timerMod && timerMod.running && typeof timerMod._computeRemaining === "function") {
      conn.send({ type: "TIMER_SYNC", durationSec: timerMod.durationSec, running: true, remainingSec: timerMod._computeRemaining() });
    }
    conn.send({ type: "ANSWERS_UPDATE", answers: this.playerAnswers });
    if (this.officialQuestion) {
      conn.send({ type: "SHOW_OFFICIAL_QUESTION", question: this.officialQuestion, answers: this.playerAnswers });
    }
    if (this.gameState === "revealed") {
      conn.send({ type: "GAME_REVEAL", table: this.tableResults, perguntaImpostor: this.perguntaImpostor || "", perguntaReal: this.perguntaReal || "" });
    }
    conn.send(this._votosPara(p.name));
  },

  _removerAusentes() {
    const antes = this.players.length;
    this.players.filter(p => p.offlineSince).forEach(p => {
      delete this.connections[p.id];
      delete this.seenMap[p.id];
    });
    this.players = this.players.filter(p => !p.offlineSince);
    if (this.players.length !== antes) this.broadcastPlayersList();
  },

  // Convidado: tenta voltar sozinho por cerca de 1 minuto
  _reconectar(tentativa = 1, salvo = null) {
    const campos = ["roomPin", "playerName", "myCard", "myHint", "isPerguntaMode", "gameState", "currentMode",
      "currentTema", "startsPlayer", "players", "officialQuestion", "tableResults", "playerAnswers", "mySubmittedAnswer"];
    if (!salvo) {
      salvo = {};
      campos.forEach(k => { salvo[k] = this[k]; });
    }
    const jogo = typeof HubGame !== "undefined" ? HubGame : null;
    const naSala = () => !jogo || ["online_lobby", "online_jogo_client"].includes(jogo.currentScreen);
    const manter = () => {
      Object.assign(this, salvo);
      this.isOnline = true;
      this.isHost = false;
      const badge = typeof document !== "undefined" && document.getElementById("supabase-status");
      if (badge) {
        badge.textContent = "🟡 Reconectando...";
        badge.style.color = "#b9770e";
      }
    };
    manter();
    setTimeout(() => {
      if (!naSala()) { // a pessoa saiu da sala enquanto esperava
        if (this.roomPin === salvo.roomPin && !this.isHost) this.leaveRoom();
        return;
      }
      this.joinRoom(salvo.roomPin, salvo.playerName, () => {
        if (this.gameState === "lobby" && jogo) jogo.showScreen("online_lobby");
      }, (msg) => {
        if (tentativa < 6 && naSala() && !/andamento/.test(String(msg))) {
          this._reconectar(tentativa + 1, salvo);
          return;
        }
        this.leaveRoom();
        if (jogo && naSala()) {
          jogo.showScreen("inicio");
          this._safeNotifyAlert("A conexão com o anfitrião foi perdida.");
        }
      });
    }, tentativa === 1 ? 1000 : 3000);
  },

  removePlayerByConn(conn) {
    if (!conn) return;
    const currentConn = this.connections[conn.peer];
    if (currentConn && currentConn !== conn) return;

    const caiu = this.players.find(p => !p.isHost && p.id === conn.peer && (!p.conn || p.conn === conn));
    if (caiu && this.gameState !== "lobby") {
      this._marcarQueda(caiu);
      return;
    }

    const hadConn = currentConn === conn;
    const prevLen = this.players.length;
    if (hadConn) {
      delete this.connections[conn.peer];
    }
    this.players = this.players.filter(p => !(p.id === conn.peer && (!p.conn || p.conn === conn)));

    if (hadConn || this.players.length !== prevLen) {
      delete this.seenMap[conn.peer];
      this.broadcastPlayersList();
      this.broadcastSeenUpdate();
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlinePlayersUpdated === "function") {
        HubGame.onOnlinePlayersUpdated(this.players);
      }
    }
  },

  getPublicPlayersList() {
    return this.players.map(p => ({ id: p.id, name: p.name, isHost: p.isHost }));
  },

  broadcastPlayersList() {
    const list = this.getPublicPlayersList();
    this.broadcast({
      type: "PLAYERS_UPDATE",
      players: list
    });
  },

  broadcastSeenUpdate() {
    if (!this.isHost) return;
    const validIds = new Set(this.players.map(p => p.id));
    const seenIds = Object.keys(this.seenMap).filter(id => this.seenMap[id] && validIds.has(id));
    const payload = {
      type: "SEEN_UPDATE",
      seenCount: seenIds.length,
      totalPlayers: this.players.length,
      seenIds
    };
    this.broadcast(payload);
    if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineSeenUpdate === "function") {
      HubGame.onOnlineSeenUpdate(payload.seenCount, payload.totalPlayers, payload.seenIds);
    }
  },

  // Cada convidado recebe só o próprio voto. Os alvos saem apenas no fim, e sem dizer quem votou.
  _votosPara(nome) {
    const votantes = Object.keys(this.votes);
    const liberado = !this.votingOpen || votantes.length >= this.players.length;
    const votos = {};
    if (this.votes[nome]) votos[nome] = this.votes[nome];
    const alvos = votantes.filter(v => v !== nome).map(v => (liberado ? this.votes[v] : "(secreto)")).sort();
    alvos.forEach((alvo, i) => { votos[`(voto secreto ${i + 1})`] = alvo; });
    return { type: "VOTES_UPDATE", votes: votos, open: !!this.votingOpen, totalPlayers: this.players.length };
  },

  broadcastVotesUpdate() {
    if (!this.isHost) return;
    this.players.forEach(p => {
      const conn = this.connections[p.id];
      if (!p.isHost && conn && conn.open) {
        try { conn.send(this._votosPara(p.name)); } catch (e) {}
      }
    });
    const votingMod = this._getVotingModule();
    if (votingMod && typeof votingMod.onUpdate === "function") {
      votingMod.onUpdate(this._votosPara(this.playerName));
    }
  },

  broadcast(message) {
    Object.values(this.connections).forEach(conn => {
      if (conn && conn.open) {
        try {
          conn.send(message);
        } catch (e) {}
      }
    });
  },

  // ================= ENTRAR NA SALA (CLIENT) ================= //
  joinRoom(pin, playerName, onJoinSuccess, onError) {
    if (this.isConnecting) return;
    const safeSuccess = typeof onJoinSuccess === "function" ? onJoinSuccess : () => {};
    const safeError = typeof onError === "function" ? onError : () => {};

    this._clearConnectTimeout();
    this._clearHeartbeat();
    this._destroyPeer();

    this.isConnecting = true;
    this.isOnline = true;
    this.isHost = false;
    this.roomPin = String(pin || "").trim();
    this.playerName = String(playerName || "").trim() || "Jogador";
    this.gameState = "lobby";
    this.hostConn = null;
    this.players = [];
    this.seenMap = {};
    this.votes = {};
    this.votingOpen = false;
    this.perguntaReal = "";
    this.perguntaImpostor = "";
    this._lastChatAt = {};
    this.getClientId();

    const targetPin = this.roomPin;

    if (typeof Peer === "undefined") {
      this.isConnecting = false;
      this.isOnline = false;
      this.roomPin = null;
      this.updateTopBadge();
      safeError("Biblioteca de conexão não carregada.");
      return;
    }

    let settled = false;
    this._connectTimeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      this._clearConnectTimeout();
      this.isConnecting = false;
      this._destroyPeer();
      this.hostConn = null;
      this.isOnline = false;
      this.roomPin = null;
      this.updateTopBadge();
      safeError("Tempo esgotado ao conectar. Verifique o PIN e se o anfitrião está com a sala aberta.");
    }, 10000);

    const wrappedSuccess = (data) => {
      if (settled) return;
      settled = true;
      this._clearConnectTimeout();
      this.isConnecting = false;
      this.updateTopBadge();
      safeSuccess(data);
    };

    const wrappedError = (msg) => {
      if (settled) return;
      settled = true;
      this._clearConnectTimeout();
      this.isConnecting = false;
      safeError(msg);
    };

    try {
      const activePeer = new Peer({
        debug: 1,
        config: {
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:global.stun.twilio.com:3478" }
          ]
        }
      });
      this.peer = activePeer;

      activePeer.on("open", () => {
        if (this.peer !== activePeer || settled) return;
        const hostPeerId = this.getPeerIdForPin(targetPin);
        const conn = activePeer.connect(hostPeerId, { reliable: true });
        this.hostConn = conn;

        conn.on("open", () => {
          if (this.peer !== activePeer || this.hostConn !== conn) return;
          conn.send({
            type: "JOIN_ROOM",
            name: this.playerName,
            clientId: this.getClientId()
          });
        });

        conn.on("data", (data) => {
          if (this.peer !== activePeer || this.hostConn !== conn) return;
          this.handleClientReceivedData(data, wrappedSuccess, wrappedError);
        });

        conn.on("close", () => {
          if (this.hostConn !== conn) return;
          if (!this.isOnline) return;
          if (!settled) {
            this.leaveRoom();
            wrappedError("Não foi possível conectar à sala " + targetPin + ". Verifique o PIN.");
            return;
          }
          this._reconectar();
        });

        conn.on("error", () => {
          if (this.hostConn !== conn) return;
          if (!settled) {
            this.leaveRoom();
            wrappedError("Não foi possível conectar à sala " + targetPin + ". Verifique o PIN.");
          }
        });
      });

      activePeer.on("error", () => {
        if (this.peer !== activePeer || settled) return;
        this.leaveRoom();
        wrappedError("Erro de conexão. Verifique o PIN e tente novamente.");
      });
    } catch (e) {
      if (settled) return;
      this.leaveRoom();
      wrappedError("Erro ao entrar: " + e.message);
    }
  },

  handleClientReceivedData(data, onJoinSuccess, onError) {
    if (!data || !data.type) return;

    if (data.type === "PING") {
      if (this.hostConn && this.hostConn.open) {
        try {
          this.hostConn.send({ type: "PONG", ts: data.ts || Date.now() });
        } catch (e) {}
      }
      return;
    }

    if (data.type === "KICKED") {
      const msg = data.message || "Você foi removido pelo anfitrião.";
      this.leaveRoom();
      if (typeof HubGame !== "undefined" && typeof HubGame.showScreen === "function") {
        HubGame.showScreen("inicio");
      }
      this._safeNotifyAlert(msg);
      return;
    }

    if (data.type === "JOIN_SUCCESS") {
      this._clearConnectTimeout();
      this.isConnecting = false;
      this.players = data.players || [];
      this.gameState = data.gameState || "lobby";
      this.currentMode = data.mode || this.currentMode || "impostor";
      if (data.tema !== undefined) this.currentTema = data.tema;
      if (data.timerDuration !== undefined) this.timerDuration = Number(data.timerDuration);
      if (data.usaDica !== undefined) this.usaDica = !!data.usaDica;
      if (data.hintType !== undefined) this.hintType = data.hintType;
      if (data.playerName) this.playerName = data.playerName;
      this.updateTopBadge();
      if (onJoinSuccess) onJoinSuccess(data);
    } else if (data.type === "JOIN_ERROR") {
      const msg = data.message || "Não foi possível entrar na sala.";
      this.leaveRoom();
      if (onError) onError(msg);
      else this._safeNotifyAlert(msg);
    } else if (data.type === "MODE_UPDATE") {
      this.currentMode = data.mode || "impostor";
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineModeUpdated === "function") {
        HubGame.onOnlineModeUpdated(this.currentMode);
      }
    } else if (data.type === "SETTINGS_UPDATE") {
      if (data.tema !== undefined) this.currentTema = data.tema;
      if (data.timerDuration !== undefined && Number.isFinite(Number(data.timerDuration))) {
        this.timerDuration = Math.max(0, Number(data.timerDuration));
      }
      if (data.usaDica !== undefined) this.usaDica = !!data.usaDica;
      if (data.hintType !== undefined) this.hintType = data.hintType;
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineSettingsUpdated === "function") {
        HubGame.onOnlineSettingsUpdated(data);
      }
    } else if (data.type === "PLAYERS_UPDATE") {
      this.players = data.players || [];
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlinePlayersUpdated === "function") {
        HubGame.onOnlinePlayersUpdated(this.players);
      }
    } else if (data.type === "CHAT_MSG") {
      const raw = data.msg || data;
      const msg = {
        id: raw.id,
        sender: raw.sender,
        clientId: raw.clientId,
        text: raw.text,
        ts: raw.ts,
        kind: raw.kind || "user"
      };
      const chatMod = this._getChatModule();
      if (chatMod && typeof chatMod.onMessage === "function") {
        chatMod.onMessage(msg);
      }
    } else if (data.type === "TIMER_SYNC") {
      const timerMod = this._getTimerModule();
      if (timerMod && typeof timerMod.onSync === "function") {
        timerMod.onSync({
          endsAt: null, // usa só o tempo restante: o relógio deste aparelho pode estar errado
          durationSec: data.durationSec != null ? Number(data.durationSec) : this.timerDuration,
          running: !!data.running,
          remainingSec: data.remainingSec != null ? Number(data.remainingSec) : 0
        });
      }
    } else if (data.type === "SEEN_UPDATE") {
      const seenIds = Array.isArray(data.seenIds) ? data.seenIds : [];
      this.seenMap = {};
      seenIds.forEach(id => { this.seenMap[id] = true; });
      const seenCount = data.seenCount != null ? data.seenCount : seenIds.length;
      const totalPlayers = data.totalPlayers != null ? data.totalPlayers : this.players.length;
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineSeenUpdate === "function") {
        HubGame.onOnlineSeenUpdate(seenCount, totalPlayers, seenIds);
      }
    } else if (data.type === "VOTES_UPDATE") {
      this.votes = data.votes || {};
      this.votingOpen = !!data.open;
      const votingMod = this._getVotingModule();
      if (votingMod && typeof votingMod.onUpdate === "function") {
        votingMod.onUpdate({
          votes: { ...this.votes },
          open: this.votingOpen,
          totalPlayers: data.totalPlayers != null ? data.totalPlayers : this.players.length
        });
      }
    } else if (data.type === "GAME_START_PRIVATE") {
      this.gameState = "playing";
      this.myCard = data.card;
      this.myHint = data.hint;
      this.myCardData = data.cardData || null;
      this.isPerguntaMode = !!data.isPerguntaMode;
      this.perguntaReal = data.perguntaReal || "";
      this.perguntaImpostor = "";
      this.currentMode = data.mode || this.currentMode || "impostor";
      this.startsPlayer = data.startsPlayer || "";
      this.currentTema = data.tema || null;
      if (data.timerDuration !== undefined && Number.isFinite(Number(data.timerDuration))) {
        this.timerDuration = Math.max(0, Number(data.timerDuration));
      }
      this.officialQuestion = null;
      this.seenMap = {};
      this.votes = {};
      this.votingOpen = false;
      this.playerAnswers = {};
      this.mySubmittedAnswer = "";
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineGameStarted === "function") {
        HubGame.onOnlineGameStarted(data);
      }
    } else if (data.type === "ANSWERS_UPDATE") {
      this.playerAnswers = data.answers || {};
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineAnswersUpdate === "function") {
        HubGame.onOnlineAnswersUpdate(this.playerAnswers);
      }
    } else if (data.type === "SHOW_OFFICIAL_QUESTION") {
      this.gameState = "question_revealed";
      this.officialQuestion = data.question;
      if (data.answers) this.playerAnswers = data.answers;
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineShowOfficialQuestion === "function") {
        HubGame.onOnlineShowOfficialQuestion(data.question);
      }
    } else if (data.type === "GAME_REVEAL") {
      this.gameState = "revealed";
      if (data.perguntaImpostor !== undefined) this.perguntaImpostor = data.perguntaImpostor || "";
      if (data.perguntaReal !== undefined) this.perguntaReal = data.perguntaReal || "";
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineGameRevealed === "function") {
        HubGame.onOnlineGameRevealed(data);
      }
    } else if (data.type === "BACK_TO_LOBBY") {
      this.gameState = "lobby";
      this.myCard = null;
      this.myHint = null;
      this.myCardData = null;
      this.isPerguntaMode = false;
      this.perguntaReal = "";
      this.perguntaImpostor = "";
      this.officialQuestion = null;
      this.tableResults = null;
      this.seenMap = {};
      this.votes = {};
      this.votingOpen = false;
      this.playerAnswers = {};
      this.mySubmittedAnswer = "";
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineBackToLobby === "function") {
        HubGame.onOnlineBackToLobby();
      }
    }
  },

  hostUpdateMode(mode) {
    this.currentMode = mode || "impostor";
    this.broadcast({
      type: "MODE_UPDATE",
      mode: this.currentMode
    });
  },

  hostUpdateSettings(settings = {}) {
    if (!settings || typeof settings !== "object") return;
    if (settings.tema !== undefined) this.currentTema = settings.tema;
    if (settings.timerDuration !== undefined && Number.isFinite(Number(settings.timerDuration))) {
      this.timerDuration = Math.max(0, Number(settings.timerDuration));
    }
    if (settings.usaDica !== undefined) this.usaDica = !!settings.usaDica;
    if (settings.hintType !== undefined) this.hintType = settings.hintType;

    this.broadcast({
      type: "SETTINGS_UPDATE",
      tema: this.currentTema,
      timerDuration: this.timerDuration,
      usaDica: this.usaDica,
      hintType: this.hintType
    });
  },

  // ================= CHAT, TIMER, SEEN & VOTAÇÃO ================= //
  sendChatMessage(text, kind = "user") {
    const clean = String(text || "").trim().slice(0, 140);
    if (!clean) return false;

    const now = Date.now();
    const myClientId = this.getClientId();
    const isSystem = kind === "system" && this.isHost;

    if (!isSystem) {
      const rateKey = `chat_${myClientId}`;
      if (now - (this._lastChatAt[rateKey] || 0) < 600) {
        return false;
      }
      this._lastChatAt[rateKey] = now;
    }

    if (this.isHost) {
      const msg = {
        id: `m_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        sender: isSystem ? "Sistema" : this.playerName,
        clientId: isSystem ? "system" : myClientId,
        text: clean,
        ts: now,
        kind: isSystem ? "system" : (kind || "user")
      };
      this.broadcast({
        type: "CHAT_MSG",
        id: msg.id,
        sender: msg.sender,
        clientId: msg.clientId,
        text: msg.text,
        ts: msg.ts,
        kind: msg.kind
      });
      const chatMod = this._getChatModule();
      if (chatMod && typeof chatMod.onMessage === "function") {
        chatMod.onMessage(msg);
      }
      return true;
    }

    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({
        type: "CHAT_MSG",
        text: clean,
        kind: "user",
        clientId: myClientId,
        sender: this.playerName
      });
      return true;
    }

    return false;
  },

  broadcastTimerSync(payload = {}) {
    const sync = {
      endsAt: payload.endsAt != null ? payload.endsAt : null,
      durationSec: payload.durationSec != null ? Number(payload.durationSec) : this.timerDuration,
      running: !!payload.running,
      remainingSec: payload.remainingSec != null ? Number(payload.remainingSec) : 0
    };
    if (this.isHost) {
      this.broadcast({
        type: "TIMER_SYNC",
        endsAt: sync.endsAt,
        durationSec: sync.durationSec,
        running: sync.running,
        remainingSec: sync.remainingSec
      });
    }
    const timerMod = this._getTimerModule();
    if (timerMod && typeof timerMod.onSync === "function") {
      timerMod.onSync(sync);
    }
  },

  markCardSeen() {
    if (!this.isOnline) return;
    if (this.isHost) {
      if (this.seenMap["host"]) return;
      this.seenMap["host"] = true;
      this.broadcastSeenUpdate();
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({
        type: "PLAYER_SEEN_CARD",
        clientId: this.getClientId()
      });
    }
  },

  hostToggleVoting(open) {
    if (!this.isHost) return;
    this.votingOpen = !!open;
    this.broadcastVotesUpdate();
  },

  castVote(targetName) {
    const target = String(targetName || "").trim();
    if (!target || !this.isOnline) return false;
    if (this.isHost) {
      if (!this.votingOpen) return false;
      this.votes[this.playerName] = target;
      this.broadcastVotesUpdate();
      return true;
    }
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({
        type: "VOTE_CAST",
        targetName: target,
        target,
        voterName: this.playerName,
        clientId: this.getClientId()
      });
      return true;
    }
    return false;
  },

  // ================= HOST: DISTRIBUIR CARTAS PRIVADAS ================= //
  hostDistributeCards(assignedCardsMap, startsPlayerName, temaName, tableResultsData, modeName, extra) {
    this.gameState = "playing";
    this.startsPlayer = startsPlayerName || "";
    this.currentTema = temaName || null;
    this.currentMode = modeName || this.currentMode || "impostor";
    this.tableResults = tableResultsData;
    this.officialQuestion = null;
    this.seenMap = {};
    this.votes = {};
    this.votingOpen = false;
    this.playerAnswers = {};
    this.mySubmittedAnswer = "";
    this.perguntaReal = (extra && extra.perguntaReal) ? extra.perguntaReal : "";
    this.perguntaImpostor = (extra && extra.perguntaImpostor) ? extra.perguntaImpostor : "";

    // Fallback: extrai perguntaReal / perguntaImpostor do primeiro item em modo Pergunta
    if (assignedCardsMap && (!this.perguntaReal || !this.perguntaImpostor)) {
      const items = Object.values(assignedCardsMap);
      for (let i = 0; i < items.length; i++) {
        const info = items[i];
        if (!info || !info.isPerguntaMode) continue;
        if (!this.perguntaReal && info.perguntaReal) {
          this.perguntaReal = info.perguntaReal;
        }
        if (!this.perguntaImpostor && info.perguntaImpostor) {
          this.perguntaImpostor = info.perguntaImpostor;
        } else if (!this.perguntaImpostor && info.isImp && info.card) {
          this.perguntaImpostor = info.card;
        }
      }
    }

    this._cartasPrivadas = {};
    this.players.forEach(p => {
      const cardInfo = assignedCardsMap[p.id];
      if (!cardInfo) return;

      if (p.isHost) {
        this.myCard = cardInfo.card;
        this.myHint = cardInfo.hint;
        this.myCardData = cardInfo;
        this.isPerguntaMode = !!cardInfo.isPerguntaMode;
        if (cardInfo.perguntaReal) this.perguntaReal = cardInfo.perguntaReal;
      } else {
        // Só vai o que a pessoa já vê na tela: nada de isImp, isDif ou pergunta real
        const msg = {
          type: "GAME_START_PRIVATE",
          card: cardInfo.card,
          hint: cardInfo.hint,
          isPerguntaMode: !!cardInfo.isPerguntaMode,
          mode: this.currentMode,
          startsPlayer: this.startsPlayer,
          tema: this.currentTema,
          timerDuration: this.timerDuration
        };
        this._cartasPrivadas[p.clientId] = msg;
        const conn = this.connections[p.id];
        if (conn && conn.open) conn.send(msg);
      }
    });

    this.broadcastSeenUpdate();
    this.broadcastVotesUpdate();
  },

  submitAnswer(answer) {
    const text = String(answer || "").trim();
    this.mySubmittedAnswer = text;
    if (!this.playerAnswers) this.playerAnswers = {};
    this.playerAnswers[this.playerName] = text;

    if (this.isHost) {
      this.broadcast({
        type: "ANSWERS_UPDATE",
        answers: this.playerAnswers
      });
      if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineAnswersUpdate === "function") {
        HubGame.onOnlineAnswersUpdate(this.playerAnswers);
      }
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({
        type: "SUBMIT_ANSWER",
        playerName: this.playerName,
        answer: text
      });
    }
  },

  hostShowOfficialQuestion(questionText) {
    this.gameState = "question_revealed";
    this.officialQuestion = questionText;
    this.broadcast({
      type: "SHOW_OFFICIAL_QUESTION",
      question: questionText,
      answers: this.playerAnswers
    });
  },

  hostRevealGame() {
    this.gameState = "revealed";
    const payload = {
      type: "GAME_REVEAL",
      table: this.tableResults,
      perguntaImpostor: this.perguntaImpostor || "",
      perguntaReal: this.perguntaReal || ""
    };
    this.broadcast(payload);
    if (typeof HubGame !== "undefined" && typeof HubGame.onOnlineGameRevealed === "function") {
      HubGame.onOnlineGameRevealed(payload);
    }
  },

  hostBackToLobby() {
    this.gameState = "lobby";
    this._cartasPrivadas = {};
    this._removerAusentes();
    this.myCard = null;
    this.myHint = null;
    this.myCardData = null;
    this.isPerguntaMode = false;
    this.perguntaReal = "";
    this.perguntaImpostor = "";
    this.officialQuestion = null;
    this.tableResults = null;
    this.seenMap = {};
    this.votes = {};
    this.votingOpen = false;
    this.playerAnswers = {};
    this.mySubmittedAnswer = "";
    this.broadcast({
      type: "BACK_TO_LOBBY"
    });
  },

  // Sair da sala de forma limpa (sem chamar HubGame.showScreen para evitar recursão)
  leaveRoom() {
    this._clearConnectTimeout();
    this._clearHeartbeat();
    if (!this.isHost && this.hostConn && this.hostConn.open) {
      try { this.hostConn.send({ type: "LEAVE_ROOM" }); } catch (e) {}
    }
    this._cartasPrivadas = {};
    this.isConnecting = false;
    this.isOnline = false;
    this._destroyPeer();
    this.isHost = false;
    this.roomPin = null;
    this.connections = {};
    this.hostConn = null;
    this.players = [];
    this.gameState = "lobby";
    this.currentMode = "impostor";
    this.currentTema = null;
    this.startsPlayer = "";
    this.usaDica = true;
    this.hintType = "word";
    this.timerDuration = 120;
    this.seenMap = {};
    this.votes = {};
    this.votingOpen = false;
    this.myCard = null;
    this.myHint = null;
    this.myCardData = null;
    this.isPerguntaMode = false;
    this.perguntaReal = "";
    this.perguntaImpostor = "";
    this.officialQuestion = null;
    this.tableResults = null;
    this.playerAnswers = {};
    this.mySubmittedAnswer = "";
    this._lastChatAt = {};
    this.updateTopBadge();
  }
};

if (typeof window !== "undefined") {
  window.HubOnline = HubOnline;
}
