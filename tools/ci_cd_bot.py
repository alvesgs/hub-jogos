#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Robô de CI/CD para o Hub de Jogos (Python puro, zero dependências externas).

Modos de uso:
  1) Somente CI (validação de sintaxe, banco de dados e testes funcionais):
     python3 scripts/ci_cd_bot.py ci

  2) CI + CD (valida tudo e publica no Cloudflare Pages se o CI passar):
     CLOUDFLARE_API_TOKEN=... python3 scripts/ci_cd_bot.py deploy \\
       --account-id SEU_ACCOUNT_ID --project hub-jogos-preview \\
       --preview-url https://hub-jogos-preview.pages.dev

  3) Modo Robô Contínuo (monitora novos commits e roda CI/CD automaticamente):
     CLOUDFLARE_API_TOKEN=... python3 scripts/ci_cd_bot.py watch \\
       --interval 60 --deploy --account-id SEU_ACCOUNT_ID --project hub-jogos-preview
"""

import argparse
import base64
import json
import mimetypes
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# =====================================================================
# 1. BLAKE3 PURO EM PYTHON (para upload direto na API Cloudflare Pages)
# =====================================================================
_IV = [
    0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A,
    0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19,
]
_MSG_PERM = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8]
_CHUNK_START = 1 << 0
_CHUNK_END = 1 << 1
_PARENT = 1 << 2
_ROOT = 1 << 3
_BLOCK_LEN = 64
_CHUNK_LEN = 1024


def _rotr32(x, n):
    return ((x >> n) | ((x << (32 - n)) & 0xFFFFFFFF)) & 0xFFFFFFFF


def _g(state, a, b, c, d, mx, my):
    state[a] = (state[a] + state[b] + mx) & 0xFFFFFFFF
    state[d] = _rotr32(state[d] ^ state[a], 16)
    state[c] = (state[c] + state[d]) & 0xFFFFFFFF
    state[b] = _rotr32(state[b] ^ state[c], 12)
    state[a] = (state[a] + state[b] + my) & 0xFFFFFFFF
    state[d] = _rotr32(state[d] ^ state[a], 8)
    state[c] = (state[c] + state[d]) & 0xFFFFFFFF
    state[b] = _rotr32(state[b] ^ state[c], 7)


def _round(state, m):
    _g(state, 0, 4, 8, 12, m[0], m[1])
    _g(state, 1, 5, 9, 13, m[2], m[3])
    _g(state, 2, 6, 10, 14, m[4], m[5])
    _g(state, 3, 7, 11, 15, m[6], m[7])
    _g(state, 0, 5, 10, 15, m[8], m[9])
    _g(state, 1, 6, 11, 12, m[10], m[11])
    _g(state, 2, 7, 8, 13, m[12], m[13])
    _g(state, 3, 4, 9, 14, m[14], m[15])


def _compress(cv, block_words, counter, block_len, flags):
    state = [
        cv[0], cv[1], cv[2], cv[3], cv[4], cv[5], cv[6], cv[7],
        _IV[0], _IV[1], _IV[2], _IV[3],
        counter & 0xFFFFFFFF, (counter >> 32) & 0xFFFFFFFF,
        block_len, flags,
    ]
    m = list(block_words)
    for r in range(7):
        _round(state, m)
        if r < 6:
            m = [m[i] for i in _MSG_PERM]
    for i in range(8):
        state[i] ^= state[i + 8]
        state[i + 8] ^= cv[i]
    return state


def _words_from_bytes(b):
    b = b + b"\x00" * (_BLOCK_LEN - len(b))
    return list(struct.unpack("<16I", b))


def _chunk_output(chunk_bytes, chunk_counter):
    cv = list(_IV)
    if len(chunk_bytes) == 0:
        return (cv, _words_from_bytes(b""), chunk_counter, 0, _CHUNK_START | _CHUNK_END)
    offset = 0
    blocks_compressed = 0
    while offset + _BLOCK_LEN < len(chunk_bytes):
        block = chunk_bytes[offset:offset + _BLOCK_LEN]
        flags = _CHUNK_START if blocks_compressed == 0 else 0
        cv = _compress(cv, _words_from_bytes(block), chunk_counter, _BLOCK_LEN, flags)[:8]
        offset += _BLOCK_LEN
        blocks_compressed += 1
    last_block = chunk_bytes[offset:]
    flags = _CHUNK_END | (_CHUNK_START if blocks_compressed == 0 else 0)
    return (cv, _words_from_bytes(last_block), chunk_counter, len(last_block), flags)


def _parent_output(left_cv, right_cv):
    return (list(_IV), left_cv + right_cv, 0, _BLOCK_LEN, _PARENT)


def _output_cv(out):
    return _compress(*out)[:8]


def _output_root_bytes(out):
    cv, bw, ctr, bl, fl = out
    words = _compress(cv, bw, ctr, bl, fl | _ROOT)[:8]
    return struct.pack("<8I", *words)


def blake3_hex(data: bytes) -> str:
    cv_stack = []
    if len(data) == 0:
        return _output_root_bytes(_chunk_output(b"", 0)).hex()
    total_chunks = (len(data) + _CHUNK_LEN - 1) // _CHUNK_LEN
    for idx in range(total_chunks):
        chunk = data[idx * _CHUNK_LEN:(idx + 1) * _CHUNK_LEN]
        out = _chunk_output(chunk, idx)
        if idx == total_chunks - 1:
            while cv_stack:
                out = _parent_output(cv_stack.pop(), _output_cv(out))
            return _output_root_bytes(out).hex()
        new_cv = _output_cv(out)
        t = idx + 1
        while (t & 1) == 0:
            new_cv = _output_cv(_parent_output(cv_stack.pop(), new_cv))
            t >>= 1
        cv_stack.append(new_cv)
    raise RuntimeError("unreachable")


# =====================================================================
# 2. PIPELINE DE CI (INTEGRAÇÃO CONTÍNUA)
# =====================================================================
def log_step(icon, msg):
    print(f"{icon} {msg}", flush=True)


def check_js_syntax(repo_dir: Path) -> list:
    errors = []
    js_files = sorted((repo_dir / "js").glob("*.js"))
    if (repo_dir / "sw.js").exists():
        js_files.append(repo_dir / "sw.js")
    if not js_files:
        return ["Nenhum arquivo JS encontrado em js/"]
    for js_file in js_files:
        res = subprocess.run(
            ["node", "--check", str(js_file)],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            errors.append(f"Erro de sintaxe em {js_file.name}: {res.stderr.strip()}")
    return errors


def check_html_assets(repo_dir: Path) -> list:
    errors = []
    index_path = repo_dir / "index.html"
    if not index_path.exists():
        return ["index.html não encontrado"]
    html = index_path.read_text(encoding="utf-8")
    # Verifica se arquivos locais referenciados em href/src existem
    refs = re.findall(r'(?:src|href)="(?!https?://|data:|#)([^"]+)"', html)
    for ref in refs:
        clean_ref = ref.split("?")[0].lstrip("/")
        if not (repo_dir / clean_ref).exists():
            errors.append(f"Asset ausente referenciado em index.html: {ref}")

    normalized_refs = {ref.split("?")[0].lstrip("./").lstrip("/") for ref in refs}
    required_assets = (
        "css/online.css",
        "js/qr.js",
        "js/ui-modal.js",
        "js/online-chat.js",
        "js/online-timer.js",
        "js/online-voting.js",
        "js/game-online-ui.js",
        "js/game-round.js",
    )
    for asset in required_assets:
        if not (repo_dir / asset).exists():
            errors.append(f"Asset obrigatório ausente no repositório: {asset}")
        if asset not in normalized_refs:
            errors.append(f"Asset obrigatório não referenciado em index.html: {asset}")

    modes_file = repo_dir / "data" / "modes.json"
    if not modes_file.exists():
        errors.append("data/modes.json ausente")
    themes_dir = repo_dir / "data" / "themes"
    theme_files = sorted(themes_dir.glob("*.json")) if themes_dir.is_dir() else []
    if len(theme_files) != 16:
        errors.append(f"Esperados 16 arquivos em data/themes/, encontrados {len(theme_files)}")

    manifest_path = repo_dir / "manifest.webmanifest"
    if manifest_path.exists():
        try:
            m = json.loads(manifest_path.read_text(encoding="utf-8"))
            for req_key in ("name", "short_name", "start_url", "display", "icons"):
                if not m.get(req_key):
                    errors.append(f"Campo obrigatório ausente em manifest.webmanifest: {req_key}")
            for ic in m.get("icons", []):
                ic_src = ic.get("src", "").lstrip("./")
                if not (repo_dir / ic_src).exists():
                    errors.append(f"Ícone ausente referenciado em manifest.webmanifest: {ic_src}")
        except Exception as e:
            errors.append(f"manifest.webmanifest inválido: {e}")
    return errors


def check_data_and_functional_tests(repo_dir: Path) -> list:
    """Executa validação do banco de dados e testes funcionais das regras em Node.js."""
    node_script = r"""
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const repoDir = process.argv[1];
const errors = [];

// Mock leve de DOM/Storage para testar filters.js, módulos online e game.js em isolamento
const storageMap = new Map();
const localStorageMock = {
  getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
  setItem: (k, v) => storageMap.set(k, String(v)),
  removeItem: (k) => storageMap.delete(k),
  clear: () => storageMap.clear(),
};
const sessionMap = new Map();
const sessionStorageMock = {
  getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
  setItem: (k, v) => sessionMap.set(k, String(v)),
  removeItem: (k) => sessionMap.delete(k),
  clear: () => sessionMap.clear(),
};

function makeEl(id = "") {
  return {
    id,
    innerHTML: "",
    textContent: "",
    style: {},
    dataset: {},
    attrs: {},
    disabled: false,
    hidden: false,
    scrollTop: 0,
    scrollHeight: 0,
    listeners: {},
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    removeEventListener(ev, fn) {
      if (!this.listeners[ev]) return;
      this.listeners[ev] = this.listeners[ev].filter((f) => f !== fn);
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    click() {},
  };
}

const elCache = {
  card: makeEl("card"),
  main: makeEl("main"),
  prox: makeEl("prox"),
  revelar: makeEl("revelar"),
  again: makeEl("again"),
  trocar: makeEl("trocar"),
  "btn-voltar": makeEl("btn-voltar"),
  sub: makeEl("sub"),
  "top-nav": makeEl("top-nav"),
  "supabase-status": makeEl("supabase-status"),
  "online-chat-slot": makeEl("online-chat-slot"),
  "online-timer-slot": makeEl("online-timer-slot"),
  "online-voting-slot": makeEl("online-voting-slot"),
  "online-answers-progress": makeEl("online-answers-progress"),
  "online-seen-status": makeEl("online-seen-status"),
};

const documentMock = {
  readyState: "complete",
  getElementById: (id) => elCache[id] || null,
  querySelectorAll: () => [],
  addEventListener: () => {},
};

let lastReplacedHistoryUrl = null;
const locationMock = {
  search: "",
  pathname: "/",
  origin: "https://hub-jogos.local",
};
const historyMock = {
  replaceState(_state, _title, url) {
    lastReplacedHistoryUrl = url;
    if (typeof url === "string") {
      const qIdx = url.indexOf("?");
      locationMock.search = qIdx >= 0 ? url.slice(qIdx) : "";
      locationMock.pathname = qIdx >= 0 ? (url.slice(0, qIdx) || "/") : (url || "/");
    }
  },
};

const sandbox = {
  console,
  Math,
  Date,
  Set,
  Map,
  Array,
  Object,
  JSON,
  Boolean,
  Number,
  String,
  URLSearchParams,
  Uint32Array,
  crypto: { getRandomValues: (arr) => { arr[0] = Math.floor(Math.random() * 1e9); return arr; } },
  localStorage: localStorageMock,
  sessionStorage: sessionStorageMock,
  document: documentMock,
  location: locationMock,
  history: historyMock,
  alert: () => {},
  confirm: () => true,
  clearInterval: () => {},
  setInterval: () => 1,
  clearTimeout: () => {},
  setTimeout: () => 1,
  navigator: { clipboard: { writeText: () => Promise.resolve() } },
};
sandbox.window = sandbox;

function loadJs(rel) {
  const code = fs.readFileSync(path.join(repoDir, rel), "utf8");
  vm.runInNewContext(code, sandbox, { filename: rel });
}

loadJs("js/data.js");
// Hidrata os 16 temas e modes.json sincronamente para os testes funcionais
const _loader = vm.runInNewContext("HubDataLoader", sandbox);
const _dbInit = vm.runInNewContext("THEME_DATABASE", sandbox);
const _paresInit = vm.runInNewContext("PARES", sandbox);
const _pergInit = vm.runInNewContext("PERGUNTAS_INVERTIDAS", sandbox);
for (const _tName of Object.keys(_dbInit)) {
  const _tPath = path.join(repoDir, "data", "themes", `${_dbInit[_tName].slug}.json`);
  const _payload = JSON.parse(fs.readFileSync(_tPath, "utf8"));
  _loader.indexThemeItems(_tName, _payload.items || []);
}
const _modesPayload = JSON.parse(fs.readFileSync(path.join(repoDir, "data", "modes.json"), "utf8"));
Object.assign(_paresInit, _modesPayload.PARES || {});
for (const _q of (_modesPayload.PERGUNTAS_INVERTIDAS || [])) _pergInit.push(_q);
_loader._modesLoaded = true;

loadJs("js/qr.js");
loadJs("js/ui-modal.js");
loadJs("js/supabase.js");
loadJs("js/filters.js");
loadJs("js/online.js");
loadJs("js/online-chat.js");
loadJs("js/online-timer.js");
loadJs("js/online-voting.js");
loadJs("js/game-online-ui.js");
loadJs("js/game-round.js");
loadJs("js/game.js");

const DB = vm.runInNewContext("THEME_DATABASE", sandbox);
const PARES = vm.runInNewContext("PARES", sandbox);
const getHintForWord = vm.runInNewContext("getHintForWord", sandbox);
const HubQR = vm.runInNewContext("HubQR", sandbox);
const HubSupabase = vm.runInNewContext("HubSupabase", sandbox);
const GameFilters = vm.runInNewContext("GameFilters", sandbox);
const HubGame = vm.runInNewContext("HubGame", sandbox);
const HubOnline = vm.runInNewContext("HubOnline", sandbox);
const HubOnlineChat = vm.runInNewContext("HubOnlineChat", sandbox);
const HubOnlineTimer = vm.runInNewContext("HubOnlineTimer", sandbox);
const HubOnlineVoting = vm.runInNewContext("HubOnlineVoting", sandbox);

// 1) Integridade de THEME_DATABASE e PARES
const themeNames = Object.keys(DB);
if (themeNames.length < 15) {
  errors.push(`Esperados >= 15 temas, encontrados ${themeNames.length}`);
}

const warnings = [];
for (const tName of themeNames) {
  const t = DB[tName];
  const subs = Object.keys(t.subcategories || {});
  if (!subs.length) errors.push(`Tema sem subcategorias: ${tName}`);
  if (!Array.isArray(t.items) || !t.items.length) errors.push(`Tema sem itens: ${tName}`);
  const itemSet = new Set();
  for (const it of t.items) {
    if (!it.name) errors.push(`Item sem nome em ${tName}`);
    if (!subs.includes(it.sub)) errors.push(`Subcategoria inválida "${it.sub}" em ${tName}/${it.name}`);
    itemSet.add(it.name);
  }
  const pairs = PARES[tName] || [];
  let orphanCount = 0;
  for (const pair of pairs) {
    const parts = pair.split("|");
    if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) {
      errors.push(`Par malformado em ${tName}: ${pair}`);
    } else if (!itemSet.has(parts[0]) || !itemSet.has(parts[1])) {
      orphanCount++;
    }
  }
  if (orphanCount > 0) {
    warnings.push(`${tName}: ${orphanCount} par(es) em PARES sem correspondência exata em THEME_DATABASE (coberto pelo fallback de Mímica)`);
  }
}

