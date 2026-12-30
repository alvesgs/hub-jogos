#!/usr/bin/env python3
"""Hint Balance Analyzer for Hub de Jogos.

Supports:
  --input <js/data.js>                Analyze monolithic js/data.js
  --dir <data/themes>                 Analyze split theme JSON directory
  --theme-file <data/themes/x.json>   Analyze a single theme JSON file
  --output <path.json>                Optional JSON metrics output path

Evaluates items on two axes (hint-balance-analyzer rubric):
  1. Semantic Coherence: banned universal abstractions in words & levels,
     zero stem overlap, duplicate level words.
  2. Giveaway Risk: direct/stem/bilingual leaks, Wikipedia superlatives and
     exact giveaway numbers, dictionary taxonomic openers (incl. Deus/Deusa/
     Criatura/Luta), mid-sentence proper-noun spoilers, proper nouns inside
     levels/words, shared template phrases across items, and suspicious typos.
"""
from __future__ import annotations

import argparse
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ABSTRACT_WORDS = {
    "conflito", "tensao", "destino", "energia", "ritmo", "movimento", "silencio",
    "forca", "estilo", "controle", "equilibrio", "impacto", "presenca", "detalhe",
    "contexto", "nuance", "enigma", "sinal", "acao", "clareza", "dominio",
    "voto", "limiar", "brado", "escolta", "trajetoria", "essencia", "historia",
    "mundo", "desafio", "suspense", "ruptura", "sistema", "visao", "influencia",
    "escala", "ordem", "base", "forma", "destaque", "clima", "marca", "adaptacao",
    "processo", "etapa", "valor", "sentido", "campo", "nivel", "passo", "lado",
    "parte", "tipo", "ponto", "ideia", "conceito", "foco", "fluxo", "instinto",
    "origens", "origem", "trama", "perigo", "impiedade", "perfidia", "soberba",
    "bravura", "solidez", "lampejo", "patrulha", "alcunha", "promessa",
    # Expanded from v2.3 audit (top repeated abstract fillers in levels.dificil/medio/facil)
    "rotina", "paciencia", "respeito", "amizade", "infancia", "descoberta",
    "familia", "orgulho", "mistura", "escolha", "reputacao", "vontade",
    "improviso", "atitude", "pressa", "trabalho", "organizacao", "reflexo",
    "confronto", "tradicao", "beleza", "coragem", "classico", "alegria",
    "misterio", "tempo", "calma", "emocao", "contraste", "superacao",
    "cultura", "determinacao", "jornada", "crescimento", "saudade", "drama",
    "experiencia", "qualidade", "intensidade", "disciplina", "dedicacao",
    "passagem", "sensacao", "momento", "lembranca", "mudanca", "evolucao",
    "potencia", "agilidade", "precisao", "versatilidade", "criatividade",
    "harmonia", "serenidade", "lealdade", "honra", "justica", "liberdade",
    "verdade", "correspondencia", "habilidade", "talento", "legado",
}

