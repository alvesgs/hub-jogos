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
  // Estado dos filtros por streaming/plataforma: { [themeName]: { [platformKey]: boolean } }
  platformFiltersState: {},
  // Modo de filtro por tema: { [themeName]: "passages" | "books" | "platforms" }
  themeFilterMode: {},
  // Estado do filtro do modo Misto: { [themeName]: boolean }
  mistoState: {},
  // Filtro de popularidade ("Só palavras mais famosas"): { [themeName | "Misto"]: boolean }
  famousOnlyState: {},

  init() {
    if (typeof THEME_DATABASE === "undefined") {
      console.warn("THEME_DATABASE ainda não carregado.");
      return;
    }

    this.famousOnlyState = { Misto: false };

    // 1. Inicializa todas as subcategorias, livros, streamings e o Misto como true por padrão
    Object.keys(THEME_DATABASE).forEach(themeName => {
      this.filtersState[themeName] = {};
      this.mistoState[themeName] = true;
      this.famousOnlyState[themeName] = false;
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
      const platforms = themeObj ? themeObj.platforms : null;
      if (platforms) {
        this.platformFiltersState[themeName] = {};
        if (!this.themeFilterMode[themeName]) this.themeFilterMode[themeName] = "passages";
        Object.keys(platforms).forEach(platKey => {
          this.platformFiltersState[themeName][platKey] = true;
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

    // 2c. Carrega configurações salvas de streamings/plataformas
    try {
      const savedPlatforms = localStorage.getItem("hub_game_platform_filters");
      if (savedPlatforms) {
        const parsedPlat = JSON.parse(savedPlatforms);
        Object.keys(parsedPlat).forEach(tName => {
          if (this.platformFiltersState[tName] && parsedPlat[tName]) {
            Object.keys(parsedPlat[tName]).forEach(platKey => {
              if (this.platformFiltersState[tName].hasOwnProperty(platKey)) {
                this.platformFiltersState[tName][platKey] = Boolean(parsedPlat[tName][platKey]);
              }
            });
            if (!Object.values(this.platformFiltersState[tName]).some(Boolean)) {
              Object.keys(this.platformFiltersState[tName]).forEach(platKey => {
                this.platformFiltersState[tName][platKey] = true;
              });
            }
          }
        });
      }
    } catch (e) {
      console.warn("Não foi possível carregar os filtros de streaming:", e);
    }

    try {
      const savedModes = localStorage.getItem("hub_game_filter_modes");
      if (savedModes) {
        const parsedModes = JSON.parse(savedModes);
        Object.keys(parsedModes).forEach(tName => {
          if (this.hasBooks(tName) && (parsedModes[tName] === "books" || parsedModes[tName] === "passages")) {
            this.themeFilterMode[tName] = parsedModes[tName];
          } else if (this.hasPlatforms(tName) && (parsedModes[tName] === "platforms" || parsedModes[tName] === "passages")) {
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

    // 4. Carrega filtro "Só palavras mais famosas" por tema e no Misto
    try {
      const savedFamous = localStorage.getItem("hub_game_famous_only");
      if (savedFamous) {
        const parsedFamous = JSON.parse(savedFamous);
        Object.keys(parsedFamous).forEach(key => {
          if (this.famousOnlyState.hasOwnProperty(key)) {
            this.famousOnlyState[key] = Boolean(parsedFamous[key]);
          }
        });
      }
    } catch (e) {
      console.warn("Não foi possível carregar o filtro de palavras famosas:", e);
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

  savePlatforms() {
    try {
      localStorage.setItem("hub_game_platform_filters", JSON.stringify(this.platformFiltersState));
    } catch (e) {
      console.warn("Não foi possível salvar os filtros de streaming:", e);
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

  saveFamousOnly() {
    try {
      localStorage.setItem("hub_game_famous_only", JSON.stringify(this.famousOnlyState));
    } catch (e) {
      console.warn("Não foi possível salvar o filtro de palavras famosas:", e);
    }
  },

  isFamousOnly(themeName) {
    if (!themeName) return false;
    return Boolean(this.famousOnlyState && this.famousOnlyState[themeName]);
  },

  setFamousOnly(themeName, enabled) {
    if (!themeName) return false;
    if (!this.famousOnlyState) this.famousOnlyState = {};
    this.famousOnlyState[themeName] = Boolean(enabled);
    this.saveFamousOnly();
    return this.famousOnlyState[themeName];
  },

  toggleFamousOnly(themeName) {
    return this.setFamousOnly(themeName, !this.isFamousOnly(themeName));
  },

  getCategoryItemCount(themeName, key, mode) {
    const themeObj = (typeof THEME_DATABASE !== "undefined") ? THEME_DATABASE[themeName] : null;
    if (!themeObj) return 0;
    const onlyFamous = this.isFamousOnly(themeName);
    const activeMode = mode || this.getThemeFilterMode(themeName);
    if (themeObj._loaded && Array.isArray(themeObj.items) && themeObj.items.length) {
      const field = activeMode === "books" ? "book" : (activeMode === "platforms" ? "platform" : "sub");
      const matching = themeObj.items.filter(it => it[field] === key);
      if (!onlyFamous) return matching.length;
      const famousMatching = matching.filter(it => it.famous === true);
      return famousMatching.length > 0 ? famousMatching.length : matching.length;
    }
    if (activeMode === "books") {
      if (onlyFamous && themeObj.famousBookCounts && themeObj.famousBookCounts[key] > 0) {
        return themeObj.famousBookCounts[key];
      }
      return (themeObj.bookCounts && themeObj.bookCounts[key]) || 0;
    }
    if (activeMode === "platforms") {
      if (onlyFamous && themeObj.famousPlatformCounts && themeObj.famousPlatformCounts[key] > 0) {
        return themeObj.famousPlatformCounts[key];
      }
      return (themeObj.platformCounts && themeObj.platformCounts[key]) || 0;
    }
    if (onlyFamous && themeObj.famousSubCounts && themeObj.famousSubCounts[key] > 0) {
      return themeObj.famousSubCounts[key];
    }
    return (themeObj.subCounts && themeObj.subCounts[key]) || 0;
  },

  hasBooks(themeName) {
    return Boolean(
      typeof THEME_DATABASE !== "undefined" &&
      THEME_DATABASE[themeName] &&
      THEME_DATABASE[themeName].books &&
      Object.keys(THEME_DATABASE[themeName].books).length > 0
    );
  },

  hasPlatforms(themeName) {
    return Boolean(
      typeof THEME_DATABASE !== "undefined" &&
      THEME_DATABASE[themeName] &&
      THEME_DATABASE[themeName].platforms &&
      Object.keys(THEME_DATABASE[themeName].platforms).length > 0
    );
  },

  getThemeFilterMode(themeName) {
    if (this.hasBooks(themeName) && this.themeFilterMode[themeName] === "books") {
      return "books";
    }
    if (this.hasPlatforms(themeName) && this.themeFilterMode[themeName] === "platforms") {
      return "platforms";
    }
    return "passages";
  },

  setThemeFilterMode(themeName, mode) {
    if (!this.hasBooks(themeName) && !this.hasPlatforms(themeName)) return;
    let nextMode = "passages";
    if (mode === "books" && this.hasBooks(themeName)) nextMode = "books";
    else if (mode === "platforms" && this.hasPlatforms(themeName)) nextMode = "platforms";
    this.themeFilterMode[themeName] = nextMode;
    this.ensureAtLeastOne(themeName);
    this.saveFilterModes();
  },

  isPlatformActive(themeName, platKey) {
    if (this.platformFiltersState[themeName] && this.platformFiltersState[themeName].hasOwnProperty(platKey)) {
      return this.platformFiltersState[themeName][platKey];
    }
    return true;
  },

  togglePlatformFilter(themeName, platKey) {
    if (!this.platformFiltersState[themeName] || !this.platformFiltersState[themeName].hasOwnProperty(platKey)) {
      return false;
    }
    const current = this.platformFiltersState[themeName];
    current[platKey] = !current[platKey];
    if (Object.values(current).filter(Boolean).length > 0) {
      this.savePlatforms();
    }
    return true;
  },

  clearAllPlatforms(themeName) {
    if (!this.platformFiltersState[themeName]) return;
    Object.keys(this.platformFiltersState[themeName]).forEach(platKey => {
      this.platformFiltersState[themeName][platKey] = false;
    });
  },

  selectAllPlatforms(themeName) {
    if (!this.platformFiltersState[themeName]) return;
    Object.keys(this.platformFiltersState[themeName]).forEach(platKey => {
      this.platformFiltersState[themeName][platKey] = true;
    });
    this.savePlatforms();
  },

  ensureAtLeastOnePlatform(themeName) {
    if (!this.platformFiltersState[themeName]) return;
    if (!Object.values(this.platformFiltersState[themeName]).some(Boolean)) {
      this.selectAllPlatforms(themeName);
    }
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

  // Desmarca todos os itens do modo atual (passagens, livros ou streamings)
  clearAll(themeName) {
    const mode = this.getThemeFilterMode(themeName);
    if (mode === "books") {
      this.clearAllBooks(themeName);
      return;
    }
    if (mode === "platforms") {
      this.clearAllPlatforms(themeName);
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
    const mode = this.getThemeFilterMode(themeName);
    if (mode === "books") {
      this.ensureAtLeastOneBook(themeName);
      return;
    }
    if (mode === "platforms") {
      this.ensureAtLeastOnePlatform(themeName);
      return;
    }
    if (!this.filtersState[themeName]) return;
    const hasActive = Object.values(this.filtersState[themeName]).some(Boolean);
    if (!hasActive) {
      this.selectAll(themeName);
    }
  },

  // Seleciona todos os itens do modo atual (passagens, livros ou streamings)
  selectAll(themeName) {
    const mode = this.getThemeFilterMode(themeName);
    if (mode === "books") {
      this.selectAllBooks(themeName);
      return;
    }
    if (mode === "platforms") {
      this.selectAllPlatforms(themeName);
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
  getWordsForTheme(themeName, forceFamous = false) {
    if (themeName === "Misto") {
      const mistoFamous = Boolean(forceFamous || this.isFamousOnly("Misto"));
      let mixedPool = [];
      Object.keys(THEME_DATABASE).forEach(tName => {
        if (this.isMistoThemeActive(tName)) {
          mixedPool = mixedPool.concat(this.getWordsForTheme(tName, mistoFamous));
        }
      });
      return mixedPool;
    }

    const themeObj = THEME_DATABASE[themeName];
    if (!themeObj) return [];

    const mode = this.getThemeFilterMode(themeName);
    let baseItems;
    if (mode === "books") {
      const bookFilters = this.bookFiltersState[themeName] || {};
      baseItems = themeObj.items.filter(it => bookFilters[it.book] !== false);
    } else if (mode === "platforms") {
      const platFilters = this.platformFiltersState[themeName] || {};
      baseItems = themeObj.items.filter(it => platFilters[it.platform] !== false);
    } else {
      const currentFilters = this.filtersState[themeName] || {};
      baseItems = themeObj.items.filter(it => currentFilters[it.sub] !== false);
    }

    const onlyFamous = Boolean(forceFamous || this.isFamousOnly(themeName));
    if (onlyFamous) {
      const famousItems = baseItems.filter(it => it.famous === true);
      if (famousItems.length > 0) {
        return famousItems.map(it => it.name);
      }
    }
    return baseItems.map(it => it.name);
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
  getActiveWordsCount(themeName, forceFamous = false) {
    if (themeName === "Misto") {
      if (typeof THEME_DATABASE === "undefined") return 0;
      const mistoFamous = Boolean(forceFamous || this.isFamousOnly("Misto"));
      return Object.keys(THEME_DATABASE).reduce((acc, tName) => {
        return acc + (this.isMistoThemeActive(tName) ? this.getActiveWordsCount(tName, mistoFamous) : 0);
      }, 0);
    }

    const themeObj = (typeof THEME_DATABASE !== "undefined") ? THEME_DATABASE[themeName] : null;
    if (!themeObj) return 0;

    const onlyFamous = Boolean(forceFamous || this.isFamousOnly(themeName));

    if (themeObj._loaded && Array.isArray(themeObj.items) && themeObj.items.length) {
      return this.getWordsForTheme(themeName, onlyFamous).length;
    }

    const mode = this.getThemeFilterMode(themeName);
    if (mode === "books" && themeObj.bookCounts) {
      const bookFilters = this.bookFiltersState[themeName] || {};
      const countsMap = (onlyFamous && themeObj.famousBookCounts) ? themeObj.famousBookCounts : themeObj.bookCounts;
      const sum = Object.keys(themeObj.bookCounts).reduce((acc, bk) => {
        return acc + (bookFilters[bk] !== false ? (countsMap[bk] || 0) : 0);
      }, 0);
      if (sum > 0 || !onlyFamous) return sum;
      return Object.keys(themeObj.bookCounts).reduce((acc, bk) => {
        return acc + (bookFilters[bk] !== false ? themeObj.bookCounts[bk] : 0);
      }, 0);
    }
    if (mode === "platforms" && themeObj.platformCounts) {
      const platFilters = this.platformFiltersState[themeName] || {};
      const countsMap = (onlyFamous && themeObj.famousPlatformCounts) ? themeObj.famousPlatformCounts : themeObj.platformCounts;
      const sum = Object.keys(themeObj.platformCounts).reduce((acc, pk) => {
        return acc + (platFilters[pk] !== false ? (countsMap[pk] || 0) : 0);
      }, 0);
      if (sum > 0 || !onlyFamous) return sum;
      return Object.keys(themeObj.platformCounts).reduce((acc, pk) => {
        return acc + (platFilters[pk] !== false ? themeObj.platformCounts[pk] : 0);
      }, 0);
    }

    if (themeObj.subCounts) {
      const currentFilters = this.filtersState[themeName] || {};
      const countsMap = (onlyFamous && themeObj.famousSubCounts) ? themeObj.famousSubCounts : themeObj.subCounts;
      const sum = Object.keys(themeObj.subCounts).reduce((acc, sk) => {
        return acc + (currentFilters[sk] !== false ? (countsMap[sk] || 0) : 0);
      }, 0);
      if (sum > 0 || !onlyFamous) return sum;
      return Object.keys(themeObj.subCounts).reduce((acc, sk) => {
        return acc + (currentFilters[sk] !== false ? themeObj.subCounts[sk] : 0);
      }, 0);
    }

    if (onlyFamous && typeof themeObj.famousCount === "number" && themeObj.famousCount > 0) {
      return themeObj.famousCount;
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
