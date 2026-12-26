/**
 * HUB DE JOGOS - MÓDULO DE FILTROS UNIVERSAL
 * Permite filtrar subcategorias em TODOS os temas do jogo.
 * Salva automaticamente as preferências no localStorage.
 */

const GameFilters = {
  // Estado dos filtros: { [themeName]: { [subKey]: boolean } }
  filtersState: {},
  // Estado do filtro do modo Misto: { [themeName]: boolean }
  mistoState: {},

  init() {
    if (typeof THEME_DATABASE === "undefined") {
      console.warn("THEME_DATABASE ainda não carregado.");
      return;
    }

    // 1. Inicializa todas as subcategorias de todos os temas e o Misto como true por padrão
    Object.keys(THEME_DATABASE).forEach(themeName => {
      this.filtersState[themeName] = {};
      this.mistoState[themeName] = true;
      const themeObj = THEME_DATABASE[themeName];
      const subs = themeObj ? themeObj.subcategories : null;
      if (subs) {
        Object.keys(subs).forEach(subKey => {
          this.filtersState[themeName][subKey] = true;
        });
      }
    });

    // 2. Carrega configurações salvas do localStorage
    try {
      const saved = localStorage.getItem("hub_game_all_filters");
      if (saved) {
        const parsed = JSON.parse(saved);
        Object.keys(parsed).forEach(tName => {
          if (this.filtersState[tName] && parsed[tName]) {
            Object.keys(parsed[tName]).forEach(subKey => {
              if (this.filtersState[tName].hasOwnProperty(subKey)) {
                this.filtersState[tName][subKey] = Boolean(parsed[tName][subKey]);
              }
            });
            // Se nenhuma subcategoria válida ficou ativa, reativa todas por segurança
            const hasActive = Object.values(this.filtersState[tName]).some(Boolean);
            if (!hasActive) {
              this.selectAll(tName);
            }
          }
        });
      }
    } catch (e) {
      console.warn("Não foi possível carregar os filtros salvos:", e);
    }

    // 3. Carrega filtro de temas do modo Misto
    try {
      const savedMisto = localStorage.getItem("hub_game_misto_filters");
      if (savedMisto) {
        const parsedMisto = JSON.parse(savedMisto);
        Object.keys(parsedMisto).forEach(tName => {
          if (this.mistoState.hasOwnProperty(tName)) {
            this.mistoState[tName] = Boolean(parsedMisto[tName]);
          }
        });
        if (!Object.values(this.mistoState).some(Boolean)) {
          this.selectAllMisto();
        }
      }
    } catch (e) {
      console.warn("Não foi possível carregar os filtros do Misto:", e);
    }
  },

  save() {
    try {
      localStorage.setItem("hub_game_all_filters", JSON.stringify(this.filtersState));
    } catch (e) {
      console.warn("Não foi possível salvar os filtros:", e);
    }
  },

  saveMisto() {
    try {
      localStorage.setItem("hub_game_misto_filters", JSON.stringify(this.mistoState));
    } catch (e) {
      console.warn("Não foi possível salvar os filtros do Misto:", e);
    }
  },

  isMistoThemeActive(themeName) {
    if (this.mistoState && this.mistoState.hasOwnProperty(themeName)) {
      return this.mistoState[themeName];
    }
    return true;
  },

  toggleMistoTheme(themeName) {
    if (!this.mistoState || !this.mistoState.hasOwnProperty(themeName)) {
      return false;
    }
    this.mistoState[themeName] = !this.mistoState[themeName];
    const activeCount = Object.values(this.mistoState).filter(Boolean).length;
    if (activeCount > 0) {
      this.saveMisto();
    }
    return true;
  },

  clearAllMisto() {
    Object.keys(this.mistoState).forEach(tName => {
      this.mistoState[tName] = false;
    });
  },

  selectAllMisto() {
    Object.keys(this.mistoState).forEach(tName => {
      this.mistoState[tName] = true;
    });
    this.saveMisto();
  },

  ensureAtLeastOneMisto() {
    if (!Object.values(this.mistoState).some(Boolean)) {
      this.selectAllMisto();
    }
  },

  getActiveMistoThemes() {
    if (typeof THEME_DATABASE === "undefined") return [];
    return Object.keys(THEME_DATABASE).filter(tName => this.isMistoThemeActive(tName));
  },

  getActiveMistoThemesCount() {
    return this.getActiveMistoThemes().length;
  },

  // Alterna o status de uma subcategoria (só persiste no localStorage quando >= 1 ativa)
  toggleFilter(themeName, subKey) {
    if (!this.filtersState[themeName] || !this.filtersState[themeName].hasOwnProperty(subKey)) {
      return false;
    }

    const currentThemeFilters = this.filtersState[themeName];
    currentThemeFilters[subKey] = !currentThemeFilters[subKey];

    const activeCount = Object.values(currentThemeFilters).filter(Boolean).length;
    if (activeCount > 0) {
      this.save();
    }
    return true;
  },

  // Desmarca todas as subcategorias na tela para facilitar escolher apenas algumas
  clearAll(themeName) {
    if (this.filtersState[themeName]) {
      Object.keys(this.filtersState[themeName]).forEach(subKey => {
        this.filtersState[themeName][subKey] = false;
      });
    }
  },

  // Garante ao menos uma subcategoria ativa ao sair da tela de filtro sem escolher
  ensureAtLeastOne(themeName) {
    if (!this.filtersState[themeName]) return;
    const hasActive = Object.values(this.filtersState[themeName]).some(Boolean);
    if (!hasActive) {
      this.selectAll(themeName);
    }
  },

  // Seleciona todas as subcategorias de um tema
  selectAll(themeName) {
    if (this.filtersState[themeName]) {
      Object.keys(this.filtersState[themeName]).forEach(subKey => {
        this.filtersState[themeName][subKey] = true;
      });
      this.save();
    }
  },

  // Verifica se uma subcategoria está ativa
  isSubActive(themeName, subKey) {
    if (this.filtersState[themeName] && this.filtersState[themeName].hasOwnProperty(subKey)) {
      return this.filtersState[themeName][subKey];
    }
    return true;
  },

  // Retorna as palavras ativas de um tema conforme os filtros selecionados
  getWordsForTheme(themeName) {
    if (themeName === "Misto") {
      let mixedPool = [];
      Object.keys(THEME_DATABASE).forEach(tName => {
        if (this.isMistoThemeActive(tName)) {
          mixedPool = mixedPool.concat(this.getWordsForTheme(tName));
        }
      });
      return mixedPool;
    }

    const themeObj = THEME_DATABASE[themeName];
    if (!themeObj) return [];

    const currentFilters = this.filtersState[themeName] || {};
    return themeObj.items
      .filter(it => currentFilters[it.sub] !== false)
      .map(it => it.name);
  },

  // Retorna os pares de mímica válidos considerando as palavras ativas
  getPairsForTheme(themeName) {
    const validWords = new Set(this.getWordsForTheme(themeName));
    const rawPairs = PARES[themeName] || [];

    if (themeName === "Misto") {
      let allPairs = [];
      Object.keys(PARES).forEach(t => {
        if (this.isMistoThemeActive(t)) {
          allPairs = allPairs.concat(PARES[t]);
        }
      });
      return allPairs.filter(pair => {
        const parts = pair.split("|");
        return validWords.has(parts[0]) && validWords.has(parts[1]);
      });
    }

    return rawPairs.filter(pair => {
      const parts = pair.split("|");
      return validWords.has(parts[0]) && validWords.has(parts[1]);
    });
  },

  // Retorna a contagem de palavras ativas para um tema
  getActiveWordsCount(themeName) {
    return this.getWordsForTheme(themeName).length;
  },

  // Retorna as subcategorias de um tema
  getSubcategories(themeName) {
    if (THEME_DATABASE[themeName]) {
      return THEME_DATABASE[themeName].subcategories;
    }
    return {};
  }
};

// Inicializa automaticamente
GameFilters.init();