BILINGUAL_PAIRS = [
    ("dragon", "dragao"), ("dragon", "dragoes"),
    ("whale", "baleia"), ("baleia", "whale"),
    ("iron", "ferro"), ("heart", "coracao"),
    ("spider", "aranha"), ("bat", "morcego"),
    ("man", "homem"), ("woman", "mulher"),
    ("black", "negro"), ("black", "preto"), ("white", "branco"),
    ("red", "vermelho"), ("green", "verde"), ("blue", "azul"),
    ("gold", "dourado"), ("silver", "prateado"), ("star", "estrela"),
    ("war", "guerra"), ("wars", "guerra"),
    ("fire", "fogo"), ("ice", "gelo"), ("snow", "neve"),
    ("time", "tempo"), ("night", "noite"), ("shadow", "sombra"),
    ("dark", "sombrio"), ("dark", "escuro"),
    ("king", "rei"), ("queen", "rainha"),
    ("ghost", "fantasma"), ("wolf", "lobo"),
    ("cat", "gato"), ("dog", "cachorro"),
    ("shark", "tubarao"), ("snake", "cobra"),
    ("bird", "passaro"), ("lion", "leao"),
    ("bear", "urso"), ("tiger", "tigre"),
    ("moon", "lua"), ("sun", "sol"),
    ("sand", "areia"), ("stone", "pedra"),
    ("storm", "tempestade"), ("thunder", "trovao"),
    ("flash", "relampago"), ("witch", "bruxa"),
    ("magic", "magia"), ("wizard", "mago"),
    ("angel", "anjo"), ("devil", "demonio"), ("demon", "demonio"), ("demon", "demonios"),
    ("soul", "alma"), ("souls", "alma"), ("souls", "almas"),
    ("blood", "sangue"), ("death", "morte"),
    ("life", "vida"), ("dream", "sonho"),
    ("sword", "espada"), ("sword", "espadas"), ("shield", "escudo"),
    ("ring", "anel"), ("crown", "coroa"), ("throne", "trono"), ("thrones", "trono"),
    ("speed", "velocidade"), ("beach", "praia"),
    ("tennis", "tenis"), ("football", "futebol"), ("soccer", "futebol"),
    ("basketball", "basquete"), ("street", "rua"),
    ("world", "mundo"), ("city", "cidade"),
    ("castle", "castelo"), ("mirror", "espelho"),
    ("house", "casa"), ("school", "escola"), ("water", "agua"),
]

STOPWORDS = {
    "para", "como", "mais", "entre", "sobre", "pelo", "pela", "pelos", "pelas",
    "esse", "essa", "isso", "este", "esta", "isto", "aquele", "aquela",
    "quando", "onde", "qual", "quais", "todo", "toda", "todos", "todas",
    "muito", "muita", "pouco", "pouca", "seus", "suas", "dele", "dela",
    "deles", "delas", "sempre", "nunca", "ainda", "depois", "antes", "mesmo",
    "mesma", "outro", "outra", "outros", "outras", "contra", "desde", "apos",
    "cada", "qualquer", "tudo", "nada", "algo", "ninguem", "alguem", "aqui",
    "agora", "hoje", "ontem", "amanha", "logo", "quase", "apenas", "somente",
    "menos", "tambem", "porem", "contudo", "entanto", "porque", "portanto",
    "assim", "entao", "sendo", "tendo", "sido", "fosse", "foram", "eram",
    "estava", "estao", "esteja", "pode", "podem", "podia", "deve", "devem",
    "fazer", "feito", "feita", "the", "and", "for", "with", "from", "into",
    "over", "under", "that", "this", "your", "super", "parte", "dois", "tres",
    "nova", "novo", "grande", "pequeno", "pequena", "alto", "alta", "baixo",
    "baixa", "azul", "verde", "preto", "preta", "branco", "branca", "ouro",
    "prata", "vida", "mundo", "como", "pelo", "pela",
}

SUPERLATIVE_RE = re.compile(
    r"\b("
    r"o maior|a maior|o mais famos[oa]|a mais famos[oa]|o mais popular|a mais popular|"
    r"o mais alt[oa]|a mais alt[oa]|o mais antig[oa]|a mais antig[oa]|"
    r"o mais rapid[oa]|a mais rapid[oa]|o mais poderos[oa]|a mais poderos[oa]|"
    r"o mais cultuad[oa]|a mais cultuad[oa]|o mais querid[oa]|a mais querid[oa]|"
    r"o mais amad[oa]|a mais amad[oa]|o primeiro|a primeira|o unico|a unica|"
    r"o segundo maior|a segunda maior|"
    r"fundad[oa] por|criad[oa] por|liderad[oa] pel[oa]|estrelad[oa] por|"
    r"dirigid[oa] por|escrit[oa] por|ministro da|ministra da|"
    r"capital d[aeo]|simbolo maxim[oa]|recorde mundial"
    r")\b",
    re.IGNORECASE,
)

