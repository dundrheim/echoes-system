import {
  EFFECT_CATEGORIES,
  EFFECT_CATALOG,
  normalizeSearchText,
  createEffectInstance
} from "../services/effects-catalog.mjs";

/**
 * Abre o seletor pesquisável da Biblioteca de 30 Efeitos Canônicos (DialogV2 — Foundry VTT v14).
 * Permite seleção múltipla, busca tolerante a acentos, filtro por categoria,
 * scroll interno fluido e adição opcional de Aplicação Personalizada (Manual).
 */
export async function openEffectPickerDialog(manifestationItem) {
  if (!manifestationItem || manifestationItem.type !== "manifestation") return null;

  const activeCatalog = EFFECT_CATALOG.filter((e) => !e.deprecated);
  const categories = EFFECT_CATEGORIES.map((cat) => {
    const items = activeCatalog.filter((e) => e.category === cat.id).map((entry) => {
      const label = game.i18n.has(entry.labelKey) ? game.i18n.localize(entry.labelKey) : entry.label;
      const description = game.i18n.has(entry.descriptionKey)
        ? game.i18n.localize(entry.descriptionKey)
        : entry.description;
      return {
        id: entry.id,
        label,
        description,
        automationStatus: entry.automationStatus,
        automationLabel: game.i18n.localize(`ECHOES.Effects.Automation.${entry.automationStatus}`),
        searchText: normalizeSearchText(`${label} ${description} ${entry.id}`)
      };
    });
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
      totalCount: activeCatalog.length,
      categories
    }
  );

  // Dimensões responsivas limitadas ao viewport atual
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const width = Math.min(760, Math.max(360, vw - 48));
  const height = Math.min(640, Math.max(380, vh - 64));

  const selection = await foundry.applications.api.DialogV2.wait({
    classes: ["echoes-sheet", "echoes-dialog", "echoes-effect-picker-dialog"],
    window: {
      title: `${game.i18n.localize("ECHOES.Effects.pickerTitle")} — ${manifestationItem.name}`,
      resizable: true
    },
    position: {
      width,
      height
    },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog?.element ?? dialog;
      if (!root?.querySelector) return;

      const pickerRoot = root.querySelector(".echoes-effect-picker");
      const scrollEl = root.querySelector(".echoes-effect-picker-scroll");
      const searchInput = root.querySelector("[data-effect-search]");
      const countEl = root.querySelector("[data-effect-selected-count]");
      const visibleTotalEl = root.querySelector("[data-effect-visible-total]");
      const customCheck = root.querySelector('input[name="addCustom"]');
      const customWrap = root.querySelector("[data-custom-effect-fields]");
      const catFilterButtons = Array.from(root.querySelectorAll("[data-category-filter]"));

      // Pré-indexa nós DOM uma única vez para evitar querySelectorAll por tecla
      const groups = Array.from(root.querySelectorAll("[data-effect-category]")).map((groupEl) => ({
        id: groupEl.dataset.effectCategory,
        el: groupEl,
        badge: groupEl.querySelector("[data-category-count]"),
        cards: Array.from(groupEl.querySelectorAll("[data-effect-card]")).map((cardEl) => ({
          el: cardEl,
          haystack: cardEl.dataset.searchText || ""
        }))
      }));

      let activeCategory = "all";
      let selectedCount = 0;
      let filterRaf = null;

      const syncSelectedBadge = () => {
        if (countEl) countEl.textContent = String(selectedCount);
        if (customWrap && customCheck) {
          customWrap.hidden = !customCheck.checked;
        }
      };

      const runFilter = () => {
        filterRaf = null;
        const q = normalizeSearchText(searchInput?.value ?? "");
        let totalVisible = 0;

        for (const group of groups) {
          const catAllowed = activeCategory === "all" || activeCategory === group.id;
          let groupVisible = 0;

          if (!catAllowed) {
            if (!group.el.hidden) group.el.hidden = true;
            continue;
          }

          for (const card of group.cards) {
            const match = !q || card.haystack.includes(q);
            const shouldHide = !match;
            if (card.el.hidden !== shouldHide) {
              card.el.hidden = shouldHide;
            }
            if (match) groupVisible += 1;
          }

          const hideGroup = groupVisible === 0;
          if (group.el.hidden !== hideGroup) {
            group.el.hidden = hideGroup;
          }
          if (group.badge && group.badge.textContent !== String(groupVisible)) {
            group.badge.textContent = String(groupVisible);
          }
          totalVisible += groupVisible;
        }

        if (visibleTotalEl && visibleTotalEl.textContent !== String(totalVisible)) {
          visibleTotalEl.textContent = String(totalVisible);
        }
      };

      const scheduleFilter = () => {
        if (filterRaf !== null) cancelAnimationFrame(filterRaf);
        filterRaf = requestAnimationFrame(runFilter);
      };

      // Um único listener delegado para todos os checkboxes (30 efeitos + custom)
      pickerRoot?.addEventListener("change", (ev) => {
        const target = ev.target;
        if (!(target instanceof HTMLInputElement) || target.type !== "checkbox") return;
        if (target.name === "effectTypes" || target.name === "addCustom") {
          selectedCount += target.checked ? 1 : -1;
          if (selectedCount < 0) selectedCount = 0;
          const card = target.closest(".echoes-effect-option");
          if (card) card.classList.toggle("is-selected", target.checked);
          syncSelectedBadge();
        }
      });

      // Botões de filtro rápido por categoria
      for (const btn of catFilterButtons) {
        btn.addEventListener("click", () => {
          activeCategory = btn.dataset.categoryFilter || "all";
          for (const b of catFilterButtons) {
            const isAct = b === btn;
            b.classList.toggle("is-active", isAct);
            b.setAttribute("aria-pressed", isAct ? "true" : "false");
          }
          runFilter();
          if (scrollEl) scrollEl.scrollTop = 0;
        });
      }

      // Garante scroll nativo na lista sem vazar o evento wheel para o zoom do canvas do Foundry
      scrollEl?.addEventListener("wheel", (ev) => {
        ev.stopPropagation();
      }, { passive: true });

      searchInput?.addEventListener("input", scheduleFilter);

      syncSelectedBadge();
      runFilter();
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
