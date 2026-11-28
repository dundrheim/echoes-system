import { ECHOES_CONFIG } from "../config.mjs";
import { ATTRIBUTE_IDS, SKILL_IDS, CONSEQUENCE_SLOTS, RULES } from "../constants.mjs";
import { calculateGiftPmSummary, clampNumber } from "../services/calculations.mjs";
import {
  validateCreationRules,
  canChangeStatInCreation,
  rollActorInitiative
} from "../services/rolls.mjs";
import {
  openCharacterCheckDialog,
  openAttackDialog,
  openManualDamageDialog
} from "../ui/dialogs.mjs";
import { computeWeaponPreview } from "../services/combat.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Ficha do Personagem Jogador (Actor.type === "character") em ActorSheetV2 (Foundry VTT v13).
 * Possui cabeçalho permanente e EXATAMENTE 4 abas principais:
 * Bio | Atributos e Skills | Dons | Inventário.
 */
export class EchoesCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  /** @type {Set<string>} Estado local de UI (não persistido) para Dons expandidos */
  #expandedGifts = new Set();

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["echoes-sheet", "echoes-character-sheet"],
    position: {
      width: 940,
      height: 740
    },
    window: {
      resizable: true
    },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      tab: EchoesCharacterSheet.#onSwitchTab,
      editImage: EchoesCharacterSheet.#onEditImage,
      rollInitiative: EchoesCharacterSheet.#onRollInitiative,
      quickTest: EchoesCharacterSheet.#onQuickTest,
      rollAttribute: EchoesCharacterSheet.#onRollAttribute,
      rollSkill: EchoesCharacterSheet.#onRollSkill,
      stepStat: EchoesCharacterSheet.#onStepStat,
      setDetermination: EchoesCharacterSheet.#onSetDetermination,
      toggleResource: EchoesCharacterSheet.#onToggleResource,
      toggleGiftExpand: EchoesCharacterSheet.#onToggleGiftExpand,
      createItem: EchoesCharacterSheet.#onCreateItem,
      editItem: EchoesCharacterSheet.#onEditItem,
      duplicateItem: EchoesCharacterSheet.#onDuplicateItem,
      deleteItem: EchoesCharacterSheet.#onDeleteItem,
      stepItemQty: EchoesCharacterSheet.#onStepItemQty,
      toggleItemActive: EchoesCharacterSheet.#onToggleItemActive,
      attackWeapon: EchoesCharacterSheet.#onAttackWeapon,
      rollDamage: EchoesCharacterSheet.#onRollDamage
    }
  };

  /** @override */
  static PARTS = {
    header: {
      template: "systems/echoes/templates/actor/parts/character-header.hbs"
    },
    tabs: {
      template: "systems/echoes/templates/actor/parts/character-tabs.hbs"
    },
    bio: {
      template: "systems/echoes/templates/actor/parts/character-bio.hbs",
      scrollable: [""]
    },
    stats: {
      template: "systems/echoes/templates/actor/parts/character-stats.hbs",
      scrollable: [""]
    },
    gifts: {
      template: "systems/echoes/templates/actor/parts/character-gifts.hbs",
      scrollable: [""]
    },
    inventory: {
      template: "systems/echoes/templates/actor/parts/character-inventory.hbs",
      scrollable: [""]
    }
  };

  /**
   * EXATAMENTE 4 abas principais obrigatórias, na ordem canônica da SPEC.
   * @override
   */
  static TABS = {
    primary: {
      initial: "bio",
      tabs: [
        { id: "bio", group: "primary", label: "ECHOES.Tabs.bio", icon: "fa-solid fa-id-card" },
        { id: "stats", group: "primary", label: "ECHOES.Tabs.stats", icon: "fa-solid fa-sliders" },
        { id: "gifts", group: "primary", label: "ECHOES.Tabs.gifts", icon: "fa-solid fa-burst" },
        { id: "inventory", group: "primary", label: "ECHOES.Tabs.inventory", icon: "fa-solid fa-briefcase" }
      ]
    }
  };

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    if (this.document.limited) {
      return {
        header: parts.header,
        tabs: parts.tabs,
        bio: parts.bio
      };
    }
    return parts;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const system = actor.system;
    const derived = system.derived ?? {};
    const isLimited = Boolean(actor.limited);

    context.actor = actor;
    context.system = system;
    context.source = actor._source.system;
    context.derived = derived;
    context.config = ECHOES_CONFIG;
    context.rules = RULES;
    context.isEditable = this.isEditable;
    context.isGM = game.user.isGM;
    context.isLimited = isLimited;

    const preparedTabs = this._prepareTabs("primary");
    if (isLimited) {
      this.tabGroups.primary = "bio";
      context.tabs = {
        bio: {
          ...preparedTabs.bio,
          active: true,
          cssClass: "active"
        }
      };
    } else {
      context.tabs = preparedTabs;
    }

    // Pontos de Determinação (pips 1..max)
    const pdMax = Math.max(0, Number(system.determination.max) || RULES.determinationMax);
    const pdValue = clampNumber(system.determination.value, 0, pdMax);
    context.determinationPips = Array.from({ length: pdMax }, (_, i) => ({
      index: i + 1,
      filled: i < pdValue
    }));

    // Slots compartilhados de Consequência (Leve / Moderada / Severa)
    context.consequenceSlots = CONSEQUENCE_SLOTS.map((slotId) => {
      const slot = system.wounds[slotId];
      return {
        id: slotId,
        label: game.i18n.localize(`ECHOES.Consequences.${slotId}`),
        penalty: RULES.consequencePenalties[slotId],
        occupied: Boolean(slot?.occupied),
        kind: slot?.kind ?? "physical",
        kindLabel: game.i18n.localize(`ECHOES.DamageTypes.${slot?.kind ?? "physical"}`),
        title: slot?.label ?? "",
        description: slot?.description ?? ""
      };
    });

    // Atributos preparados
    context.attributeList = ATTRIBUTE_IDS.map((id) => ({
      id,
      label: game.i18n.localize(`ECHOES.Attributes.${id}.label`),
      short: game.i18n.localize(`ECHOES.Attributes.${id}.short`),
      description: game.i18n.localize(`ECHOES.Attributes.${id}.description`),
      value: Number(system.attributes[id]) || 0,
      min: RULES.attributeMin,
      max: RULES.attributeMax
    }));

    // 15 Skills preparadas
    context.skillList = SKILL_IDS.map((id) => {
      const meta = ECHOES_CONFIG.skills[id];
      return {
        id,
        label: game.i18n.localize(meta.label),
        defaultAttribute: meta.defaultAttribute,
        defaultAttributeLabel: game.i18n.localize(`ECHOES.Attributes.${meta.defaultAttribute}.short`),
        value: Number(system.skills[id]) || 0,
        min: RULES.skillMin,
        max: RULES.skillMax
      };
    });

    // Itens agrupados por tipo
    const allItems = Array.from(actor.items);
    context.weapons = allItems
      .filter((i) => i.type === "weapon")
      .map((weapon) => ({
        item: weapon,
        id: weapon.id,
        name: weapon.name,
        img: weapon.img,
        system: weapon.system,
        preview: computeWeaponPreview(actor, weapon),
        attributeShort: game.i18n.localize(`ECHOES.Attributes.${weapon.system.attributeId}.short`),
        skillLabel: game.i18n.localize(`ECHOES.Skills.${weapon.system.skillId}`)
      }));
    context.armors = allItems.filter((i) => i.type === "armor");
    context.gears = allItems.filter((i) => i.type === "gear");

    const giftItems = allItems.filter((i) => i.type === "gift");
    const manifestationItems = allItems.filter((i) => i.type === "manifestation");
    const giftIds = new Set(giftItems.map((g) => g.id));

    context.gifts = giftItems.map((gift) => {
      const linked = manifestationItems.filter((m) => m.system.giftId === gift.id);
      const pm = calculateGiftPmSummary(gift.system.degree, linked);
      return {
        item: gift,
        id: gift.id,
        name: gift.name,
        img: gift.img,
        system: gift.system,
        originLabel: game.i18n.localize(`ECHOES.GiftOrigins.${gift.system.origin}`),
        pm,
        expanded: this.#expandedGifts.has(gift.id),
        manifestations: linked.map((m) => ({
          item: m,
          id: m.id,
          name: m.name,
          system: m.system,
          intensityLabel: game.i18n.localize(`ECHOES.ManifestationIntensities.${m.system.intensity}`),
          activationLabel: game.i18n.localize(`ECHOES.ManifestationActivations.${m.system.activation}`),
          effectTypeLabel: game.i18n.localize(`ECHOES.ManifestationEffectTypes.${m.system.effectType}`)
        }))
      };
    });

    context.orphanManifestations = manifestationItems
      .filter((m) => !m.system.giftId || !giftIds.has(m.system.giftId))
      .map((m) => ({
        item: m,
        id: m.id,
        name: m.name,
        system: m.system
      }));

    // Opções localizadas para selects inline na aba Dons
    context.giftOriginOptions = Object.entries(ECHOES_CONFIG.giftOrigins).map(([value, key]) => ({
      value,
      label: game.i18n.localize(key)
    }));

    // Validação do Modo Criação (7 Atributos / 18 Skills / máx. 1 Skill em 4 / sem Skill 5)
    const creationValidation = validateCreationRules(system.attributes, system.skills, {
      attributeBudget: system.characterCreation.attributeBudget,
      skillBudget: system.characterCreation.skillBudget
    });
    context.creationValidation = {
      ...creationValidation,
      errorMessages: creationValidation.errors.map((err) =>
        game.i18n.format(`ECHOES.Creation.errors.${err.code}`, err)
      ),
      warningMessages: creationValidation.warnings.map((warn) =>
        game.i18n.format(`ECHOES.Creation.warnings.${warn.code}`, warn)
      )
    };

    return context;
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (["bio", "stats", "gifts", "inventory"].includes(partId)) {
      context.tab = context.tabs[partId];
    }
    return context;
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);

    // Drag-and-drop de itens embutidos entre fichas / Compêndios (Foundry v13)
    for (const row of this.element.querySelectorAll(".draggable[data-item-id]")) {
      row.addEventListener("dragstart", (event) => {
        const item = this.document.items.get(row.dataset.itemId);
        if (!item) return;
        event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
      });
    }

    if (!this.isEditable) return;

    // Persistência inline para campos editáveis de Dons embutidos sem colidir com FormData do Actor
    const embeddedInputs = this.element.querySelectorAll("[data-embedded-item-id][data-embedded-field]");
    for (const input of embeddedInputs) {
      input.addEventListener("change", this.#onEmbeddedFieldChange.bind(this));
    }
  }

  async #onEmbeddedFieldChange(event) {
    event.stopPropagation();
    const el = event.currentTarget;
    const itemId = el.dataset.embeddedItemId;
    const field = el.dataset.embeddedField;
    const item = this.document.items.get(itemId);
    if (!item || !item.canUserModify(game.user, "update")) return;

    let value;
    if (el.type === "checkbox") {
      value = el.checked;
    } else if (el.type === "number") {
      const parsed = Number(el.value);
      if (Number.isNaN(parsed)) return;
      const min = el.min !== "" ? Number(el.min) : -Infinity;
      const max = el.max !== "" ? Number(el.max) : Infinity;
      value = clampNumber(Math.trunc(parsed), min, max);
    } else {
      value = el.value;
    }

    await item.update({ [field]: value });
  }

  /** @override */
  changeTab(tab, group, options = {}) {
    super.changeTab(tab, group, options);
    const nav = options.navElement ?? this.element?.querySelector(`.tabs[data-group="${group}"]`);
    if (nav) {
      for (const el of nav.querySelectorAll("[data-tab]")) {
        const isActive = el.dataset.tab === tab;
        el.classList.toggle("active", isActive);
        el.setAttribute("aria-selected", isActive ? "true" : "false");
      }
    }
    if (this.element) {
      for (const panel of this.element.querySelectorAll(`.tab[data-group="${group}"]`)) {
        panel.classList.toggle("active", panel.dataset.tab === tab);
      }
    }
  }

  static #onSwitchTab(event, target) {
    event.preventDefault();
    const tab = target.dataset.tab;
    const group = target.dataset.group || target.closest("[data-group]")?.dataset.group || "primary";
    if (!tab) return;
    this.changeTab(tab, group, {
      event,
      force: true,
      navElement: target.closest(".tabs") ?? target.closest("nav")
    });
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

  /** @override */
  _prepareSubmitData(event, form, formData, updateData) {
    const submitData = super._prepareSubmitData(event, form, formData, updateData);

    // Em Modo Criação, impede que jogadores (não-GM) ultrapassem limites digitando direto no input
    if (this.document.system.characterCreation.creationMode && !game.user.isGM && submitData.system) {
      const nextAttrs = {
        ...this.document.system.attributes,
        ...(submitData.system.attributes ?? {})
      };
      const nextSkills = {
        ...this.document.system.skills,
        ...(submitData.system.skills ?? {})
      };
      const budgets = {
        attributeBudget: this.document.system.characterCreation.attributeBudget,
        skillBudget: this.document.system.characterCreation.skillBudget
      };
      const validation = validateCreationRules(nextAttrs, nextSkills, budgets);
      const currentValidation = validateCreationRules(
        this.document.system.attributes,
        this.document.system.skills,
        budgets
      );

      // Bloqueia apenas se a submissão introduzir ou agravar erro de criação
      if (!validation.isValid && validation.errors.length >= currentValidation.errors.length) {
        const increasedAttr = ATTRIBUTE_IDS.some(
          (id) => Number(nextAttrs[id]) > Number(this.document.system.attributes[id])
        );
        const increasedSkill = SKILL_IDS.some(
          (id) => Number(nextSkills[id]) > Number(this.document.system.skills[id])
        );
        if (increasedAttr || increasedSkill) {
          if (submitData.system.attributes) {
            submitData.system.attributes = foundry.utils.deepClone(this.document._source.system.attributes);
          }
          if (submitData.system.skills) {
            submitData.system.skills = foundry.utils.deepClone(this.document._source.system.skills);
          }
          const err = validation.errors[0];
          ui.notifications.warn(game.i18n.format(`ECHOES.Creation.errors.${err.code}`, err));
        }
      }
    }

    return submitData;
  }

  static async #onRollInitiative() {
    if (this.document.limited) return;
    try {
      await rollActorInitiative(this.document);
    } catch (err) {
      console.error("Echoes | Erro ao rolar iniciativa:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onQuickTest() {
    if (this.document.limited) return;
    try {
      await openCharacterCheckDialog(this.document);
    } catch (err) {
      console.error("Echoes | Erro ao abrir Teste rápido:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onRollAttribute(event, target) {
    if (this.document.limited) return;
    const attributeId = target.dataset.attribute;
    if (!attributeId) return;
    try {
      await openCharacterCheckDialog(this.document, { attributeId });
    } catch (err) {
      console.error("Echoes | Erro ao abrir teste de Atributo:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onRollSkill(event, target) {
    if (this.document.limited) return;
    const skillId = target.dataset.skill;
    if (!skillId) return;
    try {
      await openCharacterCheckDialog(this.document, { skillId });
    } catch (err) {
      console.error("Echoes | Erro ao abrir teste de Skill:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onStepStat(event, target) {
    if (!this.isEditable) return;
    const path = target.dataset.path;
    const delta = Number(target.dataset.delta) || 0;
    const min = Number(target.dataset.min ?? 0);
    const max = Number(target.dataset.max ?? 5);
    if (!path || delta === 0) return;

    const current = Number(foundry.utils.getProperty(this.document, path)) || 0;
    const next = clampNumber(current + delta, min, max);
    if (next === current) return;

    if (this.document.system.characterCreation.creationMode && !game.user.isGM && delta > 0) {
      const isAttr = path.startsWith("system.attributes.");
      const statId = path.split(".").pop();
      const check = canChangeStatInCreation(
        this.document.system.attributes,
        this.document.system.skills,
        isAttr ? "attribute" : "skill",
        statId,
        next,
        {
          attributeBudget: this.document.system.characterCreation.attributeBudget,
          skillBudget: this.document.system.characterCreation.skillBudget
        }
      );
      if (!check.allowed) {
        ui.notifications.warn(
          game.i18n.format(`ECHOES.Creation.errors.${check.code}`, {
            budget: isAttr
              ? this.document.system.characterCreation.attributeBudget
              : this.document.system.characterCreation.skillBudget,
            max: RULES.creationMaxSkillsAtFour
          })
        );
        return;
      }
    }

    await this.document.update({ [path]: next });
  }

  static async #onSetDetermination(event, target) {
    if (!this.isEditable) return;
    const clicked = Number(target.dataset.value);
    if (Number.isNaN(clicked)) return;
    const current = Number(this.document.system.determination.value) || 0;
    const max = Number(this.document.system.determination.max) || RULES.determinationMax;
    const next = clicked === current ? Math.max(0, current - 1) : clampNumber(clicked, 0, max);
    await this.document.update({ "system.determination.value": next });
  }

  static async #onToggleResource(event, target) {
    if (!this.isEditable) return;
    const resource = target.dataset.resource;
    if (!["mainActionUsed", "movementUsed", "reactionUsed"].includes(resource)) return;
    const path = `system.combatResources.${resource}`;
    const current = Boolean(foundry.utils.getProperty(this.document, path));
    await this.document.update({ [path]: !current });
  }

  static #onToggleGiftExpand(event, target) {
    const giftId = target.dataset.itemId;
    if (!giftId) return;
    if (this.#expandedGifts.has(giftId)) {
      this.#expandedGifts.delete(giftId);
    } else {
      this.#expandedGifts.add(giftId);
    }
    this.render({ parts: ["gifts"] });
  }

  static async #onCreateItem(event, target) {
    if (!this.isEditable) return;
    const type = target.dataset.type;
    if (!type) return;

    const typeLabel = game.i18n.localize(`TYPES.Item.${type}`);
    const itemData = {
      name: game.i18n.format("ECHOES.Common.newItemName", { type: typeLabel }),
      type,
      system: {}
    };

    if (type === "manifestation" && target.dataset.giftId) {
      itemData.system.giftId = target.dataset.giftId;
      this.#expandedGifts.add(target.dataset.giftId);
    }

    const created = await this.document.createEmbeddedDocuments("Item", [itemData]);
    const newItem = created[0];
    if (type === "gift" && newItem) {
      this.#expandedGifts.add(newItem.id);
    }
    if (newItem && type !== "gift") {
      newItem.sheet.render({ force: true });
    }
  }

  static #onEditItem(event, target) {
    const itemId = target.dataset.itemId;
    const item = this.document.items.get(itemId);
    if (item) {
      item.sheet.render({ force: true });
    }
  }

  static async #onDuplicateItem(event, target) {
    if (!this.isEditable) return;
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;

    const cloneData = item.toObject();
    delete cloneData._id;
    cloneData.name = `${item.name} (${game.i18n.localize("ECHOES.Common.copySuffix")})`;
    const created = await this.document.createEmbeddedDocuments("Item", [cloneData]);
    const newItem = created[0];

    // Se duplicar um Dom, duplica também suas Manifestações reatribuindo o novo giftId (SPEC seção 5)
    if (item.type === "gift" && newItem) {
      const linked = this.document.items.filter(
        (m) => m.type === "manifestation" && m.system.giftId === item.id
      );
      if (linked.length > 0) {
        const clonedMans = linked.map((m) => {
          const mObj = m.toObject();
          delete mObj._id;
          mObj.system.giftId = newItem.id;
          return mObj;
        });
        await this.document.createEmbeddedDocuments("Item", clonedMans);
      }
      this.#expandedGifts.add(newItem.id);
    }
  }

  static async #onStepItemQty(event, target) {
    if (!this.isEditable) return;
    const item = this.document.items.get(target.dataset.itemId);
    const delta = Number(target.dataset.delta) || 0;
    if (!item || delta === 0) return;
    const current = Number(item.system.quantity) || 0;
    const next = Math.max(0, current + delta);
    if (next !== current) {
      await item.update({ "system.quantity": next });
    }
  }

  static async #onAttackWeapon(event, target) {
    if (this.document.limited) return;
    const weapon = this.document.items.get(target.dataset.itemId);
    if (!weapon) return;
    try {
      await openAttackDialog(this.document, weapon);
    } catch (err) {
      console.error("Echoes | Erro ao abrir ataque:", err);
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
      console.error("Echoes | Erro ao rolar dano manual:", err);
      ui.notifications.error(err.message);
    }
  }

  static async #onDeleteItem(event, target) {
    if (!this.isEditable) return;
    const itemId = target.dataset.itemId;
    const item = this.document.items.get(itemId);
    if (!item) return;

    // Ao excluir um Dom com Manifestações vinculadas, perguntar ação ao usuário (SPEC seção 5)
    if (item.type === "gift") {
      const linked = this.document.items.filter(
        (m) => m.type === "manifestation" && m.system.giftId === item.id
      );

      if (linked.length > 0) {
        const choice = await foundry.applications.api.DialogV2.wait({
          window: { title: game.i18n.localize("ECHOES.Dialogs.deleteGiftTitle") },
          content: `<p>${game.i18n.format("ECHOES.Dialogs.deleteGiftMessage", {
            name: item.name,
            count: linked.length
          })}</p>`,
          buttons: [
            {
              action: "deleteAll",
              label: game.i18n.localize("ECHOES.Dialogs.deleteGiftWithManifestations"),
              default: true
            },
            {
              action: "unlink",
              label: game.i18n.localize("ECHOES.Dialogs.deleteGiftKeepManifestations")
            },
            {
              action: "cancel",
              label: game.i18n.localize("ECHOES.Common.cancel")
            }
          ]
        });

        if (!choice || choice === "cancel") return;
        if (choice === "deleteAll") {
          await this.document.deleteEmbeddedDocuments("Item", [item.id, ...linked.map((m) => m.id)]);
          return;
        }
        if (choice === "unlink") {
          await this.document.updateEmbeddedDocuments(
            "Item",
            linked.map((m) => ({ _id: m.id, "system.giftId": "" }))
          );
        }
      }
    }

    await this.document.deleteEmbeddedDocuments("Item", [item.id]);
  }

  static async #onToggleItemActive(event, target) {
    if (!this.isEditable) return;
    const itemId = target.dataset.itemId;
    const field = target.dataset.field || "system.active";
    const item = this.document.items.get(itemId);
    if (!item) return;
    const current = Boolean(foundry.utils.getProperty(item, field));
    await item.update({ [field]: !current });
  }
}