// 2) Teste de dicas distintas para múltiplos impostores
const sampleTheme = DB[themeNames[0]];
const sampleWord = sampleTheme.items[0].name;
const h1 = getHintForWord(sampleWord, "word", 0, []);
const h2 = getHintForWord(sampleWord, "word", 1, [h1]);
if (!h1 || !h2 || h1 === h2) {
  errors.push(`getHintForWord não retornou dicas distintas: "${h1}" vs "${h2}"`);
}

// 3) Teste funcional: navegação para modo_offline atualiza currentScreen e exibe botão Voltar
HubGame.showScreen("inicio", true);
HubGame.showScreen("modo_offline");
if (HubGame.currentScreen !== "modo_offline") {
  errors.push(`showScreen("modo_offline") falhou; currentScreen=${HubGame.currentScreen}`);
}
if (elCache["btn-voltar"].style.display === "none") {
  errors.push("Botão Voltar ficou oculto na tela modo_offline");
}

// 4) Teste funcional: atualização in-place do filtro não recria card.innerHTML (preserva scroll)
HubGame.filtroTemaAtual = themeNames[0];
HubGame.showScreen("filtro_tema");
const initialHtml = elCache.card.innerHTML;
const subKeys = Object.keys(DB[themeNames[0]].subcategories);
let renderFiltroCalls = 0;
const origRenderFiltro = HubGame.renderFiltroTema.bind(HubGame);
HubGame.renderFiltroTema = function(...args) {
  renderFiltroCalls++;
  return origRenderFiltro(...args);
};
const changeListeners = elCache.card.listeners["change"] || [];
const fakeChip = { classList: { toggle() {} } };
const fakeTarget = {
  checked: false,
  matches: (sel) => sel === "[data-filter-theme][data-filter-sub]",
  getAttribute: (attr) => (attr === "data-filter-theme" ? themeNames[0] : subKeys[0]),
  closest: () => fakeChip,
};
changeListeners.forEach((fn) => fn({ target: fakeTarget }));
HubGame.renderFiltroTema = origRenderFiltro;
if (renderFiltroCalls > 0) {
  errors.push("Mudar checkbox no filtro chamou renderFiltroTema() inteiro (causa reset do scroll para o topo)");
}
if (elCache.card.innerHTML !== initialHtml) {
  errors.push("Mudar checkbox no filtro sobrescreveu card.innerHTML");
}

// 4b) Teste funcional: clearAll + sair da tela restaura ao menos 1 categoria ativa
GameFilters.clearAll(themeNames[0]);
if (GameFilters.getActiveWordsCount(themeNames[0]) !== 0) {
  errors.push("clearAll não zerou a seleção temporária na tela de filtro");
}
HubGame.showScreen("temas");
if (GameFilters.getActiveWordsCount(themeNames[0]) === 0) {
  errors.push("Sair do filtro com 0 marcadas não restaurou categorias válidas");
}
GameFilters.selectAll(themeNames[0]);

// 5) Teste funcional: subtítulo é atualizado ao entrar em renderJogo()
HubGame.gameEnvironment = "offline";
HubGame.modo = "impostor";
HubGame.filtroTemaAtual = themeNames[0];
HubGame.showScreen("filtro_tema");
HubGame.iniciarPartida(themeNames[0]);
if (elCache.sub.textContent.includes("Personalize as categorias")) {
  errors.push(`Subtítulo ficou preso na tela de filtro durante a rodada: "${elCache.sub.textContent}"`);
}

// 6) Teste funcional: sortearMimica funciona em TODOS os temas mesmo sem pares internos no filtro
HubGame.modo = "mimica";
const origGetPairs = GameFilters.getPairsForTheme.bind(GameFilters);
GameFilters.getPairsForTheme = () => [];
try {
  for (const tName of themeNames) {
    HubGame.tema = tName;
    HubGame.sortearMimica();
    if (!HubGame.mmPal || HubGame.mmPal.length !== 2 || !HubGame.mmPal[0] || !HubGame.mmPal[1] || HubGame.mmPal[0] === HubGame.mmPal[1]) {
      errors.push(`sortearMimica() gerou par inválido em ${tName}: ${JSON.stringify(HubGame.mmPal)}`);
    }
  }
} catch (err) {
  errors.push(`sortearMimica() lançou exceção sem pares no filtro: ${err.message}`);
} finally {
  GameFilters.getPairsForTheme = origGetPairs;
}

// 7) Teste funcional: iniciarPartidaOnline em modo mimica distribui 2 palavras distintas (não IMPOSTOR)
HubGame.gameEnvironment = "online";
HubGame.modo = "mimica";
HubOnline.isOnline = true;
HubOnline.isHost = true;
HubOnline.players = [
  { id: "host", name: "Host", isHost: true },
  { id: "p2", name: "Ana", isHost: false },
  { id: "p3", name: "Bia", isHost: false },
];
let distributedMap = null;
const origDist = HubOnline.hostDistributeCards.bind(HubOnline);
HubOnline.hostDistributeCards = (map) => { distributedMap = map; };
try {
  HubGame.iniciarPartidaOnline();
  const cards = Object.values(distributedMap || {}).map((x) => x.card);
  if (!cards.length || cards.includes("IMPOSTOR")) {
    errors.push(`Mímica online distribuiu cartas inválidas: ${JSON.stringify(cards)}`);
  }
} catch (err) {
  errors.push(`iniciarPartidaOnline() em mimica lançou erro: ${err.message}`);
} finally {
  HubOnline.hostDistributeCards = origDist;
  HubGame.gameEnvironment = "offline";
}

// 8) Teste funcional: goBack durante jogo no modo pergunta volta para jogadores (não temas)
HubGame.gameEnvironment = "offline";
HubGame.modo = "pergunta";
HubGame.currentScreen = "jogo";
HubGame.goBack();
if (HubGame.currentScreen !== "jogadores") {
  errors.push(`goBack() no modo pergunta foi para "${HubGame.currentScreen}" em vez de "jogadores"`);
}

// 9) Teste funcional: memória persistente sobrevive a reload (com carta fechada) e recupera após Voltar acidental
HubGame.clearSessionState();
HubGame.gameEnvironment = "offline";
HubGame.modo = "impostor";
HubGame.iniciarPartida(themeNames[0]);
const savedCards = HubGame.cartas.slice();
HubGame.indiceAtual = 2;
HubGame.visivel = true; // simula recarregar com palavra aberta na tela
HubGame.visto = false;
HubGame.saveSessionState();

// Simula reload total da página
HubGame.currentScreen = "inicio";
HubGame.cartas = [];
HubGame.indiceAtual = 0;
HubGame.visivel = false;
const restored = HubGame.restoreSessionState();
if (!restored || HubGame.currentScreen !== "jogo" || HubGame.indiceAtual !== 2 || HubGame.cartas.length !== savedCards.length) {
  errors.push(`restoreSessionState() falhou ao restaurar partida: restored=${restored}, screen=${HubGame.currentScreen}, idx=${HubGame.indiceAtual}`);
}
if (HubGame.visivel !== false) {
  errors.push("restoreSessionState() deixou a carta visível (violação de privacidade após reload)");
}

// Simula clique acidental em Voltar durante a partida e retomada em 1 toque
HubGame.goBack();
if (!HubGame.lastInterruptedRound || HubGame.currentScreen !== "temas") {
  errors.push("goBack() durante jogo não salvou snapshot de partida interrompida");
}
const resumed = HubGame.resumeInterruptedRound();
if (!resumed || HubGame.currentScreen !== "jogo" || HubGame.indiceAtual !== 2 || HubGame.visivel !== false) {
  errors.push("resumeInterruptedRound() não recuperou a partida interrompida corretamente");
}

// 10) Teste funcional: botões X fecham avisos in-place e dismiss-interrupted limpa lastInterruptedRound
HubGame.goBack();
if (!elCache.card.innerHTML.includes("data-action=\"dismiss-interrupted\"")) {
  errors.push("Aviso de partida interrompida não renderizou botão X (dismiss-interrupted)");
}
let removedBox = false;
const fakeBox = { remove() { removedBox = true; } };
const clickListeners = elCache.card.listeners["click"] || [];
const fakeDismissBtn = {
  closest: (sel) => (sel === "[data-action]" ? fakeDismissBtn : (sel === ".dismissible-notice" ? fakeBox : null)),
  getAttribute: (attr) => (attr === "data-action" ? "dismiss-interrupted" : null),
};
clickListeners.forEach((fn) => fn({ target: fakeDismissBtn }));
if (!removedBox || HubGame.lastInterruptedRound !== null) {
  errors.push("dismiss-interrupted não removeu o aviso nem limpou lastInterruptedRound");
}
HubGame.clearSessionState();

// 11) Teste funcional: filtro do Misto exclui temas desmarcados, preserva scroll in-place e restaura ao sair vazio
GameFilters.selectAllMisto();
const totalMistoBefore = GameFilters.getActiveWordsCount("Misto");
const excludedTheme = themeNames[0];
const excludedWords = new Set(DB[excludedTheme].items.map((it) => it.name));
HubGame.showScreen("filtro_misto");
const mistoInitialHtml = elCache.card.innerHTML;
let renderMistoCalls = 0;
const origRenderMisto = HubGame.renderFiltroMisto.bind(HubGame);
HubGame.renderFiltroMisto = function(...args) {
  renderMistoCalls++;
  return origRenderMisto(...args);
};
const fakeMistoTarget = {
  checked: false,
  matches: (sel) => sel === "[data-misto-theme]",
  getAttribute: (attr) => (attr === "data-misto-theme" ? excludedTheme : null),
  closest: () => fakeChip,
};
changeListeners.forEach((fn) => fn({ target: fakeMistoTarget }));
HubGame.renderFiltroMisto = origRenderMisto;
if (renderMistoCalls > 0 || elCache.card.innerHTML !== mistoInitialHtml) {
  errors.push("Mudar checkbox no filtro do Misto recriou card.innerHTML (causa reset de scroll)");
}
if (GameFilters.isMistoThemeActive(excludedTheme)) {
  errors.push(`toggleMistoTheme não desativou ${excludedTheme}`);
}
const mistoAfterExclude = GameFilters.getWordsForTheme("Misto");
if (mistoAfterExclude.length >= totalMistoBefore) {
  errors.push("getWordsForTheme('Misto') não diminuiu após desmarcar um tema");
}
const onlyExcludedWords = DB[excludedTheme].items
  .map((it) => it.name)
  .filter((name) => !themeNames.slice(1).some((t) => DB[t].items.some((x) => x.name === name)));
if (onlyExcludedWords.some((w) => mistoAfterExclude.includes(w))) {
  errors.push(`getWordsForTheme('Misto') ainda incluiu palavras exclusivas de ${excludedTheme}`);
}
GameFilters.clearAllMisto();
if (GameFilters.getActiveMistoThemesCount() !== 0) {
  errors.push("clearAllMisto não zerou os temas selecionados");
}
HubGame.showScreen("temas");
if (GameFilters.getActiveMistoThemesCount() !== themeNames.length) {
  errors.push("Sair de filtro_misto com 0 temas marcados não restaurou todos os temas");
}

