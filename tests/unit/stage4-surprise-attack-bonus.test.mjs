import { describe, it, expect } from "vitest";
import { RULES } from "../../module/constants.mjs";
import { calculateDamage, calculateHit, resolveSurpriseAttackBonus } from "../../module/services/combat.mjs";
import { buildCheckFormula } from "../../module/services/rolls.mjs";

describe("Etapa 4 — Surpresa: +4 no acerto, nunca no dano, Shifts teto +3", () => {
  it("concede exatamente +4 no acerto e 0 no dano", () => {
    expect(RULES.surpriseAttackBonus).toBe(4);
    expect(RULES.surpriseDamageBonus).toBe(0);
    expect(RULES.maxShiftDamageBonus).toBe(3);

    const bonusOn = resolveSurpriseAttackBonus({ surprise: true });
    const bonusOff = resolveSurpriseAttackBonus({ surprise: false });
    expect(bonusOn).toBe(4);
    expect(bonusOff).toBe(0);

    // Fórmula de acerto recebe +4 explicitamente (sem alterar dano)
    expect(buildCheckFormula([2, 3, bonusOn])).toBe("2d6 + 2 + 3 + 4");
    expect(buildCheckFormula([2, 3, bonusOff])).toBe("2d6 + 2 + 3");

    // Dano NÃO recebe +4 mesmo com surprise: true
    const dmgWithSurprise = calculateDamage({
      weaponRollTotal: 8,
      flatDamageBonus: 1,
      shifts: 2,
      surprise: true
    });
    const dmgWithoutSurprise = calculateDamage({
      weaponRollTotal: 8,
      flatDamageBonus: 1,
      shifts: 2,
      surprise: false
    });
    expect(dmgWithSurprise.surpriseBonus).toBe(0);
    expect(dmgWithSurprise.total).toBe(dmgWithoutSurprise.total);
    expect(dmgWithSurprise.total).toBe(11);
  });

  it("mantém teto de Shifts em +3 mesmo quando Surpresa +4 produz grande margem de acerto", () => {
    // Exemplo: 2d6 (8) + 2 + 3 + 4 (Surpresa) = 17 vs Defesa 10 -> 7 Shifts, mas dano por Shifts continua limitado a +3
    const hit = calculateHit({ attackTotal: 17, targetDefense: 10 });
    expect(hit.hit).toBe(true);
    expect(hit.shifts).toBe(7);
    expect(hit.shiftDamageBonus).toBe(3);

    const dmg = calculateDamage({
      weaponRollTotal: 7,
      flatDamageBonus: 0,
      shifts: hit.shifts,
      surprise: true,
      critBonusTotal: 5
    });
    expect(dmg.shiftBonus).toBe(3);
    expect(dmg.surpriseBonus).toBe(0);
    expect(dmg.total).toBe(15); // 7 + 3 (shifts cap) + 5 (crit)
  });
});
