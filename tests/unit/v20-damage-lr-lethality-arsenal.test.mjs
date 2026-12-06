import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { RULES, SCHEMA_VERSION, SYSTEM_VERSION } from "../../module/constants.mjs";
import {
  calculateCharacterDerived,
  calculateNpcDerived,
  calculateResistanceThreshold
} from "../../module/services/calculations.mjs";
import {
  calculateDamage,
  calculateHit,
  classifyDamageTier,
  resolveDamageImpact,
  resolveWeaponBaseLethality
} from "../../module/services/combat.mjs";
import {
  applyV2DamagePlan,
  shouldPromptPostDamageSequela
} from "../../module/services/consequences.mjs";
import {
  EFFECT_CATALOG,
  getEffectDefinition,
  normalizeEffectTypeId
} from "../../module/services/effects-catalog.mjs";
import {
  collectActiveManifestationModifiers,
  resolveEffectiveLethality,
  resolveStackedModifiers
} from "../../module/services/modifiers.mjs";
import { DEFAULT_WEAPON_PRESETS } from "../../module/services/ranges.mjs";
import {
  buildV2ActorMigrationUpdate,
  buildV2ManifestationMigrationUpdate,
  buildV2WeaponMigrationUpdate
} from "../../module/services/migrations.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

describe("Echoes v2.0 — Limiar de Resistência (LR) e Golpe Debilitante (2×LR)", () => {
  it("calcula exatamente a tabela canônica de LR e Golpe Debilitante (com armadura e Dons antes de multiplicar por 2)", () => {
    // Físico 0 -> RF = 0, LR = 9, Debilitante = 18
    const c0 = calculateCharacterDerived({ attributes: { physical: 0, spirit: 0 } }, []);
    expect(c0.rf).toBe(0);
    expect(c0.lr.physical).toBe(9);
    expect(c0.debilitating.physical).toBe(18);

    // Físico 3 + Colete (+1) -> RF = round(1.8) = 2, LR = 9 + 2 + 1 = 12, Debilitante = 24
    const c3 = calculateCharacterDerived(
      { attributes: { physical: 3, spirit: 0 } },
      [{ type: "armor", system: { equipped: true, physicalThresholdBonus: 1, mentalThresholdBonus: 0 } }]
    );
    expect(c3.rf).toBe(2);
    expect(c3.lr.physical).toBe(12);
    expect(c3.debilitating.physical).toBe(24);

    // Físico 5 + Armadura (+3) + Fortalecer Limiares (+2) -> RF = 3, LR = 9 + 3 + 3 + 2 = 17, Debilitante = 34
    const c5 = calculateCharacterDerived(
      { attributes: { physical: 5, spirit: 0 } },
      [
        { type: "armor", system: { equipped: true, physicalThresholdBonus: 3, mentalThresholdBonus: 0 } },
        {
          id: "man_lr_2",
          name: "Pele de Ferro",
          type: "manifestation",
          system: {
            active: true,
            schemaVersion: 4,
            effectInstances: [
              { id: "eff_lr", type: "strengthenThresholds", enabled: true, config: { intensity: "major", thresholdKind: "physical" } }
            ]
          }
        }
      ]
    );
    expect(c5.rf).toBe(3);
    expect(c5.lr.physical).toBe(17);
    expect(c5.debilitating.physical).toBe(34);

    // Espírito 4 -> RM = round(2.4) = 2, LR Mental = 11, Debilitante Mental = 22
    const m4 = calculateCharacterDerived({ attributes: { physical: 0, spirit: 4 } }, []);
    expect(m4.rm).toBe(2);
    expect(m4.lr.mental).toBe(11);
    expect(m4.debilitating.mental).toBe(22);

    // Função pura calculateResistanceThreshold cobre todos os valores 0..5
    expect(calculateResistanceThreshold(0)).toMatchObject({ resistance: 0, lr: 9, debilitating: 18 });
    expect(calculateResistanceThreshold(1)).toMatchObject({ resistance: 1, lr: 10, debilitating: 20 });
    expect(calculateResistanceThreshold(2)).toMatchObject({ resistance: 1, lr: 10, debilitating: 20 });
    expect(calculateResistanceThreshold(3, { bonus: 1 })).toMatchObject({ resistance: 2, lr: 12, debilitating: 24 });
    expect(calculateResistanceThreshold(5, { bonus: 5 })).toMatchObject({ resistance: 3, lr: 17, debilitating: 34 });
  });

  it("NPC calcula 2×LR automaticamente a partir do LR editável e respeita supernaturalResilience", () => {
    const npcDerived = calculateNpcDerived({
      hp: { base: 10, value: 10, modifier: 0 },
      npc: { category: "boss", supernaturalResilience: true },
      thresholds: {
        physical: { lr: 15 },
        mental: { lr: 13 }
      }
    });
    expect(npcDerived.lr).toEqual({ physical: 15, mental: 13 });
    expect(npcDerived.debilitating).toEqual({ physical: 30, mental: 26 });
    expect(npcDerived.supernaturalResilience).toBe(true);
    expect(npcDerived.hp.max).toBe(10);
  });
});

