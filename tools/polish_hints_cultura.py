#!/usr/bin/env python3
"""
Segunda passada profunda de qualidade nas dicas dos 8 temas culturais do Hub de Jogos:
  - Filmes & Séries
  - Animes & Desenhos
  - Esportes
  - Mitologia & Lendas
  - Música & Ritmos
  - Marcas & Empresas
  - Países & Culturas
  - Personagens Bíblicos

Lê js/data.js SOMENTE LEITURA e gera:
  scripts/patches/hints_cultura.json
"""

from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Dict, List, Set, Tuple

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "js" / "data.js"
OUT_PATH = ROOT / "scripts" / "patches" / "hints_cultura.json"

START_MARKER = "const THEME_DATABASE = "
END_MARKER = ";\n\n// DICAS DO IMPOSTOR"

MY_THEMES = [
    "Filmes & Séries",
    "Animes & Desenhos",
    "Esportes",
    "Mitologia & Lendas",
    "Música & Ritmos",
    "Marcas & Empresas",
    "Países & Culturas",
    "Personagens Bíblicos",
]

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

# Stopwords mínimas (apenas palavras funcionais com len >= 4 sem risco de vazar identidade)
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

# ---------------------------------------------------------------------------
# 1) CURATED PHRASE OVERRIDES: menos entregáveis, mais evocativas, >= 30 chars
# ---------------------------------------------------------------------------
CURATED_PHRASES: Dict[Tuple[str, str], List[str]] = {
    # --- Personagens Bíblicos ---
    ("Personagens Bíblicos", "Ezequiel"): [
        "Transmitiu alertas simbólicos durante um longo exílio longe da própria terra.",
        "É lembrado por imagens enigmáticas de renovação coletiva e geometria celeste.",
        "Muitas de suas mensagens usavam gestos teatrais em vez de discursos diretos.",
    ],
    ("Personagens Bíblicos", "Elias"): [
        "Enfrentou uma corte hostil e precisou se esconder em regiões áridas durante uma estiagem.",
        "Sua trajetória misturou momentos de ousadia pública e crises profundas de exaustão.",
        "Encerrou sua passagem na terra de forma súbita, deixando o manto para um discípulo fiel.",
    ],
    ("Personagens Bíblicos", "Eliseu"): [
        "Deixou a rotina no campo para seguir de perto um mentor severo e experiente.",
        "Ficou associado a gestos discretos de provisão, cura e ajuda a pessoas comuns.",
        "Pediu uma porção dobrada daquilo que sustentava a missão do seu antecessor.",
    ],
    ("Personagens Bíblicos", "Isaías"): [
        "Atuou junto a reis em tempos instáveis, misturando cobrança dura e promessas de consolo.",
        "Antes de aceitar a missão, viveu uma experiência marcante ligada a pureza e arrependimento.",
        "Seus escritos atravessaram séculos com metáforas poéticas sobre um futuro de paz.",
    ],
    ("Personagens Bíblicos", "Jeremias"): [
        "Carregou o peso impopular de anunciar mudanças dolorosas enquanto ainda era muito jovem.",
        "Chorar pelo destino do próprio povo virou sua marca diante de ouvidos resistentes.",
        "Acabou detido em condições precárias por insistir em um recado que ninguém queria ouvir.",
    ],
    ("Personagens Bíblicos", "Daniel"): [
        "Manteve convicções antigas mesmo educado dentro de um palácio estrangeiro poderoso.",
        "Ficou conhecido por manter a calma diante de enigmas noturnos que confundiam os sábios da corte.",
        "Uma lei armada para incriminá-lo terminou colocando sua rotina de oração à prova extrema.",
    ],
    ("Personagens Bíblicos", "Sadraque"): [
        "Recusou dobrar o joelho diante de uma imposição pública que feria sua consciência.",
        "Ao lado de dois companheiros, manteve serenidade mesmo diante de uma ameaça ardente.",
        "Sua fidelidade inabalável constrangeu o governante mais temido daquele império.",
    ],
    ("Personagens Bíblicos", "Mesaque"): [
        "Integrou um trio de jovens estrangeiros que ganhou destaque pela integridade na corte.",
        "Aceitou receber um novo nome na terra do exílio sem abrir mão da própria identidade.",
        "Atravessou uma prova extrema ao lado dos amigos e saiu fortalecido diante de todos.",
    ],
    ("Personagens Bíblicos", "Abede-Nego"): [
        "Mostrou confiança tranquila mesmo admitindo que o livramento não era uma exigência.",
        "Permaneceu firme com dois aliados quando a pressão do palácio se tornou insuportável.",
        "O episódio mais marcante de sua história deixou o monarca atônito diante de uma presença inesperada.",
    ],
    ("Personagens Bíblicos", "Nabucodonosor"): [
        "Construiu uma das capitais mais grandiosas da antiguidade antes de ter o orgulho confrontado.",
        "Seus sonhos recorrentes perturbavam conselheiros e exigiam interpretações corajosas.",
        "Aprendeu do modo mais humilhante que o poder político é passageiro.",
    ],
    ("Personagens Bíblicos", "Belsazar"): [
        "Transformou objetos sagrados em motivo de ostentação durante um banquete tardio.",
        "Perdeu o controle da festa quando um aviso incompreensível surgiu diante dos convidados.",
        "Sua imprudência encerrou abruptamente uma noite de arrogância no palácio.",
    ],
    ("Personagens Bíblicos", "Mardoqueu"): [
        "Educou uma parente órfã com cuidado e aconselhou discrição dentro do palácio.",
        "Acompanhou os bastidores da corte e acabou denunciando uma trama perigosa a tempo.",
        "Preferiu perder privilégios momentâneos a demonstrar reverência a quem não merecia.",
    ],
    ("Personagens Bíblicos", "Ester"): [
        "Precisou escolher entre permanecer confortável em segredo ou arriscar tudo pela família.",
        "Usou paciência, preparo e duas refeições estratégicas antes de fazer um pedido decisivo.",
        "Lembrou-se de que uma posição privilegiada pode existir para um momento de crise.",
    ],
    ("Personagens Bíblicos", "Rute"): [
        "Acompanhou uma parente mais velha em viagem incerta mesmo sem obrigação de fazê-lo.",
        "Sustentou a casa com trabalho paciente no campo sem reclamar do passado perdido.",
        "Sua lealdade cotidiana acabou abrindo portas para um novo começo inesperado.",
    ],
    ("Personagens Bíblicos", "Jó"): [
        "Viu estabilidade, saúde e vínculos familiares desabarem em sequência sem explicação aparente.",
        "Passou longos diálogos rebatendo amigos que insistiam em explicações fáceis para a dor.",
        "Manteve perguntas honestas mesmo sem abrir mão da confiança no essencial.",
    ],
    ("Personagens Bíblicos", "Raquel"): [
        "Esperou muitos anos para constituir família enquanto lidava com rivalidade dentro de casa.",
        "Foi o motivo de um longo período de trabalho no campo antes do casamento.",
        "Partiu logo após a chegada do filho mais novo, deixando profunda marca na família.",
    ],
    ("Personagens Bíblicos", "Benjamim"): [
        "Era o irmão mais novo, cercado de proteção exagerada por causa de perdas anteriores.",
        "Viu sua bagagem virar centro de um teste tenso durante uma viagem por mantimentos.",
        "Carregou o carinho especial do pai idoso e de um irmão distante reencontrado anos depois.",
    ],
    ("Personagens Bíblicos", "Josué"): [
        "Aprendeu a liderar observando de perto um mentor durante décadas no deserto.",
        "Assumiu uma travessia intimidadora precisando repetir palavras de coragem ao povo.",
        "Conduziu o grupo em uma etapa de conquistas e escolhas definitivas de lealdade.",
    ],
    ("Personagens Bíblicos", "Acã"): [
        "Cedeu à cobiça em segredo quando uma ordem clara exigia abrir mão dos despojos.",
        "Seu erro escondido custou confiança e segurança a toda a comunidade na batalha seguinte.",
        "A descoberta da falta encerrou sua história de forma dura em um vale isolado.",
    ],
    ("Personagens Bíblicos", "Samuel"): [
        "Cresceu longe dos pais em um ambiente de serviço desde muito pequeno.",
        "Atuou como elo entre um período de desordem antiga e o início de uma nova liderança.",
        "Teve a tarefa delicada de apontar e depois corrigir os primeiros governantes da nação.",
    ],
    ("Personagens Bíblicos", "Roboão"): [
        "Trocou a prudência de conselheiros experientes por um discurso duro que inflamou o povo.",
        "Sua intransigência logo no início do governo custou grande parte do território herdado.",
        "Mostrou como orgulho e impaciência conseguem fragmentar anos de unidade.",
    ],
    ("Personagens Bíblicos", "Jezabel"): [
        "Trouxe costumes religiosos estrangeiros para a corte e enfrentou opositores com mão pesada.",
        "Exerceu influência implacável nos bastidores do poder usando intrigas e ameaças.",
        "Seu desfecho abrupto no palácio encerrou uma fase marcada por perseguições severas.",
    ],
    ("Personagens Bíblicos", "Naamã"): [
        "Acostumado a honras militares, ofendeu-se com a simplicidade da orientação recebida.",
        "Uma jovem servidora indicou a saída para um problema que ninguém conseguia resolver.",
        "Apenas depois de vencer o próprio orgulho e obedecer ao gesto simples encontrou renovação.",
    ],
    ("Personagens Bíblicos", "Balaão"): [
        "Foi chamado de longe com promessa de recompensa para falar contra um povo peregrino.",
        "Acabou envergonhado ao perceber que enxergava menos do que quem o transportava.",
        "Tentou atender ao contratante, mas suas palavras saíam exatamente ao contrário do esperado.",
    ],
    ("Personagens Bíblicos", "Raabe"): [
        "Abriu a porta para estranhos arriscando a própria segurança dentro de uma cidade sitiada.",
        "Um sinal discreto combinado na janela garantiu proteção à sua família no momento decisivo.",
        "Sua coragem mudou completamente seu destino e a colocou em uma linhagem respeitada.",
    ],
    ("Personagens Bíblicos", "Absalão"): [
        "Conquistou simpatia popular na porta da cidade enquanto minava a confiança no próprio pai.",
        "Carregava vaidade pela aparência e uma ambição que acabou dividindo a família real.",
        "Seu plano de tomada de poder terminou em uma derrota melancólica no meio da mata.",
    ],
    ("Personagens Bíblicos", "Natã"): [
        "Escolheu uma narrativa simples e comovente para desmontar a autossuficiência de um monarca.",
        "Teve coragem rara de apontar um erro grave diretamente a quem detinha todo o poder.",
        "Atuou como conselheiro firme tanto na repreensão quanto na proteção da sucessão.",
    ],
    ("Personagens Bíblicos", "José de Nazaré"): [
        "Teve os planos transformados de repente e decidiu agir com silêncio e proteção.",
        "Trabalhava em uma oficina simples usando ferramentas manuais e madeira do cotidiano.",
        "Acolheu orientações recebidas à noite para conduzir sua família por rotas seguras.",
    ],
    ("Personagens Bíblicos", "João Batista"): [
        "Escolia lugares áridos e hábitos austeros para chamar atenção ao essencial.",
        "Incomodou gente poderosa por apontar incoerências morais sem medo de represálias.",
        "Reconheceu sua própria função como alguém que prepara o terreno e depois diminui.",
    ],
    ("Personagens Bíblicos", "Pedro"): [
        "Impulsivo nas promessas, alternou momentos de bravura admirável com quedas dolorosas.",
        "Ouviu o som da madrugada confirmar o erro que jurava nunca cometer.",
        "Depois de um reencontro restaurador à beira da água, tornou-se referência firme para o grupo.",
    ],
    ("Personagens Bíblicos", "Mateus"): [
        "Vivia de uma profissão malvista por cobrar taxas em favor de uma potência estrangeira.",
        "Levantou-se do posto de trabalho sem hesitar ao receber um convite direto e simples.",
        "Mais tarde registrou em texto memórias, discursos e encontros daquele período.",
    ],
    ("Personagens Bíblicos", "Tomé"): [
        "Preferia conferir evidências concretas antes de se render a relatos entusiasmados.",
        "Sua sinceridade diante da dúvida terminou em uma das declarações mais intensas do grupo.",
        "Virou injustamente sinônimo de ceticismo, embora também tenha demonstrado coragem fiel.",
    ],
    ("Personagens Bíblicos", "Judas Iscariotes"): [
        "Administrava os recursos comuns do grupo e costumava criticar gestos de generosidade cara.",
        "Trocou uma convivência diária de anos por um pacto discreto feito às escondidas.",
        "Um cumprimento comum virou o sinal mais amargo e lembrado de toda aquela narrativa.",
    ],
    ("Personagens Bíblicos", "Lázaro"): [
        "Sua demora em ser visitado provocou frustração e choro em duas irmãs muito próximas.",
        "Voltou para o convívio da mesa depois de um período que parecia definitivo.",
        "O episódio em sua vila tornou-se o ponto de virada que acelerou a tensão na capital.",
    ],
    ("Personagens Bíblicos", "Zaqueu"): [
        "Baixa estatura e má fama obrigaram-no a improvisar um ponto elevado para enxergar melhor.",
        "Um convite inesperado para jantar em sua casa provocou comentários indignados na multidão.",
        "Respondeu à acolhida prometendo reparar excessos antigos com generosidade multiplicada.",
    ],
    ("Personagens Bíblicos", "Bom Samaritano"): [
        "Personagem de uma parábola que agiu com cuidado prático enquanto outros seguiram apressados.",
        "Pertencia a um grupo desprezado pelos ouvintes originais da história contada.",
        "Assumiu gastos e tempo pessoal para garantir abrigo completo a um desconhecido ferido.",
    ],
    ("Personagens Bíblicos", "Pilatos"): [
        "Preferiu transferir a responsabilidade em público para evitar desgaste político diante da multidão.",
        "Fez uma indagação filosófica curta durante o interrogatório sem esperar resposta real.",
        "Reconheceu a falta de culpa do acusado, mas cedeu à pressão por medo de tumulto.",
    ],
    ("Personagens Bíblicos", "Malco"): [
        "Participava da equipe de serviço ligada à maior autoridade religiosa do templo.",
        "Acabou ferido em meio ao tumulto noturno antes de um gesto imediato de restauração.",
        "Sua breve aparição expôs o contraste entre reação impulsiva e postura pacífica.",
    ],
    ("Personagens Bíblicos", "Cleopas"): [
        "Seguia desanimado por uma estrada do interior conversando sobre acontecimentos recentes.",
        "Levou um longo trecho para perceber quem caminhava e explicava as antigas histórias ao lado.",
        "Só caiu em si à mesa e comentou com o amigo sobre o ardor que sentiu no caminho.",
    ],
    ("Personagens Bíblicos", "Maria Madalena"): [
        "Permaneceu firme até o amanhecer quando quase todos os demais já haviam se recolhido.",
        "No primeiro instante de encontro, não reconheceu a voz que lhe fazia uma pergunta gentil.",
        "Levou aos companheiros uma notícia tão inesperada que muitos custaram a acreditar.",
    ],
    ("Personagens Bíblicos", "Matias"): [
        "Acompanhou todo o grupo desde o início em silêncio antes de ganhar função oficial.",
        "Foi escolhido em uma votação simbólica para recompor o número original de líderes.",
        "Assumiu o lugar que havia ficado aberto após a ruptura traumática dentro da equipe.",
    ],
    ("Personagens Bíblicos", "Tabita"): [
        "Era querida na comunidade portuária pela costura generosa dedicada a quem passava necessidade.",
        "Seu falecimento provocou grande luto e pedidos urgentes por uma visita salvadora.",
        "Ficou conhecida por dois nomes que evocam leveza e gentileza em idiomas diferentes.",
    ],
    ("Personagens Bíblicos", "Estêvão"): [
        "Foi escolhido para organizar ajuda prática aos necessitados e surpreendeu com discursos lúcidos.",
        "Reagiu à hostilidade crescente com serenidade incomum diante dos seus acusadores.",
        "Encerrou a vida perdoando quem o atacava, tornando-se exemplo de firmeza na adversidade.",
    ],
    ("Personagens Bíblicos", "Eunuco Etíope"): [
        "Viajava de volta de uma visita religiosa lendo em voz alta um rolo antigo difícil de entender.",
        "Demonstrou humildade ao convidar um desconhecido para subir e explicar a passagem.",
        "Assim que avistou água à beira da estrada, expressou entusiasmo imediato por selar a nova fé.",
    ],
    ("Personagens Bíblicos", "Jesus"): [
        "Teve início humilde longe de palácios e passou a ensinar por meio de histórias do cotidiano.",
        "Reunia pescadores, cobradores e gente comum em mesas que incomodavam autoridades locais.",
        "Sua trajetória virou eixo central de calendários, artes e debates filosóficos por milênios.",
    ],
    ("Personagens Bíblicos", "Maria"): [
        "Recebeu um anúncio desconcertante na juventude e respondeu com serenidade corajosa.",
        "Observava acontecimentos difíceis com discrição, guardando cada detalhe em silêncio.",
        "Acompanhou de perto tanto a infância simples quanto o momento mais doloroso do filho.",
    ],
    ("Personagens Bíblicos", "Jafé"): [
        "Integrou a geração responsável por recomeçar o povoamento após uma grande travessia.",
        "Agiu com respeito discreto ao lado de um irmão para evitar constrangimento familiar.",
        "Sua descendência é associada a povos que se espalharam por regiões distantes ao norte.",
    ],
    ("Personagens Bíblicos", "Noé"): [
        "Enfrentou anos de estranhamento e zombaria por se preparar para algo invisível.",
        "Apostou em obediência paciente durante um longo período de espera e silêncio.",
        "Enviou um mensageiro alado para saber se já havia sinal seguro de recomeço.",
    ],
    ("Personagens Bíblicos", "Faraó do Êxodo"): [
        "Recusou negociar a saída de trabalhadores estrangeiros mesmo diante de crises sucessivas.",
        "Alternou promessas feitas sob pressão com recuos rápidos assim que a calma voltava.",
        "Sua teimosia custou caro ao reino inteiro em uma travessia inesquecível.",
    ],
    ("Personagens Bíblicos", "Arão"): [
        "Funcionou como porta-voz nas negociações difíceis por causa da insegurança do irmão.",
        "Cedeu à ansiedade da multidão em um momento de ausência e autorizou um atalho perigoso.",
        "Assumiu uma função cerimonial solene herdada por gerações seguintes.",
    ],
    ("Personagens Bíblicos", "Miriã"): [
        "Teve presença decisiva logo no início ao observar de longe um bebê em risco à beira da água.",
        "Puxou o canto e os instrumentos em uma celebração espontânea após a travessia segura.",
        "Mais tarde sofreu uma dura lição depois de criticar a liderança da própria família.",
    ],
    ("Personagens Bíblicos", "Tadeu"): [
        "Divide o círculo mais restrito com outros nomes parecidos, exigindo cuidado para não confundir.",
        "Durante uma refeição de despedida, levantou uma pergunta sincera sobre como todos compreenderiam.",
        "Teve participação discreta nos registros, lembrado mais pela curiosidade honesta do que por discursos.",
    ],
    ("Personagens Bíblicos", "Tiago de Alfeu"): [
        "Precisava de uma identificação extra para não ser trocado por um companheiro homônimo.",
        "Fez parte constante do grupo escolhido mesmo sem episódios individuais destacados.",
        "Representa a fidelidade silenciosa de quem serve nos bastidores sem buscar holofotes.",
    ],
    ("Personagens Bíblicos", "Lucas"): [
        "Reuniu relatos de testemunhas oculares com rigor cuidadoso em dois textos complementares.",
        "Tinha formação voltada ao cuidado físico e acompanhou longas travessias marítimas.",
        "Deu atenção especial em sua escrita a pessoas marginalizadas e histórias de compaixão.",
    ],
    ("Personagens Bíblicos", "Marcos"): [
        "Produziu um relato direto, ágil e conciso, muito focado em ações rápidas.",
        "Desistiu no meio de uma viagem exigente na juventude, gerando um desentendimento marcante.",
        "Anos depois reconstruiu a confiança da equipe e voltou a ser valorizado no trabalho.",
    ],
    ("Personagens Bíblicos", "Paulo"): [
        "Mudou radicalmente de lado após uma experiência ofuscante durante uma viagem oficial.",
        "Redigiu correspondências densas e afetuosas mesmo enfrentando prisões e naufrágios.",
        "Equilibrou formação intelectual profunda com o ofício prático de costurar lonas.",
    ],
    ("Personagens Bíblicos", "Silas"): [
        "Respondeu a uma noite injusta em confinamento com hinos em vez de desespero.",
        "Um abalo súbito mudou completamente o rumo da guarda durante a madrugada.",
        "Seguiu firme como companheiro confiável em extensas rotas pelo interior.",
    ],

    # --- Filmes & Séries (remover spoilers literais, nomes de personagens e vazamentos de raiz) ---
    ("Filmes & Séries", "Duna Parte Dois"): [
        "Expande um conflito épico em um mundo árido onde sobreviver exige respeitar cada gota d'água.",
        "Contrasta rituais tribais silenciosos com disputas frias de poder entre casas nobres.",
        "A escala sonora monumental transforma o vento e a areia em ameaça constante.",
    ],
    ("Filmes & Séries", "Coraline e o Mundo Secreto"): [
        "Uma passagem discreta dentro de casa abre acesso a uma versão acolhedora demais para ser segura.",
        "Pequenos detalhes nos olhares denunciam que o conforto oferecido cobra um preço sombrio.",
        "Mistura estética artesanal em stop-motion com clima inquietante de conto de fadas.",
    ],
    ("Filmes & Séries", "O Quinto Elemento"): [
        "Mistura visual colorido e exagerado com perseguições vertiginosas em uma metrópole suspensa.",
        "Uma figura misteriosa e enérgica é a peça central para evitar um colapso cósmico.",
        "A sequência de ópera e ação alternada virou uma das cenas mais icônicas dos anos noventa.",
    ],
    ("Filmes & Séries", "Gattaca: Experiência Genética"): [
        "Retrata uma sociedade limpa e elegante onde o destino de cada pessoa é decidido antes do nascimento.",
        "Um jovem considerado inadequado precisa burlar rotinas diárias de verificação para alcançar o espaço.",
        "Combina ficção minimalista com um drama íntimo sobre ambição e identidade.",
    ],
    ("Filmes & Séries", "Frozen: Uma Aventura Congelante"): [
        "Uma irmã se isola nas alturas por medo de machucar quem mais ama com um dom fora de controle.",
        "O vínculo fraterno acaba se revelando mais decisivo do que qualquer romance tradicional.",
        "Canções grandiosas e humor leve ajudaram a transformar o frio em fenômeno global.",
    ],
    ("Filmes & Séries", "Planeta dos Macacos O Confronto"): [
        "Uma trégua frágil entre humanos exaustos e uma comunidade na floresta desaba por desconfiança mútua.",
        "Rivalidades internas testam o ideal de liderança pacífica antes que a guerra se torne inevitável.",
        "A tensão dramática impressiona pela expressividade realista dos olhares em silêncio.",
    ],
    ("Filmes & Séries", "Monstros vs Alienígenas"): [
        "Após um acidente bizarro no dia do casamento, uma jovem gigante passa a integrar uma equipe improvável.",
        "Reúne criaturas clássicas de filmes B em uma missão governamental caótica e bem-humorada.",
        "Brinca com clichês antigos de invasão usando cores vibrantes e sátira política.",
    ],
    ("Filmes & Séries", "Espanta Tubarões"): [
        "Uma mentira oportunista transforma um funcionário discreto do recife em celebridade local da noite para o dia.",
        "A comédia adapta o clima de máfia italiana para um cotidiano urbano subaquático.",
        "O protagonista logo descobre que sustentar a fama inventada é mais arriscado que o trabalho antigo.",
    ],
    ("Filmes & Séries", "FormiguinhaZ"): [
        "Um trabalhador ansioso questiona a rotina rígida de uma sociedade subterrânea inteira.",
        "Tenta escapar de uma ordem militar opressiva e acaba provocando uma reviravolta coletiva.",
        "Aposta em diálogos irônicos e preocupações existenciais raras para uma animação dos anos noventa.",
    ],
    ("Filmes & Séries", "Highlander O Guerreiro Imortal"): [
        "Duelistas atravessam séculos escondidos na multidão esperando um confronto definitivo em duelo de lâminas.",
        "Alterna flashbacks nas terras altas da Escócia com noites urbanas chuvosas dos anos oitenta.",
        "A trilha sonora épica de rock ajudou a tornar a frase final um clássico cult.",
    ],
    ("Filmes & Séries", "Arquivo X The X-Files"): [
        "Uma dupla com métodos opostos investiga ocorrências estranhas escondidas em gavetas oficiais.",
        "O contraste entre ceticismo científico e instinto intuitivo conduz cada episódio.",
        "O assobio melancólico da abertura evoca névoa, lanternas acesas e segredos de Estado.",
    ],
    ("Filmes & Séries", "Como Eu Conheci Sua Mãe"): [
        "Uma longa conversa no futuro serve de moldura para memórias cheias de desvios em um bar de Nova York.",
        "Quatro amigos compartilham piadas internas, apostas absurdas e desilusões amorosas.",
        "Um pequeno objeto colorido vira símbolo recorrente de destino e recomeço.",
    ],
    ("Filmes & Séries", "Forrest Gump O Contador de Histórias"): [
        "Um narrador ingênuo atravessa décadas decisivas sentado em um banco enquanto relembra grandes encontros.",
        "Alterna inocência comovente, corridas sem destino e referências diretas à cultura norte-americana.",
        "Mostra como bondade constante consegue deixar marcas profundas em quem corre demais.",
    ],
    ("Filmes & Séries", "Spaceballs: S.O.S. - Tem um Louco Solto no Espaço"): [
        "Zomba de épicos intergalácticos com trocadilhos literais, capacetes gigantes e burocracia absurda.",
        "Um plano ridículo envolve roubar o próprio ar de um planeta inteiro para cobrar resgate.",
        "A quebra constante da quarta parede garante piadas rápidas do começo ao fim.",
    ],
    ("Filmes & Séries", "Spaceballs SOS do Espaço"): [
        "Versão satirizada de sagas galácticas onde até a velocidade da luz vira motivo de piada física.",
        "Pilotos atrapalhados enfrentam um império comandado por um líder preocupado demais com aparência.",
        "Misto de humor físico, paródia nostálgica e referências diretas ao merchandising de cinema.",
    ],
    ("Filmes & Séries", "Os Produtores"): [
        "Dois sujeitos ambiciosos descobrem que fracassar propositalmente no teatro pode render muito mais lucro.",
        "O plano vai por água abaixo quando o público reage de forma totalmente oposta ao esperado.",
        "Mistura sátira ácida dos bastidores da Broadway com números musicais deliberadamente exagerados.",
    ],
    ("Filmes & Séries", "Mad Max 2: A Caçada Continua"): [
        "A estética de deserto árido, veículos remendados e escassez virou referência para todo um gênero.",
        "Um sobrevivente solitário ajuda uma pequena comunidade cercada a defender o que resta de combustível.",
        "Quase todo o clímax acontece em alta velocidade, com pouco diálogo e muita poeira.",
    ],

    # --- Animes & Desenhos (reduzir spoilers literais e vazamentos de raiz) ---
    ("Animes & Desenhos", "My Hero Academia"): [
        "Acompanhar a rotina de uma instituição cheia de aspirantes transforma talentos inatos em prova de caráter.",
        "Um jovem sem aptidão inicial precisa conquistar confiança a base de estudo e sacrifício físico.",
        "Rivalidades escolares e crises morais deixam claro que salvar alguém vai além da força bruta.",
    ],
    ("Animes & Desenhos", "Hunter x Hunter 2011"): [
        "O que começa como aventura otimista de viagem evolui para testes táticos e arcos surpreendentemente sombrios.",
        "Seu sistema de habilidades recompensa criatividade e restrições pessoais muito mais do que volume de poder.",
        "Uma amizade improvável sustenta escolhas difíceis diante de oponentes implacáveis.",
    ],
    ("Animes & Desenhos", "Bleach Thousand Year Blood War"): [
        "Retorno tardio e visualmente ambicioso que encerra uma antiga rivalidade espiritual com consequências severas.",
        "Traz segredos guardados sobre a origem do protagonista e duelos em escala dramática.",
        "A trilha sombria e o ritmo ágil elevam o peso de cada perda no campo de batalha.",
    ],
    ("Animes & Desenhos", "One Piece Arco de Wano"): [
        "Ambientado em um país isolado de estética tradicional, prepara uma virada ousada contra um regime tirânico.",
        "O clímax mistura estética cartunesca e impacto épico em uma ilha inteira suspensa no céu.",
        "Une alianças improváveis construídas ao longo de anos de viagem pelo mar.",
    ],
    ("Animes & Desenhos", "Dragon Ball Super"): [
        "Amplia a escala de torneios e rivalidades para múltiplos universos e entidades acima dos guerreiros comuns.",
        "Aposta em novos estágios de concentração onde reagir sem pensar vira o ápice da técnica.",
        "Desperta nostalgia ao colocar antigos inimigos lado a lado em momentos decisivos.",
    ],
    ("Animes & Desenhos", "Pokémon Jornadas Finais"): [
        "Fecha um ciclo televisivo de mais de duas décadas com confrontos entre veteranos de várias regiões.",
        "Cada episódio celebra laços construídos em viagens antigas antes do grande desfecho competitivo.",
        "Emocionou fãs de diferentes gerações ao cumprir uma promessa aguardada desde a estreia.",
    ],
    ("Animes & Desenhos", "The End of Evangelion"): [
        "Desfecho cinematográfico inquietante que troca vitórias fáceis por imagens psicológicas perturbadoras.",
        "Confronta solidão extrema, culpa e o desejo de apagar barreiras entre as pessoas.",
        "Famoso pelo uso contrastante de silêncios longos e música clássica em cenas extremas.",
    ],
    ("Animes & Desenhos", "Blue Exorcist (Ao no Exorcist)"): [
        "Um adolescente descobre uma herança indesejada ligada ao pior inimigo da própria ordem.",
        "Precisa esconder chamas inconfundíveis enquanto treina em uma escola rigorosa.",
        "O conflito entre irmãos gêmeos com personalidades opostas move boa parte da trama.",
    ],
    ("Animes & Desenhos", "Parasyte (Kiseki)"): [
        "Um invasor microscópico erra o alvo e precisa negociar sobrevivência diária dividido com o hospedeiro.",
        "Os diálogos frios entre instinto biológico e empatia humana criam desconforto constante.",
        "Equilibra suspense corporal com dilemas silenciosos sobre o que define humanidade.",
    ],
    ("Animes & Desenhos", "Monster"): [
        "Uma escolha ética feita em um hospital desencadeia uma perseguição psicológica que dura anos.",
        "Troca combates fantásticos por investigação tensa em estradas e cidades europeias frias.",
        "Um antagonista sereno e educado assusta muito mais pelo discurso do que pela violência aberta.",
    ],
    ("Animes & Desenhos", "Monster Rancher"): [
        "Uma criança transportada para dentro de um disco encontra criaturas nascidas de mídias antigas.",
        "A jornada em grupo mistura humor leve com a busca por segredos de uma civilização perdida.",
        "Desperta saudade imediata de quem cresceu trocando CDs no console para descobrir surpresas.",
    ],
    ("Animes & Desenhos", "Assassination Classroom"): [
        "Uma turma desacreditada recebe um prazo letivo e um alvo sorridente que também é seu melhor professor.",
        "Por trás da premissa absurda, cada episódio fala sobre autoestima, paciência e vocação.",
        "O humor acelerado esconde uma despedida capaz de emocionar mesmo quem esperava apenas comédia.",
    ],
    ("Animes & Desenhos", "Vampire Hunter D Bloodlust"): [
        "Combina atmosfera gótica melancólica com ação estilizada em um futuro crepuscular.",
        "Um caçador solitário de poucas palavras cruza paisagens desertas em uma missão de resgate ambígua.",
        "A direção de arte detalhista e os tons sombrios transformam cada quadro em pintura.",
    ],
    ("Animes & Desenhos", "Mansão Foster para Amigos Imaginários"): [
        "Uma casa enorme acolhe invenções afetivas que cresceram junto das crianças e ficaram sem espaço.",
        "As confusões nascem da convivência diária entre personalidades excêntricas e regras da dona idosa.",
        "Brinca com nostalgia infantil usando cores planas e humor acelerado dos anos 2000.",
    ],
    ("Animes & Desenhos", "Hell's Paradise (Jigokuraku)"): [
        "Condenados em busca de perdão são enviados a uma ilha enganosamente bela e letal.",
        "Cada sobrevivente precisa lidar com a própria culpa enquanto enfrenta ameaças que desafiam a lógica.",
        "Mistura flora exuberante com tensão corporal e escolhas morais duras.",
    ],
    ("Animes & Desenhos", "Demon Slayer Trem Infinito"): [
        "Um arco inteiro concentrado em uma viagem noturna cheia de armadilhas ligadas ao sono.",
        "Um espadachim radiante assume o dever de proteger cada passageiro mesmo sabendo do risco.",
        "Bateu recordes de bilheteria ao combinar animação exuberante com um desfecho comovente.",
    ],
    ("Animes & Desenhos", "One Piece Filme Red"): [
        "Aproxima o universo pirata de um espetáculo musical grandioso cheio de reviravoltas familiares.",
        "Explora o perigo de trocar a realidade difícil por uma ilusão confortável criada pelo som.",
        "Alterna números de show arrebatadores com alianças raras entre facções rivais.",
    ],
    ("Animes & Desenhos", "Pokémon 2000 O Poder de Um"): [
        "Um colecionador obcecado perturba um delicado ciclo climático envolvendo três forças elementais.",
        "Uma melodia ancestral ecoando no oceano tenta restaurar a calma antes do colapso.",
        "Traz forte apelo nostálgico da virada do milênio para quem acompanhava a franquia nos cinemas.",
    ],
    ("Animes & Desenhos", "Pica Pau Clássico"): [
        "A figura travessa de risada marcante transforma vizinhos sérios e guardas em alvos de peças sem fim.",
        "Brinca com ritmo frenético, exageros físicos e lógica impossível típica dos curtas antigos.",
        "Virou companhia diária de gerações na programação vespertina da TV brasileira.",
    ],
    ("Animes & Desenhos", "Looney Tunes"): [
        "Curtas acelerados reúnem rivalidades hilárias entre caçadores atrapalhados e animais espertos.",
        "Combina trilha orquestrada precisa com tombos absurdos e humor atemporal.",
        "Desperta lembrança afetiva imediata de manhãs tranquilas diante da televisão.",
    ],

    # --- Marcas & Empresas (remover slogans literais e vazamentos diretos) ---
    ("Marcas & Empresas", "51 Cachaça de Pirassununga"): [
        "Destilado paulista presente em encontros informais, balcões tradicionais e receitas típicas.",
        "O rótulo claro e o número em destaque viraram ícone imediato da publicidade brasileira.",
        "Construiu identidade popular ligada a descontração e celebrações de fim de semana.",
    ],
    ("Marcas & Empresas", "BYD Carros Elétricos e Baterias"): [
        "Fabricante asiática que cresceu produzindo armazenamento portátil antes de dominar automóveis de recarga na tomada.",
        "Ganhou notoriedade rápida ao apostar em segurança térmica elevada nas células energéticas.",
        "A presença crescente em ruas urbanas desafia montadoras tradicionais em custo e autonomia.",
    ],
    ("Marcas & Empresas", "Danone Iogurtes Franceses"): [
        "Multinacional de laticínios com raízes ibéricas e sede parisiense forte nas geladeiras familiares.",
        "Associada há décadas ao público infantil por embalagens pequenas e campanhas inesquecíveis.",
        "Expande seu portfólio equilibrando sobremesas práticas e opções voltadas ao bem-estar.",
    ],
    ("Marcas & Empresas", "Garoto Chocolates de Vila Velha"): [
        "A famosa embalagem amarela sortida vira disputa amigável em aniversários e reuniões de família.",
        "Mantém vínculo afetivo forte com o Espírito Santo e com sabores nostálgicos brasileiros.",
        "Cada escolha dentro da caixa revela a preferência de quem abriu primeiro.",
    ],
    ("Marcas & Empresas", "Johnnie Walker Uísque Escocês"): [
        "Garrafa quadrada de rótulo inclinado fácil de reconhecer mesmo de longe na prateleira.",
        "Diferencia linhas por cores que simbolizam faixas variadas de maturação e ocasião.",
        "A silhueta em passo firme virou metáfora visual de progresso e constância.",
    ],
    ("Marcas & Empresas", "Havaianas"): [
        "Sandália de borracha brasileira que transita com naturalidade da feira popular à passarela internacional.",
        "Conquistou gerações pela durabilidade simples e pelo catálogo quase infinito de estampas.",
        "Em dias quentes, virou sinônimo imediato de conforto despretensioso e verão.",
    ],
    ("Marcas & Empresas", "Red Bull"): [
        "Lata estreita de cores frias que se associou a manobras radicais e campeonatos de alta velocidade.",
        "Mais do que bebida, construiu um ecossistema inteiro de eventos esportivos e mídia própria.",
        "Costuma aparecer em madrugadas de estudo, festivais longos e pistas de corrida.",
    ],
    ("Marcas & Empresas", "KitKat"): [
        "Combina cobertura doce e camadas crocantes pensadas para serem divididas ao meio com um estalo.",
        "Incentiva um intervalo rápido no meio do expediente como pequeno ritual de descanso.",
        "Em alguns países ganhou centenas de versões sazonais que viraram item de coleção.",
    ],
    ("Marcas & Empresas", "Anacapri Sapatilhas e Tênis Sem Salto"): [
        "Marca nacional que aposta em calçados práticos pensados para quem passa o dia em deslocamento.",
        "Troca o visual formal rígido por linhas leves, cores suaves e foco em praticidade urbana.",
        "Comunica uma proposta descomplicada voltada ao conforto no cotidiano.",
    ],
    ("Marcas & Empresas", "Threads Rede Social de Textos"): [
        "Plataforma de mensagens curtas criada para disputar conversas em tempo real dentro de um grande grupo digital.",
        "Aproveitou uma base já existente para atrair dezenas de milhões de cadastros em poucos dias.",
        "Busca equilibrar tom leve de comunidade com fluxo constante de comentários rápidos.",
    ],
    ("Marcas & Empresas", "AMD Placas de Vídeo Radeon"): [
        "Fabricante norte-americana de semicondutores famosa pela rivalidade histórica no mercado de hardware.",
        "Conquistou espaço expressivo entre jogadores e criadores ao oferecer bom desempenho em multitarefa.",
        "Sua disputa técnica contínua ajuda a acelerar inovação e preços mais competitivos.",
    ],

    # --- Países & Culturas (reescrever fragmentos curtos < 38 chars em frases completas) ---
    ("Países & Culturas", "Turcomenistão"): [
        "País às margens do mar Cáspio famoso por paisagens áridas e arquitetura monumental em mármore.",
        "Guarda uma cratera ardente no meio do deserto que atrai olhares curiosos há décadas.",
        "Mantém costumes antigos ligados a tapetes geométricos e cavalos elegantes de linhagem rara.",
    ],
    ("Países & Culturas", "Ilhas Marshall"): [
        "Nação insular da Micronésia formada por atóis baixos cercados por águas cristalinas.",
        "Preserva tradições antigas de navegação oceânica guiadas apenas por correntes e estrelas.",
        "Convive com o desafio constante de proteger sua costa delicada diante do nível do mar.",
    ],
    ("Países & Culturas", "Laos"): [
        "País interiorano do sudeste asiático marcado por montanhas verdes e atmosfera serena.",
        "Tem sua rotina moldada pelas águas longas de um grande rio que cruza vilarejos e templos.",
    ],
    ("Países & Culturas", "Uzbequistão"): [
        "Coração histórico de antigas caravanas comerciais, repleto de cúpulas azul-turquesa e azulejos.",
        "Reúne cidades oásis que preservaram arquitetura islâmica monumental ao longo de séculos.",
    ],
    ("Países & Culturas", "Quirguistão"): [
        "Nação montanhosa da Ásia Central famosa por vales alpinos e vida nômade em tendas tradicionais.",
        "Conserva práticas ancestrais de convivência com aves de rapina em planaltos frios.",
    ],
    ("Países & Culturas", "Tajiquistão"): [
        "Território de altitudes impressionantes conhecido por estradas cênicas e picos cobertos de neve.",
        "Tem herança cultural persa preservada em poemas, bordados e hospitalidade rural.",
    ],
    ("Países & Culturas", "Mianmar"): [
        "Antiga nação do sudeste asiático reconhecida por planícies silenciosas pontilhadas de templos dourados.",
        "A tradição budista influencia fortemente a rotina, o vestuário e as festividades locais.",
    ],
    ("Países & Culturas", "Timor-Leste"): [
        "Nação jovem e lusófona do sudeste asiático marcada por paisagens montanhosas e litoral preservado.",
        "Combina herança histórica compartilhada com línguas e costumes ancestrais próprios.",
    ],
    ("Países & Culturas", "Papua-Nova Guiné"): [
        "Grande território insular na Melanésia célebre por seu relevo acidentado e florestas densas.",
        "Abriga uma das maiores diversidades de idiomas e rituais comunitários de todo o planeta.",
    ],
    ("Países & Culturas", "Maldivas"): [
        "Arquipélago de altitude muito baixa composto por anéis de coral sobre o oceano Índico.",
        "Conhecido por bangalôs sobre lagoas turquesa e uma economia fortemente ligada ao mar.",
    ],
    ("Países & Culturas", "Sumatra"): [
        "Vasta ilha vulcânica famosa pelo aroma intenso de especiarias e cafés encorpados.",
        "Mistura florestas tropicais densas com fauna rara que sobrevive em reservas isoladas.",
    ],
    ("Países & Culturas", "Xangai"): [
        "Metrópole portuária dinâmica que mistura arranha-céus futuristas e construções históricas à beira do rio.",
        "Destaca-se como vitrine de moda, comércio intenso e gastronomia variada na costa oriental.",
    ],
    ("Países & Culturas", "Osaka"): [
        "Cidade portuária vibrante conhecida pelo bom humor dos moradores e pela comida de rua farta.",
        "Equilibra letreiros noturnos luminosos com a imponência de um castelo cercado por jardins.",
    ],
    ("Países & Culturas", "Arashiyama"): [
        "Recanto tranquilo cercado por bambus altos e travessias serenas de barco ao entardecer.",
        "No outono, as encostas mudam de cor e atraem visitantes em busca de silêncio e paisagem.",
    ],
    ("Países & Culturas", "Nara dos Cervos"): [
        "Antiga capital histórica famosa por templos monumentais de madeira em meio a grandes parques.",
        "Visitantes dividem o passeio com animais dóceis que circulam livremente perto dos portões.",
    ],
    ("Países & Culturas", "Deserto de Gobi"): [
        "Extensa região árida e ventosa marcada por amplitudes térmicas severas entre inverno e verão.",
        "Abriga dunas silenciosas, achados fósseis raros e animais resistentes de duas corcovas.",
    ],
    ("Países & Culturas", "Emirados Árabes"): [
        "Federação no deserto que combina souks tradicionais com engenharia vertiginosa de vidro e aço.",
        "Tornou-se vitrine de recordes arquitetônicos, luxo contemporâneo e conexões aéreas globais.",
    ],
    ("Países & Culturas", "Povo Zulu"): [
        "O maior grupo étnico da África do Sul, reconhecido por cantos vocais potentes e danças marcantes.",
        "Preserva tradições de liderança comunitária, artesanato colorido e forte orgulho ancestral.",
    ],

    # --- Música & Ritmos (reescrever 4 frases terminadas em ? + 3 giveaways) ---
    ("Música & Ritmos", "The Offspring"): [
        "Mistura guitarras aceleradas de punk californiano com refrões sarcásticos fáceis de cantar em coro.",
        "Fez sucesso nos anos noventa transformando humor ácido e ironia urbana em hinos de rádio.",
    ],
    ("Música & Ritmos", "Blink-182"): [
        "Trio californiano famoso pela bateria veloz, humor adolescente e refrões nostálgicos de fim de tarde.",
        "Seus clipes irreverentes viraram marca registrada da televisão musical na virada dos anos 2000.",
    ],
    ("Música & Ritmos", "Arctic Monkeys"): [
        "Banda britânica que trocou riffs nervosos de garagem por atmosferas noturnas hipnóticas e elegantes.",
        "Letras observadoras sobre a vida em clubes e estradas conquistaram públicos de várias gerações.",
    ],
    ("Música & Ritmos", "Justin Bieber"): [
        "Saiu de vídeos caseiros na adolescência para liderar paradas mundiais entre pop suave e eletrônica.",
        "Acompanhou a transição para a vida adulta renovando arranjos minimalistas e refrões diretos.",
    ],
    ("Música & Ritmos", "The Rolling Stones"): [
        "Veteranos britânicos que transformaram riffs sujos de blues em turnês gigantescas por décadas.",
        "A postura provocadora no palco e a química entre vocal e guitarra moldaram o rock clássico.",
    ],
    ("Música & Ritmos", "Black Sabbath"): [
        "Quarteto de cidade industrial que escureceu afinações e ritmos criando um novo subgênero inteiro.",
        "Atmosfera pesada e temas sombrios influenciaram gerações inteiras de guitarristas.",
    ],
    ("Música & Ritmos", "Aerosmith"): [
        "Banda norte-americana que alternou hard rock enérgico com baladas dramáticas cheias de alcance vocal.",
        "Ficou marcada pela energia teatral ao vivo e por uma parceria criativa longeva desde os anos setenta.",
    ],

    # --- Mitologia & Lendas (suavizar spoilers mais óbvios) ---
    ("Mitologia & Lendas", "Teseu no Labirinto"): [
        "Enfrentou corredores enganosos guiado por uma ajuda discreta que garantiu o caminho de volta.",
        "A proeza combinou coragem juvenil e estratégia paciente para libertar uma cidade de um tributo cruel.",
    ],
    ("Mitologia & Lendas", "Jasão e os Argonautas"): [
        "Reuniu uma tripulação célebre de heróis em uma longa travessia atrás de um troféu dourado.",
        "A expedição testou alianças, magia e resistência diante de mares cheios de armadilhas.",
    ],
    ("Mitologia & Lendas", "Belerofonte e a Quimera"): [
        "Contou com uma ajuda divina para domar uma montaria alada antes de encarar uma fera híbrida.",
        "Mais tarde, a ambição desmedida de subir além do permitido acabou custando sua queda.",
    ],
}

