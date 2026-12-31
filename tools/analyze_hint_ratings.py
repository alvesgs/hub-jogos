#!/usr/bin/env python3
"""Analisador de Padrões de Dicas Avaliadas pelos Jogadores (Supabase -> Relatório).

Consulta a tabela `hint_ratings` e a view `hint_quality_patterns` no projeto
Supabase `hub-jogos`, extraindo o que torna uma dica 4-5★ excelente versus o
que faz uma dica receber 1-2★ (muito fácil, muito difícil ou sem sentido).

Uso:
  python3 tools/analyze_hint_ratings.py
  python3 tools/analyze_hint_ratings.py --output scratch/hint_patterns_report.json
"""
from __future__ import annotations

import argparse
import json
import statistics
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

SUPABASE_REST_URL = "https://eqcgirysgnkrrcaweiqb.supabase.co/rest/v1"
SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Fe2uUS1SABXcemqqUDa4SQ_pPHjIYbx"


def fetch_json(endpoint: str) -> list[dict]:
    req = urllib.request.Request(
        f"{SUPABASE_REST_URL}/{endpoint}",
        headers={
            "apikey": SUPABASE_PUBLISHABLE_KEY,
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def analyze_ratings(rows: list[dict], patterns: list[dict]) -> dict:
    if not rows:
        return {
            "total_votes": 0,
            "message": "Nenhuma avaliação registrada ainda. Jogue partidas e avalie as dicas de 1 a 5 estrelas!",
        }

    stars_all = [r["stars"] for r in rows]
    by_type = defaultdict(list)
    by_level = defaultdict(list)
    by_theme = defaultdict(list)
    tags = Counter(r["feedback_tag"] for r in rows if r.get("feedback_tag"))
    good_phrase_lens = []
    bad_phrase_lens = []
    good_word_lens = []
    bad_word_lens = []

    for r in rows:
        st = int(r["stars"])
        ht = r.get("hint_type", "word")
        hl = r.get("hint_level", "medio")
        th = r.get("theme", "Geral")
        txt = str(r.get("hint_text") or "").strip()

        by_type[ht].append(st)
        by_level[f"{ht}:{hl}"].append(st)
        by_theme[th].append(st)

        if ht == "phrase":
            (good_phrase_lens if st >= 4 else bad_phrase_lens if st <= 2 else []).append(len(txt))
        else:
            (good_word_lens if st >= 4 else bad_word_lens if st <= 2 else []).append(len(txt))

    def summarize(bucket: dict[str, list[int]]) -> dict:
        out = {}
        for k, vals in sorted(bucket.items()):
            out[k] = {
                "votes": len(vals),
                "avg_stars": round(statistics.mean(vals), 2),
                "good_pct": round(100.0 * sum(1 for v in vals if v >= 4) / len(vals), 1),
                "bad_pct": round(100.0 * sum(1 for v in vals if v <= 2) / len(vals), 1),
            }
        return out

    gold_standard = [
        p for p in patterns
        if float(p.get("avg_stars", 0)) >= 4.0
    ]
    gold_standard.sort(key=lambda x: (-float(x["avg_stars"]), -int(x["votes"])))

    needs_rewrite = [
        p for p in patterns
        if float(p.get("avg_stars", 5)) <= 2.5
    ]
    needs_rewrite.sort(key=lambda x: (float(x["avg_stars"]), -int(x["votes"])))

    return {
        "total_votes": len(rows),
        "avg_stars": round(statistics.mean(stars_all), 2),
        "distribution": dict(sorted(Counter(stars_all).items())),
        "feedback_tags": dict(tags.most_common()),
        "by_type": summarize(by_type),
        "by_type_and_level": summarize(by_level),
        "by_theme": summarize(by_theme),
        "length_patterns": {
            "good_phrase_avg_chars": round(statistics.mean(good_phrase_lens), 1) if good_phrase_lens else None,
            "bad_phrase_avg_chars": round(statistics.mean(bad_phrase_lens), 1) if bad_phrase_lens else None,
            "good_word_avg_chars": round(statistics.mean(good_word_lens), 1) if good_word_lens else None,
            "bad_word_avg_chars": round(statistics.mean(bad_word_lens), 1) if bad_word_lens else None,
        },
        "gold_standard_examples": gold_standard[:25],
        "flagged_for_rewrite": needs_rewrite[:25],
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Analisa padrões de qualidade das dicas avaliadas no Supabase")
    ap.add_argument("--output", help="Caminho opcional para salvar relatório JSON")
    args = ap.parse_args()

    rows = fetch_json("hint_ratings?select=*&order=created_at.desc&limit=5000")
    patterns = fetch_json("hint_quality_patterns?select=*&order=avg_stars.desc&limit=2000")
    report = analyze_ratings(rows, patterns)

    if args.output:
        out = Path(args.output)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print("=== RELATÓRIO DE AVALIAÇÕES DAS DICAS (SUPABASE) ===")
    print(f"Total de votos: {report['total_votes']}")
    if report["total_votes"] == 0:
        print(report["message"])
        return 0
    print(f"Média geral: {report['avg_stars']} ★ | Distribuição: {report['distribution']}")
    print(f"Tags mais marcadas: {report['feedback_tags']}")
    print("Por estilo/grau:", json.dumps(report["by_type_and_level"], ensure_ascii=False))
    print("Padrão de tamanho:", json.dumps(report["length_patterns"], ensure_ascii=False))
    print(f"Dicas Padrão Ouro (>=4★): {len(report['gold_standard_examples'])}")
    print(f"Dicas sinalizadas para revisão (<=2.5★): {len(report['flagged_for_rewrite'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
