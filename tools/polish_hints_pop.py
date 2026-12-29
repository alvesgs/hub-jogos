#!/usr/bin/env python3
"""
2ª passada profunda de qualidade nas dicas dos 8 temas (Metade 1 — Cultura Pop & Cotidiano):
  Super-herói, Famosos, Comida, Objeto, Lugar, Animal, Profissão, Jogos & Games.

IMPORTANTE:
- Lê `js/data.js` SOMENTE LEITURA (nunca modifica `js/data.js` diretamente).
- Gera `scripts/patches/hints_pop.json` apenas com os itens alterados.
- Executa validação estrita simulando a aplicação do patch sobre uma cópia em memória.

Uso:
  python3 scripts/polish_hints_pop.py
"""
from __future__ import annotations

import collections
import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Dict, List, Set, Tuple

ROOT = Path(__file__).resolve().parent.parent
DATA_JS = ROOT / "js" / "data.js"
OUT_JSON = ROOT / "scripts" / "patches" / "hints_pop.json"

sys.path.insert(0, str(ROOT / "scripts"))
import audit_and_balance_hints as abh  # noqa: E402

TARGET_THEMES: List[str] = [
    "Super-herói",
    "Famosos",
    "Comida",
    "Objeto",
    "Lugar",
    "Animal",
    "Profissão",
    "Jogos & Games",
]

