#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Fatia js/data.js monolítico em:
  - data/themes/<slug>.json  (16 arquivos carregados sob demanda + cache SW)
  - data/modes.json          (PARES + PERGUNTAS_INVERTIDAS)
  - js/data.js               (manifest leve < 35 KB + HubDataLoader + CSPRNG getHintForWord)

Uso:
  python3 tools/split_data_by_theme.py --source <data.js_monolitico>
  python3 tools/split_data_by_theme.py --refresh-manifest
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_VERSION = "17"


def slugify(name: str) -> str:
    nfd = unicodedata.normalize("NFD", name)
    ascii_str = "".join(c for c in nfd if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", ascii_str.lower()).strip("-")


MANIFEST_TEMPLATE = """/**
 * HUB DE JOGOS - MANIFEST LEVE + CARREGADOR ASSÍNCRONO DE TEMAS (v{version})
 * Os itens de cada tema vivem em ./data/themes/<slug>.json e os modos
 * Duplas/Perguntas em ./data/modes.json (pré-aquecidos em idle e cacheados pela PWA).
 */

const THEME_DATABASE = {manifest_json};

// Dicas indexadas sob demanda conforme cada tema é carregado
const ITEM_HINTS = {{}};
const ITEM_HINTS_BY_THEME = {{}};
const PARES = {{}};
const PERGUNTAS_INVERTIDAS = [];

function _secureRandIndex(max) {{
  if (max <= 1) return 0;
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {{
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let x;
    do {{
      crypto.getRandomValues(buf);
      x = buf[0];
    }} while (x >= limit);
    return x % max;
  }}
  return Math.floor(Math.random() * max);
}}

const HubDataLoader = {{
  DATA_VERSION: "{version}",
  _themePromises: {{}},
  _modesPromise: null,
  _modesLoaded: false,
  _prewarmScheduled: false,

  indexThemeItems(themeName, items) {{
    const tObj = THEME_DATABASE[themeName];
    if (!tObj || !Array.isArray(items)) return [];
    tObj.items = items;
    tObj._loaded = true;
    tObj.itemCount = items.length;
    const subCounts = {{}};
    const bookCounts = {{}};
    const platformCounts = {{}};
    let famousCount = 0;
    const famousSubCounts = {{}};
    const famousBookCounts = {{}};
    const famousPlatformCounts = {{}};
    if (!ITEM_HINTS_BY_THEME[themeName]) ITEM_HINTS_BY_THEME[themeName] = {{}};
    for (let i = 0; i < items.length; i++) {{
      const it = items[i];
      if (!it || !it.name) continue;
      const isFamous = it.famous === true;
      if (isFamous) famousCount++;
      if (it.sub) {{
        subCounts[it.sub] = (subCounts[it.sub] || 0) + 1;
        if (isFamous) famousSubCounts[it.sub] = (famousSubCounts[it.sub] || 0) + 1;
      }}
      if (it.book) {{
        bookCounts[it.book] = (bookCounts[it.book] || 0) + 1;
        if (isFamous) famousBookCounts[it.book] = (famousBookCounts[it.book] || 0) + 1;
      }}
      if (it.platform) {{
        platformCounts[it.platform] = (platformCounts[it.platform] || 0) + 1;
        if (isFamous) famousPlatformCounts[it.platform] = (famousPlatformCounts[it.platform] || 0) + 1;
      }}
      const entry = {{
        words: it.words || [it.word || "segredo"],
        phrases: it.phrases || [it.phrase || "Preste muita atenção."],
        word: it.word || (it.words && it.words[0]) || "segredo",
        phrase: it.phrase || (it.phrases && it.phrases[0]) || "Preste muita atenção.",
        levels: it.levels || null,
        phraseLevels: it.phraseLevels || null
      }};
      ITEM_HINTS[it.name] = entry;
      ITEM_HINTS_BY_THEME[themeName][it.name] = entry;
    }}
    tObj.subCounts = subCounts;
    tObj.famousCount = famousCount;
    tObj.famousSubCounts = famousSubCounts;
    if (tObj.books) {{
      tObj.bookCounts = bookCounts;
      tObj.famousBookCounts = famousBookCounts;
    }}
    if (tObj.platforms) {{
      tObj.platformCounts = platformCounts;
      tObj.famousPlatformCounts = famousPlatformCounts;
    }}
    return items;
  }},

  async ensureThemeLoaded(themeName) {{
    const tObj = THEME_DATABASE[themeName];
    if (!tObj) return [];
    if (tObj._loaded && Array.isArray(tObj.items) && tObj.items.length) {{
      return tObj.items;
    }}
    if (this._themePromises[themeName]) {{
      return this._themePromises[themeName];
    }}
    const url = `./data/themes/${{tObj.slug}}.json?v=${{this.DATA_VERSION}}`;
    this._themePromises[themeName] = fetch(url)
      .then((res) => {{
        if (!res.ok) throw new Error(`HTTP ${{res.status}} ao carregar ${{tObj.slug}}`);
        return res.json();
      }})
      .then((payload) => {{
        const items = Array.isArray(payload) ? payload : (payload.items || []);
        return this.indexThemeItems(themeName, items);
      }})
      .catch((err) => {{
        delete this._themePromises[themeName];
        console.warn("HubDataLoader:", err);
        throw err;
      }});
    return this._themePromises[themeName];
  }},

  async ensureAllThemesLoaded() {{
    const names = Object.keys(THEME_DATABASE);
    await Promise.all(names.map((n) => this.ensureThemeLoaded(n)));
    return true;
  }},

  async ensureModesLoaded() {{
    if (this._modesLoaded) return true;
    if (this._modesPromise) return this._modesPromise;
    const url = `./data/modes.json?v=${{this.DATA_VERSION}}`;
    this._modesPromise = fetch(url)
      .then((res) => {{
        if (!res.ok) throw new Error(`HTTP ${{res.status}} ao carregar modes.json`);
        return res.json();
      }})
      .then((payload) => {{
        if (payload && payload.PARES && typeof payload.PARES === "object") {{
          Object.keys(payload.PARES).forEach((k) => {{
            if (!PARES[k]) PARES[k] = payload.PARES[k];
          }});
        }}
        if (payload && Array.isArray(payload.PERGUNTAS_INVERTIDAS)) {{
          const seen = new Set(PERGUNTAS_INVERTIDAS.map((p) => (p.pergunta || "").trim().toLowerCase()));
          payload.PERGUNTAS_INVERTIDAS.forEach((p) => {{
            const key = (p.pergunta || "").trim().toLowerCase();
            if (key && !seen.has(key)) {{
              PERGUNTAS_INVERTIDAS.push(p);
              seen.add(key);
            }}
          }});
        }}
        this._modesLoaded = true;
        return true;
      }})
      .catch((err) => {{
        this._modesPromise = null;
        console.warn("HubDataLoader modes:", err);
        throw err;
      }});
    return this._modesPromise;
  }},

  prewarmInIdle() {{
    if (this._prewarmScheduled || typeof window === "undefined" || typeof fetch !== "function") return;
    this._prewarmScheduled = true;
    const run = () => {{
      this.ensureModesLoaded().catch(() => {{}});
      const names = Object.keys(THEME_DATABASE);
      let idx = 0;
      const next = () => {{
        if (idx >= names.length) return;
        const name = names[idx++];
        const done = () => setTimeout(next, 120);
        this.ensureThemeLoaded(name).then(done, done);
      }};
      next();
    }};
    if (typeof window.requestIdleCallback === "function") {{
      window.requestIdleCallback(run, {{ timeout: 2000 }});
    }} else {{
      setTimeout(run, 1200);
    }}
  }}
}};

/**
 * Retorna uma dica para o impostor evitando repetição entre múltiplos impostores
 * e usando chave composta por tema para eliminar colisões de homônimos.
 */
function getHintForWord(word, hintType = "word", impostorIndex = 0, excludedHints = [], hintLevel = "medio", theme = null) {{
  const item = (theme && ITEM_HINTS_BY_THEME[theme] && ITEM_HINTS_BY_THEME[theme][word]) || ITEM_HINTS[word];
  const fallbackWords = ["enigma", "nuance", "sinal", "contraste", "detalhe", "ritmo", "contexto", "silêncio"];

  if (!item) {{
    return hintType === "phrase"
      ? "Preste muita atenção no que os outros disserem."
      : fallbackWords[impostorIndex % fallbackWords.length];
  }}

  if (hintType === "phrase") {{
    if (item.phraseLevels) {{
      const order = {{
        dificil: ["dificil", "medio", "facil"],
        medio: ["medio", "dificil", "facil"],
        facil: ["facil", "medio", "dificil"]
      }}[hintLevel] || ["medio", "dificil", "facil"];
      for (const lv of order) {{
        const free = (item.phraseLevels[lv] || []).filter((p) => !excludedHints.includes(p));
        if (free.length) return free[_secureRandIndex(free.length)];
      }}
    }}
    const list = Array.isArray(item.phrases) && item.phrases.length
      ? item.phrases
      : [item.phrase || "Preste atenção aos outros."];
    const available = list.filter((p) => !excludedHints.includes(p));
    if (available.length > 0) {{
      return available[_secureRandIndex(available.length)];
    }}
    return list[impostorIndex % list.length];
  }}

  if (item.levels) {{
    const order = {{
      dificil: ["dificil", "medio", "facil"],
      medio: ["medio", "dificil", "facil"],
      facil: ["facil", "medio", "dificil"]
    }}[hintLevel] || ["medio", "dificil", "facil"];
    for (const lv of order) {{
      const free = (item.levels[lv] || []).filter((w) => !excludedHints.includes(w));
      if (free.length) return free[_secureRandIndex(free.length)];
    }}
  }}

  const rawList = Array.isArray(item.words) && item.words.length
    ? item.words
    : [item.word || "enigma"];
  const cleanList = rawList
    .map((w) => String(w || "").trim().split(/[\\s(]/)[0].replace(/[^A-Za-zÀ-ÿ]/g, "").toLowerCase())
    .filter((w) => w.length >= 3);

  const list = cleanList.length ? cleanList : fallbackWords;
  const available = list.filter((w) => !excludedHints.includes(w));
  if (available.length > 0) {{
    return available[_secureRandIndex(available.length)];
  }}
  const extraAvailable = fallbackWords.filter((w) => !excludedHints.includes(w));
  if (extraAvailable.length > 0) {{
    return extraAvailable[_secureRandIndex(extraAvailable.length)];
  }}
  return list[impostorIndex % list.length];
}}

function getPerguntasInvertidas() {{
  return PERGUNTAS_INVERTIDAS;
}}

if (typeof window !== "undefined") {{
  window.HubDataLoader = HubDataLoader;
}}
"""


def build_manifest_entry(theme_name: str, meta: dict, items: list[dict]) -> dict:
    sub_counts = Counter(it["sub"] for it in items if it.get("sub"))
    famous_items = [it for it in items if it.get("famous") is True]
    famous_sub_counts = Counter(it["sub"] for it in famous_items if it.get("sub"))
    entry = {
        "icon": meta.get("icon", "🎮"),
        "color": meta.get("color", "#fff"),
        "slug": slugify(theme_name),
        "subcategories": meta.get("subcategories", {}),
        "itemCount": len(items),
        "subCounts": dict(sub_counts),
        "famousCount": len(famous_items),
        "famousSubCounts": dict(famous_sub_counts),
        "_loaded": False,
        "items": [],
    }
    if meta.get("books"):
        book_counts = Counter(it["book"] for it in items if it.get("book"))
        famous_book_counts = Counter(it["book"] for it in famous_items if it.get("book"))
        entry["books"] = meta["books"]
        entry["bookCounts"] = dict(book_counts)
        entry["famousBookCounts"] = dict(famous_book_counts)
    if meta.get("platforms"):
        platform_counts = Counter(it["platform"] for it in items if it.get("platform"))
        famous_platform_counts = Counter(it["platform"] for it in famous_items if it.get("platform"))
        entry["platforms"] = meta["platforms"]
        entry["platformCounts"] = dict(platform_counts)
        entry["famousPlatformCounts"] = dict(famous_platform_counts)
    return entry


def write_manifest(manifest: dict, out_js: Path) -> None:
    manifest_json = json.dumps(manifest, ensure_ascii=False, indent=2)
    out_js.write_text(
        MANIFEST_TEMPLATE.format(version=DATA_VERSION, manifest_json=manifest_json),
        encoding="utf-8",
    )


def split_from_source(source_js: Path, repo_root: Path) -> None:
    themes_dir = repo_root / "data" / "themes"
    themes_dir.mkdir(parents=True, exist_ok=True)
    node_script = r"""
const vm = require("vm"), fs = require("fs");
const code = fs.readFileSync(process.argv[1], "utf8");
const ctx = {};
vm.createContext(ctx);
vm.runInContext(code, ctx);
const out = {
  THEME_DATABASE: vm.runInContext("THEME_DATABASE", ctx),
  PARES: vm.runInContext("PARES", ctx),
  PERGUNTAS_INVERTIDAS: vm.runInContext("PERGUNTAS_INVERTIDAS", ctx),
};
process.stdout.write(JSON.stringify(out));
"""
    raw = subprocess.check_output(["node", "-e", node_script, str(source_js)], text=True)
    data = json.loads(raw)

    db = data["THEME_DATABASE"]
    manifest = {}
    total_items = 0
    for theme_name, obj in db.items():
        slug = slugify(theme_name)
        items = obj["items"]
        total_items += len(items)
        theme_payload = {"theme": theme_name, "slug": slug, "items": items}
        (themes_dir / f"{slug}.json").write_text(
            json.dumps(theme_payload, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        manifest[theme_name] = build_manifest_entry(theme_name, obj, items)

    modes_path = repo_root / "data" / "modes.json"
    modes_payload = {
        "PARES": data["PARES"],
        "PERGUNTAS_INVERTIDAS": data["PERGUNTAS_INVERTIDAS"],
    }
    modes_path.write_text(
        json.dumps(modes_payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    out_js = repo_root / "js" / "data.js"
    write_manifest(manifest, out_js)
    print(f"Split OK: {len(manifest)} temas, {total_items} itens")
    print(f"Manifest js/data.js: {out_js.stat().st_size} bytes")
    print(f"data/modes.json: {modes_path.stat().st_size} bytes")


def refresh_manifest(repo_root: Path) -> None:
    out_js = repo_root / "js" / "data.js"
    raw = out_js.read_text(encoding="utf-8")
    marker = "const THEME_DATABASE = "
    start = raw.find(marker) + len(marker)
    end = raw.find("\n};\n", start)
    current = json.loads(raw[start:end + 2])
    themes_dir = repo_root / "data" / "themes"
    manifest = {}
    total_items = 0
    for theme_name, meta in current.items():
        slug = slugify(theme_name)
        tf = themes_dir / f"{slug}.json"
        payload = json.loads(tf.read_text(encoding="utf-8"))
        items = payload["items"]
        total_items += len(items)
        merged_meta = dict(meta)
        if isinstance(payload.get("subcategories"), dict) and payload["subcategories"]:
            merged_meta["subcategories"] = payload["subcategories"]
        if isinstance(payload.get("platforms"), dict) and payload["platforms"]:
            merged_meta["platforms"] = payload["platforms"]
        manifest[theme_name] = build_manifest_entry(theme_name, merged_meta, items)
    write_manifest(manifest, out_js)
    print(f"Manifest atualizado: {len(manifest)} temas, {total_items} itens ({out_js.stat().st_size} bytes)")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", help="Caminho para data.js monolítico")
    ap.add_argument("--refresh-manifest", action="store_true", help="Recalcula contagens a partir de data/themes/*.json")
    ap.add_argument("--repo", default=str(ROOT), help="Raiz do repositório")
    args = ap.parse_args()
    repo_root = Path(args.repo).resolve()

    if args.refresh_manifest:
        refresh_manifest(repo_root)
    elif args.source:
        split_from_source(Path(args.source).resolve(), repo_root)
    else:
        ap.error("Informe --source ou --refresh-manifest")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