// 12) Teste funcional: tela de jogadores renderiza alça de arrastar (btn-drag-handle) e persiste reordenação
HubGame.modo = "impostor";
HubGame.showScreen("jogadores");
if (!elCache.card.innerHTML.includes("btn-drag-handle")) {
  errors.push("renderJogadores() não renderizou a alça de arrastar (btn-drag-handle)");
}
const origQsa = documentMock.querySelectorAll;
documentMock.querySelectorAll = (sel) => {
  if (sel === ".nm") {
    return [{ value: "Bia" }, { value: "Arthur" }, { value: "Vitor" }];
  }
  return [];
};
HubGame.readPlayerInputs();
documentMock.querySelectorAll = origQsa;
if (HubGame.getPlayers().join(",") !== "Bia,Arthur,Vitor") {
  errors.push(`readPlayerInputs() não salvou a nova ordem dos jogadores: ${HubGame.getPlayers().join(",")}`);
}

// 13) Teste funcional: Online QA (sync de modo, dedupe, rejeição fora do lobby, revelação do host, UI e reset)
{
  const makeFakeConn = (peerId) => {
    const sent = [];
    return {
      peer: peerId,
      open: true,
      sent,
      send(msg) { sent.push(msg); },
    };
  };

  HubOnline.leaveRoom();
  HubOnline.isOnline = true;
  HubOnline.isHost = true;
  HubOnline.roomPin = "654321";
  HubOnline.gameState = "lobby";
  HubOnline.currentMode = "impostor";
  HubOnline.players = [{ id: "host", name: "Host", isHost: true }];
  HubOnline.connections = {};

  const connAna1 = makeFakeConn("p-ana-1");
  const connAna2 = makeFakeConn("p-ana-2");
  const connAna3 = makeFakeConn("p-ana-3");
  const connLate = makeFakeConn("p-late");

  HubOnline.handleHostReceivedData(connAna1, { type: "JOIN_ROOM", name: "Ana" });
  HubOnline.handleHostReceivedData(connAna2, { type: "JOIN_ROOM", name: "Ana" });
  HubOnline.handleHostReceivedData(connAna3, { type: "JOIN_ROOM", name: "Ana" });

  const join1 = connAna1.sent.find((m) => m.type === "JOIN_SUCCESS");
  const join2 = connAna2.sent.find((m) => m.type === "JOIN_SUCCESS");
  const join3 = connAna3.sent.find((m) => m.type === "JOIN_SUCCESS");
  if (!join1 || join1.playerName !== "Ana" || join1.mode !== "impostor") {
    errors.push(`JOIN_SUCCESS inicial inválido: ${JSON.stringify(join1)}`);
  }
  if (!join2 || join2.playerName !== "Ana (2)" || join2.mode !== "impostor") {
    errors.push(`JOIN_ROOM não deduplicou 2ª "Ana" para "Ana (2)": ${JSON.stringify(join2)}`);
  }
  if (!join3 || join3.playerName !== "Ana (3)" || join3.mode !== "impostor") {
    errors.push(`JOIN_ROOM não deduplicou 3ª "Ana" para "Ana (3)": ${JSON.stringify(join3)}`);
  }

  // hostUpdateMode atualiza currentMode e faz broadcast MODE_UPDATE
  HubOnline.hostUpdateMode("mimica");
  if (HubOnline.currentMode !== "mimica") {
    errors.push(`hostUpdateMode("mimica") não atualizou currentMode: ${HubOnline.currentMode}`);
  }
  const modeMsg = connAna1.sent.find((m) => m.type === "MODE_UPDATE" && m.mode === "mimica");
  if (!modeMsg) {
    errors.push("hostUpdateMode(\"mimica\") não fez broadcast de MODE_UPDATE para os convidados");
  }

  // hostDistributeCards salva startsPlayer, currentTema e currentMode
  const sampleTema = themeNames[0];
  const assignedMap = {
    host: { card: "Violão", hint: null, isDif: false },
    "p-ana-1": { card: "Guitarra", hint: null, isDif: true },
    "p-ana-2": { card: "Violão", hint: null, isDif: false },
    "p-ana-3": { card: "Violão", hint: null, isDif: false },
  };
  const tableMimica = [
    { name: "Host", card: "Violão", isDif: false },
    { name: "Ana", card: "Guitarra (Diferente)", isDif: true },
    { name: "Ana (2)", card: "Violão", isDif: false },
    { name: "Ana (3)", card: "Violão", isDif: false },
  ];
  HubOnline.hostDistributeCards(assignedMap, "Ana (2)", sampleTema, tableMimica, "mimica");
  if (HubOnline.startsPlayer !== "Ana (2)" || HubOnline.currentTema !== sampleTema || HubOnline.currentMode !== "mimica") {
    errors.push(`hostDistributeCards() não salvou metadados: starts=${HubOnline.startsPlayer}, tema=${HubOnline.currentTema}, mode=${HubOnline.currentMode}`);
  }

  // Rejeição de entrada fora do lobby com JOIN_ERROR
  const playersCountDuringGame = HubOnline.players.length;
  HubOnline.handleHostReceivedData(connLate, { type: "JOIN_ROOM", name: "Tardio" });
  const joinErr = connLate.sent.find((m) => m.type === "JOIN_ERROR");
  if (!joinErr || HubOnline.players.length !== playersCountDuringGame) {
    errors.push(`JOIN_ROOM fora do lobby não foi rejeitado com JOIN_ERROR: ${JSON.stringify(joinErr)}`);
  }

  // renderOnlineMenu renderiza tutorial recolhível
  HubGame.renderOnlineMenu();
  if (!elCache.card.innerHTML.includes('<details class="online-tutorial-box">') || !elCache.card.innerHTML.includes("Como funciona o Modo Online?")) {
    errors.push("renderOnlineMenu() não renderizou <details class=\"online-tutorial-box\"> com 'Como funciona o Modo Online?'");
  }

  // renderOnlineLobby renderiza Copiar PIN e regra da Mímica Secreta Online
  HubOnline.currentMode = "mimica";
  HubGame.modo = "mimica";
  HubGame.currentScreen = "online_lobby";
  HubGame.renderOnlineLobby();
  if (!elCache.card.innerHTML.includes('data-action="online-copy-pin"')) {
    errors.push("renderOnlineLobby() não renderizou botão data-action=\"online-copy-pin\"");
  }
  if (!elCache.card.innerHTML.includes("Mímica Secreta Online")) {
    errors.push("renderOnlineLobby() no modo mimica não exibiu a regra da Mímica Secreta Online");
  }

  // renderOnlineJogoClient exibe Tema: e Quem começa: em TODOS os modos e dica contextual na Mímica
  HubOnline.gameState = "playing";
  HubGame.visivel = false;
  for (const mode of ["impostor", "duplas", "mimica", "pergunta"]) {
    HubOnline.currentMode = mode;
    HubOnline.isPerguntaMode = mode === "pergunta";
    HubOnline.currentTema = sampleTema;
    HubOnline.startsPlayer = "Ana (2)";
    HubOnline.myCard = mode === "pergunta" ? "Pergunta teste?" : "Violão";
    HubOnline.myHint = null;
    HubGame.modo = mode;
    HubGame.renderOnlineJogoClient();
    const html = elCache.card.innerHTML;
    if (!html.includes("Tema:") || !html.includes("Quem começa:")) {
      errors.push(`renderOnlineJogoClient() não exibiu 'Tema:' e 'Quem começa:' no modo ${mode}`);
    }
    if (mode === "mimica" && (!html.includes("mímica") || !html.includes("palavra diferente"))) {
      errors.push("renderOnlineJogoClient() no modo mimica não exibiu dica contextual da Mímica");
    }
  }

  // Restaura estado mímica e testa hostRevealGame() disparando HubGame.onOnlineGameRevealed
  HubOnline.currentMode = "mimica";
  HubOnline.isPerguntaMode = false;
  HubOnline.tableResults = tableMimica;
  let revealCallbackCalled = 0;
  const origOnRevealed = HubGame.onOnlineGameRevealed.bind(HubGame);
  HubGame.onOnlineGameRevealed = (data) => {
    revealCallbackCalled++;
    return origOnRevealed(data);
  };
  HubOnline.hostRevealGame();
  HubGame.onOnlineGameRevealed = origOnRevealed;
  if (HubOnline.gameState !== "revealed") {
    errors.push(`hostRevealGame() não mudou gameState para "revealed": ${HubOnline.gameState}`);
  }
  if (revealCallbackCalled !== 1) {
    errors.push(`hostRevealGame() não disparou HubGame.onOnlineGameRevealed (chamadas=${revealCallbackCalled})`);
  }
  if (!/<tr class="imp">[\s\S]*?\(Diferente\)/.test(elCache.card.innerHTML)) {
    errors.push("mostrarTabelaRevelacaoOnline() não destacou '(Diferente)' com classe imp");
  }

  // mostrarTabelaRevelacaoOnline exibe dica do impostor quando row.hint existe
  HubOnline.currentMode = "impostor";
  HubOnline.isPerguntaMode = false;
  HubOnline.tableResults = [
    { name: "Host", card: "Violão", isImp: false, hint: null },
    { name: "Ana", card: "IMPOSTOR", isImp: true, hint: "madeira" },
  ];
  HubGame.mostrarTabelaRevelacaoOnline();
  if (!elCache.card.innerHTML.includes("dicas-resultado") || !elCache.card.innerHTML.includes("madeira")) {
    errors.push("mostrarTabelaRevelacaoOnline() não exibiu a dica do impostor quando row.hint existe");
  }

  // leaveRoom() reseta todos os metadados da sala online
  HubOnline.usaDica = false;
  HubOnline.hintType = "phrase";
  HubOnline.leaveRoom();
  if (
    HubOnline.currentMode !== "impostor" ||
    HubOnline.currentTema !== null ||
    HubOnline.startsPlayer !== "" ||
    HubOnline.usaDica !== true ||
    HubOnline.hintType !== "word"
  ) {
    errors.push(`leaveRoom() não resetou campos online: mode=${HubOnline.currentMode}, tema=${HubOnline.currentTema}, starts=${HubOnline.startsPlayer}, usaDica=${HubOnline.usaDica}, hintType=${HubOnline.hintType}`);
  }
}