# ---------------------------------------------------------------------------
# 1. Reescritas manuais para TODAS as 64 frases curtas (< 30 chars)
#    + frases vagas/biográficas curtas ou entregáveis nos mesmos itens
#    e nos casos de elogio genérico (30–40 chars) em Famosos/Lugar.
#    Chave: (tema, nome_do_item) -> dict {índice_da_frase: nova_frase}
#    (ou lista completa quando houver remoção/reescrita de mais de 1 frase).
# ---------------------------------------------------------------------------
PHRASE_INDEX_OVERRIDES: Dict[Tuple[str, str], Dict[int, str]] = {
    # --- Super-herói (6 itens com < 30 chars + limpeza de biografias diretas) ---
    ("Super-herói", "X-23"): {
        2: "Carrega a dor de ter sido treinada desde criança como arma descartável.",
        3: "Tenta honrar um legado pesado enquanto constrói a própria identidade.",
    },
    ("Super-herói", "Kitty Pryde"): {
        3: "Cresceu dentro da equipe e amadureceu até comandar missões decisivas.",
    },
    ("Super-herói", "Magia"): {
        3: "Vive dividida entre o peso de um passado sombrio e a lealdade aos colegas.",
    },
    ("Super-herói", "Wong"): {
        0: "Preserva rituais antigos com rigor enquanto mantém a ordem do santuário.",
        2: "Costuma ser o ponto de equilíbrio prático diante de ameaças místicas.",
    },
    ("Super-herói", "Shuri"): {
        2: "Quando o dever bateu à porta, uniu raciocínio rápido a coragem inesperada.",
        3: "Provoca a tradição com humor afiado sem abandonar o orgulho da coroa.",
    },
    ("Super-herói", "Solaris"): {
        2: "Deixa um rastro incandescente ao cruzar o céu em alta velocidade.",
    },

    # --- Famosos (47 itens com < 30 chars) ---
    ("Famosos", "Marjorie Estiano"): {
        3: "Alterna papéis intensos na dramaturgia com discrição absoluta fora das câmeras.",
    },
    ("Famosos", "Alcione"): {
        3: "Transforma noites inteiras em coro coletivo com presença firme e elegante.",
    },
    ("Famosos", "Simone Mendes"): {
        3: "Mantém proximidade constante com o público através de humor leve e espontâneo.",
    },
    ("Famosos", "Alceu Valença"): {
        3: "Carrega uma estética poética que une sertão, ladeira e psicodelia sonora.",
    },
    ("Famosos", "Dominguinhos"): {
        3: "Tirava melodias delicadas do fole com naturalidade que emocionava qualquer plateia.",
    },
    ("Famosos", "Woody Harrelson"): {
        3: "Transita com leveza entre sátira ácida e drama rural sem perder o charme.",
    },
    ("Famosos", "Matthew McConaughey"): {
        3: "Saiu de comédias românticas previsíveis para atuações intensas e introspectivas.",
    },
    ("Famosos", "Daniel Craig"): {
        3: "Trouxe olhar frio e fisicalidade seca a personagens cheios de segredos.",
    },
    ("Famosos", "Ben Affleck"): {
        3: "Alterna temporadas atrás das câmeras com grandes blockbusters e polêmicas na mídia.",
    },
    ("Famosos", "George Clooney"): {
        3: "Combina ironia elegante, ativismo discreto e faro apurado para roteiros políticos.",
    },
    ("Famosos", "Guillermo del Toro"): {
        3: "Constrói maquiagens e cenários táteis onde o grotesco ganha ternura rara.",
    },
    ("Famosos", "Charlize Theron"): {
        3: "Costuma assumir transformações radicais para viver personagens fortes e feridas.",
    },
    ("Famosos", "Michael B. Jordan"): {
        3: "Equilibra intensidade dramática e presença magnética em produções de grande escala.",
    },
    ("Famosos", "Michelle Yeoh"): {
        3: "Faz cenas coreografadas complexas parecerem dança natural sem perder emoção.",
    },
    ("Famosos", "Jet Li"): {
        3: "Contrasta calma monástica fora de combate com sequências rápidas e enxutas.",
    },
    ("Famosos", "Stephen Chow"): {
        3: "Transforma clichês de ação em comédia absurda cheia de coração e invenção.",
    },
    ("Famosos", "Cafu"): {
        3: "Ficou marcado por sorrir em decisões tensas e repetir jogadas até o apito final.",
    },
    ("Famosos", "Magic Paula"): {
        3: "Lia a quadra inteira segundos antes da defesa perceber o espaço aberto.",
    },
    ("Famosos", "Cesar Cielo"): {
        3: "Gastava a prova inteira em poucos fôlegos, decidindo tudo nos últimos metros.",
    },
    ("Famosos", "Fernando Scherer"): {
        3: "Depois das piscinas, manteve o jeito descontraído comentando provas na televisão.",
    },
    ("Famosos", "Amanda Nunes"): {
        3: "Encerrava combates aguardados antes que a torcida terminasse de se acomodar.",
    },
    ("Famosos", "Vitor Belfort"): {
        3: "Atravessou diferentes gerações do esporte adaptando o estilo para seguir competitivo.",
    },
    ("Famosos", "Manuel Neuer"): {
        3: "Muitas vezes antecipava passes perigosos bem longe da própria linha do gol.",
    },
    ("Famosos", "Tiger Woods"): {
        3: "Levava multidões a acompanhar em silêncio absoluto cada tacada decisiva na grama.",
    },
    ("Famosos", "Cássia Kis"): {
        3: "Conhecida por mergulhos intensos em personagens marcadas por culpa e tensão.",
    },
    ("Famosos", "Tiririca"): {
        3: "Levou bordões simples e roupas coloridas do picadeiro para a política nacional.",
    },
    ("Famosos", "Badauí"): {
        3: "Conecta a energia crua dos shows com relatos diretos de amizade e estrada.",
    },
    ("Famosos", "Lucas Silveira"): {
        3: "Experimenta arranjos eletrônicos e letras confessionais sem perder o pulso de banda.",
    },
    ("Famosos", "Cerol Lucio"): {
        3: "Transformou transmissões casuais em grande comunidade fiel ao cenário competitivo.",
    },
    ("Famosos", "Victor Augusto Coringa"): {
        3: "Segura horas de transmissão ao vivo misturando improviso, risada alta e rivalidade.",
    },
    ("Famosos", "Bruna Louise Standup"): {
        3: "Converte perrengues amorosos em monólogos ácidos com resposta rápida à plateia.",
    },
    ("Famosos", "Paulo Muzy"): {
        3: "Mistura tom calmo, termos técnicos e conselhos de disciplina nas redes sociais.",
    },
    ("Famosos", "Bianca Andrade Boca Rosa"): {
        3: "Transformou engajamento diário na internet em vitrine planejada para lançamentos.",
    },
    ("Famosos", "Mari Maria Makeup"): {
        3: "Usa vídeos rápidos de transformação visual para testar produtos diante dos fãs.",
    },
    ("Famosos", "Zé Felipe Cantor"): {
        3: "Aposta em refrões curtos e passos fáceis que dominam feeds em poucas horas.",
    },
    ("Famosos", "Fernanda Bande Loba"): {
        2: "Ganhou torcida apaixonada pela postura direta e ironia afiada nas discussões.",
    },
    ("Famosos", "Davi Brito Campeão"): {
        2: "Virou assunto diário fora da casa dividindo opiniões em qualquer roda de conversa.",
    },
    ("Famosos", "Frejat Barão"): {
        3: "Traz timbre rasgado e guitarras limpas que costuram baladas e refrões de estrada.",
    },
    ("Famosos", "Samuel Rosa"): {
        3: "Mistura melodias leves com letras solares que envelheceram bem nas rádios.",
    },
    ("Famosos", "Rogério Flausino"): {
        3: "Sustenta shows animados com refrões otimistas cantados em coro pela plateia.",
    },
    ("Famosos", "Dinho Ouro Preto"): {
        3: "Mantém postura elétrica no microfone mesmo décadas após os primeiros acordes.",
    },
    ("Famosos", "João Gordo"): {
        3: "Converteu rebeldia barulhenta em entrevistas francas e humor ácido na cozinha.",
    },
    ("Famosos", "Leandro Barbosa Leandrinho"): {
        3: "Entrava vindo do banco para acelerar o ritmo e quebrar defesas cansadas.",
    },
    ("Famosos", "Sheilla Castro"): {
        3: "Mantinha postura fria nos pontos finais quando o ginásio inteiro prendia a respiração.",
    },
    ("Famosos", "Jaqueline Carvalho"): {
        3: "Celebrava cada defesa difícil com intensidade que inflamava o restante da quadra.",
    },
    ("Famosos", "Fabiana Claudino"): {
        3: "Garantia segurança nas bolas rápidas pelo centro e serenidade em finais tensas.",
    },
    ("Famosos", "Ana Marcela Cunha"): {
        3: "Passa horas enfrentando correntes e água gelada em provas de pura resistência.",
    },

    # --- Famosos: reforço em elogios vagos de 30–40 chars ---
    ("Famosos", "Laura Cardoso"): {
        3: "Mesmo com poucos minutos de cena, rouba a atenção inteira com um gesto discreto.",
    },
    ("Famosos", "Antônio Fagundes"): {
        3: "Conhecido tanto pela pontualidade rígida em estúdio quanto pelo hábito da leitura.",
    },
    ("Famosos", "Gabriel Leone"): {
        3: "Alterna sotaques e épocas com naturalidade entre cinema de autor e minisséries.",
    },
    ("Famosos", "Ian McKellen"): {
        3: "Imprime dicção clássica e calor humano tanto em tragédias quanto em fantasias épicas.",
    },
    ("Famosos", "Javier Bardem"): {
        3: "Entrega vilões silenciosos que incomodam muito antes de erguer o tom de voz.",
    },
    ("Famosos", "Jenna Ortega"): {
        3: "Sabe segurar o olhar sem piscar para transformar cenas estranhas em humor seco.",
    },
    ("Famosos", "Mahershala Ali"): {
        3: "Prefere economia de gestos e silêncios longos para carregar tensão em cada cena.",
    },
    ("Famosos", "Dr. Dre"): {
        3: "Moldou batidas limpas e graves pesados que definiram gerações de estúdios.",
    },
    ("Famosos", "Oscar Schmidt"): {
        3: "Ficou célebre por recusar descansar enquanto houvesse bola em jogo no placar.",
    },
    ("Famosos", "Bia Haddad Maia"): {
        3: "Sustenta batalhas longas na linha de base mesmo em dias de torcida adversária.",
    },
    ("Famosos", "Diego Hypólito"): {
        3: "Superou quedas marcantes em grandes finais antes de voltar ao pódio emocionado.",
    },
    ("Famosos", "Wanderlei Silva"): {
        3: "Avançava sem recuar durante todo o combate, conquistando plateias no mundo inteiro.",
    },
    ("Famosos", "Luka Modric"): {
        3: "Controla a cadência da equipe com passes curtos de três dedos e fôlego incansável.",
    },
    ("Famosos", "Stênio Garcia"): {
        3: "Deu vida a tipos populares muito distintos ao longo de décadas na dramaturgia.",
    },
    ("Famosos", "Tarcísio Meira"): {
        3: "Ajudou a moldar o horário nobre nacional com postura clássica em cada estreia.",
    },
    ("Famosos", "Glória Menezes"): {
        3: "Alternou drama intenso e humor elegante em parcerias que atravessaram gerações.",
    },
    ("Famosos", "Alanzoka Alan"): {
        3: "Transformou sustos em jogos independentes e improviso em marca registrada nas lives.",
    },
    ("Famosos", "Nenê Hilário"): {
        3: "Abriu portas no garrafão internacional unindo força física e mobilidade incomum.",
    },
    ("Famosos", "Thaisa Daher"): {
        3: "Impunha respeito no bloqueio alto e em saques tensos nos momentos de virada.",
    },

    # --- Comida (8 itens com < 30 chars) ---
    ("Comida", "Pão com Linguiça Artesanal"): {
        2: "Perfuma quarteirões inteiros com fumaça quente e garante refeição farta na mão.",
    },
    ("Comida", "Buraco Quente de Carne Moída"): {
        2: "Pede guardanapo extra para evitar que o molho farto escorra na primeira mordida.",
    },
    ("Comida", "Pastel de Palmito"): {
        2: "Agrada quem prefere uma alternativa macia e delicada sem perder a casca crocante.",
    },
    ("Comida", "Cachorro Quente de Forno"): {
        3: "Costuma sumir rápido do tabuleiro em lanches coletivos de fim de tarde.",
    },
    ("Comida", "Esfiha Aberta de Frango"): {
        2: "Chega quentinha em bandejas largas e desaparece aos montes em pedidos de grupo.",
    },
    ("Comida", "Canjiquinha com Costelinha de Porco"): {
        2: "Pede panela funda e fogo paciente até engrossar o caldo aromático nas noites frias.",
    },
    ("Comida", "Bolo de Fubá Cremoso com Erva-Doce"): {
        1: "Perfuma a cozinha inteira ao assar e combina perfeitamente com café coado na hora.",
    },
    ("Comida", "Doce de Figo Verde em Calda"): {
        2: "Guarda perfume suave de frutas em conserva e brilho espesso nos vidros antigos.",
    },

    # --- Objeto (3 itens com < 30 chars) ---
    ("Objeto", "Escrivaninha de Madeira"): {
        3: "Costuma reunir luminária, porta-lápis e xícara esquecida ao lado do teclado.",
    },
    ("Objeto", "Mesa de Jantar Extensível"): {
        3: "Resolve a falta de espaço no dia comum e recebe todos com folga nos feriados.",
    },
    ("Objeto", "Decanter de Cristal"): {
        3: "Pede manuseio cuidadoso na lavagem para manter a transparência sem manchas.",
    },

    # --- Lugar (1 item no limiar de 30 chars, vago/clichê) ---
    ("Lugar", "Rio Ganges na Índia"): {
        3: "Recebe rituais ao amanhecer e ao entardecer ao longo de degraus cheios de velas.",
    },
}

# ---------------------------------------------------------------------------
# 2. Palavras-dica excessivamente repetidas que devem ser diversificadas
#    (se a palavra ocorrer acima do limite por tema OU do limite global,
#    substitui ocorrências excedentes por termos únicos da subcategoria).
# ---------------------------------------------------------------------------
PER_THEME_WORD_CAP = 12
GLOBAL_WORD_CAP = 20

