/**
 * HUB DE JOGOS - MÓDULO SUPABASE (BANCO DE DADOS EM NUVEM)
 * Conexão direta com Supabase para carregamento dinâmico de palavras,
 * temas e perguntas invertidas.
 *
 * Benefícios:
 * - Sincronização em segundo plano via REST API nativo (fetch) sem bibliotecas pesadas.
 * - Cache automático no localStorage (funciona 100% offline mesmo sem internet).
 * - Atualizações dinâmicas: novas palavras ou perguntas cadastradas no Supabase
 *   aparecem instantaneamente para os jogadores sem necessidade de novo deploy!
 */

const HubSupabase = {
  url: "https://grjacmwxphvyklrbukvo.supabase.co/rest/v1",
  anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdyamFjbXd4cGh2eWtscmJ1a3ZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1OTEzOTAsImV4cCI6MjExMDE2NzM5MH0.64wOvckBQlIU07fxeHKZsayOtKAzaKqd2oe97j1Ttx4",
  ratingsUrl: "https://eqcgirysgnkrrcaweiqb.supabase.co/rest/v1",
  ratingsKey: "sb_publishable_Fe2uUS1SABXcemqqUDa4SQ_pPHjIYbx",
  ratingsQueueKey: "hub_hint_ratings_queue_v1",
  ratingsHistoryKey: "hub_hint_ratings_local_v1",
  isOnline: false,
  lastSync: null,
  cacheKey: "hub_supabase_cache_v2",

  getHeaders() {
    return {
      "apikey": this.anonKey,
      "Authorization": `Bearer ${this.anonKey}`,
      "Content-Type": "application/json"
    };
  },

  getRatingsHeaders() {
    return {
      "apikey": this.ratingsKey,
      "Content-Type": "application/json",
      "Prefer": "return=minimal"
    };
  },

  async init() {
    // 1. Aplica o cache salvo previamente no localStorage para disponibilidade instantânea
    this.loadFromCache();

    // 2. Busca dados atualizados da nuvem Supabase em segundo plano
    await this.syncFromCloud();

    // 3. Reenvia avaliações de dicas que ficaram na fila offline
    this.flushPendingHintRatings().catch(() => {});

    if (typeof window !== "undefined" && typeof window.addEventListener === "function" && !this._onlineFlushBound) {
      this._onlineFlushBound = true;
      window.addEventListener("online", () => {
        this.flushPendingHintRatings().catch(() => {});
      });
    }
  },

  _loadRatingsQueue() {
    try {
      const raw = localStorage.getItem(this.ratingsQueueKey);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  },

  _saveRatingsQueue(list) {
    try {
      localStorage.setItem(this.ratingsQueueKey, JSON.stringify((list || []).slice(-100)));
    } catch (e) {}
  },

  _recordLocalRating(row) {
    try {
      const raw = localStorage.getItem(this.ratingsHistoryKey);
      const arr = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(arr) ? arr : [];
      list.push(Object.assign({ saved_at: new Date().toISOString() }, row));
      localStorage.setItem(this.ratingsHistoryKey, JSON.stringify(list.slice(-300)));
    } catch (e) {}
  },

  normalizeHintRatingPayload(payload) {
    const stars = Math.round(Number(payload && payload.stars));
    const theme = String((payload && payload.theme) || "").trim().slice(0, 80);
    const word = String((payload && payload.word) || "").trim().slice(0, 120);
    const hintText = String((payload && payload.hint_text) || (payload && payload.hint) || "").trim().slice(0, 240);
    const hintType = (payload && payload.hint_type) === "phrase" ? "phrase" : "word";
    const rawLevel = String((payload && payload.hint_level) || "medio");
    const hintLevel = ["dificil", "medio", "facil"].includes(rawLevel) ? rawLevel : "medio";
    const gameMode = (payload && payload.game_mode) === "duplas" ? "duplas" : "impostor";
    const environment = (payload && payload.environment) === "online" ? "online" : "offline";
    const allowedTags = ["equilibrada", "muito_facil", "muito_dificil", "nao_faz_sentido"];
    const tagRaw = payload && payload.feedback_tag ? String(payload.feedback_tag) : null;
    const feedbackTag = allowedTags.includes(tagRaw) ? tagRaw : null;
    const subRaw = payload && payload.sub ? String(payload.sub).trim().slice(0, 60) : null;
    const roundUid = payload && payload.round_uid ? String(payload.round_uid).trim().slice(0, 64) : null;

    if (!theme || !word || !hintText || !(stars >= 1 && stars <= 5)) {
      return null;
    }

    return {
      theme,
      sub: subRaw || null,
      word,
      hint_text: hintText,
      hint_type: hintType,
      hint_level: hintLevel,
      game_mode: gameMode,
      environment,
      stars,
      feedback_tag: feedbackTag,
      app_version: "v2.8",
      round_uid: roundUid
    };
  },

  async submitHintRating(payload) {
    const row = this.normalizeHintRatingPayload(payload);
    if (!row) return { ok: false, synced: false, error: "invalid_payload" };

    this._recordLocalRating(row);

    try {
      if (typeof fetch !== "function") throw new Error("fetch_unavailable");
      const res = await fetch(`${this.ratingsUrl}/hint_ratings`, {
        method: "POST",
        headers: this.getRatingsHeaders(),
        body: JSON.stringify(row)
      });
      if (res.ok || res.status === 409) {
        return { ok: true, synced: true, duplicate: res.status === 409 };
      }
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      const q = this._loadRatingsQueue();
      const exists = row.round_uid && q.some(x => x.round_uid === row.round_uid && x.hint_text === row.hint_text);
      if (!exists) {
        q.push(row);
        this._saveRatingsQueue(q);
      }
      return { ok: true, synced: false, queued: true };
    }
  },

  async flushPendingHintRatings() {
    const queue = this._loadRatingsQueue();
    if (!queue.length || typeof fetch !== "function") return 0;
    const remaining = [];
    let sent = 0;
    for (let i = 0; i < queue.length; i++) {
      const row = queue[i];
      try {
        const res = await fetch(`${this.ratingsUrl}/hint_ratings`, {
          method: "POST",
          headers: this.getRatingsHeaders(),
          body: JSON.stringify(row)
        });
        if (res.ok || res.status === 409) {
          sent++;
        } else {
          remaining.push(row);
        }
      } catch (e) {
        remaining.push(row);
      }
    }
    this._saveRatingsQueue(remaining);
    return sent;
  },

  loadFromCache() {
    try {
      const raw = localStorage.getItem(this.cacheKey);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && data.perguntas && data.perguntas.length) {
        this.applyPerguntas(data.perguntas);
      }
      if (data && data.pares) {
        this.applyPares(data.pares);
      }
      this.lastSync = data.timestamp || null;
      this.updateStatusBadge(true);
    } catch (e) {
      console.warn("HubSupabase: Falha ao carregar cache local:", e);
    }
  },

  async syncFromCloud() {
    try {
      // 1. Busca perguntas invertidas atualizadas do Supabase
      const resP = await fetch(`${this.url}/hub_perguntas?select=tema,pergunta,impostor&order=id.asc`, {
        headers: this.getHeaders()
      });
      let perguntasNovas = [];
      if (resP.ok) {
        perguntasNovas = await resP.json();
        if (perguntasNovas && perguntasNovas.length) {
          this.applyPerguntas(perguntasNovas);
          this.isOnline = true;
        }
      }

      // 2. Busca pares atualizados do Supabase
      let paresList = [];
      try {
        const resPares = await fetch(`${this.url}/hub_pares?select=tema,pares`, {
          headers: this.getHeaders()
        });
        if (resPares.ok) {
          paresList = await resPares.json();
          if (paresList && paresList.length) {
            this.applyPares(paresList);
          }
        }
      } catch (e) {
        // Pares opcionais
      }

      // 3. Salva no localStorage para uso offline instantâneo
      const cacheData = {
        timestamp: Date.now(),
        perguntas: typeof PERGUNTAS_INVERTIDAS !== "undefined" ? PERGUNTAS_INVERTIDAS : perguntasNovas,
        pares: paresList
      };
      localStorage.setItem(this.cacheKey, JSON.stringify(cacheData));
      this.lastSync = cacheData.timestamp;
      this.updateStatusBadge(true);

      console.log(`☁️ Supabase conectado! (${typeof PERGUNTAS_INVERTIDAS !== 'undefined' ? PERGUNTAS_INVERTIDAS.length : 0} perguntas ativas)`);
    } catch (err) {
      console.log("HubSupabase: Modo offline ativo (usando banco local):", err.message);
      this.updateStatusBadge(false);
    }
  },

  applyPerguntas(perguntasNovas) {
    if (!perguntasNovas || !perguntasNovas.length) return;
    if (typeof PERGUNTAS_INVERTIDAS === "undefined") {
      window.PERGUNTAS_INVERTIDAS = [];
    }

    const existingSet = new Set(PERGUNTAS_INVERTIDAS.map(p => (p.pergunta || "").trim().toLowerCase()));
    let adicionadas = 0;
    perguntasNovas.forEach(p => {
      const chave = (p.pergunta || "").trim().toLowerCase();
      if (!existingSet.has(chave)) {
        PERGUNTAS_INVERTIDAS.push({
          tema: p.tema || "Geral",
          pergunta: p.pergunta,
          impostor: p.impostor
        });
        existingSet.add(chave);
        adicionadas++;
      }
    });

    if (adicionadas > 0) {
      console.log(`☁️ HubSupabase: +${adicionadas} perguntas sincronizadas da nuvem!`);
    }
  },

  applyPares(paresList) {
    if (!paresList || !paresList.length || typeof PARES === "undefined") return;
    paresList.forEach(item => {
      if (item.tema && item.pares) {
        PARES[item.tema] = item.pares;
      }
    });
  },

  updateStatusBadge(connected) {
    const badge = document.getElementById("supabase-status");
    if (!badge) return;
    if (connected) {
      badge.textContent = "☁️ Supabase";
      badge.title = "Conectado ao Supabase (Sincronizado)";
      badge.style.color = "#27ae60";
    } else {
      badge.textContent = "⚡ Offline";
      badge.title = "Modo Offline ativo (Banco local)";
      badge.style.color = "var(--mut)";
    }
  }
};

// Inicialização automática
if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => HubSupabase.init());
  } else {
    HubSupabase.init();
  }
}