describe("Echoes v2.0 — Escalonamento de Dano em Degraus de 3, Guarda Alta e Golpe Debilitante", () => {
  const LR = 12; // Debilitante = 24

  it("resolve a escada completa de dano para LR = 12 (Debilitante = 24)", () => {
    // Dano 11 com Guarda Alta -> 0 PV, Guarda vira Aberta
    const r11High = resolveDamageImpact({ dano: 11, lr: LR, guardaAlta: true });
    expect(r11High.pvPerdidos).toBe(0);
    expect(r11High.proximaGuarda).toBe(false);
    expect(r11High.golpeDebilitante).toBe(false);
    expect(r11High.disparaSequela).toBe(false);
    expect(r11High.disparaCicatriz).toBe(false);

    // Dano 11 com Guarda Aberta -> 1 PV, Guarda restaura para Alta
    const r11Open = resolveDamageImpact({ dano: 11, lr: LR, guardaAlta: false });
    expect(r11Open.pvPerdidos).toBe(1);
    expect(r11Open.proximaGuarda).toBe(true);
    expect(r11Open.golpeDebilitante).toBe(false);
    expect(r11Open.disparaSequela).toBe(false);

    // Dano 12 -> 1 PV
    expect(resolveDamageImpact({ dano: 12, lr: LR, guardaAlta: true }).pvPerdidos).toBe(1);
    // Dano 14 -> 1 PV
    expect(resolveDamageImpact({ dano: 14, lr: LR, guardaAlta: true }).pvPerdidos).toBe(1);
    // Dano 15 -> 2 PV (sem Sequela)
    const r15 = resolveDamageImpact({ dano: 15, lr: LR, guardaAlta: true });
    expect(r15.pvPerdidos).toBe(2);
    expect(r15.disparaSequela).toBe(false);
    // Dano 17 -> 2 PV
    expect(resolveDamageImpact({ dano: 17, lr: LR, guardaAlta: true }).pvPerdidos).toBe(2);

    // Dano 18 -> 3 PV + dispara Sequela (sem Cicatriz)
    const r18 = resolveDamageImpact({ dano: 18, lr: LR, guardaAlta: false });
    expect(r18.pvPerdidos).toBe(3);
    expect(r18.proximaGuarda).toBe(true);
    expect(r18.disparaSequela).toBe(true);
    expect(r18.disparaCicatriz).toBe(false);
    expect(r18.golpeDebilitante).toBe(false);

    // Dano 23 -> 4 PV + dispara Sequela
    const r23 = resolveDamageImpact({ dano: 23, lr: LR, guardaAlta: true });
    expect(r23.pvPerdidos).toBe(4);
    expect(r23.disparaSequela).toBe(true);
    expect(r23.golpeDebilitante).toBe(false);

    // Dano 24 -> Golpe Debilitante -> Downed imediato + Sequela + Cicatriz
    const r24 = resolveDamageImpact({ dano: 24, lr: LR, guardaAlta: true });
    expect(r24.golpeDebilitante).toBe(true);
    expect(r24.causaDowned).toBe(true);
    expect(r24.disparaSequela).toBe(true);
    expect(r24.disparaCicatriz).toBe(true);
    expect(classifyDamageTier(24, { lr: LR })).toBe("debilitating");

    // Erro (ataque < Defesa) com Guarda Aberta -> 0 PV, restaura Guarda Alta
    const missOpen = resolveDamageImpact({ dano: 0, lr: LR, guardaAlta: false, hit: false });
    expect(missOpen.pvPerdidos).toBe(0);
    expect(missOpen.proximaGuarda).toBe(true);
    expect(missOpen.causaDowned).toBe(false);
  });

  it("respeita Resiliência Sobrenatural em Chefe (LR 15, Debilitante 30, 10 PV) e evita duplicar Cicatriz", () => {
    // Caso 1: Dano 30 com 10 PV -> Golpe Debilitante, SEM Downed, perde 6 PV (1 + floor(15/3)), dispara Sequela + Cicatriz
    const impact30 = resolveDamageImpact({
      dano: 30,
      lr: 15,
      guardaAlta: true,
      resilienciaSobrenatural: true,
      currentHp: 10
    });
    expect(impact30.golpeDebilitante).toBe(true);
    expect(impact30.causaDowned).toBe(false);
    expect(impact30.pvPerdidos).toBe(6);
    expect(impact30.disparaSequela).toBe(true);
    expect(impact30.disparaCicatriz).toBe(true);

    const plan1 = applyV2DamagePlan({
      hp: { value: 10, max: 10 },
      guard: { high: true, ignoreGuard: false, lastEventId: "" },
      downed: { active: false },
      sequelas: [],
      criticalInjuriesPending: [],
      tier: "debilitating",
      lr: 15,
      damage: 30,
      damageType: "physical",
      hit: true,
      supernaturalResilience: true,
      eventId: "atk_boss_30",
      source: "Rifle de Precisão"
    });
    expect(plan1.applied).toBe(true);
    expect(plan1.hpAfter).toBe(4);
    expect(plan1.pvLost).toBe(6);
    expect(plan1.isDebilitating).toBe(true);
    expect(plan1.triggeredDowned).toBe(false);
    expect(plan1.triggersSequela).toBe(true);
    expect(plan1.triggersPermanentScar).toBe(true);
    expect(plan1.criticalInjuriesPending).toHaveLength(1);
    expect(shouldPromptPostDamageSequela(plan1)).toBe(true);

    // Caso 2: Agora com 4 PV restantes, recebe Dano 42 -> pvPerdidos = 1 + floor(27/3) = 10 -> zera PV -> Downed,
    // adicionando APENAS 1 única avaliação de Cicatriz Permanente (não 2 por Golpe Debilitante + Downed simultâneos!)
    const impact42 = resolveDamageImpact({
      dano: 42,
      lr: 15,
      guardaAlta: true,
      resilienciaSobrenatural: true,
      currentHp: 4
    });
    expect(impact42.golpeDebilitante).toBe(true);
    expect(impact42.pvPerdidos).toBe(10);
    expect(impact42.causaDowned).toBe(true);

    const plan2 = applyV2DamagePlan({
      hp: { value: plan1.hpAfter, max: 10 },
      guard: plan1.nextGuard,
      downed: plan1.downed,
      sequelas: plan1.sequelas,
      criticalInjuriesPending: plan1.criticalInjuriesPending,
      tier: "debilitating",
      lr: 15,
      damage: 42,
      damageType: "physical",
      hit: true,
      supernaturalResilience: true,
      eventId: "atk_boss_42",
      source: "Rifle Antimaterial"
    });
    expect(plan2.applied).toBe(true);
    expect(plan2.hpAfter).toBe(0);
    expect(plan2.pvLost).toBe(10);
    expect(plan2.triggeredDowned).toBe(true);
    expect(plan2.criticalInjuriesPending).toHaveLength(2); // 1 do golpe anterior + exatamente 1 deste golpe!
    expect(shouldPromptPostDamageSequela(plan2)).toBe(true);
  });
});