// 14) Teste funcional: Hints Quality Gate (auditoria completa de THEME_DATABASE)
{
  const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const STOPWORDS = new Set([
    "para", "como", "mais", "entre", "sobre", "pelo", "pela", "pelos", "pelas",
    "esse", "essa", "isso", "este", "esta", "isto", "aquele", "aquela",
    "quando", "onde", "qual", "quais", "todo", "toda", "todos", "todas",
    "muito", "muita", "pouco", "pouca", "seus", "suas", "dele", "dela",
    "deles", "delas", "sempre", "nunca", "ainda", "depois", "antes", "mesmo",
    "mesma", "outro", "outra", "outros", "outras", "contra", "desde", "apos",
    "ate", "cada", "qualquer", "tudo", "nada", "algo", "ninguem", "alguem",
    "aqui", "ali", "agora", "hoje", "ontem", "amanha", "logo", "quase",
    "apenas", "somente", "menos", "tambem", "porem", "contudo", "entanto",
    "porque", "portanto", "assim", "entao", "sendo", "tendo", "sido", "fosse",
    "foram", "eram", "estava", "estao", "esta", "esteja", "pode", "podem",
    "podia", "deve", "devem", "fazer", "feito", "feita",
    "the", "and", "for", "with", "from", "into", "over", "under", "that", "this", "your",
  ]);
  const TEMPLATE_MARKER = "Geralmente associado e lembrado por";
  const GENERIC_FILLERS = new Set([
    "Preste atenção especial nas características desta rodada.",
    "Carrega uma marca inconfundível conhecida em todo o seu universo.",
    "Sua presença mobiliza milhões de fãs por onde quer que passe.",
    "É servido em ocasiões especiais reunindo famílias à mesa.",
    "Facilita o dia a dia e é encontrado em quase qualquer ambiente.",
    "Possui sentidos aguçados e sobrevive em perfeito equilíbrio com seu bioma.",
    "Um local de grande magnetismo que atrai viajantes de todos os cantos.",
    "Prende o jogador por horas diante da tela tentando vencer os obstáculos.",
    "Exige anos de prática e dedicação para dominar todos os seus segredos.",
    "Cenas marcantes desta produção entraram para a história da cultura pop.",
    "Marcou a infância ou adolescência de gerações na televisão e no streaming.",
    "Move multidões apaixonadas e exige preparo físico impecável de quem compete.",
    "Preste muita atenção.",
    "Preste atenção aos outros.",
    "Preste muita atenção no que os outros disserem.",
  ]);
  const VALID_PT_COMPOUNDS_MULTI = new Set([
    "tra-la-la", "verde-e-rosa", "papagaios-do-mar", "sul-mato-grossense",
    "coruja-da-igreja", "anêmonas-do-mar", "pé-de-cabra", "pedra-papel-tesoura",
    "asa-de-gaivota", "anck-su-namun", "foras-da-lei", "fora-da-lei",
    "bumba-meu-boi", "castanha-do-pará", "castanha-de-caju", "flor-de-lis",
    "cara-de-prego", "cravo-da-índia", "proto-indo-europeu", "tigres-de-bengala",
    "cor-de-rosa", "pôr-do-sol", "por-do-sol", "pão-de-queijo", "pé-de-moleque",
    "grão-de-bico", "estrela-do-mar", "louva-a-deus", "joão-de-barro",
    "boto-cor-de-rosa", "passo-a-passo", "dia-a-dia", "mão-de-obra",
    "fim-de-semana", "boca-a-boca", "face-a-face", "frente-a-frente",
    "corpo-a-corpo", "ponto-e-vírgula", "pimenta-do-reino", "água-de-coco",
    "bife-à-milanesa", "cabo-de-guerra", "cão-de-guarda", "lua-de-mel",
    "pau-de-arara", "olho-de-sogra", "mãe-de-ouro", "rei-do-rio",
  ]);
  const nameTokens = (name) => (norm(name).match(/[a-z0-9]+/g) || []).filter((t) => t.length >= 4 && !STOPWORDS.has(t));
  const textTokens = (text) => new Set(norm(text).match(/[a-z0-9]+/g) || []);
  const wordLeaks = (word, ntoks) => {
    const wn = norm(word).trim();
    for (const nt of ntoks) {
      if (wn === nt) return nt;
      if (nt.length >= 5 && wn.length >= 5 && (nt.includes(wn) || wn.includes(nt))) return nt;
    }
    return null;
  };
  const phraseLeaks = (phrase, ntoks) => {
    const ptoks = textTokens(phrase);
    for (const nt of ntoks) {
      if (ptoks.has(nt)) return nt;
    }
    return null;
  };
  const hasRawHyphenSlug = (phrase) => {
    if (phrase.includes(TEMPLATE_MARKER) && /[a-zà-ÿ]{2,}-[a-zà-ÿ]{2,}/i.test(phrase)) return true;
    if (/[a-zà-ÿ]{2,}-[a-zà-ÿ]{2,}\s+ou\s+[a-zà-ÿ]{2,}-[a-zà-ÿ]{2,}/i.test(phrase)) return true;
    const multis = phrase.match(/[A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+){2,}/g) || [];
    return multis.some((m) => !VALID_PT_COMPOUNDS_MULTI.has(m.toLowerCase()));
  };

  let totalItems = 0;
  let wordLeakCount = 0;
  let shortWordsCount = 0;
  let geralTemplateCount = 0;
  let rawHyphenCount = 0;
  let fillerCount = 0;
  let phraseLeakCount = 0;
  let shortPhrasesCount = 0;
  const samples = [];

  for (const tName of themeNames) {
    for (const it of DB[tName].items) {
      totalItems++;
      const ntoks = nameTokens(it.name);
      const words = Array.isArray(it.words) ? it.words : (it.word ? [it.word] : []);
      const allWords = (it.word && !words.includes(it.word)) ? [it.word, ...words] : words;
      const uniqueWords = new Set(words.map((w) => String(w).trim().toLowerCase()).filter(Boolean));
      if (uniqueWords.size < 3) {
        shortWordsCount++;
        if (samples.length < 5) samples.push(`<3 palavras em [${tName}] ${it.name}: ${JSON.stringify(words)}`);
      }
      for (const w of allWords) {
        const leak = wordLeaks(w, ntoks);
        if (leak) {
          wordLeakCount++;
          if (samples.length < 5) samples.push(`word leak (${leak}) em [${tName}] ${it.name}: "${w}"`);
        }
      }

      const phrases = Array.isArray(it.phrases) ? it.phrases : (it.phrase ? [it.phrase] : []);
      const allPhrases = (it.phrase && !phrases.includes(it.phrase)) ? [it.phrase, ...phrases] : phrases;
      if (phrases.length < 2) {
        shortPhrasesCount++;
        if (samples.length < 5) samples.push(`<2 frases em [${tName}] ${it.name}: ${JSON.stringify(phrases)}`);
      }
      for (const p of allPhrases) {
        const ps = String(p).trim();
        if (ps.includes(TEMPLATE_MARKER)) {
          geralTemplateCount++;
          if (samples.length < 5) samples.push(`template em [${tName}] ${it.name}: "${ps}"`);
        }
        if (hasRawHyphenSlug(ps)) {
          rawHyphenCount++;
          if (samples.length < 5) samples.push(`hyphen slug em [${tName}] ${it.name}: "${ps}"`);
        }
        if (GENERIC_FILLERS.has(ps)) {
          fillerCount++;
          if (samples.length < 5) samples.push(`filler em [${tName}] ${it.name}: "${ps}"`);
        }
        const plead = phraseLeaks(ps, ntoks);
        if (plead) {
          phraseLeakCount++;
          if (samples.length < 5) samples.push(`phrase leak (${plead}) em [${tName}] ${it.name}: "${ps}"`);
        }
      }
    }
  }

  if (totalItems < 5500) errors.push(`Hints Quality Gate esperava >= 5500 itens únicos, encontrou ${totalItems}`);
  if (wordLeakCount > 0) errors.push(`Hints Quality Gate: ${wordLeakCount} vazamento(s) em word/words`);
  if (shortWordsCount > 0) errors.push(`Hints Quality Gate: ${shortWordsCount} item(ns) com < 3 palavras-dica únicas`);
  if (geralTemplateCount > 0) errors.push(`Hints Quality Gate: ${geralTemplateCount} frase(s) com "${TEMPLATE_MARKER}"`);
  if (rawHyphenCount > 0) errors.push(`Hints Quality Gate: ${rawHyphenCount} slug(s) cru(s) com hífen em phrases`);
  if (fillerCount > 0) errors.push(`Hints Quality Gate: ${fillerCount} filler(s) banido(s) em phrases`);
  if (phraseLeakCount > 0) errors.push(`Hints Quality Gate: ${phraseLeakCount} vazamento(s) direto(s) em phrases`);
  if (shortPhrasesCount > 0) errors.push(`Hints Quality Gate: ${shortPhrasesCount} item(ns) com < 2 frases em phrases`);
  if (samples.length) errors.push(`Exemplos Hints Quality Gate: ${samples.join(" | ")}`);
}

