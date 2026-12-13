/* ==========================================================================
   ECHOES DESIGN LAB — Dados Fictícios Representativos (Echoes v2.0.1 · Fase 2)
   Apenas demonstrativo visual; sem regras mecânicas de produção.
   ========================================================================== */

window.ECHOES_LAB_DATA = (function () {
  const ATTRIBUTES = [
    { id: "physical", label: "Físico", short: "FÍS", description: "Força, resistência, vigor e limiares físicos." },
    { id: "reflexes", label: "Reflexos", short: "REF", description: "Agilidade, coordenação, Defesa Física e iniciativa." },
    { id: "intellect", label: "Intelecto", short: "INT", description: "Raciocínio, análise, tecnologia, medicina e saber." },
    { id: "presence", label: "Presença", short: "PRE", description: "Autoridade, persuasão, enganação e postura social." },
    { id: "spirit", label: "Espírito", short: "ESP", description: "Força de vontade, canalização, Defesa Mental e limiares mentais." }
  ];

  // Ordem alfabética oficial em pt-BR
  const SKILLS = [
    { id: "melee", label: "Armas Brancas", attr: "physical", attrShort: "FÍS" },
    { id: "athletics", label: "Atletismo", attr: "physical", attrShort: "FÍS" },
    { id: "channeling", label: "Canalização", attr: "spirit", attrShort: "ESP" },
    { id: "unarmed", label: "Combate Desarmado", attr: "physical", attrShort: "FÍS" },
    { id: "knowledge", label: "Conhecimento", attr: "intellect", attrShort: "INT" },
    { id: "stealth", label: "Furtividade", attr: "reflexes", attrShort: "REF" },
    { id: "influence", label: "Influência", attr: "presence", attrShort: "PRE" },
    { id: "investigation", label: "Investigação", attr: "intellect", attrShort: "INT" },
    { id: "medicine", label: "Medicina", attr: "intellect", attrShort: "INT" },
    { id: "perception", label: "Percepção", attr: "reflexes", attrShort: "REF" },
    { id: "piloting", label: "Pilotagem", attr: "reflexes", attrShort: "REF" },
    { id: "ranged", label: "Pontaria", attr: "reflexes", attrShort: "REF" },
    { id: "survival", label: "Sobrevivência", attr: "physical", attrShort: "FÍS" },
    { id: "deception", label: "Subterfúgio", attr: "presence", attrShort: "PRE" },
    { id: "technology", label: "Tecnologia", attr: "intellect", attrShort: "INT" }
  ];

  const LEVEL_BUDGETS = {
    1: { attr: 12, skill: 18, maxAttr: 4, maxSkill: 4, maxCreationAttr: 4, allowSkillFive: false, maxSkillsAtFour: 1 },
    2: { attr: 13, skill: 20, maxAttr: 4, maxSkill: 4, allowSkillFive: false },
    3: { attr: 13, skill: 22, maxAttr: 4, maxSkill: 4, allowSkillFive: false },
    4: { attr: 14, skill: 24, maxAttr: 4, maxSkill: 5, allowSkillFive: true },
    5: { attr: 14, skill: 26, maxAttr: 4, maxSkill: 5, allowSkillFive: true },
    6: { attr: 15, skill: 28, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    7: { attr: 15, skill: 30, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    8: { attr: 16, skill: 32, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    9: { attr: 16, skill: 34, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    10: { attr: 17, skill: 36, maxAttr: 5, maxSkill: 5, allowSkillFive: true }
  };

  // Baseline v2.1.0 (tabela anterior: L10 = 18 ATR, rank 5 liberado no Nível 2)
  const LEVEL_BUDGETS_V2 = {
    1: { attr: 12, skill: 18, maxAttr: 4, maxSkill: 4, maxCreationAttr: 4, allowSkillFive: false, maxSkillsAtFour: 1 },
    2: { attr: 12, skill: 20, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    3: { attr: 13, skill: 22, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    4: { attr: 13, skill: 24, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    5: { attr: 14, skill: 26, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    6: { attr: 15, skill: 28, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    7: { attr: 15, skill: 30, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    8: { attr: 16, skill: 32, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    9: { attr: 17, skill: 34, maxAttr: 5, maxSkill: 5, allowSkillFive: true },
    10: { attr: 18, skill: 36, maxAttr: 5, maxSkill: 5, allowSkillFive: true }
  };

  const DIFFICULTIES_V2 = [
    { value: 8, label: "Fácil (8)" },
    { value: 11, label: "Padrão (11)" },
    { value: 14, label: "Difícil (14)" },
    { value: 17, label: "Extrema (17)" },
    { value: 20, label: "Lendária (20)" },
    { value: 23, label: "Sobrenatural (23)" }
  ];

  const DIFFICULTIES_V3 = [
    { value: 8, label: "Trivial (8)" },
    { value: 10, label: "Fácil (10)" },
    { value: 12, label: "Simples (12)" },
    { value: 14, label: "Moderada (14)" },
    { value: 16, label: "Desafiadora (16)" },
    { value: 18, label: "Difícil (18)" },
    { value: 20, label: "Muito difícil (20)" },
    { value: 22, label: "Extrema (22)" },
    { value: 24, label: "Extraordinária (24)" },
    { value: 26, label: "Sobrenatural (26)" },
    { value: 30, label: "Lendária (30+)" }
  ];

  const PASSIVE_COMPETENCIES = [
    { id: "poise", label: "Traquejo", attr: "presence", skill: "influence", formula: "Presença + Influência", purpose: "Desenvoltura e competência social." },
    { id: "erudition", label: "Erudição", attr: "intellect", skill: "knowledge", formula: "Intelecto + Conhecimento", purpose: "Cultura geral e repertório intelectual." },
    { id: "awareness", label: "Atenção", attr: "reflexes", skill: "perception", formula: "Reflexos + Percepção", purpose: "Percepção passiva do ambiente." }
  ];

  const PASSIVE_SCALE = [
    { min: 0, max: 0, range: "0", label: "Inexistente" },
    { min: 1, max: 2, range: "1–2", label: "Rudimentar" },
    { min: 3, max: 4, range: "3–4", label: "Básica" },
    { min: 5, max: 6, range: "5–6", label: "Competente" },
    { min: 7, max: 8, range: "7–8", label: "Excepcional" },
    { min: 9, max: 10, range: "9–10", label: "Magistral" },
    { min: 11, max: Infinity, range: "11+", label: "Extra-humana" }
  ];

  const GIFT_ORIGINS = [
    { id: "innate", label: "Inato" },
    { id: "pact", label: "Pacto" },
    { id: "relic", label: "Relíquia" },
    { id: "magic", label: "Magia" },
    { id: "cbq", label: "CBQ — Treinamento Extraordinário" },
    { id: "tech", label: "Tecnologia Anômala" }
  ];

  const VULNERABILITY_TIERS = {
    vulnerable: 2,
    severe: 4,
    extreme: 4
  };

  const MINIMUM_LR_V31 = 2;

  const AFFINITY_ORIGINS = [
    { id: "equipment", label: "Equipamento" },
    { id: "natural", label: "Natural / Manual" },
    { id: "supernatural", label: "Sobrenatural / Manifestação" }
  ];

  const AFFINITY_NATURES = [
    { id: "physical", label: "Física" },
    { id: "mental", label: "Mental" },
    { id: "both", label: "Ambas" }
  ];

  const AFFINITY_KINDS = [
    { id: "protection", label: "Proteção" },
    { id: "vulnerable", label: "Vulnerável (−2)" },
    { id: "severe", label: "Severa (−4)" },
    { id: "extreme", label: "Extrema (−4 / ×2)" },
    { id: "immune", label: "Imunidade" }
  ];

  const MENTAL_AFFLICTIONS = [
    { id: 1, name: "Histeria Contida", desc: "Sob tensão severa, reage com decisões precipitadas e dificuldade de manter silêncio tático." },
    { id: 4, name: "Paranoia Tática", desc: "Desconfia até de aliados próximos; não aceita bônus cooperativos sem verificação prévia." },
    { id: 9, name: "Dissociação Fria", desc: "Desconecta-se emocionalmente do risco; −1 em testes sociais baseados em empatia." }
  ];

  const AMMO_CATEGORIES = Object.freeze({
    light: "Munição Leve",
    heavy: "Munição Pesada",
    shells: "Cartuchos",
    rifle: "Munição de Rifle",
    precision: "Munição de Precisão",
    bolts: "Virotes",
    cells: "Células / Reservatórios"
  });

  const AMMO_SPECIAL_TYPES = Object.freeze({
    conventional: "Convencional",
    silver: "Prata",
    coldIron: "Ferro Frio",
    consecrated: "Consagrada",
    enchanted: "Encantada",
    exorcist: "Exorcista",
    incendiary: "Incendiária",
    cryogenic: "Criogênica",
    antimagic: "Antimagia",
    armorPiercing: "Penetrante"
  });

  const SURFACES = [
    { id: "pc", label: "Ficha PC (4 Abas)", code: "ACTOR-PC", defaultW: 960, defaultH: 780 },
    { id: "npc", label: "Ficha NPC", code: "ACTOR-NPC", defaultW: 720, defaultH: 780 },
    { id: "manifestation", label: "Manifestação", code: "ITEM-MAN", defaultW: 720, defaultH: 780 },
    { id: "chat", label: "Chat & Combate", code: "CHAT-LOG", defaultW: 320, defaultH: 780 },
    { id: "duel", label: "Arena de Duelos", code: "DUEL-10M", defaultW: 960, defaultH: 760 },
    { id: "tactical", label: "Painel Tático", code: "TAC-OPS", defaultW: 860, defaultH: 760 },
    { id: "dialogs", label: "Diálogos Auxiliares", code: "DIALOG-V2", defaultW: 640, defaultH: 720 }
  ];

  const THEMES = {
    tactical: {
      id: "tactical",
      name: "Tactical Intelligence (Aprovada)",
      shortName: "Tactical Intelligence",
      tag: "Aprovada · Radar no Topo · Densidade Padrão",
      defaultAccent: "#c82333",
      summary: "Console operacional em Ink-Graphite, IBM Plex Sans + Mono, cantoneiras técnicas, PV segmentado e acento carmesim cirúrgico."
    },
    current: {
      id: "current",
      name: "Atual (v2.1.0)",
      shortName: "Atual v2.1.0",
      tag: "Baseline de produção",
      defaultAccent: "#b51f30",
      summary: "Reprodução fiel da interface atual do Echoes v2.1.0 para comparação direta."
    },
    archive: {
      id: "archive",
      name: "Classified Archive",
      shortName: "Classified Archive",
      tag: "Referência Fase 1",
      defaultAccent: "#a81d2c",
      summary: "Dossiê confidencial britânico em carvão quente com Newsreader + Plex."
    },
    modern: {
      id: "modern",
      name: "Modern Operations",
      shortName: "Modern Operations",
      tag: "Referência Fase 1",
      defaultAccent: "#be2032",
      summary: "Terminal contemporâneo em grafite neutro com Plus Jakarta Sans + JetBrains Mono."
    }
  };

  const ACCENT_PRESETS = [
    { id: "tactical", label: "Vermelho Tático", hex: "#c82333", bright: "#e64050" },
    { id: "mi13", label: "Sangue MI13", hex: "#b51f30", bright: "#e03849" },
    { id: "archive", label: "Carmim Lacrado", hex: "#9e1c2b", bright: "#c93848" },
    { id: "amber", label: "Âmbar Alerta", hex: "#b87424", bright: "#d99843" },
    { id: "steel", label: "Aço Frio", hex: "#2d6a8a", bright: "#4b92b8" }
  ];

  const WINDOW_PRESETS = [
    { id: "min", label: "Mínima (680×560)", width: 680, height: 560 },
    { id: "compact", label: "Compacta (780×680)", width: 780, height: 680 },
    { id: "standard", label: "Padrão (960×780)", width: 960, height: 780 },
    { id: "ref", label: "Referência (1090×780)", width: 1090, height: 780 },
    { id: "wide", label: "Ampla (1140×820)", width: 1140, height: 820 }
  ];

  const COMPONENTS = {
    "CMP-WIN-01": { name: "Moldura da Janela (ApplicationV2)", zone: "Janela", notes: "Barra de título simulada do Foundry v14 com código operacional e controles de janela." },
    "CMP-HDR-01": { name: "Bloco de Identidade & Retrato", zone: "Cabeçalho PC", notes: "Retrato clicável, tag MI13/C.O.P.S., nome editável e metadados (Afiliação, Divisão, Patente)." },
    "CMP-HDR-02": { name: "Pontos de Determinação (PD)", zone: "Cabeçalho PC", notes: "3 pips clicáveis (0–3), contador tabular e atalho de painel de Determinação." },
    "CMP-HDR-03": { name: "Economia da Rodada & Ações Rápidas", zone: "Cabeçalho PC", notes: "Toggles Ação/Movimento/Reação + atalhos Rolagem Rápida, Tática, Duelo e Iniciativa." },
    "CMP-HDR-04": { name: "Perfis Defensivos (Físico & Mental · 6+6)", zone: "Cabeçalho PC", notes: "Dois módulos simétricos (6+6 colunas) exibindo Defesa, LR, LR Crítico e pílulas de sublimiares por tipo de dano." },
    "CMP-RES-01": { name: "Reserva de Pontos de Vida (PV)", zone: "Resistência", notes: "PV unificados Modelo C com células táticas (≤10) ou barra compacta (>10), −/+ e recuperar." },
    "CMP-RES-02": { name: "Guarda Alta / Guarda Aberta", zone: "Resistência", notes: "Alternador tático da Guarda com contraste semântico imediato." },
    "CMP-RES-03": { name: "Status & Death Save (2 Linhas)", zone: "Resistência", notes: "Botão de Status (Ativo/Incapacitado/Morto) e Death Save com contadores inline em Incapacitado." },
    "CMP-RES-04": { name: "Faixa de Sequelas Ativas", zone: "Resistência", notes: "Lista de sequelas (−2 não cumulativo) com origem, atributo, descrição, recuperar e excluir." },
    "CMP-NAV-01": { name: "Barra de 4 Abas Principais", zone: "Navegação PC", notes: "Exatamente 4 abas (Bio, Atributos e Skills, Dons, Inventário); LIMITED restringe à Bio." },
    "CMP-STS-01": { name: "Barra de Nível, Criação e Orçamentos", zone: "Atributos e Skills", notes: "Stepper de Nível (1–10), tetos de rank, Modo Criação, orçamentos de Atributos/Skills e alertas." },
    "CMP-STS-02": { name: "Painel dos 5 Atributos", zone: "Atributos e Skills", notes: "Físico, Reflexos, Intelecto, Presença e Espírito com stepper e gatilho de teste 2d6." },
    "CMP-STS-03": { name: "Radar Pentagonal (Topo)", zone: "Atributos e Skills", notes: "Radar SVG no topo da coluna esquerda (escala 0–5 ou expandida com anel tracejado)." },
    "CMP-STS-04": { name: "Lista das 15 Skills", zone: "Atributos e Skills", notes: "15 Skills ordenadas em pt-BR com barras de nível 0–5, bônus total, stepper e rolagem." },
    "CMP-STS-05": { name: "Competências Passivas (Traquejo / Erudição / Atenção)", zone: "Atributos e Skills", notes: "Indicadores narrativos derivados (valor + classificação) com tooltip de fórmula e escala." },
    "CMP-STS-06": { name: "Vantagem Tática & Análise Tática", zone: "Atributos e Skills", notes: "Bônus ativo (+0/+2/+3), botão Realizar Análise, remoção e controle manual do GM." },
    "CMP-GFT-00": { name: "Orçamento Compartilhado de Graus", zone: "Aba Dons", notes: "Orçamento global de Graus configurável pelo GM, independente do nível do personagem." },
    "CMP-BIO-01": { name: "Identificação Operacional (Bio)", zone: "Aba Bio", notes: "Codinome, idade, afiliação, divisão, patente, origem, ocupação e nota de retrato." },
    "CMP-BIO-02": { name: "Perfil Comportamental & Cicatrizes", zone: "Aba Bio", notes: "Aparência, personalidade e campo dedicado de Cicatrizes Permanentes." },
    "CMP-BIO-03": { name: "Histórico e Notas de Campo", zone: "Aba Bio", notes: "Narrativa longa e anotações de investigação de sessão." },
    "CMP-GFT-01": { name: "Resumo de Efeitos Ativos & Ataque Adicional", zone: "Aba Dons", notes: "Pills consolidadas de bônus ativos, efeitos suprimidos e controle de Ataque Adicional (1/cena)." },
    "CMP-GFT-02": { name: "Cartão de Dom (7 Campos + PM)", zone: "Aba Dons", notes: "Dom expansível com orçamento 3×Grau PM, separação de ações (estado/navegação/destrutivo) e 7 campos." },
    "CMP-GFT-03": { name: "Lista de Manifestações Irmãs", zone: "Aba Dons", notes: "Manifestações vinculadas com custo PM, modo de ativação, tags de efeito, chips de dimensões e botão Usar/Atacar." },
    "CMP-INV-01": { name: "Dropzone de Compêndios", zone: "Aba Inventário", notes: "Área de arraste + atalhos diretos para Arsenal, Armaduras e Equipamentos." },
    "CMP-INV-02": { name: "Lista de Armas (Hierarquia de Combate)", zone: "Aba Inventário", notes: "Microbarra segmentada de CAP (3px), botão compacto de recarga (refresh-cw) com reserva compartilhada no inventário e CTA primário Disparar/Atacar." },
    "CMP-INV-03": { name: "Armaduras & Equipamentos", zone: "Aba Inventário", notes: "Armaduras com bônus de LR Físico/Mental e equipamentos com stepper de quantidade." },
    "CMP-NPC-01": { name: "Cabeçalho Herói NPC (v3.1)", zone: "Ficha NPC", notes: "Retrato, nome, tipo/categoria, Iniciativa rolável e configuração GM (sem fórmula PC de Lucidez)." },
    "CMP-NPC-02": { name: "Microbarras VIT & LUC (3px)", zone: "Ficha NPC", notes: "Microbarras segmentadas de 3px (vermelho VIT, roxo LUC) com segmentos consumidos escurecidos e controles compactos." },
    "CMP-NPC-03": { name: "Defesas & Limiares NPC (4 Cards)", zone: "Ficha NPC", notes: "DEF Fís, DEF Men, LR Fís e LR Men com pílulas coloridas de sublimiares por tipo de dano." },
    "CMP-NPC-04": { name: "Painel Operacional NPC (2×3)", zone: "Ficha NPC", notes: "Ação, Movimento, Reação, Guarda (clique direito GM = Inquebrável), Incapacitado e Death Save." },
    "CMP-NPC-05": { name: "Sequelas Compactas NPC", zone: "Ficha NPC", notes: "Chips diferenciados (Física/Mental) com localização, descrição, categoria e penalidade; sem mapa corporal." },
    "CMP-NPC-06": { name: "Aba Principal NPC (Ataques & Testes)", zone: "Ficha NPC", notes: "Ataques com dano/LET/ícone canônico, suporte a munição segmentada, capacidades e testes notáveis." },
    "CMP-NPC-07": { name: "Aba Dons NPC", zone: "Ficha NPC", notes: "Dons e Manifestações vinculadas/independentes sem restrições de orçamento de PC." },
    "CMP-NPC-08": { name: "Aba Proteções NPC", zone: "Ficha NPC", notes: "Proteções, Vulnerabilidades (Normal/Severa/Extrema) e Imunidades com pílulas clicáveis e sync imediato no cabeçalho." },
    "CMP-NPC-09": { name: "Aba Inventário NPC", zone: "Ficha NPC", notes: "Exclusivamente equipamentos, armas, armaduras e munições; sem Dons ou Manifestações." },
    "CMP-NPC-10": { name: "Aba Descrição & Cicatrizes NPC", zone: "Ficha NPC", notes: "Descrição pública, notas GM privadas e Cicatrizes Permanentes sem penalidades mecânicas." },
    "CMP-MAN-01": { name: "Configuração Base da Manifestação", zone: "Editor Manifestação", notes: "Dom Pai, custo PM, status Ativo, ativação, usos por cena e descrição." },
    "CMP-MAN-02": { name: "Instâncias de Efeitos (33 Tipos)", zone: "Editor Manifestação", notes: "Cards de efeito com badge de automação integrado à paleta Tactical e campos contextuais." },
    "CMP-MAN-03": { name: "6 Dimensões & Calculadora de PM", zone: "Editor Manifestação", notes: "Alcance, Área, Duração, Ativação, Controle, Versatilidade + calculadora consultiva com botão Aplicar PM." },
    "CMP-CHT-01": { name: "Card de Ataque e Dano (Split Button)", zone: "Chat & Combate", notes: "Card completo em 276px com alvo, LR/Debil., 2d6, Shifts/Letalidade, dano e split button + engrenagem." },
    "CMP-CHT-02": { name: "Card de Teste 2d6 & Crítico", zone: "Chat & Combate", notes: "Rolagem 2d6 com destaque de crítico natural (6,6), breakdown tabular e reroll com 1 PD." },
    "CMP-CHT-03": { name: "Card de Death Save 1d20 in-place", zone: "Chat & Combate", notes: "Fluxo Pendente → Registrar ou Rerrolar (2 PD) diretamente no chat." },
    "CMP-DUE-01": { name: "Barra de Comando do Duelo (GM)", zone: "Arena de Duelos", notes: "Ações de visibilidade/chat separadas visualmente da ação destrutiva Novo Duelo." },
    "CMP-DUE-02": { name: "Painel de Duelista (10 Momentum + Tensão)", zone: "Arena de Duelos", notes: "Trilha calibrada de 10 Momentum com marcos +1 (3) e +2 (5), Tensão 0/6 e escolhas secretas." },
    "CMP-DUE-03": { name: "Histórico Narrativo das Trocas", zone: "Arena de Duelos", notes: "Registro estruturado de vencedor, placar, posturas, apostas e resumo narrativo." },
    "CMP-TAC-01": { name: "Lista de Combatentes & Economia A/M/R", zone: "Painel Tático", notes: "Turno ativo, badges de Flanco, toggles A/M/R e ações Corrida / Recuo." },
    "CMP-TAC-02": { name: "Engajamentos, AoO & Faixas Abstratas", zone: "Painel Tático", notes: "Controles explícitos de engajamento A⇄B, Ataque de Oportunidade e distâncias abstratas." },
    "CMP-DLG-01": { name: "Diálogo de Rolagem de Teste 2d6", zone: "Diálogos", notes: "Seleção de Atributo/Skill/Dificuldade, Manifestações, Sequela e prévia única de fórmula." },
    "CMP-DLG-02": { name: "Diálogo de Ataque Contextual", zone: "Diálogos", notes: "Hierarquia separando Risco Alto (Inconsequente) de flags situacionais + prévia Ataque/Dano." },
    "CMP-DLG-03": { name: "Biblioteca de 33 Efeitos (Picker)", zone: "Diálogos", notes: "Busca instantânea, filtros por categoria, seleção múltipla e badges de automação coerentes." },
    "CMP-DLG-04": { name: "Diálogo de Análise Tática", zone: "Diálogos", notes: "Teste 2d6 + Intelecto + Skill, dificuldade, beneficiário (próprio/aliado) e prévia da fórmula." },
    "CMP-PRT-01": { name: "Seção Proteções (Aba Proteções)", zone: "Aba Proteções", notes: "Afinidades de Proteção consolidadas por maior valor e escopo (Física/Mental/Ambas)." },
    "CMP-PRT-02": { name: "Seção Vulnerabilidades (Aba Proteções)", zone: "Aba Proteções", notes: "Vulnerabilidades (−2 / −4 / Extrema) exibidas com ícone/cor do tipo de dano." },
    "CMP-PRT-03": { name: "Seção Imunidades (Aba Proteções)", zone: "Aba Proteções", notes: "Imunidades por tag de dano (ou ataque completo) que sobrepõem bônus e penalidades." }
  };

  function createScenarios() {
    const baseBio = {
      alias: "Espectro-04",
      age: "31",
      origin: "Londres, Reino Unido",
      occupation: "Investigadora de Fenômenos Cronais",
      portraitNotes: "Sobretudo grafite, cicatriz discreta no pulso direito, crachá MI13.",
      appearance: "Postura contida, olhar atento e expressão analítica mesmo sob pressão. Carrega caderno de campo codificado e coldre axilar discreto.",
      personality: "Metódica, cética diante de soluções fáceis e protetora com civis expostos a anomalias. Prefere informação precisa antes de puxar o gatilho.",
      permanentScars: "Marca fria de ressonância temporal no antebraço esquerdo (Incidente de Whitechapel, 2024).",
      history: "Recrutada pela Seção IV da MI13 após conter sozinha um eco residual em uma estação desativada do metrô londrino. Atua em operações conjuntas com a C.O.P.S. desde o ano passado.",
      notes: "Contatos ativos: Dra. Elaine Brooks (Necrotério Forense) · Informante 'Corvo' (Docas de Greenwich)."
    };

    const baseGifts = [
      {
        id: "gift-cbq",
        name: "Doutrina CBQ — Passo Zero",
        origin: "cbq",
        originLabel: "CBQ — Treinamento Extraordinário",
        degree: 2,
        active: true,
        expanded: true,
        concept: "Arte marcial operativa da MI13 que extrai feitos extra-humanos por disciplina, respiração e domínio corporal.",
        domain: "Pilares: Potência · Velocidade · Fortificação · Percepção · Controle.",
        limitations: "Exige postura desimpedida; anulada sob imobilização total.",
        price: "Exaustão muscular severa ao encerrar combates prolongados.",
        manifestations: [
          {
            id: "man-cbq-1",
            name: "Cadência Cinética",
            pmCost: 3,
            active: true,
            activation: "passive",
            activationLabel: "Passiva",
            activationCat: "passive",
            usesRemaining: 0,
            usesPerScene: 0,
            isSupernaturalAttack: false,
            description: "Pilares Velocidade + Controle: encadeia golpe ou disparo adicional com −2 no acerto.",
            effects: [{ id: "ecbq1", label: "Ataque Adicional · −2 no acerto", status: "automated" }],
            dimensions: [{ key: "Alcance", val: "Pessoal" }, { key: "Duração", val: "Instantânea" }]
          },
          {
            id: "man-cbq-2",
            name: "Impacto de Ruptura",
            pmCost: 3,
            active: true,
            activation: "action",
            activationLabel: "Ação Principal",
            activationCat: "active",
            usesRemaining: 0,
            usesPerScene: 0,
            isSupernaturalAttack: true,
            description: "Pilares Potência + Percepção: golpe concentrado em ponto estrutural (2d6+2 Físico, Letalidade 5).",
            effects: [{ id: "ecbq2", label: "Ataque Sobrenatural · Físico", status: "automated" }],
            dimensions: [{ key: "Alcance", val: "Imediata" }, { key: "Área", val: "Alvo Único" }]
          }
        ]
      },
      {
        id: "gift-2",
        name: "Selo de Contenção Etérea",
        origin: "relic",
        originLabel: "Relíquia",
        degree: 1,
        active: true,
        expanded: false,
        concept: "Anel de prata industrial gravado com matrizes de isolamento da Seção IV.",
        domain: "Disrupção de entidades incorpóreas e disparos de pulso etéreo.",
        limitations: "Precisa tocar o anel com a mão livre para canalizar.",
        price: "Temperatura local cai abruptamente; vidros próximos embaçam.",
        manifestations: [
          {
            id: "man-3",
            name: "Pulso de Ruptura",
            pmCost: 3,
            active: true,
            activation: "action",
            activationLabel: "Ação Principal",
            activationCat: "active",
            usesRemaining: 0,
            usesPerScene: 0,
            isSupernaturalAttack: true,
            description: "Disparo focado de energia de contenção (2d6+1 Mental, Letalidade 5, Curta).",
            effects: [
              { id: "e4", label: "Ataque Sobrenatural · Mental", status: "automated" },
              { id: "e5", label: "Anular Proteção Anômala", status: "partial" }
            ],
            dimensions: [
              { key: "Alcance", val: "Curta" },
              { key: "Área", val: "Alvo Único" }
            ]
          }
        ]
      },
      {
        id: "gift-3",
        name: "Juramento da Lanterna Cinza",
        origin: "pact",
        originLabel: "Pacto",
        degree: 2,
        active: true,
        expanded: false,
        concept: "Acordo selado com o Vigia do Umbral em troca de percepção liminar.",
        domain: "Vigilância mental e leitura de intenções hostis.",
        limitations: "Nunca pode mentir diretamente a quem conhece seu nome verdadeiro.",
        price: "Insônia recorrente e sombras que se alongam na periferia da visão.",
        manifestations: [
          {
            id: "man-4",
            name: "Voz do Limiar",
            pmCost: 4,
            active: true,
            activation: "passive",
            activationLabel: "Passiva",
            activationCat: "passive",
            usesRemaining: 0,
            usesPerScene: 0,
            isSupernaturalAttack: false,
            description: "Reforça Defesa Mental (+1) e LR Mental (+1) contra intrusões psíquicas.",
            effects: [
              { id: "e6", label: "Ampliar Defesa · Menor (+1)", status: "automated" },
              { id: "e7", label: "Fortalecer Limiares · Menor (+1)", status: "automated" }
            ],
            dimensions: [{ key: "Alcance", val: "Pessoal" }, { key: "Duração", val: "Contínua" }]
          }
        ]
      },
      {
        id: "gift-4",
        name: "Liturgia Geométrica",
        origin: "magic",
        originLabel: "Magia",
        degree: 1,
        active: true,
        expanded: false,
        concept: "Traçado rápido de sigilos herméticos da Tradição de Londres.",
        domain: "Selamento de passagens e estabilização de anomalias locais.",
        limitations: "Requer giz ritualístico ou superfície metálica riscável.",
        price: "Calafrio súbito e cheiro de ozônio por alguns minutos.",
        manifestations: [
          {
            id: "man-5",
            name: "Círculo de Estase",
            pmCost: 3,
            active: true,
            activation: "action",
            activationLabel: "Ação Principal",
            activationCat: "active",
            usesRemaining: 0,
            usesPerScene: 0,
            isSupernaturalAttack: false,
            description: "Cria barreira discreta contra manifestações menores até o fim da cena.",
            effects: [{ id: "e8", label: "Impor Condição · Contenção", status: "partial" }],
            dimensions: [{ key: "Alcance", val: "Curta" }, { key: "Área", val: "Zona" }]
          }
        ]
      }
    ];

    const baseInventory = {
      weapons: [
        {
          id: "w1",
          name: "Pistola de Serviço 9mm",
          category: "firearm",
          attrShort: "REF",
          skillLabel: "Pontaria",
          attackBonus: 5,
          damage: "2d6 + 1",
          damageTags: ["BA"],
          lethality: 5,
          range: "Média",
          sizeNote: "Arma Curta",
          equipped: true,
          ammo: {
            usesAmmo: true,
            category: "light",
            current: 0,
            max: 5,
            loadedSnapshot: null
          }
        },
        {
          id: "w2",
          name: "Submetralhadora Compacta",
          category: "firearm",
          attrShort: "REF",
          skillLabel: "Pontaria",
          attackBonus: 5,
          damage: "2d6 + 2",
          damageTags: ["BA"],
          lethality: 5,
          range: "Média",
          sizeNote: "Arma Curta",
          equipped: true,
          ammo: {
            usesAmmo: true,
            category: "light",
            current: 4,
            max: 4,
            loadedSnapshot: {
              sourceItemId: "g-ammo-light",
              name: "Munição Leve",
              category: "light",
              specialType: "conventional"
            }
          }
        },
        {
          id: "w3",
          name: "Espingarda Tática",
          category: "firearm",
          attrShort: "REF",
          skillLabel: "Pontaria",
          attackBonus: 5,
          damage: "3d6",
          damageTags: ["BA"],
          lethality: 6,
          range: "Curta",
          sizeNote: "Arma Longa",
          equipped: true,
          ammo: {
            usesAmmo: true,
            category: "shells",
            current: 1,
            max: 4,
            loadedSnapshot: {
              sourceItemId: "g-ammo-shells",
              name: "Cartuchos (Prata)",
              category: "shells",
              specialType: "silver"
            }
          }
        },
        {
          id: "w4",
          name: "Faca de Campo MI13",
          category: "melee",
          attrShort: "FÍS",
          skillLabel: "Armas Brancas",
          attackBonus: 5,
          damage: "2d6",
          damageTags: ["CO", "PE"],
          lethality: 4,
          range: "Imediata",
          sizeNote: "",
          equipped: true,
          ammo: { usesAmmo: false }
        }
      ],
      armors: [
        { id: "a1", name: "Colete Balístico Subdérmico MI13", physLr: 2, mentLr: 0, coverage: "Balístico · Impacto", equipped: true },
        { id: "a2", name: "Sobretudo de Malha Isolante", physLr: 1, mentLr: 1, coverage: "Sobrenatural · Mental", equipped: false }
      ],
      gears: [
        {
          id: "g-ammo-light",
          name: "Munição Leve",
          qty: 2,
          category: "Munição",
          note: "Reserva compartilhada · Pistolas e Submetralhadoras",
          equipped: false,
          ammo: { isAmmo: true, category: "light", specialType: "conventional" }
        },
        {
          id: "g-ammo-shells",
          name: "Cartuchos (Prata)",
          qty: 2,
          category: "Munição",
          note: "Munição especial · Propriedade Prata",
          equipped: false,
          ammo: { isAmmo: true, category: "shells", specialType: "silver" }
        },
        { id: "g1", name: "Kit Forense de Campo", qty: 1, category: "Investigação", note: "Luminol, espectroscópio portátil", equipped: true },
        { id: "g2", name: "Rádio Criptografado C.O.P.S.", qty: 1, category: "Comunicação", note: "Canal seguro MI13", equipped: true },
        { id: "g3", name: "Ampola de Estabilização", qty: 2, category: "Médico", note: "Uso em campo (Medicina)", equipped: false }
      ]
    };

    const baseAlly = {
      id: "ally",
      name: "Marcus Cole",
      dossierCode: "COPS-0512-MC",
      affiliation: "C.O.P.S.",
      division: "Operações de Campo",
      rank: "Especialista Tático",
      level: 4,
      creationMode: false,
      limitedPreview: false,
      pd: 2,
      pdMax: 3,
      resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
      attributes: { physical: 3, reflexes: 3, intellect: 2, presence: 3, spirit: 2 },
      skills: {
        melee: 2, athletics: 2, channeling: 0, unarmed: 2, knowledge: 1,
        stealth: 2, influence: 3, investigation: 2, medicine: 1, perception: 3,
        piloting: 1, ranged: 3, survival: 1, deception: 1, technology: 0
      },
      bonuses: {
        defPhysGift: 0, defMentGift: 0, lrPhysArmor: 2, lrPhysGift: 0,
        lrMentArmor: 0, lrMentGift: 0, initBonusExtra: 0, hpGiftBonus: 0, hpGmBonus: 0
      },
      hpValue: 5,
      guardHigh: true,
      status: "active",
      downed: false,
      deathSaves: { successes: 0, failures: 0, stabilized: false, dead: false },
      tacticalAdvantage: 0,
      giftDegreeBudget: 5,
      lucidity: { value: 7, max: 8 },
      mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
      unbreakableGuard: false,
      defensiveAffinities: [
        { id: "af-ally-1", name: "Placa Balística Padrão", kind: "protection", value: 2, nature: "physical", origin: "equipment", sourceType: "equip", sourceName: "Colete Balístico MI13", active: true, damageTags: ["BA", "CT"] }
      ],
      scars: [],
      sequelas: [],
      pendingInjuries: [],
      bio: { ...structuredClone(baseBio), alias: "Vanguarda-05", age: "34", occupation: "Especialista de Incursão" },
      gifts: [structuredClone(baseGifts[0])],
      inventory: structuredClone(baseInventory)
    };

    const scenariosRaw = {
      veteran: {
        id: "veteran",
        label: "Veterano (Nível 5 · CBQ + Dons)",
        description: "Agente veterana Nível 5 com CBQ, Pacto, Relíquia e Magia, Guarda Alta e Vantagem Tática pronta para teste.",
        ally: structuredClone(baseAlly),
        actor: {
          id: "primary",
          name: "Helena Vance",
          dossierCode: "MI13-0419-HV",
          affiliation: "MI13",
          division: "Seção IV — Ocultismo",
          rank: "Agente de Campo Sênior",
          level: 5,
          creationMode: false,
          limitedPreview: false,
          pd: 2,
          pdMax: 3,
          resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
          attributes: { physical: 3, reflexes: 3, intellect: 3, presence: 2, spirit: 3 },
          skills: {
            melee: 2, athletics: 2, channeling: 2, unarmed: 2, knowledge: 3,
            stealth: 2, influence: 2, investigation: 3, medicine: 1, perception: 3,
            piloting: 0, ranged: 2, survival: 1, deception: 1, technology: 0
          },
          bonuses: {
            defPhysGift: 0, defMentGift: 1, lrPhysArmor: 2, lrPhysGift: 0,
            lrMentArmor: 0, lrMentGift: 1, initBonusExtra: 0, hpGiftBonus: 0, hpGmBonus: 0
          },
          hpValue: 6,
          guardHigh: true,
          status: "active",
          downed: false,
          deathSaves: { successes: 0, failures: 0, stabilized: false, dead: false },
          tacticalAdvantage: 2,
          giftDegreeBudget: 7,
          sequelas: [],
          pendingInjuries: [],
          bio: structuredClone(baseBio),
          gifts: structuredClone(baseGifts),
          inventory: structuredClone(baseInventory)
        }
      },
      rookie: {
        id: "rookie",
        label: "Iniciante (Nível 1 · Criação)",
        description: "Recruta Nível 1 com teto 4/4, 12 Atributos / 18 Skills e 1 Dom Grau 1.",
        ally: structuredClone(baseAlly),
        actor: {
          id: "primary",
          name: "Clara Neves",
          dossierCode: "MI13-1104-CN",
          affiliation: "MI13",
          division: "Análise Forense",
          rank: "Recruta Probatória",
          level: 1,
          creationMode: true,
          limitedPreview: false,
          pd: 3,
          pdMax: 3,
          resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
          attributes: { physical: 2, reflexes: 3, intellect: 3, presence: 2, spirit: 2 },
          skills: {
            melee: 0, athletics: 1, channeling: 1, unarmed: 0, knowledge: 3,
            stealth: 1, influence: 2, investigation: 4, medicine: 2, perception: 2,
            piloting: 0, ranged: 1, survival: 0, deception: 0, technology: 1
          },
          bonuses: {
            defPhysGift: 0, defMentGift: 0, lrPhysArmor: 0, lrPhysGift: 0,
            lrMentArmor: 0, lrMentGift: 0, initBonusExtra: 0, hpGiftBonus: 0, hpGmBonus: 0
          },
          hpValue: 5,
          guardHigh: true,
          status: "active",
          downed: false,
          deathSaves: { successes: 0, failures: 0, stabilized: false, dead: false },
          tacticalAdvantage: 0,
          giftDegreeBudget: 2,
          sequelas: [],
          pendingInjuries: [],
          bio: { ...structuredClone(baseBio), alias: "Arquivo-11", age: "24", occupation: "Perita Forense" },
          gifts: [structuredClone(baseGifts[1])],
          inventory: structuredClone(baseInventory)
        }
      },
      extraordinary: {
        id: "extraordinary",
        label: "Extraordinário (GM · Escala 0–7)",
        description: "Operativo Nível 8 com valores acima do teto convencional, Competência Extra-humana (11+) e Dom Grau 6.",
        ally: structuredClone(baseAlly),
        actor: {
          id: "primary",
          name: "Viktor Cross",
          dossierCode: "MI13-0007-VC",
          affiliation: "MI13",
          division: "Diretoria de Contenção",
          rank: "Operativo Classe-A",
          level: 8,
          creationMode: false,
          limitedPreview: false,
          pd: 3,
          pdMax: 3,
          resources: { mainActionUsed: false, movementUsed: true, reactionUsed: false },
          attributes: { physical: 7, reflexes: 6, intellect: 3, presence: 2, spirit: 4 },
          skills: {
            melee: 5, athletics: 4, channeling: 3, unarmed: 4, knowledge: 2,
            stealth: 2, influence: 1, investigation: 2, medicine: 0, perception: 5,
            piloting: 1, ranged: 3, survival: 2, deception: 0, technology: 0
          },
          bonuses: {
            defPhysGift: 2, defMentGift: 1, lrPhysArmor: 3, lrPhysGift: 1,
            lrMentArmor: 0, lrMentGift: 1, initBonusExtra: 0, hpGiftBonus: 2, hpGmBonus: 4
          },
          hpValue: 11,
          guardHigh: true,
          status: "active",
          downed: false,
          deathSaves: { successes: 0, failures: 0, stabilized: false, dead: false },
          tacticalAdvantage: 3,
          giftDegreeBudget: 10,
          sequelas: [{ id: "seq-ex-1", kind: "mental", affectedAttribute: "presence", description: "Ressonância anômala em olhos e voz" }],
          pendingInjuries: [],
          bio: { ...structuredClone(baseBio), alias: "Diretor-Zero", age: "46", occupation: "Diretor de Contenção" },
          gifts: [
            { ...structuredClone(baseGifts[0]), degree: 6 },
            { ...structuredClone(baseGifts[2]), degree: 2 }
          ],
          inventory: structuredClone(baseInventory)
        }
      },
      overbudget: {
        id: "overbudget",
        label: "Orçamento Excedido (Nível 3)",
        description: "Cenário com Atributos, Skills e Graus de Dons acima do orçamento para validar avisos sem bloqueio.",
        ally: structuredClone(baseAlly),
        actor: {
          id: "primary",
          name: "Arthur Pendelton",
          dossierCode: "COPS-0882-AP",
          affiliation: "C.O.P.S.",
          division: "Resposta Tática",
          rank: "Inspetor Especial",
          level: 3,
          creationMode: false,
          limitedPreview: false,
          pd: 2,
          pdMax: 3,
          resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
          attributes: { physical: 4, reflexes: 3, intellect: 3, presence: 2, spirit: 3 },
          skills: {
            melee: 3, athletics: 2, channeling: 1, unarmed: 2, knowledge: 2,
            stealth: 1, influence: 2, investigation: 3, medicine: 2, perception: 3,
            piloting: 1, ranged: 2, survival: 1, deception: 0, technology: 1
          },
          bonuses: {
            defPhysGift: 0, defMentGift: 1, lrPhysArmor: 2, lrPhysGift: 0,
            lrMentArmor: 0, lrMentGift: 1, initBonusExtra: 0, hpGiftBonus: 0, hpGmBonus: 0
          },
          hpValue: 6,
          guardHigh: true,
          status: "active",
          downed: false,
          deathSaves: { successes: 0, failures: 0, stabilized: false, dead: false },
          tacticalAdvantage: 0,
          giftDegreeBudget: 4,
          sequelas: [],
          pendingInjuries: [],
          bio: { ...structuredClone(baseBio), alias: "Bastião-02", age: "39", occupation: "Inspetor de Resposta Tática" },
          gifts: structuredClone(baseGifts),
          inventory: structuredClone(baseInventory)
        }
      },
      critical: {
        id: "critical",
        label: "Sob Fogo (Incapacitado)",
        description: "Estado extremo de combate: 0 PV, Guarda Aberta, Incapacitado com 1S/2F, 2 Sequelas e ferimento pendente.",
        ally: structuredClone(baseAlly),
        actor: {
          id: "primary",
          name: "Arthur Pendelton",
          dossierCode: "COPS-0882-AP",
          affiliation: "C.O.P.S.",
          division: "Resposta Tática",
          rank: "Inspetor Especial",
          level: 4,
          creationMode: false,
          limitedPreview: false,
          pd: 1,
          pdMax: 3,
          resources: { mainActionUsed: true, movementUsed: false, reactionUsed: true },
          attributes: { physical: 3, reflexes: 2, intellect: 3, presence: 2, spirit: 3 },
          skills: {
            melee: 3, athletics: 2, channeling: 0, unarmed: 2, knowledge: 2,
            stealth: 1, influence: 2, investigation: 3, medicine: 2, perception: 2,
            piloting: 1, ranged: 2, survival: 1, deception: 0, technology: 1
          },
          bonuses: {
            defPhysGift: 0, defMentGift: 0, lrPhysArmor: 2, lrPhysGift: 0,
            lrMentArmor: 0, lrMentGift: 0, initBonusExtra: 0, hpGiftBonus: 0, hpGmBonus: 0
          },
          hpValue: 0,
          guardHigh: false,
          status: "incapacitated",
          downed: true,
          deathSaves: { successes: 1, failures: 2, stabilized: false, dead: false },
          tacticalAdvantage: 2,
          giftDegreeBudget: 5,
          sequelas: [
            { id: "seq-1", kind: "physical", affectedAttribute: "reflexes", description: "Luxação aguda no ombro esquerdo" },
            { id: "seq-2", kind: "mental", affectedAttribute: "intellect", description: "Vertigem cronal persistente" }
          ],
          pendingInjuries: [{ id: "inj-1", source: "Lâmina Etérea", damage: 22 }],
          bio: { ...structuredClone(baseBio), alias: "Bastião-02", age: "39", occupation: "Inspetor de Resposta Tática" },
          gifts: [structuredClone(baseGifts[0]), structuredClone(baseGifts[1])],
          inventory: structuredClone(baseInventory)
        }
      }
    };

    const cloneVeteranBase = (overrides = {}) => ({
      ...structuredClone(scenariosRaw.veteran.actor),
      ...overrides
    });

    const v31Scenarios = {
      v31_no_protections: {
        id: "v31_no_protections",
        label: "v3.1 · Agente sem Proteções",
        description: "Agente de campo sem equipamentos defensivos, vulnerabilidades ou imunidades; LR base limpo sem pílulas.",
        ally: structuredClone(baseAlly),
        actor: cloneVeteranBase({
          name: "Helena Vance",
          bonuses: { defPhysGift: 0, defMentGift: 0, lrPhysArmor: 0, lrPhysGift: 0, lrMentArmor: 0, lrMentGift: 0, initBonusExtra: 0, hpGiftBonus: 0, hpGmBonus: 0 },
          lucidity: { value: 6, max: 6 },
          mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
          unbreakableGuard: false,
          defensiveAffinities: [],
          scars: [{ id: "scar-0", location: "Antebraço esquerdo", kind: "Supernatural", description: "Marca fria de ressonância temporal (Incidente de Whitechapel).", source: "Whitechapel, 2024" }]
        })
      },
      v31_defensive_gear: {
        id: "v31_defensive_gear",
        label: "v3.1 · Equipamento Defensivo",
        description: "Agente com Colete Balístico Subdérmico (+4 BA/CT) e Sobretudo de Malha Isolante (+3 ES/EC/PS).",
        ally: structuredClone(baseAlly),
        actor: cloneVeteranBase({
          lucidity: { value: 7, max: 8 },
          mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
          unbreakableGuard: false,
          defensiveAffinities: [
            { id: "af-eq-1", name: "Colete Balístico Subdérmico MI13", kind: "protection", value: 4, nature: "physical", origin: "equipment", sourceType: "equip", sourceName: "Colete Balístico Subdérmico MI13", active: true, damageTags: ["BA", "CT"] },
            { id: "af-eq-2", name: "Sobretudo de Malha Isolante", kind: "protection", value: 3, nature: "both", origin: "equipment", sourceType: "equip", sourceName: "Sobretudo de Malha Isolante", active: true, damageTags: ["ES", "EC", "PS"] }
          ],
          scars: [{ id: "scar-1", location: "Antebraço esquerdo", kind: "Cronal", description: "Marca fria de ressonância temporal (Incidente de Whitechapel).", source: "Whitechapel, 2024" }]
        })
      },
      v31_overlapping_protections: {
        id: "v31_overlapping_protections",
        label: "v3.1 · Proteções Sobrepostas",
        description: "Múltiplas fontes (Equipamento, Manifestação e Manual GM) incidindo nos mesmos tipos de dano — consolida apenas o maior valor por tag e escopo.",
        ally: structuredClone(baseAlly),
        actor: cloneVeteranBase({
          lucidity: { value: 7, max: 8 },
          mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
          unbreakableGuard: false,
          defensiveAffinities: [
            { id: "af-ov-1", name: "Colete Balístico Subdérmico MI13", kind: "protection", value: 4, nature: "physical", origin: "equipment", sourceType: "equip", sourceName: "Colete Balístico Subdérmico MI13", active: true, damageTags: ["BA", "CT"] },
            { id: "af-ov-2", name: "Campo Cinético de Contenção", kind: "protection", value: 2, nature: "physical", origin: "supernatural", sourceType: "man", sourceName: "Selo de Contenção Etérea", active: true, damageTags: ["BA", "CO", "IG"] },
            { id: "af-ov-3", name: "Voz do Limiar (Escudo Etéreo)", kind: "protection", value: 3, nature: "both", origin: "supernatural", sourceType: "man", sourceName: "Voz do Limiar", active: true, damageTags: ["ES", "EC"] },
            { id: "af-ov-4", name: "Revestimento Ignífugo (Equip.)", kind: "protection", value: 2, nature: "physical", origin: "equipment", sourceType: "equip", sourceName: "Sobretudo de Malha Isolante", active: true, damageTags: ["ES", "IG"] },
            { id: "af-ov-5", name: "Sensibilidade Anômala", kind: "vulnerable", value: 2, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Concessão GM", active: true, damageTags: ["IG"] },
            { id: "af-ov-6", name: "Exposição Psíquica Residual", kind: "vulnerable", value: 2, nature: "mental", origin: "natural", sourceType: "manual", sourceName: "Concessão GM", active: true, damageTags: ["PS"] }
          ],
          scars: [{ id: "scar-ov-1", location: "Antebraço esquerdo", kind: "Cronal", description: "Marca fria de ressonância temporal (Incidente de Whitechapel).", source: "Whitechapel, 2024" }]
        })
      },
      v31_creature_vuln_immune: {
        id: "v31_creature_vuln_immune",
        label: "v3.1 · Criatura (Vuln. & Imunidades)",
        description: "Perfil com múltiplas Proteções, Vulnerabilidades (−2 / −4 / Extrema) e Imunidades simultâneas para validar quebra e densidade de pílulas.",
        ally: structuredClone(baseAlly),
        actor: cloneVeteranBase({
          name: "Sentinela Abissal (Ficha Modelo)",
          dossierCode: "MI13-ANOM-09",
          affiliation: "Anomalia Classe-III",
          division: "Brecha de Greenwich",
          rank: "Entidade Estabilizada",
          level: 7,
          attributes: { physical: 5, reflexes: 4, intellect: 3, presence: 2, spirit: 4 },
          bonuses: { defPhysGift: 1, defMentGift: 1, lrPhysArmor: 0, lrPhysGift: 1, lrMentArmor: 0, lrMentGift: 1, initBonusExtra: 0, hpGiftBonus: 2, hpGmBonus: 2 },
          hpValue: 10,
          lucidity: { value: 13, max: 13 },
          mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
          unbreakableGuard: false,
          defensiveAffinities: [
            { id: "af-cr-1", name: "Carapaça Vítrea", kind: "protection", value: 3, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Anatomia", active: true, damageTags: ["BA", "CO", "PE", "CT"] },
            { id: "af-cr-2", name: "Núcleo Criogênico", kind: "immune", value: 0, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Fisiologia Anômala", active: true, damageTags: ["CR", "TO"] },
            { id: "af-cr-3", name: "Imunidade ao Vazio", kind: "immune", value: 0, nature: "both", origin: "supernatural", sourceType: "manual", sourceName: "Vínculo Abissal", active: true, damageTags: ["NE", "EC"] },
            { id: "af-cr-4", name: "Pavor Solar", kind: "severe", value: 4, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Fraqueza Estrutural", active: true, damageTags: ["IG", "RA"] },
            { id: "af-cr-5", name: "Instabilidade Harmônica", kind: "vulnerable", value: 2, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Fraqueza Estrutural", active: true, damageTags: ["SO", "EL"] },
            { id: "af-cr-6", name: "Fratura Psíquica Extrema", kind: "extreme", value: 4, nature: "mental", origin: "natural", sourceType: "manual", sourceName: "Núcleo Exposto", active: true, damageTags: ["PS", "ES"] }
          ],
          scars: []
        })
      },
      v31_afflicted: {
        id: "v31_afflicted",
        label: "v3.1 · Personagem Aflito",
        description: "Agente que atingiu 0 Lucidez e falhou no Teste de Colapso: sob Aflição ativa (Lucidez 2/6) e Sequela Mental obrigatória.",
        ally: structuredClone(baseAlly),
        actor: cloneVeteranBase({
          name: "Marcus Cole",
          dossierCode: "COPS-0512-MC",
          affiliation: "C.O.P.S.",
          division: "Operações de Campo",
          rank: "Especialista Tático",
          lucidity: { value: 2, max: 6 },
          mentalHealth: {
            affliction: 4,
            afflictionName: "Paranoia Tática",
            afflictionDesc: "Desconfia de transmissões e bônus cooperativos até confirmar identidade; exige 2 LUC para Forçar o Limite (bloqueado em 2 LUC).",
            virtue: false,
            collapsed: false
          },
          unbreakableGuard: false,
          defensiveAffinities: [
            { id: "af-af-1", name: "Colete C.O.P.S. Padrão", kind: "protection", value: 3, nature: "physical", origin: "equipment", sourceType: "equip", sourceName: "Colete C.O.P.S.", active: true, damageTags: ["BA", "CT"] },
            { id: "af-af-2", name: "Mente Fragmentada", kind: "vulnerable", value: 2, nature: "mental", origin: "natural", sourceType: "manual", sourceName: "Aflição Ativa", active: true, damageTags: ["PS", "ES"] }
          ],
          sequelas: [
            { id: "seq-af-1", kind: "mental", location: "Córtex / Percepção", affectedAttribute: "presence", description: "Hipervigilância hostil após Teste de Colapso em Brecha" }
          ],
          scars: []
        })
      },
      v31_virtuous: {
        id: "v31_virtuous",
        label: "v3.1 · Personagem sob Virtude",
        description: "Agente que obteve 20 natural no Teste de Colapso: Virtude ativa, Forçar o Limite gratuito e imune a desgaste involuntário.",
        ally: structuredClone(baseAlly),
        actor: cloneVeteranBase({
          lucidity: { value: 6, max: 6 },
          mentalHealth: {
            affliction: null,
            afflictionName: "Resolução Inabalável",
            afflictionDesc: "Estado de Virtude ativo: imune a desgaste involuntário de Lucidez e Forçar o Limite sem custo até o fim da cena.",
            virtue: true,
            collapsed: false
          },
          unbreakableGuard: false,
          defensiveAffinities: [
            { id: "af-vr-1", name: "Clareza Absoluta (Virtude)", kind: "immune", value: 0, nature: "mental", origin: "supernatural", sourceType: "manual", sourceName: "Virtude em Cena", active: true, damageTags: ["PS", "ES"] },
            { id: "af-vr-2", name: "Colete Balístico Subdérmico MI13", kind: "protection", value: 3, nature: "physical", origin: "equipment", sourceType: "equip", sourceName: "Colete MI13", active: true, damageTags: ["BA", "CT"] }
          ],
          scars: []
        })
      },
      v31_sequelas_phys_ment: {
        id: "v31_sequelas_phys_ment",
        label: "v3.1 · Sequelas Físicas e Mentais",
        description: "Agente com Sequelas Físicas e Mentais e Cicatrizes Permanentes migradas para a aba dedicada Saúde.",
        ally: structuredClone(baseAlly),
        actor: cloneVeteranBase({
          name: "Arthur Pendelton",
          dossierCode: "COPS-0882-AP",
          affiliation: "C.O.P.S.",
          division: "Resposta Tática",
          hpValue: 4,
          lucidity: { value: 3, max: 6 },
          mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
          unbreakableGuard: false,
          defensiveAffinities: [
            { id: "af-sq-1", name: "Colete Tático C.O.P.S.", kind: "protection", value: 3, nature: "physical", origin: "equipment", sourceType: "equip", sourceName: "Colete Tático", active: true, damageTags: ["BA", "CO"] }
          ],
          sequelas: [
            { id: "seq-pm-1", kind: "physical", location: "Ombro Esquerdo", affectedAttribute: "reflexes", description: "Luxação aguda por impacto cinético (penalidade −2 em Reflexos)" },
            { id: "seq-pm-2", kind: "mental", location: "Memória Operacional", affectedAttribute: "intellect", description: "Vertigem cronal persistente sob pressão (penalidade −2 em Intelecto)" }
          ],
          scars: [
            { id: "scar-pm-1", location: "Antebraço Direito", kind: "Queimadura Ígnea", description: "Queimadura por descarga de plasma estabilizado durante contenção no setor 7.", source: "Operação Fulcro, 2025" },
            { id: "scar-pm-2", location: "Têmpora Esquerda", kind: "Trauma Cronal", description: "Cicatrização embranquecida com zumbido residual próximo a fendas.", source: "Whitechapel, 2024" }
          ]
        })
      },
      v31_unbreakable_guard: {
        id: "v31_unbreakable_guard",
        label: "v3.1 · Guarda Inquebrável",
        description: "Personagem com Guarda Inquebrável configurada pelo GM (clique direito no card de Guarda alterna o estado).",
        ally: structuredClone(baseAlly),
        actor: cloneVeteranBase({
          name: "Viktor Cross",
          dossierCode: "MI13-0007-VC",
          level: 8,
          attributes: { physical: 6, reflexes: 5, intellect: 3, presence: 3, spirit: 4 },
          hpValue: 10,
          lucidity: { value: 6, max: 6 },
          mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
          guardHigh: true,
          unbreakableGuard: true,
          defensiveAffinities: [
            { id: "af-ug-1", name: "Postura Inabalável (CBQ)", kind: "protection", value: 4, nature: "both", origin: "supernatural", sourceType: "man", sourceName: "Fortificação Absoluta", active: true, damageTags: ["CT", "CO", "BA", "PS"] }
          ],
          scars: [
            { id: "scar-ug-1", location: "Tórax", kind: "Física", description: "Corte profundo cicatrizado com enxertos de contenção da MI13.", source: "Missão Vesper, 2023" }
          ]
        })
      }
    };

    const allScenarios = { ...v31Scenarios, ...scenariosRaw };
    for (const sc of Object.values(allScenarios)) {
      for (const person of [sc.actor, sc.ally]) {
        if (!person) continue;
        if (!person.lucidity) {
          const natLuc = 2 + Math.max(1, Number(person.level) || 1) + Math.max(0, Number(person.attributes?.spirit) || 0);
          person.lucidity = { value: natLuc, max: natLuc };
        }
        if (!person.mentalHealth) person.mentalHealth = { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false };
        if (typeof person.unbreakableGuard !== "boolean") person.unbreakableGuard = false;
        if (!Array.isArray(person.defensiveAffinities)) {
          person.defensiveAffinities = person.bonuses?.lrPhysArmor
            ? [{ id: `af-def-${person.id}`, name: "Colete Balístico Subdérmico MI13", kind: "protection", value: person.bonuses.lrPhysArmor + 1, nature: "physical", origin: "equipment", sourceType: "equip", sourceName: "Colete Balístico MI13", active: true, damageTags: ["BA", "CT"] }]
            : [];
        }
        if (!Array.isArray(person.scars)) {
          person.scars = person.bio?.permanentScars
            ? [{ id: `scar-${person.id}-1`, location: "Antebraço esquerdo", kind: "Anômala", description: person.bio.permanentScars, source: "Registro MI13" }]
            : [];
        }
        for (const seq of person.sequelas || []) {
          if (!seq.location) seq.location = seq.kind === "mental" ? "Cognição" : "Corpo";
        }
      }
    }
    return allScenarios;
  }

  function createNpcScenarios() {
    return {
      npc_figurante: {
        id: "npc_figurante",
        label: "NPC Figurante · Predador Quitinoso",
        name: "Predador Quitinoso",
        code: "HOSTIL-01",
        creatureType: "Ruptura",
        category: "extra",
        size: "Médio",
        limitedPreview: false,
        initiativeBonus: 5,
        genericCheckBonus: 3,
        hpValue: 5,
        hpMax: 6,
        lucidity: { value: 3, max: 3 },
        mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
        defPhys: 15,
        defMent: 12,
        lrPhys: 12,
        lrMent: 9,
        resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
        guardHigh: true,
        unbreakableGuard: false,
        downed: false,
        deathSaves: { successes: 0, failures: 0 },
        sequelas: [
          { id: "nseq-1", kind: "physical", location: "Carapaça dorsal", category: "Fratura", description: "Carapaça fraturada", penalty: -2 },
          { id: "nseq-2", kind: "mental", location: "Cognição", category: "Trauma", description: "Desorientação", penalty: -2 }
        ],
        attacks: [
          { id: "natk-1", name: "Garras Quitinosas", bonus: 6, damage: "2d8+2", lethality: 5, range: "Imediata", nature: "physical", damageTags: ["CO"] },
          { id: "natk-2", name: "Secreção Corrosiva", bonus: 4, damage: "2d6+3", lethality: 4, range: "Curta", nature: "physical", damageTags: ["AC"] }
        ],
        bonusChecks: [],
        specialCapacities: [],
        gifts: [
          {
            id: "ngft-1",
            name: "Anatomia Quitinosa",
            origin: "Inato",
            degree: 2,
            active: true,
            expanded: true,
            concept: "Exoesqueleto orgânico adaptado a ambientes hostis.",
            manifestations: [
              { id: "nman-1", name: "Ampliar Proteção Comum", activation: "passive", activationLabel: "Passiva", pmCost: 3, active: true, description: "Carapaça reforçada contra cortes.", grantsAffinity: null },
              { id: "nman-2", name: "Regeneração", activation: "passive", activationLabel: "Passiva", pmCost: 3, active: true, description: "Recupera 1 VIT no início do turno fora de fogo intenso.", grantsAffinity: null }
            ]
          }
        ],
        independentManifestations: [
          { id: "niman-1", name: "Guarda Inquebrável", activation: "passive", activationLabel: "Passiva", pmCost: 2, active: false, description: "Postura predatória fixa que mantém Guarda Alta sob impacto.", grantsUnbreakableGuard: true, grantsAffinity: null }
        ],
        defensiveAffinities: [
          { id: "naf-1", name: "Carapaça Natural", kind: "protection", value: 3, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Traço Natural", active: true, damageTags: ["CO"] },
          { id: "naf-2", name: "Sensibilidade ao calor", kind: "severe", value: 4, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Fraqueza Biológica", active: true, damageTags: ["IG"] },
          { id: "naf-3", name: "Mente Fragmentada", kind: "vulnerable", value: 2, nature: "mental", origin: "natural", sourceType: "manual", sourceName: "Instinto Primitivo", active: true, damageTags: ["PS"] },
          { id: "naf-4", name: "Metabolismo Anômalo", kind: "immune", value: 0, nature: "mental", origin: "natural", sourceType: "manual", sourceName: "Biologia Ruptura", active: true, damageTags: ["TO"] }
        ],
        inventory: { weapons: [], armors: [], gears: [] },
        publicDescription: "Criatura predatória com exoesqueleto naturalmente resistente.",
        gmNotes: "Ataca em emboscada; recua ao perder metade da Vitalidade caso esteja isolada.",
        scars: [
          { id: "nscar-1", location: "Tórax", kind: "Física", description: "Antiga queimadura no exoesqueleto.", source: "Registro de campo" }
        ]
      },

      npc_relevante: {
        id: "npc_relevante",
        label: "NPC Relevante · Operador da Seção IV",
        name: "Agente Kassian Vale",
        code: "SEÇÃO-IV",
        creatureType: "Humano",
        category: "relevant",
        size: "Médio",
        limitedPreview: false,
        initiativeBonus: 4,
        genericCheckBonus: 4,
        hpValue: 8,
        hpMax: 9,
        lucidity: { value: 3, max: 3 },
        mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
        defPhys: 15,
        defMent: 14,
        lrPhys: 11,
        lrMent: 11,
        resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
        guardHigh: true,
        unbreakableGuard: false,
        downed: false,
        deathSaves: { successes: 0, failures: 0 },
        sequelas: [],
        attacks: [
          { id: "natk-r1", name: "Bastão Tático", bonus: 5, damage: "1d10+3", lethality: 4, range: "Imediata", nature: "physical", damageTags: ["CT"] },
          { id: "natk-r2", name: "Pistola Silenciada", bonus: 6, damage: "2d6+2", lethality: 5, range: "Média", nature: "physical", damageTags: ["BA"], ammo: { usesAmmo: true, category: "pistol", current: 7, max: 8, loadedSnapshot: { name: "9mm Convencional", specialType: "conventional" } } }
        ],
        bonusChecks: [
          { id: "nbc-r1", label: "Vigilância & Percepção", bonus: 6 },
          { id: "nbc-r2", label: "Furtividade Urbana", bonus: 5 }
        ],
        specialCapacities: [
          { id: "ncap-r1", name: "Protocolo de Contenção", activation: "Reação", description: "Pode usar Reação para reposicionar 1 faixa ao sofrer disparo à distância." }
        ],
        gifts: [
          {
            id: "ngft-r1",
            name: "Vigilância Neural",
            origin: "Treinamento",
            degree: 2,
            active: true,
            expanded: false,
            concept: "Condicionamento mental contra invasões psíquicas.",
            manifestations: [
              { id: "nman-r1", name: "Barreira Cognitiva", activation: "passive", activationLabel: "Passiva", pmCost: 2, active: true, description: "+2 LR Mental contra dano Psíquico.", grantsAffinity: { id: "af-man-r1", name: "Barreira Cognitiva", kind: "protection", value: 2, nature: "mental", origin: "supernatural", damageTags: ["PS"] } }
            ]
          }
        ],
        independentManifestations: [],
        defensiveAffinities: [],
        inventory: {
          weapons: [],
          armors: [
            { id: "narm-r1", name: "Colete Balístico Tático", equipped: true, physLr: 2, mentLr: 0, note: "Proteção +2 Balístico / Cortante", grantsAffinity: { id: "af-eq-r1", name: "Colete Balístico Tático", kind: "protection", value: 2, nature: "physical", origin: "equipment", damageTags: ["BA", "CO"] } }
          ],
          gears: [
            { id: "ngear-r1", name: "Munição 9mm Convencional", category: "Munição", qty: 12, equipped: true, note: "Reserva compatível", ammo: { isAmmo: true, category: "pistol", specialType: "conventional" } },
            { id: "ngear-r2", name: "Rádio Criptografado", category: "Equipamento", qty: 1, equipped: true, note: "Canal Seção IV" }
          ]
        },
        publicDescription: "Ex-operador da divisão tática usando sobretudo escuro e comunicador de ouvido.",
        gmNotes: "Carrega credencial falsificada da MI13; negocia se encurralado.",
        scars: [
          { id: "nscar-r1", location: "Mandíbula", kind: "Física", description: "Corte antigo próximo ao maxilar esquerdo.", source: "Operação Glass" }
        ]
      },

      npc_high_vit: {
        id: "npc_high_vit",
        label: "Criatura · Vitalidade Elevada (24/28)",
        name: "Colosso de Basalto",
        code: "AMEAÇA-07",
        creatureType: "Monólito Vivo",
        category: "boss",
        size: "Enorme",
        limitedPreview: false,
        initiativeBonus: 1,
        genericCheckBonus: 5,
        hpValue: 24,
        hpMax: 28,
        lucidity: { value: 3, max: 3 },
        mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
        defPhys: 13,
        defMent: 14,
        lrPhys: 16,
        lrMent: 12,
        resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
        guardHigh: true,
        unbreakableGuard: false,
        downed: false,
        deathSaves: { successes: 0, failures: 0 },
        sequelas: [],
        attacks: [
          { id: "natk-hv1", name: "Esmagamento Sísmico", bonus: 8, damage: "3d8+4", lethality: 6, range: "Imediata", nature: "physical", damageTags: ["CT"] },
          { id: "natk-hv2", name: "Estilhaços de Obsidiana", bonus: 6, damage: "2d10+2", lethality: 5, range: "Média", nature: "physical", damageTags: ["PE", "CO"] }
        ],
        bonusChecks: [
          { id: "nbc-hv1", label: "Força Bruta / Derrubar", bonus: 8 }
        ],
        specialCapacities: [
          { id: "ncap-hv1", name: "Massa Implacável", activation: "Passiva", description: "Imune a empurrão e derrubada por armas convencionais." }
        ],
        gifts: [],
        independentManifestations: [],
        defensiveAffinities: [
          { id: "naf-hv1", name: "Corpo Mineral", kind: "protection", value: 4, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Constituição Basalto", active: true, damageTags: ["CT", "PE", "CO"] },
          { id: "naf-hv2", name: "Choque Acústico", kind: "vulnerable", value: 2, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Ressonância Cristalina", active: true, damageTags: ["SO"] }
        ],
        inventory: { weapons: [], armors: [], gears: [] },
        publicDescription: "Estrutura humanoide de quase quatro metros composta por placas de basalto articuladas por energia eco.",
        gmNotes: "Vitalidade elevada configurada manualmente pelo GM (28 max).",
        scars: []
      },

      npc_low_luc: {
        id: "npc_low_luc",
        label: "Lucidez Reduzida / Esgotada (0/3)",
        name: "Arauto Fraturado",
        code: "ANOM-04",
        creatureType: "Eco Humano",
        category: "relevant",
        size: "Médio",
        limitedPreview: false,
        initiativeBonus: 3,
        genericCheckBonus: 2,
        hpValue: 4,
        hpMax: 6,
        lucidity: { value: 0, max: 3 },
        mentalHealth: { affliction: "paranoia", afflictionName: "Colapso · Paranoia", afflictionDesc: "Suspeita de todas as fontes de som e movimento; ataca o alvo mais próximo.", virtue: false, collapsed: true },
        defPhys: 14,
        defMent: 11,
        lrPhys: 10,
        lrMent: 8,
        resources: { mainActionUsed: false, movementUsed: true, reactionUsed: false, freeReloadUsed: false },
        guardHigh: false,
        unbreakableGuard: false,
        downed: false,
        deathSaves: { successes: 0, failures: 0 },
        sequelas: [
          { id: "nseq-ll1", kind: "mental", location: "Percepção", category: "Colapso", description: "Dissociação severa", penalty: -2 }
        ],
        attacks: [
          { id: "natk-ll1", name: "Grito Dissonante", bonus: 6, damage: "2d8+1", lethality: 5, range: "Curta", nature: "mental", damageTags: ["PS", "SO"] }
        ],
        bonusChecks: [],
        specialCapacities: [],
        gifts: [],
        independentManifestations: [
          { id: "niman-ll1", name: "Eco Descontrolado", activation: "active", activationLabel: "Ação", pmCost: 2, active: true, description: "Irrompe em descarga psíquica ao sofrer dano mental.", grantsAffinity: null }
        ],
        defensiveAffinities: [
          { id: "naf-ll1", name: "Mente Estilhaçada", kind: "severe", value: 4, nature: "mental", origin: "supernatural", sourceType: "manual", sourceName: "Colapso", active: true, damageTags: ["PS", "ES"] }
        ],
        inventory: { weapons: [], armors: [], gears: [] },
        publicDescription: "Sobrevivente exposto à Fenda, murmurando fragmentos desconexos em ciclo.",
        gmNotes: "Lucidez esgotada (0/3); pode ser quebrado por intimidação ou dano psíquico.",
        scars: [
          { id: "nscar-ll1", location: "Têmporas", kind: "Anômala", description: "Veias escurecidas irradiando ao redor dos olhos.", source: "Exposição ao Eco" }
        ]
      },

      npc_multi_gifts: {
        id: "npc_multi_gifts",
        label: "Múltiplos Dons & Manifestações",
        name: "Tecelão da Fenda",
        code: "ARCANO-03",
        creatureType: "Entidade",
        category: "boss",
        size: "Médio",
        limitedPreview: false,
        initiativeBonus: 6,
        genericCheckBonus: 5,
        hpValue: 10,
        hpMax: 12,
        lucidity: { value: 4, max: 5 },
        mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
        defPhys: 16,
        defMent: 17,
        lrPhys: 12,
        lrMent: 14,
        resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
        guardHigh: true,
        unbreakableGuard: false,
        downed: false,
        deathSaves: { successes: 0, failures: 0 },
        sequelas: [],
        attacks: [
          { id: "natk-mg1", name: "Lança de Radiação Eco", bonus: 7, damage: "2d10+3", lethality: 6, range: "Longa", nature: "mental", damageTags: ["EC", "RA"] }
        ],
        bonusChecks: [
          { id: "nbc-mg1", label: "Ocultismo & Fenda", bonus: 8 }
        ],
        specialCapacities: [],
        gifts: [
          {
            id: "ngft-mg1",
            name: "Véu da Fenda",
            origin: "Ruptura",
            degree: 4,
            active: true,
            expanded: true,
            concept: "Dobra espaço e luz ao redor do corpo.",
            manifestations: [
              { id: "nman-mg1", name: "Refração Térmica", activation: "passive", activationLabel: "Passiva", pmCost: 3, active: true, description: "+3 LR contra Ígneo e Radiante.", grantsAffinity: { id: "af-man-mg1", name: "Refração Térmica", kind: "protection", value: 3, nature: "both", origin: "supernatural", damageTags: ["IG", "RA"] } },
              { id: "nman-mg2", name: "Passo Deslocado", activation: "reactive", activationLabel: "Reação", pmCost: 2, active: true, description: "Teleporta até alcance Curto ao esquivar.", grantsAffinity: null }
            ]
          },
          {
            id: "ngft-mg2",
            name: "Coroa Entrópica",
            origin: "Pacto",
            degree: 3,
            active: true,
            expanded: false,
            concept: "Drena estabilidade vital e energia elétrica.",
            manifestations: [
              { id: "nman-mg3", name: "Aterramento Sombrio", activation: "passive", activationLabel: "Passiva", pmCost: 4, active: true, description: "Imune a Elétrico.", grantsAffinity: { id: "af-man-mg3", name: "Aterramento Sombrio", kind: "immune", value: 0, nature: "physical", origin: "supernatural", damageTags: ["EL"] } },
              { id: "nman-mg4", name: "Toque Necrótico", activation: "active", activationLabel: "Ação", pmCost: 3, active: true, description: "Converte dano corpo a corpo em Necrótico.", grantsAffinity: null }
            ]
          }
        ],
        independentManifestations: [
          { id: "niman-mg1", name: "Selo Espiritual", activation: "passive", activationLabel: "Passiva", pmCost: 2, active: true, description: "+2 LR Mental contra Espiritual.", grantsAffinity: { id: "af-iman-mg1", name: "Selo Espiritual", kind: "protection", value: 2, nature: "mental", origin: "supernatural", damageTags: ["ES"] } },
          { id: "niman-mg2", name: "Pulso de Dissonância", activation: "active", activationLabel: "Ação", pmCost: 3, active: false, description: "Onda em área Curta.", grantsAffinity: null }
        ],
        defensiveAffinities: [],
        inventory: { weapons: [], armors: [], gears: [] },
        publicDescription: "Figura envolta em dobras translúcidas que distorcem o ar.",
        gmNotes: "Sem limite de orçamento de graus de PC; GM alterna manifestações conforme a cena.",
        scars: []
      },

      npc_affinities: {
        id: "npc_affinities",
        label: "Proteções, Vulnerabilidades & Imunidades",
        name: "Quimera Anômala",
        code: "EXP-12",
        creatureType: "Aberração",
        category: "boss",
        size: "Grande",
        limitedPreview: false,
        initiativeBonus: 4,
        genericCheckBonus: 4,
        hpValue: 14,
        hpMax: 14,
        lucidity: { value: 3, max: 3 },
        mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
        defPhys: 14,
        defMent: 13,
        lrPhys: 12,
        lrMent: 11,
        resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
        guardHigh: true,
        unbreakableGuard: false,
        downed: false,
        deathSaves: { successes: 0, failures: 0 },
        sequelas: [],
        attacks: [
          { id: "natk-af1", name: "Mordida Ácida", bonus: 6, damage: "2d8+2", lethality: 5, range: "Imediata", nature: "physical", damageTags: ["PE", "AC"] }
        ],
        bonusChecks: [],
        specialCapacities: [],
        gifts: [
          {
            id: "ngft-af1",
            name: "Pele Adaptativa",
            origin: "Mutação",
            degree: 3,
            active: true,
            expanded: false,
            concept: "Camadas dérmicas reativas.",
            manifestations: [
              { id: "nman-af1", name: "Escama Criogênica", activation: "passive", activationLabel: "Passiva", pmCost: 3, active: true, description: "Proteção +4 contra Criogênico.", grantsAffinity: { id: "af-man-af1", name: "Escama Criogênica", kind: "protection", value: 4, nature: "physical", origin: "supernatural", damageTags: ["CR"] } }
            ]
          }
        ],
        independentManifestations: [],
        defensiveAffinities: [
          { id: "naf-af1", name: "Placas Dérmicas", kind: "protection", value: 3, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Anatomia", active: true, damageTags: ["CT", "BA"] },
          { id: "naf-af2", name: "Fotofobia Severa", kind: "severe", value: 4, nature: "both", origin: "natural", sourceType: "manual", sourceName: "Mutação", active: true, damageTags: ["RA"] },
          { id: "naf-af3", name: "Núcleo Instável (Extrema)", kind: "extreme", value: 4, nature: "physical", origin: "supernatural", sourceType: "manual", sourceName: "Instabilidade Eco", active: true, damageTags: ["EC"] },
          { id: "naf-af4", name: "Sangue Cáustico", kind: "immune", value: 0, nature: "physical", origin: "natural", sourceType: "manual", sourceName: "Biologia", active: true, damageTags: ["AC", "TO"] },
          { id: "naf-af5", name: "Mente Colmeia", kind: "vulnerable", value: 2, nature: "mental", origin: "natural", sourceType: "manual", sourceName: "Eco Neural", active: true, damageTags: ["PS"] }
        ],
        inventory: {
          weapons: [],
          armors: [
            { id: "narm-af1", name: "Coleira Inibidora", equipped: true, physLr: 0, mentLr: 1, note: "Proteção +2 contra Espiritual", grantsAffinity: { id: "af-eq-af1", name: "Coleira Inibidora", kind: "protection", value: 2, nature: "mental", origin: "equipment", damageTags: ["ES"] } }
          ],
          gears: []
        },
        publicDescription: "Espécime híbrido com placas ósseas assimétricas e glândulas luminescentes.",
        gmNotes: "Cenário demonstrativo com todas as categorias de afinidade (Proteção, Vulnerável, Severa, Extrema, Imune) e 3 origens distintas.",
        scars: []
      },

      npc_multi_sequelas: {
        id: "npc_multi_sequelas",
        label: "Múltiplas Sequelas (Físicas & Mentais)",
        name: "Sargento Rook",
        code: "DESERTOR",
        creatureType: "Humano",
        category: "relevant",
        size: "Médio",
        limitedPreview: false,
        initiativeBonus: 2,
        genericCheckBonus: 3,
        hpValue: 3,
        hpMax: 8,
        lucidity: { value: 1, max: 3 },
        mentalHealth: { affliction: "terror", afflictionName: "Aflito · Tremor", afflictionDesc: "Hesita diante de explosões ou sons agudos.", virtue: false, collapsed: false },
        defPhys: 13,
        defMent: 12,
        lrPhys: 10,
        lrMent: 9,
        resources: { mainActionUsed: false, movementUsed: false, reactionUsed: true, freeReloadUsed: false },
        guardHigh: false,
        unbreakableGuard: false,
        downed: false,
        deathSaves: { successes: 1, failures: 1 },
        sequelas: [
          { id: "nseq-ms1", kind: "physical", location: "Joelho direito", category: "Ortopédica", description: "Joelho deslocado", penalty: -2 },
          { id: "nseq-ms2", kind: "physical", location: "Ombro esquerdo", category: "Laceração", description: "Tendão rompido", penalty: -2 },
          { id: "nseq-ms3", kind: "physical", location: "Costelas", category: "Fratura", description: "Costela trincada", penalty: -2 },
          { id: "nseq-ms4", kind: "mental", location: "Memória", category: "Trauma", description: "Amnésia tática", penalty: -2 },
          { id: "nseq-ms5", kind: "mental", location: "Atenção", category: "Estresse", description: "Hipervigilância", penalty: -2 }
        ],
        attacks: [
          { id: "natk-ms1", name: "Faca de Combate", bonus: 4, damage: "1d8+2", lethality: 4, range: "Imediata", nature: "physical", damageTags: ["CO"] }
        ],
        bonusChecks: [],
        specialCapacities: [],
        gifts: [],
        independentManifestations: [],
        defensiveAffinities: [],
        inventory: { weapons: [], armors: [], gears: [] },
        publicDescription: "Veterano coberto de curativos improvisados e olhar exausto.",
        gmNotes: "Teste de estresse visual com 5 Sequelas compactas e Lucidez baixa.",
        scars: [
          { id: "nscar-ms1", location: "Peito", kind: "Física", description: "Cicatriz de estilhaço transversal.", source: "Cerco de Bristol" }
        ]
      },

      npc_unbreakable: {
        id: "npc_unbreakable",
        label: "Guarda Inquebrável Ativa",
        name: "Guardião Monolítico",
        code: "SENTINELA",
        creatureType: "Construto",
        category: "boss",
        size: "Grande",
        limitedPreview: false,
        initiativeBonus: 2,
        genericCheckBonus: 3,
        hpValue: 12,
        hpMax: 12,
        lucidity: { value: 3, max: 3 },
        mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
        defPhys: 16,
        defMent: 15,
        lrPhys: 14,
        lrMent: 13,
        resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
        guardHigh: true,
        unbreakableGuard: true,
        downed: false,
        deathSaves: { successes: 0, failures: 0 },
        sequelas: [],
        attacks: [
          { id: "natk-ug1", name: "Alabarda de Contenção", bonus: 6, damage: "2d8+3", lethality: 5, range: "Imediata", nature: "physical", damageTags: ["CO", "CT"] }
        ],
        bonusChecks: [],
        specialCapacities: [
          { id: "ncap-ug1", name: "Postura Inabalável", activation: "Passiva", description: "Guarda Alta não é quebrada por ataques abaixo do LR." }
        ],
        gifts: [],
        independentManifestations: [
          { id: "niman-ug1", name: "Guarda Inquebrável", activation: "passive", activationLabel: "Passiva", pmCost: 4, active: true, description: "Mantém Guarda Inquebrável permanentemente ativa.", grantsUnbreakableGuard: true, grantsAffinity: null }
        ],
        defensiveAffinities: [
          { id: "naf-ug1", name: "Liga Balística", kind: "protection", value: 3, nature: "physical", origin: "equipment", sourceType: "manual", sourceName: "Chassi", active: true, damageTags: ["BA", "PE"] }
        ],
        inventory: { weapons: [], armors: [], gears: [] },
        publicDescription: "Autômato blindado de guarda imóvel, escudo acoplado ao braço esquerdo.",
        gmNotes: "Clique direito em Guarda (GM) alterna Guarda Inquebrável.",
        scars: []
      },

      npc_arsenal_ammo: {
        id: "npc_arsenal_ammo",
        label: "Armas & Ataques com Munição",
        name: "Atirador Tático MI13",
        code: "OP-BALÍSTICA",
        creatureType: "Humano",
        category: "relevant",
        size: "Médio",
        limitedPreview: false,
        initiativeBonus: 5,
        genericCheckBonus: 3,
        hpValue: 7,
        hpMax: 8,
        lucidity: { value: 3, max: 3 },
        mentalHealth: { affliction: null, afflictionName: "", afflictionDesc: "", virtue: false, collapsed: false },
        defPhys: 15,
        defMent: 13,
        lrPhys: 11,
        lrMent: 10,
        resources: { mainActionUsed: false, movementUsed: false, reactionUsed: false, freeReloadUsed: false },
        guardHigh: true,
        unbreakableGuard: false,
        downed: false,
        deathSaves: { successes: 0, failures: 0 },
        sequelas: [],
        attacks: [
          { id: "natk-aa1", name: "Carabina M4 Tática", bonus: 7, damage: "2d8+2", lethality: 6, range: "Longa", nature: "physical", damageTags: ["BA"], ammo: { usesAmmo: true, category: "rifle", current: 5, max: 8, loadedSnapshot: { name: "5.56mm Perfurante", specialType: "armorPiercing" } } },
          { id: "natk-aa2", name: "Revólver Prata .357", bonus: 6, damage: "2d6+3", lethality: 5, range: "Média", nature: "physical", damageTags: ["BA"], ammo: { usesAmmo: true, category: "pistol", current: 0, max: 6, loadedSnapshot: null } },
          { id: "natk-aa3", name: "Escopeta Incendiária", bonus: 5, damage: "2d10+1", lethality: 5, range: "Curta", nature: "physical", damageTags: ["BA", "IG"], ammo: { usesAmmo: true, category: "shotgun", current: 2, max: 4, loadedSnapshot: { name: "Cartucho Incendiário", specialType: "incendiary" } } },
          { id: "natk-aa4", name: "Baioneta Acoplada", bonus: 4, damage: "1d8+2", lethality: 4, range: "Imediata", nature: "physical", damageTags: ["PE"] }
        ],
        bonusChecks: [
          { id: "nbc-aa1", label: "Reconhecimento de Campo", bonus: 5 }
        ],
        specialCapacities: [],
        gifts: [],
        independentManifestations: [],
        defensiveAffinities: [],
        inventory: {
          weapons: [],
          armors: [
            { id: "narm-aa1", name: "Placa Kevlar Leve", equipped: true, physLr: 2, mentLr: 0, note: "Proteção +2 Balístico", grantsAffinity: { id: "af-eq-aa1", name: "Placa Kevlar Leve", kind: "protection", value: 2, nature: "physical", origin: "equipment", damageTags: ["BA"] } }
          ],
          gears: [
            { id: "ngear-aa1", name: "Munição 5.56mm Padrão", category: "Munição", qty: 16, equipped: true, note: "Carregadores sobressalentes", ammo: { isAmmo: true, category: "rifle", specialType: "conventional" } },
            { id: "ngear-aa2", name: "Balas de Prata .357", category: "Munição", qty: 12, equipped: true, note: "Especial contra Ruptura", ammo: { isAmmo: true, category: "pistol", specialType: "silver" } },
            { id: "ngear-aa3", name: "Cartuchos Incendiários Cal. 12", category: "Munição", qty: 6, equipped: true, note: "Dano Ígneo + Balístico", ammo: { isAmmo: true, category: "shotgun", specialType: "incendiary" } }
          ]
        },
        publicDescription: "Atirador equipado com bandoleira dupla, mira holográfica e munições especiais.",
        gmNotes: "Cenário para testar disparos, 0/CAP bloqueado, e recarga com consumo do inventário.",
        scars: []
      }
    };
  }

  function createPhase2State() {
    return {
      npc: {
        name: "Sentinela do Eco",
        code: "HOSTIL-09",
        creatureType: "Construto Anômalo",
        category: "relevant", // extra | relevant | boss
        limitedPreview: false,
        initiativeBonus: 3,
        genericCheckBonus: 2,
        defPhys: 12,
        defMent: 11,
        resources: { mainActionUsed: false, movementUsed: false, reactionUsed: true },
        supernaturalResilience: true,
        lrPhys: 11,
        lrMent: 10,
        hpValue: 4,
        hpMax: 6,
        guardHigh: true,
        downed: false,
        sequelas: [
          { id: "nseq-1", kind: "physical", affectedAttribute: "reflexes", description: "Fissura no núcleo dorsal" }
        ],
        permanentScars: "Placa torácica trincada por disparo de ruptura.",
        attacks: [
          { id: "natk-1", name: "Lâmina de Ressonância", bonus: 5, damage: "2d6 + 2", lethality: 6, range: "Imediata", type: "Físico" },
          { id: "natk-2", name: "Pulso Dissonante", bonus: 4, damage: "2d6 + 1", lethality: 4, range: "Curta", type: "Mental" }
        ],
        bonusChecks: [
          { id: "nbc-1", label: "Percepção Térmica", bonus: 5 },
          { id: "nbc-2", label: "Resistir Contenção", bonus: 4 }
        ],
        specialAbilities: "Imune a gases e toxinas convencionais. Em 0 PV, emite pulso de eco em alcance Imediato antes de colapsar.",
        gifts: [{ id: "ng-1", name: "Blindagem Faseada", degree: 2 }],
        publicDescription: "Silhueta metálica revestida de tecido carbonizado, emitindo zumbido constante de baixa frequência.",
        gmNotes: "Vulnerável a dano Mental com selos da Seção IV. Se perder Guarda Alta, recua para o corredor leste."
      },
      manifestation: {
        name: "Disparo Duplo",
        parentGift: "Reflexos Cronais (Grau 2 · 6 PM)",
        pmCost: 3,
        active: true,
        activation: "passive",
        usesPerScene: 0,
        usesRemaining: 0,
        description: "Encadeia um segundo disparo em fração de segundo durante a mesma Ação Principal de ataque.",
        effects: [
          {
            id: "me-1",
            type: "extraAttack",
            label: "Ataque Adicional",
            status: "automated",
            statusLabel: "Auto",
            enabled: true,
            description: "Permite 1 ataque extra opcional com −2 no acerto durante uma Ação Principal usada para atacar.",
            intensity: "minor",
            scope: "Armas de fogo curtas",
            notes: "Já inclui ativação passiva."
          },
          {
            id: "me-2",
            type: "amplifyLethality",
            label: "Ampliar Letalidade",
            status: "automated",
            statusLabel: "Auto",
            enabled: true,
            description: "Eleva o teto de Shifts de dano da arma em +1/+2/+3 conforme intensidade.",
            intensity: "minor",
            scope: "Somente no disparo encadeado",
            notes: ""
          }
        ],
        dimensions: {
          range: "personal",
          area: "single",
          duration: "instant",
          activation: "passive",
          control: "Ajuste fino de recuo",
          versatility: "Uso exclusivo com armas curtas"
        },
        pmCalc: {
          controlTier: "standard",
          versatilityTier: "single",
          limitationTier: "moderate"
        },
        limitations: "Somente armas de fogo curtas com munição restante no carregador.",
        price: "Zumbido agudo nos ouvidos até o fim da rodada."
      },
      chat: {
        attackApplied: false,
        deathSaveRegistered: false,
        pdRerolled: false
      },
      duel: {
        mode: "active", // active | setup
        round: 3,
        showToAll: true,
        publishChat: true,
        showPopup: true,
        duelistA: {
          name: "Helena Vance",
          competency: "REF (3) + Pontaria (2)",
          baseInit: 11,
          priority: true,
          momentum: 5,
          tension: 2,
          stance: "technical",
          bid: 1,
          locked: false
        },
        duelistB: {
          name: "Sentinela do Eco",
          competency: "Bônus de Combate NPC (+5)",
          baseInit: 9,
          priority: false,
          momentum: 3,
          tension: 3,
          stance: "aggressive",
          bid: 2,
          locked: true
        },
        history: [
          {
            round: 2,
            winner: "Helena Vance",
            gain: 2,
            margin: 3,
            scoreA: 15,
            scoreB: 12,
            momAfter: "5–3",
            tensAfter: "2–3",
            narrative: "Helena leu a investida frontal do Sentinela, desviou no último instante e ganhou vantagem decisiva de terreno (+2 Momentum).",
            metaA: "Técnica / Determinado (+1T / +2) [Vantagem +1]",
            metaB: "Agressiva / Temerário (+2T / +4)"
          },
          {
            round: 1,
            winner: "Sentinela do Eco",
            gain: 3,
            margin: 4,
            scoreA: 10,
            scoreB: 14,
            momAfter: "3–3",
            tensAfter: "1–1",
            narrative: "O construto pressionou o corredor estreito com um arco contínuo da lâmina de ressonância, forçando recuo tático.",
            metaA: "Defensiva / Prudente (+0)",
            metaB: "Agressiva / Determinado (+1T / +2) [Postura +2]"
          }
        ]
      },
      tactical: {
        round: 2,
        turn: 1,
        combatants: [
          { id: "c1", name: "Helena Vance", team: "Agente", init: 13, move: "1 / 2", active: true, flankBonus: 0, engagedWith: ["Sentinela do Eco"], res: { mainActionUsed: false, movementUsed: false, reactionUsed: false } },
          { id: "c2", name: "Arthur Pendelton", team: "Agente", init: 11, move: "1 / 2", active: false, flankBonus: 0, engagedWith: ["Sentinela do Eco"], res: { mainActionUsed: true, movementUsed: false, reactionUsed: false } },
          { id: "c3", name: "Sentinela do Eco", team: "Hostil", init: 9, move: "1 / 2", active: false, flankBonus: 2, engagedWith: ["Helena Vance", "Arthur Pendelton"], res: { mainActionUsed: false, movementUsed: true, reactionUsed: true } }
        ],
        engagements: [
          { id: "eng-1", a: "Helena Vance", b: "Sentinela do Eco", flank: 2 },
          { id: "eng-2", a: "Arthur Pendelton", b: "Sentinela do Eco", flank: 2 }
        ],
        ranges: [
          { a: "Clara Neves", b: "Sentinela do Eco", band: "Média" }
        ]
      },
      dialogs: {
        activeDialog: "attack", // roll | attack | tacticalAnalysis | picker
        roll: { attr: "reflexes", skill: "perception", diff: "16", situational: 1, includeMan: true, applySeq: false, useAdvantage: false, lastResult: null },
        attack: { target: "Sentinela do Eco", range: "short", flank: "0", reckless: false, extraAttack: false, engaged: false, surprise: false, armorApplicable: true, sitAtk: 0, sitDmg: 0, useAdvantage: false, lastResult: null },
        tacticalAnalysis: { skill: "investigation", diff: 16, beneficiary: "self", situational: 0, applySeq: false, lastResult: null },
        picker: {
          query: "",
          category: "all",
          selected: ["extraAttack", "amplifyLethality"]
        }
      }
    };
  }

  const EFFECT_CATALOG_SAMPLE = [
    { id: "amplifyDefense", cat: "amp", catLabel: "Amplificação & Resistência", label: "Ampliar Defesa", status: "automated", statusLabel: "Auto", desc: "Aumenta Defesa Física ou Mental (+1 / +2 / +3)." },
    { id: "commonProtection", cat: "amp", catLabel: "Amplificação & Resistência", label: "Ampliar Proteção Comum", status: "automated", statusLabel: "Auto", desc: "Concede Proteção (+1 / +2 / +4 LR) contra tipos de dano." },
    { id: "unbreakableGuard", cat: "amp", catLabel: "Amplificação & Resistência", label: "Guarda Inquebrável", status: "automated", statusLabel: "Auto", desc: "Mantém Guarda Alta permanente contra dano abaixo do LR." },
    { id: "regeneration", cat: "amp", catLabel: "Amplificação & Resistência", label: "Regeneração", status: "automated", statusLabel: "Auto", desc: "Recupera Vitalidade periodicamente no turno." },
    { id: "strengthenThresholds", cat: "amp", catLabel: "Amplificação & Resistência", label: "Fortalecer Limiares", status: "automated", statusLabel: "Auto", desc: "Soma bônus permanente ao LR Físico ou Mental." },
    { id: "increaseMaxHp", cat: "amp", catLabel: "Amplificação & Resistência", label: "Ampliar Pontos de Vida", status: "automated", statusLabel: "Auto", desc: "Eleva o PV máximo (+1 / +2 / +3) sem cura automática." },
    { id: "extraAttack", cat: "off", catLabel: "Ofensiva & Combate", label: "Ataque Adicional", status: "automated", statusLabel: "Auto", desc: "Permite 1 ataque extra opcional com −2 no acerto." },
    { id: "amplifyLethality", cat: "off", catLabel: "Ofensiva & Combate", label: "Ampliar Letalidade", status: "automated", statusLabel: "Auto", desc: "Eleva o teto de Shifts de dano da arma (+1 / +2 / +3)." },
    { id: "supernaturalAttack", cat: "off", catLabel: "Ofensiva & Combate", label: "Ataque Sobrenatural", status: "automated", statusLabel: "Auto", desc: "Cria um ataque próprio com fórmula, Letalidade e alcance." },
    { id: "bypassArmor", cat: "off", catLabel: "Ofensiva & Combate", label: "Anular Proteção", status: "partial", statusLabel: "Parcial", desc: "Ignora bônus de armadura no LR sob condição específica." },
    { id: "applyCondition", cat: "ctrl", catLabel: "Controle & Utilidade", label: "Impor Condição", status: "partial", statusLabel: "Parcial", desc: "Aplica condição narrativa ou penalidade contextual ao alvo." },
    { id: "phaseShift", cat: "ctrl", catLabel: "Controle & Utilidade", label: "Deslocamento Anômalo", status: "manual", statusLabel: "Narrativo", desc: "Permissão narrativa para atravessar barreiras ou teleportar curto." }
  ];

  return {
    ATTRIBUTES,
    SKILLS,
    LEVEL_BUDGETS,
    LEVEL_BUDGETS_V2,
    DIFFICULTIES_V2,
    DIFFICULTIES_V3,
    PASSIVE_COMPETENCIES,
    PASSIVE_SCALE,
    GIFT_ORIGINS,
    VULNERABILITY_TIERS,
    MINIMUM_LR_V31,
    AFFINITY_ORIGINS,
    AFFINITY_NATURES,
    AFFINITY_KINDS,
    MENTAL_AFFLICTIONS,
    AMMO_CATEGORIES,
    AMMO_SPECIAL_TYPES,
    SURFACES,
    THEMES,
    ACCENT_PRESETS,
    WINDOW_PRESETS,
    COMPONENTS,
    EFFECT_CATALOG_SAMPLE,
    createScenarios,
    createNpcScenarios,
    createPhase2State
  };
})();
