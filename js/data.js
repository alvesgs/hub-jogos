/**
 * HUB DE JOGOS - MANIFEST LEVE + CARREGADOR ASSÍNCRONO DE TEMAS (v12)
 * Os itens de cada tema vivem em ./data/themes/<slug>.json e os modos
 * Duplas/Perguntas em ./data/modes.json (pré-aquecidos em idle e cacheados pela PWA).
 */

const THEME_DATABASE = {
  "Super-herói": {
    "icon": "🦸",
    "color": "var(--b)",
    "slug": "super-heroi",
    "subcategories": {
      "marvel_herois": {
        "label": "Heróis Marvel",
        "icon": "🔴",
        "desc": "Vingadores, X-Men, Aranha, Quarteto Fantástico e defensores"
      },
      "marvel_viloes": {
        "label": "Vilões Marvel",
        "icon": "🦹",
        "desc": "Thanos, Loki, Duende Verde, Dr. Destino, Magneto, Venom, Ultron..."
      },
      "dc_herois": {
        "label": "Heróis DC Comics",
        "icon": "🔵",
        "desc": "Batman, Superman, Mulher-Maravilha, Flash, Asa Noturna, Titãs..."
      },
      "dc_viloes": {
        "label": "Vilões DC Comics",
        "icon": "🃏",
        "desc": "Coringa, Darkseid, Charada, Bane, Lex Luthor, Arlequina, Flash Reverso..."
      },
      "anime_herois": {
        "label": "Heróis de Anime / Shonen",
        "icon": "🟢",
        "desc": "Goku, Naruto, Luffy, Ichigo, Saitama, Gojo, Gon, Tanjiro, Deku..."
      },
      "anime_viloes": {
        "label": "Vilões de Anime / Shonen",
        "icon": "💀",
        "desc": "Madara, Aizen, Freeza, Sukuna, Muzan, Pain, Dio Brando, Meruem..."
      },
      "anti_herois": {
        "label": "Anti-Heróis & Vigilantes",
        "icon": "⚔️",
        "desc": "Deadpool, Justiceiro, Wolverine, Pacificador, Spawn, Capuz Vermelho..."
      },
      "the_boys_invincible": {
        "label": "The Boys & Invencível",
        "icon": "🩸",
        "desc": "Capitão Pátria, Billy Bruto, Omni-Man, Invencível, Trem-Bala, Black Noir..."
      },
      "classicos_tv": {
        "label": "Heróis da TV & Clássicos",
        "icon": "📺",
        "desc": "Chapolin Colorado, Ben 10, Tartarugas Ninja, He-Man, Meninas Superpoderosas..."
      },
      "viloes_pop": {
        "label": "Grandes Vilões da Ficção",
        "icon": "👑",
        "desc": "Darth Vader, Lord Voldemort, Sauron, Shredder, Esqueleto, Megatron..."
      }
    },
    "itemCount": 642,
    "subCounts": {
      "marvel_herois": 106,
      "anti_herois": 44,
      "marvel_viloes": 76,
      "dc_herois": 93,
      "dc_viloes": 53,
      "anime_herois": 69,
      "anime_viloes": 59,
      "classicos_tv": 48,
      "viloes_pop": 44,
      "the_boys_invincible": 50
    },
    "_loaded": false,
    "items": []
  },
  "Famosos": {
    "icon": "⭐",
    "color": "var(--y)",
    "slug": "famosos",
    "subcategories": {
      "brasileiros": {
        "label": "Brasileiros",
        "icon": "🇧🇷",
        "desc": "Apresentadores, atores e ícones da cultura nacional"
      },
      "internacionais": {
        "label": "Internacionais",
        "icon": "🌍",
        "desc": "Astros de Hollywood e popstars mundiais"
      },
      "atletas": {
        "label": "Atletas & Esportistas",
        "icon": "⚽",
        "desc": "Lendas do futebol, lutas e automobilismo"
      },
      "internet": {
        "label": "Criadores & Internet",
        "icon": "💻",
        "desc": "YouTubers, streamers, influencers e podcasters"
      }
    },
    "itemCount": 421,
    "subCounts": {
      "brasileiros": 153,
      "internacionais": 122,
      "atletas": 87,
      "internet": 59
    },
    "_loaded": false,
    "items": []
  },
  "Comida": {
    "icon": "🍕",
    "color": "var(--o)",
    "slug": "comida",
    "subcategories": {
      "lanches": {
        "label": "Lanches & Fast Food",
        "icon": "🍔",
        "desc": "Pizzas, hambúrgueres, salgados e comidas rápidas"
      },
      "brasileira": {
        "label": "Comida Brasileira",
        "icon": "🇧🇷",
        "desc": "Feijoada, baião de dois, acarajé e clássicos do Brasil"
      },
      "mundo": {
        "label": "Cozinha do Mundo",
        "icon": "🍝",
        "desc": "Sushi, massas, tacos, risotos e pratos globais"
      },
      "doces": {
        "label": "Doces & Sobremesas",
        "icon": "🍰",
        "desc": "Brigadeiro, pudim, açaí, bolos e sorvetes"
      }
    },
    "itemCount": 428,
    "subCounts": {
      "lanches": 133,
      "brasileira": 102,
      "mundo": 95,
      "doces": 98
    },
    "_loaded": false,
    "items": []
  },
  "Objeto": {
    "icon": "🔧",
    "color": "var(--g)",
    "slug": "objeto",
    "subcategories": {
      "casa": {
        "label": "Casa & Quarto",
        "icon": "🏠",
        "desc": "Móveis, cama, banho e utilidades domésticas"
      },
      "tecnologia": {
        "label": "Tecnologia & Telas",
        "icon": "📱",
        "desc": "Eletrônicos, computadores, celulares e periféricos"
      },
      "ferramentas": {
        "label": "Ferramentas & Reparos",
        "icon": "🔨",
        "desc": "Equipamentos manuais e instrumentos de corte"
      },
      "pessoal": {
        "label": "Uso Pessoal & Bolsos",
        "icon": "🎒",
        "desc": "Acessórios, roupas, higiene e transporte diário"
      }
    },
    "itemCount": 427,
    "subCounts": {
      "casa": 144,
      "tecnologia": 108,
      "ferramentas": 81,
      "pessoal": 94
    },
    "_loaded": false,
    "items": []
  },
  "Lugar": {
    "icon": "📍",
    "color": "var(--p)",
    "slug": "lugar",
    "subcategories": {
      "natureza": {
        "label": "Natureza & Ar Livre",
        "icon": "🏖️",
        "desc": "Praias, montanhas, florestas e cachoeiras"
      },
      "cidade": {
        "label": "Cidade & Rotina",
        "icon": "🏙️",
        "desc": "Escolas, hospitais, shoppings e padarias"
      },
      "turismo": {
        "label": "Mundo & Monumentos",
        "icon": "🗺️",
        "desc": "Torre Eiffel, Coliseu, Disney e pontos turísticos"
      },
      "misterio": {
        "label": "Fantasiosos & Extremos",
        "icon": "🌌",
        "desc": "Espaço, cavernas, vulcões e fortalezas antigas"
      }
    },
    "itemCount": 408,
    "subCounts": {
      "natureza": 132,
      "cidade": 121,
      "turismo": 87,
      "misterio": 68
    },
    "_loaded": false,
    "items": []
  },
  "Animal": {
    "icon": "🐾",
    "color": "var(--l)",
    "slug": "animal",
    "subcategories": {
      "selvagens": {
        "label": "Selvagens & Gigantes",
        "icon": "🦁",
        "desc": "Leões, elefantes, ursos, lobos e grandes predadores"
      },
      "domesticos": {
        "label": "Domésticos & Fazenda",
        "icon": "🐶",
        "desc": "Cachorros, gatos, cavalos, vacas e animais rurais"
      },
      "aves": {
        "label": "Aves & Penas",
        "icon": "🦅",
        "desc": "Águias, corujas, pinguins, flamingos e tucanos"
      },
      "aquaticos": {
        "label": "Mares, Répteis & Insetos",
        "icon": "🦈",
        "desc": "Tubarões, polvos, cobras, sapos e aracnídeos"
      }
    },
    "itemCount": 355,
    "subCounts": {
      "selvagens": 107,
      "domesticos": 79,
      "aves": 86,
      "aquaticos": 83
    },
    "_loaded": false,
    "items": []
  },
  "Profissão": {
    "icon": "💼",
    "color": "var(--v)",
    "slug": "profissao",
    "subcategories": {
      "saude": {
        "label": "Saúde & Cuidados",
        "icon": "🩺",
        "desc": "Médicos, enfermeiros, dentistas, psicólogos e terapeutas"
      },
      "ciencias": {
        "label": "Educação & Ciência",
        "icon": "🎓",
        "desc": "Professores, cientistas, astrônomos, arqueólogos e biólogos"
      },
      "artes": {
        "label": "Artes & Espetáculos",
        "icon": "🎨",
        "desc": "Atores, cantores, pintores, mágicos, dubladores e músicos"
      },
      "servicos": {
        "label": "Serviços & Operações",
        "icon": "🛠️",
        "desc": "Bombeiros, policiais, pilotos, cozinheiros e técnicos"
      }
    },
    "itemCount": 400,
    "subCounts": {
      "saude": 85,
      "ciencias": 101,
      "artes": 100,
      "servicos": 114
    },
    "_loaded": false,
    "items": []
  },
  "Jogos & Games": {
    "icon": "🎮",
    "color": "#FF69B4",
    "slug": "jogos-games",
    "subcategories": {
      "rpg": {
        "label": "Aventura, Ação & RPG",
        "icon": "⚔️",
        "desc": "God of War, Zelda, GTA, The Witcher e grandes histórias"
      },
      "tiro": {
        "label": "Tiro & Competitivos",
        "icon": "🎯",
        "desc": "Counter-Strike, Valorant, Free Fire, Fortnite e disputas online"
      },
      "retro": {
        "label": "Casuais, Retrô & Família",
        "icon": "🕹️",
        "desc": "Mario, Sonic, Minecraft, Tetris, Pac-Man e clássicos"
      },
      "esporteluta": {
        "label": "Esportes & Luta",
        "icon": "🥊",
        "desc": "FIFA, Mortal Kombat, Street Fighter e disputas de arena"
      }
    },
    "itemCount": 400,
    "subCounts": {
      "rpg": 131,
      "tiro": 104,
      "retro": 98,
      "esporteluta": 67
    },
    "_loaded": false,
    "items": []
  },
  "Filmes & Séries": {
    "icon": "🎬",
    "color": "#FF6B6B",
    "slug": "filmes-series",
    "subcategories": {
      "ficcao": {
        "label": "Ficção & Fantasia",
        "icon": "🧙",
        "desc": "Harry Potter, Star Wars, Senhor dos Anéis e Matrix"
      },
      "animacoes": {
        "label": "Animações & Família",
        "icon": "🍿",
        "desc": "Toy Story, Shrek, Rei Leão e clássicos animados"
      },
      "drama": {
        "label": "Ação & Drama",
        "icon": "🎭",
        "desc": "Breaking Bad, Peaky Blinders, Coringa, Titanic e suspense"
      },
      "comedia": {
        "label": "Comédia & Clássicos",
        "icon": "😂",
        "desc": "Chaves, Friends, The Office e Todo Mundo Odeia o Chris"
      }
    },
    "itemCount": 387,
    "subCounts": {
      "ficcao": 104,
      "animacoes": 82,
      "drama": 127,
      "comedia": 74
    },
    "_loaded": false,
    "items": []
  },
  "Animes & Desenhos": {
    "icon": "📺",
    "color": "#4ECDC4",
    "slug": "animes-desenhos",
    "subcategories": {
      "shonen": {
        "label": "Shonen & Lutas",
        "icon": "💥",
        "desc": "Dragon Ball, Naruto, One Piece, Attack on Titan e Jujutsu"
      },
      "classicos": {
        "label": "Desenhos Clássicos",
        "icon": "📺",
        "desc": "Bob Esponja, Tom e Jerry, Pica-Pau e Scooby-Doo"
      },
      "nostalgia": {
        "label": "Nostalgia Anos 90/2000",
        "icon": "🌟",
        "desc": "Cavaleiros do Zodíaco, Pokémon, Ben 10 e Digimon"
      },
      "modernos": {
        "label": "Desenhos Modernos & Humor",
        "icon": "🤪",
        "desc": "Os Simpsons, Rick e Morty, Hora de Aventura e Gumball"
      }
    },
    "itemCount": 391,
    "subCounts": {
      "shonen": 95,
      "classicos": 111,
      "nostalgia": 84,
      "modernos": 101
    },
    "_loaded": false,
    "items": []
  },
  "Esportes": {
    "icon": "⚽",
    "color": "#45B7D1",
    "slug": "esportes",
    "subcategories": {
      "coletivos": {
        "label": "Esportes Coletivos & Bola",
        "icon": "⚽",
        "desc": "Futebol, basquete, vôlei, handebol e rugby"
      },
      "lutas": {
        "label": "Lutas & Artes Marciais",
        "icon": "🥊",
        "desc": "Boxe, judô, jiu-jitsu, karatê, MMA e capoeira"
      },
      "radicais": {
        "label": "Radicais & Velocidade",
        "icon": "🏄",
        "desc": "Skate, surfe, automobilismo, ciclismo e velocidade"
      },
      "precisao": {
        "label": "Precisão & Individuais",
        "icon": "🎯",
        "desc": "Tênis, natação, atletismo, golfe e sinuca"
      }
    },
    "itemCount": 376,
    "subCounts": {
      "coletivos": 87,
      "lutas": 88,
      "radicais": 100,
      "precisao": 101
    },
    "_loaded": false,
    "items": []
  },
  "Mitologia & Lendas": {
    "icon": "⚡",
    "color": "#9b59b6",
    "slug": "mitologia-lendas",
    "subcategories": {
      "grega_romana": {
        "label": "Grega & Romana",
        "icon": "🏛️",
        "desc": "Zeus, Poseidon, Hades, Hércules, Medusa, Atena, Minotauro e deuses do Olimpo"
      },
      "nordica": {
        "label": "Nórdica & Vikings",
        "icon": "⚔️",
        "desc": "Odin, Thor, Loki, Freya, Valquírias, Fenrir, Asgard e o fim do mundo Ragnarök"
      },
      "folclore_br": {
        "label": "Folclore Brasileiro",
        "icon": "🇧🇷",
        "desc": "Saci, Curupira, Mula sem Cabeça, Boitatá, Boto Rosa, Iara e lendas da mata"
      },
      "egipcia_oriental": {
        "label": "Egípcia & Oriental",
        "icon": "🏺",
        "desc": "Rá, Anúbis, Osíris, Esfinge, Dragões Orientais, Fênix, Kitsune e divindades místicas"
      }
    },
    "itemCount": 339,
    "subCounts": {
      "grega_romana": 85,
      "nordica": 85,
      "folclore_br": 84,
      "egipcia_oriental": 85
    },
    "_loaded": false,
    "items": []
  },
  "Música & Ritmos": {
    "icon": "🎵",
    "color": "#e056fd",
    "slug": "musica-ritmos",
    "subcategories": {
      "rock_metal": {
        "label": "Rock, Punk & Metal",
        "icon": "🎸",
        "desc": "Queen, Guns N' Roses, Metallica, Nirvana, AC/DC, Charlie Brown Jr e solos de guitarra"
      },
      "pop_funk": {
        "label": "Pop, Funk & Eletrônica",
        "icon": "✨",
        "desc": "Michael Jackson, Madonna, Taylor Swift, Anitta, Alok, batidas eletrônicas e hits dançantes"
      },
      "sertanejo_pagode": {
        "label": "Sertanejo, Pagode & Samba",
        "icon": "🪕",
        "desc": "Jorge & Mateus, Thiaguinho, Zeca Pagodinho, Raça Negra, viola caipira e roda de samba"
      },
      "rap_trap_mpb": {
        "label": "Rap, Trap, MPB & Reggae",
        "icon": "🎤",
        "desc": "Racionais MC's, Emicida, Matuê, Bob Marley, Tim Maia, Caetano, rimas e poesia musical"
      }
    },
    "itemCount": 340,
    "subCounts": {
      "rock_metal": 85,
      "pop_funk": 85,
      "sertanejo_pagode": 85,
      "rap_trap_mpb": 85
    },
    "_loaded": false,
    "items": []
  },
  "Marcas & Empresas": {
    "icon": "🏷️",
    "color": "#10ac84",
    "slug": "marcas-empresas",
    "subcategories": {
      "tecnologia_redes": {
        "label": "Tecnologia & Redes",
        "icon": "💻",
        "desc": "Apple, Google, Microsoft, PlayStation, Nintendo, Instagram, WhatsApp e gigantes digitais"
      },
      "alimentacao_bebidas": {
        "label": "Alimentos & Bebidas",
        "icon": "🍔",
        "desc": "McDonald's, Coca-Cola, Burger King, Nutella, Starbucks, Doritos, Nestlé e lanches"
      },
      "moda_esporte": {
        "label": "Moda & Calçados",
        "icon": "👟",
        "desc": "Nike, Adidas, Puma, Jordan, Vans, Gucci, Havaianas, Louis Vuitton e roupas de grife"
      },
      "automoveis_varejo": {
        "label": "Carros & Varejo",
        "icon": "🚗",
        "desc": "Ferrari, Porsche, BMW, Mercedes, Tesla, Mercado Livre, Amazon, Disney e Lego"
      }
    },
    "itemCount": 335,
    "subCounts": {
      "tecnologia_redes": 82,
      "alimentacao_bebidas": 85,
      "moda_esporte": 85,
      "automoveis_varejo": 83
    },
    "_loaded": false,
    "items": []
  },
  "Países & Culturas": {
    "icon": "🌍",
    "color": "#f39c12",
    "slug": "paises-culturas",
    "subcategories": {
      "americas": {
        "label": "Américas & Caribe",
        "icon": "🌎",
        "desc": "Brasil, EUA, Argentina, Canadá, México, Colômbia, Chile, Peru, Jamaica e povos do continente"
      },
      "europa": {
        "label": "Europa & Tradições",
        "icon": "🏰",
        "desc": "França, Itália, Alemanha, Inglaterra, Espanha, Portugal, Grécia, Suíça, Holanda e reinos europeus"
      },
      "asia_oceania": {
        "label": "Ásia & Oceania",
        "icon": "⛩️",
        "desc": "Japão, China, Coreia do Sul, Índia, Austrália, Nova Zelândia, Tailândia e terras do oriente"
      },
      "africa_oriente": {
        "label": "África & Oriente Médio",
        "icon": "🐪",
        "desc": "Egito, África do Sul, Marrocos, Nigéria, Israel, Emirados Árabes, deserto e culturas milenares"
      }
    },
    "itemCount": 340,
    "subCounts": {
      "americas": 73,
      "europa": 81,
      "asia_oceania": 96,
      "africa_oriente": 90
    },
    "_loaded": false,
    "items": []
  },
  "Personagens Bíblicos": {
    "icon": "📖",
    "color": "#c8a24a",
    "slug": "personagens-biblicos",
    "subcategories": {
      "eden_diluvio": {
        "label": "Éden & Dilúvio",
        "icon": "🌳",
        "desc": "Adão, Eva, Caim, Abel, Noé e a arca",
        "testament": "AT"
      },
      "patriarcas": {
        "label": "Patriarcas & Matriarcas",
        "icon": "⭐",
        "desc": "Abraão, Sara, Isaque, Rebeca, Jacó, Raquel e Lia",
        "testament": "AT"
      },
      "jose_egito": {
        "label": "José do Egito",
        "icon": "🧥",
        "desc": "José, os irmãos, Potifar, o copeiro e o faraó dos sonhos",
        "testament": "AT"
      },
      "exodo": {
        "label": "Êxodo & Deserto",
        "icon": "🔥",
        "desc": "Moisés, Arão, Miriã, Josué, Calebe e a travessia do deserto",
        "testament": "AT"
      },
      "conquista_juizes": {
        "label": "Conquista & Juízes",
        "icon": "🎺",
        "desc": "Raabe, Débora, Jael, Gideão, Jefté e os juízes de Israel",
        "testament": "AT"
      },
      "sansao_dalila": {
        "label": "Sansão & Dalila",
        "icon": "💇",
        "desc": "Sansão, Dalila, Manoá e os filisteus",
        "testament": "AT"
      },
      "rute_samuel_saul": {
        "label": "Rute, Samuel & Saul",
        "icon": "🌾",
        "desc": "Rute, Noemi, Boaz, Ana, Eli, Samuel e o rei Saul",
        "testament": "AT"
      },
      "davi_golias": {
        "label": "Davi & Golias",
        "icon": "🪨",
        "desc": "Davi, Golias, Mical, Abigail, Bate-Seba, Absalão e Natã",
        "testament": "AT"
      },
      "salomao_reis": {
        "label": "Salomão & Reis",
        "icon": "👑",
        "desc": "Salomão, Rainha de Sabá, Acabe, Jezabel e os reis divididos",
        "testament": "AT"
      },
      "profetas_at": {
        "label": "Profetas & Milagres do AT",
        "icon": "🐋",
        "desc": "Elias, Eliseu, Naamã, Jonas, Isaías, Jeremias e Ezequiel",
        "testament": "AT"
      },
      "daniel_ester": {
        "label": "Daniel, Ester & Exílio",
        "icon": "🦁",
        "desc": "Daniel, fornalha ardente, Nabucodonosor, Ester, Mardoqueu e Neemias",
        "testament": "AT"
      },
      "jo_provacao": {
        "label": "Jó & a Provação",
        "icon": "🕊️",
        "desc": "Jó, sua esposa e os quatro amigos que discursaram",
        "testament": "AT"
      },
      "natal_jesus": {
        "label": "Natal & Nascimento de Jesus",
        "icon": "🌟",
        "desc": "Jesus, Maria, José, Isabel, João Batista, os magos e Herodes",
        "testament": "NT"
      },
      "doze_apostolos": {
        "label": "Os Doze Apóstolos",
        "icon": "🎣",
        "desc": "Pedro, André, João, Tomé, Mateus, Judas Iscariotes e os demais",
        "testament": "NT"
      },
      "milagres_parabolas": {
        "label": "Milagres & Parábolas",
        "icon": "🌊",
        "desc": "Lázaro, Zaqueu, Bartimeu, o Filho Pródigo, o Bom Samaritano e a parábola da rede",
        "testament": "NT"
      },
      "paixao_ressurreicao": {
        "label": "Paixão & Ressurreição",
        "icon": "✝️",
        "desc": "Pilatos, Caifás, Barrabás, Dimas, José de Arimateia e a cruz",
        "testament": "NT"
      },
      "emaus_pentecostes": {
        "label": "Estrada de Emaús & Pentecostes",
        "icon": "🚶",
        "desc": "Cleopas, o companheiro de Emaús, Maria Madalena, Matias e Ananias e Safira",
        "testament": "NT"
      },
      "paulo_igreja": {
        "label": "Paulo & Igreja Primitiva",
        "icon": "📜",
        "desc": "Paulo, Barnabé, Silas, Timóteo, Estêvão, Lídia, Priscila e Áquila",
        "testament": "NT"
      }
    },
    "itemCount": 189,
    "subCounts": {
      "eden_diluvio": 12,
      "patriarcas": 12,
      "jose_egito": 11,
      "exodo": 10,
      "conquista_juizes": 10,
      "sansao_dalila": 6,
      "rute_samuel_saul": 9,
      "davi_golias": 11,
      "salomao_reis": 9,
      "profetas_at": 9,
      "daniel_ester": 13,
      "jo_provacao": 6,
      "natal_jesus": 13,
      "doze_apostolos": 12,
      "milagres_parabolas": 14,
      "paixao_ressurreicao": 10,
      "emaus_pentecostes": 7,
      "paulo_igreja": 15
    },
    "_loaded": false,
    "items": [],
    "books": {
      "genesis": {
        "label": "Gênesis",
        "icon": "🌳",
        "desc": "Criação, dilúvio, patriarcas e José no Egito",
        "testament": "AT"
      },
      "exodo": {
        "label": "Êxodo",
        "icon": "🔥",
        "desc": "Moisés, Arão, Miriã, Zípora, Faraó e Jetro",
        "testament": "AT"
      },
      "numeros": {
        "label": "Números",
        "icon": "🧭",
        "desc": "Calebe, Corá e Balaão no deserto",
        "testament": "AT"
      },
      "josue": {
        "label": "Josué",
        "icon": "🎺",
        "desc": "Josué, Raabe e Acã na conquista de Canaã",
        "testament": "AT"
      },
      "juizes": {
        "label": "Juízes",
        "icon": "⚔️",
        "desc": "Débora, Gideão, Jefté, Sansão e Dalila",
        "testament": "AT"
      },
      "rute": {
        "label": "Rute",
        "icon": "🌾",
        "desc": "Rute, Noemi e Boaz em Belém",
        "testament": "AT"
      },
      "samuel": {
        "label": "1 e 2 Samuel",
        "icon": "🪨",
        "desc": "Samuel, Saul, Jônatas, Davi, Golias e Natã",
        "testament": "AT"
      },
      "reis": {
        "label": "1 e 2 Reis",
        "icon": "👑",
        "desc": "Salomão, Acabe, Jezabel, Elias, Eliseu e Naamã",
        "testament": "AT"
      },
      "esdras_neemias": {
        "label": "Esdras & Neemias",
        "icon": "🧱",
        "desc": "Retorno do exílio e reconstrução de Jerusalém",
        "testament": "AT"
      },
      "ester": {
        "label": "Ester",
        "icon": "✨",
        "desc": "Ester, Mardoqueu, Hamã e o rei Assuero",
        "testament": "AT"
      },
      "jo": {
        "label": "Jó",
        "icon": "🕊️",
        "desc": "Jó, sua esposa e os quatro amigos",
        "testament": "AT"
      },
      "daniel": {
        "label": "Daniel",
        "icon": "🦁",
        "desc": "Daniel, fornalha ardente, Nabucodonosor e Dario",
        "testament": "AT"
      },
      "livros_profeticos": {
        "label": "Livros Proféticos",
        "icon": "🐋",
        "desc": "Isaías, Jeremias, Ezequiel, Jonas e Oseias",
        "testament": "AT"
      },
      "mateus": {
        "label": "Mateus",
        "icon": "⭐",
        "desc": "José, os magos, Herodes, Mateus, parábola da rede e o semeador",
        "testament": "NT"
      },
      "marcos": {
        "label": "Marcos",
        "icon": "⚡",
        "desc": "Bartimeu, Jairo, mulher do fluxo de sangue, centurião e discípulos",
        "testament": "NT"
      },
      "lucas": {
        "label": "Lucas",
        "icon": "🚶",
        "desc": "Jesus, Maria, João Batista, Zaqueu, Filho Pródigo, Bom Samaritano e Emaús",
        "testament": "NT"
      },
      "joao": {
        "label": "João",
        "icon": "🌊",
        "desc": "Pedro, João, Tomé, Lázaro, Nicodemos, Mulher Samaritana e Maria Madalena",
        "testament": "NT"
      },
      "atos_epistolas": {
        "label": "Atos & Cartas",
        "icon": "📜",
        "desc": "Paulo, Barnabé, Silas, Timóteo, Estêvão, Lídia, Priscila e Áquila",
        "testament": "NT"
      }
    },
    "bookCounts": {
      "genesis": 35,
      "exodo": 6,
      "josue": 3,
      "numeros": 3,
      "juizes": 14,
      "rute": 3,
      "samuel": 17,
      "reis": 13,
      "livros_profeticos": 5,
      "daniel": 7,
      "ester": 4,
      "esdras_neemias": 2,
      "jo": 6,
      "lucas": 18,
      "mateus": 11,
      "joao": 15,
      "marcos": 10,
      "atos_epistolas": 17
    }
  }
};