describe("Echoes v2.0 — Letalidade por Arma e Ampliar Letalidade", () => {
  it("limita Shifts bônus pela Letalidade efetiva sem truncar Shifts reais, crítico (+1d6) ou bônus diretos de dano", () => {
    // Soco (Letalidade 3) com 7 Shifts -> bônus de Shifts = 3, shifts reais = 7
    const hitPunch = calculateHit({ attackTotal: 19, targetDefense: 12, lethality: 3 });
    expect(hitPunch.shifts).toBe(7);
    expect(hitPunch.shiftDamageBonus).toBe(3);
    expect(hitPunch.effectiveLethality).toBe(3);

    // Rifle (Letalidade 6) com 4 Shifts -> bônus de Shifts = 4
    const hitRifle = calculateHit({ attackTotal: 16, targetDefense: 12, lethality: 6 });
    expect(hitRifle.shifts).toBe(4);
    expect(hitRifle.shiftDamageBonus).toBe(4);

    // Faca (Letalidade 4) com duas instâncias de Ampliar Letalidade (Menor +1 e Extrema +3): não empilham, vale +3 -> Letalidade 7
    const items = [
      {
        id: "m_let",
        name: "Gume Letal",
        type: "manifestation",
        system: {
          active: true,
          schemaVersion: 4,
          effectInstances: [
            { id: "m1", type: "amplifyLethality", enabled: true, config: { intensity: "minor" } },
            { id: "m2", type: "offensivePotential", enabled: true, config: { intensity: "extreme" } },
            { id: "m3", type: "amplifyDamage", enabled: true, config: { intensity: "major", damageType: "physical" } }
          ]
        }
      }
    ];
    const resolvedLethality = resolveEffectiveLethality(items, { baseLethality: 4, damageType: "physical" });
    expect(resolvedLethality.bonus).toBe(3); // maior vence, nunca 1+3=4!
    expect(resolvedLethality.effectiveLethality).toBe(7);

    const dmgMods = resolveStackedModifiers(
      collectActiveManifestationModifiers(items, { effectTypes: ["damageBonus"], damageType: "physical" })
    );
    expect(dmgMods.total).toBe(2);

    const hitKnife = calculateHit({ attackTotal: 20, targetDefense: 12, lethality: resolvedLethality.effectiveLethality });
    expect(hitKnife.shifts).toBe(8);
    expect(hitKnife.shiftDamageBonus).toBe(7);

    // Crítico (+1d6 = 6) e bônus direto de dano (+2) NÃO sofrem cap de Letalidade
    const dmg = calculateDamage({
      weaponRollTotal: 8,
      flatDamageBonus: 0,
      shifts: hitKnife.shifts,
      lethality: resolvedLethality.effectiveLethality,
      manifestationDamageBonus: dmgMods.total,
      critBonusTotal: 6
    });
    expect(dmg.shiftBonus).toBe(7);
    expect(dmg.total).toBe(8 + 7 + 2 + 6);

    // Fallback seguro para arma sem campo lethality
    expect(resolveWeaponBaseLethality({ system: {} })).toBe(5);
    expect(resolveWeaponBaseLethality({ system: { lethality: 0 } })).toBe(0);
  });

  it("renomeia Potencial Ofensivo para Ampliar Letalidade com alias defensivo e atualiza custos de Ampliar PV para 2/5/9 PM", () => {
    expect(normalizeEffectTypeId("offensivePotential")).toBe("amplifyLethality");
    expect(normalizeEffectTypeId("potencialOfensivo")).toBe("amplifyLethality");
    expect(getEffectDefinition("offensivePotential")?.id).toBe("amplifyLethality");
    expect(EFFECT_CATALOG.find((e) => e.id === "amplifyLethality")?.id).toBe("amplifyLethality");
    expect(RULES.increaseMaxHpPmCosts).toMatchObject({ minor: 2, major: 5, extreme: 9 });
    expect(RULES.hpModelCBase).toBe(4);
    expect(RULES.npcHpBaseDefault).toBe(3);
  });
});