# Limite mais rígido para as palavras genéricas mais batidas
STRICT_GENERIC_WORDS: Set[str] = {
    "ritmo", "silencio", "movimento", "controle", "detalhe", "equilibrio",
    "fama", "energia", "memoria", "presenca", "instinto", "foco", "precisao",
    "rotina", "sombra", "desafio", "estilo", "brilho", "legado", "pressao",
    "tempero", "agilidade", "velocidade", "impacto", "publico", "calor",
    "horizonte", "conforto", "ponto", "ordem", "tecnica", "textura", "alerta",
    "reflexo", "forca", "cultura", "estrategia", "sinal", "pulso", "cuidado",
    "aura", "marca", "tradicao", "ciclo", "vigilia", "calma", "alcance",
    "aroma", "estrutura", "beleza", "poder", "coragem", "honra", "destino",
    "vontade", "talento", "sucesso", "destaque", "icone", "carisma", "holofote",
    "palco", "sabor", "mistura", "camada", "frescor", "maciez", "funcao",
    "forma", "habito", "organizacao", "praticidade", "utilidade", "apoio",
    "peso", "base", "isolamento", "vida", "paisagem", "natureza", "tatica",
    "lenda", "disputa", "vitoria", "defesa", "adrenalina", "rigor", "zelo",
    "contato", "confianca", "atencao", "servico", "estudo", "entrega",
    "frieza", "malicia", "caos", "ruptura", "tensao", "dilema", "trama",
    "ruina", "vinganca", "dominio", "obsessao", "abismo", "estreia", "cena",
    "trajetoria", "perfil", "prestigio", "expressao", "aplauso", "influencia",
}
STRICT_PER_THEME_CAP = 8
STRICT_GLOBAL_CAP = 14