// Dicas indexadas sob demanda conforme cada tema é carregado
const ITEM_HINTS = {};
const ITEM_HINTS_BY_THEME = {};
const PARES = {};
const PERGUNTAS_INVERTIDAS = [];

function _secureRandIndex(max) {
  if (max <= 1) return 0;
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let x;
    do {
      crypto.getRandomValues(buf);
      x = buf[0];
    } while (x >= limit);
    return x % max;
  }
  return Math.floor(Math.random() * max);
}

const HubDataLoader = {
  DATA_VERSION: "12",
  _themePromises: {},
  _modesPromise: null,
  _modesLoaded: false,
  _prewarmScheduled: false,

  indexThemeItems(themeName, items) {
    const tObj = THEME_DATABASE[themeName];
    if (!tObj || !Array.isArray(items)) return [];
    tObj.items = items;
    tObj._loaded = true;
    tObj.itemCount = items.length;
    const subCounts = {};
    const bookCounts = {};
    if (!ITEM_HINTS_BY_THEME[themeName]) ITEM_HINTS_BY_THEME[themeName] = {};
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || !it.name) continue;
      if (it.sub) subCounts[it.sub] = (subCounts[it.sub] || 0) + 1;
      if (it.book) bookCounts[it.book] = (bookCounts[it.book] || 0) + 1;
      const entry = {
        words: it.words || [it.word || "segredo"],
        phrases: it.phrases || [it.phrase || "Preste muita atenção."],
        word: it.word || (it.words && it.words[0]) || "segredo",
        phrase: it.phrase || (it.phrases && it.phrases[0]) || "Preste muita atenção.",
        levels: it.levels || null
      };
      ITEM_HINTS[it.name] = entry;
      ITEM_HINTS_BY_THEME[themeName][it.name] = entry;
    }
    tObj.subCounts = subCounts;
    if (tObj.books) tObj.bookCounts = bookCounts;
    return items;
  },

  async ensureThemeLoaded(themeName) {
    const tObj = THEME_DATABASE[themeName];
    if (!tObj) return [];
    if (tObj._loaded && Array.isArray(tObj.items) && tObj.items.length) {
      return tObj.items;
    }
    if (this._themePromises[themeName]) {
      return this._themePromises[themeName];
    }
    const url = `./data/themes/${tObj.slug}.json?v=${this.DATA_VERSION}`;
    this._themePromises[themeName] = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar ${tObj.slug}`);
        return res.json();
      })
      .then((payload) => {
        const items = Array.isArray(payload) ? payload : (payload.items || []);
        return this.indexThemeItems(themeName, items);
      })
      .catch((err) => {
        delete this._themePromises[themeName];
        console.warn("HubDataLoader:", err);
        throw err;
      });
    return this._themePromises[themeName];
  },

  async ensureAllThemesLoaded() {
    const names = Object.keys(THEME_DATABASE);
    await Promise.all(names.map((n) => this.ensureThemeLoaded(n)));
    return true;
  },

  async ensureModesLoaded() {
    if (this._modesLoaded) return true;
    if (this._modesPromise) return this._modesPromise;
    const url = `./data/modes.json?v=${this.DATA_VERSION}`;
    this._modesPromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar modes.json`);
        return res.json();
      })
      .then((payload) => {
        if (payload && payload.PARES && typeof payload.PARES === "object") {
          Object.keys(payload.PARES).forEach((k) => {
            if (!PARES[k]) PARES[k] = payload.PARES[k];
          });
        }
        if (payload && Array.isArray(payload.PERGUNTAS_INVERTIDAS)) {
          const seen = new Set(PERGUNTAS_INVERTIDAS.map((p) => (p.pergunta || "").trim().toLowerCase()));
          payload.PERGUNTAS_INVERTIDAS.forEach((p) => {
            const key = (p.pergunta || "").trim().toLowerCase();
            if (key && !seen.has(key)) {
              PERGUNTAS_INVERTIDAS.push(p);
              seen.add(key);
            }
          });
        }
        this._modesLoaded = true;
        return true;
      })
      .catch((err) => {
        this._modesPromise = null;
        console.warn("HubDataLoader modes:", err);
        throw err;
      });
    return this._modesPromise;
  },

  prewarmInIdle() {
    if (this._prewarmScheduled || typeof window === "undefined" || typeof fetch !== "function") return;
    this._prewarmScheduled = true;
    const run = () => {
      this.ensureModesLoaded().catch(() => {});
      const names = Object.keys(THEME_DATABASE);
      let idx = 0;
      const next = () => {
        if (idx >= names.length) return;
        const name = names[idx++];
        const done = () => setTimeout(next, 120);
        this.ensureThemeLoaded(name).then(done, done);
      };
      next();
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(run, { timeout: 2000 });
    } else {
      setTimeout(run, 1200);
    }
  }
};

