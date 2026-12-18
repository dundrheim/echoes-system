import { describe, it, expect, vi, afterEach } from "vitest";
import { calculateDamage, calculateHit, damageCriticalOrigins, resolveAttackDamageFormula, rollAttackCardDamageInPlace, registerDamageQuery } from "../../module/services/combat.mjs";
import { calculatePassiveCompetencies } from "../../module/services/calculations.mjs";
import { stealthDifficulty, originalDifficulty, resolveObserver } from "../../module/services/stealth.mjs";
import { evaluateCheckResult, evaluateNatural2d10Faces } from "../../module/services/rolls.mjs";

afterEach(() => vi.unstubAllGlobals());

describe("Atenção e Furtividade", () => {
  it.each([[0,8],[2,12],[4,16],[6,20],[8,24],[10,28],[12,32]])("Atenção %i → CD %i", (value, cd) => {
    const passiveCompetencies = calculatePassiveCompetencies({ reflexes: value / 2 }, { perception: value / 2 });
    expect(stealthDifficulty({ system: { derived: { passiveCompetencies } } })).toBe(cd);
    expect(evaluateCheckResult(cd, cd).success).toBe(true);
    expect(evaluateCheckResult(cd - 1, cd, evaluateNatural2d10Faces([9,10])).success).toBe(true);
    expect(evaluateCheckResult(cd + 1, cd, evaluateNatural2d10Faces([1,2])).success).toBe(false);
  });
  it("não usa CD fornecida pelo jogador nem registro de outro alvo ou GM", () => {
    const record = { world: "w", gm: "gm", actor: "a", token: "t", difficulty: 16 };
    vi.stubGlobal("game", { world: { id: "w" }, user: { id: "gm", isGM: true }, settings: { get: () => ({ m: record }) }, i18n: { localize: k => k } });
    vi.stubGlobal("ui", { notifications: { warn: vi.fn() } });
    const msg = { id: "m", flags: { echoes: { actorUuid: "a", difficulty: 1, checkCard: { observer: { uuid: "t" } } } } };
    expect(originalDifficulty(msg)).toBe(16);
    record.token = "b";
    expect(originalDifficulty(msg)).toBeNull();
    record.token = "t";
    game.user.id = "other";
    expect(originalDifficulty(msg)).toBeNull();
  });
});

describe("Dano crítico", () => {
  it("preserva naturais, fixa a origem no acerto e ignora a declaração legada", () => {
    const hitInfo = calculateHit({ attackTotal: 17, targetDefense: 10 });
    expect(hitInfo).toMatchObject({ hit: true, shifts: 7, shiftDamageBonus: 5, isNaturalCrit: false });
    expect(damageCriticalOrigins({ surprise: true, hitInfo })).toEqual([]);
    expect(damageCriticalOrigins({ surpriseCritical: true, hitInfo: { hit: false } })).toEqual([]);
    expect(damageCriticalOrigins({ surpriseCritical: true, hitInfo })).toEqual(["surprise"]);
    const origins = damageCriticalOrigins({ hitInfo, isNaturalCrit: true, manualCritical: true, surpriseCritical: true });
    expect(origins).toEqual(["natural","surprise","manual"]);
    expect(resolveAttackDamageFormula("1d6+2d8+4", { isCritical: origins.length > 0 }).effectiveFormula).toBe("2d6+4d8+4");
    expect(calculateDamage({ weaponRollTotal: 8, flatDamageBonus: 1, shifts: 7 })).toMatchObject({ shiftBonus: 5, total: 14, surpriseBonus: 0 });
  });
  it("nega concessão direta, remetente ausente e jogador que se declara GM", async () => {
    const player = { id: "p", isGM: false };
    const gm = { id: "g", isGM: true };
    vi.stubGlobal("game", { user: player, users: { activeGM: gm, get: () => player },
      messages: { get: () => ({ author: player, flags: { echoes: { cardType: "attack" } } }) }, actors: { get: () => null } });
    vi.stubGlobal("CONFIG", { queries: {} });
    expect(await rollAttackCardDamageInPlace({}, { manualCritical: true })).toBeNull();
    game.user = gm;
    registerDamageQuery();
    const query = CONFIG.queries["echoes.rollCardDamage"];
    expect(await query({ messageId: "m", manualCritical: true })).toBe(false);
    expect(await query({ messageId: "m", manualCritical: true, userId: "g" }, { user: player })).toBe(false);
    expect(await query({ messageId: "m", manualCritical: true }, { user: player })).toBe(false);
  });
});

it("não supõe Atenção zero para NPC sem valor explícito ou com rótulo ambíguo", () => {
  const npc = { type: "npc", system: { bonusChecks: [] } };
  expect(stealthDifficulty(npc)).toBeNull();
  npc.system.bonusChecks.push({ label: "Atenção", bonus: 0 });
  expect(stealthDifficulty(npc)).toBe(8);
  npc.system.bonusChecks.push({ label: "atenção", bonus: 4 });
  expect(stealthDifficulty(npc)).toBeNull();
});

it("rejeita seleção vazia, múltipla, trocada, oculta ou já removida na resolução", () => {
  const token = { uuid: "A", actor: {} };
  const scene = { tokens: [token] };
  const user = { targets: new Set() };
  expect(resolveObserver(scene, user, "A")).toBeNull();
  const other = { document: { uuid: "B" } };
  user.targets.add(other);
  expect(resolveObserver(scene, user, "A")).toBeNull();
  user.targets.add({ document: token });
  expect(resolveObserver(scene, user, "A")).toBeNull();
  user.targets.delete(other);
  expect(resolveObserver(scene, user, "A")).toBe(token);
  token.hidden = true;
  expect(resolveObserver(scene, user, "A")).toBeNull();
  token.hidden = false;
  scene.tokens.pop();
  expect(resolveObserver(scene, user, "A")).toBeNull();
});