# ---------------------------------------------------------------------------
# 2) POOLS DE SUBSTITUIÇÃO PARA DIVERSIFICAÇÃO DE PALAVRAS-DICA GENÉRICAS
# ---------------------------------------------------------------------------
TARGET_OVERUSED: Set[str] = {
    "ritmo", "energia", "movimento", "silêncio", "força",
    "memória", "tradição", "estilo", "controle", "equilíbrio",
}

# Alvo máximo de repetições por tema para cada palavra em TARGET_OVERUSED
TARGET_CAP = 10
# Alvo máximo para qualquer outra palavra hiper-repetida no mesmo tema
OTHER_CAP = 20

SYNONYM_POOLS: Dict[Tuple[str, str], List[str]] = {
    # Filmes & Séries
    ("Filmes & Séries", "ficcao"): [
        "enigma", "órbita", "código", "abismo", "sinal", "pulso", "estação", "eco",
        "labirinto", "fissura", "horizonte", "neon", "poeira", "desvio", "marco",
        "cápsula", "visão", "miragem", "portal", "prisma", "vácuo", "bruma",
        "radar", "espectro", "fenda", "ciclo", "trama", "vigília", "túnel", "vórtice",
    ],
    ("Filmes & Séries", "animacoes"): [
        "magia", "traço", "faísca", "viagem", "ternura", "sorriso", "fábula", "ninho",
        "brilho", "asa", "cor", "encanto", "ponte", "acaso", "sonho", "desejo",
        "abrigo", "laço", "alegria", "bússola", "canção", "desenho", "poema", "aura",
    ],
    ("Filmes & Séries", "drama"): [
        "culpa", "pausa", "olhar", "adeus", "ferida", "espera", "escolha", "peso",
        "segredo", "carta", "espelho", "remorso", "orgulho", "fronteira", "luto", "eco",
        "cicatriz", "suspiro", "ausência", "abrigo", "ruído", "veredito", "sombra", "maré",
    ],
    ("Filmes & Séries", "comedia"): [
        "ironia", "trapalhada", "gafe", "improviso", "sátira", "malícia", "risada", "pressa",
        "disfarce", "troca", "exagero", "farsa", "dupla", "deslize", "caos", "acaso",
        "carisma", "ginga", "esquete", "charme", "piada", "susto", "zoeira", "verve",
    ],
    # Animes & Desenhos
    ("Animes & Desenhos", "shonen"): [
        "duelo", "superação", "chama", "pacto", "vontade", "treino", "marca", "lampejo",
        "brilho", "rival", "laço", "golpe", "limite", "ímpeto", "fagulha", "cume",
        "escudo", "brasa", "torneio", "juramento", "trunfo", "impacto", "fôlego", "selo",
    ],
    ("Animes & Desenhos", "classicos"): [
        "relíquia", "épico", "legado", "vinheta", "tarde", "lenda", "viagem", "brisa",
        "saudade", "fita", "heroísmo", "canção", "marco", "quintal", "infância", "saga",
        "eco", "mito", "coro", "capa", "trilha", "símbolo", "horizonte", "reino",
    ],
    ("Animes & Desenhos", "nostalgia"): [
        "quintal", "recreio", "sofá", "saudade", "aparelho", "tarde", "desenho", "risada",
        "manhã", "brincadeira", "canção", "vinheta", "caderno", "figurinha", "amizade", "festa",
        "bagunça", "fita", "lanchinho", "infância", "abraço", "eco", "lembrança", "sol",
    ],
    ("Animes & Desenhos", "modernos"): [
        "tensão", "contraste", "enigma", "estilo", "estética", "ruptura", "vínculo", "choque",
        "espetáculo", "vazio", "som", "pulso", "sombra", "neon", "suspense", "clímax",
        "drama", "ritual", "aura", "visão", "miragem", "dilema", "código", "abismo",
    ],
    # Esportes
    ("Esportes", "coletivos"): [
        "tática", "sintonia", "cobertura", "arrancada", "fôlego", "virada", "lance",
        "marcação", "esquema", "capitão", "alinhamento", "ataque", "garra", "jogada",
        "união", "esforço", "leitura", "agilidade", "pressão", "defesa", "impulso", "garra",
        "arena", "torcida", "veste", "parceria", "coordenação", "estímulo",
    ],
    ("Esportes", "lutas"): [
        "guarda", "tatame", "esquiva", "postura", "finta", "respeito", "alavanca",
        "paciência", "cálculo", "impacto", "firmeza", "tática", "instinto", "recuo",
        "giro", "base", "pegada", "golpe", "cautela", "rigor", "respiro", "preparo",
        "atenção", "domínio", "fôlego", "duelo",
    ],
    ("Esportes", "radicais"): [
        "vertigem", "impulso", "brisa", "salto", "inclinação", "gravidade", "corrente",
        "altura", "ousadia", "giro", "pouso", "trilha", "deslize", "eixo", "curva",
        "adrenalina", "vento", "horizonte", "acrobacia", "fôlego", "risco", "leveza",
        "desafio", "manobra", "embalo", "liberdade",
    ],
    ("Esportes", "precisao"): [
        "mira", "eixo", "calma", "detalhe", "respiro", "paciência", "cadência", "rigor",
        "alinhamento", "pulso", "alvo", "traçado", "concentração", "gesto", "ângulo",
        "milímetro", "sutileza", "frieza", "exatidão", "prumo", "leitura", "toque", "sopro",
        "firmeza", "estabilidade", "clareza",
    ],
    # Mitologia & Lendas
    ("Mitologia & Lendas", "grega_romana"): [
        "oráculo", "mármore", "laurel", "tributo", "altar", "destino", "maré", "esfinge",
        "fado", "colina", "tocha", "escudo", "ouro", "olimpo", "lira", "braseiro",
        "juramento", "fronteira", "profecia", "trovão", "pacto", "cetro", "aura", "glória",
    ],
    ("Mitologia & Lendas", "nordica"): [
        "geada", "runa", "fiorde", "bruma", "corvo", "salão", "escudo", "inverno",
        "trovão", "ferro", "neve", "cinza", "pinheiro", "destino", "crepúsculo", "brasa",
        "canto", "barco", "norte", "tempestade", "pedra", "eco", "honra", "névoa",
    ],
    ("Mitologia & Lendas", "folclore_br"): [
        "mata", "noite", "igarapé", "sertão", "fogueira", "encruzilhada", "assobio", "sussurro",
        "neblina", "riacho", "pegada", "folhagem", "canto", "assombro", "lenda", "brisa",
        "sombra", "alvorada", "serra", "fumaça", "enigma", "mistério", "raiz", "mata",
    ],
    ("Mitologia & Lendas", "egipcia_oriental"): [
        "papiro", "neblina", "lótus", "areia", "balança", "jade", "templo", "brisa",
        "incenso", "eclipse", "duna", "selo", "aurora", "espírito", "portal", "harmonia",
        "montanha", "monólito", "ritual", "astro", "ouro", "silhueta", "vigília", "enigma",
    ],
    # Música & Ritmos
    ("Música & Ritmos", "rock_metal"): [
        "amplificador", "riff", "palheta", "distorção", "bateria", "volume", "couro", "garagem",
        "peso", "fúria", "plateia", "palco", "corda", "rugido", "pedal", "atitude",
        "estádio", "revolta", "estalo", "eletricidade", "grave", "fogo", "acorde", "eco",
    ],
    ("Música & Ritmos", "pop_funk"): [
        "pista", "batida", "holofote", "coreografia", "brilho", "refrão", "grave", "festa",
        "balanço", "ginga", "dança", "som", "microfone", "suingue", "verão", "multidão",
        "flash", "baile", "vibração", "pulso", "contágio", "embalo", "alegria", "coro",
    ],
    ("Música & Ritmos", "sertanejo_pagode"): [
        "roda", "varanda", "brinde", "viola", "modão", "estrada", "churrasco", "saudade",
        "coro", "boemia", "calçada", "alegria", "encontro", "canto", "abraço", "resenha",
        "noite", "violão", "compasso", "harmonia", "acorde", "festa", "mesa", "emoção",
    ],
    ("Música & Ritmos", "rap_trap_mpb"): [
        "cadência", "poesia", "esquina", "verso", "crônica", "batida", "calçada", "violão",
        "sussurro", "protesto", "grave", "lábia", "poeta", "canção", "beco", "discurso",
        "ponte", "madrugada", "suingue", "voz", "sotaque", "ecos", "rima", "compasso",
    ],
    # Marcas & Empresas
    ("Marcas & Empresas", "tecnologia_redes"): [
        "nuvem", "clique", "tela", "algoritmo", "interface", "chip", "sinal", "conexão",
        "fluxo", "atalho", "rede", "ícone", "inovação", "código", "pixel", "vitrine",
        "sistema", "dados", "sensor", "futuro", "busca", "janela", "faísca", "escala",
    ],
    ("Marcas & Empresas", "alimentacao_bebidas"): [
        "aroma", "mesa", "embalagem", "sabor", "refresco", "despensa", "lanche", "brinde",
        "balcão", "receita", "gelo", "crocância", "textura", "garrafa", "doçura", "prateleira",
        "apetite", "encontro", "espuma", "conforto", "tradição", "consumo", "escolha", "rotina",
    ],
    ("Marcas & Empresas", "moda_esporte"): [
        "corte", "tecido", "vitrine", "passarela", "costura", "solado", "tendência", "caimento",
        "paleta", "charme", "etiqueta", "logotipo", "desejo", "conforto", "silhueta", "trama",
        "malha", "elegância", "performance", "coleção", "detalhe", "identidade", "alcance", "status",
    ],
    ("Marcas & Empresas", "automoveis_varejo"): [
        "motor", "estrada", "volante", "vitrine", "prateleira", "entrega", "desempenho", "potência",
        "design", "confiança", "garagem", "asfalto", "escala", "painel", "velocidade", "economia",
        "luxo", "viagem", "curva", "oficina", "conforto", "qualidade", "alcance", "mercado",
    ],
    # Países & Culturas
    ("Países & Culturas", "americas"): [
        "cordilheira", "litoral", "calor", "sotaque", "praça", "mestiçagem", "dança", "mercado",
        "folia", "planície", "sertão", "neve", "cânion", "selva", "hospitalidade", "aroma",
        "fronteira", "baía", "horizonte", "clima", "raiz", "porto", "vulcão", "cores",
    ],
    ("Países & Culturas", "europa"): [
        "catedral", "café", "paralelepípedo", "ponte", "estação", "museu", "castelo", "outono",
        "praça", "charme", "vinhedo", "torre", "neblina", "bonde", "bulevar", "mármore",
        "biblioteca", "arquitetura", "lago", "fiorde", "muralha", "sinfonia", "vila", "arte",
    ],
    ("Países & Culturas", "asia_oceania"): [
        "arquipélago", "brisa", "névoa", "horizonte", "maré", "jardim", "montanha", "porto",
        "natureza", "calma", "aurora", "costa", "clima", "paisagem", "cultura", "cores",
        "serenidade", "hospitalidade", "vento", "sopro", "encanto", "aroma", "caminho", "trilha",
    ],
    ("Países & Culturas", "africa_oriente"): [
        "duna", "oásis", "mercado", "especiaria", "savana", "incenso", "mosaico", "areia",
        "tapete", "miragem", "horizonte", "hospitalidade", "tenda", "palmeira", "caravana",
        "baobá", "sopro", "cores", "deserto", "calor", "ouro", "terracota", "brisa", "origem",
    ],
}