/**
 * Retorna uma dica para o impostor evitando repetição entre múltiplos impostores
 * e usando chave composta por tema para eliminar colisões de homônimos.
 */
function getHintForWord(word, hintType = "word", impostorIndex = 0, excludedHints = [], hintLevel = "medio", theme = null) {
  const item = (theme && ITEM_HINTS_BY_THEME[theme] && ITEM_HINTS_BY_THEME[theme][word]) || ITEM_HINTS[word];
  const fallbackWords = ["enigma", "nuance", "sinal", "contraste", "detalhe", "ritmo", "contexto", "silêncio"];

  if (!item) {
    return hintType === "phrase"
      ? "Preste muita atenção no que os outros disserem."
      : fallbackWords[impostorIndex % fallbackWords.length];
  }

  if (hintType === "phrase") {
    const list = Array.isArray(item.phrases) && item.phrases.length
      ? item.phrases
      : [item.phrase || "Preste atenção aos outros."];
    const available = list.filter((p) => !excludedHints.includes(p));
    if (available.length > 0) {
      return available[_secureRandIndex(available.length)];
    }
    return list[impostorIndex % list.length];
  }

  if (item.levels) {
    const order = {
      dificil: ["dificil", "medio", "facil"],
      medio: ["medio", "dificil", "facil"],
      facil: ["facil", "medio", "dificil"]
    }[hintLevel] || ["medio", "dificil", "facil"];
    for (const lv of order) {
      const free = (item.levels[lv] || []).filter((w) => !excludedHints.includes(w));
      if (free.length) return free[_secureRandIndex(free.length)];
    }
  }

  const rawList = Array.isArray(item.words) && item.words.length
    ? item.words
    : [item.word || "enigma"];
  const cleanList = rawList
    .map((w) => String(w || "").trim().split(/[\s(]/)[0].replace(/[^A-Za-zÀ-ÿ]/g, "").toLowerCase())
    .filter((w) => w.length >= 3);

  const list = cleanList.length ? cleanList : fallbackWords;
  const available = list.filter((w) => !excludedHints.includes(w));
  if (available.length > 0) {
    return available[_secureRandIndex(available.length)];
  }
  const extraAvailable = fallbackWords.filter((w) => !excludedHints.includes(w));
  if (extraAvailable.length > 0) {
    return extraAvailable[_secureRandIndex(extraAvailable.length)];
  }
  return list[impostorIndex % list.length];
}

function getPerguntasInvertidas() {
  return PERGUNTAS_INVERTIDAS;
}

if (typeof window !== "undefined") {
  window.HubDataLoader = HubDataLoader;
}
