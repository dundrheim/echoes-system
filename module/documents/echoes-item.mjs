import { ECHOES_CONFIG } from "../config.mjs";
import { RULES } from "../constants.mjs";
import { getActivePhysicalArmor, getItemDefensiveGrants } from "../services/affinities.mjs";
import {
  getWeaponAmmoConfig,
  hasPrivilegedAmmoGrants,
  isPlannedWeaponAmmoWrite,
  isAuthorizedWeaponReloadUpdate,
  resolveActorWeaponAmmoManifestations
} from "../services/ammunition.mjs";
import { getAttackGrants } from "../services/attack-modes.mjs";
import {
  calculateCharacterGiftDegreeSummary,
  enforceGiftDegreePolicy
} from "../services/calculations.mjs";

/**
 * Classe de documento Item do sistema Echoes (Foundry VTT v14).
 */
export class EchoesItem extends foundry.documents.Item {
  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    if (!user?.isGM && getAttackGrants(this.type, data.system).length) return false;
    if (!user?.isGM && getItemDefensiveGrants(this.type, data.system).length) return false;
    if (!user?.isGM && this.type === "weapon" && hasPrivilegedAmmoGrants(data.system?.ammo?.loadedSnapshot)) {
      return false;
    }
    if (this.type === "armor" && data.system?.equipped === true && data.system?.isPhysicalArmor !== false
      && getActivePhysicalArmor(this.actor)) {
      this.updateSource({ "system.equipped": false });
    }

    if (this.type === "weapon" && data.system?.attackModes == null
      && !data.system?.schemaVersion && !data.system?.presetId && !data.system?.damageFormula) {
      this.updateSource({ "system.attackModes": [] });
    }
    if (user?.isGM && this.type === "weapon" && data.system?.category === "supernatural") {
      const source = data.system.supernatural;
      // O compêndio traz gmAuthorized=false. A concessão vale para a cópia entregue pelo GM.
      if ((!source || this.actor?.type === "character") && !source?.manifestationId && !source?.attackInstanceId) {
        this.updateSource({
          "system.supernatural": { ...source, sourceType: source?.sourceType || "gm", gmAuthorized: true }
        });
      }
    }

    if (this.type === "gift" && !user?.isGM) {
      const rawDeg = Number(data?.system?.degree ?? RULES.giftDegreeMin);
      const proposedDeg = Number.isSafeInteger(rawDeg) && rawDeg >= RULES.giftDegreeMin
        ? rawDeg
        : RULES.giftDegreeMin;
      if (proposedDeg > RULES.giftDegreeMax) {
        ui?.notifications?.warn?.(
          game?.i18n?.format?.("ECHOES.Gifts.errors.exceedsConventionalMax", { max: RULES.giftDegreeMax })
        );
        return false;
      }
      if (this.actor?.type === "character") {
        const items = Array.from(this.actor.items ?? []);
        const summary = calculateCharacterGiftDegreeSummary(this.actor.system, items);
        if (summary.hasConfiguredBudget && summary.spent + proposedDeg > summary.budget) {
          ui?.notifications?.warn?.(
            game?.i18n?.format?.("ECHOES.Gifts.errors.giftDegreeOverBudget", { budget: summary.budget })
          );
          return false;
        }
      }
    }

    const defaultIcon = ECHOES_CONFIG.defaultImages[data.type];
    if (defaultIcon && (!data.img || data.img === "icons/svg/item-bag.svg")) {
      this.updateSource({ img: defaultIcon });
    }
  }

  /** @override */
  async _preUpdate(changed, options, user) {
    const allowed = await super._preUpdate(changed, options, user);
    if (allowed === false) return false;
    const ammo = changed?.system?.ammo;
    if (this.type === "weapon" && ammo && Object.hasOwn(ammo, "current")) {
      const previous = this._source?.system?.ammo ?? this.system?.ammo ?? {};
      const { capBonus } = resolveActorWeaponAmmoManifestations(this.actor, this);
      const proposed = { system: { ammo: { ...previous, ...ammo } } };
      const { current, effectiveMax } = getWeaponAmmoConfig(proposed, { capBonus });
      if (user?.isGM) {
        ammo.current = Math.min(current, effectiveMax);
      } else if (ammo.current !== previous.current && !isPlannedWeaponAmmoWrite(this, ammo.current)) {
        return false;
      }
    }
    if (!user?.isGM && changed?.system) {
      const source = this._source?.system ?? this.system ?? {};
      const mergedSystem = globalThis.foundry?.utils?.mergeObject
        ? globalThis.foundry.utils.mergeObject(globalThis.foundry.utils.deepClone(source), changed.system, { inplace: false })
        : { ...source, ...changed.system };
      const previousGrants = getAttackGrants(this.type, source);
      const nextGrants = getAttackGrants(this.type, mergedSystem);
      if (JSON.stringify(previousGrants) !== JSON.stringify(nextGrants)) return false;
      const previousDefGrants = getItemDefensiveGrants(this.type, source);
      const nextDefGrants = getItemDefensiveGrants(this.type, mergedSystem);
      if (JSON.stringify(previousDefGrants) !== JSON.stringify(nextDefGrants)) return false;
      if (this.type === "weapon" && changed.system.category === "supernatural"
        && source.category !== "supernatural" && source.attackModes == null) {
        return false;
      }
      if (this.type === "weapon" && changed.system.ammo && "loadedSnapshot" in changed.system.ammo
        && !isAuthorizedWeaponReloadUpdate(this, changed, options)) {
        return false;
      }
    }

    if (this.type === "weapon" && this.system.attackModes != null
      && (changed?.system?.attackModes === null || Object.hasOwn(changed?.system ?? {}, "-=attackModes"))) {
      ui.notifications.warn(game.i18n.localize("ECHOES.AttackModes.requiresDamageTag"));
      return false;
    }

    if (this.type === "gift" && changed?.system && "degree" in changed.system) {
      const isGM = Boolean(user?.isGM);
      const actor = this.actor;
      let actorGiftDegreeBudget = null;
      let otherGiftsSpent = 0;

      if (actor?.type === "character") {
        actorGiftDegreeBudget = actor.system?.giftDegreeBudget ?? null;
        for (const item of Array.from(actor.items ?? [])) {
          if (item?.type !== "gift" || item.id === this.id) continue;
          const deg = Math.trunc(Number(item.system?.degree ?? RULES.giftDegreeMin));
          if (Number.isFinite(deg) && deg > 0) otherGiftsSpent += deg;
        }
      }

      const res = enforceGiftDegreePolicy({
        currentDegree: this._source?.system?.degree ?? this.system?.degree ?? RULES.giftDegreeMin,
        nextDegree: changed.system.degree,
        isGM,
        actorGiftDegreeBudget,
        otherGiftsSpent
      });
      if (!res.allowed) {
        changed.system.degree = res.sanitizedValue;
      }
    }
  }

  /** @override */
  getRollData() {
    const data = super.getRollData();
    if (this.actor) {
      data.actor = this.actor.getRollData();
    }
    return data;
  }
}