# Pools ricos por (tema, subcategoria) — APENAS palavras simples válidas (^[A-Za-zÀ-ÿ]{3,}$).
SUBCATEGORY_WORD_POOLS: Dict[Tuple[str, str], List[str]] = {
    # --- Super-herói (10 subcategorias) ---
    ("Super-herói", "marvel_herois"): [
        "aliado", "capa", "sentinela", "escudo", "resgate", "patrulha", "brado",
        "lealdade", "promessa", "emblema", "juramento", "voto", "esquadrão", "flanco",
        "vanguarda", "bastião", "estratagema", "reforço", "alcunha", "identidade",
        "sacrifício", "redenção", "cicatriz", "coro", "bravura", "ímpeto", "fagulha",
        "farol", "amparo", "convicção", "prudência", "altivez", "vigilância", "batalha",
        "retaliação", "firmeza", "trégua", "aliança", "escolta", "retaguarda", "limiar",
        "estandarte", "despertar", "herança", "relíquia", "invocação", "sentido", "miragem",
    ],
    ("Super-herói", "dc_herois"): [
        "emblema", "bastião", "juramento", "farol", "sentinela", "estatuto", "justiça",
        "virtude", "nobreza", "retidão", "altivez", "dignidade", "guardião", "patrulha",
        "insígnia", "promessa", "cidadela", "observatório", "metrópole", "vigilante",
        "esperança", "lealdade", "disciplina", "prudência", "sacrifício", "resgate",
        "aliança", "conclave", "relíquia", "portal", "horizonte", "trovão", "espelho",
        "escudo", "lampejo", "bravura", "ímpeto", "constância", "verdade", "pacto",
        "clareza", "firmeza", "solidez", "refúgio", "bússola", "estigma", "vigília",
    ],
    ("Super-herói", "marvel_viloes"): [
        "ardil", "traição", "usurpação", "ganância", "cobiça", "arrogância", "ameaça",
        "cerco", "emboscada", "cilada", "conspiração", "intriga", "farsa", "veneno",
        "tirania", "opressão", "subversão", "artimanha", "embuste", "extorsão",
        "soberba", "rancor", "ódio", "penumbra", "covil", "enigma", "chantagem",
        "sabotagem", "infiltração", "ruína", "súdito", "trono", "coroa", "decreto",
        "cálculo", "cinismo", "desprezo", "ferida", "astúcia", "escárnio", "perfídia",
        "impiedade", "tormenta", "névoa", "labirinto", "fissura", "abalo", "veredicto",
    ],
    ("Super-herói", "dc_viloes"): [
        "ardil", "cilada", "anarquia", "loucura", "escárnio", "sadismo", "rancor",
        "intriga", "emboscada", "chantagem", "farsa", "cinismo", "arrogância", "veneno",
        "usurpação", "sabotagem", "conspiração", "súdito", "penumbra", "enigma", "charada",
        "tormenta", "veredicto", "fúria", "delírio", "obsessão", "soberba", "impiedade",
        "tática", "desdém", "ameaça", "cerco", "fissura", "cativeiro", "refém", "mordaça",
        "desforra", "cobiça", "tirania", "corrupção", "submundo", "pacto", "espelho",
        "disfarce", "máscara", "ironia", "farsa", "sarcasmo",
    ],
    ("Super-herói", "anime_herois"): [
        "determinação", "superação", "treino", "mestre", "discípulo", "torneio", "laço",
        "companheiro", "espírito", "brado", "promessa", "desafio", "golpe", "postura",
        "respiração", "aura", "centelha", "combate", "rivalidade", "sonho", "perseverança",
        "disciplina", "esforço", "vitória", "derrota", "coragem", "ímpeto", "tenacidade",
        "despertar", "herança", "lâmina", "faixa", "dojo", "arena", "grito", "juramento",
        "aliança", "sacrifício", "resgate", "guardião", "caminhada", "jornada", "meta",
        "chama", "brisa", "nuvem", "relâmpago", "vigor",
    ],
    ("Super-herói", "anime_viloes"): [
        "soberba", "crueldade", "eclipse", "profecia", "maldição", "pacto", "usurpação",
        "sacrifício", "desdém", "cinismo", "intriga", "manipulação", "cobiça", "expurgo",
        "apocalipse", "cataclismo", "devastação", "tirania", "submissão", "estigma",
        "rancor", "veneno", "penumbra", "tormenta", "abismo", "fissura", "traição",
        "cilada", "arrogância", "ameaça", "império", "trono", "coroa", "decreto",
        "selo", "feitiço", "eco", "cinza", "névoa", "tempestade", "fúria", "terror",
        "desespero", "ironia", "cálculo", "sombra", "lâmina", "máscara",
    ],
    ("Super-herói", "the_boys_invincible"): [
        "hipocrisia", "marketing", "contrato", "patrocínio", "mídia", "escândalo",
        "brutalidade", "desilusão", "ceticismo", "cínico", "segredo", "vazamento",
        "corrupção", "fachada", "imagem", "audiência", "campanha", "extorsão", "trauma",
        "cicatriz", "dúvida", "culpa", "excesso", "descontrole", "vingança", "emboscada",
        "chantagem", "farsa", "ilusão", "desprezo", "rancor", "pânico", "sangue",
        "escombro", "fratura", "choque", "colisão", "presságio", "ruptura", "aliança",
        "traição", "limiar", "revolta", "desafio", "confronto", "verdade", "expiação",
    ],
    ("Super-herói", "classicos_tv"): [
        "nostalgia", "transformação", "coreografia", "uniforme", "sinalizador", "insígnia",
        "esquadrão", "patrulha", "vinheta", "episódio", "sábado", "manhã", "brinquedo",
        "faísca", "acrobacia", "postura", "saudação", "aliança", "camarada", "código",
        "comunicador", "antena", "veículo", "hangar", "base", "resgate", "vilania",
        "armadilha", "desfecho", "faixa", "capacete", "viseira", "fumaça", "explosão",
        "pulo", "escudo", "espada", "bravura", "lealdade", "amizade", "juramento",
        "disciplina", "treino", "triunfo", "honra", "coro", "farol",
    ],
    ("Super-herói", "anti_herois"): [
        "fronteira", "desvio", "solitude", "descrença", "cicatriz", "remorso", "desforra",
        "ceticismo", "pragmatismo", "exílio", "margem", "submundo", "estigma", "culpa",
        "dureza", "ironia", "sarcasmo", "frieza", "desprezo", "rebeldia", "esquiva",
        "emboscada", "tática", "astúcia", "impiedade", "veredicto", "acerto", "dívida",
        "juramento", "front", "trincheira", "penumbra", "beco", "sirene", "pacto",
        "desconfiança", "barganha", "risco", "aposta", "limiar", "rejeição", "retaliação",
        "sobriedade", "rusticidade", "sigilo", "rastro", "vigília",
    ],
    ("Super-herói", "viloes_pop"): [
        "ameaça", "domínio", "império", "decreto", "frota", "armada", "arsenal",
        "conquista", "submissão", "tirania", "arrogância", "soberba", "ardil", "intriga",
        "manipulação", "chantagem", "cobiça", "ganância", "usurpação", "fúria", "terror",
        "pânico", "pavor", "cerco", "emboscada", "cilada", "ruína", "cinzas", "eclipse",
        "máscara", "elmo", "capa", "trono", "coroa", "cidadela", "fortaleza", "masmorra",
        "sentença", "veredicto", "feitiço", "eco", "estigma", "sussurro", "desdém",
        "crueldade", "farsa", "obsessão",
    ],

    # --- Famosos (4 subcategorias) ---
    ("Famosos", "brasileiros"): [
        "crônica", "obra", "carreira", "versatilidade", "repertório", "boemia", "esquina",
        "sotaque", "plateia", "teatro", "temporada", "estúdio", "disco", "vinil", "turnê",
        "microfone", "melodia", "compasso", "crítico", "acervo", "memorial", "entrevista",
        "reportagem", "improviso", "bordão", "sátira", "ironia", "estrela", "bastidor",
        "cadência", "homenagem", "prêmio", "estatueta", "ternura", "drama", "comédia",
        "música", "poesia", "raiz", "quintal", "varanda", "noite", "madrugada", "saudade",
        "alegria", "vibração", "emoção", "afeto", "charme", "referência", "criação",
        "aclamação", "prestígio", "faixa", "álbum", "revista", "capa", "aplauso", "encontro",
    ],
    ("Famosos", "internacionais"): [
        "tapete", "estreia", "bilheteria", "temporada", "estúdio", "roteiro", "direção",
        "câmera", "fotografia", "trilha", "figurino", "bastidor", "premiere", "festival",
        "estatueta", "crítica", "revista", "capa", "turnê", "arena", "estádio", "acorde",
        "microfone", "álbum", "singles", "parada", "repertório", "entrevista", "podcast",
        "carreira", "versatilidade", "sotaque", "elegância", "magnetismo", "discrição",
        "excentricidade", "ousadia", "rebeldia", "ironia", "charme", "sobriedade", "glamour",
        "holofote", "legião", "aclamação", "consagração", "referência", "vanguarda", "aura",
        "impacto", "memória", "cinema", "tela", "plateia",
    ],
    ("Famosos", "atletas"): [
        "pódio", "medalha", "recorde", "cronômetro", "placar", "torcida", "ginásio",
        "estádio", "quadra", "piscina", "pista", "arena", "ringue", "octógono", "gramado",
        "vestuário", "braçadeira", "capitão", "treino", "aquecimento", "largada", "chegada",
        "virada", "arranque", "drible", "arremate", "saque", "bloqueio", "nocaute", "esquiva",
        "tática", "fôlego", "resistência", "garra", "raça", "disciplina", "superação",
        "lesão", "retorno", "consistência", "frieza", "explosão", "agilidade", "stamina",
        "concentração", "rivalidade", "título", "troféu", "taça", "coroa", "dinastia",
    ],
    ("Famosos", "internet"): [
        "algoritmo", "engajamento", "comentário", "tendência", "viral", "transmissão",
        "câmera", "microfone", "cenário", "edição", "corte", "miniatura", "canal", "feed",
        "story", "live", "chat", "meme", "bordão", "humor", "reação", "opinião", "polêmica",
        "parceria", "campanha", "publi", "marca", "audiência", "comunidade", "inscrito",
        "seguidor", "alcance", "fidelidade", "espontaneidade", "improviso", "sátira",
        "rotina", "bastidor", "podcast", "episódio", "debate", "tendência", "nicho",
        "estética", "autenticidade", "carisma", "energia", "criatividade", "sintonia",
    ],

    # --- Comida (4 subcategorias) ---
    ("Comida", "lanches"): [
        "crocância", "mordida", "balcão", "chapa", "guardanapo", "ketchup", "mostarda",
        "gergelim", "recheio", "casquinha", "fome", "esquina", "padaria", "boteco",
        "feira", "viagem", "madrugada", "saquinho", "quentinho", "tostado", "dourado",
        "derretido", "suculento", "generoso", "farto", "rápido", "prático", "artesanal",
        "caseiro", "tostagem", "picância", "acidez", "salmoura", "empanado", "fritura",
        "molho", "maionese", "picles", "cebola", "ervilha", "crosta", "miolo", "fatia",
        "pedaço", "bocado", "espeto", "copo", "bandeja", "mesa", "resenha",
    ],
    ("Comida", "brasileira"): [
        "panela", "barro", "fogão", "lenha", "coentro", "dendê", "tucupi", "mandioca",
        "farofa", "pimenta", "caldo", "ensopado", "refogado", "domingo", "família",
        "quintal", "sertão", "litoral", "serra", "feira", "tigela", "travessa", "concha",
        "cozimento", "braseiro", "defumado", "suculência", "maciez", "sustância", "aconchego",
        "memória", "infância", "origem", "raiz", "tempero", "cheiro", "perfume", "fumegante",
        "servida", "partilha", "abundância", "rusticidade", "regional", "típico", "colheita",
        "pilão", "temperado", "almoço", "reunião", "mesa", "herança",
    ],
    ("Comida", "doces"): [
        "calda", "açúcar", "baunilha", "canela", "caramelo", "cobertura", "granulado",
        "recheio", "confeitaria", "vitrine", "sobremesa", "colher", "xícara", "café",
        "chá", "aniversário", "festa", "travessa", "forma", "geladeira", "cremosidade",
        "leveza", "aveludado", "aerado", "crocante", "macio", "doçura", "equilíbrio",
        "amargor", "perfume", "aroma", "raspa", "cítrico", "tostado", "glacê", "suspiro",
        "mousse", "manteiga", "nata", "leite", "massa", "assado", "dourado", "delícia",
        "afeto", "infância", "tarde", "pausa", "agrado", "mimo", "capricho",
    ],
    ("Comida", "mundo"): [
        "especiaria", "ervas", "azeite", "vinagre", "fermentação", "marinada", "caldo",
        "molho", "vapor", "forno", "wok", "chapa", "grelha", "palito", "tigela", "tábua",
        "bistrô", "cantina", "taberna", "mercado", "viagem", "passaporte", "descoberta",
        "gastronomia", "iguaria", "sofisticação", "contraste", "acidez", "picância", "umami",
        "defumado", "crocância", "cremosidade", "delicadeza", "textura", "tempero", "aroma",
        "perfume", "estação", "colheita", "degustação", "harmonização", "taça", "mesa",
        "ritual", "partilha", "receita", "clássico", "tradição", "herança",
    ],

    # --- Objeto (4 subcategorias) ---
    ("Objeto", "casa"): [
        "cômodo", "estante", "gaveta", "prateleira", "armário", "sofá", "varanda",
        "cozinha", "ambiente", "quarto", "banheiro", "lavanderia", "mesa", "bancada",
        "parede", "piso", "tapete", "cortina", "luminária", "aconchego", "abrigo",
        "limpeza", "arrumação", "organização", "praticidade", "utilidade", "durabilidade",
        "madeira", "vidro", "cerâmica", "tecido", "aço", "brilho", "fosco", "acabamento",
        "formato", "alça", "tampa", "dobradiça", "suporte", "encaixe", "medida",
        "volume", "capacidade", "manutenção", "cuidado", "higiene", "conforto", "uso",
        "interior", "moradia", "puxador", "moldura", "base", "canto", "apoio", "lar",
    ],
    ("Objeto", "tecnologia"): [
        "circuito", "tela", "bateria", "sensor", "cabo", "porta", "conector", "antena",
        "chip", "processador", "tecla", "botão", "clique", "toque", "cursor", "ícone",
        "arquivo", "nuvem", "rede", "dados", "sinal", "frequência", "latência", "resolução",
        "áudio", "imagem", "firmware", "atualização", "versão", "interface", "portátil",
        "ergonomia", "recarga", "autonomia", "conexão", "pareamento", "sync", "backup",
        "atalho", "comando", "status", "luz", "indicador", "carcaça", "alumínio", "display",
        "hardware", "sistema", "uso", "fluxo", "desempenho",
    ],
    ("Objeto", "pessoal"): [
        "bolso", "bolsa", "mochila", "necessaire", "gaveta", "espelho", "rotina",
        "cuidado", "higiene", "vaidade", "conforto", "ajuste", "caimento", "tamanho",
        "textura", "couro", "algodão", "metal", "zíper", "fivela", "botão", "alça",
        "costura", "acabamento", "compacto", "portátil", "companheiro", "diário",
        "viagem", "trabalho", "passeio", "estilo", "identidade", "discrição", "elegância",
        "proteção", "abrigo", "calor", "frescor", "perfume", "limpeza", "organização",
        "lembrança", "presente", "apego", "durável", "prático", "leveza", "uso",
    ],
    ("Objeto", "ferramentas"): [
        "oficina", "bancada", "maleta", "cabo", "punho", "lâmina", "ponta", "rosca",
        "trava", "catraca", "alavanca", "torque", "pressão", "ajuste", "aperto", "corte",
        "desbaste", "lixamento", "medição", "nível", "prumo", "esquadro", "marcação",
        "fixação", "montagem", "reparo", "manutenção", "obra", "reforma", "carpintaria",
        "serralheria", "aço", "ferro", "borracha", "atrito", "impacto", "alinhamento",
        "firmeza", "exatidão", "esforço", "força", "destreza", "segurança", "luva",
        "óculos", "proteção", "durabilidade", "peso", "balanço", "precisão",
    ],

    # --- Lugar (4 subcategorias) ---
    ("Lugar", "natureza"): [
        "trilha", "nascente", "clareira", "vale", "serra", "chapada", "falésia", "cânion",
        "duna", "mangue", "estuário", "lagoa", "enseada", "baía", "recife", "arquipélago",
        "cume", "encosta", "desfiladeiro", "gruta", "caverna", "bruma", "neblina", "orvalho",
        "ventania", "maré", "correnteza", "espuma", "areia", "cascalho", "musgo", "copa",
        "raízes", "tronco", "folhagem", "eco", "imponência", "vastidão", "serenidade",
        "pureza", "refúgio", "habitat", "bioma", "estação", "aurora", "crepúsculo", "brisa",
        "calmaria", "frescor", "aridez", "umidade",
    ],
    ("Lugar", "cidade"): [
        "avenida", "esquina", "calçada", "praça", "viaduto", "túnel", "rotatória",
        "semáforo", "faixa", "prédio", "fachada", "marquise", "vitrine", "feira",
        "mercado", "banca", "estação", "plataforma", "terminal", "metrô", "ônibus",
        "buzina", "multidão", "movimento", "pressa", "cotidiano", "concreto", "asfalto",
        "neônio", "poste", "sirene", "vizinhança", "bairro", "quarteirão", "centro",
        "periferia", "arquitetura", "skyline", "terraço", "subsolo", "agitação", "encontro",
        "fluxo", "pulso", "rotina", "convívio", "comércio", "burburinho", "urbano",
    ],
    ("Lugar", "turismo"): [
        "roteiro", "mirante", "postal", "passaporte", "mala", "souvenir", "guia",
        "excursão", "fila", "ingresso", "bilhete", "câmera", "lente", "foto", "selfie",
        "pousada", "hotel", "resorte", "passeio", "caminhada", "cruzeiro", "feriado",
        "férias", "alta", "temporada", "descoberta", "encanto", "charme", "hospitalidade",
        "gastronomia", "artesanato", "lembrança", "monumento", "catedral", "museu",
        "palácio", "muralha", "ruína", "fonte", "ponte", "farol", "pôr", "sol", "brisa",
        "descanso", "aventura", "experiência", "admiração", "maravilha", "esplendor",
    ],
    ("Lugar", "misterio"): [
        "bruma", "nevoeiro", "penumbra", "enigma", "lenda", "mito", "rumor", "boato",
        "sussurro", "relíquia", "inscrição", "símbolo", "ruína", "labirinto", "subterrâneo",
        "passagem", "túmulo", "cripta", "catacumba", "deserto", "ermida", "abandono",
        "eco", "calafrio", "assombro", "fascínio", "segredo", "mistério", "curiosidade",
        "expedição", "arqueologia", "descoberta", "pista", "mapa", "bússola", "latitude",
        "longitude", "fronteira", "remoto", "inacessível", "antiguidade", "erosão", "pó",
        "vestígio", "rastro", "silhueta", "sombra", "presságio", "esquecimento",
    ],

    # --- Animal (4 subcategorias) ---
    ("Animal", "selvagens"): [
        "presa", "predador", "toca", "matilha", "bando", "manada", "savana", "selva",
        "tundra", "estepes", "caçada", "emboscada", "faro", "audição", "visão", "garras",
        "presas", "pelagem", "listras", "manchas", "jubas", "chifres", "cascos", "cauda",
        "território", "demarcação", "disputa", "hierarquia", "migração", "hibernação",
        "nocturno", "crepuscular", "diurno", "selvagem", "rusticidade", "ferocidade",
        "paciência", "espreita", "arranque", "salto", "trote", "galope", "respiração",
        "batimento", "nicho", "bioma", "sobrevivência", "adaptação", "astúcia", "vigor",
    ],
    ("Animal", "aquaticos"): [
        "maré", "correnteza", "profundezas", "abismo", "recife", "coral", "cardume",
        "nadadeira", "cauda", "guelras", "escamas", "carapaça", "tentáculo", "ventosa",
        "jato", "espuma", "superfície", "mergulho", "flutuação", "sonar", "eco", "onda",
        "salobra", "salgada", "cristalina", "turva", "gelada", "tropical", "litoral",
        "oceano", "estuário", "mangue", "lagoa", "riacho", "cachoeira", "corrente",
        "fluidez", "deslize", "leveza", "brilho", "transparência", "camuflagem", "espreita",
        "nado", "propulsão", "pressão", "silêncio", "calmaria", "fôlego", "frescor",
    ],
    ("Animal", "aves"): [
        "asa", "plumagem", "bico", "pena", "ninho", "galho", "copa", "beiral", "torre",
        "penhasco", "altitude", "corrente", "térmica", "planagem", "rasante", "pouso",
        "decolagem", "bando", "revoada", "migração", "aurora", "entardecer", "canto",
        "gorjeio", "piado", "assobio", "grito", "alarme", "cortejo", "dança", "exibição",
        "garras", "firmeza", "visão", "foco", "horizonte", "vento", "brisa", "nuvem",
        "tempestade", "liberdade", "leveza", "acrobacia", "espiral", "poente", "aurora",
        "elegância", "esbelto", "colorido", "contraste",
    ],
    ("Animal", "domesticos"): [
        "coleira", "almofada", "casinha", "quintal", "tapete", "sofá", "ração", "tigela",
        "brinquedo", "carinho", "cafuné", "companhia", "fidelidade", "afeto", "aconchego",
        "rotina", "passeio", "guia", "portão", "recepção", "alegria", "travessura",
        "curiosidade", "cochilo", "bocejo", "espreguiçar", "manha", "manhoso", "dócil",
        "brincalhão", "protetor", "alerta", "farejo", "escuta", "olhar", "lealdade",
        "amizade", "lar", "família", "varanda", "calçada", "parque", "gramado", "banho",
        "escova", "tosa", "veterinário", "vacina", "pelo", "patinha", "ronrono",
    ],

    # --- Profissão (4 subcategorias) ---
    ("Profissão", "servicos"): [
        "atendimento", "balcão", "cliente", "pedido", "encomenda", "agenda", "prazo",
        "horário", "turno", "escala", "uniforme", "crachá", "protocolo", "cordialidade",
        "presteza", "simpatia", "paciência", "agilidade", "destreza", "eficiência",
        "pontualidade", "disponibilidade", "escuta", "solução", "suporte", "reparo",
        "vistoria", "inspeção", "conferência", "recibo", "planilha", "cadastro", "rota",
        "trecho", "entrega", "coleta", "segurança", "qualidade", "padrão", "confiança",
        "empatia", "clareza", "objetividade", "dinamismo", "prática", "ofício", "técnica",
        "ferramenta", "campo", "balança",
    ],
    ("Profissão", "ciencias"): [
        "hipótese", "método", "pesquisa", "laboratório", "amostra", "análise", "dados",
        "gráfico", "modelo", "equação", "fórmula", "variável", "evidência", "experimento",
        "ensaio", "protocolo", "revisão", "publicação", "descoberta", "teoria", "conceito",
        "lógica", "dedução", "indução", "observação", "registro", "medição", "calibragem",
        "microscópio", "sensor", "simulação", "cálculo", "estatística", "erro", "margem",
        "validação", "reprodutibilidade", "paciência", "curiosidade", "ceticismo", "rigor",
        "ética", "exatidão", "critério", "fronteira", "inovação", "conhecimento", "estudo",
        "campo", "ensaio",
    ],
    ("Profissão", "artes"): [
        "ensaio", "palco", "plateia", "bastidor", "cortina", "holofote", "cenário",
        "figurino", "roteiro", "partitura", "pincel", "tela", "paleta", "tinta", "esboço",
        "cinzel", "argila", "lente", "enquadramento", "iluminação", "acústica", "timbre",
        "cadência", "harmonia", "composição", "estética", "expressão", "emoção", "drama",
        "poesia", "metáfora", "improviso", "sensibilidade", "olhar", "interpretação",
        "criatividade", "inspiração", "ofício", "técnica", "estilo", "assinatura", "obra",
        "galeria", "estúdio", "exposição", "estreia", "aplauso", "crítica", "autoria",
    ],
    ("Profissão", "saude"): [
        "consultório", "clínica", "hospital", "plantão", "triagem", "prontuário", "exame",
        "diagnóstico", "prescrição", "protocolo", "prevenção", "tratamento", "terapia",
        "reabilitação", "recuperação", "alta", "escucha", "acolhimento", "empatia",
        "serenidade", "firmeza", "ética", "sigilo", "higiene", "assepsia", "luva",
        "jaleco", "máscara", "cuidado", "monitoramento", "sinal", "pulso", "respiração",
        "estabilidade", "alívio", "conforto", "orientação", "paciência", "atenção",
        "vigilância", "calma", "dedicação", "humanidade", "vocação", "rigor", "zelo",
        "escuta", "estudo", "presteza", "segurança",
    ],

    # --- Jogos & Games (4 subcategorias) ---
    ("Jogos & Games", "rpg"): [
        "masmorra", "taverna", "guilda", "missão", "pergaminho", "mapa", "bússola",
        "inventário", "mochila", "poção", "elixir", "armadura", "elmo", "escudo", "espada",
        "cajado", "runa", "feitiço", "mana", "vigor", "experiência", "nível", "atributo",
        "talento", "build", "party", "aliado", "chefe", "dragão", "relíquia", "artefato",
        "escolha", "diálogo", "lore", "crônica", "reino", "cidadela", "estalagem",
        "ferreiro", "alquimia", "crafting", "saque", "tesouro", "enigma", "exploração",
        "jornada", "destino", "herói", "vila", "fronteira",
    ],
    ("Jogos & Games", "tiro"): [
        "cobertura", "flanco", "mira", "recuo", "cadência", "carregador", "munição",
        "granada", "fumaça", "flash", "mapa", "radar", "bússola", "esquadrão", "call",
        "rotação", "posição", "ângulo", "pixel", "espreita", "emboscada", "rush",
        "bomba", "desarme", "resgate", "zona", "círculo", "saque", "blindagem", "capacete",
        "distância", "alcance", "disparo", "rajada", "precisão", "reflexo", "calma",
        "sanguefrio", "tática", "comunicação", "sinergia", "vantagem", "domínio", "ronda",
        "rodada", "virada", "empate", "clutch", "alerta", "tensão",
    ],
    ("Jogos & Games", "retro"): [
        "cartucho", "ficha", "fliperama", "joystick", "pixel", "sprite", "chiptune",
        "trilha", "fase", "castelo", "chefe", "vidas", "continue", "recorde", "pontuação",
        "moeda", "tubo", "plataforma", "salto", "escada", "corda", "bônus", "segredo",
        "warp", "passagem", "crânio", "labirinto", "pacote", "energia", "barra", "combo",
        "tempo", "ampulheta", "nostalgia", "sala", "locadora", "manual", "código",
        "atalho", "truque", "dificuldade", "persistência", "memória", "coordenação",
        "paciência", "aventura", "descoberta", "clássico", "ícone", "simples",
    ],
    ("Jogos & Games", "esporteluta"): [
        "ringue", "arena", "octógono", "estádio", "quadra", "pista", "largada", "chegada",
        "cronômetro", "placar", "torcida", "round", "assalto", "nocaute", "finalização",
        "esquiva", "bloqueio", "aparar", "contra", "combo", "sequência", "especial",
        "barra", "energia", "stamina", "guarda", "alcance", "frame", "timing", "leitura",
        "antecipação", "pressão", "recuperação", "arranque", "drible", "cruzamento",
        "chute", "passe", "defesa", "contraataque", "troféu", "taça", "cinturão",
        "campeão", "desafiante", "rivalidade", "torneio", "chave", "final", "pódio",
    ],
}

