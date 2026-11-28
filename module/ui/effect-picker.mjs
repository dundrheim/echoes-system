import {
  EFFECT_CATEGORIES,
  EFFECT_CATALOG,
  normalizeSearchText,
  createEffectInstance
} from "../services/effects-catalog.mjs";

/**
 * Abre o seletor pesquisável da Biblioteca de 30 Efeitos Canônicos (DialogV2 — Foundry VTT v14).
 * Permite seleção múltipla, busca tolerante a acentos, agrupamento em 4 categorias e
 * adição opcional de Aplicação Personalizada (Manual).
 */
export async function openEffectPickerDialog(manifestationItem) {
  if (!manifestationItem || manifestationItem.type !== "manifestation") return null;

  const categories = EFFECT_CATEGORIES.map((cat) => {
    const items = EFFECT_CATALOG.filter((e) => e.category === cat.id).map((entry) => ({
      id: entry.id,
      label: game.i18n.has(entry.labelKey) ? game.i18n.localize(entry.labelKey) : entry.label,
      description: game.i18n.has(entry.descriptionKey)
        ? game.i18n.localize(entry.descriptionKey)
        : entry.description,
      automationStatus: entry.automationStatus,
      automationLabel: game.i18n.localize(`ECHOES.Effects.Automation.${entry.automationStatus}`),
      searchText: normalizeSearchText(`${entry.label} ${entry.description} ${entry.id}`)
    }));
    return {
      id: cat.id,
      label: game.i18n.localize(cat.labelKey),
      count: items.length,
      items
    };
  });

  const content = await foundry.applications.handlebars.renderTemplate(
    "systems/echoes/templates/dialogs/effect-picker.hbs",
    {
      manifestationName: manifestationItem.name,
      totalCount: EFFECT_CATALOG.length,
      categories
    }
  );

  const selection = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog", "echoes-effect-picker-dialog"],
    window: {
      title: `${game.i18n.localize("ECHOES.Effects.pickerTitle")} — ${manifestationItem.name}`
    },
    position: {
      width: 680,
      height: 620
    },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;

      const searchInput = root.querySelector("[data-effect-search]");
      const countEl = root.querySelector("[data-effect-selected-count]");
      const visibleTotalEl = root.querySelector("[data-effect-visible-total]");
      const checkboxes = Array.from(root.querySelectorAll('input[name="effectTypes"]'));
      const customCheck = root.querySelector('input[name="addCustom"]');
      const customWrap = root.querySelector("[data-custom-effect-fields]");

      const updateSelectionCount = () => {
        const checkedCount =
          checkboxes.filter((cb) => cb.checked).length + (customCheck?.checked ? 1 : 0);
        if (countEl) countEl.textContent = String(checkedCount);
        if (customWrap && customCheck) {
          customWrap.hidden = !customCheck.checked;
        }
      };

      const applySearch = () => {
        const q = normalizeSearchText(searchInput?.value ?? "");
        let totalVisible = 0;

        for (const group of root.querySelectorAll("[data-effect-category]")) {
          let groupVisible = 0;
          for (const card of group.querySelectorAll("[data-effect-card]")) {
            const hay = card.dataset.searchText || "";
            const match = !q || hay.includes(q);
            card.hidden = !match;
            if (match) groupVisible += 1;
          }
          group.hidden = groupVisible === 0;
          const badge = group.querySelector("[data-category-count]");
          if (badge) badge.textContent = String(groupVisible);
          totalVisible += groupVisible;
        }

        if (visibleTotalEl) visibleTotalEl.textContent = String(totalVisible);
      };

      searchInput?.addEventListener("input", applySearch);
      for (const cb of checkboxes) {
        cb.addEventListener("change", updateSelectionCount);
      }
      customCheck?.addEventListener("change", updateSelectionCount);

      updateSelectionCount();
      applySearch();
      searchInput?.focus();
    },
    buttons: [
      {
        action: "confirm",
        label: game.i18n.localize("ECHOES.Effects.addSelected"),
        icon: "fa-solid fa-plus",
        default: true,
        callback: (event, button, dialog) => {
          const form = button.form ?? dialog.element.querySelector("form");
          if (!form) return null;
          const fd = new FormData(form);
          const selectedTypes = fd.getAll("effectTypes").map(String).filter(Boolean);
          const addCustom = fd.get("addCustom") === "on";
          const customName = String(fd.get("customName") ?? "").trim();
          const customNotes = String(fd.get("customNotes") ?? "").trim();
          return { selectedTypes, addCustom, customName, customNotes };
        }
      },
      {
        action: "cancel",
        label: game.i18n.localize("ECHOES.Common.cancel"),
        callback: () => null
      }
    ]
  });

  if (!selection) return null;

  const newInstances = [];
  for (const type of selection.selectedTypes) {
    newInstances.push(createEffectInstance(type));
  }
  if (selection.addCustom) {
    newInstances.push(
      createEffectInstance("custom", {
        customName: selection.customName || game.i18n.localize("ECHOES.Effects.customLabel"),
        config: { scope: "", notes: selection.customNotes }
      })
    );
  }

  if (newInstances.length === 0) return [];

  const current = Array.isArray(manifestationItem.system.effectInstances)
    ? foundry.utils.deepClone(manifestationItem.system.effectInstances)
    : [];
  const next = [...current, ...newInstances];

  await manifestationItem.update({ "system.effectInstances": next });
  return newInstances;
}