# Fallback genérico para subcategorias não mapeadas (inclui Personagens Bíblicos)
DEFAULT_POOL: List[str] = [
    "jornada", "escolha", "aliança", "coragem", "paciência", "cuidado", "encontro",
    "espera", "testemunho", "caminhada", "refúgio", "sabedoria", "humildade", "vínculo",
    "pausa", "clareza", "abrigo", "firmeza", "lembrança", "maré", "prumo", "farol",
]


def norm(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", str(s))
        if unicodedata.category(c) != "Mn"
    ).lower()


def name_tokens(name: str, strict: bool = True) -> List[str]:
    toks = re.findall(r"[a-z0-9]+", norm(name))
    if strict:
        return [t for t in toks if len(t) >= 4]
    return [t for t in toks if len(t) >= 4 and t not in STOPWORDS]


def text_tokens(text: str) -> Set[str]:
    return set(re.findall(r"[a-z0-9]+", norm(text)))


def is_clean_single_word(word: str) -> bool:
    return bool(re.match(r"^[A-Za-zÀ-ÿ]{3,}$", str(word).strip()))


def word_leaks_name(word: str, ntoks: List[str]) -> str | None:
    wn = norm(word).strip()
    for nt in ntoks:
        if nt in STOPWORDS:
            continue
        if wn == nt:
            return nt
        if len(nt) >= 5 and len(wn) >= 5 and (nt in wn or wn in nt):
            return nt
    return None


