/**
 * HUB DE JOGOS - MANIFEST LEVE + CARREGADOR ASSÍNCRONO DE TEMAS (v17)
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
        "desc": "Batman, Superman, Mulher-Maravilha, Asa Noturna, Titãs..."
      },
      "dc_viloes": {
        "label": "Vilões DC Comics",
        "icon": "🃏",
        "desc": "Coringa, Darkseid, Charada, Bane, Lex Luthor, Arlequina..."
      },
      "cw_flash": {
        "label": "The Flash (CW)",
        "icon": "⚡",
        "desc": "Velocistas, Laboratórios S.T.A.R., aliados e vilões da série da CW"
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
    "itemCount": 584,
    "subCounts": {
      "marvel_herois": 102,
      "anti_herois": 33,
      "marvel_viloes": 62,
      "dc_herois": 62,
      "dc_viloes": 38,
      "anime_herois": 64,
      "anime_viloes": 53,
      "classicos_tv": 45,
      "the_boys_invincible": 37,
      "cw_flash": 51,
      "viloes_pop": 37
    },
    "famousCount": 249,
    "famousSubCounts": {
      "marvel_herois": 44,
      "anti_herois": 14,
      "marvel_viloes": 26,
      "dc_herois": 25,
      "dc_viloes": 18,
      "anime_herois": 27,
      "anime_viloes": 19,
      "classicos_tv": 21,
      "the_boys_invincible": 14,
      "cw_flash": 21,
      "viloes_pop": 20
    },
    "_loaded": false,
    "items": []
  },
  "Famosos": {
    "icon": "⭐",
    "color": "var(--y)",
    "slug": "famosos",
    "subcategories": {
      "atores_br": {
        "label": "Atores Brasileiros",
        "icon": "🎭",
        "desc": "Atores, atrizes e nomes marcantes das novelas e cinema nacional"
      },
      "atores_int": {
        "label": "Cinema Internacional",
        "icon": "🎬",
        "desc": "Astros, atrizes e diretores do cinema mundial"
      },
      "tv_humor": {
        "label": "TV, Jornalismo & Humor",
        "icon": "📺",
        "desc": "Apresentadores, jornalistas, comediantes e ícones da TV"
      },
      "musica_br": {
        "label": "Música Brasileira",
        "icon": "🎤",
        "desc": "Cantores, compositores e lendas da música nacional"
      },
      "musica_int": {
        "label": "Música Internacional",
        "icon": "🎧",
        "desc": "Popstars, bandas, rappers e astros globais da música"
      },
      "futebol": {
        "label": "Craques do Futebol",
        "icon": "⚽",
        "desc": "Lendas, ídolos e estrelas do futebol e futsal"
      },
      "outros_esportes": {
        "label": "Outros Esportes",
        "icon": "🏅",
        "desc": "Campeões olímpicos, lutadores, automobilismo, basquete e tênis"
      },
      "internet_cultura": {
        "label": "Internet, Ciência & Cultura",
        "icon": "📱",
        "desc": "Criadores, streamers, ex-BBBs, divulgadores e empreendedores"
      }
    },
    "itemCount": 400,
    "subCounts": {
      "tv_humor": 36,
      "musica_br": 85,
      "atores_br": 34,
      "internet_cultura": 43,
      "musica_int": 25,
      "atores_int": 75,
      "futebol": 32,
      "outros_esportes": 70
    },
    "famousCount": 179,
    "famousSubCounts": {
      "tv_humor": 20,
      "musica_br": 38,
      "atores_br": 14,
      "internet_cultura": 14,
      "musica_int": 15,
      "atores_int": 34,
      "futebol": 17,
      "outros_esportes": 27
    },
    "_loaded": false,
    "items": []
  },
  "Comida": {
    "icon": "🍕",
    "color": "var(--o)",
    "slug": "comida",
    "subcategories": {
      "lanches_burgers": {
        "label": "Hambúrgueres & Lanches",
        "icon": "🍔",
        "desc": "Hambúrgueres, sanduíches, cachorros-quentes e pães recheados"
      },
      "salgados_petiscos": {
        "label": "Salgados & Petiscos",
        "icon": "🥟",
        "desc": "Coxinhas, pastéis, esfihas, tortas salgadas e porções"
      },
      "churrasco_carnes": {
        "label": "Carnes & Churrasco",
        "icon": "🥩",
        "desc": "Cortes na brasa, assados, espetos e clássicos carnívoros"
      },
      "brasileira_regional": {
        "label": "Cozinha Brasileira",
        "icon": "🍲",
        "desc": "Pratos típicos, caldos e receitas regionais do Brasil"
      },
      "massas_italiana": {
        "label": "Massas & Italiana",
        "icon": "🍝",
        "desc": "Pizzas, massas, risotos, focaccias e sabores da Itália"
      },
      "mundo_oriental": {
        "label": "Cozinha do Mundo",
        "icon": "🍣",
        "desc": "Pratos orientais, mexicanos, árabes e clássicos globais"
      },
      "doces_sobremesas": {
        "label": "Doces & Sobremesas",
        "icon": "🍰",
        "desc": "Bolos, tortas, brigadeiros, sorvetes e sobremesas"
      },
      "bebidas_cafe": {
        "label": "Bebidas & Café da Manhã",
        "icon": "☕",
        "desc": "Bebidas, pães de padaria, tapiocas, cuscuz e itens matinais"
      }
    },
    "itemCount": 331,
    "subCounts": {
      "massas_italiana": 22,
      "lanches_burgers": 46,
      "salgados_petiscos": 64,
      "bebidas_cafe": 19,
      "brasileira_regional": 54,
      "churrasco_carnes": 23,
      "mundo_oriental": 40,
      "doces_sobremesas": 63
    },
    "famousCount": 139,
    "famousSubCounts": {
      "massas_italiana": 10,
      "lanches_burgers": 20,
      "salgados_petiscos": 26,
      "bebidas_cafe": 10,
      "brasileira_regional": 22,
      "churrasco_carnes": 9,
      "mundo_oriental": 14,
      "doces_sobremesas": 28
    },
    "_loaded": false,
    "items": []
  },
  "Objeto": {
    "icon": "🔧",
    "color": "var(--g)",
    "slug": "objeto",
    "subcategories": {
      "cozinha_mesa": {
        "label": "Cozinha & Mesa",
        "icon": "🍳",
        "desc": "Panelas, eletroportáteis, talheres e utensílios culinários"
      },
      "quarto_banheiro": {
        "label": "Quarto & Banheiro",
        "icon": "🛏️",
        "desc": "Cama, banho, higiene, limpeza e cuidados domésticos"
      },
      "sala_decoracao": {
        "label": "Sala & Decoração",
        "icon": "🛋️",
        "desc": "Móveis, luminárias, cortinas, vasos e itens de ambiente"
      },
      "eletronicos_tech": {
        "label": "Eletrônicos & Tech",
        "icon": "💻",
        "desc": "Celulares, PCs, periféricos, áudio, câmeras e casa inteligente"
      },
      "ferramentas_oficina": {
        "label": "Ferramentas & Oficina",
        "icon": "🔧",
        "desc": "Chaves, alicates, máquinas e equipamentos de reparo e obra"
      },
      "escritorio_escola": {
        "label": "Escritório & Escola",
        "icon": "📎",
        "desc": "Papelaria, leitura, organização e materiais de estudo"
      },
      "moda_pessoal": {
        "label": "Moda & Uso Pessoal",
        "icon": "🕶️",
        "desc": "Acessórios, joias, relógios, calçados e itens de bolso"
      },
      "lazer_viagem": {
        "label": "Lazer & Viagem",
        "icon": "🎒",
        "desc": "Malas, mochilas, praia, natação, camping e ar livre"
      }
    },
    "itemCount": 315,
    "subCounts": {
      "quarto_banheiro": 49,
      "sala_decoracao": 28,
      "cozinha_mesa": 52,
      "eletronicos_tech": 55,
      "lazer_viagem": 25,
      "escritorio_escola": 15,
      "ferramentas_oficina": 57,
      "moda_pessoal": 34
    },
    "famousCount": 131,
    "famousSubCounts": {
      "quarto_banheiro": 21,
      "sala_decoracao": 12,
      "cozinha_mesa": 22,
      "eletronicos_tech": 23,
      "lazer_viagem": 11,
      "escritorio_escola": 7,
      "ferramentas_oficina": 20,
      "moda_pessoal": 15
    },
    "_loaded": false,
    "items": []
  },
  "Lugar": {
    "icon": "📍",
    "color": "var(--p)",
    "slug": "lugar",
    "subcategories": {
      "praias_ilhas": {
        "label": "Praias, Ilhas & Águas",
        "icon": "🏖️",
        "desc": "Praias, ilhas, cataratas, lagos, rios e recifes"
      },
      "montanhas_florestas": {
        "label": "Montanhas, Matas & Desertos",
        "icon": "🌲",
        "desc": "Montanhas, florestas, desertos, cânions, cavernas e vulcões"
      },
      "rotina_servicos": {
        "label": "Rotina & Serviços",
        "icon": "🏥",
        "desc": "Escolas, hospitais, igrejas, aeroportos e espaços do cotidiano"
      },
      "comercio_lazer": {
        "label": "Comércio, Festas & Lazer",
        "icon": "🎡",
        "desc": "Mercados, feiras, estádios, parques, cinemas e teatros"
      },
      "monumentos_mundo": {
        "label": "Monumentos Famosos",
        "icon": "🗼",
        "desc": "Torres, palácios, museus, pontes e cartões-postais célebres"
      },
      "cidades_regioes": {
        "label": "Cidades & Regiões",
        "icon": "🌆",
        "desc": "Metrópoles, bairros, avenidas e vilas icônicas"
      },
      "historicos_ruinas": {
        "label": "Ruínas & Locais Históricos",
        "icon": "🏛️",
        "desc": "Sítios antigos, castelos, templos históricos e ruínas"
      },
      "extremos_fantasia": {
        "label": "Extremos & Fantasia",
        "icon": "🌌",
        "desc": "Lugares misteriosos, isolados, extremos ou lendários"
      }
    },
    "itemCount": 334,
    "subCounts": {
      "praias_ilhas": 58,
      "montanhas_florestas": 60,
      "rotina_servicos": 32,
      "comercio_lazer": 35,
      "monumentos_mundo": 34,
      "extremos_fantasia": 28,
      "historicos_ruinas": 40,
      "cidades_regioes": 47
    },
    "famousCount": 139,
    "famousSubCounts": {
      "praias_ilhas": 22,
      "montanhas_florestas": 20,
      "rotina_servicos": 17,
      "comercio_lazer": 17,
      "monumentos_mundo": 16,
      "extremos_fantasia": 10,
      "historicos_ruinas": 14,
      "cidades_regioes": 23
    },
    "_loaded": false,
    "items": []
  },
  "Animal": {
    "icon": "🐾",
    "color": "var(--l)",
    "slug": "animal",
    "subcategories": {
      "felinos_predadores": {
        "label": "Felinos & Grandes Predadores",
        "icon": "🦁",
        "desc": "Leões, tigres, onças, lobos, ursos, raposas e grandes caçadores"
      },
      "savana_floresta": {
        "label": "Mamíferos Selvagens",
        "icon": "🐘",
        "desc": "Elefantes, girafas, primatas, marsupiais e mamíferos da natureza"
      },
      "domesticos_fazenda": {
        "label": "Domésticos & Fazenda",
        "icon": "🐶",
        "desc": "Cachorros, gatos, cavalos, vacas, aves rurais e pets"
      },
      "aves": {
        "label": "Aves & Pássaros",
        "icon": "🦜",
        "desc": "Águias, corujas, araras, tucanos, pinguins e aves silvestres"
      },
      "peixes_tubaroes": {
        "label": "Peixes & Tubarões",
        "icon": "🦈",
        "desc": "Tubarões, arraias, peixes de rio e de recifes de coral"
      },
      "marinhos_invertebrados": {
        "label": "Baleias, Golfinhos & Marinhos",
        "icon": "🐙",
        "desc": "Cetáceos, pinípedes, polvos, lulas, crustáceos e águas-vivas"
      },
      "repteis_anfibios": {
        "label": "Répteis & Anfíbios",
        "icon": "🦎",
        "desc": "Cobras, jacarés, tartarugas, lagartos, sapos e salamandras"
      },
      "insetos_aracnideos": {
        "label": "Insetos & Aracnídeos",
        "icon": "🦋",
        "desc": "Borboletas, abelhas, formigas, besouros, aranhas e escorpiões"
      }
    },
    "itemCount": 354,
    "subCounts": {
      "felinos_predadores": 32,
      "savana_floresta": 51,
      "domesticos_fazenda": 80,
      "aves": 82,
      "peixes_tubaroes": 25,
      "marinhos_invertebrados": 30,
      "repteis_anfibios": 29,
      "insetos_aracnideos": 25
    },
    "famousCount": 147,
    "famousSubCounts": {
      "felinos_predadores": 14,
      "savana_floresta": 21,
      "domesticos_fazenda": 35,
      "aves": 28,
      "peixes_tubaroes": 11,
      "marinhos_invertebrados": 14,
      "repteis_anfibios": 12,
      "insetos_aracnideos": 12
    },
    "_loaded": false,
    "items": []
  },
  "Profissão": {
    "icon": "💼",
    "color": "var(--v)",
    "slug": "profissao",
    "subcategories": {
      "medicina_saude": {
        "label": "Medicina & Clínica",
        "icon": "🩺",
        "desc": "Médicos, cirurgiões, dentistas, enfermeiros e especialidades clínicas"
      },
      "terapia_cuidados": {
        "label": "Terapias & Bem-Estar",
        "icon": "💚",
        "desc": "Psicólogos, fisioterapeutas, nutricionistas, terapeutas e socorristas"
      },
      "tech_engenharia": {
        "label": "Tecnologia & Engenharia",
        "icon": "💻",
        "desc": "Programadores, engenheiros, cientistas de dados, IA e segurança digital"
      },
      "ciencia_educacao": {
        "label": "Ciência & Educação",
        "icon": "🔬",
        "desc": "Professores, pesquisadores, biólogos, físicos, historiadores e peritos"
      },
      "artes_midia": {
        "label": "Artes, Música & Mídia",
        "icon": "🎨",
        "desc": "Atores, músicos, designers, fotógrafos, cineastas e artesãos"
      },
      "direito_negocios": {
        "label": "Direito, Finanças & Gestão",
        "icon": "⚖️",
        "desc": "Advogados, juízes, contadores, arquitetos, jornalistas e publicidade"
      },
      "oficios_campo": {
        "label": "Ofícios, Obras & Campo",
        "icon": "🛠️",
        "desc": "Eletricistas, mecânicos, marceneiros, pilotos, bombeiros e operários"
      },
      "gastronomia_servicos": {
        "label": "Gastronomia & Serviços",
        "icon": "👨‍🍳",
        "desc": "Chefs, padeiros, baristas, sommeliers, atendimento e cuidados pet"
      }
    },
    "itemCount": 377,
    "subCounts": {
      "medicina_saude": 52,
      "terapia_cuidados": 24,
      "ciencia_educacao": 58,
      "tech_engenharia": 39,
      "direito_negocios": 23,
      "artes_midia": 74,
      "oficios_campo": 78,
      "gastronomia_servicos": 29
    },
    "famousCount": 149,
    "famousSubCounts": {
      "medicina_saude": 20,
      "terapia_cuidados": 9,
      "ciencia_educacao": 19,
      "tech_engenharia": 13,
      "direito_negocios": 12,
      "artes_midia": 28,
      "oficios_campo": 34,
      "gastronomia_servicos": 14
    },
    "_loaded": false,
    "items": []
  },
  "Jogos & Games": {
    "icon": "🎮",
    "color": "#FF69B4",
    "slug": "jogos-games",
    "subcategories": {
      "rpg_fantasia": {
        "label": "RPG & Fantasia",
        "icon": "⚔️",
        "desc": "RPGs épicos, JRPGs, soulslikes, MMOs e mundos fantásticos"
      },
      "acao_aventura": {
        "label": "Ação & Aventura",
        "icon": "🧭",
        "desc": "Mundos abertos, exploração, furtividade e grandes jornadas"
      },
      "tiro_fps": {
        "label": "Tiro, FPS & Battle Royale",
        "icon": "🎯",
        "desc": "Shooters táticos, arenas competitivas, co-op e battle royales"
      },
      "estrategia_sim": {
        "label": "Estratégia & Simulação",
        "icon": "♟️",
        "desc": "Estratégia em tempo real, turnos, MOBAs, cartas e construção"
      },
      "retro_classicos": {
        "label": "Retrô & Arcade",
        "icon": "🕹️",
        "desc": "Clássicos de fliperama, 8/16/64 bits e beat 'em ups marcantes"
      },
      "plataforma_indie": {
        "label": "Plataforma & Indies",
        "icon": "🍄",
        "desc": "Plataformas, metroidvanias, roguelikes e sucessos independentes"
      },
      "esportes_corrida": {
        "label": "Esportes & Corrida",
        "icon": "🏎️",
        "desc": "Futebol, basquete, simuladores de corrida e esportes radicais"
      },
      "luta_terror": {
        "label": "Luta & Terror",
        "icon": "🥊",
        "desc": "Jogos de luta, survival horror e terror cooperativo"
      }
    },
    "itemCount": 372,
    "subCounts": {
      "acao_aventura": 26,
      "rpg_fantasia": 92,
      "luta_terror": 43,
      "tiro_fps": 89,
      "estrategia_sim": 22,
      "plataforma_indie": 23,
      "retro_classicos": 42,
      "esportes_corrida": 35
    },
    "famousCount": 148,
    "famousSubCounts": {
      "acao_aventura": 12,
      "rpg_fantasia": 29,
      "luta_terror": 20,
      "tiro_fps": 31,
      "estrategia_sim": 10,
      "plataforma_indie": 11,
      "retro_classicos": 19,
      "esportes_corrida": 16
    },
    "_loaded": false,
    "items": []
  },
  "Filmes & Séries": {
    "icon": "🎬",
    "color": "#FF6B6B",
    "slug": "filmes-series",
    "subcategories": {
      "teen_wolf": {
        "label": "Teen Wolf (Paramount)",
        "icon": "🐺",
        "desc": "Alcateia de Beacon Hills, caçadores e secundários"
      },
      "series_fantasia": {
        "label": "Séries Fantasia & Sci-Fi",
        "icon": "🐉",
        "desc": "Mundos fantásticos, sobrenatural e ficção na TV"
      },
      "series_drama": {
        "label": "Séries Drama & Crime",
        "icon": "🔍",
        "desc": "Investigações, suspenses e dramas de TV"
      },
      "series_comedia": {
        "label": "Séries de Comédia",
        "icon": "😂",
        "desc": "Sitcoms e séries de humor"
      },
      "filmes_ficcao": {
        "label": "Filmes Sci-Fi & Fantasia",
        "icon": "🚀",
        "desc": "Sagas espaciais, distopias e mundos mágicos"
      },
      "filmes_acao": {
        "label": "Filmes Ação & Aventura",
        "icon": "💥",
        "desc": "Adrenalina, espionagem e jornadas épicas"
      },
      "filmes_drama": {
        "label": "Filmes Drama & Clássicos",
        "icon": "🎬",
        "desc": "Dramas marcantes, biografias e vencedores"
      },
      "filmes_terror": {
        "label": "Terror & Suspense",
        "icon": "👻",
        "desc": "Clássicos do medo, mistério e tensão"
      },
      "filmes_comedia": {
        "label": "Filmes Comédia & Romance",
        "icon": "🍿",
        "desc": "Comédias populares, sátiras e romances"
      },
      "animacoes": {
        "label": "Animações & Família",
        "icon": "✨",
        "desc": "Longas animados para todas as idades"
      }
    },
    "itemCount": 432,
    "subCounts": {
      "filmes_ficcao": 59,
      "series_fantasia": 22,
      "animacoes": 83,
      "series_drama": 25,
      "filmes_drama": 61,
      "filmes_acao": 30,
      "series_comedia": 15,
      "filmes_terror": 22,
      "filmes_comedia": 59,
      "teen_wolf": 56
    },
    "famousCount": 185,
    "famousSubCounts": {
      "filmes_ficcao": 25,
      "series_fantasia": 11,
      "animacoes": 37,
      "series_drama": 12,
      "filmes_drama": 23,
      "filmes_acao": 13,
      "series_comedia": 7,
      "filmes_terror": 10,
      "filmes_comedia": 28,
      "teen_wolf": 19
    },
    "_loaded": false,
    "items": [],
    "platforms": {
      "disney": {
        "label": "Disney+ / Pixar / Marvel",
        "icon": "🏰",
        "desc": "Disney, Pixar, Marvel (incl. Doomsday) e Star Wars"
      },
      "netflix": {
        "label": "Netflix",
        "icon": "🔴",
        "desc": "Séries, filmes e animações marcantes na Netflix"
      },
      "hbo": {
        "label": "HBO / Max / Warner",
        "icon": "🟣",
        "desc": "HBO, Max, Warner, DC, Harry Potter e clássicos da casa"
      },
      "paramount": {
        "label": "Paramount+",
        "icon": "🐺",
        "desc": "Teen Wolf, franquias Paramount e catálogo"
      },
      "prime": {
        "label": "Prime Video / MGM",
        "icon": "📦",
        "desc": "Originais Prime Video, MGM e sucessos"
      },
      "outros_streamings": {
        "label": "Apple TV+ / Outros",
        "icon": "📺",
        "desc": "Apple TV+, Globoplay, Peacock e outras emissoras"
      },
      "cinema_classicos": {
        "label": "Cinema & Clássicos",
        "icon": "🍿",
        "desc": "Clássicos do cinema mundial, cults e estúdios diversos"
      }
    },
    "platformCounts": {
      "hbo": 60,
      "disney": 98,
      "netflix": 24,
      "cinema_classicos": 112,
      "paramount": 91,
      "outros_streamings": 34,
      "prime": 13
    },
    "famousPlatformCounts": {
      "hbo": 28,
      "disney": 51,
      "netflix": 15,
      "cinema_classicos": 42,
      "paramount": 31,
      "outros_streamings": 12,
      "prime": 6
    }
  },
  "Animes & Desenhos": {
    "icon": "📺",
    "color": "#4ECDC4",
    "slug": "animes-desenhos",
    "subcategories": {
      "shonen_lutas": {
        "label": "Shonen & Batalhas",
        "icon": "🔥",
        "desc": "Dragon Ball, Naruto, One Piece, Bleach, Demon Slayer e lutas épicas"
      },
      "animes_seinen_scifi": {
        "label": "Seinen, Sci-Fi & Mecha",
        "icon": "🤖",
        "desc": "Death Note, Evangelion, Akira, Cowboy Bebop, Gundam e suspense"
      },
      "animes_aventura_fantasia": {
        "label": "Animes Fantasia & Isekai",
        "icon": "✨",
        "desc": "Frieren, Re:Zero, Overlord, Sword Art Online, Pokémon e mundos mágicos"
      },
      "animes_esporte_cotidiano": {
        "label": "Esporte, Romance & Cotidiano",
        "icon": "🏐",
        "desc": "Haikyuu, Blue Lock, Slam Dunk, Your Name, Bocchi e slice of life"
      },
      "desenhos_classicos": {
        "label": "Clássicos Hanna-Barbera & TV",
        "icon": "📺",
        "desc": "Tom e Jerry, Looney Tunes, Scooby-Doo, Pica-Pau, Flintstones e retrôs"
      },
      "cartoon_90_2000": {
        "label": "Nostalgia Anos 90/2000",
        "icon": "📼",
        "desc": "Ben 10, Dexter, Meninas Superpoderosas, Super Choque e clássicos da TV"
      },
      "desenhos_modernos": {
        "label": "Desenhos Modernos",
        "icon": "🎨",
        "desc": "Hora de Aventura, Gumball, Gravity Falls, Steven Universo e animações"
      },
      "animacao_adulta": {
        "label": "Animação Adulta & Sátira",
        "icon": "🛋️",
        "desc": "Os Simpsons, Rick e Morty, Bojack Horseman, Arcane e Invencível"
      }
    },
    "itemCount": 315,
    "subCounts": {
      "shonen_lutas": 71,
      "animes_seinen_scifi": 52,
      "desenhos_classicos": 27,
      "animes_aventura_fantasia": 45,
      "cartoon_90_2000": 48,
      "animacao_adulta": 12,
      "desenhos_modernos": 25,
      "animes_esporte_cotidiano": 35
    },
    "famousCount": 127,
    "famousSubCounts": {
      "shonen_lutas": 26,
      "animes_seinen_scifi": 18,
      "desenhos_classicos": 13,
      "animes_aventura_fantasia": 18,
      "cartoon_90_2000": 21,
      "animacao_adulta": 6,
      "desenhos_modernos": 12,
      "animes_esporte_cotidiano": 13
    },
    "_loaded": false,
    "items": []
  },
  "Esportes": {
    "icon": "⚽",
    "color": "#45B7D1",
    "slug": "esportes",
    "subcategories": {
      "futebol_bola": {
        "label": "Futebol & Quadra",
        "icon": "⚽",
        "desc": "Futebol, futsal, basquete, handebol, rugby, beisebol e jogos coletivos"
      },
      "rede_raquete": {
        "label": "Rede & Raquete",
        "icon": "🎾",
        "desc": "Vôlei, tênis, badminton, padel, ping-pong, peteca e frescobol"
      },
      "artes_marciais": {
        "label": "Artes Marciais & Tatame",
        "icon": "🥋",
        "desc": "Judô, jiu-jitsu, karatê, taekwondo, kung fu, esgrima e capoeira"
      },
      "combate_ringue": {
        "label": "Boxe, MMA & Luta Livre",
        "icon": "🥊",
        "desc": "Boxe, MMA, muay thai, kickboxing, sumô e lutas de ringue"
      },
      "aquaticos_gelo": {
        "label": "Aquáticos & Neve/Gelo",
        "icon": "🏊",
        "desc": "Natação, surfe, remo, mergulho, esqui, snowboard e hóquei no gelo"
      },
      "radicais_rodas": {
        "label": "Radicais, Rodas & Motor",
        "icon": "🛹",
        "desc": "Skate, ciclismo, escalada, voo livre, motocross e automobilismo"
      },
      "atletismo_forca": {
        "label": "Atletismo, Ginástica & Força",
        "icon": "🏃",
        "desc": "Corridas, saltos, arremessos, ginástica, hipismo e triatlo"
      },
      "precisao_mente": {
        "label": "Precisão, Alvo & Mente",
        "icon": "🎯",
        "desc": "Golfe, sinuca, tiro, arco e flecha, boliche, xadrez e damas"
      }
    },
    "itemCount": 279,
    "subCounts": {
      "futebol_bola": 41,
      "rede_raquete": 19,
      "combate_ringue": 29,
      "artes_marciais": 39,
      "radicais_rodas": 47,
      "aquaticos_gelo": 49,
      "atletismo_forca": 21,
      "precisao_mente": 34
    },
    "famousCount": 107,
    "famousSubCounts": {
      "futebol_bola": 15,
      "rede_raquete": 10,
      "combate_ringue": 9,
      "artes_marciais": 13,
      "radicais_rodas": 19,
      "aquaticos_gelo": 19,
      "atletismo_forca": 11,
      "precisao_mente": 11
    },
    "_loaded": false,
    "items": []
  },
  "Mitologia & Lendas": {
    "icon": "⚡",
    "color": "#9b59b6",
    "slug": "mitologia-lendas",
    "subcategories": {
      "deuses_gregos_romanos": {
        "label": "Deuses Gregos & Romanos",
        "icon": "⚡",
        "desc": "Zeus, Poseidon, Hades, Atena, Afrodite, Ares, Apolo e divindades olímpicas"
      },
      "herois_monstros_gregos": {
        "label": "Heróis & Monstros Clássicos",
        "icon": "🏛️",
        "desc": "Hércules, Aquiles, Medusa, Minotauro, Cérbero, Pégaso e feitos épicos"
      },
      "nordica": {
        "label": "Mitologia Nórdica",
        "icon": "🪓",
        "desc": "Odin, Thor, Loki, Freya, Fenrir, Valquírias, Asgard e o Ragnarök"
      },
      "folclore_brasileiro": {
        "label": "Folclore Brasileiro",
        "icon": "🌿",
        "desc": "Saci, Curupira, Boitatá, Iara, Cuca, Mula sem Cabeça e seres da mata"
      },
      "egipcia": {
        "label": "Mitologia Egípcia",
        "icon": "🏺",
        "desc": "Rá, Anúbis, Osíris, Ísis, Hórus, Bastet, Esfinge e deuses do Nilo"
      },
      "oriental_asiatica": {
        "label": "Mitologia Oriental",
        "icon": "🐉",
        "desc": "Dragões, Kitsune, Tengu, Shiva, Ganesha, Sun Wukong e deuses antigos"
      },
      "celta_europeia": {
        "label": "Celta & Folclore Europeu",
        "icon": "🍀",
        "desc": "Banshee, Golem de Praga, Fênix, Ouroboros e criaturas lendárias"
      },
      "amerindias_urbanas": {
        "label": "Ameríndias & Lendas Urbanas",
        "icon": "🌙",
        "desc": "Lendas indígenas, Loira do Banheiro, Chupa-Cabra, Yeti e assombrações"
      }
    },
    "itemCount": 336,
    "subCounts": {
      "deuses_gregos_romanos": 29,
      "herois_monstros_gregos": 54,
      "nordica": 85,
      "folclore_brasileiro": 55,
      "amerindias_urbanas": 29,
      "egipcia": 37,
      "oriental_asiatica": 43,
      "celta_europeia": 4
    },
    "famousCount": 127,
    "famousSubCounts": {
      "deuses_gregos_romanos": 21,
      "herois_monstros_gregos": 26,
      "nordica": 19,
      "folclore_brasileiro": 23,
      "amerindias_urbanas": 12,
      "egipcia": 13,
      "oriental_asiatica": 9,
      "celta_europeia": 4
    },
    "_loaded": false,
    "items": []
  },
  "Música & Ritmos": {
    "icon": "🎵",
    "color": "#e056fd",
    "slug": "musica-ritmos",
    "subcategories": {
      "rock_classico": {
        "label": "Rock Clássico & Alternativo",
        "icon": "🎸",
        "desc": "Beatles, Queen, Pink Floyd, Legião Urbana, Arctic Monkeys e guitarras"
      },
      "metal_punk": {
        "label": "Heavy Metal & Punk",
        "icon": "🤘",
        "desc": "Metallica, Iron Maiden, Sepultura, Ramones, Slipknot e mosh pit"
      },
      "pop_internacional": {
        "label": "Pop & R&B Internacional",
        "icon": "🌟",
        "desc": "Michael Jackson, Madonna, Taylor Swift, Beyoncé, Bruno Mars e DJs"
      },
      "funk_pop_br": {
        "label": "Funk & Pop Brasileiro",
        "icon": "🔥",
        "desc": "Anitta, Ludmilla, Pabllo Vittar, MC Kevin, Pedro Sampaio e Alok"
      },
      "sertanejo_forro": {
        "label": "Sertanejo, Forró & Axé",
        "icon": "🤠",
        "desc": "Jorge & Mateus, Marília Mendonça, Gusttavo Lima, Chitãozinho e viola"
      },
      "samba_pagode": {
        "label": "Samba & Pagode",
        "icon": "🥁",
        "desc": "Zeca Pagodinho, Cartola, Alcione, Thiaguinho, Raça Negra e cavaquinho"
      },
      "rap_hiphop_trap": {
        "label": "Rap, Hip-Hop & Trap",
        "icon": "🎤",
        "desc": "Racionais MC's, Emicida, Matuê, Eminem, Kendrick Lamar e 2Pac"
      },
      "mpb_instrumentos": {
        "label": "MPB, Clássica & Instrumentos",
        "icon": "🎹",
        "desc": "Elis Regina, Tim Maia, Caetano, Tom Jobim, Bob Marley e instrumentos"
      }
    },
    "itemCount": 340,
    "subCounts": {
      "mpb_instrumentos": 47,
      "rock_classico": 50,
      "metal_punk": 31,
      "pop_internacional": 44,
      "funk_pop_br": 33,
      "samba_pagode": 47,
      "sertanejo_forro": 37,
      "rap_hiphop_trap": 51
    },
    "famousCount": 152,
    "famousSubCounts": {
      "mpb_instrumentos": 23,
      "rock_classico": 25,
      "metal_punk": 10,
      "pop_internacional": 22,
      "funk_pop_br": 14,
      "samba_pagode": 19,
      "sertanejo_forro": 18,
      "rap_hiphop_trap": 21
    },
    "_loaded": false,
    "items": []
  },
  "Marcas & Empresas": {
    "icon": "🏷️",
    "color": "#10ac84",
    "slug": "marcas-empresas",
    "subcategories": {
      "big_tech_apps": {
        "label": "Big Tech, Apps & Redes",
        "icon": "📱",
        "desc": "Google, Microsoft, Instagram, WhatsApp, TikTok, Spotify e software"
      },
      "hardware_games": {
        "label": "Hardware, Chips & Games",
        "icon": "🖥️",
        "desc": "Apple, PlayStation, Nintendo, Nvidia, Intel, Samsung e estúdios de jogos"
      },
      "alimentos_fastfood": {
        "label": "Fast Food & Alimentos",
        "icon": "🍔",
        "desc": "McDonald's, Burger King, Nestlé, Doritos, Sadia, Danone e biscoitos"
      },
      "bebidas_doces": {
        "label": "Bebidas, Cafés & Doces",
        "icon": "🥤",
        "desc": "Coca-Cola, Starbucks, Red Bull, Heineken, Nutella, Lacta e destilados"
      },
      "moda_luxo": {
        "label": "Moda, Streetwear & Luxo",
        "icon": "👗",
        "desc": "Gucci, Louis Vuitton, Zara, Rolex, Supreme, Farm Rio e grifes"
      },
      "esportes_calcados": {
        "label": "Esportes & Calçados",
        "icon": "👟",
        "desc": "Nike, Adidas, Puma, Jordan, Vans, Havaianas, Asics e marcas esportivas"
      },
      "carros_mobilidade": {
        "label": "Carros, Motos & Aviação",
        "icon": "🚗",
        "desc": "Ferrari, Porsche, BMW, Tesla, Toyota, Yamaha, Embraer e Boeing"
      },
      "varejo_servicos": {
        "label": "Varejo, Bancos & Mídia",
        "icon": "🛒",
        "desc": "Amazon, Mercado Livre, Nubank, Casas Bahia, Disney, Lego e varejistas"
      }
    },
    "itemCount": 335,
    "subCounts": {
      "hardware_games": 33,
      "big_tech_apps": 44,
      "varejo_servicos": 31,
      "alimentos_fastfood": 34,
      "bebidas_doces": 52,
      "esportes_calcados": 48,
      "moda_luxo": 37,
      "carros_mobilidade": 56
    },
    "famousCount": 141,
    "famousSubCounts": {
      "hardware_games": 14,
      "big_tech_apps": 19,
      "varejo_servicos": 15,
      "alimentos_fastfood": 16,
      "bebidas_doces": 23,
      "esportes_calcados": 17,
      "moda_luxo": 16,
      "carros_mobilidade": 21
    },
    "_loaded": false,
    "items": []
  },
  "Países & Culturas": {
    "icon": "🌍",
    "color": "#f39c12",
    "slug": "paises-culturas",
    "subcategories": {
      "america_sul": {
        "label": "América do Sul",
        "icon": "🌎",
        "desc": "Brasil, Argentina, Chile, Peru, Colômbia, Patagônia, Andes e culturas sul-americanas"
      },
      "america_norte_central": {
        "label": "América do Norte & Caribe",
        "icon": "🗽",
        "desc": "EUA, Canadá, México, Jamaica, Cuba, Panamá, Havaí e ilhas do Caribe"
      },
      "europa_ocidental": {
        "label": "Europa Ocidental",
        "icon": "🏰",
        "desc": "França, Itália, Espanha, Portugal, Alemanha, Inglaterra, Suíça e Alpes"
      },
      "europa_leste_norte": {
        "label": "Europa Nórdica & Leste",
        "icon": "❄️",
        "desc": "Noruega, Suécia, Finlândia, Islândia, Rússia, Grécia, Croácia e Báltico"
      },
      "asia_leste_sul": {
        "label": "Ásia & Extremo Oriente",
        "icon": "🏯",
        "desc": "Japão, China, Coreia do Sul, Índia, Tailândia, Vietnã, Nepal e Sudeste Asiático"
      },
      "oceania_ilhas": {
        "label": "Oceania & Ilhas",
        "icon": "🏝️",
        "desc": "Austrália, Nova Zelândia, Fiji, Samoa, Taiti, Maldivas e ilhas do Pacífico"
      },
      "africa": {
        "label": "África",
        "icon": "🌍",
        "desc": "Egito, África do Sul, Marrocos, Quênia, Madagascar, Angola e savanas"
      },
      "oriente_medio_culturas": {
        "label": "Oriente Médio & Culturas",
        "icon": "🕌",
        "desc": "Arábia Saudita, Emirados, Israel, Jordânia, Turquia, Catar e povos tradicionais"
      }
    },
    "itemCount": 326,
    "subCounts": {
      "america_sul": 30,
      "america_norte_central": 42,
      "europa_ocidental": 49,
      "europa_leste_norte": 31,
      "oriente_medio_culturas": 27,
      "asia_leste_sul": 60,
      "oceania_ilhas": 26,
      "africa": 61
    },
    "famousCount": 125,
    "famousSubCounts": {
      "america_sul": 14,
      "america_norte_central": 16,
      "europa_ocidental": 20,
      "europa_leste_norte": 14,
      "oriente_medio_culturas": 11,
      "asia_leste_sul": 21,
      "oceania_ilhas": 9,
      "africa": 20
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
    "famousCount": 84,
    "famousSubCounts": {
      "eden_diluvio": 7,
      "patriarcas": 5,
      "jose_egito": 3,
      "exodo": 6,
      "conquista_juizes": 3,
      "sansao_dalila": 3,
      "rute_samuel_saul": 4,
      "davi_golias": 3,
      "salomao_reis": 3,
      "profetas_at": 6,
      "daniel_ester": 6,
      "jo_provacao": 3,
      "natal_jesus": 9,
      "doze_apostolos": 6,
      "milagres_parabolas": 5,
      "paixao_ressurreicao": 3,
      "emaus_pentecostes": 3,
      "paulo_igreja": 6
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
    },
    "famousBookCounts": {
      "genesis": 15,
      "exodo": 3,
      "josue": 2,
      "numeros": 2,
      "juizes": 5,
      "rute": 2,
      "samuel": 5,
      "reis": 5,
      "livros_profeticos": 4,
      "daniel": 2,
      "ester": 2,
      "esdras_neemias": 2,
      "jo": 3,
      "lucas": 9,
      "mateus": 7,
      "joao": 8,
      "marcos": 2,
      "atos_epistolas": 6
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
  DATA_VERSION: "17",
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
    const platformCounts = {};
    let famousCount = 0;
    const famousSubCounts = {};
    const famousBookCounts = {};
    const famousPlatformCounts = {};
    if (!ITEM_HINTS_BY_THEME[themeName]) ITEM_HINTS_BY_THEME[themeName] = {};
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || !it.name) continue;
      const isFamous = it.famous === true;
      if (isFamous) famousCount++;
      if (it.sub) {
        subCounts[it.sub] = (subCounts[it.sub] || 0) + 1;
        if (isFamous) famousSubCounts[it.sub] = (famousSubCounts[it.sub] || 0) + 1;
      }
      if (it.book) {
        bookCounts[it.book] = (bookCounts[it.book] || 0) + 1;
        if (isFamous) famousBookCounts[it.book] = (famousBookCounts[it.book] || 0) + 1;
      }
      if (it.platform) {
        platformCounts[it.platform] = (platformCounts[it.platform] || 0) + 1;
        if (isFamous) famousPlatformCounts[it.platform] = (famousPlatformCounts[it.platform] || 0) + 1;
      }
      const entry = {
        words: it.words || [it.word || "segredo"],
        phrases: it.phrases || [it.phrase || "Preste muita atenção."],
        word: it.word || (it.words && it.words[0]) || "segredo",
        phrase: it.phrase || (it.phrases && it.phrases[0]) || "Preste muita atenção.",
        levels: it.levels || null,
        phraseLevels: it.phraseLevels || null
      };
      ITEM_HINTS[it.name] = entry;
      ITEM_HINTS_BY_THEME[themeName][it.name] = entry;
    }
    tObj.subCounts = subCounts;
    tObj.famousCount = famousCount;
    tObj.famousSubCounts = famousSubCounts;
    if (tObj.books) {
      tObj.bookCounts = bookCounts;
      tObj.famousBookCounts = famousBookCounts;
    }
    if (tObj.platforms) {
      tObj.platformCounts = platformCounts;
      tObj.famousPlatformCounts = famousPlatformCounts;
    }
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
    if (item.phraseLevels) {
      const order = {
        dificil: ["dificil", "medio", "facil"],
        medio: ["medio", "dificil", "facil"],
        facil: ["facil", "medio", "dificil"]
      }[hintLevel] || ["medio", "dificil", "facil"];
      for (const lv of order) {
        const free = (item.phraseLevels[lv] || []).filter((p) => !excludedHints.includes(p));
        if (free.length) return free[_secureRandIndex(free.length)];
      }
    }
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