# Remove typos óbvios nos pools (ex.: 'escucha', 'nocturno', 'sanguefrio', 'contraataque', 'elogiado', 'servida', etc.)
POOL_FIXES = {
    "escucha": "escuta",
    "nocturno": "noturno",
    "sanguefrio": "firmeza",
    "contraataque": "contra",
    "elogiado": "prestígio",
    "aclamado": "aplauso",
    "servida": "serviço",
    "cínico": "ironia",
    "sync": "sincronia",
    "feed": "fluxo",
    "story": "registro",
    "live": "direto",
    "chat": "conversa",
    "meme": "humor",
    "publi": "anúncio",
    "build": "perfil",
    "party": "grupo",
    "lore": "mitologia",
    "crafting": "forja",
    "call": "aviso",
    "rush": "avanço",
    "clutch": "virada",
    "warp": "atalho",
    "continue": "retorno",
    "frame": "instante",
    "timing": "compasso",
    "round": "etapa",
    "stamina": "fôlego",
    "premiere": "abertura",
    "singles": "faixa",
    "resorte": "estância",
    "selfie": "retrato",
    "jubas": "juba",
    "front": "linha",
    "pôr": "poente",
    "alta": "pico",
    "serviço": "atenção",
}


def clean_word_pool(words: List[str]) -> List[str]:
    seen: Set[str] = set()
    out: List[str] = []
    for w in words:
        w = POOL_FIXES.get(w, w)
        if not abh.is_clean_single_word(w):
            continue
        wn = abh.norm(w)
        if wn in seen or wn in abh.STOPWORDS:
            continue
        seen.add(wn)
        out.append(w)
    return out