def phrase_leaks_name(phrase: str, ntoks: List[str]) -> str | None:
    ptoks = text_tokens(phrase)
    for nt in ntoks:
        if nt in STOPWORDS:
            continue
        if nt in ptoks:
            return nt
    return None


def has_raw_hyphen_slug(phrase: str) -> bool:
    if TEMPLATE_MARKER in phrase and re.search(r"[a-zà-ÿ]{2,}-[a-zà-ÿ]{2,}", phrase.lower()):
        return True
    for match in re.findall(r"[A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ]+){2,}", phrase):
        if match.lower() not in VALID_PT_COMPOUNDS_MULTI:
            return True
    return False


def polish_phrase_format(p: str) -> str:
    """Padroniza espaços, capitalização inicial e pontuação final (. ou !)."""
    s = re.sub(r"\s+", " ", str(p)).strip()
    # Remover espaço antes de pontuação
    s = re.sub(r"\s+([.,!?;:])", r"\1", s)
    # Remover pontos duplicados indesejados (preservando reticências? preferimos ponto simples)
    s = re.sub(r"\.{2,}", ".", s)
    # Capitalizar primeira letra se for minúscula
    if s and s[0].islower():
        s = s[0].upper() + s[1:]
    # Corrigir fim com ?. ou ? ou sem pontuação
    if s.endswith("?.") or s.endswith("?"):
        s = s.rstrip("?.") + "."
    elif not s.endswith((".", "!")):
        # Remover vírgula/ponto-e-vírgula/dois-pontos solto antes de colocar ponto
        s = s.rstrip(",;:") + "."
    return s