EXACT_NUMBER_GIVEAWAY_RE = re.compile(
    r"\b("
    r"oitocentos metros|setecentos metros|dezesseis bits|oito bits|sessenta e quatro bits|"
    r"sete reliquias|sete esferas|trinta moedas|cem criancas|doze trabalhos|"
    r"onze contra onze|quarenta dias|quarenta anos|cinco copas|oito fatias|"
    r"quatro bocas|cem leguas|nove minutos|noventa anos|onze fusos"
    r")\b",
    re.IGNORECASE,
)

DICTIONARY_OPENER_RE = re.compile(
    r"^(Aparelho|Utensílio|Utensilio|Ferramenta|Instrumento|Dispositivo|Aplicativo|"
    r"Plataforma|Esporte|Luta|Arte marcial|Jogo de|Filme de|Série de|Serie de|Anime de|"
    r"Banda|Cantor|Cantora|Ator|Atriz|País|Pais|Ilha|Cidade|Prato|Doce|Sobremesa|"
    r"Sanduíche|Sanduiche|Bebida|Crustáceo|Crustaceo|Felino|Marsupial|Ave|Peixe|"
    r"Réptil|Reptil|Mamífero|Mamifero|Profissional que|Médico que|Medico que|"
    r"Tradicional marca|Móvel de|Movel de|Cientista louco|Vigilante mascarado|"
    r"Levantador|Pão francês|Pao frances|Fitas transparentes|"
    r"Deus da|Deus do|Deus dos|Deus das|Deusa da|Deusa do|Deusa dos|Deusa das|"
    r"Criatura|Marca esportiva)\b"
)

COMMON_START_CAPS = {
    "Um", "Uma", "O", "A", "Os", "As", "No", "Na", "Nos", "Nas", "Do", "Da",
    "Dos", "Das", "Em", "Por", "Para", "Com", "Sem", "Sob", "Sobre", "Entre",
    "Seu", "Sua", "Seus", "Suas", "Esse", "Essa", "Este", "Esta", "Quando",
    "Onde", "Quem", "Que", "Mas", "E", "Ou", "Se", "Ao", "Aos", "Pela", "Pelo",
    "Ele", "Ela", "Eles", "Elas", "Foi", "Era", "Tem", "Pode", "Costuma",
    "Mistura", "Divide", "Passa", "Carrega", "Aposta", "Construiu", "Transforma",
}

COMMON_PORTUGUESE_PROPER_ALLOW = {
    "Brasil", "Brasileiro", "Brasileira", "Brasileiros", "Brasileiras",
    "Portugal", "Natal", "Páscoa", "Carnaval", "Internet", "Web", "TV",
    "Bíblia", "Bíblico", "Bíblica", "Deus", "Senhor", "Igreja",
}