CLEAN_POOLS: Dict[Tuple[str, str], List[str]] = {
    k: clean_word_pool(v) for k, v in SUBCATEGORY_WORD_POOLS.items()
}


def standardize_phrase(p: str) -> str:
    """Limpa espaços duplicados/pontuação solta e garante término em '.' ou '!'."""
    s = str(p).strip()
    s = re.sub(r"\s{2,}", " ", s)
    s = re.sub(r"\s+([.,!?;:])", r"\1", s)
    s = re.sub(r"\.{2,}", ".", s)
    s = re.sub(r"\s+$", "", s)
    if s and s[-1] not in ".!":
        # Se termina com vírgula ou ponto-e-vírgula, troca por ponto
        if s[-1] in ",;:":
            s = s[:-1].rstrip() + "."
        else:
            s = s + "."
    return s


def stable_hash_int(key: str) -> int:
    return int(hashlib.md5(key.encode("utf-8")).hexdigest()[:8], 16)


def pick_replacement_word(
    theme: str,
    sub: str,
    item_name: str,
    ntoks: List[str],
    existing_norms: Set[str],
    theme_counts: collections.Counter,
    global_counts: collections.Counter,
    salt: str,
) -> str | None:
    pool = CLEAN_POOLS.get((theme, sub), [])
    if not pool:
        # fallback para união de todas as subcategorias do tema
        merged: List[str] = []
        seen_m: Set[str] = set()
        for (t, _), lst in CLEAN_POOLS.items():
            if t == theme:
                for w in lst:
                    wn = abh.norm(w)
                    if wn not in seen_m:
                        seen_m.add(wn)
                        merged.append(w)
        pool = merged

    candidates = []
    for idx, w in enumerate(pool):
        wn = abh.norm(w)
        if wn in existing_norms:
            continue
        if not abh.is_clean_single_word(w):
            continue
        if abh.word_leaks_name(w, ntoks):
            continue
        cap_t = STRICT_PER_THEME_CAP if wn in STRICT_GENERIC_WORDS else PER_THEME_WORD_CAP
        cap_g = STRICT_GLOBAL_CAP if wn in STRICT_GENERIC_WORDS else GLOBAL_WORD_CAP
        # Prioriza fortemente palavras abaixo do cap, depois menor uso global e local
        over_g = 1 if global_counts[wn] >= cap_g else 0
        over_t = 1 if theme_counts[wn] >= cap_t else 0
        tie = stable_hash_int(f"{theme}|{item_name}|{salt}|{w}")
        candidates.append((over_g, over_t, theme_counts[wn], global_counts[wn], tie, w))

    if not candidates:
        return None
    candidates.sort()
    return candidates[0][5]