def load_db() -> dict:
    raw = DATA_PATH.read_text(encoding="utf-8")
    s = raw.index(START_MARKER) + len(START_MARKER)
    e = raw.index(END_MARKER, s)
    return json.loads(raw[s:e])


def main() -> None:
    db = load_db()

    # Estatísticas ANTES
    before_stats = {
        "target_words": Counter(),
        "no_end_punct": 0,
        "lc_start": 0,
        "short_lt30": 0,
        "dbl_space": 0,
        "total_items": 0,
        "total_phrases": 0,
    }
    for tname in MY_THEMES:
        items = db[tname]["items"]
        before_stats["total_items"] += len(items)
        for it in items:
            for w in it["words"]:
                if w.lower() in TARGET_OVERUSED:
                    before_stats["target_words"][w.lower()] += 1
            for p in it["phrases"]:
                before_stats["total_phrases"] += 1
                ps = p.strip()
                if not ps.endswith((".", "!")):
                    before_stats["no_end_punct"] += 1
                if ps and ps[0].islower():
                    before_stats["lc_start"] += 1
                if len(ps) < 30:
                    before_stats["short_lt30"] += 1
                if "  " in p:
                    before_stats["dbl_space"] += 1

    # Cópia de trabalho para os 8 temas
    working: Dict[str, Dict[str, dict]] = {}
    for tname in MY_THEMES:
        working[tname] = {}
        for it in db[tname]["items"]:
            working[tname][it["name"]] = {
                "sub": it.get("sub", ""),
                "orig_words": list(it["words"]),
                "orig_phrases": list(it["phrases"]),
                "words": list(it["words"]),
                "phrases": list(it["phrases"]),
            }

    # Passo A + B: Curated phrase overrides + pontuação/capitalização/espaços
    curated_count = 0
    for tname in MY_THEMES:
        for nm, rec in working[tname].items():
            key = (tname, nm)
            if key in CURATED_PHRASES:
                new_ps = [polish_phrase_format(p) for p in CURATED_PHRASES[key]]
                curated_count += 1
            else:
                new_ps = [polish_phrase_format(p) for p in rec["phrases"]]

            # Deduplicar preservando ordem
            seen_p: Set[str] = set()
            dedup_ps: List[str] = []
            for p in new_ps:
                pn = norm(p)
                if pn not in seen_p:
                    seen_p.add(pn)
                    dedup_ps.append(p)

            # Garantir >= 2 frases sem inventar filler
            if len(dedup_ps) >= 2:
                rec["phrases"] = dedup_ps

    # Passo C: Diversificar palavras-dica genéricas repetidas demais em cada tema
    word_replacements = 0
    for tname in MY_THEMES:
        items_dict = working[tname]
        w_counts: Counter = Counter()
        for rec in items_dict.values():
            for w in rec["words"]:
                w_counts[norm(w)] += 1

        # Primeiro passamos nos TARGET_OVERUSED (limite <= TARGET_CAP por tema)
        # Depois em qualquer outra palavra com > OTHER_CAP no tema
        over_targets = {norm(w): TARGET_CAP for w in TARGET_OVERUSED}
        for wn, cnt in w_counts.most_common():
            if wn not in over_targets and cnt > OTHER_CAP:
                over_targets[wn] = OTHER_CAP

        pool_cursors: Dict[str, int] = {}

        # Manter registro de quantas vezes cada palavra já foi "mantida" no tema
        kept: Counter = Counter()
        for nm, rec in items_dict.items():
            sub = rec["sub"]
            pool = SYNONYM_POOLS.get((tname, sub), DEFAULT_POOL)
            ntoks = name_tokens(nm, strict=False)
            new_words: List[str] = []
            used_in_item: Set[str] = set(norm(x) for x in rec["words"])

            for w in rec["words"]:
                wn = norm(w)
                limit = over_targets.get(wn)
                if limit is not None and kept[wn] >= limit:
                    # Procurar substituto limpo no pool que não esteja acima do limite
                    cursor_key = f"{tname}::{sub}"
                    start = pool_cursors.get(cursor_key, 0)
                    chosen = None
                    # Tenta pool específico primeiro, depois DEFAULT_POOL
                    for candidate_pool in (pool, DEFAULT_POOL):
                        plen = len(candidate_pool)
                        for offset in range(plen):
                            cand = candidate_pool[(start + offset) % plen]
                            cn = norm(cand)
                            if cn in used_in_item:
                                continue
                            if cn in over_targets:
                                continue
                            if w_counts[cn] >= OTHER_CAP:
                                continue
                            if not is_clean_single_word(cand):
                                continue
                            if word_leaks_name(cand, ntoks) is not None:
                                continue
                            # Também garante checagem estrita de igualdade com qualquer token len>=4
                            if cn in set(name_tokens(nm, strict=True)):
                                continue
                            chosen = cand
                            pool_cursors[cursor_key] = (start + offset + 1) % plen
                            break
                        if chosen:
                            break
                    if chosen:
                        used_in_item.discard(wn)
                        used_in_item.add(norm(chosen))
                        w_counts[wn] -= 1
                        w_counts[norm(chosen)] += 1
                        new_words.append(chosen)
                        word_replacements += 1
                        continue

                kept[wn] += 1
                new_words.append(w)

            # Garantir unicidade
            seen_w: Set[str] = set()
            final_ws: List[str] = []
            for w in new_words:
                wn = norm(w)
                if wn not in seen_w:
                    seen_w.add(wn)
                    final_ws.append(w)
            rec["words"] = final_ws

    # Montar patch APENAS com itens modificados + validação estrita
    patch: Dict[str, Dict[str, dict]] = {}
    errors: List[str] = []
    after_stats = {
        "target_words": Counter(),
        "no_end_punct": 0,
        "lc_start": 0,
        "short_lt30": 0,
        "dbl_space": 0,
    }
    examples_before_after: List[Tuple[str, str, str, str]] = []
    per_theme_modified: Dict[str, int] = {}

    for tname in MY_THEMES:
        t_patch: Dict[str, dict] = {}
        for nm, rec in working[tname].items():
            ntoks_audit = name_tokens(nm, strict=False)
            words_changed = rec["words"] != rec["orig_words"]
            phrases_changed = rec["phrases"] != rec["orig_phrases"]

            for w in rec["words"]:
                if norm(w) in {norm(x) for x in TARGET_OVERUSED}:
                    after_stats["target_words"][w.lower()] += 1
            for p in rec["phrases"]:
                ps = p.strip()
                if not ps.endswith((".", "!")):
                    after_stats["no_end_punct"] += 1
                if ps and ps[0].islower():
                    after_stats["lc_start"] += 1
                if len(ps) < 30:
                    after_stats["short_lt30"] += 1
                if "  " in p:
                    after_stats["dbl_space"] += 1

            if not words_changed and not phrases_changed:
                continue

            entry: dict = {}
            if words_changed:
                entry["words"] = rec["words"]
            if phrases_changed:
                entry["phrases"] = rec["phrases"]

            # Validação estrita do item no patch
            ws_check = entry.get("words", rec["words"])
            ps_check = entry.get("phrases", rec["phrases"])
            if len(set(norm(w) for w in ws_check)) < 3:
                errors.append(f"[{tname}] {nm}: < 3 unique words: {ws_check}")
            if len(ps_check) < 2:
                errors.append(f"[{tname}] {nm}: < 2 phrases")
            for w in ws_check:
                if not is_clean_single_word(w):
                    errors.append(f"[{tname}] {nm}: invalid word {w!r}")
                leak = word_leaks_name(w, ntoks_audit)
                if leak:
                    errors.append(f"[{tname}] {nm}: WORD LEAK {w!r} -> {leak!r}")
            for p in ps_check:
                if TEMPLATE_MARKER in p:
                    errors.append(f"[{tname}] {nm}: TEMPLATE MARKER in {p!r}")
                if p in GENERIC_FILLERS:
                    errors.append(f"[{tname}] {nm}: GENERIC FILLER in {p!r}")
                if has_raw_hyphen_slug(p):
                    errors.append(f"[{tname}] {nm}: RAW HYPHEN SLUG in {p!r}")
                leak = phrase_leaks_name(p, ntoks_audit)
                if leak:
                    errors.append(f"[{tname}] {nm}: PHRASE LEAK {leak!r} in {p!r}")
                if not p.strip().endswith((".", "!")):
                    errors.append(f"[{tname}] {nm}: missing end punct in {p!r}")
                if "  " in p:
                    errors.append(f"[{tname}] {nm}: double space in {p!r}")
                if len(p.strip()) < 30:
                    errors.append(f"[{tname}] {nm}: phrase < 30 chars ({len(p)}) in {p!r}")

            t_patch[nm] = entry

            # Guardar alguns exemplos icônicos
            if (tname, nm) in {
                ("Personagens Bíblicos", "Ezequiel"),
                ("Personagens Bíblicos", "José de Nazaré"),
                ("Personagens Bíblicos", "Judas Iscariotes"),
                ("Filmes & Séries", "Duna Parte Dois"),
                ("Animes & Desenhos", "The End of Evangelion"),
                ("Marcas & Empresas", "51 Cachaça de Pirassununga"),
                ("Países & Culturas", "Turcomenistão"),
                ("Música & Ritmos", "The Offspring"),
            }:
                examples_before_after.append((
                    tname,
                    nm,
                    rec["orig_phrases"][0],
                    rec["phrases"][0],
                ))

        if t_patch:
            patch[tname] = t_patch
        per_theme_modified[tname] = len(t_patch)

    if errors:
        print(f"ERROS DE VALIDAÇÃO ({len(errors)}):")
        for err in errors[:30]:
            print("  -", err)
        raise SystemExit(1)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(patch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    total_modified = sum(per_theme_modified.values())
    print("=== POLISH HINTS CULTURA: CONCLUÍDO ===")
    print(f"Arquivo gerado: {OUT_PATH}")
    print(f"Total itens nos 8 temas : {before_stats['total_items']}")
    print(f"Total itens modificados : {total_modified}")
    print(f"Curated overrides       : {curated_count}")
    print(f"Substituições de words  : {word_replacements}")
    print("\nModificados por tema:")
    for tname in MY_THEMES:
        print(f"  - {tname}: {per_theme_modified[tname]}")

    print("\n=== MÉTRICAS ANTES -> DEPOIS ===")
    print(f"  Sem ponto final (. ou !) : {before_stats['no_end_punct']} -> {after_stats['no_end_punct']}")
    print(f"  Início minúsculo         : {before_stats['lc_start']} -> {after_stats['lc_start']}")
    print(f"  Frases < 30 chars        : {before_stats['short_lt30']} -> {after_stats['short_lt30']}")
    print(f"  Espaços duplos           : {before_stats['dbl_space']} -> {after_stats['dbl_space']}")
    print(f"  Soma das 10 words-alvo   : {sum(before_stats['target_words'].values())} -> {sum(after_stats['target_words'].values())}")
    print("  Detalhe das 10 words-alvo:")
    for tw in sorted(TARGET_OVERUSED):
        print(f"    {tw:12s}: {before_stats['target_words'][tw]:3d} -> {after_stats['target_words'][tw]:3d}")

    print("\n=== EXEMPLOS ANTES -> DEPOIS ===")
    for tname, nm, bef, aft in examples_before_after:
        print(f"  [{tname}] {nm}")
        print(f"    ANTES : {bef}")
        print(f"    DEPOIS: {aft}")


if __name__ == "__main__":
    main()
