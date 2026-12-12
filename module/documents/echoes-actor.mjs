import { ECHOES_CONFIG } from "../config.mjs";
import { ATTRIBUTE_IDS, RULES, SKILL_IDS } from "../constants.mjs";
import { calculateMaxPV, normalizeLucidity } from "../services/calculations.mjs";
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
    const lucidity = data.system?.lucidity;
    if (lucidity != null) {
      if (user?.isGM !== true) return false;
      const value = lucidity.value === undefined && data.system.schemaVersion === undefined
        ? lucidity.max
        : lucidity.value;
      const configured = normalizeLucidity({ value, max: lucidity.max });
      if (!configured) return false;
      updates["system.lucidity"] = configured;
    }

    if (!data.img || data.img === "icons/svg/mystery-man.svg") {
      updates.img = ECHOES_CONFIG.defaultImages.actor;
    }

    if (data.type === "character" && !data.prototypeToken?.actorLink) {
      updates.prototypeToken = {
        actorLink: true,
        disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY
      };
    }

    // Novos personagens completos iniciam com pv.value = pvMax pelo Modelo C (v2.0.1)
    if (data.type === "character") {
      const fisico = Number(data.system?.attributes?.physical ?? 0) || 0;
      const espirito = Number(data.system?.attributes?.spirit ?? 0) || 0;
      const gmBonus = (Number(data.system?.pvGmBonus ?? 0) || 0) + (Number(data.system?.hp?.modifier ?? 0) || 0);
      const pvModel = calculateMaxPV({ fisico, espirito, bonusDons: 0, gmBonus });
      if (data.system?.hp?.value === undefined) {
        updates["system.hp.value"] = pvModel.max;
      }
      if (data.system?.hp?.base === undefined) {
        updates["system.hp.base"] = pvModel.baseAuto;
      }
      if (data.system?.giftDegreeBudget === undefined) {
        updates["system.giftDegreeBudget"] = RULES.giftDegreeBudgetDefault;
      }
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

    if (Object.hasOwn(changed?.system ?? {}, "-=lucidity")) return false;
    if (Object.hasOwn(changed?.system ?? {}, "lucidity")) {
      const lucidity = changed.system.lucidity;
      if (user?.isGM !== true || !lucidity || typeof lucidity !== "object" || Array.isArray(lucidity)) return false;
      const configured = normalizeLucidity({ ...this._source.system?.lucidity, ...lucidity });
      if (!configured) return false;
      changed.system.lucidity = configured;
    }

    // Ao renomear o Actor do mundo, atualiza prototypeToken.name para futuros tokens (sem mexer em tokens já na cena)
    syncPrototypeTokenNameOnRename(changed, {
      currentName: this.name,
      isToken: Boolean(this.isToken)
    });

    // Política de PV Base / pvGmBonus: somente o GM pode ajustar PV máximo
    if (changed?.system && "pvGmBonus" in changed.system) {
      if (!user?.isGM) {
        delete changed.system.pvGmBonus;
      } else {
        const parsedGmBonus = Number(changed.system.pvGmBonus);
        changed.system.pvGmBonus = Number.isFinite(parsedGmBonus)
          ? Math.trunc(parsedGmBonus)
          : Math.trunc(Number(this._source.system?.pvGmBonus ?? 0));
      }
    }

    if (changed?.system?.hp && "base" in changed.system.hp) {
      if (!user?.isGM) {
        delete changed.system.hp.base;
      } else {
        const parsedBase = Number(changed.system.hp.base);
        const minBase = this.type === "npc" ? RULES.hpMinMax : 0;
        changed.system.hp.base = Number.isFinite(parsedBase)
          ? Math.max(minBase, Math.trunc(parsedBase))
          : Math.max(minBase, Math.trunc(Number(this._source.system.hp?.base ?? RULES.npcHpBaseDefault)));
      }
    }

    // 1. Valida/sanitiza Nível (exclusivo do GM), Atributos e Skills ANTES do cálculo/clamp de PV
    if (this.type === "character" && changed?.system) {
      const isGM = Boolean(user?.isGM);
      if ("level" in changed.system) {
        if (!isGM) {
          delete changed.system.level;
        } else {
          const parsedLvl = Number(changed.system.level);
          if (!Number.isSafeInteger(parsedLvl) || parsedLvl < RULES.agentLevelMin) {
            delete changed.system.level;
          }
        }
      }

      if ("giftDegreeBudget" in changed.system) {
        if (!isGM) {
          delete changed.system.giftDegreeBudget;
        } else {
          const rawBudget = changed.system.giftDegreeBudget;
          if (rawBudget === "" || rawBudget === null) {
            changed.system.giftDegreeBudget = RULES.giftDegreeBudgetDefault;
          } else {
            const parsedBudget = Number(rawBudget);
            if (!Number.isSafeInteger(parsedBudget) || parsedBudget < 0) {
              delete changed.system.giftDegreeBudget;
            } else {
              changed.system.giftDegreeBudget = parsedBudget;
            }
          }
        }
      }

      // Política de Vantagem Tática (v3.0 M7): GM edita qualquer inteiro >= 0; jogador só pode consumir/reduzir
      if ("tacticalAdvantage" in changed.system) {
        const curAdv = Math.max(0, Math.trunc(Number(this._source.system?.tacticalAdvantage ?? 0) || 0));
        const parsedAdv = Number(changed.system.tacticalAdvantage);
        if (!Number.isSafeInteger(parsedAdv) || parsedAdv < 0) {
          delete changed.system.tacticalAdvantage;
        } else if (!isGM && parsedAdv > curAdv) {
          delete changed.system.tacticalAdvantage;
        }
      }

      // Jogador não pode limpar manualmente o registro de turno para burlar o limite 1/turno
      if ("tacticalAnalysisLastTurnKey" in changed.system && !isGM && !changed.system.tacticalAnalysisLastTurnKey) {
        delete changed.system.tacticalAnalysisLastTurnKey;
      }

      const creationMode = Boolean(this.system?.characterCreation?.creationMode);
      const prog = this.system?.derived?.progression;
      const budgets = {
        level: Number(changed.system.level ?? this._source.system?.level ?? RULES.agentLevelMin) || RULES.agentLevelMin,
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

    // 2. Clamping não-curativo de PV SOMENTE com valores efetivamente aceitos (elevar máximo NUNCA cura!)
    if (this.type === "character") {
      const prevPhys = Math.max(0, Math.trunc(Number(this._source.system.attributes?.physical ?? 0)));
      const prevSpir = Math.max(0, Math.trunc(Number(this._source.system.attributes?.spirit ?? 0)));
      const nextPhys = changed?.system?.attributes && "physical" in changed.system.attributes
        ? Math.max(0, Math.trunc(Number(changed.system.attributes.physical ?? prevPhys)))
        : prevPhys;
      const nextSpir = changed?.system?.attributes && "spirit" in changed.system.attributes
        ? Math.max(0, Math.trunc(Number(changed.system.attributes.spirit ?? prevSpir)))
        : prevSpir;
      const attrsEffectivelyChanged = nextPhys !== prevPhys || nextSpir !== prevSpir;
      const gmBonusChanged = Boolean(
        (changed?.system && "pvGmBonus" in changed.system)
        || (changed?.system?.hp && "modifier" in changed.system.hp)
      );
      if (attrsEffectivelyChanged || gmBonusChanged) {
        const nextGmBonus = Math.trunc(Number(changed.system?.pvGmBonus ?? this._source.system?.pvGmBonus ?? 0))
          + Math.trunc(Number(changed.system?.hp?.modifier ?? this._source.system?.hp?.modifier ?? 0));
        const giftBonus = Number(this.system?.derived?.hp?.giftBonus) || 0;
        const nextMax = calculateMaxPV({
          fisico: nextPhys,
          espirito: nextSpir,
          bonusDons: giftBonus,
          gmBonus: nextGmBonus
        }).max;
        const curVal = Math.max(0, Math.trunc(Number(changed.system?.hp?.value ?? this._source.system?.hp?.value ?? nextMax)));
        if (curVal > nextMax) {
          changed.system.hp = changed.system.hp ?? {};
          changed.system.hp.value = nextMax;
        }
      }
    } else if (changed?.system?.hp && ("base" in changed.system.hp || "modifier" in changed.system.hp)) {
      const nextBase = Math.max(0, Math.trunc(Number(changed.system.hp.base ?? this._source.system.hp?.base ?? RULES.npcHpBaseDefault)));
      const nextMod = Math.trunc(Number(changed.system.hp.modifier ?? this._source.system.hp?.modifier ?? 0));
      const giftBonus = Number(this.system?.derived?.hp?.giftBonus) || 0;
      const nextMax = Math.max(RULES.hpMinMax, nextBase + nextMod + giftBonus);
      const curVal = Math.max(0, Math.trunc(Number(changed.system.hp.value ?? this._source.system.hp?.value ?? nextMax)));
      if (curVal > nextMax) {
        changed.system.hp.value = nextMax;
      }
    }

    // 3. Automação de Status: 0 PV -> Incapacitado; Morto não retorna automaticamente por dano/cura/PV
    const wasDead = Boolean(this._source.system?.deathSaves?.dead);
    const isGmManualStatus = Boolean(
      user?.isGM
      && (options?.echoesManualStatusChange
        || (changed?.system?.deathSaves && "dead" in changed.system.deathSaves))
    );

    if (wasDead && !isGmManualStatus) {
      if (changed?.system?.deathSaves && "dead" in changed.system.deathSaves) {
        changed.system.deathSaves.dead = true;
      }
      if (changed?.system?.downed && changed.system.downed.active === false) {
        changed.system.downed.active = true;
      }
    } else if (!wasDead && !isGmManualStatus && changed?.system?.hp && "value" in changed.system.hp) {
      const nextHp = Math.max(0, Math.trunc(Number(changed.system.hp.value ?? 0)));
      if (nextHp === 0 && changed.system?.downed?.active !== true) {
        changed.system.downed = {
          active: true,
          lethal: true,
          reason: "hpZero",
          cause: "hpZero",
          eventId: ""
        };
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
