/**
 * HUB DE JOGOS - MÓDULO DE FILTROS UNIVERSAL
 * Permite filtrar subcategorias em TODOS os temas do jogo.
 * Salva automaticamente as preferências no localStorage.
 */

const GameFilters = {
  // Estado dos filtros: { [themeName]: { [subKey]: boolean } }
  filtersState: {},
  // Estado dos filtros por livro: { [themeName]: { [bookKey]: boolean } }
  bookFiltersState: {},
  // Modo de filtro por tema: { [themeName]: "passages" | "books" }
  themeFilterMode: {},
  // Estado do filtro do modo Misto: { [themeName]: boolean }
  mistoState: {},

  init() {
    if (typeof THEME_DATABASE === "undefined") {
      console.warn("THEME_DATABASE ainda não carregado.");
      return;
    }

    // 1. Inicializa todas as subcategorias, livros e o Misto como true por padrão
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
      const books = themeObj ? themeObj.books : null;
      if (books) {
        this.bookFiltersState[themeName] = {};
        this.themeFilterMode[themeName] = "passages";
        Object.keys(books).forEach(bookKey => {
          this.bookFiltersState[themeName][bookKey] = true;
        });
      }
    });

    // 2. Carrega configurações salvas de subcategorias do localStorage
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
              Object.keys(this.filtersState[tName]).forEach(subKey => {
                this.filtersState[tName][subKey] = true;
              });
            }
          }
        });
      }
    } catch (e) {
      console.warn("Não foi possível carregar os filtros salvos:", e);
    }

    // 2b. Carrega configurações salvas de livros e modo (passagens vs livros)
    try {
      const savedBooks = localStorage.getItem("hub_game_book_filters");
      if (savedBooks) {
        const parsedBooks = JSON.parse(savedBooks);
        Object.keys(parsedBooks).forEach(tName => {
          if (this.bookFiltersState[tName] && parsedBooks[tName]) {
            Object.keys(parsedBooks[tName]).forEach(bookKey => {
              if (this.bookFiltersState[tName].hasOwnProperty(bookKey)) {
                this.bookFiltersState[tName][bookKey] = Boolean(parsedBooks[tName][bookKey]);
              }
            });
            if (!Object.values(this.bookFiltersState[tName]).some(Boolean)) {
              Object.keys(this.bookFiltersState[tName]).forEach(bookKey => {
                this.bookFiltersState[tName][bookKey] = true;
              });
            }
          }
        });
      }
    } catch (e) {
      console.warn("Não foi possível carregar os filtros de livros:", e);
    }

    try {
      const savedModes = localStorage.getItem("hub_game_filter_modes");
      if (savedModes) {
        const parsedModes = JSON.parse(savedModes);
        Object.keys(parsedModes).forEach(tName => {
          if (this.hasBooks(tName) && (parsedModes[tName] === "books" || parsedModes[tName] === "passages")) {
            this.themeFilterMode[tName] = parsedModes[tName];
          }
        });
      }
    } catch (e) {
      console.warn("Não foi possível carregar modos de filtro:", e);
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

  saveBooks() {
    try {
      localStorage.setItem("hub_game_book_filters", JSON.stringify(this.bookFiltersState));
    } catch (e) {
      console.warn("Não foi possível salvar os filtros de livros:", e);
    }
  },

  saveFilterModes() {
    try {
      localStorage.setItem("hub_game_filter_modes", JSON.stringify(this.themeFilterMode));
    } catch (e) {
      console.warn("Não foi possível salvar os modos de filtro:", e);
    }
  },

  saveMisto() {
    try {
      localStorage.setItem("hub_game_misto_filters", JSON.stringify(this.mistoState));
    } catch (e) {
      console.warn("Não foi possível salvar os filtros do Misto:", e);
    }
  },

  hasBooks(themeName) {
    return Boolean(
      typeof THEME_DATABASE !== "undefined" &&
      THEME_DATABASE[themeName] &&
      THEME_DATABASE[themeName].books &&
      Object.keys(THEME_DATABASE[themeName].books).length > 0
    );
  },

  getThemeFilterMode(themeName) {
    if (this.hasBooks(themeName) && this.themeFilterMode[themeName] === "books") {
      return "books";
    }
    return "passages";
  },

  setThemeFilterMode(themeName, mode) {
    if (!this.hasBooks(themeName)) return;
    const nextMode = mode === "books" ? "books" : "passages";
    this.themeFilterMode[themeName] = nextMode;
    this.ensureAtLeastOne(themeName);
    this.saveFilterModes();
  },

  isBookActive(themeName, bookKey) {
    if (this.bookFiltersState[themeName] && this.bookFiltersState[themeName].hasOwnProperty(bookKey)) {
      return this.bookFiltersState[themeName][bookKey];
    }
    return true;
  },

  toggleBookFilter(themeName, bookKey) {
    if (!this.bookFiltersState[themeName] || !this.bookFiltersState[themeName].hasOwnProperty(bookKey)) {
      return false;
    }
    const current = this.bookFiltersState[themeName];
    current[bookKey] = !current[bookKey];
    if (Object.values(current).filter(Boolean).length > 0) {
      this.saveBooks();
    }
    return true;
  },

  clearAllBooks(themeName) {
    if (!this.bookFiltersState[themeName]) return;
    Object.keys(this.bookFiltersState[themeName]).forEach(bookKey => {
      this.bookFiltersState[themeName][bookKey] = false;
    });
  },

  selectAllBooks(themeName) {
    if (!this.bookFiltersState[themeName]) return;
    Object.keys(this.bookFiltersState[themeName]).forEach(bookKey => {
      this.bookFiltersState[themeName][bookKey] = true;
    });
    this.saveBooks();
  },

  ensureAtLeastOneBook(themeName) {
    if (!this.bookFiltersState[themeName]) return;
    if (!Object.values(this.bookFiltersState[themeName]).some(Boolean)) {
      this.selectAllBooks(themeName);
    }
  },

  getTestamentKeys(themeName, testament) {
    const themeObj = (typeof THEME_DATABASE !== "undefined") ? THEME_DATABASE[themeName] : null;
    if (!themeObj) return [];
    const mode = this.getThemeFilterMode(themeName);
    const map = mode === "books" ? (themeObj.books || {}) : (themeObj.subcategories || {});
    return Object.keys(map).filter(k => map[k] && map[k].testament === testament);
  },

  isTestamentAllActive(themeName, testament) {
    const keys = this.getTestamentKeys(themeName, testament);
    if (!keys.length) return false;
    const mode = this.getThemeFilterMode(themeName);
    const state = mode === "books" ? this.bookFiltersState[themeName] : this.filtersState[themeName];
    if (!state) return false;
    return keys.every(k => state[k] !== false);
  },

  isTestamentAnyActive(themeName, testament) {
    const keys = this.getTestamentKeys(themeName, testament);
    if (!keys.length) return false;
    const mode = this.getThemeFilterMode(themeName);
    const state = mode === "books" ? this.bookFiltersState[themeName] : this.filtersState[themeName];
    if (!state) return false;
    return keys.some(k => state[k] !== false);
  },

  toggleTestament(themeName, testament) {
    const keys = this.getTestamentKeys(themeName, testament);
    if (!keys.length) return false;
    const mode = this.getThemeFilterMode(themeName);
    const state = mode === "books" ? this.bookFiltersState[themeName] : this.filtersState[themeName];
    if (!state) return false;

    const allActive = keys.every(k => state[k] !== false);
    const nextVal = !allActive;
    keys.forEach(k => {
      state[k] = nextVal;
    });

    if (Object.values(state).some(Boolean)) {
      if (mode === "books") this.saveBooks();
      else this.save();
    }
    return true;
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

  // Desmarca todos os itens do modo atual (passagens ou livros)
  clearAll(themeName) {
    if (this.getThemeFilterMode(themeName) === "books") {
      this.clearAllBooks(themeName);
      return;
    }
    if (this.filtersState[themeName]) {
      Object.keys(this.filtersState[themeName]).forEach(subKey => {
        this.filtersState[themeName][subKey] = false;
      });
    }
  },

  // Garante ao menos um item ativo no modo atual ao sair da tela de filtro
  ensureAtLeastOne(themeName) {
    if (this.getThemeFilterMode(themeName) === "books") {
      this.ensureAtLeastOneBook(themeName);
      return;
    }
    if (!this.filtersState[themeName]) return;
    const hasActive = Object.values(this.filtersState[themeName]).some(Boolean);
    if (!hasActive) {
      this.selectAll(themeName);
    }
  },

  // Seleciona todos os itens do modo atual (passagens ou livros)
  selectAll(themeName) {
    if (this.getThemeFilterMode(themeName) === "books") {
      this.selectAllBooks(themeName);
      return;
    }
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

    if (this.getThemeFilterMode(themeName) === "books") {
      const bookFilters = this.bookFiltersState[themeName] || {};
      return themeObj.items
        .filter(it => bookFilters[it.book] !== false)
        .map(it => it.name);
    }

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

  // Retorna a contagem de palavras ativas para um tema (funciona mesmo antes do fetch do JSON)
  getActiveWordsCount(themeName) {
    if (themeName === "Misto") {
      if (typeof THEME_DATABASE === "undefined") return 0;
      return Object.keys(THEME_DATABASE).reduce((acc, tName) => {
        return acc + (this.isMistoThemeActive(tName) ? this.getActiveWordsCount(tName) : 0);
      }, 0);
    }

    const themeObj = (typeof THEME_DATABASE !== "undefined") ? THEME_DATABASE[themeName] : null;
    if (!themeObj) return 0;

    if (themeObj._loaded && Array.isArray(themeObj.items) && themeObj.items.length) {
      return this.getWordsForTheme(themeName).length;
    }

    if (this.getThemeFilterMode(themeName) === "books" && themeObj.bookCounts) {
      const bookFilters = this.bookFiltersState[themeName] || {};
      return Object.keys(themeObj.bookCounts).reduce((sum, bk) => {
        return sum + (bookFilters[bk] !== false ? themeObj.bookCounts[bk] : 0);
      }, 0);
    }

    if (themeObj.subCounts) {
      const currentFilters = this.filtersState[themeName] || {};
      return Object.keys(themeObj.subCounts).reduce((sum, sk) => {
        return sum + (currentFilters[sk] !== false ? themeObj.subCounts[sk] : 0);
      }, 0);
    }

    return themeObj.itemCount || 0;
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
