#!/usr/bin/env python3
"""
Auditoria e balanceamento das dicas (words e phrases) de js/data.js do Hub de Jogos.

Uso:
  python3 scripts/audit_and_balance_hints.py --audit
  python3 scripts/audit_and_balance_hints.py --fix [--examples]
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Dict, List, Set, Tuple

# Stopwords mínimas (apenas palavras funcionais com len >= 4 sem risco de vazar a identidade).
# Intencionalmente NÃO inclui substantivos/temas como "casa", "fogo", "areia", "juiz", "hora",
# "rede", "zelote", "queijo", "gelo", "ouro", "agua", etc., para manter a auditoria rigorosa.
STOPWORDS: Set[str] = {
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
}

TEMPLATE_MARKER = "Geralmente associado e lembrado por"

GENERIC_FILLERS: Set[str] = {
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
}

VALID_PT_COMPOUNDS_MULTI: Set[str] = {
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
}

START_MARKER = "const THEME_DATABASE = "
END_MARKER = ";\n\n// DICAS DO IMPOSTOR"


def norm(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", str(s))
        if unicodedata.category(c) != "Mn"
    ).lower()


def name_tokens(name: str) -> List[str]:
    return [
        tok for tok in re.findall(r"[a-z0-9]+", norm(name))
        if len(tok) >= 4 and tok not in STOPWORDS
    ]


def text_tokens(text: str) -> Set[str]:
    return set(re.findall(r"[a-z0-9]+", norm(text)))


def has_raw_hyphen_slug(phrase: str) -> bool:
    """Detecta slugs crus com hífen oriundos de templates (ex.: maçã-mordida ou steve-jobs)."""
    if TEMPLATE_MARKER in phrase and re.search(r"[a-zà-ÿ]{2,}-[a-zà-ÿ]{2,}", phrase.lower()):
        return True
    # Fora do template, detecta sequências com >= 2 hífens que não sejam compostos legítimos da língua
    for match in re.findall(r"[A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+){2,}", phrase):
        if match.lower() not in VALID_PT_COMPOUNDS_MULTI:
            return True
    return False


def is_clean_single_word(word: str) -> bool:
    return bool(re.match(r"^[A-Za-zÀ-ÿ]{3,}$", str(word).strip()))


def word_leaks_name(word: str, ntoks: List[str]) -> str | None:
    wn = norm(word).strip()
    for nt in ntoks:
        if wn == nt:
            return nt
        if len(nt) >= 5 and len(wn) >= 5 and (nt in wn or wn in nt):
            return nt
    return None


def phrase_leaks_name(phrase: str, ntoks: List[str]) -> str | None:
    ptoks = text_tokens(phrase)
    for nt in ntoks:
        if nt in ptoks:
            return nt
    return None


# Correções cirúrgicas em palavras-dica (vazamentos ou proximidade excessiva)
WORD_OVERRIDES: Dict[Tuple[str, str], List[str]] = {
    ("Personagens Bíblicos", "Simão Zelote"): ["insurgente", "revolucionário", "fervor", "patriota"],
    ("Personagens Bíblicos", "Pescadores da Rede"): ["peixes", "triagem", "separação", "margem"],
    ("Personagens Bíblicos", "Sem"): ["bênção", "linhagem", "filho", "herdeiro"],
    ("Super-herói", "Homem-Areia"): ["grãos", "deserto", "rancor", "peso"],
    ("Comida", "Pizza"): ["forno", "encontro", "noite", "borda"],
    ("Animal", "Leão"): ["orgulho", "descanso", "sombra", "hierarquia"],
    ("Profissão", "Médico"): ["plantão", "escuta", "diagnóstico", "rigor"],
    ("Marcas & Empresas", "Apple"): ["minimalismo", "ecossistema", "palco", "design"],
    ("Países & Culturas", "Brasil"): ["contraste", "litoral", "hospitalidade", "ritmo"],
    ("Mitologia & Lendas", "Zeus"): ["olimpo", "autoridade", "tempestade", "trono"],
    ("Filmes & Séries", "Harry Potter"): ["cicatriz", "internato", "mistério", "amizade"],
    ("Personagens Bíblicos", "Adão"): ["começo", "escolha", "inocência", "nomes"],
}

# Reescritas manuais para:
#  1) Giveaways óbvios (muito entregáveis)
#  2) Itens icônicos de alta frequência
#  3) Todos os 27+ itens que ficavam com 0 frases limpas após remoção de templates/fillers/vazamentos
PHRASE_OVERRIDES: Dict[Tuple[str, str], List[str]] = {
    # --- Super-herói ---
    ("Super-herói", "Homem-Aranha"): [
        "Divide o tempo entre boletos atrasados, escola e noites agitadas em cima dos prédios.",
        "Um senso de culpa antigo moldou sua regra mais rigorosa diante do perigo.",
        "Responde à tensão com piadas rápidas que irritam adversários muito mais pesados.",
    ],
    ("Super-herói", "Homem de Ferro"): [
        "Resolve crises com improviso, engenharia obsessiva e uma confiança difícil de dobrar.",
        "Carrega no peito um lembrete constante de uma reviravolta que mudou suas prioridades.",
        "Mantém uma oficina barulhenta cheia de protótipos descartados e versões numeradas.",
    ],
    ("Super-herói", "Thor"): [
        "Aprendeu a conter o orgulho depois de perder temporariamente o direito de usar sua herança.",
        "Carrega o peso de um reino distante e de um parente cuja lealdade vive oscilando.",
        "Entra em cena com estardalhaço e uma presença quase cerimonial diante de inimigos.",
    ],
    ("Super-herói", "Hulk"): [
        "Vive fugindo de ambientes tensos para manter a calma intacta no dia a dia.",
        "Carrega uma dualidade extrema entre raciocínio calmo e reação explosiva.",
        "Quanto mais apertado o cerco contra ele, mais impossível fica contê-lo.",
    ],
    ("Super-herói", "Capitão América"): [
        "Acordou em um século estranho tentando preservar valores que pareciam fora de moda.",
        "Prefere liderar pelo exemplo direto a aceitar atalhos convenientes demais.",
        "Mesmo diante de adversários imbatíveis, recusa recuar quando vê injustiça.",
    ],
    ("Super-herói", "Viúva Negra"): [
        "Carrega dívidas silenciosas de um passado treinado para desaparecer sem deixar rastro.",
        "Confia mais em leitura fria do ambiente do que em demonstrações de força.",
        "Trabalha bem em equipe, embora raramente revele tudo o que sabe.",
    ],
    ("Super-herói", "Gavião Arqueiro"): [
        "Em meio a aliados extraordinários, aposta tudo em calma, respiração e cálculo frio.",
        "Tenta proteger uma rotina tranquila longe dos holofotes sempre que a missão acaba.",
        "Transforma cada segundo de silêncio em vantagem decisiva à distância.",
    ],
    ("Super-herói", "Pantera Negra"): [
        "Equilibra deveres diplomáticos modernos com rituais antigos que moldam sua liderança.",
        "Protege um território escondido cuja riqueza atrai olhares ambiciosos de fora.",
        "Move-se com discrição absoluta antes de encerrar o embate com precisão.",
    ],
    ("Super-herói", "Batman"): [
        "Transformou uma perda antiga em disciplina implacável e preparo obsessivo.",
        "Prefere resolver problemas pelo medo e pela dedução antes mesmo de aparecer.",
        "Mantém uma fachada pública elegante para esconder noites exaustivas.",
    ],
    ("Super-herói", "Superman"): [
        "Foi criado com valores simples no interior antes de carregar o peso do mundo inteiro.",
        "Esconde uma força desproporcional atrás de postura tímida e gestos comuns.",
        "Luta mais para conter o próprio impacto do que para derrotar adversários.",
    ],
    ("Super-herói", "Coringa"): [
        "Trata o caos como forma de testar se as regras morais dos outros aguentam pressão.",
        "Raramente age por dinheiro; o verdadeiro prêmio é provocar uma reação inesperada.",
        "Transforma uma expressão festiva em motivo de desconforto imediato.",
    ],
    ("Super-herói", "Homem-Areia"): [
        "Consegue se desfazer em milhares de grãos para escapar de golpes diretos.",
        "Quase sempre entra em atrito por causa de uma preocupação familiar, não por ambição.",
        "Moldar o próprio corpo em massa pesada e compacta é sua assinatura no combate.",
    ],
    ("Super-herói", "Juiz Dredd"): [
        "Aplica a sentença no próprio local onde a infração acontece, sem espaço para apelo.",
        "Nunca revela o rosto por trás do visor escuro nas patrulhas de uma metrópole brutal.",
        "Enxerga o código legal como algo acima de qualquer emoção pessoal.",
    ],
    ("Super-herói", "Homem-Hora"): [
        "Desenvolveu uma fórmula química capaz de multiplicar seu vigor por um curto intervalo.",
        "Um pequeno objeto pendurado no pescoço avisa quando a vantagem está acabando.",
        "Integrou uma das formações mais antigas e respeitadas da justiça nos quadrinhos.",
    ],
    ("Super-herói", "Fogo (Beatriz da Costa)"): [
        "Combina passado em passarelas e espionagem com um poder incandescente de tom esmeralda.",
        "Atuou em uma equipe internacional ao lado de uma parceira ligada ao frio extremo.",
        "Traz carisma brasileiro e humor espontâneo para missões cheias de tensão.",
    ],
    ("Super-herói", "Mestre Splinter"): [
        "Ensinou disciplina, silêncio e união a quatro discípulos longe dos olhos da superfície.",
        "Guia seus alunos com provérbios pacientes e golpes técnicos precisos.",
        "Equilibra rigidez de treinador com o carinho de quem criou uma família improvável.",
    ],
    ("Super-herói", "Rei do Crime (Kingpin)"): [
        "Controla negócios legais e ilícitos de um escritório elegante com mão de ferro.",
        "Mesmo sem poderes, intimida rivais pelo porte físico imponente e frieza calculista.",
        "Ternos brancos impecáveis escondem uma força capaz de esmagar concreto.",
    ],
    ("Super-herói", "Conquest (Viltrumita)"): [
        "Um veterano implacável enviado por um império conquistador para impor obediência pela força.",
        "Encara o combate não como dever frio, mas como um passatempo cruel e pessoal.",
        "Deixa cicatrizes físicas e psicológicas por onde passa em nome de uma doutrina brutal.",
    ],

    # --- Comida ---
    ("Comida", "Pizza"): [
        "Costuma encerrar discussões de fim de semana sobre qual combinação pedir para dividir.",
        "Sai do calor forte com borda dourada e vira motivo de briga por causa do último pedaço.",
        "Funciona tão bem quente no jantar quanto fria no café da manhã seguinte.",
    ],
    ("Comida", "Hambúrguer"): [
        "Montado em camadas onde molho, temperatura e textura do pão definem o veredito.",
        "Virou mania tanto em balcões apressados quanto em casas artesanais cheias de fila.",
        "Sempre gera debate sobre o ponto ideal e qual acompanhamento merece estar do lado.",
    ],
    ("Comida", "Batata frita"): [
        "Dificilmente dura intacta até chegar à mesa quando alguém pede uma porção para dividir.",
        "O contraste entre casquinha barulhenta e miolo macio decide se foi bem feita.",
        "Acompanha desde refeições improvisadas até jantares inteiros em boa companhia.",
    ],
    ("Comida", "Coxinha"): [
        "Tradicional em balcões de esquina e em bandejas disputadas em festas de aniversário.",
        "Todo mundo tem uma opinião firme sobre começar pela ponta ou pela base.",
        "Une massa leve empanada com um recheio cremoso que aquece rápido.",
    ],
    ("Comida", "Pastel"): [
        "O cheiro na rua avisa de longe que é fim de semana e hora de parar para comer.",
        "Estala na primeira mordida e costuma vir com o risco real de queimar a língua.",
        "Ganha ainda mais força quando acompanhado de um caldo doce gelado.",
    ],
    ("Comida", "Cachorro-quente"): [
        "Cada cidade brasileira jura que a própria receita de carrinho é a versão definitiva.",
        "Varia de escolhas minimalistas até montagens tão cheias que exigem guardanapos extras.",
        "Combina com madrugada, saída de evento e conversa na calçada.",
    ],
    ("Comida", "Sanduíche"): [
        "Salva a pressa do dia a dia sem perder espaço em versões caprichadas de padaria.",
        "A graça está no equilíbrio entre ingredientes frios, crocantes e um toque cremoso.",
        "Funciona igualmente bem embrulhado para viagem ou servido no prato.",
    ],
    ("Comida", "Nuggets"): [
        "Quase sempre aparece em potinhos práticos disputados ao redor de molhos variados.",
        "Tem casquinha uniforme e tamanho pensado para comer com as mãos sem esforço.",
        "Costuma remeter a lanches rápidos, infância e sessões de filme em casa.",
    ],
    ("Comida", "Feijoada"): [
        "Pede paciência no preparo e transforma o almoço de fim de semana em evento lento.",
        "Mistura sabores profundos que equilibram gordura, acidez cítrica e um toque crocante.",
        "Costuma terminar em silêncio satisfeito e vontade de cochilar depois.",
    ],
    ("Comida", "Sushi"): [
        "Valoriza precisão nos cortes, temperatura exata e equilíbrio discreto no tempero.",
        "Convive com rituais à mesa que dividem iniciantes e veteranos.",
        "Combina frescor, leveza e contraste suave em pequenas porções.",
    ],
    ("Comida", "Brigadeiro"): [
        "Poucas coisas mobilizam tanta gente quanto raspar a panela ainda morna.",
        "Costuma sumir da mesa de festa antes mesmo de o parabéns terminar.",
        "Acertar o ponto exato na colher exige atenção constante ao fogo baixo.",
    ],
    ("Comida", "Pão de Alho de Churrasco"): [
        "Abre o apetite na grelha antes mesmo dos cortes principais ficarem prontos.",
        "A casca tostada nos cortes esconde um creme aromático que derrete rápido.",
        "É quase obrigatório virar assunto quando some primeiro da tábua.",
    ],
    ("Comida", "Paçoca de Carne Seca no Pilão"): [
        "Preparo tradicional do sertão que atravessa longas estradas sem estragar fácil.",
        "A mistura curada e salgada ganha aroma especial ao ser socada manualmente na madeira.",
        "Une praticidade de viagem com memória afetiva da mesa nordestina.",
    ],
    ("Comida", "Arroz Doce com Canela"): [
        "Acompanha tardes frias e festas típicas com aroma quente de especiaria em pó.",
        "Cozinha lentamente no leite até ganhar textura cremosa de colher.",
        "É servido tanto morno na tigela quanto gelado no dia seguinte.",
    ],
    ("Comida", "Doce de Abóbora em Pedaços com Calda"): [
        "Receita de tacho da roça que cria uma película fina e firme por fora.",
        "Na mordida, a casquinha delicada cede lugar a um interior macio e perfumado.",
        "Leva especiaria aromática no xarope dourado e combina muito bem com queijo branco.",
    ],

    # --- Objeto ---
    ("Objeto", "Forma de Gelo de Silicone"): [
        "Resolve a antiga irritação de torcer plástico rígido na pia para soltar cubos.",
        "Um leve toque no fundo flexível libera cada unidade inteira e sem esforço.",
        "Mora no compartimento mais frio da cozinha pronta para bebidas de verão.",
    ],
    ("Objeto", "Chave Soquete com Catraca"): [
        "Permite apertar peças em cantos apertados sem precisar reposicionar a mão o tempo todo.",
        "O som ritmado dos cliques metálicos virou trilha sonora clássica de oficina.",
        "Economiza tempo precioso em manutenções onde o espaço de giro é mínimo.",
    ],
    ("Objeto", "Extrator de Parafuso Quebrado"): [
        "Entra girando no sentido oposto para destravar o que ficou preso rente ao metal.",
        "Salva o serviço quando a cabeça da peça original não aguentou o aperto.",
        "Ferramenta pequena que evita desmontagens enormes e prejuízo na bancada.",
    ],
    ("Objeto", "Porta-Cartões Metálico com Ejetor"): [
        "Um movimento curto na alavanca da base faz tudo subir organizado em leque.",
        "Substitui carteiras volumosas no bolso e ainda bloqueia leitura indevida.",
        "Une acabamento rígido, peso discreto e rapidez na hora de pagar.",
    ],

    # --- Lugar ---
    ("Lugar", "Cratera de Darvaza (Porta do Inferno)"): [
        "Uma abertura no deserto centro-asiático que arde sem parar há décadas.",
        "O clarão alaranjado ilumina o horizonte noturno e atrai viajantes curiosos.",
        "Nasceu de um acidente geológico que acabou virando uma paisagem hipnótica.",
    ],

    # --- Animal ---
    ("Animal", "Leão"): [
        "Passa boa parte do dia descansando à sombra antes de impor presença ao entardecer.",
        "Vive em uma estrutura social onde cooperação e disputa por espaço caminham juntas.",
        "Raramente precisa correr sem motivo para lembrar quem domina o território.",
    ],
    ("Animal", "Elefante"): [
        "Combina peso colossal com uma delicadeza surpreendente ao manipular pequenos galhos.",
        "Mantém laços familiares duradouros e costuma lembrar de caminhos por décadas.",
        "Desloca-se com calma constante e protege os mais jovens no centro do grupo.",
    ],
    ("Animal", "Tigre"): [
        "Ao contrário de outros grandes felinos, costuma agir sozinho e aprecia a água.",
        "A silhueta se dissolve na vegetação densa antes de qualquer movimento brusco.",
        "Depende de paciência silenciosa para encurtar distâncias sem ser notado.",
    ],
    ("Animal", "Cachorro"): [
        "Lê a mudança de humor na casa antes mesmo de alguém dizer uma palavra.",
        "Reage a passos conhecidos no corredor como se fosse o maior evento do dia.",
        "Acompanha rotinas humanas há milênios com lealdade quase teimosa.",
    ],
    ("Animal", "Gato"): [
        "Alterna longas sessões de silêncio estratégico com corridas inexplicáveis pela casa.",
        "Demonstra afeto no próprio ritmo, sempre deixando claro quem manda na poltrona.",
        "Aterriza com leveza quase silenciosa mesmo depois de saltos ambiciosos.",
    ],
    ("Animal", "Beija-flor"): [
        "Consegue pairar imóvel no ar graças a um batimento rápido demais para acompanhar.",
        "Pequeno, ágil e exigente, visita jardins em busca de doçura em movimento constante.",
        "Muda de direção em fração de segundo como se desafiasse a gravidade.",
    ],

    # --- Profissão ---
    ("Profissão", "Médico"): [
        "Carrega o peso de traduzir sinais silenciosos em decisões que mudam uma rotina inteira.",
        "Vive entre plantões longos, escuta cuidadosa e o equilíbrio frio entre ciência e calma.",
        "Precisa transmitir segurança mesmo quando a resposta exige tempo e cautela.",
    ],
    ("Profissão", "Enfermeiro"): [
        "É quem acompanha de perto cada pequena evolução entre uma visita técnica e outra.",
        "Combina técnica rigorosa com paciência humana nos turnos mais puxados do dia.",
        "Costuma perceber mudanças sutis antes mesmo de os monitores acusarem alerta.",
    ],
    ("Profissão", "Dentista"): [
        "Conduz conversas improváveis enquanto pede paciência e calma em uma cadeira reclinada.",
        "Trabalha com iluminação intensa e movimentos milimétricos em um espaço mínimo.",
        "Mistura prevenção rotineira com intervenções que devolvem segurança ao sorrir.",
    ],

    # --- Jogos & Games ---
    ("Jogos & Games", "God of War"): [
        "Explora fúria, culpa e a tentativa tardia de romper um ciclo violento.",
        "Enfrenta figuras lendárias em combates pesados e cenários em escala monumental.",
        "Carrega uma trilha sonora que transforma cada travessia em momento solene.",
    ],
    ("Jogos & Games", "The Legend of Zelda"): [
        "Convida o jogador a observar o ambiente com calma antes de tentar a força bruta.",
        "Une quebra-cabeças engenhosos, exploração livre e uma sensação constante de descoberta.",
        "Um herói silencioso carrega coragem acima do próprio tamanho diante de reinos em risco.",
    ],
    ("Jogos & Games", "GTA V"): [
        "Satiriza a fama e o consumo exagerado em uma metrópole cheia de caos opcional.",
        "Mistura golpes planejados com passeios despreocupados que fogem do controle rápido.",
        "Deixa o jogador escolher entre seguir o roteiro ou improvisar na própria história.",
    ],

    # --- Filmes & Séries ---
    ("Filmes & Séries", "Harry Potter"): [
        "Acompanha amizades que amadurecem sob o peso de segredos antigos e rivalidades escolares.",
        "Um ambiente cheio de regras estranhas esconde ameaças maiores do que as provas.",
        "Cresce do encantamento leve de infância até escolhas difíceis e perdas reais.",
    ],
    ("Filmes & Séries", "O Senhor dos Anéis"): [
        "Mostra que os mais improváveis carregam o fardo mais pesado quando gigantes hesitam.",
        "Uma amizade leal atravessa paisagens hostis e tentações silenciosas até o limite.",
        "Mistura canções antigas, alianças frágeis e uma sensação épica de despedida.",
    ],
    ("Filmes & Séries", "Star Wars"): [
        "Transforma conflitos familiares em batalhas que decidem o rumo de mundos distantes.",
        "Coloca esperança teimosa frente a frente com disciplina autoritária e frio cálculo.",
        "A trilha orquestral anuncia quem está certo ou errado antes mesmo de alguém falar.",
    ],
    ("Filmes & Séries", "Matrix"): [
        "Brinca com a suspeita de que o conforto cotidiano esconde uma prisão elegante.",
        "Mistura filosofia sobre escolhas difíceis com coreografias desafiando a gravidade.",
        "Uma dúvida simples abre uma porta da qual não existe retorno fácil.",
    ],
    ("Filmes & Séries", "Como Treinar o Seu Dragão"): [
        "Um jovem que não se encaixa na tradição guerreira da vila muda tudo por empatia.",
        "Uma amizade secreta nasce quando ambos descobrem que tinham medo do desconhecido.",
        "Voar alto exige confiança mútua depois de desafiar crenças antigas de todo um povo.",
    ],
    ("Filmes & Séries", "Divertida Mente"): [
        "Transforma mudanças difíceis da infância em disputas dentro de um painel de controle.",
        "Mostra que até os dias cinzas cumprem um papel essencial no amadurecimento.",
        "Cada memória colorida ganha peso novo quando olhada com mais carinho.",
    ],
    ("Filmes & Séries", "Brilho Eterno de uma Mente sem Lembranças"): [
        "Um homem abatido contrata um procedimento para apagar um relacionamento doloroso.",
        "Conforme as recordações se desfazem, tenta esconder o que realmente importa dentro delas.",
        "Equilibra melancolia, humor seco e uma estética onírica cheia de contrastes.",
    ],
    ("Filmes & Séries", "Apertem os Cintos... O Piloto Sumiu!"): [
        "Comédia absurda em pleno voo onde um ex-aviador traumatizado precisa evitar o desastre.",
        "Trocadilhos em sequência, passageiros neuróticos e um auxiliar inflável roubam cada cena.",
        "Paródia acelerada que nunca deixa uma frase séria terminar sem virar piada.",
    ],

    # --- Esportes ---
    ("Esportes", "Futebol"): [
        "Para conversas inteiras no domingo e transforma detalhes milimétricos em debate acalorado.",
        "Pede leitura de espaço, paciência e frieza quando a torcida inteira prende o ar.",
        "Mistura improviso individual com disciplina coletiva sob o peso do relógio.",
    ],
    ("Esportes", "Futebol de Campo"): [
        "O espaço amplo de grama exige preparo físico, linha ajustada e decisões rápidas.",
        "Pequenos desvios perto da área rendem discussões que duram a semana inteira.",
        "Reúne multidões que tratam cada rodada como capítulo emocional de um enredo maior.",
    ],
    ("Esportes", "Basquete"): [
        "Raramente permite respirar: cada posse muda o ritmo do placar em segundos.",
        "Equilibra altura, leitura de bloqueio e frieza na hora decisiva com o cronômetro correndo.",
        "A acústica fechada do ginásio amplia cada passo rápido e vibração da arquibancada.",
    ],
    ("Esportes", "Vôlei"): [
        "Um toque mal calculado desfaz a jogada; confiança no companheiro mantém tudo vivo.",
        "Mistura potência no ar com defesa ágil que mergulha perto do chão.",
        "Alterna silêncio tenso antes do início da disputa com comemoração explosiva a cada ponto.",
    ],
    ("Esportes", "Tênis de Mesa"): [
        "Exige reflexos curtos em uma disputa acelerada de efeitos sutis e giros rápidos.",
        "O som seco e ritmado da bolinha leve marca o pulso de cada troca.",
        "Mudar o ângulo da raquete em milímetros decide o ponto antes do rival reagir.",
    ],
    ("Esportes", "Basquete em Cadeira de Rodas"): [
        "Atletas paralímpicos unem controle preciso de direção e impulsão com disputa intensa no garrafão.",
        "Frenagem brusca e giro rápido abrem espaço para o arremesso em altura oficial.",
        "Cada avanço combina força nos braços, leitura tática e sintonia com o quinteto.",
    ],
    ("Esportes", "Tiro com Arco (Arco e Flecha)"): [
        "A respiração desacelera enquanto a tensão da corda exige firmeza absoluta no ombro.",
        "Pequenas variações de vento obrigam o competidor a recalcular em silêncio.",
        "Cada disparo busca o núcleo dourado distante com foco quase meditativo.",
    ],
    ("Esportes", "Patinação Artística no Gelo"): [
        "Mistura precisão acrobática em saltos altos com postura suave e narrativa musical.",
        "Deslizar com firmeza exige equilíbrio constante sobre uma superfície extremamente lisa.",
        "Os jurados avaliam tanto o risco técnico quanto a expressão entregue ao público.",
    ],
    ("Esportes", "Bilhar Francês (Três Tabelas)"): [
        "Disputado em superfície lisa aquecida sem caçapas, onde geometria vale mais que força.",
        "Cada jogada exige calcular efeitos e rebotes nas bordas antes de encostar na última esfera.",
        "Um duelo silencioso de paciência, ângulos exatos e controle milimétrico.",
    ],
    ("Esportes", "Footgolf (Futebol-Golfe)"): [
        "Mistura o chute preciso de campo amplo com leitura de relevo em terreno aberto.",
        "Menos força bruta e mais cálculo para encerrar o trajeto com poucos toques.",
        "Une dois mundos esportivos bem distintos em uma disputa ao ar livre.",
    ],
    ("Esportes", "Escalada em Gelo com Picaretas Ice Climbing"): [
        "Atletas avançam por paredões verticais congelados lendo a firmeza de cada placa.",
        "Ganchos metálicos e botas cravadas garantem apoio onde quase não há aderência.",
        "Uma modalidade extrema de paciência térmica, técnica e confiança nos equipamentos.",
    ],

    # --- Mitologia & Lendas ---
    ("Mitologia & Lendas", "Zeus"): [
        "Governa do alto de uma morada distante enquanto administra alianças e rivalidades familiares.",
        "Seu humor altera os céus de forma súbita quando alguém desafia sua autoridade.",
        "Mantém ordem acima dos mortais, embora suas escolhas nem sempre sejam discretas.",
    ],
    ("Mitologia & Lendas", "Poseidon"): [
        "Reage com fúria imprevisível quando sente falta de respeito de viajantes ou reis.",
        "Seu domínio esconde tanto caminhos de comércio quanto tempestades súbitas.",
        "Vive disputando prestígio e territórios costeiros com outros membros da própria família.",
    ],
    ("Mitologia & Lendas", "Hades"): [
        "Raramente é visto fora do próprio reino, preferindo regras claras a disputas por aplauso.",
        "Mais associado à severidade justa do que à maldade gratuita dos mitos modernos.",
        "Guarda riquezas escondidas nas profundezas e exige respeito a cada travessia.",
    ],
    ("Mitologia & Lendas", "Medusa"): [
        "Vítima de uma punição cruel que a isolou longe de qualquer olhar comum.",
        "Vencer esse encontro exige astúcia e olhar indireto em vez de coragem impulsiva.",
        "Sua história mistura tragédia antiga com um dos símbolos mais lembrados da antiguidade.",
    ],
    ("Mitologia & Lendas", "Jörmungandr (Serpente do Mundo)"): [
        "Criatura marinha imensa que abraça o horizonte inteiro até o encontro final previsto.",
        "Carrega uma rivalidade lendária com o guerreiro celeste dos mitos nórdicos.",
        "O simples movimento de seu corpo agita águas profundas e anuncia tempos difíceis.",
    ],
    ("Mitologia & Lendas", "Cinto de Hipólita Rainha das Amazonas"): [
        "Relíquia dourada de autoridade pertencente à soberana de uma sociedade guerreira.",
        "Um mal-entendido semeado por ciúmes divinos transformou um acordo pacífico em batalha.",
        "Conquistá-lo exigiu coragem em meio a uma das jornadas mais célebres da antiguidade.",
    ],

    # --- Marcas & Empresas ---
    ("Marcas & Empresas", "Apple"): [
        "Aposta em minimalismo rígido, embalagens pensadas nos detalhes e lançamentos encenados como espetáculo.",
        "Constrói um ecossistema fechado que recompensa quem permanece dentro do mesmo ambiente.",
        "Desperta debates fervorosos entre fidelidade absoluta e críticas sobre custo elevado.",
    ],
    ("Marcas & Empresas", "Google"): [
        "Seu nome virou verbo cotidiano quando surge uma dúvida rápida em qualquer conversa.",
        "Organiza volumes imensos de informação mantendo uma tela inicial surpreendentemente limpa.",
        "Sustenta um ecossistema gratuito movido por anúncios e presença discreta no bolso.",
    ],
    ("Marcas & Empresas", "Microsoft"): [
        "Moldou a rotina de escritórios inteiros por décadas com atalhos e planilhas familiares.",
        "Começou definindo o ambiente de trabalho doméstico antes de investir forte na nuvem.",
        "Teve papel decisivo na consolidação de plataformas populares de entretenimento e produtividade.",
    ],
    ("Marcas & Empresas", "McDonald's"): [
        "Promete previsibilidade absoluta em qualquer aeroporto, estrada ou cidade desconhecida.",
        "Ficou inseparável da ideia de atendimento cronometrado e combos práticos para levar.",
        "Desperta nostalgia imediata ligada a viagens curtas e passeios em família.",
    ],
    ("Marcas & Empresas", "Coca-Cola"): [
        "Preserva uma fórmula cercada de lendas comerciais e forte presença em datas festivas.",
        "A identidade visual dispensa leitura longa para ser reconhecida em qualquer prateleira.",
        "Associa a experiência a momentos refrescantes compartilhados ao redor da mesa.",
    ],
    ("Marcas & Empresas", "Nike"): [
        "Transformou frases curtas de superação em parte fixa da cultura de rua e do esporte.",
        "Um traço minimalista basta para estampar tanto pistas olímpicas quanto vitrines urbanas.",
        "Mistura engenharia voltada a desempenho com edições limitadas disputadas por colecionadores.",
    ],
    ("Marcas & Empresas", "Ferrari"): [
        "Vende tanto escassez calculada e tradição de pista quanto velocidade extrema.",
        "A escolha de cores e som do motor desperta admiração até em quem não dirige.",
        "Trata cada novo lançamento como objeto de culto e capítulo de história automotiva.",
    ],
    ("Marcas & Empresas", "Brahma Cerveja com Espuma Cremosa"): [
        "Marcou décadas de boteco brasileiro com anúncios memoráveis e chope de colarinho alto.",
        "Virou presença garantida em camarotes disputados e celebrações populares de fevereiro.",
        "Combina tradição antiga com linhas modernas que disputam a preferência do balcão.",
    ],

    # --- Países & Culturas ---
    ("Países & Culturas", "Brasil"): [
        "Escala continental onde o sotaque, o clima e o ritmo mudam radicalmente em cada região.",
        "Mistura criatividade improvisada, hospitalidade calorosa e forte contraste social.",
        "Conhecido por transformar música, comida caseira e encontros longos em estilo de vida.",
    ],
    ("Países & Culturas", "Estados Unidos"): [
        "Combina forte influência cultural exportada para o mundo com costumes bem marcados entre regiões.",
        "Valoriza independência, escala exagerada em estradas e competição constante em quase tudo.",
        "Seu cinema e sua música ajudaram a moldar referências compartilhadas por várias gerações.",
    ],
    ("Países & Culturas", "Argentina"): [
        "Cultiva cafés históricos, conversas longas pela madrugada e forte paixão esportiva.",
        "Alterna elegância urbana de inspiração europeia com paisagens dramáticas ao sul.",
        "Trata encontros ao redor da brasa e uma bebida quente compartilhada como ritual sério.",
    ],
    ("Países & Culturas", "México"): [
        "Equilibra herança ancestral milenar com cores vibrantes em praças e celebrações.",
        "A cozinha local trata especiaria e contraste intenso como identidade nacional.",
        "Encara memória e despedida com misto singular de respeito, música e leveza.",
    ],
    ("Países & Culturas", "França"): [
        "Valoriza refeições sem pressa, arquitetura simétrica e debates culturais em calçadas.",
        "Conhecida por transformar moda, perfume e gastronomia em linguagem de prestígio.",
        "Equilibra orgulho histórico com uma rotina urbana elegante e exigente.",
    ],
    ("Países & Culturas", "Itália"): [
        "Mistura gestos expressivos à mesa com esquinas que parecem museus a céu aberto.",
        "Cada região defende com fervor receitas antigas e ingredientes bem simples.",
        "Trata o ritmo das conversas, o café curto e a beleza clássica como prioridade diária.",
    ],
    ("Países & Culturas", "Japão"): [
        "Convive com contraste marcante entre silêncio cerimonial e metrópoles hiperconectadas.",
        "Valoriza pontualidade rigorosa, cuidado artesanal e respeito discreto no espaço comum.",
        "Alterna estações muito marcadas que viram motivo de pausa e contemplação coletiva.",
    ],
    ("Países & Culturas", "Egito"): [
        "Uma civilização antiga moldada pelo ritmo anual de águas que cruzam terras áridas.",
        "Preserva monumentos de pedra tão antigos que desafiam a noção comum de tempo.",
        "Une mistério arqueológico, mercados movimentados e hospitalidade calorosa.",
    ],

    # --- Personagens Bíblicos ---
    ("Personagens Bíblicos", "Adão"): [
        "Viveu um começo sereno antes de uma única escolha alterar todo o enredo humano.",
        "Recebeu a tarefa simbólica de identificar o que o cercava em um ambiente intocado.",
        "Representa a passagem da inocência plena para o peso da responsabilidade.",
    ],
    ("Personagens Bíblicos", "Eva"): [
        "Participa do diálogo decisivo que transforma curiosidade em ponto de virada.",
        "Marca o início da companhia humana dentro de um cenário descrito como perfeito.",
        "Sua história costuma ser lembrada tanto pela origem quanto pelas consequências de uma escolha.",
    ],
    ("Personagens Bíblicos", "Serpente"): [
        "Usa perguntas sutis para semear dúvida antes de qualquer ação aberta.",
        "Figura associada à astúcia que muda o tom de uma conversa aparentemente simples.",
        "Após o episódio central, carrega uma sentença ligada ao chão e à humilhação.",
    ],
    ("Personagens Bíblicos", "Caim"): [
        "Deixou uma frustração silenciosa crescer até perder o controle diante da própria família.",
        "Respondeu com ironia fria quando questionado sobre uma ausência evidente.",
        "Passou a carregar uma marca e a viver errante longe de suas raízes.",
    ],
    ("Personagens Bíblicos", "Abel"): [
        "Sua entrega sincera ganhou destaque mesmo sem disputar poder ou palavras.",
        "Virou vítima precoce de um ressentimento nascido dentro da própria casa.",
        "É lembrado pelo contraste entre oferta genuína e desfecho trágico.",
    ],
    ("Personagens Bíblicos", "Noé"): [
        "Enfrentou anos de estranhamento e zombaria por se preparar para algo invisível.",
        "Apostou em obediência paciente durante um longo período de espera e silêncio.",
        "Enviou um mensageiro alado para saber se já havia sinal seguro de recomeço.",
    ],
    ("Personagens Bíblicos", "Moisés"): [
        "Cresceu entre dois mundos opostos antes de conduzir uma travessia cheia de tensão.",
        "Hesitou diante da tarefa alegando dificuldade para falar em público.",
        "Equilibrou liderança firme com a paciência exigida por décadas de incerteza.",
    ],
    ("Personagens Bíblicos", "Davi"): [
        "Começou em uma função simples longe do palácio antes de ser testado diante de todos.",
        "Sabia tanto compor em momentos de calma quanto enfrentar ameaças desproporcionais.",
        "Alternou gestos de generosidade notável com erros graves que cobraram preço alto.",
    ],
    ("Personagens Bíblicos", "Sem"): [
        "Um dos irmãos que agiu com discrição e respeito diante de um episódio embaraçoso.",
        "Recebeu uma palavra de bênção que moldou a linhagem lembrada depois dele.",
        "Escolheu cobrir uma falha familiar em vez de expô-la aos demais.",
    ],
    ("Personagens Bíblicos", "Simão Zelote"): [
        "Carregava passado de militância firme contra o domínio estrangeiro de sua época.",
        "Conviveu no mesmo grupo com alguém de postura política completamente oposta.",
        "Transformou fervor antigo em dedicação silenciosa ao novo caminho.",
    ],
    ("Personagens Bíblicos", "Pescadores da Rede"): [
        "Protagonizam uma cena cotidiana usada para falar de escolha e discernimento no fim.",
        "O trabalho na margem exigia paciência para separar o que deveria ficar do que seria descartado.",
        "Uma narrativa simples do lago transformada em alerta profundo sobre o futuro.",
    ],
    ("Personagens Bíblicos", "Golias"): [
        "Apoiou toda a própria confiança em tamanho, armadura e intimidação vocal.",
        "Subestimou a coragem de um oponente que recusou lutar pelas regras esperadas.",
        "Virou símbolo de quando força bruta cai diante de precisão inesperada.",
    ],
    ("Personagens Bíblicos", "Sansão"): [
        "Teve força fora do comum, mas viveu preso a segredos e impulsos difíceis de conter.",
        "A perda de um compromisso antigo deixou-o vulnerável diante de seus rivais.",
        "Seu desfecho misturou humilhação, arrependimento tardio e impacto dramático.",
    ],
    ("Personagens Bíblicos", "Dalila"): [
        "Apostou em insistência paciente e persuasão para descobrir uma fraqueza oculta.",
        "Negociou discretamente um segredo valioso em troca de grande recompensa.",
        "Mostra como intimidade pode virar armadilha quando existe interesse por trás.",
    ],
    ("Personagens Bíblicos", "Jonas"): [
        "Tentou fugir na direção oposta por não concordar com a mensagem que precisava entregar.",
        "Sobreviveu a um episódio extremo depois de uma tempestade parar o navio inteiro.",
        "Ficou incomodado mesmo quando sua missão terminou melhor do que ele desejava.",
    ],
    ("Personagens Bíblicos", "Salomão"): [
        "Começou pedindo discernimento em vez de riqueza e surpreendeu visitantes de longe.",
        "Sua fama de sabedoria conviveu com excessos tardios que dividiram o reino depois.",
        "Resolveu impasses difíceis expondo intenções escondidas por trás das palavras.",
    ],
}

# Pools temáticos ricos e sutis por (tema, subcategoria) para reposição equilibrada
# quando um item fica com menos de 2 frases limpas (após remoção de templates, fillers e vazamentos).
# Nenhuma frase aqui usa clichês de filler ("Preste atenção...", "Carrega uma marca...") nem entrega itens óbvios.
SUBCATEGORY_POOLS: Dict[Tuple[str, str], List[str]] = {
    ("Super-herói", "marvel_herois"): [
        "Divide o tempo entre conflitos pessoais bem humanos e missões acima da média.",
        "Costuma se unir a aliados improváveis quando a ameaça passa dos limites da cidade.",
        "Traz um passado marcado por escolhas difíceis que ainda cobram preço nas batalhas.",
        "Mistura drama cotidiano com confrontos explosivos contra inimigos de alto calibre.",
        "Carrega responsabilidades maiores do que desejava assumir no início da jornada.",
        "Sua força vai além dos poderes: está em recusar recuar mesmo quando tudo desanda.",
        "Alterna trabalho em equipe e momentos tensos de desconfiança entre aliados.",
        "Ficou marcado em sagas onde o preço da vitória costuma deixar cicatrizes reais.",
        "Enfrenta dilemas sobre até onde ir para proteger inocentes sem perder a própria essência.",
        "Vira peça-chave sempre que um plano arriscado exige coragem sob pressão extrema.",
        "Tem uma dinâmica marcante de respeito e atrito com outros defensores urbanos.",
        "Precisa equilibrar segredos de identidade com o peso de expectativas crescentes.",
        "Suas lutas costumam testar tanto o corpo quanto a firmeza moral do personagem.",
        "Reconhecido por improvisar saídas quando o adversário parece invencível.",
    ],
    ("Super-herói", "marvel_viloes"): [
        "Move-se por convicções tortas que, sob o próprio ponto de vista, parecem justificáveis.",
        "Explora brechas emocionais dos heróis com tanta frieza quanto usa força bruta.",
        "Costuma transformar uma derrota temporária em um plano ainda mais ambicioso.",
        "Raramente age sem calcular vantagem estratégica ou deixar uma rota de fuga pronta.",
        "Sua presença eleva a tensão da história mesmo antes de o primeiro golpe acontecer.",
        "Deixa claro que o maior perigo às vezes está na mente por trás da ameaça.",
        "Atravessa fases alternando alianças frágeis e traições bem cronometradas.",
        "Possui ego ou obsessão capaz de arrastar cenários inteiros para o caos.",
        "Força os defensores a quebrar regras confortáveis para conseguir contê-lo.",
        "Combina recursos formidáveis com rancor antigo difícil de apagar.",
    ],
    ("Super-herói", "dc_herois"): [
        "Representa um ideal grandioso que exige disciplina constante longe dos holofotes.",
        "Encara ameaças em escala mítica sem abrir mão de princípios rigorosos.",
        "Mantém laços fortes com aliados igualmente icônicos na defesa de inocentes.",
        "Costuma atuar como símbolo de esperança mesmo quando o cenário parece perdido.",
        "Equilibra dever público e momentos silenciosos de dúvida diante do próprio legado.",
        "Carrega uma ética firme que às vezes dificulta decisões rápidas no combate.",
        "Une técnica refinada e presença imponente ao cruzar fronteiras e dimensões.",
        "Ficou marcado em alianças lendárias que redefinem o equilíbrio entre luz e sombra.",
        "Resiste a provações duras mantendo o foco no que precisa ser protegido.",
        "Lembra que o peso do exemplo costuma ser maior do que qualquer poder.",
    ],
    ("Super-herói", "dc_viloes"): [
        "Atua como espelho sombrio das fraquezas e contradições do próprio rival.",
        "Aposta em tensão psicológica e armadilhas elaboradas antes do embate direto.",
        "Seu fanatismo ou frieza transforma cada encontro em jogo de alto risco.",
        "Sabe usar o medo e a desconfiança para dividir até equipes bem treinadas.",
        "Persiste mesmo após capturas repetidas, sempre encontrando outro ângulo de ataque.",
        "Combina inteligência estratégica com desprezo pelas regras convencionais.",
        "Deixa marcas duradouras nos ambientes mais sombrios e corruptos da ficção.",
        "Mostra que ambição sem freio pode rivalizar com qualquer superpoder.",
    ],
    ("Super-herói", "anime_herois"): [
        "Cresce aos poucos superando derrotas duras com treino exaustivo e teimosia.",
        "Valoriza laços de amizade que servem de combustível na hora decisiva.",
        "Costuma guardar uma reserva inesperada de energia para quando tudo parece perdido.",
        "Transforma rivais orgulhosos em aliados depois de provar firmeza no combate.",
        "Carrega um sonho grande demais para caber na rotina tranquila de sua origem.",
        "A evolução técnica acompanha diretamente seu amadurecimento emocional.",
        "Nunca desiste fácil mesmo enfrentando oponentes claramente mais experientes.",
        "Combina expressividade intensa em cena com golpes carregados de significado.",
        "Mantém um ritmo crescente que faz cada arco elevar ainda mais o desafio.",
        "Equilibra humor leve nos intervalos com determinação férrea nos momentos críticos.",
    ],
    ("Super-herói", "anime_viloes"): [
        "Impõe respeito imediato pela postura calma antes mesmo de revelar seu real alcance.",
        "Força o protagonista a repensar os próprios limites e crenças para sobreviver.",
        "Carrega uma visão de mundo implacável que desafia a moral do grupo inteiro.",
        "Mistura presença intimidadora com domínio refinado de técnicas raras.",
        "Domina o ritmo da cena tratando adversários comuns como obstáculos passageiros.",
        "Suas motivações nascem de ressentimentos antigos ou ambição absoluta.",
    ],
    ("Super-herói", "anti_herois"): [
        "Opera em uma zona cinzenta onde os fins nem sempre respeitam regras tradicionais.",
        "Evita o papel de símbolo perfeito e prefere métodos diretos e desconfortáveis.",
        "Age guiado por um código pessoal rígido, mesmo quando entra em choque com heróis clássicos.",
        "Carrega cicatrizes antigas que explicam sua desconfiança em relação a autoridades.",
        "Equilibra sarcasmo seco, pragmatismo frio e momentos raros de lealdade genuína.",
        "Costuma resolver rápido o que outros passam capítulos debatendo.",
    ],
    ("Super-herói", "the_boys_invincible"): [
        "Desconstrói o glamour heroico mostrando ego, violência e interesses por trás da imagem pública.",
        "Coloca fama, poder bruto e vulnerabilidade humana em choque constante.",
        "Ninguém sai ileso quando segredos de bastidor vêm à tona na história.",
        "Cada escolha errada cobra consequências brutais e imediatas para todos ao redor.",
        "Combina crítica ácida à mídia com embates físicos de tirar o fôlego.",
        "Expõe como o poder absoluto testa a integridade de quem o carrega.",
    ],
    ("Super-herói", "classicos_tv"): [
        "Trouxe humor, aventura acessível e bordões marcantes para tardes inteiras na sala.",
        "Conquistou gerações misturando vilões exagerados e lições simples de amizade.",
        "Sua trilha e identidade visual despertam memória afetiva instantânea.",
        "Resolvem crises improváveis mantendo leveza e criatividade em cada episódio.",
        "Fez parte da rotina nostálgica de quem cresceu acompanhando reprises diárias.",
        "Equilibra ação fantasiosa com um carisma leve que sobreviveu ao tempo.",
    ],
    ("Super-herói", "viloes_pop"): [
        "Sua silhueta e voz já bastam para mudar o clima da história em segundos.",
        "Personifica um obstáculo monumental que define a jornada inteira do protagonista.",
        "Une ambição implacável e domínio de um exército, império ou recurso temido.",
        "Ficou eternizado pela capacidade de impor tensão sem precisar exagerar nos gestos.",
        "Mostra como carisma sombrio torna um antagonista inesquecível.",
        "Move peças nos bastidores até transformar o conflito em algo inevitável.",
    ],
    ("Famosos", "brasileiros"): [
        "Construiu uma trajetória reconhecida em rodas de conversa de norte a sul do país.",
        "Mistura carisma espontâneo com presença constante na memória afetiva nacional.",
        "Sua voz, jeito ou estilo virou referência repetida em imitações e memes.",
        "Atravessou fases diferentes da mídia mantendo relevância diante de várias gerações.",
        "Costuma dividir opiniões, mas raramente passa despercebido quando vira assunto.",
        "Une talento reconhecido com uma identidade muito próxima do público brasileiro.",
        "Marcou épocas distintas com frases, quadros ou papéis fáceis de lembrar.",
        "Tem um ritmo próprio que conquistou espaço duradouro fora do circuito passageiro.",
    ],
    ("Famosos", "internacionais"): [
        "Conquistou palcos, telas e manchetes muito além do próprio país de origem.",
        "Sua imagem transita entre grandes estreias, tapetes vermelhos e cultura pop global.",
        "Mantém influência forte mesmo em temporadas longe dos holofotes principais.",
        "Virou sinônimo de uma era específica de estilo, cinema ou música internacional.",
        "Coleciona fãs dedicados que acompanham cada mudança de fase e projeto.",
        "Reúne alcance midiático enorme com uma persona difícil de confundir.",
        "Costuma ditar tendência sem precisar explicar demais as próprias escolhas.",
        "Presença recorrente em listas que tentam resumir os ícones das últimas décadas.",
    ],
    ("Famosos", "atletas"): [
        "Construiu respeito no limite entre talento natural, disciplina diária e pressão de decisão.",
        "Sua história costuma ser lembrada por viradas dramáticas em momentos de grande audiência.",
        "Virou referência de dedicação para jovens que sonham em competir no topo.",
        "Alterna momentos de glória coletiva com sacrifícios silenciosos longe das câmeras.",
        "Marcou o imaginário esportivo por jogadas frias quando o relógio apertava.",
        "Provou longevidade competitiva mesmo enfrentando novas gerações mais velozes.",
        "Seu nome aparece com frequência em debates acalorados sobre os maiores da modalidade.",
        "Transformou preparo técnico e mental em assinatura difícil de copiar.",
    ],
    ("Famosos", "internet"): [
        "Cresceu falando direto para a câmera com espontaneidade que aproximou o público.",
        "Transformou vídeos, lives ou comentários cotidianos em comunidade fiel.",
        "Domina o ritmo das redes e sabe exatamente como virar assunto em minutos.",
        "Criou linguagem própria cheia de bordões e referências internas entendidas pelos fãs.",
        "Conseguiu transformar um quarto simples ou estúdio caseiro em audiência de estádio.",
        "Equilibra rotina pública intensa com tentativas de manter humor e autenticidade.",
        "Virou figura frequente em cortes compartilhados o dia inteiro no celular.",
        "Mostra como carisma natural rivaliza com grandes produções tradicionais.",
    ],
    ("Comida", "lanches"): [
        "Costuma salvar a fome de última hora sem perder o charme de encontro informal.",
        "Equilibra praticidade para comer com as mãos e aquela vontade de repetir.",
        "Vira escolha certeira quando ninguém quer passar horas planejando o jantar.",
        "Ganha versões diferentes em cada esquina, barraca ou aplicativo de entrega.",
        "Funciona melhor quente, compartilhado e sem cerimônia demais à mesa.",
        "Pede um acompanhamento gelado e uma boa conversa para ficar completo.",
        "É o tipo de pedido que muda o humor de uma noite cansativa rapidamente.",
        "Costuma dividir a galera entre escolhas clássicas e montagens exageradas.",
        "Aroma inconfundível que costuma abrir o apetite de longe na rua.",
        "Une conforto imediato e crocância ou cremosidade na medida certa.",
        "Presença garantida em fins de semana preguiçosos e madrugadas agitadas.",
        "Difícil comer apenas um pedaço quando a mesa está cheia de amigos.",
    ],
    ("Comida", "brasileira"): [
        "Carrega memória de mesa cheia, preparo paciente e tempero que perfuma a casa toda.",
        "Cada região defende com orgulho o jeito certo de servir e acompanhar.",
        "Costuma reunir gerações diferentes em almoços demorados de fim de semana.",
        "Combina ingredientes simples transformados por tradição e cuidado no fogo.",
        "Tem aquele sabor afetivo que traz lembrança de infância na primeira garfada.",
        "Equilibra rusticidade caseira com contrastes ricos de textura e aroma.",
        "Costuma render conversa animada sobre qual versão é mais autêntica.",
        "Pede apetite aberto e tempo livre para aproveitar sem olhar o relógio.",
        "É patrimônio afetivo de feiras, fogões a lenha e encontros de família.",
        "Normalmente sobra ainda mais gostoso no dia seguinte bem aquecido.",
        "Mistura raízes culturais diversas em um resultado fácil de reconhecer.",
        "Virou sinônimo de hospitalidade em qualquer visita recebida com carinho.",
    ],
    ("Comida", "mundo"): [
        "Traz técnicas e combinações que despertam curiosidade em quem busca novos sabores.",
        "Cruza fronteiras mantendo traços marcantes da cultura onde nasceu.",
        "O equilíbrio entre aroma, textura e tempero diz muito sobre sua origem.",
        "Costuma aparecer em jantares especiais quando o objetivo é variar a rotina.",
        "Ganhou adaptações locais, mas preserva sua identidade essencial no prato.",
        "Convida a comer mais devagar para notar cada camada de sabor.",
        "Pode parecer simples à primeira vista, mas exige cuidado no ponto certo.",
        "Conquista paladares exigentes pelo contraste harmonioso dos ingredientes.",
        "Costuma ser lembrada como experiência sensorial ligada a viagens e descobertas.",
        "Combina tradição antiga com apresentações criativas em restaurantes modernos.",
    ],
    ("Comida", "doces"): [
        "Costuma encerrar refeições transformando um dia comum em pequena recompensa.",
        "A textura exata define se virou vício ou apenas uma tentativa razoável.",
        "Desperta sorrisos rápidos em festas, cafés da tarde e visitas surpresa.",
        "O aroma quente saindo do preparo raramente deixa alguém esperando com calma.",
        "Equilibra doçura e leve contraste para não pesar na última colherada.",
        "Sempre tem alguém disputando a parte mais cremosa ou caramelizada.",
        "Combina tanto com comemorações grandes quanto com vontade súbita à noite.",
        "Costuma trazer nostalgia imediata ligada a receitas passadas de geração em geração.",
        "É daqueles prazeres simples que raramente passam intactos pela geladeira.",
        "Convence até quem jura que prefere apenas opções salgadas.",
        "Textura delicada que conquista antes mesmo de a colher tocar o prato.",
        "Perfeito para dividir devagar acompanhando uma bebida quente ou fresca.",
    ],
    ("Objeto", "casa"): [
        "Costuma passar despercebido até o exato momento em que faz falta na rotina.",
        "Ajuda a organizar o espaço e tornar tarefas repetitivas bem mais tranquilas.",
        "Está presente na cena cotidiana mesmo quando ninguém presta atenção nele.",
        "Combina funcionalidade discreta com conforto silencioso no dia a dia.",
        "Um bom modelo dura anos sem pedir manutenção complicada.",
        "Costuma ter lugar fixo no cômodo e gera incômodo quando sai do lugar.",
        "Mistura utilidade prática com pequenos detalhes que facilitam o cuidado do lar.",
        "Quando estraga de repente, muda o ritmo de todo mundo na residência.",
        "Faz parte da paisagem familiar desde a infância de muita gente.",
        "Une simplicidade de uso com resultado imediato na arrumação.",
        "Escolhido com cuidado para equilibrar durabilidade e praticidade diária.",
        "Silenciosamente melhora a qualidade de horas inteiras passadas em casa.",
    ],
    ("Objeto", "tecnologia"): [
        "Envelhece rápido nas vitrines, mas vira indispensável em poucos dias de uso.",
        "Simplifica conexões e tarefas que antes exigiam esforço manual constante.",
        "Quando perde carga ou sinal, parece que metade da rotina pausa junto.",
        "Une design compacto, respostas rápidas e funções escondidas em menus simples.",
        "Virou extensão quase automática do trabalho, do estudo e do lazer.",
        "Costuma gerar debates sobre qual versão oferece melhor custo e durabilidade.",
        "Reúne precisão eletrônica em algo que cabe facilmente na mesa ou mochila.",
        "Cada atualização promete ganho de tempo e menos fios espalhados.",
        "Acompanhou mudanças profundas no jeito de conversar e consumir conteúdo.",
        "Combina conveniência imediata com o risco de distrair quem está por perto.",
    ],
    ("Objeto", "ferramentas"): [
        "Exige firmeza na mão e respeito às medidas para evitar retrabalho chato.",
        "Costuma dormir guardada na caixa até surgir um conserto urgente.",
        "Quem sabe usá-la direito resolve em minutos o que pareceria impossível.",
        "Valoriza precisão, resistência e equilíbrio no encaixe antes de forçar.",
        "Evita improvisos arriscados que costumam piorar o problema original.",
        "Está ligada a ofícios práticos onde experiência vale mais que pressa.",
        "O desgaste natural no cabo revela anos de uso sério em bancadas.",
        "Faz diferença imediata quando o serviço exige alinhamento e paciência.",
        "Presença obrigatória para quem gosta de resolver reparos por conta própria.",
        "Combina simplicidade mecânica com grande eficiência no momento certo.",
    ],
    ("Objeto", "pessoal"): [
        "Acompanha trajetos diários e diz bastante sobre o estilo de quem usa.",
        "Quase sempre entra na lista de conferência antes de sair pela porta.",
        "Pequeno no tamanho, mas grande no desconforto quando é esquecido em casa.",
        "Mistura cuidado pessoal, praticidade e sensação discreta de confiança.",
        "Adaptou-se a gostos variados sem perder sua função original.",
        "Costuma ganhar marcas de uso que transformam o item em hábito diário.",
        "Une utilidade rápida com conforto ao alcance do bolso ou da bolsa.",
        "É daqueles detalhes cotidianos que ajudam a manter o ritmo organizado.",
        "Fácil de transportar e lembrado sempre em viagens ou dias corridos.",
        "Combina cuidado com a aparência e simplicidade no manuseio.",
    ],
    ("Lugar", "natureza"): [
        "Convida a desacelerar e ouvir sons que a rotina urbana costuma abafar.",
        "Muda de aparência conforme a luz do dia e a estação do ano.",
        "Costuma fazer o visitante se sentir pequeno diante da escala da paisagem.",
        "Preserva equilíbrio delicado que exige respeito e cuidado de quem passa.",
        "A mistura de ar fresco e horizonte aberto renova a disposição em pouco tempo.",
        "Atrai tanto quem busca silêncio contemplativo quanto quem prefere aventura.",
        "Guarda cenários que parecem sempre diferentes a cada retorno.",
        "Recompensa a caminhada paciente com vistas difíceis de esquecer.",
        "Mostra a força silenciosa do tempo esculpindo caminhos e relevos.",
        "Lugar onde o relógio perde urgência e a paisagem dita o ritmo.",
    ],
    ("Lugar", "cidade"): [
        "Pulsa conforme os horários de pico, encontros rápidos e rotina de trabalho.",
        "Reúne histórias anônimas cruzando o mesmo espaço todos os dias.",
        "Alterna momentos agitados e pausas silenciosas dependendo do turno.",
        "Faz parte da paisagem cotidiana e costuma servir de ponto de referência.",
        "Concentra serviços, vozes e pequenas decisões práticas da vida urbana.",
        "Cada visita revela um detalhe novo escondido no movimento constante.",
        "Costuma marcar memórias ligadas a compromissos, esperas e reencontros.",
        "Mistura praticidade imediata com o ritmo apressado típico de centros cheios.",
        "Lugar onde pessoas diferentes dividem o mesmo objetivo por alguns minutos.",
        "Equilibra funcionalidade diária com costumes próprios de cada bairro.",
    ],
    ("Lugar", "turismo"): [
        "Desperta curiosidade de viajantes muito antes da chegada no destino.",
        "Costuma acumular filas, fotografias de vários ângulos e histórias contadas na volta.",
        "Mistura valor histórico ou simbólico com uma atmosfera quase cinematográfica.",
        "Ganha luz especial em certos horários que transformam completamente a vista.",
        "Ficou gravado como marco icônico capaz de resumir uma cidade inteira.",
        "Atrai visitantes de culturas distintas movidos pelo mesmo encanto visual.",
        "Costuma parecer ainda maior ao vivo do que nas imagens vistas antes.",
        "Carrega camadas de passado que sobrevivem em meio ao movimento moderno.",
        "É parada quase obrigatória para quem deseja guardar uma lembrança marcante.",
        "Reúne surpresa estética e curiosidade cultural em um único ponto.",
    ],
    ("Lugar", "misterio"): [
        "Carrega uma atmosfera incomum que desperta imaginação e cautela ao mesmo tempo.",
        "Pouco acessível no cotidiano, alimenta relatos antigos e teorias variadas.",
        "A combinação de isolamento e escala extrema impõe respeito imediato.",
        "Parece pertencer a outro tempo ou a um cenário quase fora do mapa.",
        "Mistura fascínio científico com aura de segredo difícil de decifrar.",
        "Exige preparo e atenção redobrada de quem ousa explorar de perto.",
        "Costuma permanecer envolto em silêncio denso ou contrastes ambientais severos.",
        "Guarda vestígios que levantam mais perguntas do que respostas rápidas.",
        "Transforma qualquer descrição simples em convite para imaginar o inesperado.",
        "Um ambiente extremo onde o comum rapidamente cede lugar ao extraordinário.",
    ],
    ("Animal", "selvagens"): [
        "Depende de leitura atenta do território e economia de energia para sobreviver.",
        "Combina cautela silenciosa com força impressionante quando decide agir.",
        "Impõe respeito natural sem precisar desperdiçar movimento à toa.",
        "Mantém rotina moldada pelas mudanças do clima e pela oferta do ambiente.",
        "Carrega instintos afiados aperfeiçoados por gerações longe da vida doméstica.",
        "Equilibra camuflagem, resistência e atenção constante aos arredores.",
        "Mostra adaptação surpreendente mesmo em cenários hostis e disputados.",
        "Alterna longos períodos de espera com decisões rápidas e precisas.",
        "Sua presença ajuda a manter o equilíbrio inteiro do ecossistema local.",
        "Costuma evitar contato desnecessário preservando o próprio espaço.",
    ],
    ("Animal", "domesticos"): [
        "Criou laços antigos com a rotina humana através de convivência diária.",
        "Aprende padrões da casa ou do campo com facilidade surpreendente.",
        "Reage rapidamente a gestos familiares, horários fixos e tom de voz.",
        "Traz companhia constante e exige cuidado responsável em todas as fases.",
        "Costuma demonstrar hábitos bem marcados que rendem histórias engraçadas.",
        "Equilibra temperamento próprio com dependência de atenção e ambiente seguro.",
        "Está presente em memórias afetivas de quintais, fazendas ou apartamentos.",
        "Percebe mudanças sutis na rotina antes mesmo de tudo se alterar.",
    ],
    ("Animal", "aves"): [
        "Aposta em leveza, visão aguçada e deslocamentos rápidos para se orientar.",
        "Anuncia a própria presença com cantos ou batimentos característicos no ar.",
        "Adapta-se ao alto buscando abrigo seguro e ampla visão do horizonte.",
        "Combina elegância no movimento com agilidade ao desviar de obstáculos.",
        "Segue ritmos ligados à claridade do dia e às mudanças sazonais.",
        "A delicadeza aparente esconde grande resistência em travessias exigentes.",
        "Costuma vigiar o ambiente do alto antes de descer para se alimentar.",
        "Enriquece paisagens com movimento contínuo e cores ou contrastes marcantes.",
    ],
    ("Animal", "aquaticos"): [
        "Sobrevive com discrição absoluta em um meio que impõe ritmo próprio.",
        "A camuflagem natural costuma esconder sua presença até o instante decisivo.",
        "Desloca-se com economia de esforço aproveitando cada curva e corrente.",
        "Depende de sentidos apurados para perceber vibrações sutis ao redor.",
        "Desperta mistura de curiosidade e respeito por fugir do cotidiano terrestre.",
        "Carrega adaptações antigas que garantem equilíbrio térmico e proteção.",
        "Alterna imobilidade paciente com reações surpreendentemente velozes.",
        "Habita fronteiras naturais onde nem todo olhar comum alcança.",
        "Costuma surpreender pela resistência silenciosa em ambientes extremos.",
        "Mostra como evolução molda estratégias engenhosas longe dos holofotes.",
    ],
    ("Profissão", "saude"): [
        "Lida diretamente com vulnerabilidade humana exigindo tato e preparo contínuo.",
        "Combina atenção minuciosa a sinais discretos com calma em horas críticas.",
        "A rotina costuma pedir empatia real sem perder rigor nas decisões técnicas.",
        "Acompanha momentos delicados onde segurança e clareza fazem toda diferença.",
        "Requer aprendizado constante para acompanhar avanços e novos protocolos.",
        "Equilibra desgaste físico de turnos intensos com senso forte de propósito.",
        "Sabe ouvir nas entrelinhas antes de propor qualquer caminho prático.",
        "Constrói confiança através de gestos firmes e comunicação tranquila.",
    ],
    ("Profissão", "ciencias"): [
        "Move-se pela curiosidade disciplinada e pelo hábito de testar hipóteses com método.",
        "Troca respostas apressadas por evidências paciente e revisão cuidadosa.",
        "Trabalha no limite entre o que já se domina e o que ainda precisa ser explicado.",
        "Exige concentração longa para enxergar padrões onde outros veem ruído.",
        "Costuma traduzir temas complexos em explicações acessíveis sem perder rigor.",
        "Equilibra criatividade investigativa com atenção obsessiva aos detalhes.",
        "Reconhece o valor de uma pergunta bem feita acima de palpites fáceis.",
        "Contribui silenciosamente para mudanças que demoram anos para aparecer.",
    ],
    ("Profissão", "artes"): [
        "Transforma observação cotidiana e emoção em algo capaz de tocar quem assiste.",
        "Convive com disciplina de ensaio escondida atrás da aparente leveza no resultado.",
        "Depende de sensibilidade estética, repertório amplo e coragem para se expor.",
        "Alterna momentos solitários de criação com a energia viva da entrega ao público.",
        "Procura manter voz própria mesmo em meio a tendências passageiras.",
        "Cada pequeno ajuste de ritmo ou forma altera completamente a impressão final.",
        "Une técnica aprimorada com improviso na hora de dar vida a uma ideia.",
        "Busca provocar memória, silêncio ou identificação em poucas cenas.",
    ],
    ("Profissão", "servicos"): [
        "Mantém a engrenagem cotidiana funcionando mesmo quando ninguém nota o bastidor.",
        "Combina prontidão prática com capacidade de resolver imprevistos sem pânico.",
        "Lida com públicos variados exigindo jogo de cintura, respeito e precisão.",
        "Requer ritmo constante e organização para evitar falhas em horários apertados.",
        "O valor do trabalho aparece imediatamente na fluidez ou segurança do dia.",
        "Depende de coordenação cuidadosa entre experiência de campo e atenção às regras.",
        "Constrói reputação na consistência diária muito mais do que em holofotes.",
        "Une destreza manual ou operacional com responsabilidade constante.",
        "Sabe agir rápido quando o cenário muda fora do planejamento inicial.",
        "Está presente nos bastidores essenciais que sustentam qualquer cidade.",
    ],
    ("Jogos & Games", "rpg"): [
        "Convida o jogador a explorar cada canto recompensando curiosidade paciente.",
        "Equilibra narrativa longa com escolhas que moldam o estilo de avançar.",
        "Mistura momentos contemplativos de viagem com desafios que testam preparo.",
        "Ficou marcado por construir um universo rico cheio de histórias paralelas.",
        "Valoriza evolução gradual onde estratégia compensa tanto quanto reflexo.",
        "Costuma render conversas longas sobre caminhos secretos e decisões marcantes.",
        "Cria sensação real de jornada do primeiro passo até o encerramento.",
        "Une ambientação memorável com batalhas que pedem leitura atenta.",
    ],
    ("Jogos & Games", "tiro"): [
        "Decisões em fração de segundo costumam separar vitória limpa de eliminação rápida.",
        "Comunicação clara com a equipe pesa tanto quanto precisão no movimento.",
        "Cada mapa exige memória espacial, controle de ritmo e paciência sob pressão.",
        "A adrenalina constante faz o tempo voar entre rodadas curtas e intensas.",
        "Valoriza leitura do adversário e domínio dos ângulos antes de avançar.",
        "Mantém competitividade acirrada recompensando treino frequente e frieza.",
        "Transforma pequenos erros de posicionamento em lições imediatas.",
        "Ficou conhecido pela rivalidade animada e pela tensão dos últimos segundos.",
    ],
    ("Jogos & Games", "retro"): [
        "Aposta em regras fáceis de entender em segundos e difíceis de largar depois.",
        "Mostra que diversão genuína sobrevive tranquilamente ao passar das décadas.",
        "Mistura cores marcantes, ritmo acessível e desafios que viram disputa em sala.",
        "Carrega trilha cativante que permanece na memória muito depois do fim.",
        "Consegue reunir iniciantes e veteranos no mesmo sofá sem barreira complicada.",
        "Constrói identidade forte usando simplicidade visual e resposta precisa.",
        "Desperta nostalgia imediata em quem aprendeu a jogar tentando bater o próprio recorde.",
        "Funciona tão bem em sessões curtas quanto em maratonas inesperadas.",
    ],
    ("Jogos & Games", "esporteluta"): [
        "Coloca reflexos, leitura de ritmo e memória de sequências frente a frente.",
        "Cada disputa testa controle emocional quando o placar aperta no final.",
        "Ficou famoso por render revanches intermináveis entre amigos competitivos.",
        "Recompensa domínio técnico em timing exato acima de movimentos aleatórios.",
        "Transforma duelos rápidos em espetáculos cheios de viradas improváveis.",
        "Mistura energia de arena com aprendizado constante de contra-ataques.",
        "Mantém tensão alta do primeiro comando até o segundo decisivo.",
        "Une rivalidade saudável e comemoração exagerada a cada vitória suada.",
    ],
    ("Filmes & Séries", "ficcao"): [
        "Aposta em imaginação ambiciosa para levantar perguntas sobre escolhas e futuro.",
        "Equilibra escala visual grandiosa com conflitos íntimos fáceis de reconhecer.",
        "Constrói regras próprias que recompensam atenção aos detalhes desde o início.",
        "Mistura fascínio pelo desconhecido com desconforto diante de consequências reais.",
        "Deixou teorias e debates vivos muito depois dos créditos subirem.",
        "Usa cenários extraordinários para falar de temas bem humanos e atuais.",
        "Conquista pela atmosfera envolvente que puxa o público para outro ritmo.",
        "Combina suspense crescente com reviravoltas que mudam o sentido da jornada.",
    ],
    ("Filmes & Séries", "animacoes"): [
        "Fala com públicos de idades diferentes escondendo camadas sutis sob o visual leve.",
        "Combina humor ágil com momentos emocionantes que pegam o espectador de surpresa.",
        "Transforma personagens expressivos em companhias marcantes de infância e revisão adulta.",
        "A trilha musical e o ritmo das cenas sustentam a energia do começo ao fim.",
        "Equilibra fantasia criativa com mensagens simples sobre amizade e mudança.",
        "Usa cores e movimento com cuidado para traduzir sentimentos sem longos discursos.",
        "Costuma funcionar tão bem em tardes leves quanto em sessões nostálgicas.",
        "Mostra que simplicidade narrativa pode entregar grande profundidade afetiva.",
    ],
    ("Filmes & Séries", "drama"): [
        "Sustenta tensão através de silêncios longos, olhares e escolhas sem volta.",
        "Acompanha personagens complexos mudando sob o peso de pressão e ambição.",
        "Evita respostas fáceis preferindo mostrar as consequências reais de cada erro.",
        "Construiu cenas memoráveis apoiadas mais em atuação firme do que em pressa.",
        "Costuma deixar o público dividido sobre quem realmente merece empatia.",
        "Mistura emoção contida com viradas que alteram toda a dinâmica das relações.",
        "Mantém peso atmosférico mesmo quando o ritmo desacelera propositalmente.",
        "Recompensa quem acompanha nuances sutis nos diálogos e gestos.",
    ],
    ("Filmes & Séries", "comedia"): [
        "Transforma situações banais e pequenos constrangimentos em riso imediato.",
        "Constrói intimidade através de um elenco entrosado e bordões fáceis de repetir.",
        "Funciona como companhia leve para desligar a mente depois de um dia longo.",
        "Aposta em ritmo certeiro, mal-entendidos em cadeia e exagero bem dosado.",
        "Sobreviveu ao tempo graças a cenas cotidianas que sempre voltam como referência.",
        "Equilibra piadas rápidas com carinho sincero pelos próprios personagens.",
        "Raramente envelhece quando o assunto é rir das manias humanas mais comuns.",
        "Traz sensação familiar de sentar no sofá e rever rostos conhecidos.",
    ],
    ("Animes & Desenhos", "shonen"): [
        "Equilibra rivalidades intensas, crescimento constante e energia nas alturas.",
        "Mostra amizades testadas no limite enquanto cada arco eleva as apostas.",
        "Combina momentos cômicos de descanso com confrontos cheios de impacto.",
        "Valoriza determinação acima de talento puro quando a situação aperta.",
        "Constrói uma escalada emocionante que faz o público torcer a cada virada.",
        "Mistura técnicas criativas e emoção à flor da pele nos momentos decisivos.",
        "Costuma transformar antagonistas marcantes em favoritos inesperados.",
        "Carrega trilha empolgante que anuncia quando a disputa vai ficar séria.",
    ],
    ("Animes & Desenhos", "classicos"): [
        "Aposta em humor físico veloz, trilha brincalhona e situações que desafiam a lógica.",
        "Atravessou gerações sem perder a leveza e a facilidade de arrancar risadas.",
        "Costuma girar em torno de perseguições criativas e planos que saem pela culatra.",
        "Une expressividade exagerada e carisma imediato desde os primeiros segundos.",
        "Desperta memória afetiva de manhãs tranquilas diante da televisão.",
        "Provou que poucos diálogos bastam quando o ritmo visual é impecável.",
        "Funciona em episódios curtos perfeitos para rever em qualquer época.",
        "Tornou-se referência de nostalgia simples e divertida.",
    ],
    ("Animes & Desenhos", "nostalgia"): [
        "Marcou uma geração inteira com aberturas cantadas de cor no intervalo da escola.",
        "Mistura espírito de aventura com aquela pressa diária para não perder o episódio.",
        "Combina coleguinhas inseparáveis, desafios crescentes e imaginação solta.",
        "Traz lembrança imediata de coleções, conversas no recreio e tardes em frente à tela.",
        "Equilibra drama acessível com senso constante de descoberta e coragem.",
        "Sua estética e trilha sonora funcionam quase como máquina do tempo afetiva.",
        "Ficou gravada na memória pela emoção sincera de cada fase superada.",
        "Mesmo anos depois, basta citar um detalhe para acender debates nostálgicos.",
    ],
    ("Animes & Desenhos", "modernos"): [
        "Alterna humor ácido, ritmo imprevisível e referências rápidas à cultura atual.",
        "Não tem receio de misturar absurdo total com momentos de reflexão inesperada.",
        "Constrói piadas em camadas que rendem risadas diferentes conforme quem assiste.",
        "Brinca com convenções clássicas para surpreender o espectador desatento.",
        "Ganha força nos cortes compartilhados e nas situações completamente fora da curva.",
        "Mistura estética criativa com diálogos velozes cheios de ironia.",
        "Equilibra leveza aparente com comentários afiados sobre o mundo real.",
        "Mantém surpresa constante sem seguir fórmulas rígidas demais.",
    ],
    ("Esportes", "coletivos"): [
        "Depende de leitura espacial, comunicação rápida e confiança mútua o tempo todo.",
        "Um detalhe de posicionamento muda toda a dinâmica ofensiva ou defensiva.",
        "Equilibra talento individual com disciplina rígida a serviço do grupo.",
        "A pressão da torcida transforma minutos finais em teste de frieza.",
        "Mistura desgaste contínuo com momentos curtos de explosão decisiva.",
        "Mostra como entrosamento supera improvisos isolados em jogos duros.",
        "O placar costuma premiar quem sustenta foco mesmo após um erro.",
        "Cria narrativas intensas de rivalidade, superação e liderança em grupo.",
    ],
    ("Esportes", "lutas"): [
        "Testa tanto controle emocional e estratégia quanto condicionamento no limite.",
        "Exige respeito às regras, leitura rápida da distância e paciência para contra-atacar.",
        "Mistura tradição disciplinada com adrenalina intensa no cara a cara.",
        "Pequenos descuidos abrem espaço suficiente para mudar o desfecho em segundos.",
        "Equilibra força física com técnica refinada e equilíbrio constante.",
        "Mostra que calma sob pressão vale tanto quanto agressividade no ataque.",
        "Cada intervalo vira ajuste rápido de plano sob orientação atenta.",
        "Recompensa quem antecipa o movimento antes mesmo de ele começar.",
    ],
    ("Esportes", "radicais"): [
        "Combina busca por adrenalina, equilíbrio dinâmico e leitura fina do terreno.",
        "Exige coragem calculada e preparo técnico para lidar com imprevistos.",
        "Mistura velocidade, liberdade ao ar livre e foco total no instante presente.",
        "Cada manobra ou trajeto pede confiança firme no corpo e no equipamento.",
        "Transforma obstáculos naturais ou urbanos em parte central do desafio.",
        "A margem pequena de erro mantém o ritmo intenso do começo ao fim.",
        "Atrai quem prefere superar o próprio limite a seguir rotinas previsíveis.",
        "Equilibra criatividade de estilo com precisão no controle.",
    ],
    ("Esportes", "precisao"): [
        "Pede respiração calma, gesto repetido com exatidão e cabeça fria sob silêncio.",
        "Diferenças mínimas de ângulo ou força definem sucesso imediato ou erro caro.",
        "O maior adversário quase sempre é a própria ansiedade antes da execução.",
        "Valoriza regularidade técnica muito mais do que pressa ou exagero.",
        "Cada tentativa exige concentração fechada para ignorar ruídos ao redor.",
        "Mistura cálculo mental sutil com coordenação refinada e paciente.",
        "Recompensa horas silenciosas de ajuste fino em pequenos detalhes.",
        "Mostra que controle impecável vence força bruta com facilidade.",
    ],
    ("Mitologia & Lendas", "grega_romana"): [
        "Mistura grandeza divina com paixões, ciúmes e erros bem humanos.",
        "Preserva histórias onde orgulho excessivo costuma cobrar um preço inevitável.",
        "Atravessou séculos inspirando arte, literatura e expressões usadas até hoje.",
        "Coloca mortais engenhosos diante de provações quase impossíveis.",
        "Equilibra beleza simbólica com reviravoltas dramáticas de família e destino.",
        "Reúne pactos, avisos antigos e rivalidades que moldam o curso das narrativas.",
    ],
    ("Mitologia & Lendas", "nordica"): [
        "Carrega atmosfera fria, solene e marcada pela noção de destino inevitável.",
        "Valoriza coragem firme mesmo quando o desfecho parece sombrio.",
        "Mistura jornadas difíceis, juramentos pesados e criaturas de escala colossal.",
        "Preserva uma estética ancestral ligada ao inverno, ao ferro e à resistência.",
        "Alterna astúcia perigosa e honra rígida nos conflitos centrais.",
        "Desperta fascínio pela mistura entre grandiosidade épica e tragédia prevista.",
    ],
    ("Mitologia & Lendas", "folclore_br"): [
        "Nasceu da tradição oral cruzando matas, estradas de terra e noites silenciosas.",
        "Une imaginação popular com alertas simbólicos sobre respeito à natureza.",
        "Preserva o encanto de histórias contadas em voz baixa ao entardecer.",
        "Mistura mistério travesso e proteção firme contra abusos humanos.",
        "Atravessou gerações ganhando versões diferentes conforme cada região do país.",
        "Mostra a riqueza cultural de relatos que moldaram o imaginário brasileiro.",
    ],
    ("Mitologia & Lendas", "egipcia_oriental"): [
        "Carrega simbolismo antigo ligado a ciclos naturais, proteção e passagem do tempo.",
        "Combina mistério sagrado com figuras que impõem respeito silencioso.",
        "Valoriza equilíbrio entre forças opostas muito mais do que simples combate.",
        "Preserva aura cerimonial que atravessou milênios em templos e relatos.",
        "Une sabedoria ancestral e imaginação rica em metáforas visuais.",
        "Desperta curiosidade pelo contraste entre serenidade espiritual e poder oculto.",
    ],
    ("Música & Ritmos", "rock_metal"): [
        "Carrega energia intensa, presença de palco marcante e forte ligação com liberdade.",
        "Mistura atitude rebelde com momentos de melodia emocional que ecoam longe.",
        "Atravessa décadas renovando influências sem perder o peso sonoro.",
        "Desperta resposta imediata na plateia quando o andamento acelera.",
        "Une virtuosismo técnico e letras que falam alto sobre inquietações reais.",
        "Ficou marcado por apresentações que transformam estádios em coro único.",
    ],
    ("Música & Ritmos", "pop_funk"): [
        "Combina refrão fácil de lembrar com batida pensada para manter tudo em movimento.",
        "Domina festas, fones de ouvido e tendências rápidas que cruzam redes sociais.",
        "Mistura leveza dançante com forte presença visual e identidade marcante.",
        "Tem ritmo imediato que muda o clima da sala já nos primeiros compassos.",
        "Renova-se rápido acompanhando gírias, coreografias e estilos de cada temporada.",
        "Equilibra diversão descomplicada com alto poder de contágio na pista.",
    ],
    ("Música & Ritmos", "sertanejo_pagode"): [
        "Presença quase obrigatória em churrascos, viagens de carro e rodas de fim de tarde.",
        "Transforma histórias simples de saudade e encontro em coro coletivo.",
        "Mistura clima acolhedor com energia de festa que junta todas as idades.",
        "Costuma render boas lembranças em mesas cercadas de amigos e risadas.",
        "Equilibra sofrência bem-humorada e alegria fácil de acompanhar na palma da mão.",
        "Faz parte da trilha afetiva do dia a dia brasileiro.",
    ],
    ("Música & Ritmos", "rap_trap_mpb"): [
        "Valoriza palavra escolhida com cuidado, ritmo próprio e olhar atento à realidade.",
        "Combina poesia direta com arranjos que criam atmosfera inconfundível.",
        "Convida tanto a balançar a cabeça quanto a refletir sobre o que foi dito.",
        "Une identidade cultural forte com liberdade para misturar referências diversas.",
        "Transforma vivências pessoais em versos que atravessam gerações.",
        "Mostra força artística no equilíbrio entre cadência, silêncio e mensagem.",
    ],
    ("Marcas & Empresas", "tecnologia_redes"): [
        "Disputa atenção diária e molda hábitos modernos de trabalho, busca ou conexão.",
        "Conseguiu transformar um serviço complexo em gesto automático na tela.",
        "Cresceu rápido até virar referência difícil de substituir na rotina digital.",
        "Mistura conveniência imediata com debates contínuos sobre privacidade e tempo de tela.",
        "Evolui por atualizações frequentes que redefinem a experiência do usuário.",
        "Mantém presença global discreta, mas quase impossível de ignorar.",
    ],
    ("Marcas & Empresas", "alimentacao_bebidas"): [
        "Aposta em memória sensorial e sabor consistente para fidelizar escolhas rápidas.",
        "Costuma marcar encontros informais, lanches de viagem ou despensas de família.",
        "Construiu identidade fácil de reconhecer em gôndolas lotadas ou letreiros.",
        "Une praticidade diária com campanhas que exploram conforto e nostalgia.",
        "Gera debates calorosos entre versões tradicionais e lançamentos sazonais.",
        "Transformou um hábito comum de consumo em ritual reconhecido no país todo.",
    ],
    ("Marcas & Empresas", "moda_esporte"): [
        "Mistura utilidade cotidiana com sinal de estilo que ultrapassa a função original.",
        "Conquista público diverso combinando conforto, identidade visual e desejo.",
        "Transita naturalmente entre ambientes de prática física e ruas da cidade.",
        "Aposta em edições especiais e colaborações que esgotam em pouco tempo.",
        "Equilibra herança reconhecível com ajustes constantes às tendências atuais.",
        "Mostra como um detalhe discreto no visual comunica pertencimento.",
    ],
    ("Marcas & Empresas", "automoveis_varejo"): [
        "Combina reputação construída ao longo de anos com expectativa de confiabilidade.",
        "Desperta curiosidade tanto em escolhas práticas quanto em sonhos de consumo.",
        "Investe forte em logística, acabamento e experiência memorável de compra ou uso.",
        "Mantém relevância enfrentando concorrência acirrada e mudanças de mercado.",
        "Associa a própria imagem a desempenho, praticidade ou tradição duradoura.",
        "Costuma aparecer em conversas sobre qualidade e custo-benefício real.",
    ],
    ("Países & Culturas", "americas"): [
        "Mistura contrastes geográficos amplos com energia acolhedora e cultura vibrante.",
        "Combina heranças diversas que aparecem na música, na fala e na mesa.",
        "Alterna paisagens abertas impressionantes com metrópoles de ritmo acelerado.",
        "Preserva tradições regionais bem marcadas mesmo em meio à modernidade.",
        "Expressa identidade através de festas cheias de cor, encontro e hospitalidade.",
        "Carrega história recente marcada por misturas e reinvenções criativas.",
    ],
    ("Países & Culturas", "europa"): [
        "Preserva séculos de memória arquitetônica convivendo com rotina urbana sofisticada.",
        "Valoriza costumes antigos, praças vivas e rituais tranquilos à mesa.",
        "Reúne grande variedade de sotaques e tradições em distâncias relativamente curtas.",
        "Equilibra cuidado histórico com estilo de vida organizado e elegante.",
        "Costuma encantar pelo detalhe artesanal em ruas, cafés e edifícios antigos.",
        "Carrega herança cultural forte que segue influenciando o mundo moderno.",
    ],
    ("Países & Culturas", "asia_oceania"): [
        "Impressiona pelo contraste entre tradições milenares e modernidade acelerada.",
        "Valoriza hospitalidade discreta, paisagens marcantes e rituais bem preservados.",
        "Apresenta sabores aromáticos e costumes que surpreendem olhares estrangeiros.",
        "Equilibra ritmo urbano vibrante com refúgios naturais de serenidade rara.",
        "Une delicadeza estética com forte senso coletivo de identidade.",
        "Desperta curiosidade pela maneira própria de olhar tempo, espaço e convivência.",
    ],
    ("Países & Culturas", "africa_oriente"): [
        "Carrega herança antiga marcada por rotas históricas, hospitalidade e resiliência.",
        "Combina cores intensas, especiarias aromáticas e paisagens de contraste dramático.",
        "Preserva saberes e músicas transmitidos com orgulho através de gerações.",
        "Alterna mercados cheios de vida com vastidões silenciosas sob céu amplo.",
        "Une espiritualidade profunda e convivência comunitária muito valorizada.",
        "Revela riqueza cultural diversa muito além dos clichês comuns.",
    ],
}

# Pool fallback seguro de última instância (apenas se alguma subcategoria não estiver coberta)
THEME_FALLBACK_POOL: List[str] = [
    "Possui traços reconhecíveis dentro do próprio universo sem entregar tudo de imediato.",
    "Mistura características marcantes que costumam gerar boas pistas indiretas.",
    "Lembra um conjunto de referências que faz sentido rápido quando o contexto aparece.",
    "Pede atenção ao detalhe sutil que diferencia esse item dos seus vizinhos de tema.",
]


def load_data_js(path: Path) -> Tuple[str, dict, str]:
    text = path.read_text(encoding="utf-8")
    s_idx = text.index(START_MARKER) + len(START_MARKER)
    e_idx = text.index(END_MARKER)
    prefix = text[:s_idx]
    suffix = text[e_idx:]
    db = json.loads(text[s_idx:e_idx])
    return prefix, db, suffix


def save_data_js(path: Path, prefix: str, db: dict, suffix: str) -> None:
    serialized = json.dumps(db, ensure_ascii=False, indent=2)
    path.write_text(prefix + serialized + suffix, encoding="utf-8")


def audit_db(db: dict) -> dict:
    total_items = 0
    total_phrases = 0
    word_leaks: List[Tuple[str, str, str, str]] = []
    bad_words: List[Tuple[str, str, str]] = []
    short_word_items: List[Tuple[str, str, List[str]]] = []
    geral_count = 0
    raw_hyphen_slugs = 0
    filler_count = 0
    phrase_leaks: List[Tuple[str, str, str, str]] = []
    phrase_freq: Counter[str] = Counter()
    lt2_phrases = 0
    dup_phrase_items = 0

    for theme, td in db.items():
        for it in td["items"]:
            total_items += 1
            name = it["name"]
            ntoks = name_tokens(name)
            words = it.get("words") or []
            phrases = it.get("phrases") or []

            if len(set(w.lower().strip() for w in words)) < 3:
                short_word_items.append((theme, name, words))
            for w in words:
                if not is_clean_single_word(w):
                    bad_words.append((theme, name, w))
                leak = word_leaks_name(w, ntoks)
                if leak:
                    word_leaks.append((theme, name, w, leak))

            if len(phrases) < 2:
                lt2_phrases += 1
            if len(phrases) != len(set(phrases)):
                dup_phrase_items += 1

            for p in phrases:
                total_phrases += 1
                phrase_freq[p] += 1
                if TEMPLATE_MARKER in p:
                    geral_count += 1
                if has_raw_hyphen_slug(p):
                    raw_hyphen_slugs += 1
                if p in GENERIC_FILLERS:
                    filler_count += 1
                pleak = phrase_leaks_name(p, ntoks)
                if pleak:
                    phrase_leaks.append((theme, name, pleak, p))

    max_rep_phrase, max_rep_count = ("", 0)
    if phrase_freq:
        max_rep_phrase, max_rep_count = phrase_freq.most_common(1)[0]

    return {
        "themes": len(db),
        "total_items": total_items,
        "total_phrases": total_phrases,
        "word_leaks": len(word_leaks),
        "word_leak_details": word_leaks[:20],
        "bad_words": len(bad_words),
        "short_word_items": len(short_word_items),
        "geral_template_phrases": geral_count,
        "raw_hyphen_slugs": raw_hyphen_slugs,
        "generic_fillers": filler_count,
        "phrase_leaks": len(phrase_leaks),
        "phrase_leak_details": phrase_leaks[:20],
        "items_with_lt2_phrases": lt2_phrases,
        "items_with_dup_phrases": dup_phrase_items,
        "max_phrase_repetition": max_rep_count,
        "max_phrase_text": max_rep_phrase,
    }


def pick_pool_phrase(
    theme: str,
    sub: str,
    ntoks: List[str],
    existing: Set[str],
    usage_counter: Counter[str],
) -> str:
    pool = SUBCATEGORY_POOLS.get((theme, sub), THEME_FALLBACK_POOL)
    candidates = [
        p for p in pool
        if p not in existing
        and not phrase_leaks_name(p, ntoks)
        and not has_raw_hyphen_slug(p)
    ]
    if not candidates:
        candidates = [
            p for p in THEME_FALLBACK_POOL
            if p not in existing and not phrase_leaks_name(p, ntoks)
        ]
    if not candidates:
        return THEME_FALLBACK_POOL[0]
    # Escolhe a frase menos usada no pool (empate preserva ordem determinística)
    chosen = min(candidates, key=lambda p: usage_counter[p])
    usage_counter[chosen] += 1
    return chosen


def fix_db(db: dict) -> List[dict]:
    """Aplica correções determinísticas e retorna exemplos ANTES/DEPOIS para o relatório."""
    usage_counter: Counter[str] = Counter()
    examples: List[dict] = []

    example_targets = {
        ("Personagens Bíblicos", "Adão"),
        ("Personagens Bíblicos", "Simão Zelote"),
        ("Personagens Bíblicos", "Pescadores da Rede"),
        ("Comida", "Pizza"),
        ("Super-herói", "Homem-Areia"),
        ("Super-herói", "Juiz Dredd"),
        ("Marcas & Empresas", "Apple"),
        ("Países & Culturas", "Brasil"),
        ("Mitologia & Lendas", "Zeus"),
        ("Animal", "Leão"),
        ("Profissão", "Médico"),
        ("Esportes", "Futebol"),
        ("Filmes & Séries", "Harry Potter"),
    }

    for theme, td in db.items():
        for it in td["items"]:
            name = it["name"]
            sub = it.get("sub", "")
            key = (theme, name)
            ntoks = name_tokens(name)

            before_words = list(it.get("words", []))
            before_phrases = list(it.get("phrases", []))

            # 1. Corrige palavras-dica
            if key in WORD_OVERRIDES:
                new_words = list(WORD_OVERRIDES[key])
            else:
                new_words = []
                for w in before_words:
                    ws = str(w).strip()
                    if is_clean_single_word(ws) and not word_leaks_name(ws, ntoks):
                        if ws.lower() not in {x.lower() for x in new_words}:
                            new_words.append(ws)
            # Garante mínimo de 3 palavras-dica limpas e únicas
            safe_word_fallbacks = ["enigma", "nuance", "sinal", "contraste", "detalhe", "ritmo", "contexto"]
            for fb in safe_word_fallbacks:
                if len(new_words) >= 3:
                    break
                if fb.lower() not in {x.lower() for x in new_words} and not word_leaks_name(fb, ntoks):
                    new_words.append(fb)

            # 2. Corrige frases-dica
            if key in PHRASE_OVERRIDES:
                new_phrases = list(PHRASE_OVERRIDES[key])
            else:
                new_phrases = []
                for p in before_phrases:
                    if TEMPLATE_MARKER in p:
                        continue
                    if p in GENERIC_FILLERS:
                        continue
                    if has_raw_hyphen_slug(p):
                        continue
                    if phrase_leaks_name(p, ntoks):
                        continue
                    if p not in new_phrases:
                        new_phrases.append(p)

                # Repõe até no mínimo 2 frases distintas, sutis e sem vazamento
                while len(new_phrases) < 2:
                    chosen = pick_pool_phrase(theme, sub, ntoks, set(new_phrases), usage_counter)
                    if chosen in new_phrases:
                        break
                    new_phrases.append(chosen)

            # Verificação de segurança nos overrides manuais
            for w in new_words:
                assert is_clean_single_word(w), f"Invalid word {w!r} for {key}"
                assert not word_leaks_name(w, ntoks), f"Word leak {w!r} in {key}"
            assert len(set(w.lower() for w in new_words)) >= 3, f"<3 unique words for {key}"
            for p in new_phrases:
                assert TEMPLATE_MARKER not in p, f"Template left in {key}: {p}"
                assert p not in GENERIC_FILLERS, f"Filler left in {key}: {p}"
                assert not has_raw_hyphen_slug(p), f"Raw hyphen slug left in {key}: {p}"
                leak = phrase_leaks_name(p, ntoks)
                assert not leak, f"Phrase leak ({leak}) left in {key}: {p}"

            it["words"] = new_words
            it["word"] = new_words[0]
            it["phrases"] = new_phrases
            it["phrase"] = new_phrases[0]

            if key in example_targets:
                examples.append({
                    "theme": theme,
                    "name": name,
                    "before_words": before_words,
                    "after_words": new_words,
                    "before_phrases": before_phrases,
                    "after_phrases": new_phrases,
                })

    return examples


def print_metrics(label: str, metrics: dict) -> None:
    print(f"\n=== {label} ===")
    for k in (
        "themes",
        "total_items",
        "total_phrases",
        "word_leaks",
        "bad_words",
        "short_word_items",
        "geral_template_phrases",
        "raw_hyphen_slugs",
        "generic_fillers",
        "phrase_leaks",
        "items_with_lt2_phrases",
        "items_with_dup_phrases",
        "max_phrase_repetition",
    ):
        print(f"  {k:26s}: {metrics[k]}")
    if metrics["max_phrase_text"]:
        print(f"  {'most_repeated_phrase':26s}: [{metrics['max_phrase_repetition']}x] {metrics['max_phrase_text']}")
    if metrics["word_leak_details"]:
        print(f"  word_leak_samples         : {metrics['word_leak_details'][:5]}")
    if metrics["phrase_leak_details"]:
        print(f"  phrase_leak_samples       : {metrics['phrase_leak_details'][:5]}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Audita e equilibra dicas de js/data.js")
    parser.add_argument("--data-path", type=Path, default=None, help="Caminho para js/data.js")
    parser.add_argument("--audit", action="store_true", help="Executa apenas auditoria (sem alterar arquivo)")
    parser.add_argument("--fix", action="store_true", help="Aplica correções e balanceamento em js/data.js")
    parser.add_argument("--examples", action="store_true", help="Exibe exemplos ANTES vs DEPOIS")
    args = parser.parse_args()

    default_path = Path(__file__).resolve().parent.parent / "js" / "data.js"
    data_path = args.data_path or default_path

    if not args.audit and not args.fix:
        args.audit = True

    prefix, db, suffix = load_data_js(data_path)
    before = audit_db(db)
    print_metrics("AUDITORIA INICIAL" if args.fix else "AUDITORIA", before)

    if args.fix:
        examples = fix_db(db)
        after = audit_db(db)
        save_data_js(data_path, prefix, db, suffix)
        print_metrics("AUDITORIA PÓS-CORREÇÃO", after)
        if args.examples:
            print("\n=== EXEMPLOS ANTES vs DEPOIS ===")
            for ex in examples:
                print(f"\n[{ex['theme']}] {ex['name']}")
                if ex["before_words"] != ex["after_words"]:
                    print(f"  words ANTES : {ex['before_words']}")
                    print(f"  words DEPOIS: {ex['after_words']}")
                print(f"  phrases ANTES : {ex['before_phrases']}")
                print(f"  phrases DEPOIS: {ex['after_phrases']}")

        ok = (
            after["word_leaks"] == 0
            and after["bad_words"] == 0
            and after["short_word_items"] == 0
            and after["geral_template_phrases"] == 0
            and after["raw_hyphen_slugs"] == 0
            and after["generic_fillers"] == 0
            and after["phrase_leaks"] == 0
            and after["items_with_lt2_phrases"] == 0
            and after["items_with_dup_phrases"] == 0
        )
        return 0 if ok else 1

    ok = (
        before["word_leaks"] == 0
        and before["bad_words"] == 0
        and before["short_word_items"] == 0
        and before["geral_template_phrases"] == 0
        and before["raw_hyphen_slugs"] == 0
        and before["generic_fillers"] == 0
        and before["phrase_leaks"] == 0
        and before["items_with_lt2_phrases"] == 0
        and before["items_with_dup_phrases"] == 0
    )
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