describe("Echoes v2.0 — Arsenal v2.0 (15 armas) e Migrações Idempotentes", () => {
  it("contém exatamente as 15 armas do Arsenal v2.0 com fórmulas, alcances e Letalidades calibradas", () => {
    const arsenalPath = path.join(REPO_ROOT, "packs-src", "arsenal.json");
    const entries = JSON.parse(fs.readFileSync(arsenalPath, "utf8"));
    expect(entries).toHaveLength(15);

    const expected = [
      ["unarmedStrike", "1d6", 4, 3, "immediate"],
      ["brassKnuckles", "2d4", 4, 3, "immediate"],
      ["combatKnife", "2d4", 3, 4, "immediate"],
      ["tacticalBaton", "1d8", 4, 3, "immediate"],
      ["longsword", "2d6", 3, 4, "immediate"],
      ["twoHandedWeapon", "2d6", 4, 4, "immediate"],
      ["compoundBow", "2d6", 3, 5, "medium"],
      ["compactPistol", "2d6", 2, 5, "short"],
      ["servicePistol", "2d8", 1, 5, "medium"],
      ["magnumPistol", "2d8", 2, 5, "medium"],
      ["submachineGun", "2d8", 2, 6, "medium"],
      ["shotgun", "3d6", 2, 4, "short"],
      ["assaultRifle", "3d6", 1, 6, "long"],
      ["sniperRifle", "3d6", 3, 7, "veryLong"],
      ["antimaterielRifle", "4d6", 3, 8, "veryLong"]
    ];

    for (const [presetId, formula, flat, lethality, range] of expected) {
      const preset = DEFAULT_WEAPON_PRESETS[presetId];
      expect(preset, `preset ${presetId}`).toBeDefined();
      expect(preset.damageFormula).toBe(formula);
      expect(preset.flatDamageBonus).toBe(flat);
      expect(preset.lethality).toBe(lethality);
      expect(preset.range).toBe(range);

      const packItem = entries.find((e) => e.system?.presetId === presetId);
      expect(packItem, `pack item ${presetId}`).toBeDefined();
      expect(packItem.system.damageFormula).toBe(formula);
      expect(packItem.system.flatDamageBonus).toBe(flat);
      expect(packItem.system.lethality).toBe(lethality);
      expect(packItem.system.range).toBe(range);
    }
  });

  it("migra PCs v1.1 sem sobrescrever PV (3 PV preservado), NPCs (major -> lr), Manifestações e Armas custom/oficiais com idempotência", () => {
    expect(SYSTEM_VERSION).toBe("2.0.2");
    expect(SCHEMA_VERSION).toBe(5);

    // 1. PC existente da v1.1 com 3 PV -> mantém 3 PV (não cura!), inicializa pvGmBonus=0 e atualiza schemaVersion para 5
    const v11Pc = {
      type: "character",
      system: {
        schemaVersion: 3,
        attributes: { physical: 2, spirit: 1 },
        hp: { base: 3, value: 2, modifier: 0 },
        guard: { high: false, ignoreGuard: false, lastEventId: "e1" },
        sequelas: []
      }
    };
    const pcUpd1 = buildV2ActorMigrationUpdate(v11Pc);
    expect(pcUpd1["system.schemaVersion"]).toBe(5);
    expect(pcUpd1["system.pvGmBonus"]).toBe(0);
    expect(pcUpd1["system.hp.base"]).toBeUndefined();
    expect(pcUpd1["system.hp.value"]).toBeUndefined();
    // Segunda passada é idempotente
    const pcAfter = { type: "character", system: { ...v11Pc.system, pvGmBonus: 0, schemaVersion: 5 } };
    expect(buildV2ActorMigrationUpdate(pcAfter)).toBeNull();

    // 2. NPC v1.1 -> copia major para lr e adiciona supernaturalResilience=false
    const v11Npc = {
      type: "npc",
      system: {
        schemaVersion: 3,
        hp: { base: 6, value: 6, modifier: 0 },
        guard: { high: true, ignoreGuard: false, lastEventId: "" },
        sequelas: [],
        npc: { category: "boss" },
        thresholds: {
          physical: { major: 14, severe: 17, rupture: 20 },
          mental: { major: 11, severe: 14, rupture: 17 }
        }
      }
    };
    const npcUpd1 = buildV2ActorMigrationUpdate(v11Npc);
    expect(npcUpd1["system.thresholds.physical.lr"]).toBe(14);
    expect(npcUpd1["system.thresholds.mental.lr"]).toBe(11);
    expect(npcUpd1["system.npc.supernaturalResilience"]).toBe(false);
    expect(npcUpd1["system.hp.base"]).toBeUndefined();

    // 3. Manifestação legada com offensivePotential -> migra para amplifyLethality (idempotente)
    const legacyManif = {
      type: "manifestation",
      system: {
        schemaVersion: 3,
        effectType: "shiftCapBonus",
        effectInstances: [
          { id: "e1", type: "offensivePotential", enabled: true, config: { intensity: "major" } },
          { id: "e2", type: "supernaturalAttack", enabled: true, config: { formula: "2d6+3" } }
        ]
      }
    };
    const manifUpd1 = buildV2ManifestationMigrationUpdate(legacyManif);
    expect(manifUpd1["system.schemaVersion"]).toBe(5);
    expect(manifUpd1["system.effectType"]).toBe("lethalityBonus");
    expect(manifUpd1["system.effectInstances"][0].type).toBe("amplifyLethality");
    expect(manifUpd1["system.effectInstances"][1].config.lethality).toBe(5);
    const manifAfter = {
      type: "manifestation",
      system: {
        schemaVersion: 5,
        effectType: "lethalityBonus",
        effectInstances: manifUpd1["system.effectInstances"]
      }
    };
    expect(buildV2ManifestationMigrationUpdate(manifAfter)).toBeNull();

    // 4. Arma customizada sem lethality -> recebe fallback 5 SEM sobrescrever dano personalizado
    const customWpn = {
      type: "weapon",
      system: {
        schemaVersion: 3,
        presetId: "",
        damageFormula: "4d6",
        flatDamageBonus: 7
      }
    };
    const customUpd = buildV2WeaponMigrationUpdate(customWpn);
    expect(customUpd.update["system.lethality"]).toBe(5);
    expect(customUpd.update["system.damageFormula"]).toBeUndefined();
    expect(customUpd.update["system.flatDamageBonus"]).toBeUndefined();

    // 5. Arma oficial v1.1 não modificada (ex: Espada Longa 2d6+1 -> v2.0 2d6+3, Letalidade 4) -> atualiza com segurança
    const officialSwordV11 = {
      type: "weapon",
      system: {
        schemaVersion: 3,
        presetId: "longsword",
        category: "melee",
        range: "immediate",
        damageType: "physical",
        damageFormula: "2d6",
        flatDamageBonus: 1
      }
    };
    const swordUpd = buildV2WeaponMigrationUpdate(officialSwordV11);
    expect(swordUpd.updatedOfficial).toBe(true);
    expect(swordUpd.update["system.damageFormula"]).toBe("2d6");
    expect(swordUpd.update["system.flatDamageBonus"]).toBe(3);
    expect(swordUpd.update["system.lethality"]).toBe(4);

    // 6. Card histórico v1.1 continua renderizável defensivamente (template possui ramo else para major/severe/rupture)
    const cardTpl = fs.readFileSync(path.join(REPO_ROOT, "templates", "chat", "attack-card.hbs"), "utf8");
    expect(cardTpl).toContain("{{#if targetThresholdsInfo.lr}}");
    expect(cardTpl).toContain("{{else}}");
    expect(cardTpl).toContain("targetThresholdsInfo.rupture");
  });
});