def load_theme_db() -> dict:
    text = DATA_JS.read_text(encoding="utf-8")
    s = text.index(abh.START_MARKER) + len(abh.START_MARKER)
    e = text.index(abh.END_MARKER, s)
    return json.loads(text[s:e])


def measure_metrics(db: dict) -> dict:
    theme_word_counts: Dict[str, collections.Counter] = {}
    global_word_counts: collections.Counter = collections.Counter()
    short30 = 0
    no_punct = 0
    dbl_space = 0
    leaks_w = 0
    leaks_p = 0
    bad_w = 0
    lt3_w = 0
    dup_w = 0
    lt2_p = 0
    dup_p = 0
    fillers = 0
    slugs = 0
    total_items = 0
    total_phrases = 0
    dup_word_sets = 0
    word_set_counter: collections.Counter = collections.Counter()

    for t in TARGET_THEMES:
        wc = collections.Counter()
        for it in db[t]["items"]:
            total_items += 1
            name = it["name"]
            nt = abh.name_tokens(name)
            words = list(it.get("words") or [])
            phrases = list(it.get("phrases") or [])
            wnorms = [abh.norm(w) for w in words]
            if len(set(wnorms)) < 3:
                lt3_w += 1
            if len(set(wnorms)) < len(wnorms):
                dup_w += 1
            word_set_counter[(t, tuple(sorted(set(wnorms))))] += 1
            for w in words:
                wn = abh.norm(w)
                wc[wn] += 1
                global_word_counts[wn] += 1
                if not abh.is_clean_single_word(w):
                    bad_w += 1
                if abh.word_leaks_name(w, nt):
                    leaks_w += 1
            if len(phrases) < 2:
                lt2_p += 1
            if len(set(phrases)) < len(phrases):
                dup_p += 1
            for p in phrases:
                total_phrases += 1
                ps = p.strip()
                if len(ps) < 30:
                    short30 += 1
                if not ps.endswith((".", "!")):
                    no_punct += 1
                if "  " in p or p != ps:
                    dbl_space += 1
                if abh.phrase_leaks_name(p, nt):
                    leaks_p += 1
                if p in abh.GENERIC_FILLERS or abh.TEMPLATE_MARKER in p:
                    fillers += 1
                if abh.has_raw_hyphen_slug(p):
                    slugs += 1
        theme_word_counts[t] = wc

    dup_word_sets = sum(v - 1 for v in word_set_counter.values() if v > 1)
    return {
        "total_items": total_items,
        "total_phrases": total_phrases,
        "short30": short30,
        "no_punct": no_punct,
        "dbl_space": dbl_space,
        "leaks_w": leaks_w,
        "leaks_p": leaks_p,
        "bad_w": bad_w,
        "lt3_w": lt3_w,
        "dup_w": dup_w,
        "lt2_p": lt2_p,
        "dup_p": dup_p,
        "fillers": fillers,
        "slugs": slugs,
        "dup_word_sets": dup_word_sets,
        "top_global_words": global_word_counts.most_common(15),
        "max_global_word": global_word_counts.most_common(1)[0] if global_word_counts else ("", 0),
        "max_per_theme": {
            t: theme_word_counts[t].most_common(1)[0] for t in TARGET_THEMES
        },
        "generic_counts": {
            gw: global_word_counts[gw]
            for gw in [
                "ritmo", "silencio", "movimento", "controle", "detalhe",
                "equilibrio", "fama", "energia", "memoria", "forca",
                "tradicao", "estilo",
            ]
        },
    }


