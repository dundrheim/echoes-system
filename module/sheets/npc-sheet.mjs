import { ECHOES_CONFIG } from "../config.mjs";
import { CONSEQUENCE_SLOTS, RULES } from "../constants.mjs";
import { rollActorInitiative } from "../services/rolls.mjs";
import {
  openNpcCheckDialog,
  openAttackDialog,
  openManualDamageDialog
} from "../ui/dialogs.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Ficha simplificada e compacta para NPC / Monstro (Actor.type === "npc") em ActorSheetV2 (Foundry VTT v13).
 * Não exige cadastrar 5 Atributos ou 15 Skills.
 */
export class EchoesNpcSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["echoes-sheet", "echoes-npc-sheet"],
    position: {
      width: 660,
      height: 690
    },
    window: {
      resizable: true
    },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      editImage: EchoesNpcSheet.#onEditImage,
      rollInitiative: EchoesNpcSheet.#onRollInitiative,
      rollBonusCheck: EchoesNpcSheet.#onRollBonusCheck,
      toggleResource: EchoesNpcSheet.#onToggleResource,
      addBonusCheck: EchoesNpcSheet.#onAddBonusCheck,
      removeBonusCheck: EchoesNpcSheet.#onRemoveBonusCheck,
      createItem: EchoesNpcSheet.#onCreateItem,
      editItem: EchoesNpcSheet.#onEditItem,
      duplicateItem: EchoesNpcSheet.#onDuplicateItem,
      deleteItem: EchoesNpcSheet.#onDeleteItem,
      attackWeapon: EchoesNpcSheet.#onAttackWeapon,
      rollDamage: EchoesNpcSheet.#onRollDamage
    }
  };

  /** @override */
  static PARTS = {
    sheet: {
      template: "systems/echoes/templates/actor/npc.hbs",
      scrollable: [".echoes-npc-body"]
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const system = actor.system;

    context.actor = actor;
    context.system = system;
    context.config = ECHOES_CONFIG;
    context.isEditable = this.isEditable;
    context.isGM = game.user.isGM;
    context.isLimited = Boolean(actor.limited);
    context.isExtra = system.npc.category === "extra";

    context.categoryOptions = Object.entries(ECHOES_CONFIG.npcCategories).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));

    context.resistanceOptions = CONSEQUENCE_SLOTS.map((value) => ({
      value,
      label: game.i18n.localize(`ECHOES.Consequences.${value}`)
    }));

    context.consequenceSlots = CONSEQUENCE_SLOTS.map((slotId) => {
      const slot = system.wounds[slotId];
      return {
        id: slotId,
        label: game.i18n.localize(`ECHOES.Consequences.${slotId}`),
        penalty: RULES.consequencePenalties[slotId],
        occupied: Boolean(slot?.occupied),
        kind: slot?.kind ?? "physical",
        kindLabel: game.i18n.localize(`ECHOES.DamageTypes.${slot?.kind ?? "physical"}`),
        title: slot?.label ?? ""
      };
    });

    const allItems = Array.from(actor.items);
    context.attacks = allItems.filter((i) => i.type === "weapon");
    context.gifts = allItems.filter((i) => i.type === "gift");
    context.otherItems = allItems.filter((i) => !["weapon", "gift"].includes(i.type));

    return context;
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    for (const row of this.element.querySelectorAll(".draggable[data-item-id]")) {
      row.addEventListener("dragstart", (event) => {
        const item = this.document.items.get(row.dataset.itemId);
        if (!item) return;
        event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
      });
    }
  }

  /** @override */
  _prepareSubmitData(event, form, formData, updateData) {
    const submitData = super._prepareSubmitData(event, form, formData, updateData);
    // Normaliza bonusChecks enviados como objeto indexado pelo FormDataExtended
    if (submitData.system?.bonusChecks && !Array.isArray(submitData.system.bonusChecks)) {
      submitData.system.bonusChecks = Object.values(submitData.system.bonusChecks).map((entry, idx) => ({
        id: entry.id || `check-${idx + 1}`,
        label: entry.label ?? "",
        bonus: Number(entry.bonus) || 0
      }));
    }
    return submitData;
  }

  static async #onEditImage(event, target) {
    if (!this.isEditable) return;
    const field = target.dataset.field || "img";
    const current = foundry.utils.getProperty(this.document, field);
    const PickerClass = foundry.applications?.apps?.FilePicker?.implementation ?? FilePicker;
    const fp = new PickerClass({
      type: "image",
      current,
      callback: (path) => this.document.update({ [field]: path })
    });
    return fp.browse();
  }

  static async #onRollInitiative() {
    try {
      await rollActorInitiative(this.document);
    } catch (err) {
      console.error("Echoes | Erro ao rolar iniciativa de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onRollBonusCheck(event, target) {
    const index = Number(target.dataset.index);
    const check = this.document.system.bonusChecks?.[index];
    if (!check) return;
    try {
      await openNpcCheckDialog(this.document, {
        label: check.label,
        bonus: check.bonus
      });
    } catch (err) {
      console.error("Echoes | Erro ao rolar teste notável de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onToggleResource(event, target) {
    if (!this.isEditable) return;
    const resource = target.dataset.resource;
    if (!["mainActionUsed", "movementUsed", "reactionUsed"].includes(resource)) return;
    const path = `system.combatResources.${resource}`;
    const current = Boolean(foundry.utils.getProperty(this.document, path));
    await this.document.update({ [path]: !current });
  }

  static async #onAddBonusCheck() {
    if (!this.isEditable) return;
    const current = Array.isArray(this.document.system.bonusChecks)
      ? foundry.utils.deepClone(this.document.system.bonusChecks)
      : [];
    current.push({
      id: foundry.utils.randomID(6),
      label: game.i18n.localize("ECHOES.Npc.newBonusCheck"),
      bonus: 2
    });
    await this.document.update({ "system.bonusChecks": current });
  }

  static async #onRemoveBonusCheck(event, target) {
    if (!this.isEditable) return;
    const index = Number(target.dataset.index);
    if (Number.isNaN(index)) return;
    const current = foundry.utils.deepClone(this.document.system.bonusChecks ?? []);
    current.splice(index, 1);
    await this.document.update({ "system.bonusChecks": current });
  }

  static async #onCreateItem(event, target) {
    if (!this.isEditable) return;
    const type = target.dataset.type || "weapon";
    const typeLabel = game.i18n.localize(`TYPES.Item.${type}`);
    const system = type === "weapon" ? { usesAttributeInDamage: false, attackBonus: 3 } : {};
    const created = await this.document.createEmbeddedDocuments("Item", [
      {
        name: game.i18n.format("ECHOES.Common.newItemName", { type: typeLabel }),
        type,
        system
      }
    ]);
    created[0]?.sheet.render({ force: true });
  }

  static #onEditItem(event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (item) item.sheet.render({ force: true });
  }

  static async #onDuplicateItem(event, target) {
    if (!this.isEditable) return;
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;
    const cloneData = item.toObject();
    delete cloneData._id;
    cloneData.name = `${item.name} (${game.i18n.localize("ECHOES.Common.copySuffix")})`;
    await this.document.createEmbeddedDocuments("Item", [cloneData]);
  }

  static async #onAttackWeapon(event, target) {
    if (this.document.limited) return;
    const weapon = this.document.items.get(target.dataset.itemId);
    if (!weapon) return;
    try {
      await openAttackDialog(this.document, weapon);
    } catch (err) {
      console.error("Echoes | Erro ao abrir ataque de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onRollDamage(event, target) {
    if (this.document.limited) return;
    const weapon = this.document.items.get(target.dataset.itemId);
    if (!weapon) return;
    try {
      await openManualDamageDialog(this.document, weapon);
    } catch (err) {
      console.error("Echoes | Erro ao rolar dano manual de NPC:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onDeleteItem(event, target) {
    if (!this.isEditable) return;
    const itemId = target.dataset.itemId;
    if (itemId) await this.document.deleteEmbeddedDocuments("Item", [itemId]);
  }
}