TYPO_ALLOWLIST = {
    "penny", "johnny", "kenny", "jimmy", "tommy", "billy", "holly", "molly",
    "harry", "barry", "terry", "gerry", "danny", "benny", "manny", "jenny",
    "sonny", "vinny", "lenny", "sunny", "bunny", "funny", "scott", "matt",
    "brett", "pitt", "depp", "todd", "redd", "kidd", "abby", "gabby", "bobby",
    "robb", "peggy", "maggie", "iggy", "ziggy", "poppy", "happy", "hippie",
    "apple", "copper", "pepper", "chopper", "zipper", "flipper", "whopper",
    "waffle", "truffle", "buffy", "fluffy", "duffy", "cliff", "jeff", "staff",
    "pizza", "jazz", "buzz", "fuzz", "mozzarella", "paparazzi", "blizzard",
    "grizzly", "drizzle", "pizzaria", "ricotta", "ciabatta", "spaghetti",
    "cannoli", "panna", "cotta", "bruschetta", "cappuccino", "espresso",
    "latte", "macchiato", "affogato", "risotto", "prosciutto", "panettone",
    "fettuccine", "confetti", "graffiti", "ghetto", "motto", "ditto", "grotto",
    "stiletto", "cello", "bello", "bella", "stella", "ella", "donna", "anna",
    "emma", "gemma", "hannah", "savannah", "sienna", "vienna", "diana",
    "lille", "marseille", "versailles", "seattle", "battle", "cattle", "bottle",
    "little", "middle", "riddle", "saddle", "paddle", "fiddle", "buddy", "teddy",
    "eddie", "freddie", "butter", "bitter", "better", "letter", "matter",
    "twitter", "glitter", "attack", "block", "access", "soccer", "hockey",
    "vaccine", "broccoli", "gucci", "classic", "session", "mission", "killer",
    "thriller", "filler", "miller", "roller", "dollar", "collar", "pillar",
    "villa", "gorilla", "vanilla", "godzilla", "chinchilla", "tortilla", "paella",
    "nutella", "umbrella", "cinderella", "cruella", "ballad", "ballet", "gallery",
    "alligator", "alley", "valley", "trolley", "volley", "hollywood", "bollywood",
    "dolly", "polly", "sally", "kelly", "nelly", "wally", "jolly", "shaggy",
    "nugget", "baggage", "luggage", "leggings", "hobbit", "rabbit", "goblin",
    "ribbon", "rubber", "bubble", "dribble", "cabbage", "lobby", "hobby",
    "common", "hammer", "summer", "shimmer", "swimmer", "drummer", "grammar",
    "mammal", "mammoth", "gamma", "comma", "dilemma", "gummy", "mummy", "hummus",
    "summary", "command", "comment", "commerce", "immortal", "immune", "tennis",
    "dinner", "winner", "spinner", "runner", "scanner", "banner", "manner",
    "channel", "tunnel", "funnel", "flannel", "panel", "kennel", "cinnamon",
    "cannon", "lennon", "connor", "finn", "quinn", "glenn", "lynn", "minnie",
    "annie", "bonnie", "winnie", "raccoon", "cocoon", "tycoon", "balloon",
    "baboon", "lagoon", "buffalo", "giraffe", "gazelle", "wallaby", "quokka",
    "otter", "ferret", "hamster", "terrier", "poodle", "collie", "bulldog",
    "rottweiler", "whippet", "basset", "setter", "muffin", "puffin", "coffin",
    "coffee", "toffee", "griffin", "chiffon", "saffron", "souffle", "bizarre",
    "piazza", "puzzle", "muzzle", "hazard", "aladdin", "dallas", "tallinn",
    "amman", "ottawa", "cannes", "hannover", "stuttgart", "rotterdam", "brussels",
    "mallorca", "marbella", "sevilla", "valletta", "ferrari", "lamborghini",
    "bugatti", "maserati", "pagani", "ducati", "benelli", "kawasaki", "nissan",
    "dodge", "cadillac", "jeep", "peugeot", "rolls", "royce", "mclaren",
    "assassin", "fallout", "hollow", "stardew", "terraria", "rocket", "street",
    "bloodborne", "naruto", "shippuden", "attack", "jujutsu", "fullmetal",
    "harry", "potter", "dumbledore", "hufflepuff", "gotham", "smallville",
    "emblema", "brilhante", "cintilante", "excecao", "acesso", "sucesso",
    "processo", "excesso", "sessao", "expressao", "impressao", "depressao",
    "agressao", "progressao", "obsessao", "profissao", "missao", "cassete",
    "cassino", "bussola", "carrossel", "girassol", "aerossol", "ressaca",
    "assalto", "assado", "assassino", "assembleia", "assento", "assinar",
    "assinatura", "assistir", "assobio", "associar", "assombracao", "assombro",
    "assumir", "assunto", "assustar", "pessimo", "pessoa", "pessoal", "pessego",
    "passaro", "passar", "passeio", "passagem", "passageiro", "passaporte",
    "passado", "passarela", "massa", "massagem", "mousse", "nosso", "nossa",
    "vosso", "vossa", "posse", "possuir", "possivel", "ossada", "osso", "tosse",
    "gesso", "pressao", "pressa", "depressa", "expresso", "impresso", "impressora",
    "remessa", "promessa", "travessa", "travessao", "atravessar", "avesso",
    "condessa", "confessar", "congresso", "croissant", "descompasso", "escasso",
    "espesso", "fracasso", "grossa", "grosso", "ingresso", "interesse",
    "interessante", "missa", "missil", "necessario", "necessidade", "pessimismo",
    "possante", "premissa", "progresso", "russa", "russo", "sessenta", "sossego",
    "sucessao", "sucessor", "sussurro", "sussurrar", "travesseiro", "travessia",
    "vassoura", "vassalo", "caravela", "frenesi", "dossie",
}