// 15) Teste funcional: zero alert() ou confirm() nativos em js/game.js e js/online.js (modais internos)
for (const rel of ["js/game.js", "js/online.js"]) {
  const src = fs.readFileSync(path.join(repoDir, rel), "utf8");
  const stripped = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  if (/\b(?:alert|confirm)\s*\(/.test(stripped)) {
    errors.push(`${rel} ainda contém chamada nativa de alert() ou confirm()`);
  }
}
if (typeof HubGame.showAlert !== "function" || typeof HubGame.showConfirm !== "function" || typeof HubGame.closeModal !== "function") {
  errors.push("HubGame não expõe showAlert/showConfirm/closeModal");
}

// 16) Teste funcional: Personagens Bíblicos (Velho/Novo Testamento + modo Por Livros)
{
  const bib = DB["Personagens Bíblicos"];
  if (!bib || !bib.books) {
    errors.push("Personagens Bíblicos não possui objeto books");
  } else {
    const bookKeys = Object.keys(bib.books);
    if (bookKeys.length < 15) {
      errors.push(`Esperados >= 15 livros bíblicos, encontrados ${bookKeys.length}`);
    }
    for (const [sk, sv] of Object.entries(bib.subcategories)) {
      if (sv.testament !== "AT" && sv.testament !== "NT") {
        errors.push(`Subcategoria bíblica sem testament AT/NT: ${sk}`);
      }
    }
    for (const it of bib.items) {
      if (!it.book || !bib.books[it.book]) {
        errors.push(`Personagem bíblico sem livro válido: ${it.name} (${it.book})`);
      }
    }

    // Modo Por Livros: apenas Gênesis -> 35 palavras
    GameFilters.setThemeFilterMode("Personagens Bíblicos", "books");
    GameFilters.clearAll("Personagens Bíblicos");
    GameFilters.toggleBookFilter("Personagens Bíblicos", "genesis");
    const genesisWords = GameFilters.getWordsForTheme("Personagens Bíblicos");
    if (genesisWords.length !== 35) {
      errors.push(`Filtro por livro 'genesis' esperava 35 palavras, obteve ${genesisWords.length}`);
    }

    // Toggle Velho Testamento (AT) e Novo Testamento (NT)
    GameFilters.selectAll("Personagens Bíblicos");
    GameFilters.toggleTestament("Personagens Bíblicos", "AT");
    const onlyNtCount = GameFilters.getWordsForTheme("Personagens Bíblicos").length;
    if (onlyNtCount !== 71) {
      errors.push(`Desativar AT em Personagens Bíblicos esperava 71 palavras do NT, obteve ${onlyNtCount}`);
    }
    GameFilters.toggleTestament("Personagens Bíblicos", "AT");
    const allAgainCount = GameFilters.getWordsForTheme("Personagens Bíblicos").length;
    if (allAgainCount !== 189) {
      errors.push(`Reativar AT em Personagens Bíblicos esperava 189 palavras, obteve ${allAgainCount}`);
    }

    // UI renderiza botões Por Passagens / Por Livros e Testamentos
    HubGame.filtroTemaAtual = "Personagens Bíblicos";
    HubGame.showScreen("filtro_tema");
    if (!elCache.card.innerHTML.includes("Por Livros") || !elCache.card.innerHTML.includes("Velho Testamento") || !elCache.card.innerHTML.includes("Novo Testamento")) {
      errors.push("renderFiltroTema() de Personagens Bíblicos não exibiu botões de Livros e Testamentos");
    }

    // Voltar para passagens + clearAll + sair restaura todas
    GameFilters.setThemeFilterMode("Personagens Bíblicos", "passages");
    GameFilters.clearAll("Personagens Bíblicos");
    HubGame.showScreen("temas");
    if (GameFilters.getActiveWordsCount("Personagens Bíblicos") !== 189) {
      errors.push("Sair de filtro_tema bíblico vazio não restaurou os 189 personagens");
    }
  }
}

// 17) Teste funcional: Anti-Duplicação, Reconexão, Kick e isConnecting
{
  const makeFakeConn = (peerId) => {
    const sent = [];
    return {
      peer: peerId,
      open: true,
      closed: false,
      sent,
      send(msg) { sent.push(msg); },
      close() { this.open = false; this.closed = true; },
    };
  };

  HubOnline.leaveRoom();
  HubOnline.isOnline = true;
  HubOnline.isHost = true;
  HubOnline.roomPin = "123456";
  HubOnline.playerName = "Host";
  HubOnline.gameState = "lobby";
  HubOnline.currentMode = "impostor";
  HubOnline.players = [{ id: "host", clientId: "cid-host", name: "Host", isHost: true, lastSeen: Date.now() }];
  HubOnline.connections = {};

  // Mesmo clientId enviando JOIN_ROOM duas vezes (reconexão) NÃO duplica e fecha conexão antiga
  const connAmigo1 = makeFakeConn("p-amigo-1");
  const connAmigo2 = makeFakeConn("p-amigo-2");
  HubOnline.handleHostReceivedData(connAmigo1, { type: "JOIN_ROOM", name: "Amigo", clientId: "cid-amigo-1" });
  HubOnline.handleHostReceivedData(connAmigo2, { type: "JOIN_ROOM", name: "Amigo", clientId: "cid-amigo-1" });
  if (HubOnline.players.length !== 2) {
    errors.push(`Reconexão com mesmo clientId duplicou jogador: players.length=${HubOnline.players.length}`);
  }
  const amigoPlayer = HubOnline.players.find((p) => p.clientId === "cid-amigo-1");
  if (!amigoPlayer || amigoPlayer.name !== "Amigo" || amigoPlayer.id !== "p-amigo-2") {
    errors.push(`Reconexão com mesmo clientId não preservou nome/substituiu conexão: ${JSON.stringify(amigoPlayer && { id: amigoPlayer.id, name: amigoPlayer.name })}`);
  }
  if (!connAmigo1.closed) {
    errors.push("Reconexão com mesmo clientId não fechou a conexão antiga silenciosamente");
  }
  const reconnectOk = connAmigo2.sent.find((m) => m.type === "JOIN_SUCCESS");
  if (!reconnectOk || reconnectOk.playerName !== "Amigo") {
    errors.push(`JOIN_SUCCESS na reconexão inválido: ${JSON.stringify(reconnectOk)}`);
  }

  // clientId diferente com mesmo nome ("Amigo") deduplique para "Amigo (2)"
  const connAmigoOutro = makeFakeConn("p-amigo-3");
  HubOnline.handleHostReceivedData(connAmigoOutro, { type: "JOIN_ROOM", name: "Amigo", clientId: "cid-amigo-2" });
  if (HubOnline.players.length !== 3) {
    errors.push(`Novo clientId com mesmo nome não resultou em players.length=3 (atual=${HubOnline.players.length})`);
  }
  const joinDup = connAmigoOutro.sent.find((m) => m.type === "JOIN_SUCCESS");
  if (!joinDup || joinDup.playerName !== "Amigo (2)") {
    errors.push(`clientId diferente com mesmo nome não deduplicou para "Amigo (2)": ${JSON.stringify(joinDup)}`);
  }

  // kickPlayer remove jogador alvo, envia KICKED e faz broadcast de PLAYERS_UPDATE
  connAmigo2.sent.length = 0;
  const kicked = HubOnline.kickPlayer("p-amigo-3");
  if (!kicked) {
    errors.push("kickPlayer(\"p-amigo-3\") retornou false");
  }
  if (HubOnline.players.length !== 2 || HubOnline.players.some((p) => p.id === "p-amigo-3")) {
    errors.push(`kickPlayer não removeu p-amigo-3: players=${JSON.stringify(HubOnline.getPublicPlayersList())}`);
  }
  const kickedMsg = connAmigoOutro.sent.find((m) => m.type === "KICKED");
  if (!kickedMsg || !connAmigoOutro.closed) {
    errors.push("kickPlayer não enviou KICKED e/ou não fechou a conexão do jogador removido");
  }
  const playersUpdateAfterKick = connAmigo2.sent.find((m) => m.type === "PLAYERS_UPDATE");
  if (!playersUpdateAfterKick || playersUpdateAfterKick.players.some((p) => p.id === "p-amigo-3")) {
    errors.push(`kickPlayer não fez broadcast válido de PLAYERS_UPDATE: ${JSON.stringify(playersUpdateAfterKick)}`);
  }

  // isConnecting bloqueia chamada dupla simultânea em joinRoom
  const origPeer = sandbox.Peer;
  let peerConstructCount = 0;
  sandbox.Peer = function FakePeer() {
    peerConstructCount++;
    this.on = () => {};
    this.connect = () => makeFakeConn("p-fake-host");
    this.destroy = () => {};
  };
  let sentinelDestroyed = false;
  const sentinelPeer = { destroy() { sentinelDestroyed = true; } };
  HubOnline.isConnecting = true;
  HubOnline.peer = sentinelPeer;
  try {
    HubOnline.joinRoom("123456", "Teste", () => {}, () => {});
    if (peerConstructCount > 0 || sentinelDestroyed) {
      errors.push(`joinRoom() não bloqueou chamada dupla simultânea quando isConnecting=true (newPeer=${peerConstructCount}, destroyed=${sentinelDestroyed})`);
    }
  } finally {
    sandbox.Peer = origPeer;
    HubOnline.isConnecting = false;
    HubOnline.peer = null;
    HubOnline.leaveRoom();
  }
}

// 18) Teste funcional: Chat, Timer, Votação, Começar Jogo, ?pin= e Atualização Não-Destrutiva
{
  const makeFakeConn = (peerId) => {
    const sent = [];
    return {
      peer: peerId,
      open: true,
      sent,
      send(msg) { sent.push(msg); },
      close() { this.open = false; },
    };
  };

  HubOnline.leaveRoom();
  HubOnlineChat.reset();
  HubOnlineTimer.stop();
  HubOnlineVoting.reset();

  HubOnline.isOnline = true;
  HubOnline.isHost = true;
  HubOnline.roomPin = "654321";
  HubOnline.playerName = "Host";
  HubOnline.gameState = "lobby";
  HubOnline.currentMode = "impostor";
  HubOnline.currentTema = themeNames[0];
  HubOnline.players = [
    { id: "host", clientId: "cid-host", name: "Host", isHost: true, lastSeen: Date.now() },
    { id: "p-ana", clientId: "cid-ana", name: "Ana", isHost: false, lastSeen: Date.now() },
    { id: "p-bia", clientId: "cid-bia", name: "Bia", isHost: false, lastSeen: Date.now() },
  ];
  const connAna = makeFakeConn("p-ana");
  const connBia = makeFakeConn("p-bia");
  HubOnline.connections = { "p-ana": connAna, "p-bia": connBia };

  // 18a) sendChatMessage: broadcast CHAT_MSG, limite 140 chars e rate-limit 600ms
  HubOnline._lastChatAt = {};
  const longText = "X".repeat(200);
  const firstSent = HubOnline.sendChatMessage(longText);
  const chatMsg1 = connAna.sent.find((m) => m.type === "CHAT_MSG");
  if (!firstSent || !chatMsg1 || chatMsg1.text.length !== 140) {
    errors.push(`sendChatMessage não fez broadcast com limite de 140 chars: sent=${firstSent}, len=${chatMsg1 && chatMsg1.text.length}`);
  }
  const secondSent = HubOnline.sendChatMessage("Segunda mensagem imediata");
  const chatCount = connAna.sent.filter((m) => m.type === "CHAT_MSG").length;
  if (secondSent !== false || chatCount !== 1) {
    errors.push(`sendChatMessage não aplicou rate-limit de 600ms: secondSent=${secondSent}, chatCount=${chatCount}`);
  }

  // 18b) HubOnlineTimer: start(120), format(65), pause(), addSeconds(30), stop()
  connAna.sent.length = 0;
  if (HubOnlineTimer.format(65) !== "01:05") {
    errors.push(`HubOnlineTimer.format(65) esperava "01:05", obteve "${HubOnlineTimer.format(65)}"`);
  }
  HubOnlineTimer.start(120);
  const startSync = connAna.sent.find((m) => m.type === "TIMER_SYNC" && m.running === true);
  if (!startSync || startSync.durationSec !== 120 || !HubOnlineTimer.running) {
    errors.push(`HubOnlineTimer.start(120) não emitiu TIMER_SYNC running:true: ${JSON.stringify(startSync)}`);
  }
  HubOnlineTimer.pause();
  const pauseSync = connAna.sent.find((m) => m.type === "TIMER_SYNC" && m.running === false);
  if (HubOnlineTimer.running || !pauseSync) {
    errors.push("HubOnlineTimer.pause() não pausou corretamente nem emitiu TIMER_SYNC running:false");
  }
  const remBeforeAdd = HubOnlineTimer.remainingSec;
  HubOnlineTimer.addSeconds(30);
  if (HubOnlineTimer.remainingSec !== remBeforeAdd + 30) {
    errors.push(`HubOnlineTimer.addSeconds(30) esperava ${remBeforeAdd + 30}, obteve ${HubOnlineTimer.remainingSec}`);
  }
  HubOnlineTimer.stop();
  if (HubOnlineTimer.running || HubOnlineTimer.remainingSec !== 0 || HubOnlineTimer.endsAt !== null) {
    errors.push("HubOnlineTimer.stop() não zerou o estado do temporizador");
  }

  // 18c) HubOnlineVoting: sigilo em votação parcial (1/3) e placar revelado ao completar (3/3) ou encerrar
  HubOnlineVoting.mount("online-voting-slot");
  HubOnlineVoting.onUpdate({ open: true, votes: { Host: "Ana" }, totalPlayers: 3 });
  const votePartialHtml = elCache["online-voting-slot"].innerHTML;
  if (votePartialHtml.includes("online-vote-tally") || !votePartialHtml.includes("1/3")) {
    errors.push(`HubOnlineVoting não manteve sigilo em votação parcial 1/3: ${votePartialHtml.slice(0, 220)}`);
  }
  HubOnlineVoting.onUpdate({ open: true, votes: { Host: "Ana", Ana: "Bia", Bia: "Ana" }, totalPlayers: 3 });
  const voteFullHtml = elCache["online-voting-slot"].innerHTML;
  if (!voteFullHtml.includes("online-vote-tally") || !voteFullHtml.includes("Mais votado")) {
    errors.push("HubOnlineVoting não revelou o placar ao completar 3/3 votos");
  }
  HubOnlineVoting.onUpdate({ open: false, votes: { Host: "Ana" }, totalPlayers: 3 });
  const voteClosedHtml = elCache["online-voting-slot"].innerHTML;
  if (!voteClosedHtml.includes("online-vote-tally") || !voteClosedHtml.includes("Resultado da Votação")) {
    errors.push("HubOnlineVoting não revelou o placar ao encerrar a votação");
  }

  // 18d) renderOnlineLobby exibe botões de Começar Jogo!, Convidar, Timer e Kick para não-host
  HubGame.modo = "impostor";
  HubGame.currentScreen = "online_lobby";
  HubGame.renderOnlineLobby();
  const lobbyHtml = elCache.card.innerHTML;
  for (const token of [
    'data-action="online-start-game"',
    "Começar Jogo!",
    'data-action="online-share-invite"',
    'data-action="online-set-timer"',
    'data-action="online-kick-player"',
  ]) {
    if (!lobbyHtml.includes(token)) {
      errors.push(`renderOnlineLobby() não exibiu "${token}"`);
    }
  }
  if (/data-action="online-kick-player"[^>]*data-peer-id="host"/.test(lobbyHtml)) {
    errors.push("renderOnlineLobby() exibiu botão de kick para o próprio host");
  }

  // 18e) onOnlineAnswersUpdate() durante gameState === "playing" NÃO sobrescreve #card.innerHTML
  HubGame.currentScreen = "online_jogo_client";
  HubOnline.gameState = "playing";
  const sentinelCardHtml = '<div data-sentinel="keep-card">ok</div>';
  elCache.card.innerHTML = sentinelCardHtml;
  elCache["online-answers-progress"].textContent = "";
  HubGame.onOnlineAnswersUpdate({ Host: "Pizza" });
  if (elCache.card.innerHTML !== sentinelCardHtml) {
    errors.push("onOnlineAnswersUpdate() durante gameState='playing' sobrescreveu #card.innerHTML");
  }
  if (!elCache["online-answers-progress"].textContent.includes("1/3")) {
    errors.push(`onOnlineAnswersUpdate() não atualizou progresso in-place: "${elCache["online-answers-progress"].textContent}"`);
  }

  // 18f) mostrarTabelaRevelacaoOnline() em Pergunta & Resposta exibe HubOnline.perguntaImpostor para convidados
  HubOnline.isHost = false;
  HubOnline.currentMode = "pergunta";
  HubOnline.isPerguntaMode = true;
  HubOnline.tableResults = [
    { name: "Host", card: "OFICIAL", isImp: false },
    { name: "Ana", card: "IMPOSTOR", isImp: true },
    { name: "Bia", card: "OFICIAL", isImp: false },
  ];
  HubOnline.handleClientReceivedData({
    type: "GAME_REVEAL",
    table: HubOnline.tableResults,
    perguntaReal: "Qual comida você ama?",
    perguntaImpostor: "Qual comida você detesta?",
  });
  HubGame.mostrarTabelaRevelacaoOnline();
  const revealPerguntaHtml = elCache.card.innerHTML;
  if (!revealPerguntaHtml.includes("Qual comida você detesta?") || !revealPerguntaHtml.includes("Qual comida você ama?")) {
    errors.push("mostrarTabelaRevelacaoOnline() não exibiu perguntaImpostor/perguntaReal para convidado em Pergunta & Resposta");
  }

  // 18g) Deep-link ?pin=654321 em HubGame.init() preenche online-pin-input e limpa URL com replaceState
  lastReplacedHistoryUrl = null;
  locationMock.search = "?pin=654321";
  locationMock.pathname = "/";
  HubGame.pendingJoinPin = "";
  HubGame.init();
  if (
    HubGame.currentScreen !== "online_entrar" ||
    HubGame.pendingJoinPin !== "654321" ||
    lastReplacedHistoryUrl !== "/" ||
    !elCache.card.innerHTML.includes('value="654321"')
  ) {
    errors.push(`Deep-link ?pin=654321 falhou: screen=${HubGame.currentScreen}, pendingJoinPin=${HubGame.pendingJoinPin}, replacedUrl=${lastReplacedHistoryUrl}`);
  }
  locationMock.search = "";
  HubGame.pendingJoinPin = "";
  HubOnline.leaveRoom();
}


// 19) Graus de dica: tema revisado tem 2 palavras por grau em TODOS os itens, sem repetir no item
{
  let revisados = 0;
  for (const t of themeNames) {
    const itens = DB[t].items;
    if (!itens.some((i) => i.levels)) continue;
    revisados++;
    for (const it of itens) {
      const l = it.levels || {};
      const todas = ["dificil", "medio", "facil"].flatMap((k) => l[k] || []);
      if (todas.length !== 6 || new Set(todas).size !== 6) errors.push(`Graus incompletos em [${t}] ${it.name}`);
      for (const k of ["dificil", "medio", "facil"]) {
        const a = getHintForWord(it.name, "word", 0, [], k, t);
        const z = getHintForWord(it.name, "word", 1, [a], k, t);
        if (!(l[k] || []).includes(a) || !(l[k] || []).includes(z) || a === z) errors.push(`Grau ${k} falhou em [${t}] ${it.name}`);
      }
    }
  }
  if (revisados < 5) errors.push(`Esperados >= 5 temas com graus, encontrados ${revisados}`);
  const norm = (n) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const vistos = new Set();
  for (const it of DB["Animal"].items) {
    if (vistos.has(norm(it.name))) errors.push(`Animal repetido: ${it.name}`);
    vistos.add(norm(it.name));
  }
}

// 20) Offline: sorteio, histórico, chute final e placar
{
  const G = HubGame;
  G.gameEnvironment = "offline";
  G.modo = "impostor"; G.tema = "Animal"; G.numImpostoresOutros = 1;
  G.jogadoresImpostor = ["A", "B", "C", "D"];
  G.usados = []; G.ultImp = [];
  let repetiu = 0;
  const rodadas = 4000;
  for (let i = 0; i < rodadas; i++) {
    G.ultImp = ["A"];
    if (G.sortearImpostores(G.jogadoresImpostor, 1)[0] === 0) repetiu++;
  }
  // peso 0,4 contra 3 pesos 1: 0,4 / 3,4 = 11,8% (sem o peso seriam 25%)
  const taxa = repetiu / rodadas;
  if (taxa < 0.08 || taxa > 0.16) errors.push(`Repetição de impostor fora do esperado: ${taxa}`);

  G.ultImp = [];
  const saiu = new Set();
  for (let i = 0; i < 100; i++) {
    G.sortearPadrao();
    if (G.cartas.filter((x) => x === "IMPOSTOR").length !== 1) errors.push("Rodada sem exatamente 1 impostor");
    saiu.add(G.cartas.find((x) => x !== "IMPOSTOR"));
  }
  if (saiu.size !== 100) errors.push(`Palavra repetiu antes de esgotar o tema: ${saiu.size}/100`);
  G.usados = []; G.loadSavedData();
  if (G.usados.length !== 100) errors.push(`Histórico não persistiu: ${G.usados.length}/100`);

  // loadSavedData() acima recarrega os jogadores salvos: volta para os 4 do teste
  G.modo = "impostor"; G.jogadoresImpostor = ["A", "B", "C", "D"];
  const pontos = (estado) => {
    G.placar = {}; G.cartas = ["IMPOSTOR", "Leão", "Leão", "Leão"];
    G.apuracao = { i0: estado }; G.rodadaPontuada = false;
    G.pontuarRodada(); G.pontuarRodada(); // a 2ª chamada não pode somar de novo
    return ["A", "B", "C", "D"].map((n) => G.placar[n]).join(",");
  };
  if (pontos("pego") !== "0,1,1,1") errors.push("Placar errado: impostor pego");
  if (pontos("escapou") !== "2,0,0,0") errors.push("Placar errado: impostor escapou");
  if (pontos("chute") !== "1,0,0,0") errors.push("Placar errado: chute certo");
  G.rodadaPontuada = false;
  G.cartas = ["IMPOSTOR", "Ornitorrinco", "Ornitorrinco", "Ornitorrinco"];
  G.renderApuracao();
  if (elCache.card.innerHTML.includes("Ornitorrinco")) errors.push("Tela do chute final entrega a palavra");

  G.modo = "duplas";
  G.jogadoresDuplas = ["A", "B", "C", "D", "E", "F"];
  G.cartas = ["Leão", "Leão", "Gato", "Gato", "IMPOSTOR", "IMPOSTOR"];
  G.placar = {}; G.apuracao = { d0: "achou", i0: "escapou" }; G.rodadaPontuada = false;
  G.pontuarRodada();
  if (G.jogadoresDuplas.map((n) => G.placar[n]).join(",") !== "1,1,0,0,2,0") errors.push("Placar errado em Duplas");
  G.placar = {}; G.salvarPlacar(); G.zerarHistorico();
}

// 21) Online: sigilo das cartas e votos, cronômetro e retorno de quem caiu
{
  const mk = (peer) => ({ peer, open: true, sent: [], send(m) { this.sent.push(m); }, close() { this.open = false; } });
  const O = HubOnline;
  O.leaveRoom();
  O.isOnline = true; O.isHost = true; O.roomPin = "111111"; O.playerName = "Host"; O.gameState = "lobby";
  O.players = [{ id: "host", clientId: "h", name: "Host", isHost: true }];
  const ana = mk("p1"), bia = mk("p2");
  O.handleHostReceivedData(ana, { type: "JOIN_ROOM", name: "Ana", clientId: "cAna" });
  O.handleHostReceivedData(bia, { type: "JOIN_ROOM", name: "Bia", clientId: "cBia" });
  O.hostDistributeCards({
    host: { card: "Q1", hint: null, isImp: false, isPerguntaMode: true, perguntaReal: "Q1", perguntaImpostor: "Q2" },
    p1: { card: "Q2", hint: null, isImp: true, isPerguntaMode: true, perguntaReal: "Q1", perguntaImpostor: "Q2" },
    p2: { card: "Q1", hint: null, isImp: false, isPerguntaMode: true, perguntaReal: "Q1", perguntaImpostor: "Q2" },
  }, "Ana", "Perguntas", [], "pergunta", { perguntaReal: "Q1", perguntaImpostor: "Q2" });
  const carta = ana.sent.find((m) => m.type === "GAME_START_PRIVATE");
  if (!carta || carta.card !== "Q2") errors.push("Carta privada não chegou");
  else if (/isImp|isDif|Q1/.test(JSON.stringify(carta))) errors.push("Carta privada entrega o segredo da rodada");

  O.hostToggleVoting(true);
  O.handleHostReceivedData(ana, { type: "VOTE_CAST", targetName: "Bia" });
  const parcial = bia.sent.filter((m) => m.type === "VOTES_UPDATE").pop();
  if (Object.values(parcial.votes).includes("Bia") || parcial.votes.Ana) errors.push("Voto parcial vazou para outro jogador");
  O.hostToggleVoting(false);
  const final = bia.sent.filter((m) => m.type === "VOTES_UPDATE").pop();
  if (!Object.values(final.votes).includes("Bia") || final.votes.Ana) errors.push("Resultado da votação errado ou identificado");

  O.removePlayerByConn(ana);
  if (O.players.length !== 3) errors.push("Queda em partida removeu o jogador na hora");
  const ana2 = mk("p9");
  O.handleHostReceivedData(ana2, { type: "JOIN_ROOM", name: "Ana", clientId: "cAna" });
  const volta = ana2.sent.find((m) => m.type === "GAME_START_PRIVATE");
  if (!volta || volta.card !== "Q2" || O.players.length !== 3) errors.push("Quem voltou não recebeu a própria carta");
  O.removePlayerByConn(ana2);
  O.hostBackToLobby();
  if (O.players.length !== 2) errors.push("Ausente continuou na sala após voltar ao lobby");

  O.isHost = false;
  O.handleClientReceivedData({ type: "TIMER_SYNC", endsAt: Date.now() - 20000, durationSec: 60, running: true, remainingSec: 60 });
  if (HubOnlineTimer.remainingSec !== 60 || !HubOnlineTimer.running) errors.push("Cronômetro ainda depende do relógio do aparelho");
  HubOnlineTimer.stop();
  O.leaveRoom();
}

// 22) Integridade do split data/themes/*.json e manifest leve
{
  const dataJsSize = fs.statSync(path.join(repoDir, "js/data.js")).size;
  if (dataJsSize >= 81920) errors.push(`js/data.js deveria ser < 80 KB após split, está com ${dataJsSize} bytes`);
  if (Object.keys(DB).length !== 16) errors.push(`Esperados 16 temas no manifest, encontrados ${Object.keys(DB).length}`);
  const bib = DB["Personagens Bíblicos"];
  if (!bib || bib.items.length !== 189) errors.push(`Personagens Bíblicos deveria ter 189 itens, tem ${bib ? bib.items.length : 0}`);
  const atCnt = bib ? bib.items.filter(it => bib.subcategories[it.sub] && bib.subcategories[it.sub].testament === "AT").length : 0;
  const ntCnt = bib ? bib.items.filter(it => bib.subcategories[it.sub] && bib.subcategories[it.sub].testament === "NT").length : 0;
  if (atCnt !== 118 || ntCnt !== 71) errors.push(`Divisão AT/NT alterada: AT=${atCnt}, NT=${ntCnt}`);
  if (!bib || Object.keys(bib.books || {}).length !== 18) errors.push(`Esperados 18 livros bíblicos`);
}

// 23) QR Code SVG local e renderização no lobby online
{
  const svg = HubQR.toSvg("https://hub-jogos-preview.pages.dev/?pin=123456", { size: 184 });
  if (!svg.startsWith("<svg") || !svg.includes("<path d=\"M")) {
    errors.push("HubQR.toSvg não gerou SVG válido");
  }
  HubOnline.isOnline = true;
  HubOnline.isHost = true;
  HubOnline.roomPin = "123456";
  HubOnline.players = [{ id: "h", name: "Host", isHost: true }];
  HubGame.onlineQrOpen = false;
  HubGame.renderOnlineLobby();
  if (!elCache.card.innerHTML.includes('data-action="online-toggle-qr"')) {
    errors.push("renderOnlineLobby não exibiu botão QR Code");
  }
  HubGame.onlineQrOpen = true;
  HubGame.renderOnlineLobby();
  if (!elCache.card.innerHTML.includes("pin-qr-panel") || !elCache.card.innerHTML.includes("<svg")) {
    errors.push("renderOnlineLobby não exibiu painel SVG do QR Code quando aberto");
  }
  HubGame.onlineQrOpen = false;
  HubOnline.leaveRoom();
}

// 24) Modo Hold-to-Peek (Segurar para Ver)
{
  HubGame.modo = "impostor";
  HubGame.holdToPeek = true;
  HubGame.saveData();
  HubGame.holdToPeek = false;
  HubGame.loadSavedData();
  if (!HubGame.holdToPeek) errors.push("holdToPeek não persistiu em localStorage");
  HubGame.jogadoresImpostor = ["Otto", "Bia", "Ana"];
  HubGame.cartas = ["IMPOSTOR", "Pizza", "Pizza"];
  HubGame.dicasI = ["forno", "", ""];
  HubGame.usaDica = true;
  HubGame.indiceAtual = 0;
  HubGame.visivel = false;
  HubGame.visto = false;
  HubGame.currentScreen = "jogo";
  HubGame.renderJogo();
  if (!elCache.main.textContent.includes("Segure para ver")) {
    errors.push("renderJogo não exibiu texto 'Segure para ver' no modo Hold-to-Peek");
  }
  HubGame.holdToPeek = false;
  HubGame.saveData();
}

// 25) Formatação limpa de dica (sem duplo dois-pontos) e sanitização XSS
{
  HubGame.modo = "impostor";
  HubGame.jogadoresImpostor = ["Otto", "<img src=x onerror=alert(1)>", "Ana"];
  HubGame.cartas = ["IMPOSTOR", "Pizza", "Pizza"];
  HubGame.dicasI = ["forno", "", ""];
  HubGame.usaDica = true;
  HubGame.mostrarTabelaRevelacao();
  const html = elCache.card.innerHTML;
  if (html.includes("Dica: Otto:")) errors.push("mostrarTabelaRevelacao ainda exibe duplo dois-pontos 'Dica: Otto:'");
  if (!html.includes("Dica de Otto")) errors.push("mostrarTabelaRevelacao não exibiu 'Dica de Otto'");
  if (html.includes("<img src=x")) errors.push("mostrarTabelaRevelacao não escapou HTML nos nomes de jogadores");
  HubGame.modo = "duplas";
  HubGame.jogadoresDuplas = ["<script>x</script>", "B", "C", "D", "E", "F"];
  HubGame.cartas = ["IMPOSTOR", "IMPOSTOR", "Gato", "Gato", "Cão", "Cão"];
  HubGame.dicasI = ["sombra", "noite", "", "", "", ""];
  HubGame.mostrarTabelaRevelacao();
  if (elCache.card.innerHTML.includes("<script>x")) errors.push("mostrarTabelaRevelacao (Duplas) não escapou HTML");
}

// 26) Filtros granulares (>= 8 subcategorias por tema), The Flash (CW) e Teen Wolf (Paramount)
{
  for (const t of themeNames) {
    const subs = Object.keys(DB[t].subcategories || {});
    if (subs.length < 8) {
      errors.push(`Tema ${t} tem apenas ${subs.length} subcategorias (esperado >= 8)`);
    }
    const subSet = new Set(subs);
    const counts = {};
    for (const it of DB[t].items) {
      if (!subSet.has(it.sub)) {
        errors.push(`Item "${it.name}" em ${t} possui subcategoria inválida: "${it.sub}"`);
      }
      counts[it.sub] = (counts[it.sub] || 0) + 1;
    }
    for (const s of subs) {
      if (!counts[s]) errors.push(`Subcategoria vazia "${s}" em ${t}`);
    }
  }

  const sh = DB["Super-herói"];
  if (!sh.subcategories.cw_flash) {
    errors.push("Super-herói não possui subcategoria cw_flash (The Flash CW)");
  } else {
    const cwItems = sh.items.filter((i) => i.sub === "cw_flash").map((i) => i.name);
    if (cwItems.length < 35) errors.push(`cw_flash tem poucos personagens (${cwItems.length}, esperado >= 35)`);
    for (const req of ["Cisco Ramon", "Caitlin Snow", "Zoom", "Savitar"]) {
      if (!cwItems.some((n) => n.toLowerCase().includes(req.toLowerCase()))) {
        errors.push(`cw_flash não contém personagem obrigatório: ${req}`);
      }
    }
  }

  const fsTheme = DB["Filmes & Séries"];
  if (!fsTheme.subcategories.teen_wolf) {
    errors.push("Filmes & Séries não possui subcategoria teen_wolf (Teen Wolf Paramount)");
  } else {
    const twItems = fsTheme.items.filter((i) => i.sub === "teen_wolf").map((i) => i.name);
    if (twItems.length < 45) errors.push(`teen_wolf tem poucos personagens (${twItems.length}, esperado >= 45)`);
    for (const req of ["Stiles Stilinski", "Scott McCall", "Derek Hale", "Lydia Martin", "Allison Argent", "Malia Tate", "Nogitsune"]) {
      if (!twItems.some((n) => n.toLowerCase().includes(req.toLowerCase()))) {
        errors.push(`teen_wolf não contém personagem obrigatório: ${req}`);
      }
    }
  }
}

// 27) Frases calibradas em 3 graus (Difícil / Médio / Fácil) + UI habilitada no modo Frase (Offline e Online)
{
  for (const t of themeNames) {
    for (const it of DB[t].items) {
      const pl = it.phraseLevels;
      if (!pl || !Array.isArray(pl.dificil) || !pl.dificil.length || !Array.isArray(pl.medio) || !pl.medio.length || !Array.isArray(pl.facil) || !pl.facil.length) {
        errors.push(`phraseLevels incompleto em [${t}] ${it.name}`);
        break;
      }
      const pD = getHintForWord(it.name, "phrase", 0, [], "dificil", t);
      const pM = getHintForWord(it.name, "phrase", 0, [], "medio", t);
      const pF = getHintForWord(it.name, "phrase", 0, [], "facil", t);
      if (!pl.dificil.includes(pD) || !pl.medio.includes(pM) || !pl.facil.includes(pF)) {
        errors.push(`getHintForWord(phrase) não respeitou phraseLevels em [${t}] ${it.name}`);
        break;
      }
      if (new Set([pD, pM, pF]).size !== 3) {
        errors.push(`phraseLevels repetiu frase entre graus em [${t}] ${it.name}`);
        break;
      }
      // 2º impostor recebe outra frase sem repetir
      const pM2 = getHintForWord(it.name, "phrase", 1, [pM], "medio", t);
      if (!pM2 || pM2 === pM) {
        errors.push(`getHintForWord(phrase) repetiu frase para 2º impostor em [${t}] ${it.name}`);
        break;
      }
    }
  }
  // UI offline: Grau da dica habilitado quando hintType === "phrase" e usaDica === true
  HubGame.gameEnvironment = "offline";
  HubGame.modo = "impostor";
  HubGame.usaDica = true;
  HubGame.hintType = "phrase";
  HubGame.hintLevel = "facil";
  HubGame.renderJogadores();
  const jogHtml = elCache.card.innerHTML;
  if (/pointer-events:\s*none[^>]*>\s*<span>🎚️ Grau da dica/.test(jogHtml)) {
    errors.push("renderJogadores manteve Grau da dica bloqueado no modo Frase");
  }
  // UI online: Grau da dica habilitado quando hintType === "phrase"
  HubOnline.isOnline = true;
  HubOnline.isHost = true;
  HubOnline.roomPin = "123456";
  HubOnline.currentMode = "impostor";
  HubOnline.players = [{ id: "h", name: "Host", isHost: true }];
  HubGame.renderOnlineLobby();
  const lobHtml = elCache.card.innerHTML;
  if (/pointer-events:\s*none[^>]*>\s*<span>🎚️ Grau da dica/.test(lobHtml)) {
    errors.push("renderOnlineLobby manteve Grau da dica bloqueado no modo Frase");
  }
  HubOnline.leaveRoom();
  HubGame.hintType = "word";
  HubGame.hintLevel = "medio";
}

// 28) Filtro Por Streaming em Filmes & Séries (Disney, Netflix, HBO, Paramount...) + Vingadores: Doomsday + zero repetição de It/Pennywise
{
  const fsTheme = DB["Filmes & Séries"];
  if (!fsTheme.platforms || Object.keys(fsTheme.platforms).length < 7) {
    errors.push("Filmes & Séries não possui mapa de plataformas/streamings com 7 opções");
  } else {
    for (const pk of ["disney", "netflix", "hbo", "paramount", "prime", "outros_streamings", "cinema_classicos"]) {
      if (!fsTheme.platforms[pk]) errors.push(`Filmes & Séries sem plataforma obrigatória: ${pk}`);
      const cnt = fsTheme.items.filter(it => it.platform === pk).length;
      if (cnt === 0) errors.push(`Plataforma "${pk}" em Filmes & Séries está vazia`);
    }
    const doomsday = fsTheme.items.find(it => it.name === "Vingadores: Doomsday");
    if (!doomsday || doomsday.platform !== "disney") {
      errors.push("Filmes & Séries não contém 'Vingadores: Doomsday' na plataforma disney");
    }
    const itEntries = fsTheme.items.filter(it => /pennywise|it:\s*a coisa/i.test(it.name));
    if (itEntries.length > 1) {
      errors.push(`Filmes & Séries repetiu Pennywise/It (${itEntries.length}x): ${itEntries.map(x => x.name).join(", ")}`);
    }
    // Testa alternância para modo platforms e filtragem exclusiva por Disney, Netflix e HBO
    GameFilters.setThemeFilterMode("Filmes & Séries", "platforms");
    GameFilters.clearAll("Filmes & Séries");
    GameFilters.togglePlatformFilter("Filmes & Séries", "disney");
    const disneyWords = GameFilters.getWordsForTheme("Filmes & Séries");
    if (!disneyWords.includes("Vingadores: Doomsday") || disneyWords.includes("Round 6")) {
      errors.push("Filtro exclusivo Disney em Filmes & Séries não isolou catálogo corretamente");
    }
    GameFilters.clearAll("Filmes & Séries");
    GameFilters.togglePlatformFilter("Filmes & Séries", "netflix");
    const netflixWords = GameFilters.getWordsForTheme("Filmes & Séries");
    if (!netflixWords.includes("Round 6") || netflixWords.includes("Vingadores: Doomsday")) {
      errors.push("Filtro exclusivo Netflix em Filmes & Séries não isolou catálogo corretamente");
    }
    GameFilters.clearAll("Filmes & Séries");
    GameFilters.togglePlatformFilter("Filmes & Séries", "hbo");
    const hboWords = GameFilters.getWordsForTheme("Filmes & Séries");
    if (!hboWords.includes("A Casa do Dragão") || hboWords.includes("Round 6")) {
      errors.push("Filtro exclusivo HBO em Filmes & Séries não isolou catálogo corretamente");
    }
    // Renderização do switch Por Gênero | Por Streaming
    HubGame.filtroTemaAtual = "Filmes & Séries";
    HubGame.showScreen("filtro_tema");
    if (!elCache.card.innerHTML.includes("Por Streaming") || !elCache.card.innerHTML.includes("Por Gênero")) {
      errors.push("renderFiltroTema não exibiu abas 'Por Gênero' e 'Por Streaming' em Filmes & Séries");
    }
    GameFilters.selectAll("Filmes & Séries");
    GameFilters.setThemeFilterMode("Filmes & Séries", "passages");
  }
}

// 29) Avaliação de dicas pelo Impostor (1 a 5 estrelas) + normalização e fila offline no Supabase
{
  HubGame.gameEnvironment = "offline";
  HubGame.modo = "impostor";
  HubGame.tema = "Filmes & Séries";
  HubGame.usaDica = true;
  HubGame.hintType = "phrase";
  HubGame.hintLevel = "medio";
  HubGame.jogadoresImpostor = ["Gustavo", "Ana", "Bia"];
  HubGame.cartas = ["IMPOSTOR", "Vingadores: Doomsday", "Vingadores: Doomsday"];
  HubGame.dicasI = ["Multiverso em colisão.", "", ""];
  HubGame.dicasMeta = [{
    theme: "Filmes & Séries",
    sub: "filmes_ficcao",
    word: "Vingadores: Doomsday",
    hint: "Multiverso em colisão.",
    hintType: "phrase",
    hintLevel: "medio",
    gameMode: "impostor",
    environment: "offline",
    roundUid: "ci-round-29"
  }];
  HubGame.mostrarTabelaRevelacao();
  const revHtml = elCache.card.innerHTML;
  if (!revHtml.includes("hint-rating-card") || !revHtml.includes('data-action="rate-hint" data-stars="5"')) {
    errors.push("mostrarTabelaRevelacao (Offline) não renderizou card de avaliação de 1 a 5 estrelas");
  }

  // Online reveal mostra avaliação apenas para o impostor local
  HubOnline.isOnline = true;
  HubOnline.isHost = false;
  HubOnline.playerName = "Gustavo";
  HubOnline.currentMode = "impostor";
  HubOnline.currentTema = "Filmes & Séries";
  HubOnline.isPerguntaMode = false;
  HubOnline.tableResults = [
    { name: "Gustavo", card: "IMPOSTOR", hint: "Multiverso em colisão.", isImp: true, secretWord: "Vingadores: Doomsday", theme: "Filmes & Séries", hintType: "phrase", hintLevel: "medio", roundUid: "ci-on-29" },
    { name: "Ana", card: "Vingadores: Doomsday", hint: null, isImp: false },
    { name: "Bia", card: "Vingadores: Doomsday", hint: null, isImp: false }
  ];
  HubGame.mostrarTabelaRevelacaoOnline();
  if (!elCache.card.innerHTML.includes("hint-rating-card")) {
    errors.push("mostrarTabelaRevelacaoOnline não exibiu avaliação de 1 a 5 estrelas para o impostor");
  }
  HubOnline.playerName = "Ana";
  HubGame.mostrarTabelaRevelacaoOnline();
  if (elCache.card.innerHTML.includes("hint-rating-card")) {
    errors.push("mostrarTabelaRevelacaoOnline exibiu avaliação de dica para jogador inocente");
  }
  HubOnline.leaveRoom();

  // Normalização de payload e rejeição de nota fora de 1..5
  const goodRow = HubSupabase.normalizeHintRatingPayload({
    theme: "Filmes & Séries", word: "Vingadores: Doomsday", hint_text: "Multiverso em colisão.",
    hint_type: "phrase", hint_level: "medio", game_mode: "impostor", environment: "offline",
    stars: 5, feedback_tag: "equilibrada", round_uid: "ci-29"
  });
  if (!goodRow || goodRow.stars !== 5 || goodRow.feedback_tag !== "equilibrada") {
    errors.push("HubSupabase.normalizeHintRatingPayload rejeitou payload válido");
  }
  const badRow = HubSupabase.normalizeHintRatingPayload({
    theme: "Filmes & Séries", word: "Vingadores: Doomsday", hint_text: "x", stars: 9
  });
  if (badRow !== null) {
    errors.push("HubSupabase.normalizeHintRatingPayload aceitou stars=9 fora de 1..5");
  }
}

// 30) Filtro "Só palavras mais famosas": cobertura 100%, contagens pré/pós-load, in-place UI sem resetar scroll, Misto e persistência
{
  let totalFamousAll = 0;
  for (const tName of themeNames) {
    const tObj = DB[tName];
    const items = tObj.items || [];
    const missingBool = items.filter(it => typeof it.famous !== "boolean");
    if (missingBool.length > 0) {
      errors.push(`Tema "${tName}" tem ${missingBool.length} item(ns) sem campo booleano famous`);
    }
    const famousItems = items.filter(it => it.famous === true);
    totalFamousAll += famousItems.length;
    const ratio = items.length ? famousItems.length / items.length : 0;
    if (ratio < 0.20 || ratio > 0.65) {
      errors.push(`Tema "${tName}" com taxa famous fora do intervalo 20%-65%: ${(ratio * 100).toFixed(1)}% (${famousItems.length}/${items.length})`);
    }
    // Cada subcategoria precisa ter ao menos 3 famosos (ou 100% se sub <= 4)
    for (const sk of Object.keys(tObj.subcategories || {})) {
      const subItems = items.filter(it => it.sub === sk);
      const subFamous = subItems.filter(it => it.famous === true);
      const minReq = subItems.length <= 4 ? subItems.length : 3;
      if (subFamous.length < minReq) {
        errors.push(`Subcategoria "${tName}/${sk}" tem apenas ${subFamous.length} famosos (mín ${minReq})`);
      }
    }
    if (tObj.books) {
      for (const bk of Object.keys(tObj.books)) {
        const bkFamous = items.filter(it => it.book === bk && it.famous === true).length;
        if (bkFamous < 2) errors.push(`Livro "${tName}/${bk}" tem apenas ${bkFamous} famosos (mín 2)`);
      }
    }
    if (tObj.platforms) {
      for (const pk of Object.keys(tObj.platforms)) {
        const pkFamous = items.filter(it => it.platform === pk && it.famous === true).length;
        if (pkFamous < 5) errors.push(`Streaming "${tName}/${pk}" tem apenas ${pkFamous} famosos (mín 5)`);
      }
    }
    // Confirma que manifesto tem famousCount e famousSubCounts consistentes
    if (tObj.famousCount !== famousItems.length) {
      errors.push(`Manifesto "${tName}" famousCount=${tObj.famousCount} != ${famousItems.length}`);
    }
  }
  if (totalFamousAll < 1800) {
    errors.push(`Total de palavras famosas muito baixo: ${totalFamousAll} (mín 1800)`);
  }

  // Testa toggle em tema específico + atualização in-place sem destruir innerHTML
  const shTema = "Super-herói";
  const allShCount = GameFilters.getActiveWordsCount(shTema);
  HubGame.filtroTemaAtual = shTema;
  HubGame.showScreen("filtro_tema");
  const htmlBefore = elCache.card.innerHTML;
  if (!htmlBefore.includes('data-action="filter-toggle-famous"') || !htmlBefore.includes("Só palavras mais famosas")) {
    errors.push("renderFiltroTema não renderizou o toggle 'Só palavras mais famosas'");
  }
  GameFilters.toggleFamousOnly(shTema);
  const famousShCount = GameFilters.getActiveWordsCount(shTema);
  if (!(famousShCount > 0 && famousShCount < allShCount)) {
    errors.push(`toggleFamousOnly("${shTema}") não reduziu a contagem corretamente: ${famousShCount} vs ${allShCount}`);
  }
  const famousWords = GameFilters.getWordsForTheme(shTema);
  if (famousWords.length !== famousShCount) {
    errors.push(`getWordsForTheme("${shTema}").length (${famousWords.length}) != getActiveWordsCount (${famousShCount})`);
  }
  // Valida que TODAS as palavras retornadas realmente têm famous === true
  const famousSet = new Set(DB[shTema].items.filter(it => it.famous === true).map(it => it.name));
  if (famousWords.some(w => !famousSet.has(w))) {
    errors.push(`getWordsForTheme("${shTema}") retornou palavra não-famosa com famousOnly ligado`);
  }
  // Testa pré-load simulando _loaded=false
  const prevLoaded = DB[shTema]._loaded;
  DB[shTema]._loaded = false;
  const preloadFamousCount = GameFilters.getActiveWordsCount(shTema);
  DB[shTema]._loaded = prevLoaded;
  if (preloadFamousCount !== famousShCount) {
    errors.push(`Contagem pré-load famous (${preloadFamousCount}) divergiu da pós-load (${famousShCount})`);
  }
  // Testa in-place syncFiltroTemaUI + persistência no localStorage
  HubGame.syncFiltroTemaUI(shTema);
  const savedFamousRaw = localStorageMock.getItem("hub_game_famous_only");
  if (!savedFamousRaw || !JSON.parse(savedFamousRaw)[shTema]) {
    errors.push("GameFilters não persistiu hub_game_famous_only no localStorage");
  }
  // Testa Misto com Só Mais Famosas
  const allMisto = GameFilters.getActiveWordsCount("Misto");
  GameFilters.toggleFamousOnly("Misto");
  const famousMisto = GameFilters.getActiveWordsCount("Misto");
  if (!(famousMisto > 0 && famousMisto < allMisto)) {
    errors.push(`toggleFamousOnly("Misto") não reduziu contagem: ${famousMisto} vs ${allMisto}`);
  }
  HubGame.showScreen("filtro_misto");
  if (!elCache.card.innerHTML.includes('data-action="misto-toggle-famous"')) {
    errors.push("renderFiltroMisto não renderizou toggle 'Só palavras mais famosas'");
  }
  // Restaura estado limpo
  GameFilters.setFamousOnly(shTema, false);
  GameFilters.setFamousOnly("Misto", false);
}

if (errors.length) {
  console.error(JSON.stringify(errors, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ ok: true, themes: themeNames.length }));
"""
    res = subprocess.run(
        ["node", "-e", node_script, str(repo_dir)],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        try:
            return json.loads(res.stderr)
        except Exception:
            return [f"Falha nos testes Node: {(res.stderr or res.stdout).strip()}"]
    return []


def check_hint_balance(repo_dir: Path) -> list:
    analyzer = repo_dir / "tools" / "hint_balance_analyzer.py"
    themes_dir = repo_dir / "data" / "themes"
    if not analyzer.exists() or not themes_dir.is_dir():
        return []
    with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as tf:
        out_path = Path(tf.name)
    try:
        res = subprocess.run(
            [sys.executable, str(analyzer), "--dir", str(themes_dir), "--output", str(out_path)],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            return [f"hint_balance_analyzer falhou: {res.stderr.strip()}"]
        metrics = json.loads(out_path.read_text(encoding="utf-8"))
        g = metrics.get("global", {})
        errs = []
        for k in (
            "items_with_abstract_words",
            "items_with_abstract_levels",
            "proper_nouns_in_levels",
            "bilingual_or_stem_leaks",
            "shared_pool_phrases",
            "typos",
            "duplicate_items",
            "duplicate_level_sets",
            "duplicate_words4_sets",
            "missing_or_invalid_phrase_levels",
        ):
            if g.get(k, 0) > 0:
                errs.append(f"Qualidade das dicas: {k} = {g.get(k)} (esperado 0)")
        return errs
    finally:
        out_path.unlink(missing_ok=True)


def run_ci(repo_dir: Path) -> bool:
    log_step("🤖", f"Iniciando CI em {repo_dir}")
    all_errors = []

    log_step("1/4", "Validando sintaxe JavaScript (node --check)...")
    errs = check_js_syntax(repo_dir)
    all_errors.extend(errs)

    log_step("2/4", "Validando referências de assets em index.html e data/...")
    errs = check_html_assets(repo_dir)
    all_errors.extend(errs)

    log_step("3/4", "Validando banco de dados e rodando 30 testes funcionais...")
    errs = check_data_and_functional_tests(repo_dir)
    all_errors.extend(errs)

    log_step("4/4", "Validando equilíbrio das dicas (hint_balance_analyzer)...")
    errs = check_hint_balance(repo_dir)
    all_errors.extend(errs)

    if all_errors:
        log_step("❌", f"CI falhou com {len(all_errors)} erro(s):")
        for e in all_errors:
            print(f"   - {e}")
        return False

    log_step("✅", "CI aprovado! Todos os testes e validações passaram.")
    return True


# =====================================================================
# 3. PIPELINE DE CD (DEPLOY NO CLOUDFLARE PAGES)
# =====================================================================
def _http_json(url, method="GET", token=None, body=None):
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {e.code} em {url}: {err_body}")


def _http_multipart(url, token, fields):
    boundary = "----HubJogosCICD" + uuid.uuid4().hex
    parts = []
    for name, value in fields.items():
        parts.append(f"--{boundary}\r\n".encode("utf-8"))
        parts.append(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8"))
        parts.append(value.encode("utf-8"))
        parts.append(b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    body = b"".join(parts)
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": f"multipart/form-data; boundary={boundary}",
    }
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {e.code} em {url}: {err_body}")


def stage_static_bundle(repo_dir: Path, staging_dir: Path, preview_url: str = None):
    shutil.copy2(repo_dir / "index.html", staging_dir / "index.html")
    shutil.copytree(repo_dir / "css", staging_dir / "css")
    shutil.copytree(repo_dir / "js", staging_dir / "js")
    if (repo_dir / "data").is_dir():
        shutil.copytree(repo_dir / "data", staging_dir / "data")
    if (repo_dir / "icons").is_dir():
        shutil.copytree(repo_dir / "icons", staging_dir / "icons")
    for extra in ("manifest.webmanifest", "sw.js", "og-preview.png", "og-preview.jpg", "favicon.ico", "favicon.svg"):
        src = repo_dir / extra
        if src.exists():
            shutil.copy2(src, staging_dir / extra)

    if preview_url:
        clean_url = preview_url.rstrip("/")
        idx_file = staging_dir / "index.html"
        html = idx_file.read_text(encoding="utf-8")
        html = html.replace("https://hub-jogos-iota.vercel.app", clean_url)
        idx_file.write_text(html, encoding="utf-8")


def run_deploy(repo_dir: Path, account_id: str, project: str, branch: str, preview_url: str = None) -> bool:
    api_token = os.environ.get("CLOUDFLARE_API_TOKEN") or os.environ.get("CF_DEPLOY_TOKEN")
    if not api_token:
        log_step("❌", "Variável CLOUDFLARE_API_TOKEN não definida.")
        return False

    commit_msg = "deploy: atualização automática via ci_cd_bot.py"
    git_res = subprocess.run(
        ["git", "-C", str(repo_dir), "log", "-1", "--pretty=%s"],
        capture_output=True,
        text=True,
    )
    if git_res.returncode == 0 and git_res.stdout.strip():
        commit_msg = git_res.stdout.strip()

    with tempfile.TemporaryDirectory(prefix="hub-jogos-cd-") as tmp:
        dist_dir = Path(tmp) / "dist"
        dist_dir.mkdir(parents=True, exist_ok=True)
        stage_static_bundle(repo_dir, dist_dir, preview_url=preview_url)

        files = {}
        manifest = {}
        for root, _, filenames in os.walk(dist_dir):
            for fn in sorted(filenames):
                full = Path(root) / fn
                rel = "/" + full.relative_to(dist_dir).as_posix()
                raw = full.read_bytes()
                b64 = base64.b64encode(raw).decode("ascii")
                ext = full.suffix.lstrip(".")
                key = blake3_hex((b64 + ext).encode("utf-8"))[:32]
                if fn.endswith(".webmanifest"):
                    ctype = "application/manifest+json"
                else:
                    ctype, _ = mimetypes.guess_type(fn)
                files[key] = {
                    "key": key,
                    "value": b64,
                    "metadata": {"contentType": ctype or "application/octet-stream"},
                    "base64": True,
                    "size": len(b64),
                }
                manifest[rel] = key

        log_step("📦", f"Empacotados {len(manifest)} arquivos estáticos. Obtendo token de upload...")
        tok_res = _http_json(
            f"https://api.cloudflare.com/client/v4/accounts/{account_id}/pages/projects/{project}/upload-token",
            token=api_token,
        )
        jwt = tok_res["result"]["jwt"]

        all_hashes = list(files.keys())
        miss_res = _http_json(
            "https://api.cloudflare.com/client/v4/pages/assets/check-missing",
            method="POST",
            token=jwt,
            body={"hashes": all_hashes},
        )
        missing = miss_res.get("result", all_hashes)
        log_step("☁️", f"Assets alterados para upload: {len(missing)}/{len(all_hashes)}")

        batch = []
        batch_size = 0
        for h in missing:
            entry = files[h]
            payload = {
                "key": entry["key"],
                "value": entry["value"],
                "metadata": entry["metadata"],
                "base64": True,
            }
            if batch and batch_size + entry["size"] > 8_000_000:
                _http_json(
                    "https://api.cloudflare.com/client/v4/pages/assets/upload",
                    method="POST",
                    token=jwt,
                    body=batch,
                )
                batch = []
                batch_size = 0
            batch.append(payload)
            batch_size += entry["size"]
        if batch:
            _http_json(
                "https://api.cloudflare.com/client/v4/pages/assets/upload",
                method="POST",
                token=jwt,
                body=batch,
            )

        _http_json(
            "https://api.cloudflare.com/client/v4/pages/assets/upsert-hashes",
            method="POST",
            token=jwt,
            body={"hashes": all_hashes},
        )

        dep_res = _http_multipart(
            f"https://api.cloudflare.com/client/v4/accounts/{account_id}/pages/projects/{project}/deployments",
            token=api_token,
            fields={
                "manifest": json.dumps(manifest),
                "branch": branch,
                "commit_message": commit_msg,
            },
        )
        dep = dep_res.get("result", {})
        dep_id = dep.get("id")
        dep_url = dep.get("url")
        log_step("🚀", f"Deploy iniciado: {dep_url} (aguardando confirmação...)")

        for _ in range(15):
            time.sleep(2)
            st = _http_json(
                f"https://api.cloudflare.com/client/v4/accounts/{account_id}/pages/projects/{project}/deployments/{dep_id}",
                token=api_token,
            ).get("result", {})
            stage = st.get("latest_stage", {})
            if stage.get("name") == "deploy" and stage.get("status") == "success":
                log_step("✅", f"Deploy concluído com sucesso! URL: {dep_url}")
                return True
            if stage.get("status") == "failure":
                log_step("❌", f"Deploy falhou no estágio {stage.get('name')}")
                return False

        log_step("⚠️", f"Deploy ainda em processamento; acompanhe em {dep_url}")
        return True


# =====================================================================
# 4. MODO ROBÔ CONTÍNUO (WATCH)
# =====================================================================
def get_head_sha(repo_dir: Path) -> str:
    res = subprocess.run(
        ["git", "-C", str(repo_dir), "rev-parse", "HEAD"],
        capture_output=True,
        text=True,
    )
    return res.stdout.strip() if res.returncode == 0 else ""


def run_watch(args):
    repo_dir = Path(args.repo).resolve()
    last_sha = None
    log_step("🤖", f"Robô CI/CD ativo monitorando {repo_dir} a cada {args.interval}s (Ctrl+C para parar)")
    while True:
        try:
            if args.pull:
                subprocess.run(["git", "-C", str(repo_dir), "pull", "--ff-only"], capture_output=True)
            sha = get_head_sha(repo_dir)
            if sha != last_sha:
                log_step("🔄", f"Novo commit detectado: {sha[:8]}")
                if run_ci(repo_dir):
                    if args.deploy:
                        run_deploy(repo_dir, args.account_id, args.project, args.branch, args.preview_url)
                last_sha = sha
            time.sleep(args.interval)
        except KeyboardInterrupt:
            log_step("👋", "Robô CI/CD encerrado pelo usuário.")
            return 0


def main():
    parser = argparse.ArgumentParser(description="Robô de CI/CD para o Hub de Jogos")
    parser.add_argument("--repo", default=str(ROOT), help="Diretório do repositório")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("ci", help="Roda apenas validação e testes automatizados")

    p_dep = sub.add_parser("deploy", help="Roda CI e, se aprovado, faz deploy no Cloudflare Pages")
    p_dep.add_argument("--account-id", required=True, help="Account ID da Cloudflare")
    p_dep.add_argument("--project", required=True, help="Nome do projeto no Cloudflare Pages")
    p_dep.add_argument("--branch", default="main", help="Branch alvo do deploy (padrão: main)")
    p_dep.add_argument("--preview-url", default=None, help="URL base para ajustar meta tags Open Graph no build")
    p_dep.add_argument("--skip-ci", action="store_true", help="Pula etapa de CI (não recomendado)")

    p_watch = sub.add_parser("watch", help="Roda em loop contínuo monitorando novos commits")
    p_watch.add_argument("--interval", type=int, default=60, help="Intervalo em segundos (padrão: 60)")
    p_watch.add_argument("--pull", action="store_true", help="Executa git pull --ff-only antes de checar")
    p_watch.add_argument("--deploy", action="store_true", help="Faz deploy automático após CI aprovado")
    p_watch.add_argument("--account-id", default="", help="Account ID da Cloudflare (se --deploy)")
    p_watch.add_argument("--project", default="", help="Projeto no Cloudflare Pages (se --deploy)")
    p_watch.add_argument("--branch", default="main", help="Branch alvo do deploy")
    p_watch.add_argument("--preview-url", default=None, help="URL base para Open Graph no build")

    args = parser.parse_args()
    repo_dir = Path(args.repo).resolve()

    if args.cmd == "ci":
        return 0 if run_ci(repo_dir) else 1

    if args.cmd == "deploy":
        if not args.skip_ci and not run_ci(repo_dir):
            log_step("🛑", "Deploy abortado porque o CI falhou.")
            return 1
        return 0 if run_deploy(repo_dir, args.account_id, args.project, args.branch, args.preview_url) else 1

    if args.cmd == "watch":
        if args.deploy and (not args.account_id or not args.project):
            parser.error("--deploy requer --account-id e --project")
        return run_watch(args)

    return 0


if __name__ == "__main__":
    sys.exit(main())
