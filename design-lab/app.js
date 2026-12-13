/* ==========================================================================
   ECHOES DESIGN LAB — Controlador Interativo (Fase 2 · Tactical Intelligence)
   Vanilla JS · Zero Dependências · Preservação total de scroll
   ========================================================================== */

(function () {
  "use strict";

  const DATA = window.ECHOES_LAB_DATA;
  const VIEWS = window.ECHOES_LAB_VIEWS;
  if (!DATA || !VIEWS) return;

  // Conjunto único de ícones lineares (15–16px, stroke 1.6, cor herdada)
  const ICONS = {
    dice: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/></svg>',
    bolt: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    shield: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    shieldOff: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.7 14a6.9 6.9 0 0 0 .3-2V5l-8-3-3.2 1.2"/><path d="M4.7 4.7 4 5v7c0 6 8 10 8 10a20.3 20.3 0 0 0 5.6-4.4"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    heart: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
    heartPulse: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l1.5-3 2 6 1.5-3h6.28"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
    bandage: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7" width="20" height="10" rx="3"/><line x1="8" y1="7" x2="8" y2="17"/><line x1="16" y1="7" x2="16" y2="17"/><circle cx="12" cy="12" r="1"/></svg>',
    crosshair: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>',
    swords: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/><polyline points="9.5 17.5 21 6 21 3 18 3 6.5 14.5"/><line x1="5" y1="13" x2="11" y2="19"/></svg>',
    tactical: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
    user: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    sliders: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
    sparkles: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/></svg>',
    briefcase: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>',
    rotate: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>',
    alert: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    medkit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><line x1="12" y1="10" x2="12" y2="16"/><line x1="9" y1="13" x2="15" y2="13"/></svg>',
    power: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>',
    chevronUp: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>',
    chevronDown: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
    copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    box: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    lock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    footprints: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/></svg>',
    timer: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/></svg>',
    heartCrack: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="m12 13-1-1 2-2-3-3 2-2"/></svg>'
  };

  // Estado central (Padrão aprovado: Tactical Intelligence + Radar no Topo + Densidade Padrão)
  const ammoOpLocks = new Set();
  const state = {
    surface: "pc", // pc | npc | manifestation | chat | duel | tactical | dialogs
    view: "single", // single | compare | gallery
    specMode: "v31", // v31 | proposal | baseline
    role: "gm", // gm | player
    agentKey: "actor", // actor (Helena/principal) | ally (Marcus Cole)
    theme: "tactical", // tactical (aprovada) | current | archive | modern
    lastProposalTheme: "tactical",
    scenarioId: "v31_overlapping_protections",
    npcScenarioId: "npc_figurante",
    layout: "radar-top", // radar-top (aprovado) | default | compact-header
    density: "default", // compact | default (aprovada) | comfortable
    customAccent: null,
    winWidth: 1090,
    winHeight: 780,
    activeTab: "stats", // bio | stats | gifts | inventory | protections
    npcActiveTab: "main", // main | gifts | protections | inventory | description
    npcConfigOpen: false,
    npcSelectedSequelaId: null,
    npcSequelaForm: { open: false, editingId: null, kind: "physical", location: "", category: "Fratura", description: "", penalty: -2 },
    npcScarForm: { open: false, editingId: null, location: "", kind: "Física", description: "", source: "" },
    npcGiftForm: { open: false, editingId: null, name: "", degree: 2, origin: "Inato", concept: "" },
    npcManForm: { open: false, editingId: null, giftId: null, name: "", activation: "passive", pmCost: 2, description: "", grantsUnbreakableGuard: false },
    npcAttackForm: { open: false, name: "", bonus: 4, damage: "2d6+1", lethality: 4, range: "Imediata", nature: "physical", damageTags: ["CO"] },
    npcItemForm: { open: false, kind: "gear", name: "", category: "Equipamento", qty: 1, note: "" },
    npcEditingCheckId: null,
    npcCheckForm: { label: "", bonus: 3 },
    npcPickerTargetGiftId: null,
    activeModal: null, // null | roll | attack | tacticalAnalysis | picker
    tacticalPopoverOpen: false,
    inspectorActive: false,
    inspectedComponentId: null,
    affinityForm: {
      open: false,
      editingId: null,
      name: "",
      kind: "protection",
      value: 2,
      nature: "physical",
      origin: "natural",
      sourceName: "Concessão GM",
      damageTags: ["BA"]
    },
    scenarios: DATA.createScenarios(),
    npcScenarios: DATA.createNpcScenarios(),
    phase2: DATA.createPhase2State()
  };

  let toastTimer = null;

  // ---- Utilitários ----
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function signed(num) {
    const n = Number(num) || 0;
    return n >= 0 ? `+${n}` : `${n}`;
  }

  function hexToRgb(hex) {
    const clean = String(hex || "").replace("#", "");
    if (clean.length !== 6) return { r: 200, g: 35, b: 51 };
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
  }

  function lightenHex(hex, amount) {
    const { r, g, b } = hexToRgb(hex);
    const lift = (v) => Math.min(255, Math.round(v + (255 - v) * amount));
    return "#" + [lift(r), lift(g), lift(b)].map((v) => v.toString(16).padStart(2, "0")).join("");
  }

  function accentInlineStyle(themeId) {
    if (!state.customAccent || themeId === "current") return "";
    const { r, g, b } = hexToRgb(state.customAccent);
    const bright = lightenHex(state.customAccent, 0.2);
    return `--s-accent:${state.customAccent};--s-accent-bright:${bright};--s-accent-soft:rgba(${r},${g},${b},0.16);`;
  }

  function showToast(message) {
    const el = document.getElementById("labToast");
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 3000);
  }

  function getScenario() {
    return state.scenarios[state.scenarioId] || state.scenarios.veteran;
  }

  function getActor() {
    const sc = getScenario();
    return sc[state.agentKey] || sc.actor;
  }

  function getAlly() {
    const sc = getScenario();
    return sc[state.agentKey === "actor" ? "ally" : "actor"] || sc.ally;
  }

  function getNpc() {
    return state.npcScenarios[state.npcScenarioId] || state.npcScenarios.npc_figurante;
  }

  function collectNpcEffectiveAffinities(npc) {
    const list = [];
    const seenIds = new Set();
    const pushUnique = (af) => {
      if (!af || seenIds.has(af.id)) return;
      seenIds.add(af.id);
      list.push(af);
    };

    // 1. Equipamentos equipados no Inventário
    for (const armor of npc?.inventory?.armors || []) {
      if (armor?.equipped === false || !armor.grantsAffinity) continue;
      pushUnique({
        ...armor.grantsAffinity,
        sourceType: "equip",
        sourceName: armor.name,
        active: armor.grantsAffinity.active !== false
      });
    }
    for (const gear of npc?.inventory?.gears || []) {
      if (gear?.equipped === false || !gear.grantsAffinity) continue;
      pushUnique({
        ...gear.grantsAffinity,
        sourceType: "equip",
        sourceName: gear.name,
        active: gear.grantsAffinity.active !== false
      });
    }

    // 2. Dons e Manifestações ativos
    for (const gift of npc?.gifts || []) {
      if (gift?.active === false) continue;
      for (const man of gift?.manifestations || []) {
        if (man?.active === false || !man.grantsAffinity) continue;
        pushUnique({
          ...man.grantsAffinity,
          sourceType: "man",
          sourceName: `${gift.name} · ${man.name}`,
          active: true
        });
      }
    }
    for (const man of npc?.independentManifestations || []) {
      if (man?.active === false || !man.grantsAffinity) continue;
      pushUnique({
        ...man.grantsAffinity,
        sourceType: "man",
        sourceName: man.name,
        active: true
      });
    }

    // 3. Concessões manuais / traços
    for (const af of npc?.defensiveAffinities || []) {
      pushUnique({ ...af, sourceType: af.sourceType || "manual" });
    }
    return list;
  }

  function isNpcUnbreakableGuard(npc) {
    if (npc?.unbreakableGuard) return true;
    for (const gift of npc?.gifts || []) {
      if (gift?.active === false) continue;
      for (const man of gift?.manifestations || []) {
        if (man?.active !== false && man?.grantsUnbreakableGuard) return true;
      }
    }
    for (const man of npc?.independentManifestations || []) {
      if (man?.active !== false && man?.grantsUnbreakableGuard) return true;
    }
    return false;
  }

  function classifyPassive(val) {
    const found = DATA.PASSIVE_SCALE.find((s) => val >= s.min && val <= s.max) || DATA.PASSIVE_SCALE[0];
    return { label: found.label, isExtra: val >= 11 };
  }

  function rollResolutionDice(specMode = state.specMode) {
    const isV3 = specMode === "proposal" || specMode === "v31";
    const sides = isV3 ? 10 : 6;
    const d1 = Math.floor(Math.random() * sides) + 1;
    const d2 = Math.floor(Math.random() * sides) + 1;
    const sum = d1 + d2;
    const isCrit = isV3 ? sum >= 19 : (d1 === 6 && d2 === 6);
    const isFumble = isV3 ? sum <= 3 : (d1 === 1 && d2 === 1);
    return { d1, d2, sum, isCrit, isFumble, diceLabel: isV3 ? "2d10" : "2d6", isV3 };
  }

  // ---- Preservação de Scroll (evita scroll-up ao alterar atributos/skills ou controles) ----
  function snapshotScroll() {
    const stage = document.getElementById("labStage");
    const containers = new Map();
    if (stage) {
      stage.querySelectorAll("[data-scroll-key]").forEach((el, idx) => {
        containers.set(`${el.dataset.scrollKey}:${idx}`, el.scrollTop);
      });
    }
    return { pageX: window.scrollX, pageY: window.scrollY, containers };
  }

  function restoreScroll(snap) {
    const stage = document.getElementById("labStage");
    if (stage && snap) {
      stage.querySelectorAll("[data-scroll-key]").forEach((el, idx) => {
        const key = `${el.dataset.scrollKey}:${idx}`;
        if (snap.containers.has(key)) {
          el.scrollTop = snap.containers.get(key);
        }
      });
      if (window.scrollY !== snap.pageY || window.scrollX !== snap.pageX) {
        window.scrollTo(snap.pageX, snap.pageY);
      }
    }
  }

  // ---- Derivados demonstrativos da Ficha PC ----
  function computeDerived(actor, specMode = state.specMode) {
    const isProposal = specMode === "proposal" || specMode === "v31";
    const a = actor.attributes;
    const b = actor.bonuses;
    const rf = Math.round(a.physical * 0.6);
    const rm = Math.round(a.spirit * 0.6);
    const defBase = isProposal ? 13 : 9;
    const defPhys = defBase + a.reflexes + b.defPhysGift;
    const defMent = defBase + a.spirit + b.defMentGift;
    const lrPhys = 9 + rf + b.lrPhysArmor + b.lrPhysGift;
    const lrMent = 9 + rm + b.lrMentArmor + b.lrMentGift;
    const hpMax = Math.max(1, 4 + Math.floor((a.physical + a.spirit) / 3) + b.hpGiftBonus + b.hpGmBonus);
    const hpVal = Math.max(0, Math.min(actor.hpValue, hpMax));
    const initBonus = isProposal
      ? a.reflexes + a.intellect + (b.initBonusExtra || 0)
      : a.reflexes + (actor.skills.perception || 0) + (b.initBonusExtra || 0);

    const lvl = Math.max(1, Math.min(10, actor.level));
    const lucMaxNatural = 2 + lvl + Math.max(0, Math.trunc(Number(a.spirit) || 0));
    const budgetTable = isProposal ? DATA.LEVEL_BUDGETS : DATA.LEVEL_BUDGETS_V2;
    const budget = budgetTable[lvl] || budgetTable[1];
    const spentAttr = Object.values(a).reduce((sum, v) => sum + v, 0);
    const spentSkill = Object.values(actor.skills).reduce((sum, v) => sum + v, 0);
    const skillsAtFour = Object.values(actor.skills).filter((v) => v >= 4).length;

    const passiveCompetencies = DATA.PASSIVE_COMPETENCIES.map((pc) => {
      const value = (a[pc.attr] || 0) + (actor.skills[pc.skill] || 0);
      const cls = classifyPassive(value);
      return { ...pc, value, tierLabel: cls.label, isExtra: cls.isExtra };
    });

    const creationErrors = [];
    if (actor.creationMode) {
      if (spentAttr > budget.attr) creationErrors.push(`Atributos excedem o orçamento do Nível ${lvl} em +${spentAttr - budget.attr}.`);
      if (spentSkill > budget.skill) creationErrors.push(`Skills excedem o orçamento do Nível ${lvl} em +${spentSkill - budget.skill}.`);
      if (!budget.allowSkillFive && skillsAtFour > budget.maxSkillsAtFour) {
        creationErrors.push(`Criação Nível 1 permite no máximo ${budget.maxSkillsAtFour} Skill em 4 (atual: ${skillsAtFour}).`);
      }
    }

    return {
      rf, rm, defPhys, defMent, lrPhys, debilPhys: lrPhys * 2, lrMent, debilMent: lrMent * 2,
      hpMax, hpVal, hpPct: Math.round((hpVal / hpMax) * 100), showHpUnits: hpMax <= 10,
      lucMaxNatural,
      initBonus, budget, spentAttr, spentSkill,
      remainingAttr: budget.attr - spentAttr,
      remainingSkill: budget.skill - spentSkill,
      passiveCompetencies,
      skillsAtFour, creationErrors
    };
  }

  function computeLrSubthresholdPills(actor, d) {
    const L = window.ECHOES_LUCIDE;
    if (!L) return { physical: [], mental: [] };
    const entries = (actor.defensiveAffinities || []).filter((af) => af && af.active !== false);
    const minLr = DATA.MINIMUM_LR_V31 || 2;
    const vulnTiers = DATA.VULNERABILITY_TIERS || { vulnerable: 2, severe: 4, extreme: 4 };

    const buildForNature = (nature, baseLr) => {
      const pills = [];
      for (const dt of L.DAMAGE_TYPES) {
        const matching = entries.filter(
          (af) => ((af.nature || "both") === "both" || af.nature === nature) && (af.damageTags || []).includes(dt.code)
        );
        if (matching.length === 0) continue;

        const sources = [...new Set(matching.map((m) => m.name || m.sourceName).filter(Boolean))].join(", ");
        if (matching.some((m) => m.kind === "immune")) {
          pills.push({
            code: dt.code,
            label: dt.label,
            icon: dt.icon,
            color: dt.color,
            isImmune: true,
            display: "Imune",
            tooltip: `${dt.label} (${dt.code}) · Imune · Fontes: ${sources}`
          });
          continue;
        }

        const maxProt = Math.max(0, ...matching.filter((m) => m.kind === "protection").map((m) => Number(m.value) || 0));
        const maxVuln = Math.max(
          0,
          ...matching
            .filter((m) => m.kind !== "protection")
            .map((m) => Number(vulnTiers[m.kind] ?? m.value) || 0)
        );
        const hasExtreme = matching.some((m) => m.kind === "extreme");
        const delta = maxProt - maxVuln;
        if (delta === 0 && !hasExtreme) continue;

        const effectiveLr = Math.max(minLr, baseLr + delta);
        const signedDelta = delta >= 0 ? `+${delta}` : `${delta}`;
        pills.push({
          code: dt.code,
          label: dt.label,
          icon: dt.icon,
          color: dt.color,
          isImmune: false,
          display: `${effectiveLr}${hasExtreme ? "×2" : ""}`,
          tooltip: `${dt.label} (${dt.code}): LR ${effectiveLr}${hasExtreme ? " (Extrema ×2)" : ""} · Base ${baseLr} (${signedDelta}) · Fontes: ${sources}`
        });
      }
      return pills;
    };

    return {
      physical: buildForNature("physical", d.lrPhys),
      mental: buildForNature("mental", d.lrMent)
    };
  }

  function renderPortraitSvg(actor, themeId) {
    const initials = actor.name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
    if (themeId === "current") {
      return `<svg viewBox="0 0 128 128" fill="none" aria-hidden="true"><rect width="128" height="128" fill="#14161b"/><circle cx="64" cy="46" r="20" fill="#252a33" stroke="#e03849" stroke-width="2"/><path d="M28 106c4-22 18-32 36-32s32 10 36 32" fill="#252a33" stroke="#e03849" stroke-width="2"/><text x="64" y="119" text-anchor="middle" fill="#a5a0a8" font-family="monospace" font-size="9" letter-spacing="2">MI13 // ECHOES</text></svg>`;
    }
    const bg = themeId === "archive" ? "#191613" : themeId === "tactical" ? "#0d1117" : "#161920";
    const stroke = themeId === "archive" ? "#7e7569" : "#4b5563";
    return `<svg viewBox="0 0 96 96" fill="none" aria-hidden="true"><rect width="96" height="96" fill="${bg}"/><circle cx="48" cy="36" r="14" stroke="${stroke}" stroke-width="1.5"/><path d="M22 82c3-16 13-24 26-24s23 8 26 24" stroke="${stroke}" stroke-width="1.5"/><text x="48" y="40" text-anchor="middle" fill="var(--s-text)" font-family="var(--s-font-mono)" font-size="11" font-weight="600">${escapeHtml(initials)}</text><text x="48" y="90" text-anchor="middle" fill="var(--s-muted)" font-family="var(--s-font-mono)" font-size="7.5" letter-spacing="1.2">${escapeHtml(actor.affiliation || "MI13")}</text></svg>`;
  }

  function renderRadarSvg(actor) {
    const cx = 120, cy = 114, radius = 78;
    const values = DATA.ATTRIBUTES.map((attr) => actor.attributes[attr.id] || 0);
    const maxVal = Math.max(5, ...values);
    const isExpanded = maxVal > 5;
    const ringCount = isExpanded ? Math.min(maxVal, 7) : 5;

    function polarPoint(index, val) {
      const angle = (-Math.PI / 2) + (index * 2 * Math.PI) / 5;
      const ratio = Math.min(val, maxVal) / maxVal;
      return { x: +(cx + Math.cos(angle) * radius * ratio).toFixed(1), y: +(cy + Math.sin(angle) * radius * ratio).toFixed(1) };
    }

    const ringsHtml = [];
    const scaleLabelsHtml = [];
    for (let i = 1; i <= ringCount; i++) {
      const ringVal = isExpanded ? Math.round((maxVal * i) / ringCount) : i;
      const pts = DATA.ATTRIBUTES.map((_, idx) => { const p = polarPoint(idx, ringVal); return `${p.x},${p.y}`; }).join(" ");
      ringsHtml.push(`<polygon class="ec-radar-ring ${i === ringCount ? "is-outer" : ""}" points="${pts}" />`);
      const topPt = polarPoint(0, ringVal);
      scaleLabelsHtml.push(`<text class="ec-radar-scale" x="${topPt.x + 4}" y="${topPt.y + 3}">${ringVal}</text>`);
    }

    let convRingHtml = "";
    if (isExpanded) {
      const convPts = DATA.ATTRIBUTES.map((_, idx) => { const p = polarPoint(idx, 5); return `${p.x},${p.y}`; }).join(" ");
      convRingHtml = `<polygon class="ec-radar-conv-ring" points="${convPts}" />`;
    }

    const spokesHtml = DATA.ATTRIBUTES.map((_, idx) => {
      const p = polarPoint(idx, maxVal);
      return `<line class="ec-radar-spoke" x1="${cx}" y1="${cy}" x2="${p.x}" y2="${p.y}" />`;
    }).join("");

    const polyPoints = DATA.ATTRIBUTES.map((attr, idx) => {
      const p = polarPoint(idx, actor.attributes[attr.id] || 0);
      return `${p.x},${p.y}`;
    }).join(" ");

    const axesAndDotsHtml = DATA.ATTRIBUTES.map((attr, idx) => {
      const val = actor.attributes[attr.id] || 0;
      const extra = val > 5;
      const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / 5;
      const labelR = radius + 20;
      const lx = +(cx + Math.cos(angle) * labelR).toFixed(1);
      const ly = +(cy + Math.sin(angle) * labelR + 4).toFixed(1);
      const anchor = Math.abs(Math.cos(angle)) < 0.2 ? "middle" : Math.cos(angle) > 0 ? "start" : "end";
      const pt = polarPoint(idx, val);
      return `<g><title>${escapeHtml(attr.label)}: ${val}</title><text class="ec-radar-axis ${extra ? "is-extra" : ""}" x="${lx}" y="${ly}" text-anchor="${anchor}">${attr.short} ${val}</text><circle class="ec-radar-pt ${extra ? "is-extra" : ""}" cx="${pt.x}" cy="${pt.y}" r="3.6" /></g>`;
    }).join("");

    return `<svg class="ec-radar-svg" viewBox="0 0 240 226" role="img" aria-label="Perfil de Capacidades (0 a ${maxVal})">${ringsHtml.join("")}${convRingHtml}${spokesHtml}<circle cx="${cx}" cy="${cy}" r="2" fill="var(--s-line-strong)" />${scaleLabelsHtml.join("")}<polygon class="ec-radar-poly" points="${polyPoints}" />${axesAndDotsHtml}</svg>`;
  }

  function wrapWindowFactory(width, height, modalHtml = "") {
    return function wrapWindow(themeId, title, code, innerHtml) {
      const layout = themeId === "current" ? "default" : state.layout;
      const density = themeId === "current" ? "default" : state.density;
      const styleStr = `width:${width}px;height:${height}px;${accentInlineStyle(themeId)}`;
      return `
        <div class="ec-window" data-theme="${themeId}" data-layout="${layout}" data-density="${density}" style="${styleStr}">
          <div class="ec-win-bar" data-component-id="CMP-WIN-01">
            <div class="ec-win-title">
              <span>${escapeHtml(title)}</span>
              <span class="ec-win-code">${escapeHtml(code)}</span>
            </div>
            <div class="ec-win-controls" aria-hidden="true"><span>⋮</span><span>❐</span><span>✕</span></div>
          </div>
          <div class="ec-win-content">${innerHtml}</div>
          ${modalHtml}
        </div>
      `;
    };
  }

  // ---- Ficha Completa de Personagem (Cabeçalho + Abas Reais) ----
  function renderCharacterSheetHtml(themeId, width, height, modeOverride = state.specMode) {
    const isV31 = modeOverride === "v31";
    const isProposal = modeOverride === "proposal" || isV31;
    const isGM = state.role === "gm";
    const L = window.ECHOES_LUCIDE;
    const actor = getActor();
    const ally = getAlly();
    const d = computeDerived(actor, modeOverride);
    const modalHtml = state.activeModal
      ? VIEWS.renderModalOverlay(state.activeModal, state.phase2.dialogs, DATA, ICONS, { actor, ally, isProposal })
      : "";
    const wrapWindow = wrapWindowFactory(width, height, modalHtml);
    const isLimited = Boolean(actor.limitedPreview);
    const effectiveTab = isLimited
      ? "bio"
      : (!isV31 && state.activeTab === "protections")
      ? "stats"
      : state.activeTab;
    const actorStatus = actor.status || (actor.deathSaves.dead ? "dead" : actor.downed ? "incapacitated" : "active");
    const statusLabels = { active: "Ativo", incapacitated: "Incapacitado", dead: "Morto" };

    const pdPipsHtml = [1, 2, 3]
      .map((idx) => `<button type="button" class="ec-pd-pip ${idx <= actor.pd ? "is-filled" : ""}" data-act="setPd" data-val="${idx}" title="Ajustar PD (${idx}/${actor.pdMax})" aria-label="PD ${idx}"></button>`)
      .join("");

    const hpUnitsHtml = d.showHpUnits
      ? Array.from({ length: d.hpMax }, (_, i) => {
          const idx = i + 1;
          return `<button type="button" class="ec-hp-unit ${idx <= d.hpVal ? "is-filled" : "is-empty"}" data-act="setHp" data-val="${idx}" aria-label="PV ${idx}">${ICONS.heart}</button>`;
        }).join("")
      : `<div class="ec-hp-compact-bar"><div class="ec-hp-track"><div class="ec-hp-fill" style="width:${d.hpPct}%"></div></div><span class="ec-metric-sub">${d.hpPct}%</span></div>`;

    const sequelasHtml = actor.sequelas.length
      ? `<ul class="ec-sequelas-list">${actor.sequelas
          .map(
            (seq) => `
          <li class="ec-sequela-row">
            <select class="ec-select ec-sequela-kind" data-seq-id="${seq.id}" data-seq-field="kind" aria-label="Origem">
              <option value="physical" ${seq.kind === "physical" ? "selected" : ""}>Físico</option>
              <option value="mental" ${seq.kind === "mental" ? "selected" : ""}>Mental</option>
            </select>
            <select class="ec-select ec-sequela-attr" data-seq-id="${seq.id}" data-seq-field="affectedAttribute" aria-label="Atributo afetado">
              <option value="none" ${seq.affectedAttribute === "none" ? "selected" : ""}>Nenhum</option>
              ${DATA.ATTRIBUTES.map((at) => `<option value="${at.id}" ${seq.affectedAttribute === at.id ? "selected" : ""}>${at.label}</option>`).join("")}
            </select>
            <input type="text" class="ec-input ec-sequela-desc" value="${escapeHtml(seq.description)}" data-seq-id="${seq.id}" data-seq-field="description" placeholder="Descreva a sequela contextual..." />
            <span class="ec-sequela-pen">−2</span>
            <button type="button" class="ec-icon-btn is-sm is-good" data-act="recoverSequela" data-seq-id="${seq.id}" title="Recuperar sequela">${ICONS.bandage}</button>
            <button type="button" class="ec-icon-btn is-sm is-danger" data-act="deleteSequela" data-seq-id="${seq.id}" title="Excluir sequela">${ICONS.trash}</button>
          </li>`
          )
          .join("")}</ul>`
      : "";

    const pendingHtml = actor.pendingInjuries.length
      ? `<div class="ec-pending-bar"><div class="ec-pending-left">${ICONS.alert}<span><strong>Ferimento Permanente Pendente (${actor.pendingInjuries.length}):</strong> ${actor.pendingInjuries.map((inj) => `${escapeHtml(inj.source)} (${inj.damage})`).join(", ")}</span></div><button type="button" class="ec-btn ec-btn-primary ec-btn-xs" data-act="resolveInjury">Resolver</button></div>`
      : "";

    const hasDsMarks = actor.downed || actor.deathSaves.successes > 0 || actor.deathSaves.failures > 0;
    const dsStatusBadge = actor.deathSaves.dead
      ? `<span class="ec-badge is-danger">MORTO</span>`
      : actor.deathSaves.stabilized
      ? `<span class="ec-badge is-good">ESTABILIZADO</span>`
      : actor.downed
      ? `<span class="ec-badge is-danger">DOWNED</span>`
      : "";

    // Conteúdo da aba ativa (todas as 4 abas reais na Fase 2!)
    let tabBodyHtml = "";
    if (effectiveTab === "bio") {
      tabBodyHtml = VIEWS.renderPcBio(actor, ICONS, { isV31, DATA });
    } else if (effectiveTab === "gifts") {
      tabBodyHtml = VIEWS.renderPcGifts(actor, ICONS, { isProposal, isGM, DATA });
    } else if (effectiveTab === "inventory") {
      tabBodyHtml = VIEWS.renderPcInventory(actor, ICONS, { isV31 });
    } else if (effectiveTab === "protections" && isV31) {
      tabBodyHtml = VIEWS.renderPcProtections(actor, ICONS, { isGM, DATA, affinityForm: state.affinityForm });
    } else {
      const overAttr = d.spentAttr > d.budget.attr;
      const overSkill = d.spentSkill > d.budget.skill;
      const maxAttr = Math.max(...Object.values(actor.attributes));
      const attrCap = isProposal ? d.budget.maxAttr : 5;
      const skillCap = isProposal ? d.budget.maxSkill : 5;
      const scaleTooltip = DATA.PASSIVE_SCALE.map((s) => `${s.range}: ${s.label}`).join(" · ");

      const passiveHtml = (isProposal && !isV31)
        ? `
          <section class="ec-panel" data-component-id="CMP-STS-05">
            <div class="ec-panel-head">
              <h2 class="ec-panel-title">Competências Passivas</h2>
              <span class="ec-panel-code" title="Referência narrativa para consulta do GM · ${escapeHtml(scaleTooltip)}">PASSIVE-03</span>
            </div>
            <div class="ec-passive-list">
              ${d.passiveCompetencies
                .map(
                  (pc) => `
                <div class="ec-passive-row" title="${escapeHtml(pc.label)} = ${escapeHtml(pc.formula)} (${pc.value}) · ${escapeHtml(pc.purpose)}&#10;Escala: ${escapeHtml(scaleTooltip)}">
                  <span class="ec-passive-name">${escapeHtml(pc.label)}</span>
                  <span class="ec-passive-val">${pc.value}</span>
                  <span class="ec-passive-tier ${pc.isExtra ? "is-extra" : ""}">${escapeHtml(pc.tierLabel)}</span>
                </div>`
                )
                .join("")}
            </div>
          </section>
        `
        : "";

      const vt = Number(actor.tacticalAdvantage) || 0;
      const tacAdvHtml = (isProposal && !isV31)
        ? `
          <section class="ec-panel" data-component-id="CMP-STS-06">
            <div class="ec-panel-head">
              <h2 class="ec-panel-title">Vantagem Tática</h2>
              <span class="ec-panel-code">1 PD · AÇÃO LIVRE · 1/TURNO</span>
            </div>
            <div class="ec-tac-adv-row">
              <div class="ec-tac-adv-status">
                <span class="ec-tac-adv-val ${vt > 0 ? "is-active" : ""}" data-testid="tac-adv-val">${vt > 0 ? `+${vt}` : "0"}</span>
                <span class="ec-item-meta">${vt > 0 ? "Bônus pronto para uso (até fim da cena)" : actor.tacticalAnalysisUsedThisTurn ? "Análise já usada neste turno" : "Sem vantagem ativa"}</span>
              </div>
              <div class="ec-tac-adv-actions">
                <button type="button" class="ec-btn ec-btn-xs ec-btn-primary" data-act="openModal" data-dlg="tacticalAnalysis">${ICONS.crosshair}<span>Analisar (1 PD)</span></button>
                ${actor.tacticalAnalysisUsedThisTurn ? `<button type="button" class="ec-btn ec-btn-xs" data-act="resetTacticalTurn" title="Simular início de novo turno">Novo Turno</button>` : ""}
                ${
                  isGM
                    ? `<div class="ec-stepper" title="Ajuste manual do GM (0–3)">
                        <button type="button" class="ec-step-btn" data-act="stepTacticalAdv" data-delta="-1" ${vt <= 0 ? "disabled" : ""} aria-label="Reduzir Vantagem">−</button>
                        <button type="button" class="ec-step-btn" data-act="stepTacticalAdv" data-delta="1" ${vt >= 3 ? "disabled" : ""} aria-label="Aumentar Vantagem">+</button>
                      </div>`
                    : ""
                }
                ${vt > 0 ? `<button type="button" class="ec-btn ec-btn-xs ec-btn-ghost" data-act="clearTacticalAdv" title="Remover vantagem / fim de cena">Remover</button>` : ""}
              </div>
            </div>
          </section>
        `
        : "";

      tabBodyHtml = `
        <div class="ec-level-bar ${actor.creationMode ? "is-creation" : ""}" data-component-id="CMP-STS-01">
          <div class="ec-level-top">
            <div class="ec-level-left">
              <span class="ec-label">Nível de Agente</span>
              ${
                isGM
                  ? `<div class="ec-stepper">
                      <button type="button" class="ec-step-btn" data-act="stepLevel" data-delta="-1" ${actor.level <= 1 ? "disabled" : ""} aria-label="Diminuir nível">−</button>
                      <span class="ec-num-val">${actor.level}</span>
                      <button type="button" class="ec-step-btn" data-act="stepLevel" data-delta="1" ${actor.level >= 10 ? "disabled" : ""} aria-label="Aumentar nível">+</button>
                    </div>
                    <label class="ec-checkbox"><input type="checkbox" data-act="toggleCreationMode" ${actor.creationMode ? "checked" : ""} /><span>Modo Criação</span></label>`
                  : `<span class="ec-badge">Nível ${actor.level}</span>`
              }
              ${isProposal ? `<span class="ec-badge" title="Tetos convencionais do Nível ${actor.level}">Teto Atr ${attrCap} · Skl ${skillCap}</span>` : ""}
            </div>
            <div class="ec-budget-group">
              <span class="ec-badge ${overAttr ? "is-soft-danger" : d.remainingAttr === 0 ? "is-good" : ""}">Atributos: <strong>${d.spentAttr} / ${d.budget.attr}</strong> (${overAttr ? `Excedido +${Math.abs(d.remainingAttr)}` : `${d.remainingAttr} livres`})</span>
              <span class="ec-badge ${overSkill ? "is-soft-danger" : d.remainingSkill === 0 ? "is-good" : ""}">Skills: <strong>${d.spentSkill} / ${d.budget.skill}</strong> (${overSkill ? `Excedido +${Math.abs(d.remainingSkill)}` : `${d.remainingSkill} livres`})</span>
              ${actor.creationMode && !d.budget.allowSkillFive ? `<span class="ec-badge ${d.skillsAtFour > d.budget.maxSkillsAtFour ? "is-soft-danger" : ""}">Skills em 4: <strong>${d.skillsAtFour} / ${d.budget.maxSkillsAtFour}</strong></span>` : ""}
            </div>
          </div>
          ${!actor.creationMode && (overAttr || overSkill) ? `<div class="ec-alert-box is-warn">${ICONS.alert}<span>Orçamento do Nível ${actor.level} excedido. Valores são preservados sem bloqueio.</span></div>` : ""}
          ${actor.creationMode && d.creationErrors.length ? `<div class="ec-alert-box is-error">${ICONS.alert}<span>${escapeHtml(d.creationErrors.join(" · "))}</span></div>` : actor.creationMode ? `<div class="ec-alert-box is-good">${ICONS.check}<span>Distribuição válida para o Nível ${actor.level}.</span></div>` : ""}
        </div>

        <div class="ec-stats-grid">
          <div class="ec-stats-left">
            <section class="ec-panel" data-component-id="CMP-STS-02">
              <div class="ec-panel-head"><h2 class="ec-panel-title">Atributos</h2><span class="ec-panel-code">STAT-05</span></div>
              <div class="ec-attr-list">
                ${DATA.ATTRIBUTES.map((attr) => {
                  const val = actor.attributes[attr.id] || 0;
                  const isExtra = val > attrCap || val > 5;
                  const plusDisabled = !isGM && val >= attrCap;
                  return `
                    <div class="ec-attr-row ${isExtra ? "is-extraordinary" : ""}">
                      <div class="ec-attr-info">
                        <div class="ec-attr-title-line">
                          <span class="ec-attr-name">${attr.label}</span>
                          ${isExtra ? `<span class="ec-badge is-warn">EXTRA</span>` : ""}
                        </div>
                        <span class="ec-attr-desc">${attr.description}</span>
                      </div>
                      <div class="ec-stepper">
                        <button type="button" class="ec-step-btn" data-act="stepAttr" data-id="${attr.id}" data-delta="-1" ${val <= 0 ? "disabled" : ""} aria-label="Diminuir ${attr.label}">−</button>
                        <span class="ec-num-val">${val}</span>
                        <button type="button" class="ec-step-btn" data-act="stepAttr" data-id="${attr.id}" data-delta="1" ${plusDisabled ? "disabled" : ""} aria-label="Aumentar ${attr.label}">+</button>
                      </div>
                      <button type="button" class="ec-icon-btn is-roll" data-act="openRollWithAttr" data-id="${attr.id}" title="Rolar ${attr.label} (2d6 + ${val})">${ICONS.dice}</button>
                    </div>`;
                }).join("")}
              </div>
            </section>

            <section class="ec-panel" data-component-id="CMP-STS-03">
              <div class="ec-panel-head">
                <h2 class="ec-panel-title">${themeId === "archive" ? "Perfil Psicométrico" : "Perfil de Capacidades"}</h2>
                ${maxAttr > 5 ? `<span class="ec-badge is-warn">Escala 0–${maxAttr}</span>` : `<span class="ec-panel-code">0–5</span>`}
              </div>
              <div class="ec-radar-box">${renderRadarSvg(actor)}</div>
            </section>

            ${passiveHtml}
            ${tacAdvHtml}
          </div>

          <section class="ec-panel" data-component-id="CMP-STS-04">
            <div class="ec-panel-head"><h2 class="ec-panel-title">Skills</h2><span class="ec-panel-code">SKL-15 · A–Z</span></div>
            <div class="ec-skill-list">
              ${DATA.SKILLS.map((skill) => {
                const val = actor.skills[skill.id] || 0;
                const total = val + (actor.attributes[skill.attr] || 0);
                const isExtra = val > skillCap || val > 5;
                const plusDisabled = !isGM && val >= skillCap;
                const pips = [1, 2, 3, 4, 5].map((n) => `<span class="ec-skill-pip ${n <= val ? (isExtra ? "is-extra" : "is-filled") : ""}"></span>`).join("");
                return `
                  <div class="ec-skill-row ${isExtra ? "is-extraordinary" : ""}">
                    <div class="ec-skill-info">
                      <span class="ec-skill-name">${skill.label}</span>
                      <span class="ec-skill-attr">${skill.attrShort}</span>
                      ${isExtra ? `<span class="ec-badge is-warn">EXTRA</span>` : ""}
                      <span class="ec-skill-meter" aria-hidden="true">${pips}</span>
                    </div>
                    <span class="ec-total-chip">${signed(total)}</span>
                    <div class="ec-stepper">
                      <button type="button" class="ec-step-btn" data-act="stepSkill" data-id="${skill.id}" data-delta="-1" ${val <= 0 ? "disabled" : ""} aria-label="Diminuir ${skill.label}">−</button>
                      <span class="ec-num-val">${val}</span>
                      <button type="button" class="ec-step-btn" data-act="stepSkill" data-id="${skill.id}" data-delta="1" ${plusDisabled ? "disabled" : ""} aria-label="Aumentar ${skill.label}">+</button>
                    </div>
                    <button type="button" class="ec-icon-btn is-roll" data-act="openRollWithSkill" data-id="${skill.id}" title="Rolar ${skill.label} (2d6 ${signed(total)})">${ICONS.dice}</button>
                  </div>`;
              }).join("")}
            </div>
          </section>
        </div>
      `;
    }

    const dossierPrefix =
      themeId === "current"
        ? "MI13 // C.O.P.S. — ARQUIVO SIGILOSO"
        : themeId === "archive"
        ? `SIGILOSO · ${escapeHtml(actor.dossierCode)}`
        : `<span class="ec-tag-accent">MI13//COPS</span> · ${escapeHtml(actor.dossierCode)}`;

    const tabs = isLimited
      ? [{ id: "bio", label: "Bio", icon: ICONS.user }]
      : [
          { id: "bio", label: "Bio", icon: ICONS.user },
          { id: "stats", label: "Atributos e Skills", icon: ICONS.sliders },
          { id: "gifts", label: "Dons", icon: ICONS.sparkles },
          { id: "inventory", label: "Inventário", icon: ICONS.briefcase },
          ...(isV31
            ? [{ id: "protections", label: "Proteções", icon: L ? L.renderElementIcon("protections", { size: 14 }) : ICONS.shield }]
            : [])
        ];

    const dsMiniTrackerHtml = hasDsMarks
      ? `<div class="ec-ds-mini-tracker" title="Sucessos: ${actor.deathSaves.successes}/3 · Falhas: ${actor.deathSaves.failures}/3">
          <div class="ec-ds-mini-row">
            <span class="ec-ds-mini-label">Suc.</span>
            <span class="ec-ds-mini-pips">${[1, 2, 3].map((n) => `<span class="ec-ds-pip is-suc ${n <= actor.deathSaves.successes ? "is-filled" : ""}"></span>`).join("")}</span>
          </div>
          <div class="ec-ds-mini-row">
            <span class="ec-ds-mini-label">Fal.</span>
            <span class="ec-ds-mini-pips">${[1, 2, 3].map((n) => `<span class="ec-ds-pip is-fail ${n <= actor.deathSaves.failures ? "is-filled" : ""}"></span>`).join("")}</span>
          </div>
        </div>`
      : "";

    const headerScaleTooltip = DATA.PASSIVE_SCALE.map((s) => `${s.range}: ${s.label}`).join(" · ");
    const headerVt = Number(actor.tacticalAdvantage) || 0;
    const tacticalButtonHtml = isV31
      ? `<div class="ec-tactical-wrap">
          <button type="button" class="ec-btn ec-tactical-trigger ${state.tacticalPopoverOpen ? "is-open" : ""} ${headerVt > 0 ? "has-bonus" : ""}" data-act="toggleTacticalPopover" aria-expanded="${state.tacticalPopoverOpen}" title="Vantagem Tática (Recurso Tático · 1 PD)">
            ${ICONS.tactical}
            <span>Tática</span>
            ${
              headerVt > 0
                ? `<span class="ec-tac-btn-badge">+${headerVt}</span>`
                : actor.tacticalAnalysisUsedThisTurn
                ? `<span class="ec-tac-btn-dot is-used" title="Análise já usada neste turno"></span>`
                : ""
            }
          </button>
          ${
            state.tacticalPopoverOpen
              ? `<div class="ec-tactical-popover" data-component-id="CMP-STS-06" role="dialog" aria-label="Vantagem Tática">
                  <div class="ec-tac-pop-head">
                    <div>
                      <div class="ec-tac-pop-title">Vantagem Tática</div>
                      <div class="ec-tac-pop-meta">Recurso Tático · 1 PD · Ação Livre · 1/turno</div>
                    </div>
                    <button type="button" class="ec-icon-btn is-sm" data-act="closeTacticalPopover" aria-label="Fechar">✕</button>
                  </div>
                  <div class="ec-tac-pop-body">
                    <div class="ec-tac-adv-status">
                      <span class="ec-tac-adv-val ${headerVt > 0 ? "is-active" : ""}" data-testid="tac-adv-val">${headerVt > 0 ? `+${headerVt}` : "0"}</span>
                      <span class="ec-item-meta">${headerVt > 0 ? "Bônus pronto para uso (até fim da cena)" : actor.tacticalAnalysisUsedThisTurn ? "Análise já usada neste turno" : "Sem vantagem ativa"}</span>
                    </div>
                    ${
                      isGM
                        ? `<div class="ec-stepper" title="Ajuste manual do GM (0–3)">
                            <button type="button" class="ec-step-btn" data-act="stepTacticalAdv" data-delta="-1" ${headerVt <= 0 ? "disabled" : ""} aria-label="Reduzir Vantagem">−</button>
                            <button type="button" class="ec-step-btn" data-act="stepTacticalAdv" data-delta="1" ${headerVt >= 3 ? "disabled" : ""} aria-label="Aumentar Vantagem">+</button>
                          </div>`
                        : `<div class="ec-stepper" title="Ajuste manual exclusivo do GM">
                            <button type="button" class="ec-step-btn" disabled aria-label="Reduzir Vantagem">−</button>
                            <button type="button" class="ec-step-btn" disabled aria-label="Aumentar Vantagem">+</button>
                          </div>`
                    }
                  </div>
                  <div class="ec-tac-pop-actions">
                    <button type="button" class="ec-btn ec-btn-xs ec-btn-primary" data-act="openModal" data-dlg="tacticalAnalysis">${ICONS.crosshair}<span>Analisar (1 PD)</span></button>
                    ${actor.tacticalAnalysisUsedThisTurn ? `<button type="button" class="ec-btn ec-btn-xs" data-act="resetTacticalTurn" title="Simular início de novo turno">Novo Turno</button>` : ""}
                    <button type="button" class="ec-btn ec-btn-xs ec-btn-ghost" data-act="clearTacticalAdv" ${headerVt <= 0 ? "disabled" : ""} title="Remover vantagem / fim de cena">Remover</button>
                  </div>
                </div>`
              : ""
          }
        </div>`
      : `<button type="button" class="ec-btn" data-act="openSurface" data-surface="tactical">${ICONS.tactical}<span>Tática</span></button>`;

    const body = `
      <header class="ec-header ${isV31 ? "is-v31" : ""}">
        <div class="ec-header-top">
          <div class="ec-portrait" data-component-id="CMP-HDR-01" data-act="demoAction" data-msg="Seletor de retrato (FilePicker v14)" title="Clique para alterar retrato">
            ${renderPortraitSvg(actor, themeId)}
          </div>
          <div class="ec-identity">
            <div class="ec-identity-row">
              <div class="ec-name-col" data-component-id="CMP-HDR-01">
                <span class="ec-dossier-tag">${dossierPrefix}</span>
                <input type="text" class="ec-name-input" value="${escapeHtml(actor.name)}" data-act="editName" aria-label="Nome do Agente" />
              </div>
              ${
                isLimited
                  ? ""
                  : `<div class="ec-pd-box" data-component-id="CMP-HDR-02">
                      <span class="ec-label">PD</span>
                      <div class="ec-pd-pips">${pdPipsHtml}</div>
                      <span class="ec-pd-count">${actor.pd}/${actor.pdMax}</span>
                      <button type="button" class="ec-icon-btn is-sm" data-act="demoAction" data-msg="Painel de Determinação (reroll 1 PD · detalhe 1 PD · Death Save 2 PD)" title="Ações de Determinação">${ICONS.bolt}</button>
                    </div>`
              }
            </div>
            <div class="ec-meta-strip" data-component-id="CMP-HDR-01">
              <span class="ec-meta-item"><span class="ec-meta-key">Afiliação:</span> <span class="ec-meta-val">${escapeHtml(actor.affiliation)}</span></span>
              <span class="ec-meta-item"><span class="ec-meta-key">Divisão:</span> <span class="ec-meta-val">${escapeHtml(actor.division)}</span></span>
              <span class="ec-meta-item"><span class="ec-meta-key">Patente:</span> <span class="ec-meta-val">${escapeHtml(actor.rank)}</span></span>
            </div>
            ${
              isLimited
                ? ""
                : `<div class="ec-action-bar" data-component-id="CMP-HDR-03">
                    <div class="ec-economy-group" role="group" aria-label="Economia da rodada">
                      <button type="button" class="ec-res-toggle ${actor.resources.mainActionUsed ? "is-used" : ""}" data-act="toggleRes" data-res="mainActionUsed"><span class="ec-res-dot"></span><span>Ação</span></button>
                      <button type="button" class="ec-res-toggle ${actor.resources.movementUsed ? "is-used" : ""}" data-act="toggleRes" data-res="movementUsed"><span class="ec-res-dot"></span><span>Movimento</span></button>
                      <button type="button" class="ec-res-toggle ${actor.resources.reactionUsed ? "is-used" : ""}" data-act="toggleRes" data-res="reactionUsed"><span class="ec-res-dot"></span><span>Reação</span></button>
                    </div>
                    <div class="ec-quick-actions">
                      <button type="button" class="ec-btn" data-act="openModal" data-dlg="roll">${ICONS.dice}<span>Rolagem Rápida</span></button>
                      ${tacticalButtonHtml}
                      <button type="button" class="ec-btn" data-act="openSurface" data-surface="duel">${ICONS.swords}<span>Duelo</span></button>
                      <div class="ec-init-group" title="${isProposal ? `Iniciativa = Reflexos (${actor.attributes.reflexes}) + Intelecto (${actor.attributes.intellect})` : `Iniciativa = Reflexos (${actor.attributes.reflexes})`}">
                        <span class="ec-label">Inic.</span>
                        <span class="ec-init-val">${signed(d.initBonus)}</span>
                        <button type="button" class="ec-btn ec-btn-primary" data-act="demoAction" data-msg="Iniciativa rolada: ${isProposal ? "2d10" : "2d6"} ${signed(d.initBonus)}"><span>Rolar</span></button>
                      </div>
                    </div>
                  </div>`
            }
          </div>
        </div>

        ${
          isLimited
            ? ""
            : (() => {
                const subPills = isV31 ? computeLrSubthresholdPills(actor, d) : { physical: [], mental: [] };
                const renderPills = (list) =>
                  list.length && L
                    ? `<div class="ec-lr-pills">${list
                        .map(
                          (p) =>
                            `<span class="ec-lr-pill ${p.isImmune ? "is-immune" : ""}" style="--pill-color:${p.color}" title="${escapeHtml(p.tooltip)}">${L.renderIcon(p.icon, { size: 12, color: p.color })}<span>${escapeHtml(p.display)}</span></span>`
                        )
                        .join("")}</div>`
                    : "";

                const luc = actor.lucidity || { value: d.lucMaxNatural, max: d.lucMaxNatural };
                const mh = actor.mentalHealth || {};
                const lucStatusText = mh.collapsed
                  ? "Colapso"
                  : mh.virtue
                  ? "Virtude"
                  : mh.affliction != null
                  ? `Aflito · ${mh.afflictionName || `#${mh.affliction}`}`
                  : "Estável";
                const lucStatusCls = mh.collapsed ? "is-danger" : mh.virtue ? "is-good" : mh.affliction != null ? "is-warn" : "";
                const lucUnitsHtml = Array.from({ length: luc.max }, (_, i) => {
                  const idx = i + 1;
                  return `<button type="button" class="ec-luc-unit ${idx <= luc.value ? "is-filled" : "is-empty"}" data-act="setLucidity" data-val="${idx}" ${!isGM ? "disabled" : ""} aria-label="Lucidez ${idx}">${L ? L.renderElementIcon("lucidity", { size: 11 }) : ""}</button>`;
                }).join("");

                const guardClass = isV31 && actor.unbreakableGuard ? "is-unbreakable" : actor.guardHigh ? "is-high" : "is-open";
                const guardLabel = isV31 && actor.unbreakableGuard ? "Guarda Inquebrável" : actor.guardHigh ? "Guarda Alta" : "Guarda Aberta";
                const guardIconHtml = isV31 && L
                  ? L.renderElementIcon(actor.unbreakableGuard ? "guardUnbreakable" : actor.guardHigh ? "guardHigh" : "guardOpen", { size: 14 })
                  : (actor.guardHigh ? ICONS.shield : ICONS.shieldOff);
                const guardTooltip = isV31
                  ? `${guardLabel} · Clique esquerdo alterna Alta/Aberta · Clique direito (${isGM ? "GM" : "somente GM"}) alterna Inquebrável`
                  : "Clique para alternar Guarda Alta / Aberta";

                const statusMenuHtml = isGM
                  ? `<details class="ec-status-menu">
                      <summary class="ec-status-btn is-${actorStatus}" title="Alterar status manualmente (GM)">
                        <span class="ec-status-dot" aria-hidden="true"></span>
                        <span>${statusLabels[actorStatus]}</span>
                        <span style="font-size:10px;opacity:0.75">▾</span>
                      </summary>
                      <div class="ec-status-popover" role="menu">
                        ${["active", "incapacitated", "dead"]
                          .map(
                            (st) => `<button type="button" role="menuitem" class="ec-status-option is-${st} ${actorStatus === st ? "is-selected" : ""}" data-act="setActorStatus" data-status="${st}"><span class="ec-status-dot" aria-hidden="true"></span><span>${statusLabels[st]}</span></button>`
                          )
                          .join("")}
                      </div>
                    </details>`
                  : `<span class="ec-status-btn is-${actorStatus} is-readonly" title="Status atual do personagem (alterável pelo GM)">
                      <span class="ec-status-dot" aria-hidden="true"></span>
                      <span>${statusLabels[actorStatus]}</span>
                    </span>`;

                const dsBtnHtml = `<button
                  type="button"
                  class="ec-btn ${actorStatus === "incapacitated" ? "ec-btn-primary" : ""} ec-ds-btn"
                  data-act="openSurface"
                  data-surface="chat"
                  title="${actorStatus === "incapacitated" ? `Death Save — Sucessos: ${actor.deathSaves.successes}/3 · Falhas: ${actor.deathSaves.failures}/3 — Clique para ver card no Chat` : "Ver card de Death Save no Chat"}"
                >
                  <span class="ec-ds-btn-main">
                    ${ICONS.heartPulse}
                    ${
                      actorStatus === "incapacitated"
                        ? `<span class="ec-ds-inline-counters">
                            <span class="ec-ds-inline-count is-suc">✓ <span>${actor.deathSaves.successes}/3</span></span>
                            <span class="ec-ds-inline-count is-fail">✕ <span>${actor.deathSaves.failures}/3</span></span>
                          </span>`
                        : `<span>Death Save</span>`
                    }
                  </span>
                </button>`;

                if (isV31) {
                  const hasAnyPills = subPills.physical.length > 0 || subPills.mental.length > 0;
                  const physModStr = [
                    actor.bonuses.lrPhysArmor ? `+${actor.bonuses.lrPhysArmor} Arm.` : "",
                    actor.bonuses.lrPhysGift ? `+${actor.bonuses.lrPhysGift} Dom` : ""
                  ].filter(Boolean).join(" · ");
                  const mentModStr = [
                    actor.bonuses.lrMentArmor ? `+${actor.bonuses.lrMentArmor} Arm.` : "",
                    actor.bonuses.lrMentGift ? `+${actor.bonuses.lrMentGift} Dom` : ""
                  ].filter(Boolean).join(" · ");
                  const renderProfilePillsRow = (list) =>
                    hasAnyPills
                      ? `<div class="ec-profile-pills">${
                          list.length && L
                            ? list
                                .map(
                                  (p) =>
                                    `<span class="ec-lr-pill ${p.isImmune ? "is-immune" : ""}" style="--pill-color:${p.color}" title="${escapeHtml(p.tooltip)}">${L.renderIcon(p.icon, { size: 12, color: p.color })}<span>${escapeHtml(p.display)}</span></span>`
                                )
                                .join("")
                            : ""
                        }</div>`
                      : "";

                  const hpSegmentsHtml = d.showHpUnits
                    ? `<div class="ec-resource-segments" style="grid-template-columns:repeat(${d.hpMax}, minmax(0, 1fr))">${Array.from(
                        { length: d.hpMax },
                        (_, i) => {
                          const idx = i + 1;
                          return `<button type="button" class="ec-res-seg is-vitality ${idx <= d.hpVal ? "is-filled" : "is-empty"}" data-act="setHp" data-val="${idx}" aria-label="Vitalidade ${idx}"></button>`;
                        }
                      ).join("")}</div>`
                    : `<div class="ec-hp-compact-bar"><div class="ec-hp-track"><div class="ec-hp-fill" style="width:${d.hpPct}%"></div></div><span class="ec-metric-sub">${d.hpPct}%</span></div>`;

                  const lucSegmentsHtml = luc.max > 0 && luc.max <= 20
                    ? `<div class="ec-resource-segments" style="grid-template-columns:repeat(${luc.max}, minmax(0, 1fr))">${Array.from(
                        { length: luc.max },
                        (_, i) => {
                          const idx = i + 1;
                          return `<button type="button" class="ec-res-seg is-lucidity ${idx <= luc.value ? "is-filled" : "is-empty"}" data-act="setLucidity" data-val="${idx}" ${!isGM ? "disabled" : ""} aria-label="Lucidez ${idx}"></button>`;
                        }
                      ).join("")}</div>`
                    : `<div class="ec-hp-compact-bar"><div class="ec-hp-track"><div class="ec-hp-fill is-lucidity" style="width:${luc.max > 0 ? Math.round((luc.value / luc.max) * 100) : 0}%"></div></div><span class="ec-metric-sub">${luc.value}/${luc.max}</span></div>`;

                  return `<div class="ec-v31-grid">
                    <section class="ec-profile-card is-physical" data-component-id="CMP-HDR-04">
                      <div class="ec-profile-head">
                        <span class="ec-profile-title">PERFIL FÍSICO</span>
                        ${physModStr ? `<span class="ec-metric-sub">${escapeHtml(physModStr)}</span>` : ""}
                      </div>
                      <div class="ec-profile-metrics">
                        <div class="ec-profile-stat">
                          <span class="ec-profile-stat-label">Defesa${actor.bonuses.defPhysGift ? ` <span class="ec-metric-sub">+${actor.bonuses.defPhysGift} Dom</span>` : ""}</span>
                          <span class="ec-profile-stat-val">${d.defPhys}</span>
                        </div>
                        <div class="ec-profile-stat is-divider">
                          <span class="ec-profile-stat-label">LR</span>
                          <span class="ec-profile-stat-val is-lr">${d.lrPhys}</span>
                        </div>
                        <div class="ec-profile-stat is-crit" title="Golpe Debilitante (2 × LR)">
                          <span class="ec-profile-stat-label">LR crítico</span>
                          <span class="ec-profile-stat-val is-crit">${d.debilPhys}</span>
                        </div>
                      </div>
                      ${renderProfilePillsRow(subPills.physical)}
                    </section>

                    <section class="ec-profile-card is-mental" data-component-id="CMP-HDR-04">
                      <div class="ec-profile-head">
                        <span class="ec-profile-title">PERFIL MENTAL</span>
                        ${mentModStr ? `<span class="ec-metric-sub">${escapeHtml(mentModStr)}</span>` : ""}
                      </div>
                      <div class="ec-profile-metrics">
                        <div class="ec-profile-stat">
                          <span class="ec-profile-stat-label">Defesa${actor.bonuses.defMentGift ? ` <span class="ec-metric-sub">+${actor.bonuses.defMentGift} Dom</span>` : ""}</span>
                          <span class="ec-profile-stat-val">${d.defMent}</span>
                        </div>
                        <div class="ec-profile-stat is-divider">
                          <span class="ec-profile-stat-label">LR</span>
                          <span class="ec-profile-stat-val is-lr">${d.lrMent}</span>
                        </div>
                        <div class="ec-profile-stat is-crit" title="Golpe Debilitante (2 × LR)">
                          <span class="ec-profile-stat-label">LR crítico</span>
                          <span class="ec-profile-stat-val is-crit">${d.debilMent}</span>
                        </div>
                      </div>
                      ${renderProfilePillsRow(subPills.mental)}
                    </section>

                    <section class="ec-resource-card is-vitality" data-component-id="CMP-RES-01">
                      <div class="ec-resource-head">
                        <span class="ec-resource-title ec-label-icon">${L ? L.renderElementIcon("vitality", { size: 13, color: "var(--s-accent-bright)" }) : ""}<span>Vitalidade</span></span>
                        <span class="ec-hp-count">${d.hpVal} / ${d.hpMax}</span>
                        ${actor.bonuses.hpGmBonus ? `<span class="ec-badge">GM ${signed(actor.bonuses.hpGmBonus)}</span>` : ""}
                        ${actor.bonuses.hpGiftBonus ? `<span class="ec-badge is-good">+${actor.bonuses.hpGiftBonus} Dom</span>` : ""}
                        <div class="ec-hp-controls">
                          ${d.hpVal < d.hpMax ? `<button type="button" class="ec-icon-btn is-sm is-good" data-act="recoverHp" title="Restaurar todos os pontos">${ICONS.medkit}</button>` : ""}
                          <button type="button" class="ec-step-btn" data-act="stepHp" data-delta="-1" ${d.hpVal <= 0 ? "disabled" : ""} aria-label="Reduzir Vitalidade">−</button>
                          <button type="button" class="ec-step-btn" data-act="stepHp" data-delta="1" ${d.hpVal >= d.hpMax ? "disabled" : ""} aria-label="Aumentar Vitalidade">+</button>
                        </div>
                      </div>
                      ${hpSegmentsHtml}
                    </section>

                    <section class="ec-resource-card is-lucidity" data-component-id="CMP-RES-05" title="${escapeHtml(mh.afflictionDesc || "Lucidez configurada pelo GM")}">
                      <div class="ec-resource-head">
                        <span class="ec-resource-title ec-label-icon">${L ? L.renderElementIcon("lucidity", { size: 13, color: "#BD93DF" }) : ""}<span>Lucidez</span></span>
                        <span class="ec-hp-count">${luc.value} / ${luc.max}</span>
                        <span class="ec-badge ${lucStatusCls}">${escapeHtml(lucStatusText)}</span>
                        ${
                          isGM
                            ? `<div class="ec-hp-controls">
                                <button type="button" class="ec-step-btn" data-act="stepLucidity" data-delta="-1" ${luc.value <= 0 ? "disabled" : ""} aria-label="Reduzir Lucidez">−</button>
                                <button type="button" class="ec-step-btn" data-act="stepLucidity" data-delta="1" ${luc.value >= luc.max ? "disabled" : ""} aria-label="Aumentar Lucidez">+</button>
                              </div>`
                            : ""
                        }
                      </div>
                      ${lucSegmentsHtml}
                    </section>

                    <section class="ec-passive-strip" data-component-id="CMP-STS-05" title="Competências Passivas · Escala: ${escapeHtml(headerScaleTooltip)}">
                      <span class="ec-passive-strip-label">Passivas</span>
                      <div class="ec-passive-chips">
                        ${d.passiveCompetencies
                          .map(
                            (pc) => `<span class="ec-passive-chip ${pc.isExtra ? "is-extra" : ""}" title="${escapeHtml(pc.label)} = ${escapeHtml(pc.formula)} (${pc.value}) · ${escapeHtml(pc.purpose)}&#10;Escala: ${escapeHtml(headerScaleTooltip)}">
                              <span class="ec-passive-chip-name">${escapeHtml(pc.label)}</span>
                              <span class="ec-passive-chip-val">${pc.value}</span>
                              <span class="ec-passive-chip-tier">${escapeHtml(pc.tierLabel)}</span>
                            </span>`
                          )
                          .join("")}
                      </div>
                    </section>

                    <div class="ec-ops-cell is-guard" data-component-id="CMP-RES-02">
                      <button type="button" class="ec-guard-btn ${guardClass}" data-act="toggleGuard" title="${escapeHtml(guardTooltip)}">${guardIconHtml}<span>${guardLabel}</span></button>
                    </div>
                    <div class="ec-ops-cell is-status" data-component-id="CMP-RES-03">
                      ${statusMenuHtml}
                    </div>
                    <div class="ec-ops-cell is-ds" data-component-id="CMP-RES-03">
                      ${dsBtnHtml}
                    </div>
                  </div>
                  ${pendingHtml}`;
                }

                return `<div class="ec-combat-strip">
                <div class="ec-metrics-grid" data-component-id="CMP-HDR-04">
                  <div class="ec-metric"><div class="ec-metric-head"><span class="ec-label">Defesa Física</span></div><div class="ec-metric-val-row"><span class="ec-metric-val">${d.defPhys}</span>${actor.bonuses.defPhysGift ? `<span class="ec-metric-sub">+${actor.bonuses.defPhysGift} Dom</span>` : ""}</div></div>
                  <div class="ec-metric"><div class="ec-metric-head"><span class="ec-label">Defesa Mental</span></div><div class="ec-metric-val-row"><span class="ec-metric-val">${d.defMent}</span>${actor.bonuses.defMentGift ? `<span class="ec-metric-sub">+${actor.bonuses.defMentGift} Dom</span>` : ""}</div></div>
                  <div class="ec-metric is-lr"><div class="ec-metric-head"><span class="ec-label">LR Físico</span>${actor.bonuses.lrPhysArmor || actor.bonuses.lrPhysGift ? `<span class="ec-metric-sub">${actor.bonuses.lrPhysArmor ? `+${actor.bonuses.lrPhysArmor} Arm.` : ""}${actor.bonuses.lrPhysArmor && actor.bonuses.lrPhysGift ? " · " : ""}${actor.bonuses.lrPhysGift ? `+${actor.bonuses.lrPhysGift} Dom` : ""}</span>` : ""}</div><div class="ec-metric-val-row"><span class="ec-metric-val">${d.lrPhys}</span><span class="ec-debil-tag" title="Golpe Debilitante">${d.debilPhys}</span></div></div>
                  <div class="ec-metric is-lr"><div class="ec-metric-head"><span class="ec-label">LR Mental</span>${actor.bonuses.lrMentArmor || actor.bonuses.lrMentGift ? `<span class="ec-metric-sub">${actor.bonuses.lrMentArmor ? `+${actor.bonuses.lrMentArmor} Arm.` : ""}${actor.bonuses.lrMentArmor && actor.bonuses.lrMentGift ? " · " : ""}${actor.bonuses.lrMentGift ? `+${actor.bonuses.lrMentGift} Dom` : ""}</span>` : ""}</div><div class="ec-metric-val-row"><span class="ec-metric-val">${d.lrMent}</span><span class="ec-debil-tag" title="Golpe Debilitante">${d.debilMent}</span></div></div>
                </div>
                <div class="ec-vitality-grid">
                  <div class="ec-hp-panel" data-component-id="CMP-RES-01">
                    <div class="ec-hp-head">
                      <span class="ec-label">PV</span>
                      <span class="ec-hp-count">${d.hpVal} / ${d.hpMax}</span>
                      ${actor.bonuses.hpGmBonus ? `<span class="ec-badge">GM ${signed(actor.bonuses.hpGmBonus)}</span>` : ""}
                      ${actor.bonuses.hpGiftBonus ? `<span class="ec-badge is-good">+${actor.bonuses.hpGiftBonus} Dom</span>` : ""}
                      <div class="ec-hp-controls">
                        ${d.hpVal < d.hpMax ? `<button type="button" class="ec-icon-btn is-sm is-good" data-act="recoverHp" title="Restaurar todos os pontos">${ICONS.medkit}</button>` : ""}
                        <button type="button" class="ec-step-btn" data-act="stepHp" data-delta="-1" ${d.hpVal <= 0 ? "disabled" : ""} aria-label="Reduzir PV">−</button>
                        <button type="button" class="ec-step-btn" data-act="stepHp" data-delta="1" ${d.hpVal >= d.hpMax ? "disabled" : ""} aria-label="Aumentar PV">+</button>
                      </div>
                    </div>
                    <div class="ec-hp-units">${hpUnitsHtml}</div>
                  </div>
                  <div class="ec-guard-panel" data-component-id="CMP-RES-02">
                    <span class="ec-label">Guarda</span>
                    <button type="button" class="ec-guard-btn ${guardClass}" data-act="toggleGuard" title="${escapeHtml(guardTooltip)}">${guardIconHtml}<span>${guardLabel}</span></button>
                  </div>
                  <div class="ec-ds-panel" data-component-id="CMP-RES-03">
                    ${statusMenuHtml}
                    ${dsBtnHtml}
                  </div>
                </div>
              </div>
              <div class="ec-sequelas-bar" data-component-id="CMP-RES-04">
                <div class="ec-sequelas-head">
                  <div class="ec-sequelas-head-left">
                    <span class="ec-label">Sequelas Ativas (${actor.sequelas.length})</span>
                    ${actor.sequelas.length === 0 ? `<span class="ec-sequelas-empty-inline">Nenhuma sequela ativa.</span>` : ""}
                  </div>
                  <button type="button" class="ec-btn ec-btn-ghost ec-btn-xs" data-act="addSequela">${ICONS.plus}<span>Nova Sequela</span></button>
                </div>
                ${sequelasHtml}
              </div>
              ${pendingHtml}`;
              })()
        }
      </header>

      <nav class="ec-tabs ${isV31 ? "is-v31" : ""}" role="tablist" style="${isLimited ? "grid-template-columns:1fr" : ""}" data-component-id="CMP-NAV-01">
        ${tabs
          .map(
            (t) => `<button type="button" class="ec-tab-btn ${effectiveTab === t.id ? "is-active" : ""}" data-act="switchTab" data-tab="${t.id}" role="tab" aria-selected="${effectiveTab === t.id}">${t.icon}<span>${t.label}</span></button>`
          )
          .join("")}
      </nav>

      <div class="ec-tab-body" data-scroll-key="pc-tab-body">
        ${tabBodyHtml}
      </div>
    `;

    return wrapWindow(themeId, `Personagem (Agente): ${actor.name}`, actor.dossierCode, body);
  }

  // ---- Dispatcher por Superfície ----
  function renderSurface(surfaceId, themeId, width, height, modeOverride = state.specMode) {
    const actor = getActor();
    const ally = getAlly();
    const isProposal = modeOverride === "proposal";
    const modalHtml = state.activeModal
      ? VIEWS.renderModalOverlay(state.activeModal, state.phase2.dialogs, DATA, ICONS, { actor, ally, isProposal, isNpcPicker: surfaceId === "npc" })
      : "";
    const helpers = {
      ICONS,
      wrapWindow: wrapWindowFactory(width, height, modalHtml),
      actor,
      ally,
      isProposal,
      specMode: modeOverride,
      isGM: state.role === "gm",
      DATA,
      computeLrSubthresholdPills,
      collectNpcEffectiveAffinities,
      isNpcUnbreakableGuard,
      npcState: {
        activeTab: state.npcActiveTab,
        configOpen: state.npcConfigOpen,
        selectedSequelaId: state.npcSelectedSequelaId,
        sequelaForm: state.npcSequelaForm,
        scarForm: state.npcScarForm,
        giftForm: state.npcGiftForm,
        manForm: state.npcManForm,
        attackForm: state.npcAttackForm,
        itemForm: state.npcItemForm,
        editingCheckId: state.npcEditingCheckId,
        checkForm: state.npcCheckForm,
        affinityForm: state.affinityForm
      }
    };
    switch (surfaceId) {
      case "npc":
        return VIEWS.renderNpcSheet(modeOverride === "v31" ? getNpc() : state.phase2.npc, themeId, helpers);
      case "manifestation":
        return VIEWS.renderManifestationSheet(state.phase2.manifestation, themeId, helpers);
      case "chat":
        return VIEWS.renderChatLog(state.phase2.chat, themeId, helpers);
      case "duel":
        return VIEWS.renderDuelArena(state.phase2.duel, themeId, helpers);
      case "tactical":
        return VIEWS.renderTacticalPanel(state.phase2.tactical, themeId, helpers);
      case "dialogs":
        return VIEWS.renderDialogs(state.phase2.dialogs, DATA, themeId, helpers);
      case "pc":
      default:
        return renderCharacterSheetHtml(themeId, width, height, modeOverride);
    }
  }

  // ---- Galeria de Componentes & Estados ----
  function renderGalleryHtml() {
    const themeId = state.theme;
    const theme = DATA.THEMES[themeId];
    const styleStr = accentInlineStyle(themeId);
    return `
      <div class="lab-gallery">
        <div class="lab-gallery-header">
          <div>
            <h2>Componentes &amp; Estados — ${escapeHtml(theme.name)}</h2>
            <p>Sistema de átomos unificado para todas as 7 superfícies da Fase 2 (Ficha PC, NPC, Manifestação, Chat, Duelos, Painel Tático e Diálogos).</p>
          </div>
          <span class="lab-direction-tag">${escapeHtml(theme.tag)}</span>
        </div>

        <div class="lab-gallery-grid">
          <article class="lab-gallery-card">
            <div class="lab-gallery-card-head"><h3>Botões, Ações e Steppers</h3><span>CMP-BTN</span></div>
            <div class="ec-window lab-gallery-surface" data-theme="${themeId}" data-density="${state.density}" style="width:100%;height:auto;box-shadow:none;${styleStr}">
              <div class="lab-gallery-row">
                <button type="button" class="ec-btn ec-btn-primary">${ICONS.crosshair}<span>Atacar</span></button>
                <button type="button" class="ec-btn">${ICONS.plus}<span>Adicionar Item</span></button>
                <button type="button" class="ec-btn ec-btn-ghost">Cancelar</button>
                <button type="button" class="ec-btn" disabled>Desabilitado</button>
              </div>
              <div class="lab-gallery-row">
                <button type="button" class="ec-icon-btn is-roll">${ICONS.dice}</button>
                <button type="button" class="ec-icon-btn is-active">${ICONS.power}</button>
                <button type="button" class="ec-icon-btn is-good">${ICONS.bandage}</button>
                <button type="button" class="ec-icon-btn is-danger">${ICONS.trash}</button>
                <div class="ec-stepper"><button type="button" class="ec-step-btn">−</button><span class="ec-num-val">3</span><button type="button" class="ec-step-btn">+</button></div>
              </div>
            </div>
          </article>

          <article class="lab-gallery-card">
            <div class="lab-gallery-card-head"><h3>Estados Mecânicos &amp; Automação</h3><span>CMP-STATE</span></div>
            <div class="ec-window lab-gallery-surface" data-theme="${themeId}" data-density="${state.density}" style="width:100%;height:auto;box-shadow:none;${styleStr}">
              <div class="lab-gallery-row">
                <button type="button" class="ec-guard-btn is-high">${ICONS.shield}<span>Guarda Alta</span></button>
                <button type="button" class="ec-guard-btn is-open">${ICONS.shieldOff}<span>Guarda Aberta</span></button>
                <span class="ec-badge is-danger">DOWNED</span>
                <span class="ec-badge is-warn">EXTRA</span>
              </div>
              <div class="lab-gallery-row">
                <span class="ec-auto-badge is-automated">Auto</span>
                <span class="ec-auto-badge is-partial">Parcial</span>
                <span class="ec-auto-badge is-manual">Narrativo</span>
                <span class="ec-effect-chip">Ataque Adicional · Menor</span>
              </div>
            </div>
          </article>

          <article class="lab-gallery-card">
            <div class="lab-gallery-card-head"><h3>PV Tático, Momentum &amp; Dados</h3><span>CMP-TRACKS</span></div>
            <div class="ec-window lab-gallery-surface" data-theme="${themeId}" data-density="${state.density}" style="width:100%;height:auto;box-shadow:none;${styleStr}">
              <div class="ec-hp-units">${[1, 2, 3, 4, 5, 6].map((n) => `<span class="ec-hp-unit ${n <= 4 ? "is-filled" : "is-empty"}">${ICONS.heart}</span>`).join("")}</div>
              <div class="ec-track-pips">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<span class="ec-m-pip is-mom ${n <= 5 ? "is-filled" : ""} ${n === 3 ? "is-m3" : ""} ${n === 5 ? "is-m5" : ""}"></span>`).join("")}</div>
              <div class="lab-gallery-row">
                <span class="ec-die">5</span>
                <span class="ec-die is-crit">6</span>
                <span class="ec-die is-damage">4</span>
                <span class="ec-die is-d20">14</span>
              </div>
            </div>
          </article>

          <article class="lab-gallery-card">
            <div class="lab-gallery-card-head"><h3>Alertas, Risco Tático &amp; Prévia</h3><span>CMP-ALERT</span></div>
            <div class="ec-window lab-gallery-surface" data-theme="${themeId}" data-density="${state.density}" style="width:100%;height:auto;box-shadow:none;${styleStr}">
              <div class="ec-alert-box is-good">${ICONS.check}<span>Distribuição válida / Aplicado no alvo.</span></div>
              <div class="ec-risk-box"><span class="ec-label" style="color:var(--s-accent-bright)">Risco Tático Elevado</span><span style="font-size:12px">Ataque Inconsequente (+2) abre Guarda Alta</span></div>
              <div class="ec-preview-strip"><span class="ec-label">Fórmula</span><span class="ec-preview-formula">2d6 +5 · Dif. 12</span></div>
            </div>
          </article>
        </div>
      </div>
    `;
  }

  // ---- Renderização Principal (SEMPRE preservando scroll, exceto troca explícita de aba/superfície!) ----
  function render(opts = {}) {
    const snap = opts.resetScroll ? null : snapshotScroll();
    const stage = document.getElementById("labStage");
    const summaryEl = document.getElementById("directionSummary");
    const theme = DATA.THEMES[state.theme];
    const surf = DATA.SURFACES.find((s) => s.id === state.surface) || DATA.SURFACES[0];

    summaryEl.innerHTML = `
      <div>
        <strong>${escapeHtml(surf.label)}</strong> · ${escapeHtml(theme.name)} — ${escapeHtml(theme.summary)}
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <span class="lab-direction-tag">${escapeHtml(surf.code)}</span>
        <span class="lab-direction-tag">${state.winWidth}×${state.winHeight}px</span>
      </div>
    `;

    stage.classList.toggle("is-inspector-active", state.inspectorActive);

    if (state.view === "gallery") {
      stage.innerHTML = renderGalleryHtml();
    } else if (state.view === "compare") {
      const proposalId = state.theme === "current" ? state.lastProposalTheme : state.theme;
      const availableHalf = Math.floor((Math.max(1280, window.innerWidth) - 72) / 2);
      const compareWidth = state.surface === "chat" ? Math.min(state.winWidth, 340) : Math.min(state.winWidth, Math.max(620, availableHalf));
      const leftMode = state.specMode === "v31" ? "proposal" : "baseline";
      const rightMode = state.specMode === "v31" ? "v31" : "proposal";
      const leftLabel = state.specMode === "v31" ? "v3.0 (2d10)" : "Baseline Atual (v2.1.0 · 2d6)";
      const rightLabel = state.specMode === "v31" ? "Proposta (v3.1 · UX)" : "Proposta (v3.0 · 2d10)";
      stage.innerHTML = `
        <div class="lab-compare-grid">
          <div class="lab-window-slot">
            <div class="lab-slot-caption">
              <strong>${leftLabel}</strong>
              <span class="lab-slot-dims">${compareWidth}×${state.winHeight}px</span>
            </div>
            ${renderSurface(state.surface, proposalId, compareWidth, state.winHeight, leftMode)}
          </div>
          <div class="lab-window-slot">
            <div class="lab-slot-caption">
              <strong>${rightLabel}</strong>
              <span class="lab-slot-dims">${compareWidth}×${state.winHeight}px · ${state.role.toUpperCase()}</span>
            </div>
            ${renderSurface(state.surface, proposalId, compareWidth, state.winHeight, rightMode)}
          </div>
        </div>
      `;
    } else {
      const modeTitle = state.specMode === "v31"
        ? "Proposta (v3.1 · UX)"
        : state.specMode === "proposal"
        ? "v3.0 (2d10)"
        : "Baseline Atual (v2.1.0 · 2d6)";
      stage.innerHTML = `
        <div class="lab-window-slot">
          <div class="lab-slot-caption">
            <strong>${escapeHtml(surf.label)} — ${modeTitle} · Visão ${state.role === "gm" ? "GM" : "Jogador"}</strong>
            <span class="lab-slot-dims">${state.winWidth}×${state.winHeight}px · ${state.layout} · ${state.density}</span>
          </div>
          ${renderSurface(state.surface, state.theme, state.winWidth, state.winHeight, state.specMode)}
        </div>
      `;
    }

    if (state.inspectorActive && state.inspectedComponentId) {
      stage.querySelectorAll(`[data-component-id="${state.inspectedComponentId}"]`).forEach((el) => el.classList.add("is-inspected"));
    }

    syncToolbarUi();
    restoreScroll(snap);
  }

  function syncToolbarUi() {
    document.querySelectorAll("[data-surface-btn]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.surfaceBtn === state.surface);
    });
    document.querySelectorAll("[data-lab-view]").forEach((btn) => {
      const active = btn.dataset.labView === state.view;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeChoice === state.theme);
    });
    document.querySelectorAll("[data-spec-mode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.specMode === state.specMode);
    });
    document.querySelectorAll("[data-role-choice]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.roleChoice === state.role);
    });
    const agentSel = document.getElementById("agentSelect");
    if (agentSel) agentSel.value = state.agentKey;

    const isPc = state.surface === "pc";
    const isNpc = state.surface === "npc";
    document.getElementById("scenarioControlGroup").style.opacity = isPc ? "1" : "0.45";
    document.getElementById("npcScenarioControlGroup").style.opacity = isNpc && state.specMode === "v31" ? "1" : "0.45";
    document.getElementById("layoutControlGroup").style.opacity = isPc ? "1" : "0.45";

    const activeAccent = state.customAccent || DATA.THEMES[state.theme].defaultAccent;
    document.getElementById("customAccentInput").value = activeAccent;
    document.getElementById("accentHexLabel").textContent = activeAccent;
    document.querySelectorAll(".lab-swatch").forEach((sw) => {
      sw.classList.toggle("is-selected", sw.dataset.hex.toLowerCase() === activeAccent.toLowerCase());
    });

    document.getElementById("winWidthRange").value = state.winWidth;
    document.getElementById("winHeightRange").value = state.winHeight;
    document.getElementById("winWidthOut").textContent = `${state.winWidth}px`;
    document.getElementById("winHeightOut").textContent = `${state.winHeight}px`;

    const inspBtn = document.getElementById("inspectorToggleBtn");
    const inspBar = document.getElementById("inspectorBar");
    inspBtn.setAttribute("aria-pressed", String(state.inspectorActive));
    inspBar.hidden = !state.inspectorActive;
  }

  function switchSurface(surfaceId) {
    const surf = DATA.SURFACES.find((s) => s.id === surfaceId);
    if (!surf) return;
    state.surface = surfaceId;
    state.winWidth = surf.defaultW;
    state.winHeight = surf.defaultH;
    if (state.view === "gallery") state.view = "single";
    document.getElementById("windowPresetSelect").value = "custom";
    render({ resetScroll: true });
  }

  function initToolbar() {
    document.querySelectorAll("[data-icon]").forEach((slot) => {
      const name = slot.dataset.icon;
      if (ICONS[name]) slot.innerHTML = ICONS[name];
    });

    // Barra de Superfícies Fase 2
    const surfaceBar = document.getElementById("surfaceBar");
    surfaceBar.innerHTML = DATA.SURFACES.map(
      (s) => `
      <button type="button" class="lab-surface-btn ${s.id === state.surface ? "is-active" : ""}" data-surface-btn="${s.id}">
        <span>${escapeHtml(s.label)}</span>
        <span class="lab-surface-code">${escapeHtml(s.code)}</span>
      </button>
    `
    ).join("");
    surfaceBar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-surface-btn]");
      if (btn) switchSurface(btn.dataset.surfaceBtn);
    });

    // Swatches de cor
    const accentBar = document.getElementById("accentBar");
    const pickerWrap = accentBar.querySelector(".lab-color-picker-wrap");
    DATA.ACCENT_PRESETS.forEach((preset) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lab-swatch";
      btn.dataset.hex = preset.hex;
      btn.style.background = preset.hex;
      btn.title = `${preset.label} (${preset.hex})`;
      btn.setAttribute("aria-label", preset.label);
      btn.addEventListener("click", () => {
        state.customAccent = preset.hex;
        render();
      });
      accentBar.insertBefore(btn, pickerWrap);
    });

    document.querySelectorAll("[data-lab-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.view = btn.dataset.labView;
        if (state.view === "compare" && state.theme === "current") state.theme = state.lastProposalTheme;
        render();
      });
    });

    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.theme = btn.dataset.themeChoice;
        if (state.theme !== "current") state.lastProposalTheme = state.theme;
        render();
      });
    });
    document.querySelectorAll("[data-spec-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.specMode = btn.dataset.specMode;
        state.activeModal = null;
        if (state.specMode !== "v31" && state.activeTab === "protections") {
          state.activeTab = "stats";
        }
        render();
      });
    });
    document.querySelectorAll("[data-role-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.role = btn.dataset.roleChoice;
        render();
      });
    });
    document.getElementById("agentSelect").addEventListener("change", (e) => {
      state.agentKey = e.target.value;
      state.activeModal = null;
      render();
    });

    document.getElementById("scenarioSelect").addEventListener("change", (e) => {
      state.scenarioId = e.target.value;
      render();
    });
    document.getElementById("npcScenarioSelect").addEventListener("change", (e) => {
      state.npcScenarioId = e.target.value;
      state.npcSelectedSequelaId = null;
      state.npcEditingCheckId = null;
      state.npcConfigOpen = false;
      render();
    });
    document.getElementById("layoutSelect").addEventListener("change", (e) => {
      state.layout = e.target.value;
      render();
    });
    document.getElementById("densitySelect").addEventListener("change", (e) => {
      state.density = e.target.value;
      render();
    });
    document.getElementById("customAccentInput").addEventListener("input", (e) => {
      state.customAccent = e.target.value;
      render();
    });
    document.getElementById("resetAccentBtn").addEventListener("click", () => {
      state.customAccent = null;
      render();
      showToast("Cor de destaque restaurada.");
    });

    const presetSelect = document.getElementById("windowPresetSelect");
    presetSelect.addEventListener("change", (e) => {
      const preset = DATA.WINDOW_PRESETS.find((p) => p.id === e.target.value);
      if (!preset) return;
      state.winWidth = preset.width;
      state.winHeight = preset.height;
      render();
    });
    document.getElementById("winWidthRange").addEventListener("input", (e) => {
      state.winWidth = Number(e.target.value);
      presetSelect.value = "custom";
      render();
    });
    document.getElementById("winHeightRange").addEventListener("input", (e) => {
      state.winHeight = Number(e.target.value);
      presetSelect.value = "custom";
      render();
    });

    document.getElementById("inspectorToggleBtn").addEventListener("click", () => {
      state.inspectorActive = !state.inspectorActive;
      if (!state.inspectorActive) document.getElementById("inspectorTooltip").hidden = true;
      render();
    });

    document.getElementById("copyComponentRefBtn").addEventListener("click", () => {
      const id = state.inspectedComponentId;
      if (!id || !DATA.COMPONENTS[id]) return;
      const cmp = DATA.COMPONENTS[id];
      const snippet = `[${id} · ${DATA.THEMES[state.theme].shortName}] ${cmp.name}: `;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(snippet).then(() => showToast(`Referência copiada: ${snippet}`), () => showToast(`Referência: ${snippet}`));
      } else {
        showToast(`Referência: ${snippet}`);
      }
    });

    document.getElementById("resetScenarioBtn").addEventListener("click", () => {
      state.scenarios = DATA.createScenarios();
      state.npcScenarios = DATA.createNpcScenarios();
      state.npcSelectedSequelaId = null;
      state.npcConfigOpen = false;
      state.phase2 = DATA.createPhase2State();
      render();
      showToast("Todos os dados fictícios foram restaurados.");
    });
  }

  function initStageEvents() {
    const stage = document.getElementById("labStage");
    const tooltip = document.getElementById("inspectorTooltip");

    stage.addEventListener("mousemove", (e) => {
      if (!state.inspectorActive) { tooltip.hidden = true; return; }
      const target = e.target.closest("[data-component-id]");
      if (!target) { tooltip.hidden = true; return; }
      const id = target.dataset.componentId;
      const cmp = DATA.COMPONENTS[id];
      tooltip.textContent = cmp ? `${id} — ${cmp.name}` : id;
      tooltip.style.left = `${Math.min(window.innerWidth - 260, e.clientX + 14)}px`;
      tooltip.style.top = `${Math.max(12, e.clientY - 28)}px`;
      tooltip.hidden = false;
    });

    stage.addEventListener("mouseleave", () => { tooltip.hidden = true; });

    stage.addEventListener("contextmenu", (e) => {
      const guardBtn = e.target.closest('[data-act="toggleGuard"], [data-act="npcToggleGuard"]');
      if (!guardBtn || state.specMode !== "v31") return;
      e.preventDefault();
      if (state.role !== "gm") {
        showToast("Permissão negada: apenas o GM pode alternar Guarda Inquebrável.");
        return;
      }
      if (guardBtn.dataset.act === "npcToggleGuard") {
        const npc = getNpc();
        npc.unbreakableGuard = !npc.unbreakableGuard;
        if (npc.unbreakableGuard) npc.guardHigh = true;
        render();
        showToast(npc.unbreakableGuard ? "Guarda Inquebrável do NPC ativada (GM)." : "Guarda Inquebrável do NPC desativada.");
        return;
      }
      const actor = getActor();
      actor.unbreakableGuard = !actor.unbreakableGuard;
      if (actor.unbreakableGuard) actor.guardHigh = true;
      render();
      showToast(actor.unbreakableGuard ? "Guarda Inquebrável ativada (GM)." : "Guarda Inquebrável desativada.");
    });

    stage.addEventListener("click", (e) => {
      if (state.inspectorActive) {
        const cmpEl = e.target.closest("[data-component-id]");
        if (cmpEl) {
          e.preventDefault();
          e.stopPropagation();
          const id = cmpEl.dataset.componentId;
          state.inspectedComponentId = id;
          const cmp = DATA.COMPONENTS[id];
          document.getElementById("inspectorSelectedId").textContent = id;
          document.getElementById("inspectorSelectedDesc").textContent = cmp ? `${cmp.name} (${cmp.zone}) — ${cmp.notes}` : id;
          document.getElementById("copyComponentRefBtn").disabled = false;
          render();
          return;
        }
      }

      if (state.tacticalPopoverOpen && !e.target.closest(".ec-tactical-wrap")) {
        state.tacticalPopoverOpen = false;
        if (!e.target.closest("[data-act]")) {
          render();
          return;
        }
      }

      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const act = btn.dataset.act;
      const actor = getActor();
      const d = computeDerived(actor);
      const p2 = state.phase2;

      switch (act) {
        case "switchTab": state.activeTab = btn.dataset.tab; render({ resetScroll: true }); break;
        case "openSurface": state.activeModal = null; switchSurface(btn.dataset.surface); break;
        case "openDialogTab":
          p2.dialogs.activeDialog = btn.dataset.dlg;
          if (state.surface !== "dialogs") switchSurface("dialogs");
          else render();
          break;
        case "toggleTacticalPopover":
          state.tacticalPopoverOpen = !state.tacticalPopoverOpen;
          render();
          break;
        case "closeTacticalPopover":
          state.tacticalPopoverOpen = false;
          render();
          break;
        case "openModal":
          state.tacticalPopoverOpen = false;
          state.activeModal = btn.dataset.dlg;
          render();
          break;
        case "openRollWithAttr":
          p2.dialogs.roll.attr = btn.dataset.id;
          p2.dialogs.roll.useAdvantage = false;
          p2.dialogs.roll.lastResult = null;
          state.activeModal = "roll";
          render();
          break;
        case "openRollWithSkill": {
          const sk = DATA.SKILLS.find((s) => s.id === btn.dataset.id);
          if (sk) {
            p2.dialogs.roll.attr = sk.attr;
            p2.dialogs.roll.skill = sk.id;
          }
          p2.dialogs.roll.useAdvantage = false;
          p2.dialogs.roll.lastResult = null;
          state.activeModal = "roll";
          render();
          break;
        }
        case "cancelDialog":
          state.activeModal = null;
          render();
          showToast("Diálogo cancelado (nenhuma vantagem consumida).");
          break;
        case "closeModalBackdrop":
          if (e.target === btn) {
            state.activeModal = null;
            render();
          }
          break;
        case "setActorStatus": {
          const st = btn.dataset.status;
          actor.status = st;
          actor.downed = st === "incapacitated";
          actor.deathSaves.dead = st === "dead";
          render();
          break;
        }
        case "setPd": { const v = Number(btn.dataset.val); actor.pd = actor.pd === v ? v - 1 : v; render(); break; }
        case "toggleRes": actor.resources[btn.dataset.res] = !actor.resources[btn.dataset.res]; render(); break;
        case "setHp": {
          const v = Number(btn.dataset.val);
          actor.hpValue = actor.hpValue === v ? Math.max(0, v - 1) : v;
          if (actor.status !== "dead") {
            actor.status = actor.hpValue === 0 ? "incapacitated" : "active";
            actor.downed = actor.status === "incapacitated";
          }
          render();
          break;
        }
        case "stepHp": {
          actor.hpValue = Math.max(0, Math.min(d.hpMax, actor.hpValue + Number(btn.dataset.delta)));
          if (actor.status !== "dead") {
            actor.status = actor.hpValue === 0 ? "incapacitated" : "active";
            actor.downed = actor.status === "incapacitated";
          }
          render();
          break;
        }
        case "recoverHp":
          actor.hpValue = d.hpMax;
          if (actor.status !== "dead") { actor.status = "active"; actor.downed = false; }
          render();
          showToast("PV restaurados ao máximo.");
          break;
        case "toggleGuard": actor.guardHigh = !actor.guardHigh; render(); break;
        case "stepLucidity": {
          if (state.role !== "gm") { showToast("Apenas o GM ajusta Lucidez."); break; }
          if (!actor.lucidity) actor.lucidity = { value: 5, max: 6 };
          actor.lucidity.value = Math.max(0, Math.min(actor.lucidity.max, actor.lucidity.value + Number(btn.dataset.delta)));
          render();
          break;
        }
        case "setLucidity": {
          if (state.role !== "gm") { showToast("Apenas o GM ajusta Lucidez."); break; }
          if (!actor.lucidity) actor.lucidity = { value: 5, max: 6 };
          const v = Number(btn.dataset.val);
          actor.lucidity.value = actor.lucidity.value === v ? Math.max(0, v - 1) : v;
          render();
          break;
        }
        case "toggleAffinityActive": {
          const af = (actor.defensiveAffinities || []).find((x) => x.id === btn.dataset.id);
          if (af) af.active = af.active === false;
          render();
          break;
        }
        case "toggleFormDamageTag": {
          const code = btn.dataset.code;
          const tags = state.affinityForm.damageTags || [];
          state.affinityForm.damageTags = tags.includes(code)
            ? tags.filter((t) => t !== code)
            : [...tags, code];
          render();
          break;
        }
        case "openAffinityForm": {
          state.affinityForm.open = !state.affinityForm.open;
          if (!state.affinityForm.open) state.affinityForm.editingId = null;
          render();
          break;
        }
        case "editManualAffinity": {
          const af = (actor.defensiveAffinities || []).find((x) => x.id === btn.dataset.id);
          if (!af || af.sourceType !== "manual") break;
          state.affinityForm = {
            open: true,
            editingId: af.id,
            name: af.name || "",
            kind: af.kind || "protection",
            value: Number(af.value) || 2,
            nature: af.nature || "physical",
            origin: af.origin || "natural",
            sourceName: af.sourceName || "Concessão GM",
            damageTags: [...(af.damageTags || [])]
          };
          render();
          break;
        }
        case "cancelEditAffinity": {
          state.affinityForm = {
            open: false, editingId: null, name: "", kind: "protection", value: 2,
            nature: "physical", origin: "natural", sourceName: "Concessão GM", damageTags: ["BA"]
          };
          render();
          break;
        }
        case "saveManualAffinity": {
          if (state.role !== "gm") { showToast("Apenas o GM edita afinidades manuais."); break; }
          const f = state.affinityForm;
          const tags = Array.isArray(f.damageTags) ? [...f.damageTags] : [];
          if (tags.length === 0) { showToast("Selecione ao menos uma tag de dano."); break; }
          const name = String(f.name || "").trim() || "Afinidade Manual";
          const val = f.kind === "protection" ? Math.max(1, Math.trunc(Number(f.value) || 1)) : (DATA.VULNERABILITY_TIERS[f.kind] || 0);
          if (!Array.isArray(actor.defensiveAffinities)) actor.defensiveAffinities = [];
          if (f.editingId) {
            const existing = actor.defensiveAffinities.find((x) => x.id === f.editingId);
            if (existing) {
              Object.assign(existing, {
                name, kind: f.kind, value: val, nature: f.nature, origin: f.origin,
                sourceName: String(f.sourceName || "").trim() || "Concessão GM", damageTags: tags
              });
            }
          } else {
            actor.defensiveAffinities.push({
              id: `af-man-${Date.now()}`,
              name, kind: f.kind, value: val, nature: f.nature, origin: f.origin,
              sourceType: "manual",
              sourceName: String(f.sourceName || "").trim() || "Concessão GM",
              active: true,
              damageTags: tags
            });
          }
          state.affinityForm = {
            open: false, editingId: null, name: "", kind: "protection", value: 2,
            nature: "physical", origin: "natural", sourceName: "Concessão GM", damageTags: ["BA"]
          };
          render();
          showToast(f.editingId ? "Afinidade atualizada e LR recalculado." : "Afinidade adicionada e LR recalculado.");
          break;
        }
        case "deleteAffinity": {
          if (state.role !== "gm") { showToast("Apenas o GM remove afinidades manuais."); break; }
          actor.defensiveAffinities = (actor.defensiveAffinities || []).filter((x) => x.id !== btn.dataset.id);
          if (state.affinityForm.editingId === btn.dataset.id) state.affinityForm.editingId = null;
          render();
          showToast("Afinidade removida e LR atualizado.");
          break;
        }
        case "addSequela": actor.sequelas.push({ id: `seq-${Date.now()}`, kind: "physical", location: "Corpo", affectedAttribute: "physical", description: "" }); render(); break;
        case "addScar": {
          if (!Array.isArray(actor.scars)) actor.scars = [];
          actor.scars.push({ id: `scar-${Date.now()}`, location: "Antebraço", kind: "Física", description: "", source: "Operação de Campo" });
          render();
          break;
        }
        case "deleteScar": {
          actor.scars = (actor.scars || []).filter((s) => s.id !== btn.dataset.scarId);
          render();
          showToast("Cicatriz removida.");
          break;
        }
        case "recoverSequela":
        case "deleteSequela": actor.sequelas = actor.sequelas.filter((s) => s.id !== btn.dataset.seqId); render(); showToast(act === "recoverSequela" ? "Sequela recuperada." : "Sequela removida."); break;
        case "resolveInjury": actor.pendingInjuries = []; render(); showToast("Ferimento permanente resolvido."); break;
        case "stepLevel": {
          const oldLucMax = computeDerived(actor).lucMaxNatural;
          actor.level = Math.max(1, Math.min(10, actor.level + Number(btn.dataset.delta)));
          const newLucMax = computeDerived(actor).lucMaxNatural;
          if (actor.lucidity && actor.lucidity.max === oldLucMax) {
            actor.lucidity.max = newLucMax;
            actor.lucidity.value = Math.min(actor.lucidity.value, newLucMax);
          }
          render();
          break;
        }
        case "stepAttr": {
          const id = btn.dataset.id;
          const cap = state.role === "gm" ? 10 : d.budget.maxAttr;
          const oldLucMax = computeDerived(actor).lucMaxNatural;
          actor.attributes[id] = Math.max(0, Math.min(cap, (actor.attributes[id] || 0) + Number(btn.dataset.delta)));
          const nextDerived = computeDerived(actor);
          if (actor.hpValue > nextDerived.hpMax) actor.hpValue = nextDerived.hpMax;
          if (id === "spirit" && actor.lucidity && actor.lucidity.max === oldLucMax) {
            actor.lucidity.max = nextDerived.lucMaxNatural;
            actor.lucidity.value = Math.min(actor.lucidity.value, nextDerived.lucMaxNatural);
          }
          render();
          break;
        }
        case "stepSkill": {
          const id = btn.dataset.id;
          const cap = state.role === "gm" ? 10 : d.budget.maxSkill;
          actor.skills[id] = Math.max(0, Math.min(cap, (actor.skills[id] || 0) + Number(btn.dataset.delta)));
          render();
          break;
        }
        case "stepTacticalAdv": {
          actor.tacticalAdvantage = Math.max(0, Math.min(3, (actor.tacticalAdvantage || 0) + Number(btn.dataset.delta)));
          render();
          break;
        }
        case "clearTacticalAdv":
          actor.tacticalAdvantage = 0;
          render();
          showToast("Vantagem Tática removida.");
          break;
        case "stepDegreeBudget":
          actor.giftDegreeBudget = Math.max(0, (actor.giftDegreeBudget || 0) + Number(btn.dataset.delta));
          render();
          break;
        case "addGift": {
          const n = actor.gifts.length + 1;
          actor.gifts.push({
            id: `gift-${Date.now()}`,
            name: `Novo Dom ${n}`,
            origin: "cbq",
            originLabel: "CBQ — Treinamento Extraordinário",
            degree: 1,
            active: true,
            expanded: true,
            concept: "Treinamento operativo especializado.",
            domain: "Potência e controle corporal.",
            limitations: "Requer concentração tática.",
            price: "Fadiga muscular após o uso.",
            manifestations: []
          });
          render();
          showToast("Dom adicionado ao orçamento compartilhado.");
          break;
        }
        case "deleteGift":
          actor.gifts = actor.gifts.filter((g) => g.id !== btn.dataset.id);
          render();
          showToast("Dom removido.");
          break;
        case "resetTacticalTurn": {
          actor.tacticalAnalysisUsedThisTurn = false;
          render();
          showToast("Novo turno iniciado: Análise Tática liberada (1/turno).");
          break;
        }
        case "execRollDialog": {
          const r = p2.dialogs.roll;
          const attrObj = DATA.ATTRIBUTES.find((a) => a.id === r.attr) || DATA.ATTRIBUTES[1];
          const skillObj = DATA.SKILLS.find((s) => s.id === r.skill) || DATA.SKILLS[9];
          const attrVal = actor.attributes[attrObj.id] || 0;
          const skillVal = actor.skills[skillObj.id] || 0;
          const vt = Number(actor.tacticalAdvantage) || 0;
          const useAdv = (state.specMode === "proposal" || state.specMode === "v31") && vt > 0 && Boolean(r.useAdvantage);
          const advBonus = useAdv ? vt : 0;
          if (useAdv) { actor.tacticalAdvantage = 0; r.useAdvantage = false; }

          const { d1, d2, sum, isCrit, isFumble, diceLabel, isV3 } = rollResolutionDice(state.specMode);
          const mod = attrVal + skillVal + Number(r.situational) + (r.includeMan ? 1 : 0) + (r.applySeq ? -2 : 0) + advBonus;
          const total = sum + mod;
          const diff = Number(r.diff) || (isV3 ? 16 : 11);
          const success = isCrit || (!isFumble && total >= diff);
          const shifts = success ? Math.max(0, total - diff) : 0;
          const breakdown = [
            { label: attrObj.label, val: attrVal },
            { label: skillObj.label, val: skillVal },
            ...(Number(r.situational) ? [{ label: "Situacional", val: Number(r.situational) }] : []),
            ...(r.includeMan ? [{ label: "Manifestação", val: 1 }] : []),
            ...(r.applySeq ? [{ label: "Sequela", val: -2 }] : []),
            ...(advBonus ? [{ label: "Vantagem Tática", val: advBonus }] : [])
          ];
          const critTag = isCrit ? (isV3 ? " · CRÍTICO 19–20 (Auto)" : " · CRÍTICO (6,6)") : isFumble ? (isV3 ? " · FALHA CRÍTICA 2–3" : " · FALHA CRÍTICA (1,1)") : "";
          r.lastResult = {
            subtitle: `TESTE ${diceLabel.toUpperCase()}`,
            title: `${skillObj.label} (${attrObj.short}) · CD ${diff}`,
            d1, d2, mod, diff, total, success,
            outcomeLabel: success ? `Sucesso (+${shifts} Shifts)${critTag}` : `Falha${critTag}`,
            breakdown,
            advantageBonus: advBonus,
            rerolled: false,
            extraNote: [
              isCrit && isV3 && total < diff ? "Sucesso automático abaixo da CD: 0 Shifts." : "",
              advBonus ? `Vantagem Tática (+${advBonus}) consumida.` : ""
            ].filter(Boolean).join(" ")
          };
          render();
          break;
        }
        case "execAttackDialog": {
          const a = p2.dialogs.attack;
          const baseAtk = (actor.attributes.reflexes || 0) + (actor.skills.ranged || 0);
          const vt = Number(actor.tacticalAdvantage) || 0;
          const useAdv = (state.specMode === "proposal" || state.specMode === "v31") && vt > 0 && Boolean(a.useAdvantage);
          const advBonus = useAdv ? vt : 0;
          if (useAdv) { actor.tacticalAdvantage = 0; a.useAdvantage = false; }

          const { d1, d2, sum, isCrit, isFumble, diceLabel, isV3 } = rollResolutionDice(state.specMode);
          const mod = baseAtk + (a.reckless ? 2 : 0) + (a.extraAttack ? -2 : 0) + (a.engaged ? -1 : 0) + (a.surprise ? 4 : 0) + Number(a.sitAtk) + advBonus;
          const total = sum + mod;
          const diff = isV3 ? 16 : 12;
          const success = isCrit || (!isFumble && total >= diff);
          const shifts = success ? Math.min(5, Math.max(0, total - diff)) : 0;
          const breakdown = [
            { label: "Reflexos + Pontaria", val: baseAtk },
            ...(a.reckless ? [{ label: "Ataque Inconsequente", val: 2 }] : []),
            ...(a.extraAttack ? [{ label: "Ataque Adicional", val: -2 }] : []),
            ...(a.engaged ? [{ label: "Engajado", val: -1 }] : []),
            ...(a.surprise ? [{ label: "Surpresa", val: 4 }] : []),
            ...(advBonus ? [{ label: "Vantagem Tática", val: advBonus }] : [])
          ];
          const dmgNote = isCrit
            ? (isV3 ? `Dano Crítico: dados dobrados (4d8 + 1 + ${shifts} Shifts — fixo e Shifts não dobram).` : `Dano Crítico v2: 2d8 + 1d6 extra + 1 + ${shifts} Shifts.`)
            : success ? `Dano: 2d8 + 1 + ${shifts} Shifts (Letalidade 5).` : "";
          a.lastResult = {
            subtitle: `ATAQUE CONTEXTUAL · ${diceLabel.toUpperCase()}`,
            title: `Pistola de Serviço vs Sentinela (Def. ${diff})`,
            d1, d2, mod, diff, total, success,
            outcomeLabel: success ? `Acerto (+${shifts} Shifts)${isCrit ? " · CRÍTICO" : ""}` : `Erro${isFumble ? " · FALHA CRÍTICA" : ""}`,
            breakdown,
            advantageBonus: advBonus,
            rerolled: false,
            extraNote: [dmgNote, advBonus ? `Vantagem Tática (+${advBonus}) consumida.` : ""].filter(Boolean).join(" ")
          };
          render();
          break;
        }
        case "execTacticalAnalysis": {
          const ta = p2.dialogs.tacticalAnalysis;
          if (actor.pd <= 0) {
            showToast("Sem PD disponível: Análise Tática custa 1 PD por tentativa.");
            break;
          }
          if (actor.tacticalAnalysisUsedThisTurn) {
            showToast("Limite atingido: 1 Análise Tática por turno em combate (clique em 'Novo Turno' para testar novamente).");
            break;
          }
          actor.pd -= 1;
          actor.tacticalAnalysisUsedThisTurn = true;

          const intVal = actor.attributes.intellect || 0;
          const skillObj = DATA.SKILLS.find((s) => s.id === ta.skill) || DATA.SKILLS[7];
          const skillVal = actor.skills[skillObj.id] || 0;
          const mod = intVal + skillVal + (Number(ta.situational) || 0) + (ta.applySeq ? -2 : 0);
          const diff = Number(ta.diff) || 16;
          const { d1, d2, sum, isCrit, isFumble, diceLabel, isV3 } = rollResolutionDice(state.specMode);
          const total = sum + mod;
          const success = isCrit || (!isFumble && total >= diff);
          const shifts = success ? Math.max(0, total - diff) : 0;
          const gained = !success ? 0 : shifts >= 4 ? 3 : 2;
          const targetActor = ta.beneficiary === "ally" ? getAlly() : actor;
          const prev = Number(targetActor.tacticalAdvantage) || 0;
          if (gained > 0) targetActor.tacticalAdvantage = Math.max(prev, gained);

          ta.lastResult = {
            subtitle: `ANÁLISE TÁTICA · ${diceLabel.toUpperCase()} · −1 PD`,
            title: `${skillObj.label} (INT) → ${targetActor.name} · CD ${diff}`,
            d1, d2, mod, diff, total, success,
            outcomeLabel: !success
              ? `Falha (1 PD consumido)${isFumble ? " · FALHA CRÍTICA" : ""}`
              : gained === 3
                ? `Vantagem Tática +3 (${shifts} Shifts)`
                : `Vantagem Tática +2${isCrit && isV3 && total < diff ? " (Crítico 0 Shifts)" : ""}`,
            breakdown: [
              { label: "Intelecto", val: intVal },
              { label: skillObj.label, val: skillVal },
              ...(Number(ta.situational) ? [{ label: "Situacional", val: Number(ta.situational) }] : []),
              ...(ta.applySeq ? [{ label: "Sequela", val: -2 }] : [])
            ],
            advantageBonus: 0,
            rerolled: false,
            extraNote: gained > 0
              ? `−1 PD. ${targetActor.name} agora possui Vantagem Tática +${targetActor.tacticalAdvantage} (mantido o maior valor).`
              : `−1 PD consumido na falha. Vantagem anterior de ${targetActor.name} (+${prev}) preservada.`
          };
          render();
          break;
        }
        case "rerollDialogResult": {
          const kind = btn.dataset.kind;
          const res = p2.dialogs[kind] && p2.dialogs[kind].lastResult;
          if (!res || res.rerolled) break;
          if (actor.pd <= 0) { showToast("Sem PD suficiente para rerrolar."); break; }
          actor.pd -= 1;
          const { d1, d2, sum, isCrit, isFumble } = rollResolutionDice(state.specMode);
          const total = sum + res.mod;
          const success = isCrit || (!isFumble && total >= res.diff);
          const shifts = success ? Math.max(0, total - res.diff) : 0;
          res.d1 = d1;
          res.d2 = d2;
          res.total = total;
          res.success = success;
          res.rerolled = true;
          res.outcomeLabel = success ? `Sucesso (+${shifts} Shifts)${isCrit ? " · CRÍTICO" : ""}` : `Falha${isFumble ? " · FALHA CRÍTICA" : ""}`;
          res.extraNote = res.advantageBonus
            ? `Rerrolado com 1 PD preservando Vantagem Tática (+${res.advantageBonus}) sem novo consumo.`
            : "Rerrolado com 1 PD.";
          render();
          break;
        }
        // PC Dons & Inventário
        case "resetExtraAttack": actor.extraAttack.remaining = actor.extraAttack.cap; render(); showToast("Usos de Ataque Adicional resetados para Nova Cena."); break;
        case "toggleGiftActive": { const g = actor.gifts.find((x) => x.id === btn.dataset.id); if (g) g.active = !g.active; render(); break; }
        case "toggleGiftExpand": { const g = actor.gifts.find((x) => x.id === btn.dataset.id); if (g) g.expanded = !g.expanded; render(); break; }
        case "toggleManActive": {
          const g = actor.gifts.find((x) => x.id === btn.dataset.giftId);
          const m = g && g.manifestations.find((x) => x.id === btn.dataset.manId);
          if (m) m.active = !m.active;
          render();
          break;
        }
        case "fireWeapon": {
          const weapon = actor.inventory.weapons.find((x) => x.id === btn.dataset.id);
          if (!weapon) break;
          const lockKey = `${actor.id || "actor"}::${weapon.id}`;
          if (ammoOpLocks.has(lockKey)) break;
          ammoOpLocks.add(lockKey);
          try {
            const ammoView = VIEWS.resolveWeaponAmmoView(actor, weapon);
            if (!ammoView.usesAmmo) break;
            if (!ammoView.canFire) {
              showToast(ammoView.fireTooltip);
              break;
            }
            weapon.ammo.current = Math.max(0, ammoView.current - 1);
            render();
            showToast(`${weapon.name}: disparo realizado (${weapon.ammo.current}/${ammoView.effectiveMax} CAP).`);
          } finally {
            ammoOpLocks.delete(lockKey);
          }
          break;
        }
        case "reloadWeapon": {
          const weapon = actor.inventory.weapons.find((x) => x.id === btn.dataset.id);
          if (!weapon) break;
          const lockKey = `${actor.id || "actor"}::${weapon.id}`;
          if (ammoOpLocks.has(lockKey)) break;
          ammoOpLocks.add(lockKey);
          try {
            const ammoView = VIEWS.resolveWeaponAmmoView(actor, weapon);
            if (!ammoView.usesAmmo) break;
            if (!ammoView.canReload) {
              showToast(ammoView.reloadTooltip);
              break;
            }
            let ammoName = "Munição Manifestada";
            let reserveAfter = null;
            if (!ammoView.hasManifestedAmmo) {
              const ammoItem = ammoView.compatibleItems[0];
              if (!ammoItem) {
                showToast("Recarga indisponível: sem munição compatível no inventário.");
                break;
              }
              ammoItem.qty = Math.max(0, Math.trunc(Number(ammoItem.qty ?? 0)) - 1);
              ammoName = ammoItem.name;
              reserveAfter = ammoItem.qty;
              weapon.ammo.loadedSnapshot = {
                sourceItemId: ammoItem.id,
                name: ammoItem.name,
                category: ammoItem.ammo?.category ?? ammoView.category,
                specialType: ammoItem.ammo?.specialType ?? "conventional"
              };
            }
            weapon.ammo.current = ammoView.effectiveMax;
            render();
            const reserveMsg = reserveAfter !== null ? ` · Reserva: ${reserveAfter} un.` : "";
            showToast(`${weapon.name} recarregada (${weapon.ammo.current}/${ammoView.effectiveMax} CAP · ${ammoName}${reserveMsg}).`);
          } finally {
            ammoOpLocks.delete(lockKey);
          }
          break;
        }
        case "toggleInvEquip": {
          const list = actor.inventory[btn.dataset.kind];
          const item = list && list.find((x) => x.id === btn.dataset.id);
          if (item) item.equipped = !item.equipped;
          render();
          break;
        }
        case "stepGearQty": {
          const item = actor.inventory.gears.find((x) => x.id === btn.dataset.id);
          if (item) item.qty = Math.max(0, item.qty + Number(btn.dataset.delta));
          render();
          break;
        }
        // NPC
        case "npcSwitchTab": state.npcActiveTab = btn.dataset.tab; render({ resetScroll: true }); break;
        case "npcToggleConfig": {
          if (state.role !== "gm") { showToast("Apenas o GM pode editar atributos base do NPC."); break; }
          state.npcConfigOpen = !state.npcConfigOpen;
          render();
          break;
        }
        case "npcSetHp": {
          const npc = state.specMode === "v31" ? getNpc() : p2.npc;
          const v = Number(btn.dataset.val);
          npc.hpValue = npc.hpValue === v ? Math.max(0, v - 1) : v;
          render();
          break;
        }
        case "npcStepHp": {
          const npc = state.specMode === "v31" ? getNpc() : p2.npc;
          npc.hpValue = Math.max(0, Math.min(npc.hpMax, npc.hpValue + Number(btn.dataset.delta)));
          render();
          break;
        }
        case "npcRecoverHp": {
          const npc = state.specMode === "v31" ? getNpc() : p2.npc;
          npc.hpValue = npc.hpMax;
          render();
          showToast("Vitalidade do NPC restaurada ao máximo.");
          break;
        }
        case "npcSetLucidity": {
          if (state.role !== "gm") { showToast("Apenas o GM altera a Lucidez do NPC."); break; }
          const npc = getNpc();
          const v = Number(btn.dataset.val);
          npc.lucidity.value = npc.lucidity.value === v ? Math.max(0, v - 1) : v;
          render();
          break;
        }
        case "npcStepLucidity": {
          if (state.role !== "gm") { showToast("Apenas o GM altera a Lucidez do NPC."); break; }
          const npc = getNpc();
          npc.lucidity.value = Math.max(0, Math.min(npc.lucidity.max, npc.lucidity.value + Number(btn.dataset.delta)));
          render();
          break;
        }
        case "npcToggleGuard": {
          const npc = state.specMode === "v31" ? getNpc() : p2.npc;
          if (state.specMode === "v31" && isNpcUnbreakableGuard(npc)) {
            showToast("Guarda Inquebrável ativa (clique direito GM para alternar).");
            break;
          }
          npc.guardHigh = !npc.guardHigh;
          render();
          break;
        }
        case "npcToggleDowned": {
          const npc = getNpc();
          npc.downed = !npc.downed;
          render();
          break;
        }
        case "npcToggleRes": {
          const npc = state.specMode === "v31" ? getNpc() : p2.npc;
          npc.resources[btn.dataset.res] = !npc.resources[btn.dataset.res];
          render();
          break;
        }
        case "npcSelectSequela": {
          const id = btn.dataset.id;
          state.npcSelectedSequelaId = state.npcSelectedSequelaId === id ? null : id;
          state.npcSequelaForm.open = false;
          render();
          break;
        }
        case "npcOpenSequelaForm": {
          state.npcSequelaForm = {
            open: !state.npcSequelaForm.open,
            editingId: null,
            kind: "physical",
            location: "Tronco",
            category: "Fratura",
            description: "",
            penalty: -2
          };
          state.npcSelectedSequelaId = null;
          render();
          break;
        }
        case "npcSaveSequela": {
          const npc = getNpc();
          const f = state.npcSequelaForm;
          const desc = (f.description || "").trim();
          if (!desc) { showToast("Informe a descrição da sequela."); break; }
          if (f.editingId) {
            const idx = npc.sequelas.findIndex((s) => s.id === f.editingId);
            if (idx >= 0) npc.sequelas[idx] = { ...npc.sequelas[idx], kind: f.kind, location: f.location || "Corpo", category: f.category || "Trauma", description: desc, penalty: Number(f.penalty) || -2 };
          } else {
            const id = `nseq-${Date.now()}`;
            npc.sequelas.push({ id, kind: f.kind, location: f.location || (f.kind === "mental" ? "Cognição" : "Corpo"), category: f.category || "Trauma", description: desc, penalty: Number(f.penalty) || -2 });
          }
          state.npcSequelaForm.open = false;
          state.npcSequelaForm.editingId = null;
          render();
          showToast("Sequela registrada no NPC.");
          break;
        }
        case "npcDeleteSequela": {
          const npc = getNpc();
          npc.sequelas = npc.sequelas.filter((s) => s.id !== btn.dataset.id);
          if (state.npcSelectedSequelaId === btn.dataset.id) state.npcSelectedSequelaId = null;
          render();
          showToast("Sequela removida.");
          break;
        }
        case "npcAddCheck": {
          const npc = state.specMode === "v31" ? getNpc() : p2.npc;
          const id = `nbc-${Date.now()}`;
          npc.bonusChecks.push({ id, label: "Novo Teste Notável", bonus: 3 });
          if (state.specMode === "v31") {
            state.npcEditingCheckId = id;
            state.npcCheckForm = { label: "Novo Teste Notável", bonus: 3 };
          }
          render();
          break;
        }
        case "npcEditCheck": {
          const npc = getNpc();
          const chk = (npc.bonusChecks || []).find((c) => c.id === btn.dataset.id);
          if (!chk) break;
          state.npcEditingCheckId = chk.id;
          state.npcCheckForm = { label: chk.label, bonus: chk.bonus };
          render();
          break;
        }
        case "npcSaveCheck": {
          const npc = getNpc();
          const chk = (npc.bonusChecks || []).find((c) => c.id === state.npcEditingCheckId);
          if (chk) {
            chk.label = (state.npcCheckForm.label || "").trim() || "Teste Notável";
            chk.bonus = Number(state.npcCheckForm.bonus) || 0;
          }
          state.npcEditingCheckId = null;
          render();
          showToast("Teste notável atualizado.");
          break;
        }
        case "npcCancelCheck": {
          state.npcEditingCheckId = null;
          render();
          break;
        }
        case "npcRemoveCheck": {
          const npc = state.specMode === "v31" ? getNpc() : p2.npc;
          npc.bonusChecks = npc.bonusChecks.filter((c) => c.id !== btn.dataset.id);
          if (state.npcEditingCheckId === btn.dataset.id) state.npcEditingCheckId = null;
          render();
          break;
        }
        case "npcOpenManLibrary": {
          state.npcPickerTargetGiftId = btn.dataset.giftId || null;
          p2.dialogs.picker.selected = [];
          p2.dialogs.picker.query = "";
          p2.dialogs.picker.category = "all";
          state.activeModal = "picker";
          render();
          break;
        }
        case "npcApplyPickerManifestations": {
          const npc = getNpc();
          const selectedIds = p2.dialogs.picker.selected || [];
          if (selectedIds.length === 0) {
            showToast("Selecione ao menos um efeito na biblioteca.");
            break;
          }
          const targetGift = state.npcPickerTargetGiftId
            ? (npc.gifts || []).find((g) => g.id === state.npcPickerTargetGiftId)
            : null;
          let added = 0;
          for (const effId of selectedIds) {
            const ef = DATA.EFFECT_CATALOG_SAMPLE.find((x) => x.id === effId);
            if (!ef) continue;
            const man = {
              id: `nman-lib-${Date.now()}-${added}`,
              name: ef.label,
              activation: ef.cat === "off" ? "active" : "passive",
              activationLabel: ef.cat === "off" ? "Ação" : "Passiva",
              pmCost: 3,
              active: true,
              description: ef.desc,
              grantsUnbreakableGuard: ef.id === "unbreakableGuard",
              grantsAffinity: null
            };
            if (targetGift) {
              targetGift.manifestations.push(man);
              targetGift.expanded = true;
            } else {
              npc.independentManifestations.push(man);
            }
            added += 1;
          }
          state.activeModal = null;
          state.npcPickerTargetGiftId = null;
          p2.dialogs.picker.selected = [];
          render();
          showToast(`${added} manifestação(ões) adicionada(s) ao NPC.`);
          break;
        }
        case "npcOpenAttackForm": {
          state.npcAttackForm.open = !state.npcAttackForm.open;
          render();
          break;
        }
        case "npcToggleAttackFormTag": {
          const code = btn.dataset.code;
          const tags = state.npcAttackForm.damageTags || [];
          state.npcAttackForm.damageTags = tags.includes(code)
            ? (tags.length > 1 ? tags.filter((c) => c !== code) : tags)
            : [...tags, code];
          render();
          break;
        }
        case "npcSaveAttack": {
          const npc = getNpc();
          const f = state.npcAttackForm;
          const name = (f.name || "").trim();
          if (!name) { showToast("Informe o nome do ataque."); break; }
          npc.attacks.push({
            id: `natk-${Date.now()}`,
            name,
            bonus: Number(f.bonus) || 0,
            damage: (f.damage || "1d8+2").trim(),
            lethality: Math.max(1, Number(f.lethality) || 4),
            range: f.range || "Imediata",
            nature: f.nature || "physical",
            damageTags: f.damageTags?.length ? [...f.damageTags] : ["CO"]
          });
          state.npcAttackForm = { open: false, name: "", bonus: 4, damage: "2d6+1", lethality: 4, range: "Imediata", nature: "physical", damageTags: ["CO"] };
          render();
          showToast(`Ataque '${name}' adicionado.`);
          break;
        }
        case "npcDeleteAttack": {
          const npc = getNpc();
          npc.attacks = npc.attacks.filter((a) => a.id !== btn.dataset.id);
          render();
          break;
        }
        case "npcFireAttack": {
          const npc = getNpc();
          const atk = npc.attacks.find((a) => a.id === btn.dataset.id);
          if (!atk?.ammo?.usesAmmo) break;
          if (atk.ammo.current <= 0) { showToast("Sem munição carregada — recarregue antes de disparar."); break; }
          atk.ammo.current -= 1;
          render();
          const spec = atk.ammo.loadedSnapshot?.name ? ` · ${atk.ammo.loadedSnapshot.name}` : "";
          showToast(`Disparo com ${atk.name} (${atk.ammo.current}/${atk.ammo.max} CAP${spec}).`);
          break;
        }
        case "npcReloadAttack": {
          const npc = getNpc();
          const atk = npc.attacks.find((a) => a.id === btn.dataset.id);
          if (!atk?.ammo?.usesAmmo) break;
          const needed = Math.max(0, atk.ammo.max - atk.ammo.current);
          if (needed <= 0) { showToast("Arma já está completamente carregada."); break; }
          const compat = (npc.inventory.gears || []).find((g) => g?.ammo?.isAmmo && g.ammo.category === atk.ammo.category && g.qty > 0);
          if (!compat) { showToast("Sem munição compatível no inventário do NPC."); break; }
          const loaded = Math.min(needed, compat.qty);
          compat.qty -= loaded;
          atk.ammo.current += loaded;
          atk.ammo.loadedSnapshot = { name: compat.name, specialType: compat.ammo.specialType || "conventional" };
          render();
          showToast(`${atk.name} recarregada (${atk.ammo.current}/${atk.ammo.max} CAP · ${compat.name}).`);
          break;
        }
        case "npcOpenGiftForm": {
          state.npcGiftForm = { open: !state.npcGiftForm.open, editingId: null, name: "", degree: 2, origin: "Inato", concept: "" };
          state.npcManForm.open = false;
          render();
          break;
        }
        case "npcSaveGift": {
          const npc = getNpc();
          const f = state.npcGiftForm;
          const name = (f.name || "").trim();
          if (!name) { showToast("Informe o nome do Dom."); break; }
          if (f.editingId) {
            const g = npc.gifts.find((x) => x.id === f.editingId);
            if (g) Object.assign(g, { name, degree: Math.max(1, Number(f.degree) || 1), origin: f.origin || "Inato", concept: f.concept || "" });
          } else {
            npc.gifts.push({ id: `ngft-${Date.now()}`, name, degree: Math.max(1, Number(f.degree) || 1), origin: f.origin || "Inato", concept: f.concept || "", active: true, expanded: true, manifestations: [] });
          }
          state.npcGiftForm.open = false;
          state.npcGiftForm.editingId = null;
          render();
          showToast(`Dom '${name}' salvo.`);
          break;
        }
        case "npcToggleGiftActive": {
          const npc = getNpc();
          const g = npc.gifts.find((x) => x.id === btn.dataset.id);
          if (g) g.active = !g.active;
          render();
          break;
        }
        case "npcToggleGiftExpand": {
          const npc = getNpc();
          const g = npc.gifts.find((x) => x.id === btn.dataset.id);
          if (g) g.expanded = !g.expanded;
          render();
          break;
        }
        case "npcEditGift": {
          const npc = getNpc();
          const g = npc.gifts.find((x) => x.id === btn.dataset.id);
          if (!g) break;
          state.npcGiftForm = { open: true, editingId: g.id, name: g.name, degree: g.degree, origin: g.origin, concept: g.concept || "" };
          render();
          break;
        }
        case "npcDeleteGift": {
          const npc = getNpc();
          npc.gifts = npc.gifts.filter((x) => x.id !== btn.dataset.id);
          render();
          showToast("Dom removido do NPC.");
          break;
        }
        case "npcOpenManForm": {
          const giftId = btn.dataset.giftId || null;
          state.npcManForm = { open: true, editingId: null, giftId, name: "", activation: "passive", pmCost: 2, description: "", grantsUnbreakableGuard: false };
          state.npcGiftForm.open = false;
          render();
          break;
        }
        case "npcCloseManForm": {
          state.npcManForm.open = false;
          state.npcManForm.editingId = null;
          render();
          break;
        }
        case "npcSaveMan": {
          const npc = getNpc();
          const f = state.npcManForm;
          const name = (f.name || "").trim();
          if (!name) { showToast("Informe o nome da Manifestação."); break; }
          const actLabels = { passive: "Passiva", active: "Ação", reactive: "Reação" };
          const payload = {
            id: f.editingId || `nman-${Date.now()}`,
            name,
            activation: f.activation || "passive",
            activationLabel: actLabels[f.activation] || "Passiva",
            pmCost: Math.max(0, Number(f.pmCost) || 0),
            active: true,
            description: f.description || "",
            grantsUnbreakableGuard: Boolean(f.grantsUnbreakableGuard),
            grantsAffinity: null
          };
          if (f.giftId) {
            const g = npc.gifts.find((x) => x.id === f.giftId);
            if (g) {
              if (f.editingId) {
                const idx = g.manifestations.findIndex((m) => m.id === f.editingId);
                if (idx >= 0) g.manifestations[idx] = { ...g.manifestations[idx], ...payload };
              } else {
                g.manifestations.push(payload);
                g.expanded = true;
              }
            }
          } else {
            if (f.editingId) {
              const idx = npc.independentManifestations.findIndex((m) => m.id === f.editingId);
              if (idx >= 0) npc.independentManifestations[idx] = { ...npc.independentManifestations[idx], ...payload };
            } else {
              npc.independentManifestations.push(payload);
            }
          }
          state.npcManForm.open = false;
          state.npcManForm.editingId = null;
          render();
          showToast(`Manifestação '${name}' salva.`);
          break;
        }
        case "npcToggleManActive": {
          const npc = getNpc();
          const giftId = btn.dataset.giftId;
          const manId = btn.dataset.manId;
          const man = giftId
            ? npc.gifts.find((g) => g.id === giftId)?.manifestations.find((m) => m.id === manId)
            : npc.independentManifestations.find((m) => m.id === manId);
          if (man) man.active = !man.active;
          render();
          break;
        }
        case "npcEditMan": {
          const npc = getNpc();
          const giftId = btn.dataset.giftId || null;
          const manId = btn.dataset.manId;
          const man = giftId
            ? npc.gifts.find((g) => g.id === giftId)?.manifestations.find((m) => m.id === manId)
            : npc.independentManifestations.find((m) => m.id === manId);
          if (!man) break;
          state.npcManForm = { open: true, editingId: man.id, giftId, name: man.name, activation: man.activation || "passive", pmCost: man.pmCost ?? 2, description: man.description || "", grantsUnbreakableGuard: Boolean(man.grantsUnbreakableGuard) };
          render();
          break;
        }
        case "npcDeleteMan": {
          const npc = getNpc();
          const giftId = btn.dataset.giftId;
          const manId = btn.dataset.manId;
          if (giftId) {
            const g = npc.gifts.find((x) => x.id === giftId);
            if (g) g.manifestations = g.manifestations.filter((m) => m.id !== manId);
          } else {
            npc.independentManifestations = npc.independentManifestations.filter((m) => m.id !== manId);
          }
          render();
          break;
        }
        case "npcOpenAffinityForm": {
          state.affinityForm = {
            ...state.affinityForm,
            open: !state.affinityForm.open,
            editingId: null,
            name: "",
            kind: "protection",
            value: 2,
            nature: "physical",
            origin: "natural",
            sourceName: "Concessão GM",
            damageTags: ["CO"]
          };
          render();
          break;
        }
        case "npcSaveManualAffinity": {
          if (state.role !== "gm") { showToast("Apenas o GM pode gerenciar afinidades manuais."); break; }
          const npc = getNpc();
          const f = state.affinityForm;
          const name = (f.name || "").trim();
          if (!name) { showToast("Informe o nome da afinidade."); break; }
          if (!f.damageTags || f.damageTags.length === 0) { showToast("Selecione ao menos um tipo de dano."); break; }
          const payload = {
            id: f.editingId || `naf-${Date.now()}`,
            name,
            kind: f.kind || "protection",
            value: f.kind === "protection" ? Math.max(1, Math.min(15, Number(f.value) || 1)) : (DATA.VULNERABILITY_TIERS[f.kind] || 0),
            nature: f.nature || "both",
            origin: f.origin || "natural",
            sourceType: "manual",
            sourceName: (f.sourceName || "Concessão GM").trim(),
            active: true,
            damageTags: [...f.damageTags]
          };
          if (f.editingId) {
            const idx = npc.defensiveAffinities.findIndex((a) => a.id === f.editingId);
            if (idx >= 0) npc.defensiveAffinities[idx] = payload;
          } else {
            npc.defensiveAffinities.push(payload);
          }
          state.affinityForm = { open: false, editingId: null, name: "", kind: "protection", value: 2, nature: "physical", origin: "natural", sourceName: "Concessão GM", damageTags: ["CO"] };
          render();
          showToast(`Afinidade '${name}' aplicada e pílulas LR atualizadas.`);
          break;
        }
        case "npcEditManualAffinity": {
          if (state.role !== "gm") break;
          const npc = getNpc();
          const af = (npc.defensiveAffinities || []).find((a) => a.id === btn.dataset.id);
          if (!af) break;
          state.affinityForm = { open: true, editingId: af.id, name: af.name, kind: af.kind, value: af.value || 2, nature: af.nature || "both", origin: af.origin || "natural", sourceName: af.sourceName || "Concessão GM", damageTags: [...(af.damageTags || [])] };
          render();
          break;
        }
        case "npcDeleteAffinity": {
          if (state.role !== "gm") break;
          const npc = getNpc();
          npc.defensiveAffinities = (npc.defensiveAffinities || []).filter((a) => a.id !== btn.dataset.id);
          render();
          showToast("Afinidade removida.");
          break;
        }
        case "npcToggleAffinityActive": {
          const npc = getNpc();
          const af = (npc.defensiveAffinities || []).find((a) => a.id === btn.dataset.id);
          if (af) af.active = af.active === false;
          render();
          break;
        }
        case "npcToggleInvEquip": {
          const npc = getNpc();
          const list = npc.inventory[btn.dataset.kind];
          const item = list && list.find((x) => x.id === btn.dataset.id);
          if (item) item.equipped = !item.equipped;
          render();
          break;
        }
        case "npcStepGearQty": {
          const npc = getNpc();
          const item = npc.inventory.gears.find((x) => x.id === btn.dataset.id);
          if (item) item.qty = Math.max(0, item.qty + Number(btn.dataset.delta));
          render();
          break;
        }
        case "npcOpenItemForm": {
          state.npcItemForm.open = !state.npcItemForm.open;
          render();
          break;
        }
        case "npcSaveItem": {
          const npc = getNpc();
          const f = state.npcItemForm;
          const name = (f.name || "").trim();
          if (!name) { showToast("Informe o nome do item."); break; }
          if (f.kind === "armor") {
            npc.inventory.armors.push({ id: `narm-${Date.now()}`, name, equipped: true, physLr: 1, mentLr: 0, note: f.note || "Equipamento defensivo", grantsAffinity: null });
          } else {
            npc.inventory.gears.push({ id: `ngear-${Date.now()}`, name, category: f.category || "Equipamento", qty: Math.max(1, Number(f.qty) || 1), equipped: true, note: f.note || "" });
          }
          state.npcItemForm = { open: false, kind: "gear", name: "", category: "Equipamento", qty: 1, note: "" };
          render();
          showToast(`Item '${name}' adicionado ao inventário.`);
          break;
        }
        case "npcDeleteItem": {
          const npc = getNpc();
          const kind = btn.dataset.kind;
          if (npc.inventory[kind]) npc.inventory[kind] = npc.inventory[kind].filter((x) => x.id !== btn.dataset.id);
          render();
          break;
        }
        case "npcOpenScarForm": {
          state.npcScarForm = { open: !state.npcScarForm.open, editingId: null, location: "", kind: "Física", description: "", source: "" };
          render();
          break;
        }
        case "npcEditScar": {
          const npc = getNpc();
          const sc = (npc.scars || []).find((s) => s.id === btn.dataset.id);
          if (!sc) break;
          state.npcScarForm = { open: true, editingId: sc.id, location: sc.location || "", kind: sc.kind || "Física", description: sc.description || "", source: sc.source || "" };
          render();
          break;
        }
        case "npcSaveScar": {
          const npc = getNpc();
          const f = state.npcScarForm;
          const desc = (f.description || "").trim();
          if (!desc) { showToast("Informe a descrição da cicatriz permanente."); break; }
          const payload = { id: f.editingId || `nscar-${Date.now()}`, location: f.location || "Corpo", kind: f.kind || "Física", description: desc, source: f.source || "Registro" };
          if (f.editingId) {
            const idx = npc.scars.findIndex((s) => s.id === f.editingId);
            if (idx >= 0) npc.scars[idx] = payload;
          } else {
            npc.scars.push(payload);
          }
          state.npcScarForm.open = false;
          state.npcScarForm.editingId = null;
          render();
          showToast("Cicatriz permanente salva.");
          break;
        }
        case "npcDeleteScar": {
          const npc = getNpc();
          npc.scars = (npc.scars || []).filter((s) => s.id !== btn.dataset.id);
          render();
          break;
        }
        // Manifestação
        case "manApplySuggestedPm": p2.manifestation.pmCost = Number(btn.dataset.val); render(); showToast(`Custo em PM atualizado para ${btn.dataset.val} PM.`); break;
        // Chat
        case "chatApplyAttack": p2.chat.attackApplied = true; render(); showToast("Dano aplicado ao alvo (demonstração)."); break;
        case "chatRegisterDs": p2.chat.deathSaveRegistered = true; render(); showToast("Death Save registrado na ficha."); break;
        case "chatTogglePdReroll": p2.chat.pdRerolled = !p2.chat.pdRerolled; render(); break;
        // Duelos
        case "duelToggleMode": p2.duel.mode = p2.duel.mode === "active" ? "setup" : "active"; render(); break;
        case "duelToggleShow": p2.duel.showToAll = !p2.duel.showToAll; render(); break;
        case "duelToggleChat": p2.duel.publishChat = !p2.duel.publishChat; render(); break;
        case "duelDismissPopup": p2.duel.showPopup = false; render(); break;
        case "duelUnlockAll": p2.duel.duelistA.locked = false; p2.duel.duelistB.locked = false; render(); showToast("Escolhas destravadas pelo GM."); break;
        case "duelStance": p2.duel[btn.dataset.side === "A" ? "duelistA" : "duelistB"].stance = btn.dataset.val; render(); break;
        case "duelBid": p2.duel[btn.dataset.side === "A" ? "duelistA" : "duelistB"].bid = Number(btn.dataset.val); render(); break;
        case "duelLock": p2.duel[btn.dataset.side === "A" ? "duelistA" : "duelistB"].locked = true; render(); showToast(`Escolha secreta do Duelista ${btn.dataset.side} travada.`); break;
        // Painel Tático
        case "tacToggleRes": {
          const c = p2.tactical.combatants.find((x) => x.id === btn.dataset.id);
          if (c) c.res[btn.dataset.res] = !c.res[btn.dataset.res];
          render();
          break;
        }
        case "tacResetRes": {
          const c = p2.tactical.combatants.find((x) => x.id === btn.dataset.id);
          if (c) c.res = { mainActionUsed: false, movementUsed: false, reactionUsed: false };
          render();
          break;
        }
        case "tacRemoveEng": p2.tactical.engagements = p2.tactical.engagements.filter((x) => x.id !== btn.dataset.id); render(); break;
        // Seletor de Efeitos
        case "pickerCat": p2.dialogs.picker.category = btn.dataset.val; render(); break;
        case "demoAction": showToast(`Demonstração · ${btn.dataset.msg}`); break;
        default: break;
      }
    });

    stage.addEventListener("change", (e) => {
      const el = e.target;
      const actor = getActor();
      const p2 = state.phase2;

      if (el.dataset.act === "toggleCreationMode") { actor.creationMode = el.checked; render(); return; }
      if (el.dataset.act === "togglePcLimited") { actor.limitedPreview = el.checked; render(); return; }
      if (el.dataset.act === "toggleNpcLimited") {
        if (state.specMode === "v31") getNpc().limitedPreview = el.checked;
        else p2.npc.limitedPreview = el.checked;
        render();
        return;
      }
      if (el.dataset.npcCfg) {
        const npc = getNpc();
        const key = el.dataset.npcCfg;
        if (key === "hpMax") {
          npc.hpMax = Math.max(1, Math.min(60, Number(el.value) || 1));
          npc.hpValue = Math.min(npc.hpValue, npc.hpMax);
        } else if (key === "lucMax") {
          npc.lucidity.max = Math.max(1, Math.min(20, Number(el.value) || 1));
          npc.lucidity.value = Math.min(npc.lucidity.value, npc.lucidity.max);
        } else if (["initiativeBonus", "genericCheckBonus", "defPhys", "defMent", "lrPhys", "lrMent"].includes(key)) {
          npc[key] = Number(el.value) || 0;
        } else {
          npc[key] = el.value;
        }
        render();
        return;
      }
      if (el.dataset.npcCheckForm) {
        const k = el.dataset.npcCheckForm;
        state.npcCheckForm[k] = k === "bonus" ? (Number(el.value) || 0) : el.value;
        return;
      }
      if (el.dataset.npcSeqForm) {
        const key = el.dataset.npcSeqForm;
        state.npcSequelaForm[key] = key === "penalty" ? (Number(el.value) || -2) : el.value;
        if (el.tagName === "SELECT") render();
        return;
      }
      if (el.dataset.npcSeqEdit && el.dataset.seqId) {
        const npc = getNpc();
        const seq = npc.sequelas.find((s) => s.id === el.dataset.seqId);
        if (seq) {
          seq[el.dataset.npcSeqEdit] = el.dataset.npcSeqEdit === "penalty" ? (Number(el.value) || -2) : el.value;
          if (el.tagName === "SELECT") render();
        }
        return;
      }
      if (el.dataset.npcScarForm) { state.npcScarForm[el.dataset.npcScarForm] = el.value; return; }
      if (el.dataset.npcGiftForm) { state.npcGiftForm[el.dataset.npcGiftForm] = el.dataset.npcGiftForm === "degree" ? (Number(el.value) || 1) : el.value; return; }
      if (el.dataset.npcManForm) {
        const k = el.dataset.npcManForm;
        state.npcManForm[k] = k === "grantsUnbreakableGuard" ? el.checked : (k === "pmCost" ? (Number(el.value) || 0) : el.value);
        return;
      }
      if (el.dataset.npcAtkForm) {
        const k = el.dataset.npcAtkForm;
        state.npcAttackForm[k] = (k === "bonus" || k === "lethality") ? (Number(el.value) || 0) : el.value;
        return;
      }
      if (el.dataset.npcItemForm) {
        const k = el.dataset.npcItemForm;
        state.npcItemForm[k] = k === "qty" ? (Number(el.value) || 1) : el.value;
        if (el.tagName === "SELECT") render();
        return;
      }
      if (el.dataset.act === "npcToggleResilience") { p2.npc.supernaturalResilience = el.checked; render(); return; }
      if (el.dataset.act === "manToggleActive") { p2.manifestation.active = el.checked; render(); return; }
      if (el.dataset.act === "manToggleEffect") {
        const ef = p2.manifestation.effects.find((x) => x.id === el.dataset.id);
        if (ef) ef.enabled = el.checked;
        render();
        return;
      }
      if (el.dataset.act === "pickerToggle") {
        const id = el.dataset.id;
        const sel = p2.dialogs.picker.selected;
        p2.dialogs.picker.selected = el.checked ? [...new Set([...sel, id])] : sel.filter((x) => x !== id);
        render();
        return;
      }
      if (el.dataset.act === "setGiftDegree") {
        const g = actor.gifts.find((x) => x.id === el.dataset.id);
        const maxDeg = (state.specMode === "proposal" || state.specMode === "v31") ? 10 : 5;
        if (g) g.degree = Math.max(1, Math.min(maxDeg, Number(el.value) || 1));
        render();
        return;
      }
      if (el.dataset.act === "setGiftOrigin") {
        const g = actor.gifts.find((x) => x.id === el.dataset.id);
        const orig = DATA.GIFT_ORIGINS.find((o) => o.id === el.value);
        if (g && orig) { g.origin = orig.id; g.originLabel = orig.label; }
        render();
        return;
      }
      if (el.dataset.manEffInt) {
        const ef = p2.manifestation.effects.find((x) => x.id === el.dataset.manEffInt);
        if (ef) ef.intensity = el.value;
        render();
        return;
      }
      if (el.dataset.manCalc) { p2.manifestation.pmCalc[el.dataset.manCalc] = el.value; render(); return; }
      if (el.dataset.manNum) { p2.manifestation[el.dataset.manNum] = Math.max(0, Number(el.value) || 0); render(); return; }
      if (el.dataset.npcNum) { p2.npc[el.dataset.npcNum] = Math.max(0, Number(el.value) || 0); render(); return; }
      if (el.dataset.npcField === "category") { p2.npc.category = el.value; render(); return; }
      if (el.dataset.dlgRoll) { p2.dialogs.roll[el.dataset.dlgRoll] = Number(el.value) || 0; render(); return; }
      if (el.dataset.dlgRollStr) { p2.dialogs.roll[el.dataset.dlgRollStr] = el.value; render(); return; }
      if (el.dataset.dlgRollBool) { p2.dialogs.roll[el.dataset.dlgRollBool] = el.checked; render(); return; }
      if (el.dataset.dlgAtkBool) { p2.dialogs.attack[el.dataset.dlgAtkBool] = el.checked; render(); return; }
      if (el.dataset.dlgTaStr) { p2.dialogs.tacticalAnalysis[el.dataset.dlgTaStr] = el.value; render(); return; }
      if (el.dataset.dlgTaNum) { p2.dialogs.tacticalAnalysis[el.dataset.dlgTaNum] = Number(el.value) || 0; render(); return; }
      if (el.dataset.dlgTaBool) { p2.dialogs.tacticalAnalysis[el.dataset.dlgTaBool] = el.checked; render(); return; }
      if (el.dataset.afForm) {
        state.affinityForm[el.dataset.afForm] = el.dataset.afForm === "value" ? (Number(el.value) || 1) : el.value;
        if (el.tagName === "SELECT") render();
        return;
      }
      if (el.dataset.seqId && el.dataset.seqField) {
        const seq = actor.sequelas.find((s) => s.id === el.dataset.seqId);
        if (seq) { seq[el.dataset.seqField] = el.value; if (el.tagName === "SELECT") render(); }
      }
    });

    stage.addEventListener("input", (e) => {
      const el = e.target;
      const actor = getActor();
      if (el.dataset.npcCheckForm) {
        const k = el.dataset.npcCheckForm;
        state.npcCheckForm[k] = k === "bonus" ? (Number(el.value) || 0) : el.value;
        return;
      }
      if (el.dataset.npcSeqForm) {
        const k = el.dataset.npcSeqForm;
        state.npcSequelaForm[k] = k === "penalty" ? (Number(el.value) || -2) : el.value;
        return;
      }
      if (el.dataset.npcSeqEdit && el.dataset.seqId) {
        const seq = getNpc().sequelas.find((s) => s.id === el.dataset.seqId);
        if (seq) seq[el.dataset.npcSeqEdit] = el.dataset.npcSeqEdit === "penalty" ? (Number(el.value) || -2) : el.value;
        return;
      }
      if (el.dataset.npcScarForm) { state.npcScarForm[el.dataset.npcScarForm] = el.value; return; }
      if (el.dataset.npcGiftForm) { state.npcGiftForm[el.dataset.npcGiftForm] = el.value; return; }
      if (el.dataset.npcManForm) { state.npcManForm[el.dataset.npcManForm] = el.value; return; }
      if (el.dataset.npcAtkForm) { state.npcAttackForm[el.dataset.npcAtkForm] = el.value; return; }
      if (el.dataset.npcItemForm) { state.npcItemForm[el.dataset.npcItemForm] = el.value; return; }
      if (el.dataset.npcDescField) { getNpc()[el.dataset.npcDescField] = el.value; return; }
      if (el.dataset.afForm) {
        state.affinityForm[el.dataset.afForm] = el.dataset.afForm === "value" ? (Number(el.value) || 1) : el.value;
        return;
      }
      if (el.dataset.scarId && el.dataset.scarField) {
        const scar = (actor.scars || []).find((s) => s.id === el.dataset.scarId);
        if (scar) scar[el.dataset.scarField] = el.value;
        return;
      }
      if (el.dataset.seqId && (el.dataset.seqField === "description" || el.dataset.seqField === "location")) {
        const seq = actor.sequelas.find((s) => s.id === el.dataset.seqId);
        if (seq) seq[el.dataset.seqField] = el.value;
        return;
      }
      if (el.dataset.act === "editName") {
        actor.name = el.value;
        stage.querySelectorAll(".ec-win-title span:first-child").forEach((sp) => { sp.textContent = `Personagem (Agente): ${actor.name}`; });
        return;
      }
      if (el.dataset.giftField === "name") {
        const g = actor.gifts.find((x) => x.id === el.dataset.id);
        if (g) g.name = el.value;
        return;
      }
      if (el.dataset.bioField) { actor.bio[el.dataset.bioField] = el.value; return; }
      if (el.dataset.actorField) { actor[el.dataset.actorField] = el.value; return; }
      if (el.hasAttribute("data-dlg-picker-search")) {
        const pos = el.selectionStart;
        state.phase2.dialogs.picker.query = el.value;
        render();
        const freshInput = stage.querySelector("[data-dlg-picker-search]");
        if (freshInput) { freshInput.focus(); try { freshInput.setSelectionRange(pos, pos); } catch {} }
      }
    });
  }

  initToolbar();
  initStageEvents();
  render();
})();
