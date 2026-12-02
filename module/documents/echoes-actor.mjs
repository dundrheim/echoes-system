import { ECHOES_CONFIG } from "../config.mjs";
import { ATTRIBUTE_IDS, SKILL_IDS } from "../constants.mjs";
import { enforceStatChangePolicy } from "../services/rolls.mjs";
import { syncPrototypeTokenNameOnRename } from "../services/rename-sync.mjs";

/**
 * Classe de documento Actor do sistema Echoes (Foundry VTT v14 — v0.3.0).
 */
export class EchoesActor extends foundry.documents.Actor {
  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;

    const updates = {};
    if (!data.img || data.img === "icons/svg/mystery-man.svg") {
      updates.img = ECHOES_CONFIG.defaultImages.actor;
    }

    if (data.type === "character" && !data.prototypeToken?.actorLink) {
      updates.prototypeToken = {
        actorLink: true,
        disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY
      };
    }

    if (Object.keys(updates).length > 0) {
      this.updateSource(updates);
    }
  }

  /**
   * Guarda de validação para impedir elevação acima do convencional por não-GM
   * e jamais truncar valores excepcionais preexistentes ao salvar outros campos.
   * @override
   */
  async _preUpdate(changed, options, user) {
    const allowed = await super._preUpdate(changed, options, user);
    if (allowed === false) return false;

    // Ao renomear o Actor do mundo, atualiza prototypeToken.name para futuros tokens (sem mexer em tokens já na cena)
    syncPrototypeTokenNameOnRename(changed, {
      currentName: this.name,
      isToken: Boolean(this.isToken)
    });

    // Política de PV Base: somente o GM pode editar livremente system.hp.base (sem limite máximo arbitrário)
    if (changed?.system?.hp && "base" in changed.system.hp) {
      if (!user?.isGM) {
        delete changed.system.hp.base;
      } else {
        const parsedBase = Number(changed.system.hp.base);
        changed.system.hp.base = Number.isFinite(parsedBase)
          ? Math.max(0, Math.trunc(parsedBase))
          : Math.max(0, Math.trunc(Number(this._source.system.hp?.base ?? 3)));
      }
    }

    // Clamping não-curativo de PV se base/modifier for reduzido abaixo do valor atual (elevar máximo NUNCA cura)
    if (changed?.system?.hp && ("base" in changed.system.hp || "modifier" in changed.system.hp)) {
      const nextBase = Math.max(0, Math.trunc(Number(changed.system.hp.base ?? this._source.system.hp?.base ?? 3)));
      const nextMod = Math.trunc(Number(changed.system.hp.modifier ?? this._source.system.hp?.modifier ?? 0));
      const giftBonus = Number(this.system?.derived?.hp?.giftBonus) || 0;
      const nextMax = Math.max(0, nextBase + nextMod + giftBonus);
      const curVal = Math.max(0, Math.trunc(Number(changed.system.hp.value ?? this._source.system.hp?.value ?? nextMax)));
      if (curVal > nextMax) {
        changed.system.hp.value = nextMax;
      }
    }

    if (this.type === "character" && changed?.system) {
      const isGM = Boolean(user?.isGM);
      const creationMode = Boolean(this.system?.characterCreation?.creationMode);
      const prog = this.system?.derived?.progression;
      const budgets = {
        level: Number(changed.system.level ?? this.system?.level ?? 1) || 1,
        attributeBudget: prog?.attributeBudget ?? this.system?.characterCreation?.attributeBudget,
        skillBudget: prog?.skillBudget ?? this.system?.characterCreation?.skillBudget
      };

      if (changed.system.attributes) {
        for (const id of ATTRIBUTE_IDS) {
          if (!(id in changed.system.attributes)) continue;
          const currentValue = this._source.system.attributes[id];
          const res = enforceStatChangePolicy({
            currentValue,
            nextValue: changed.system.attributes[id],
            kind: "attribute",
            statId: id,
            isGM,
            creationMode,
            attributes: this._source.system.attributes,
            skills: this._source.system.skills,
            budgets
          });
          if (!res.allowed) {
            changed.system.attributes[id] = res.sanitizedValue;
          }
        }
      }

      if (changed.system.skills) {
        for (const id of SKILL_IDS) {
          if (!(id in changed.system.skills)) continue;
          const currentValue = this._source.system.skills[id];
          const res = enforceStatChangePolicy({
            currentValue,
            nextValue: changed.system.skills[id],
            kind: "skill",
            statId: id,
            isGM,
            creationMode,
            attributes: this._source.system.attributes,
            skills: this._source.system.skills,
            budgets
          });
          if (!res.allowed) {
            changed.system.skills[id] = res.sanitizedValue;
          }
        }
      }
    }
  }

  /** @override */
  getRollData() {
    const data = super.getRollData();

    if (this.type === "character") {
      data.initiativeBonus = this.system.derived?.initiativeBonus ?? this.system.initiativeBonus ?? 0;
      data.defenses = this.system.derived?.defenses ?? {
        physical: { total: 9 },
        mental: { total: 9 }
      };
      data.thresholds = this.system.derived?.thresholds ?? {
        physical: { major: 9, severe: 12, rupture: 15, moderate: 9, critical: 15 },
        mental: { major: 9, severe: 12, rupture: 15, moderate: 9, critical: 15 }
      };
      data.hp = this.system.derived?.hp ?? this.system.hp;
      data.guard = this.system.derived?.guard ?? this.system.guard;
    } else if (this.type === "npc") {
      data.initiativeBonus = Number(this.system.initiativeBonus) || 0;
      data.defenses = this.system.defenses;
      data.thresholds = this.system.thresholds;
      data.hp = this.system.derived?.hp ?? this.system.hp;
      data.guard = this.system.derived?.guard ?? this.system.guard;
    }

    return data;
  }
}
