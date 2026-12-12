import { ECHOES_CONFIG } from "../config.mjs";
import { CONSEQUENCE_SLOTS, DAMAGE_TYPES, RULES, SEQUELA_AFFECTED_ATTRIBUTES } from "../constants.mjs";
import { clampNumber, normalizeLucidity } from "../services/calculations.mjs";
import { rollActorInitiative } from "../services/rolls.mjs";
import {
  configureLucidity,
  openNpcCheckDialog,
  openAttackDialog,
  openManualDamageDialog
} from "../ui/dialogs.mjs";
import {
  buildRecoverSlotUpdate,
  openResolveCriticalInjuryDialog
} from "../services/consequences.mjs";
import { openLegacyHpMigrationWizard } from "../services/migrations.mjs";
import {
  buildActorStatusView,
  rollDeathSaveToChat,
  setActorStatus,
  toggleActorDowned
} from "../services/death-saves.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Ficha simplificada e compacta para NPC / Monstro (Actor.type === "npc") em ActorSheetV2 (Foundry VTT v14 — v0.3.0).
 * Não exige cadastrar 5 Atributos ou 15 Skills; exibe 4 limiares editáveis (L/M/S/C) e 3 slots de Consequências.
 */
export class EchoesNpcSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  #focusConsequenceSlot = null;

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["echoes-sheet", "echoes-npc-sheet"],
    position: {
      width: 680,
      height: 720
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
      setHp: EchoesNpcSheet.#onSetHp,
      stepHp: EchoesNpcSheet.#onStepHp,
      recoverAllHp: EchoesNpcSheet.#onRecoverAllHp,
      configureLucidity,
      toggleGuard: EchoesNpcSheet.#onToggleGuard,
      addSequela: EchoesNpcSheet.#onAddSequela,
      recoverSequela: EchoesNpcSheet.#onRecoverSequela,
      deleteSequela: EchoesNpcSheet.#onDeleteSequela,
      openMigrationWizard: EchoesNpcSheet.#onOpenMigrationWizard,
      toggleConsequence: EchoesNpcSheet.#onToggleConsequence,
      clearConsequenceDescription: EchoesNpcSheet.#onClearConsequenceDescription,
      recoverConsequence: EchoesNpcSheet.#onRecoverConsequence,
      recoverAllConsequences: EchoesNpcSheet.#onRecoverAllConsequences,
      openDeathSave: EchoesNpcSheet.#onOpenDeathSave,
      setActorStatus: EchoesNpcSheet.#onSetActorStatus,
      toggleDowned: EchoesNpcSheet.#onToggleDowned,
      resolveCriticalInjury: EchoesNpcSheet.#onResolveCriticalInjury,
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
    context.lucidity = context.isLimited ? null : normalizeLucidity(system.lucidity);
    context.isExtra = system.npc.category === "extra";
    context.derived = system.derived ?? {
      lr: {
        physical: Number(system.thresholds?.physical?.lr ?? system.thresholds?.physical?.major ?? RULES.resistanceThresholdBase),
        mental: Number(system.thresholds?.mental?.lr ?? system.thresholds?.mental?.major ?? RULES.resistanceThresholdBase)
      },
      debilitating: {
        physical: Number(system.thresholds?.physical?.lr ?? system.thresholds?.physical?.major ?? RULES.resistanceThresholdBase) * RULES.debilitatingMultiplier,
        mental: Number(system.thresholds?.mental?.lr ?? system.thresholds?.mental?.major ?? RULES.resistanceThresholdBase) * RULES.debilitatingMultiplier
      },
      supernaturalResilience: Boolean(system.npc?.supernaturalResilience)
    };

    context.categoryOptions = Object.entries(ECHOES_CONFIG.npcCategories).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));

    context.resistanceOptions = CONSEQUENCE_SLOTS.map((value) => ({
      value,
      label: game.i18n.localize(`ECHOES.Consequences.${value}`)
    }));

    // Núcleo Echoes v2.0: PV editável, Guarda Alta, LR único, Resiliência Sobrenatural e Sequelas descritivas
    const hpDerived = system.derived?.hp ?? {
      base: Math.max(0, Math.trunc(Number(system.hp?.base ?? RULES.npcHpBaseDefault))),
      giftBonus: 0,
      modifier: Number(system.hp?.modifier) || 0,
      max: Math.max(0, Math.trunc(Number(system.hp?.base ?? RULES.npcHpBaseDefault))),
      value: Math.max(0, Math.trunc(Number(system.hp?.value ?? RULES.npcHpBaseDefault)))
    };
    const hpMax = Math.max(0, Math.trunc(Number(hpDerived.max) || 0));
    const hpValue = clampNumber(Math.trunc(Number(hpDerived.value) || 0), 0, hpMax);
    context.isCharacterSheet = false;
    const npcBreakdownTooltip = game.i18n.format("ECHOES.V1.hpBreakdownTooltip", {
      value: hpValue,
      max: hpMax,
      base: hpDerived.base,
      gift: Number(hpDerived.giftBonus) || 0
    });
    const npcStepTooltip = game.user.isGM
      ? game.i18n.localize("ECHOES.V1.hpStepGmTooltip")
      : game.i18n.localize("ECHOES.V1.hpStepPlayerTooltip");
    context.hpSummary = {
      ...hpDerived,
      value: hpValue,
      max: hpMax,
      canRecover: hpValue < hpMax,
      hasBaseDiff: hpDerived.base !== hpMax || (Number(hpDerived.giftBonus) || 0) > 0,
      hasGmBonus: false,
      gmBonusSigned: "+0",
      breakdownTooltip: npcBreakdownTooltip,
      stepTooltip: npcStepTooltip,
      pct: hpMax > 0 ? Math.round((hpValue / hpMax) * 100) : 0
    };
    context.showHpHearts = hpMax > 0 && hpMax <= 20;
    context.hpHearts = context.showHpHearts
      ? Array.from({ length: hpMax }, (_, i) => ({
          index: i + 1,
          filled: i < hpValue
        }))
      : [];
    context.guardHigh = system.guard?.high !== false;
    context.needsHpMigration = Boolean(system.migration?.needsHpMigration);

    context.sequelaKindOptions = DAMAGE_TYPES.map((k) => ({
      value: k,
      label: game.i18n.localize(`ECHOES.DamageTypes.${k}`)
    }));
    context.sequelaAffectedAttributeOptions = SEQUELA_AFFECTED_ATTRIBUTES.map((attrId) => ({
      value: attrId,
      label: attrId === "none"
        ? game.i18n.localize("ECHOES.V1.sequelaAttrNone")
        : game.i18n.localize(`ECHOES.Attributes.${attrId}.label`)
    }));

    const activeSequelas = Array.isArray(system.sequelas)
      ? system.sequelas.filter((s) => s && s.active !== false)
      : [];
    context.sequelaList = activeSequelas.map((seq) => {
      const affectedAttribute = SEQUELA_AFFECTED_ATTRIBUTES.includes(seq.affectedAttribute)
        ? seq.affectedAttribute
        : "none";
      return {
        id: seq.id,
        description: seq.description ?? "",
        kind: seq.kind === "mental" ? "mental" : "physical",
        kindLabel: game.i18n.localize(`ECHOES.DamageTypes.${seq.kind === "mental" ? "mental" : "physical"}`),
        affectedAttribute,
        affectedAttributeLabel: affectedAttribute === "none"
          ? game.i18n.localize("ECHOES.V1.sequelaAttrNone")
          : game.i18n.localize(`ECHOES.Attributes.${affectedAttribute}.label`),
        source: seq.source ?? "",
        penaltyMax: Number(seq.penaltyMax) || RULES.sequelaMaxPenalty
      };
    });

    context.consequenceSlots = CONSEQUENCE_SLOTS.map((slotId) => {
      const slot = system.wounds[slotId];
      const desc = slot?.description ?? "";
      return {
        id: slotId,
        label: game.i18n.localize(`ECHOES.Consequences.${slotId}`),
        penalty: RULES.consequencePenalties[slotId],
        occupied: Boolean(slot?.occupied),
        kind: slot?.kind ?? "physical",
        kindLabel: game.i18n.localize(`ECHOES.DamageTypes.${slot?.kind ?? "physical"}`),
        title: slot?.label ?? "",
        description: desc,
        hasDescription: desc.trim().length > 0
      };
    });

    context.hasOccupiedConsequence = context.sequelaList.length > 0 || context.consequenceSlots.some((s) => s.occupied);
    context.actorStatus = buildActorStatusView(system);
    context.hasDeathSaveMarks = Boolean(
      system.downed?.active
      || system.deathSaves?.dead
      || system.deathSaves?.stabilized
      || (Number(system.deathSaves?.successes) || 0) > 0
      || (Number(system.deathSaves?.failures) || 0) > 0
    );
    context.pendingCriticalInjuries = Array.isArray(system.criticalInjuriesPending)
      ? system.criticalInjuriesPending.filter((inj) => !inj.resolved)
      : [];

    const allItems = Array.from(actor.items);
    context.attacks = allItems.filter((i) => i.type === "weapon");
    context.gifts = allItems.filter((i) => i.type === "gift");
    context.otherItems = allItems.filter((i) => !["weapon", "gift"].includes(i.type));

    return context;
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);

    if (this.#focusConsequenceSlot) {
      const slotToFocus = this.#focusConsequenceSlot;
      this.#focusConsequenceSlot = null;
      const input = this.element.querySelector(`[data-testid="consequence-desc-${slotToFocus}"]`);
      if (input && !input.disabled) input.focus();
    }

    for (const row of this.element.querySelectorAll(".draggable[data-item-id]")) {
      row.addEventListener("dragstart", (event) => {
        const item = this.document.items.get(row.dataset.itemId);
        if (!item) return;
        event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
      });
    }

    if (this.isEditable) {
      this.#bindItemDropHandlers();
      const sequelaInputs = this.element.querySelectorAll("[data-sequela-id][data-sequela-field]");
      for (const input of sequelaInputs) {
        input.addEventListener("change", this.#onSequelaFieldChange.bind(this));
      }

      // Clique direito (GM) nos botões + / - de PV ajusta PV máximo do NPC (mínimo 1; nunca cura)
      const hpStepButtons = this.element.querySelectorAll('[data-action="stepHp"]');
      for (const btn of hpStepButtons) {
        btn.addEventListener("contextmenu", this.#onStepHpMaxContextMenu.bind(this));
      }
    }
  }

  async #onStepHpMaxContextMenu(event) {
    event.preventDefault();
    if (!game.user?.isGM || !this.isEditable) return;
    const delta = Math.trunc(Number(event.currentTarget?.dataset?.delta) || 0);
    if (delta === 0) return;

    const currentBase = Math.max(RULES.hpMinMax, Math.trunc(Number(this.document.system.hp?.base ?? RULES.npcHpBaseDefault)));
    const giftBonus = Number(this.document.system.derived?.hp?.giftBonus) || 0;
    const modifier = Math.trunc(Number(this.document.system.hp?.modifier ?? 0));
    const currentMax = Math.max(RULES.hpMinMax, currentBase + giftBonus + modifier);
    if (delta < 0 && currentMax <= RULES.hpMinMax) return;

    const nextBase = Math.max(RULES.hpMinMax, currentBase + delta);
    const nextMax = Math.max(RULES.hpMinMax, nextBase + giftBonus + modifier);
    const currentVal = Math.max(0, Math.trunc(Number(this.document.system.hp?.value ?? currentMax)));
    const update = { "system.hp.base": nextBase };
    if (currentVal > nextMax) {
      update["system.hp.value"] = nextMax;
    }
    await this.document.update(update);
  }

  async #onSequelaFieldChange(event) {
    event.stopPropagation();
    if (!this.isEditable) return;
    const el = event.currentTarget;
    const seqId = el.dataset.sequelaId;
    const field = el.dataset.sequelaField;
    if (!seqId || !field) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.sequelas) ? this.document.system.sequelas : []);
    const target = list.find((s) => s.id === seqId);
    if (!target) return;
    if (field === "kind") {
      target.kind = el.value === "mental" ? "mental" : "physical";
    } else if (field === "affectedAttribute") {
      target.affectedAttribute = SEQUELA_AFFECTED_ATTRIBUTES.includes(el.value) ? el.value : "none";
    } else {
      target[field] = el.value;
    }
    await this.document.update({ "system.sequelas": list });
  }

  #bindItemDropHandlers() {
    const root = this.element;
    if (!root || root.dataset.echoesDropBound === "1") return;
    root.dataset.echoesDropBound = "1";

    root.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    });

    root.addEventListener("drop", async (event) => {
      if (!this.isEditable) return;
      let data = null;
      try {
        const TextEditorImpl = foundry.applications?.ux?.TextEditor?.implementation;
        data = TextEditorImpl?.getDragEventData
          ? TextEditorImpl.getDragEventData(event)
          : JSON.parse(event.dataTransfer?.getData("text/plain") || "{}");
      } catch {
        data = null;
      }
      if (!data || data.type !== "Item") return;

      event.preventDefault();
      event.stopImmediatePropagation();

      try {
        const sourceItem = await foundry.documents.Item.implementation.fromDropData(data);
        if (!sourceItem || sourceItem.parent?.uuid === this.document.uuid) return;
        const itemData = sourceItem.toObject();
        delete itemData._id;
        if (sourceItem.pack) {
          itemData.flags = foundry.utils.mergeObject(itemData.flags ?? {}, {
            echoes: {
              compendiumSource: sourceItem.uuid,
              sourcePack: sourceItem.pack
            }
          });
        }
        await this.document.createEmbeddedDocuments("Item", [itemData]);
      } catch (err) {
        console.error("Echoes | Erro ao soltar Item na ficha de NPC:", err);
        ui.notifications.error(err.message);
      }
    }, true);
  }

  /** @override */
  _prepareSubmitData(event, form, formData, updateData) {
    const submitData = super._prepareSubmitData(event, form, formData, updateData);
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
    const PickerClass = foundry.applications.apps.FilePicker.implementation;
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

  static async #onSetHp(event, target) {
    if (!this.isEditable) return;
    const clicked = Math.trunc(Number(target.dataset.value));
    if (Number.isNaN(clicked)) return;
    const max = Math.max(0, Math.trunc(Number(this.document.system.derived?.hp?.max ?? this.document.system.hp?.base ?? RULES.hpBaseDefault)));
    const current = clampNumber(Math.trunc(Number(this.document.system.hp?.value ?? max)), 0, max);
    const next = clicked === current ? Math.max(0, current - 1) : clampNumber(clicked, 0, max);
    await this.document.update({ "system.hp.value": next });
  }

  static async #onStepHp(event, target) {
    if (!this.isEditable) return;
    const delta = Math.trunc(Number(target.dataset.delta) || 0);
    if (delta === 0) return;
    const max = Math.max(0, Math.trunc(Number(this.document.system.derived?.hp?.max ?? this.document.system.hp?.base ?? RULES.hpBaseDefault)));
    const current = clampNumber(Math.trunc(Number(this.document.system.hp?.value ?? max)), 0, max);
    const next = clampNumber(current + delta, 0, max);
    if (next !== current) {
      await this.document.update({ "system.hp.value": next });
    }
  }

  static async #onRecoverAllHp() {
    if (!this.isEditable) return;
    const max = Math.max(0, Math.trunc(Number(this.document.system.derived?.hp?.max ?? this.document.system.hp?.base ?? RULES.hpBaseDefault)));
    await this.document.update({
      "system.hp.value": max,
      "system.guard.high": true
    });
  }

  static async #onToggleGuard() {
    if (!this.isEditable) return;
    const current = this.document.system.guard?.high !== false;
    await this.document.update({ "system.guard.high": !current });
  }

  static async #onAddSequela() {
    if (!this.isEditable) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.sequelas) ? this.document.system.sequelas : []);
    list.push({
      id: `seq_${foundry.utils.randomID(6)}`,
      description: "",
      kind: "physical",
      affectedAttribute: "none",
      source: "Manual",
      active: true,
      penaltyMax: RULES.sequelaMaxPenalty,
      attackId: "",
      createdAt: new Date().toISOString(),
      resolvedAt: "",
      notes: ""
    });
    await this.document.update({ "system.sequelas": list });
  }

  static async #onRecoverSequela(event, target) {
    if (!this.isEditable) return;
    const seqId = target.dataset.sequelaId;
    if (!seqId) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.sequelas) ? this.document.system.sequelas : []);
    const item = list.find((s) => s.id === seqId);
    if (!item) return;
    item.active = false;
    item.resolvedAt = new Date().toISOString();
    await this.document.update({ "system.sequelas": list });
  }

  static async #onDeleteSequela(event, target) {
    if (!this.isEditable) return;
    const seqId = target.dataset.sequelaId;
    if (!seqId) return;
    const list = foundry.utils.deepClone(Array.isArray(this.document.system.sequelas) ? this.document.system.sequelas : []);
    const filtered = list.filter((s) => s.id !== seqId);
    if (filtered.length === list.length) return;
    await this.document.update({ "system.sequelas": filtered });
  }

  static async #onOpenMigrationWizard() {
    if (!game.user.isGM) return;
    await openLegacyHpMigrationWizard(this.document);
  }

  static async #onToggleConsequence(event, target) {
    if (!this.isEditable) return;
    const slotId = target.dataset.slot;
    if (!CONSEQUENCE_SLOTS.includes(slotId)) return;
    const current = Boolean(this.document.system.wounds?.[slotId]?.occupied);
    const next = !current;
    if (next) this.#focusConsequenceSlot = slotId;
    await this.document.update({ [`system.wounds.${slotId}.occupied`]: next });
  }

  static async #onClearConsequenceDescription(event, target) {
    if (!this.isEditable) return;
    const slotId = target.dataset.slot;
    if (!CONSEQUENCE_SLOTS.includes(slotId)) return;
    const existing = String(this.document.system.wounds?.[slotId]?.description ?? "");
    if (!existing.trim()) return;

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.Consequences.clearTitle") },
      content: `<p>${game.i18n.format("ECHOES.Consequences.clearConfirm", {
        slot: game.i18n.localize(`ECHOES.Consequences.${slotId}`)
      })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return;

    await this.document.update({ [`system.wounds.${slotId}.description`]: "" });
  }

  static async #onRecoverConsequence(event, target) {
    if (!this.isEditable) return;
    const slotId = target.dataset.slot;
    if (!CONSEQUENCE_SLOTS.includes(slotId)) return;
    const slot = this.document.system.wounds?.[slotId];
    if (!slot?.occupied) return;

    const update = buildRecoverSlotUpdate(slotId, slot);
    await this.document.update(update);
  }

  static async #onRecoverAllConsequences() {
    if (!this.isEditable) return;
    const occupiedSlots = CONSEQUENCE_SLOTS.filter((id) => this.document.system.wounds?.[id]?.occupied);
    if (occupiedSlots.length === 0) return;

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      classes: ["echoes-sheet", "echoes-dialog"],
      window: { title: game.i18n.localize("ECHOES.PhaseD.recoverAllTitle") },
      content: `<p>${game.i18n.format("ECHOES.PhaseD.recoverAllConfirm", {
        name: foundry.utils.escapeHTML(this.document.name),
        count: occupiedSlots.length
      })}</p>`,
      rejectClose: false
    });
    if (!confirmed) return;

    const merged = {};
    for (const slotId of occupiedSlots) {
      Object.assign(merged, buildRecoverSlotUpdate(slotId, this.document.system.wounds?.[slotId]));
    }
    await this.document.update(merged);
  }

  static async #onOpenDeathSave() {
    if (this.document.limited) return;
    await rollDeathSaveToChat(this.document);
  }

  static async #onSetActorStatus(event, target) {
    if (!game.user.isGM || this.document.limited) return;
    const nextStatus = target.dataset.status;
    if (!nextStatus) return;
    const menu = target.closest("details");
    if (menu) menu.open = false;
    await setActorStatus(this.document, nextStatus);
  }

  static async #onToggleDowned() {
    if (!game.user.isGM || this.document.limited) return;
    await toggleActorDowned(this.document);
  }

  static async #onResolveCriticalInjury(event, target) {
    if (!game.user.isGM) return;
    const injuryId = target.dataset.injuryId;
    if (!injuryId) return;
    await openResolveCriticalInjuryDialog(this.document, injuryId);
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
    const system = type === "weapon" ? { usesAttributeInDamage: false, attackBonus: 3, attackModes: [] } : {};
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