def norm(text: str) -> str:
    nfd = unicodedata.normalize("NFD", str(text or ""))
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn").lower()


def tokenize(text: str) -> list[str]:
    return [t for t in re.split(r"[^a-z0-9]+", norm(text)) if len(t) >= 4 and t not in STOPWORDS]


def load_db_from_data_js(data_js_path: Path) -> dict:
    raw = data_js_path.read_text(encoding="utf-8")
    marker = "const THEME_DATABASE = "
    start = raw.find(marker)
    if start == -1:
        raise ValueError("THEME_DATABASE not found in js/data.js")
    json_start = start + len(marker)
    end = raw.find("\n};\n", json_start)
    if end == -1:
        raise ValueError("THEME_DATABASE closing delimiter not found")
    return json.loads(raw[json_start:end + 2])


def load_db_from_theme_file(theme_file: Path) -> dict:
    data = json.loads(theme_file.read_text(encoding="utf-8"))
    return {data["theme"]: {"items": data["items"]}}


def load_db_from_dir(themes_dir: Path) -> dict:
    db = {}
    for p in sorted(themes_dir.glob("*.json")):
        data = json.loads(p.read_text(encoding="utf-8"))
        db[data["theme"]] = {"items": data["items"]}
    return db


def find_suspicious_typos(text: str) -> list[str]:
    found = []
    if re.search(r"evid[eê]ncias?\s+paciente", text, re.IGNORECASE):
        found.append("evidências paciente")
    for m in re.finditer(r"\b[A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+)?\b", text):
        tok = m.group(0)
        nt = norm(tok)
        if nt in TYPO_ALLOWLIST or len(nt) < 5:
            continue
        if re.search(r"(arranna|gooool|caravelha|varredoura)", nt):
            found.append(tok)
        elif "nn" in nt and not any(
            x in nt for x in (
                "finn", "quinn", "glenn", "lynn", "johnn", "kenn", "penn",
                "benn", "donn", "ronn", "sonn", "bonn", "conn", "dinn", "winn",
                "spinn", "runn", "gunn", "scann", "bann", "mann", "plann", "tann",
                "chann", "tunn", "funn", "flann", "fenn", "cinn", "cann", "shann",
                "lenn", "dunn", "sinn", "gann", "jenn", "nann", "grann", "skinn",
                "tinn", "minn", "ann", "inn", "enn",
            )
        ):
            found.append(tok)
    return found


def has_capitalized_proper_word(w: str) -> bool:
    s = str(w or "").strip()
    if not s:
        return False
    return s[0].isupper() and len(s) >= 3 and s not in COMMON_PORTUGUESE_PROPER_ALLOW


