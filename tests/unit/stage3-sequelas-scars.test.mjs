import { describe, it, expect } from "vitest";
import { SEQUELA_AFFECTED_ATTRIBUTES, ATTRIBUTE_IDS } from "../../module/constants.mjs";
import { applyV1DamagePlan, normalizeSequelaAffectedAttribute } from "../../module/services/consequences.mjs";
import { getConsequencePenalty } from "../../module/services/modifiers.mjs";
import { buildSequelasAttributeMigrationUpdate } from "../../module/services/migrations.mjs";

describe("Etapa 3 — Sequelas por Atributo Afetado e Cicatrizes Permanentes", () => {
  it("suporta todos os 5 atributos canônicos + 'none' (Nenhum/Contextual)", () => {
    expect(SEQUELA_AFFECTED_ATTRIBUTES).toEqual(["none", ...ATTRIBUTE_IDS]);
    for (const attr of ["none", "physical", "reflexes", "intellect", "presence", "spirit"]) {
      expect(normalizeSequelaAffectedAttribute(attr)).toBe(attr);
    }
    expect(normalizeSequelaAffectedAttribute("invalido")).toBe("none");
  });

  it("separa origem do dano (physical/mental) do atributo afetado na Sequela criada por Severa", () => {
    const plan = applyV1DamagePlan({
      hp: { base: 3, value: 3, max: 3 },
      tier: "severe",
      hit: true,
      damageType: "mental",
      damage: 14,
      description: "Vertigem psíquica",
      affectedAttribute: "reflexes",
      attackId: "atk_stage3_1"
    });

    expect(plan.applied).toBe(true);
    expect(plan.pvLost).toBe(2);
    expect(plan.createdSequela.kind).toBe("mental");
    expect(plan.createdSequela.affectedAttribute).toBe("reflexes");
    expect(plan.createdSequela.description).toBe("Vertigem psíquica");
  });

  it("aplica recomendação contextual (-2 não cumulativo) para Reflexos, Intelecto, Presença, Espírito e Físico", () => {
    const sequelas = [
      { id: "s1", description: "Joelho torcido", kind: "physical", affectedAttribute: "reflexes", active: true, penaltyMax: -2 },
      { id: "s2", description: "Enxaqueca", kind: "mental", affectedAttribute: "intellect", active: true, penaltyMax: -2 },
      { id: "s3", description: "Voz trêmula", kind: "mental", affectedAttribute: "presence", active: true, penaltyMax: -2 },
      { id: "s4", description: "Fé abalada", kind: "mental", affectedAttribute: "spirit", active: true, penaltyMax: -2 }
    ];

    for (const attr of ["reflexes", "intellect", "presence", "spirit"]) {
      const res = getConsequencePenalty(sequelas, null, { attributeId: attr });
      expect(res.penalty).toBe(-2);
      expect(res.autoRecommended).toBe(true);
      expect(res.sources.some((s) => s.affectedAttribute === attr && s.matchesAttribute)).toBe(true);
    }

    // Físico não tem sequela direcionada -> autoRecommended false, teto ainda -2
    const physRes = getConsequencePenalty(sequelas, null, { attributeId: "physical" });
    expect(physRes.penalty).toBe(-2);
    expect(physRes.autoRecommended).toBe(false);
  });

  it("migra idempotentemente Sequelas legadas sem affectedAttribute sem sobrescrever valores novos", () => {
    const legacyActor = {
      system: {
        schemaVersion: 3,
        permanentScars: "Cicatriz no ombro esquerdo (missão em Londres)",
        sequelas: [
          { id: "old_phys", description: "Costela trincada", kind: "physical", active: true, penaltyMax: -2 },
          { id: "old_ment", description: "Pesadelos", kind: "mental", active: true, penaltyMax: -2 },
          { id: "new_ref", description: "Pulso lesionado", kind: "physical", affectedAttribute: "reflexes", active: true, penaltyMax: -2 }
        ]
      }
    };

    const upd = buildSequelasAttributeMigrationUpdate(legacyActor);
    expect(upd).not.toBeNull();
    expect(upd["system.sequelas"]).toHaveLength(3);
    expect(upd["system.sequelas"][0].affectedAttribute).toBe("physical");
    expect(upd["system.sequelas"][0].description).toBe("Costela trincada");
    expect(upd["system.sequelas"][1].affectedAttribute).toBe("none");
    expect(upd["system.sequelas"][2].affectedAttribute).toBe("reflexes");

    // 2ª passada sobre dados já migrados -> idempotente (null)
    const secondPass = buildSequelasAttributeMigrationUpdate({
      system: {
        schemaVersion: 3,
        permanentScars: legacyActor.system.permanentScars,
        sequelas: upd["system.sequelas"]
      }
    });
    expect(secondPass).toBeNull();
  });
});