def main() -> int:
    db_orig = load_theme_db()
    before = measure_metrics(db_orig)

    # Trabalha em cópia profunda (via json roundtrip) — nunca altera js/data.js
    db = json.loads(json.dumps(db_orig, ensure_ascii=False))

    # Contadores atuais para decidir substituições de palavras repetidas
    theme_counts: Dict[str, collections.Counter] = {}
    global_counts: collections.Counter = collections.Counter()
    for t in TARGET_THEMES:
        wc = collections.Counter()
        for it in db[t]["items"]:
            for w in (it.get("words") or []):
                wn = abh.norm(w)
                wc[wn] += 1
                global_counts[wn] += 1
        theme_counts[t] = wc

    # Rastrear conjuntos de palavras já vistos por tema (para desfazer colisões exatas)
    seen_word_sets: Dict[str, Set[Tuple[str, ...]]] = {t: set() for t in TARGET_THEMES}

    # --- Passo 1: Frases (rewrites manuais + padronização de pontuação) ---
    rewritten_items = 0
    rewritten_phrases = 0
    punct_fixed_phrases = 0
    for t in TARGET_THEMES:
        for it in db[t]["items"]:
            name = it["name"]
            orig_phrases = list(it.get("phrases") or [])
            new_phrases = list(orig_phrases)
            overrides = PHRASE_INDEX_OVERRIDES.get((t, name))
            if overrides:
                rewritten_items += 1
                for idx, txt in overrides.items():
                    if 0 <= idx < len(new_phrases):
                        new_phrases[idx] = txt
                        rewritten_phrases += 1
            standardized = []
            for i, p in enumerate(new_phrases):
                sp = standardize_phrase(p)
                if not overrides or i not in overrides:
                    if sp != p:
                        punct_fixed_phrases += 1
                standardized.append(sp)
            it["phrases"] = standardized

    # --- Passo 2: Diversificação de palavras-dica repetidas ---
    # Percorre itens em ordem determinística espalhada para não concentrar
    # substituições apenas no fim de cada tema.
    words_swapped = 0
    for t in TARGET_THEMES:
        items = list(db[t]["items"])
        items_sorted = sorted(items, key=lambda x: stable_hash_int(f"{t}|{x['name']}"))
        for it in items_sorted:
            name = it["name"]
            sub = it.get("sub", "")
            ntoks = abh.name_tokens(name)
            words = list(it.get("words") or [])
            existing_norms = {abh.norm(w) for w in words}
            changed = False

            for i, w in enumerate(words):
                wn = abh.norm(w)
                cap_t = STRICT_PER_THEME_CAP if wn in STRICT_GENERIC_WORDS else PER_THEME_WORD_CAP
                cap_g = STRICT_GLOBAL_CAP if wn in STRICT_GENERIC_WORDS else GLOBAL_WORD_CAP
                need_swap = (
                    (theme_counts[t][wn] > cap_t)
                    or (global_counts[wn] > cap_g)
                )
                if not need_swap:
                    continue
                rep = pick_replacement_word(
                    t, sub, name, ntoks, existing_norms,
                    theme_counts[t], global_counts, salt=f"idx{i}"
                )
                if rep is None:
                    continue
                rn = abh.norm(rep)
                # Só substitui se realmente reduzir pressão sobre a palavra repetida
                if (
                    theme_counts[t][rn] < theme_counts[t][wn]
                    or global_counts[rn] < global_counts[wn]
                ):
                    theme_counts[t][wn] -= 1
                    global_counts[wn] -= 1
                    existing_norms.discard(wn)
                    words[i] = rep
                    existing_norms.add(rn)
                    theme_counts[t][rn] += 1
                    global_counts[rn] += 1
                    words_swapped += 1
                    changed = True

            # Quebrar conjuntos de palavras 100% idênticos no mesmo tema (ex.: Magia e Shuri)
            ws_key = tuple(sorted({abh.norm(w) for w in words}))
            if ws_key in seen_word_sets[t]:
                for attempt in range(len(words) * 3):
                    i = attempt % len(words)
                    wn = abh.norm(words[i])
                    rep = pick_replacement_word(
                        t, sub, name, ntoks, existing_norms,
                        theme_counts[t], global_counts, salt=f"dedup{attempt}"
                    )
                    if rep is None:
                        continue
                    rn = abh.norm(rep)
                    cand_norms = (existing_norms - {wn}) | {rn}
                    cand_key = tuple(sorted(cand_norms))
                    if cand_key in seen_word_sets[t]:
                        continue
                    theme_counts[t][wn] -= 1
                    global_counts[wn] -= 1
                    existing_norms.discard(wn)
                    words[i] = rep
                    existing_norms.add(rn)
                    theme_counts[t][rn] += 1
                    global_counts[rn] += 1
                    words_swapped += 1
                    changed = True
                    ws_key = cand_key
                    break
            seen_word_sets[t].add(ws_key)

            if changed:
                it["words"] = words

    # --- Passo 3: Montar JSON de patch apenas com itens/campos modificados ---
    patch: Dict[str, Dict[str, Dict[str, List[str]]]] = {}
    items_changed = 0
    words_only = 0
    phrases_only = 0
    both_changed = 0

    for t in TARGET_THEMES:
        orig_map = {it["name"]: it for it in db_orig[t]["items"]}
        t_patch: Dict[str, Dict[str, List[str]]] = {}
        for it in db[t]["items"]:
            name = it["name"]
            orig_it = orig_map[name]
            entry: Dict[str, List[str]] = {}
            if it.get("words") != orig_it.get("words"):
                entry["words"] = it["words"]
            if it.get("phrases") != orig_it.get("phrases"):
                entry["phrases"] = it["phrases"]
            if entry:
                t_patch[name] = entry
                items_changed += 1
                if "words" in entry and "phrases" in entry:
                    both_changed += 1
                elif "words" in entry:
                    words_only += 1
                else:
                    phrases_only += 1
        if t_patch:
            patch[t] = t_patch

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(
        json.dumps(patch, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # --- Passo 4: Validação estrita simulando aplicação do patch ---
    loaded_patch = json.loads(OUT_JSON.read_text(encoding="utf-8"))
    for t in loaded_patch:
        assert t in TARGET_THEMES, f"Tema não permitido no patch: {t}"

    db_check = json.loads(json.dumps(db_orig, ensure_ascii=False))
    for t, t_map in loaded_patch.items():
        idx_map = {it["name"]: it for it in db_check[t]["items"]}
        for name, entry in t_map.items():
            assert name in idx_map, f"Item inexistente em {t}: {name}"
            assert set(entry.keys()).issubset({"words", "phrases"}), (
                f"Chaves inválidas em {t}/{name}: {entry.keys()}"
            )
            assert entry, f"Entrada vazia em {t}/{name}"
            if "words" in entry:
                assert entry["words"] != idx_map[name]["words"], f"No-op words em {t}/{name}"
                idx_map[name]["words"] = entry["words"]
            if "phrases" in entry:
                assert entry["phrases"] != idx_map[name]["phrases"], f"No-op phrases em {t}/{name}"
                idx_map[name]["phrases"] = entry["phrases"]

    after = measure_metrics(db_check)

    # Asserções estritas de qualidade (0 tolerância)
    errors: List[str] = []
    for k in ("leaks_w", "leaks_p", "bad_w", "lt3_w", "dup_w", "lt2_p", "dup_p",
              "fillers", "slugs", "short30", "no_punct", "dbl_space"):
        if after[k] != 0:
            errors.append(f"{k}={after[k]} (esperado 0)")

    # Relatório completo
    print("=== RELATÓRIO polish_hints_pop.py ===")
    print(f"Patch salvo em: {OUT_JSON}")
    print(f"Itens no patch: {items_changed} (apenas words: {words_only}, apenas phrases: {phrases_only}, ambos: {both_changed})")
    print(f"Frases curtas/vagas reescritas manualmente: {rewritten_phrases} (em {rewritten_items} itens)")
    print(f"Frases com pontuação padronizada: {punct_fixed_phrases}")
    print(f"Palavras-dica substituídas para diversificação: {words_swapped}")
    print("\nPor tema (itens alterados):")
    for t in TARGET_THEMES:
        print(f"  - {t}: {len(loaded_patch.get(t, {}))}")

    print("\nMÉTRICAS ANTES -> DEPOIS:")
    for k in ("total_items", "total_phrases", "short30", "no_punct", "dbl_space",
              "leaks_w", "leaks_p", "bad_w", "lt3_w", "dup_w", "lt2_p", "dup_p",
              "fillers", "slugs", "dup_word_sets"):
        print(f"  {k}: {before[k]} -> {after[k]}")

    print("\nPalavras genéricas citadas (ANTES -> DEPOIS):")
    for gw in before["generic_counts"]:
        print(f"  {gw}: {before['generic_counts'][gw]} -> {after['generic_counts'][gw]}")

    print("\nMaior frequência global de palavra:")
    print(f"  ANTES: {before['max_global_word']}")
    print(f"  DEPOIS: {after['max_global_word']}")
    print("\nTop 10 palavras globais DEPOIS:", after["top_global_words"][:10])
    print("\nMax por tema DEPOIS:", after["max_per_theme"])

    if errors:
        print("\nERROS DE VALIDAÇÃO:")
        for err in errors:
            print("  !", err)
        return 1

    print("\nVALIDAÇÃO ESTRITA: OK (0 vazamentos, 0 fillers, 0 slugs, 0 <30 chars, 0 sem pontuação, 0 espaços duplos).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