def analyze_db(db: dict) -> dict:
    phrase_counts = Counter()
    word_global = Counter()
    name_to_themes: dict[str, list[str]] = defaultdict(list)

    for t_name, t_obj in db.items():
        for it in t_obj["items"]:
            name_to_themes[it["name"]].append(t_name)
            pl = it.get("phraseLevels") or {}
            pl_flat = []
            for lv in ("dificil", "medio", "facil"):
                pl_flat.extend(pl.get(lv) or [])
            for p in dict.fromkeys(list(it.get("phrases", [])) + pl_flat):
                phrase_counts[p] += 1
            for w in it.get("words", []):
                word_global[norm(w)] += 1

    cross_theme_collisions = {n: ts for n, ts in name_to_themes.items() if len(ts) > 1}

    global_metrics = Counter()
    by_theme: dict[str, dict] = {}
    samples: dict[str, dict] = {}

    for t_name, t_obj in db.items():
        t_metrics = Counter()
        t_samples = {
            "abstract_words": [],
            "abstract_levels": [],
            "proper_nouns_in_levels": [],
            "bilingual_or_stem_leaks": [],
            "superlatives_or_numbers": [],
            "dictionary_openers": [],
            "proper_noun_spoilers": [],
            "shared_phrases": [],
            "typos": [],
            "duplicate_items": [],
            "duplicate_level_sets": [],
            "invalid_phrase_levels": [],
        }

        seen_norm_names = {}
        seen_level_sets = {}
        seen_words4_sets = {}

        for it in t_obj["items"]:
            name = it["name"]
            nn = re.sub(r"[^a-z0-9]+", " ", norm(name)).strip()
            if nn in seen_norm_names:
                t_metrics["duplicate_items"] += 1
                global_metrics["duplicate_items"] += 1
                if len(t_samples["duplicate_items"]) < 8:
                    t_samples["duplicate_items"].append([seen_norm_names[nn], name])
            else:
                seen_norm_names[nn] = name

            words = it.get("words", [])
            phrases = it.get("phrases", [])
            levels = it.get("levels") or {}
            phrase_levels = it.get("phraseLevels") or {}
            pl_list = []
            pl_bad = False
            for lv in ("dificil", "medio", "facil"):
                arr = phrase_levels.get(lv)
                if not isinstance(arr, list) or len(arr) < 1:
                    pl_bad = True
                else:
                    for ps in arr:
                        ps_clean = str(ps or "").strip()
                        if len(ps_clean) < 25:
                            pl_bad = True
                        pl_list.append(ps_clean)
            if pl_bad or len({norm(x) for x in pl_list}) < 3:
                t_metrics["missing_or_invalid_phrase_levels"] += 1
                global_metrics["missing_or_invalid_phrase_levels"] += 1
                if len(t_samples["invalid_phrase_levels"]) < 8:
                    t_samples["invalid_phrase_levels"].append({"name": name, "phraseLevels": phrase_levels})

            all_phrases_checked = list(dict.fromkeys(list(phrases) + pl_list))
            level_words = []
            for lv in ("dificil", "medio", "facil"):
                level_words.extend(levels.get(lv) or [])

            lv_key = tuple(sorted(norm(w) for w in level_words))
            if lv_key:
                if lv_key in seen_level_sets:
                    t_metrics["duplicate_level_sets"] += 1
                    global_metrics["duplicate_level_sets"] += 1
                    if len(t_samples["duplicate_level_sets"]) < 8:
                        t_samples["duplicate_level_sets"].append([seen_level_sets[lv_key], name, list(lv_key)])
                else:
                    seen_level_sets[lv_key] = name

            w4_key = tuple(sorted(norm(w) for w in words))
            if w4_key:
                if w4_key in seen_words4_sets:
                    t_metrics["duplicate_words4_sets"] += 1
                    global_metrics["duplicate_words4_sets"] += 1
                else:
                    seen_words4_sets[w4_key] = name

            all_hint_words = list(dict.fromkeys(list(words) + level_words))

            t_metrics["items"] += 1
            t_metrics["total_words"] += len(words)
            t_metrics["total_level_words"] += len(level_words)
            t_metrics["total_phrases"] += len(all_phrases_checked)
            global_metrics["items"] += 1
            global_metrics["total_words"] += len(words)
            global_metrics["total_level_words"] += len(level_words)
            global_metrics["total_phrases"] += len(all_phrases_checked)

            name_toks = set(tokenize(name))
            name_stems = {t[:4] for t in name_toks if len(t) >= 4}
            all_p_norm = norm(" ".join(all_phrases_checked))
            p_stems = {t[:4] for t in re.split(r"[^a-z0-9]+", all_p_norm) if len(t) >= 4 and t not in STOPWORDS}
            phrases = all_phrases_checked

            bad_abs = [w for w in words if norm(w) in ABSTRACT_WORDS]
            bad_abs_lv = [w for w in level_words if norm(w) in ABSTRACT_WORDS]
            if bad_abs:
                t_metrics["items_with_abstract_words"] += 1
                global_metrics["items_with_abstract_words"] += 1
                if len(t_samples["abstract_words"]) < 8:
                    t_samples["abstract_words"].append({"name": name, "bad": bad_abs, "words": words})
            if bad_abs_lv:
                t_metrics["items_with_abstract_levels"] += 1
                global_metrics["items_with_abstract_levels"] += 1
                if len(t_samples["abstract_levels"]) < 8:
                    t_samples["abstract_levels"].append({"name": name, "bad": bad_abs_lv, "levels": levels})

            overlapping = [w for w in all_hint_words if len(norm(w)) >= 4 and norm(w)[:4] in p_stems]
            if not overlapping:
                t_metrics["words_zero_overlap_with_phrases"] += 1
                global_metrics["words_zero_overlap_with_phrases"] += 1

            proper_in_lv = [w for w in level_words if has_capitalized_proper_word(w)]
            if proper_in_lv:
                t_metrics["proper_nouns_in_levels"] += 1
                global_metrics["proper_nouns_in_levels"] += 1
                if len(t_samples["proper_nouns_in_levels"]) < 8:
                    t_samples["proper_nouns_in_levels"].append({"name": name, "bad": proper_in_lv})

            # Bilingual & stem leaks
            all_name_norm = norm(name)
            leak_hit = None
            for src_tok, tgt_tok in BILINGUAL_PAIRS:
                if re.search(rf"\b{src_tok}\b", all_name_norm):
                    for w in all_hint_words:
                        nw = norm(w)
                        if nw == tgt_tok or (len(tgt_tok) >= 4 and tgt_tok in nw):
                            leak_hit = f"word:{w} ({src_tok}->{tgt_tok})"
                            break
                    if not leak_hit:
                        for p in phrases:
                            if re.search(rf"\b{tgt_tok}\b", norm(p)):
                                leak_hit = f"phrase ({src_tok}->{tgt_tok}): {p}"
                                break
                if leak_hit:
                    break
            if not leak_hit:
                for w in all_hint_words:
                    nw = norm(w)
                    if len(nw) >= 5 and nw[:4] in name_stems and nw not in STOPWORDS:
                        leak_hit = f"stem-word:{w}"
                        break
            if leak_hit:
                t_metrics["bilingual_or_stem_leaks"] += 1
                global_metrics["bilingual_or_stem_leaks"] += 1
                if len(t_samples["bilingual_or_stem_leaks"]) < 8:
                    t_samples["bilingual_or_stem_leaks"].append({"name": name, "hit": leak_hit})

            # Title typos
            name_typos = find_suspicious_typos(name)
            if name_typos:
                t_metrics["typos"] += 1
                global_metrics["typos"] += 1
                if len(t_samples["typos"]) < 6:
                    t_samples["typos"].append({"name": name, "typos": name_typos, "where": "name"})

            for p in phrases:
                np = norm(p)
                if SUPERLATIVE_RE.search(np) or EXACT_NUMBER_GIVEAWAY_RE.search(np):
                    t_metrics["wikipedia_superlatives_and_numbers"] += 1
                    global_metrics["wikipedia_superlatives_and_numbers"] += 1
                    if len(t_samples["superlatives_or_numbers"]) < 6:
                        t_samples["superlatives_or_numbers"].append({"name": name, "phrase": p})

                if DICTIONARY_OPENER_RE.search(p):
                    t_metrics["dictionary_genus_openers"] += 1
                    global_metrics["dictionary_genus_openers"] += 1
                    if len(t_samples["dictionary_openers"]) < 6:
                        t_samples["dictionary_openers"].append({"name": name, "phrase": p})

                refined_caps = []
                for m in re.finditer(r"(?<!^)(?<![.!?]\s)\b([A-ZÀ-Ý][a-zà-ÿ]{3,})\b", p):
                    tok = m.group(1)
                    if tok not in COMMON_START_CAPS and tok not in COMMON_PORTUGUESE_PROPER_ALLOW:
                        refined_caps.append(tok)
                if refined_caps:
                    t_metrics["proper_noun_spoilers"] += 1
                    global_metrics["proper_noun_spoilers"] += 1
                    if len(t_samples["proper_noun_spoilers"]) < 6:
                        t_samples["proper_noun_spoilers"].append({"name": name, "caps": refined_caps[:4], "phrase": p})

                if phrase_counts[p] >= 2:
                    t_metrics["shared_pool_phrases"] += 1
                    global_metrics["shared_pool_phrases"] += 1
                    if len(t_samples["shared_phrases"]) < 6:
                        t_samples["shared_phrases"].append({"name": name, "count": phrase_counts[p], "phrase": p})

                typos = find_suspicious_typos(p)
                if typos:
                    t_metrics["typos"] += 1
                    global_metrics["typos"] += 1
                    if len(t_samples["typos"]) < 6:
                        t_samples["typos"].append({"name": name, "typos": typos, "phrase": p})

        n = max(1, t_metrics["items"])
        abs_rate = max(t_metrics["items_with_abstract_words"], t_metrics["items_with_abstract_levels"]) / n
        overlap_miss = t_metrics["words_zero_overlap_with_phrases"] / n
        coherence_score = max(0, round(100 * (1 - 0.65 * abs_rate - 0.35 * overlap_miss)))
        np_tot = max(1, t_metrics["total_phrases"])
        giveaway_rate = (
            t_metrics["bilingual_or_stem_leaks"]
            + t_metrics["wikipedia_superlatives_and_numbers"]
            + t_metrics["dictionary_genus_openers"]
            + t_metrics["proper_nouns_in_levels"]
            + 0.4 * t_metrics["proper_noun_spoilers"]
        ) / np_tot
        giveaway_balance_score = max(0, min(100, round(100 * (1 - min(1.0, giveaway_rate)))))
        t_metrics["coherence_score_est"] = coherence_score
        t_metrics["giveaway_balance_score_est"] = giveaway_balance_score

        by_theme[t_name] = dict(t_metrics)
        samples[t_name] = t_samples

    return {
        "global": {
            **dict(global_metrics),
            "themes": len(db),
            "cross_theme_collisions": len(cross_theme_collisions),
            "unique_words_used": len(word_global),
            "top_25_words": word_global.most_common(25),
            "top_10_shared_phrases": [(p, c) for p, c in phrase_counts.most_common(10) if c >= 2],
        },
        "by_theme": by_theme,
        "samples": samples,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Read-only Hint Balance Analyzer")
    grp = ap.add_mutually_exclusive_group(required=True)
    grp.add_argument("--input", help="Path to monolithic js/data.js")
    grp.add_argument("--dir", help="Path to split data/themes directory")
    grp.add_argument("--theme-file", help="Path to a single theme JSON file")
    ap.add_argument("--output", help="Optional path to output JSON metrics file")
    args = ap.parse_args()

    if args.input:
        db = load_db_from_data_js(Path(args.input))
    elif args.dir:
        db = load_db_from_dir(Path(args.dir))
    else:
        db = load_db_from_theme_file(Path(args.theme_file))

    result = analyze_db(db)
    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    g = result["global"]
    print("=== HINT BALANCE ANALYZER ===")
    for k in [
        "themes", "items", "total_words", "total_level_words", "total_phrases",
        "items_with_abstract_words", "items_with_abstract_levels",
        "proper_nouns_in_levels", "words_zero_overlap_with_phrases",
        "bilingual_or_stem_leaks", "wikipedia_superlatives_and_numbers",
        "dictionary_genus_openers", "proper_noun_spoilers",
        "shared_pool_phrases", "duplicate_items", "duplicate_level_sets",
        "duplicate_words4_sets", "missing_or_invalid_phrase_levels", "typos",
    ]:
        print(f"  {k:36s}: {g.get(k, 0)}")
    for t_name, m in result["by_theme"].items():
        print(f"  [{t_name}] coherence={m['coherence_score_est']} balance={m['giveaway_balance_score_est']}")
    print("Top 10 words:", g["top_25_words"][:10])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
