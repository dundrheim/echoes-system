import { SYSTEM_ID, SYSTEM_VERSION, RULES } from "./constants.mjs";
import { ECHOES_CONFIG } from "./config.mjs";
import { CharacterData } from "./data/actor-character.mjs";
import { NpcData } from "./data/actor-npc.mjs";
import { WeaponData } from "./data/item-weapon.mjs";
import { ArmorData } from "./data/item-armor.mjs";
import { GearData } from "./data/item-gear.mjs";
import { GiftData } from "./data/item-gift.mjs";
import { ManifestationData } from "./data/item-manifestation.mjs";
import { EchoesActor } from "./documents/echoes-actor.mjs";
import { EchoesItem } from "./documents/echoes-item.mjs";
import { EchoesCharacterSheet } from "./sheets/character-sheet.mjs";
import { EchoesNpcSheet } from "./sheets/npc-sheet.mjs";
import {
  EchoesWeaponSheet,
  EchoesArmorSheet,
  EchoesGearSheet,
  EchoesGiftSheet,
  EchoesManifestationSheet
} from "./sheets/item-sheet.mjs";
import { EFFECT_CATALOG } from "./services/effects-catalog.mjs";
import { DEFAULT_WEAPON_PRESETS, getWeaponPresetData } from "./services/ranges.mjs";
import { migrateWorldToV03 } from "./services/migrations.mjs";

const PARTIAL_TEMPLATES = [
  "systems/echoes/templates/actor/parts/consequences.hbs",
  "systems/echoes/templates/actor/parts/determination.hbs",
  "systems/echoes/templates/dialogs/roll-test.hbs",
  "systems/echoes/templates/dialogs/attack.hbs",
  "systems/echoes/templates/dialogs/effect-picker.hbs",
  "systems/echoes/templates/chat/roll-card.hbs",
  "systems/echoes/templates/chat/attack-card.hbs",
  "systems/echoes/templates/chat/damage-card.hbs"
];

Hooks.once("init", async () => {
  console.info(`Echoes | Inicializando sistema nativo v${SYSTEM_VERSION} para Foundry VTT v14`);

  CONFIG.ECHOES = ECHOES_CONFIG;

  // Classes de Documento
  CONFIG.Actor.documentClass = EchoesActor;
  CONFIG.Item.documentClass = EchoesItem;

  // Registro de TypeDataModels v14
  CONFIG.Actor.dataModels = {
    character: CharacterData,
    npc: NpcData
  };

  CONFIG.Item.dataModels = {
    weapon: WeaponData,
    armor: ArmorData,
    gear: GearData,
    gift: GiftData,
    manifestation: ManifestationData
  };

  // Registro de ActorSheetV2 e ItemSheetV2 via DocumentSheetConfig v14
  const { DocumentSheetConfig } = foundry.applications.apps;

  DocumentSheetConfig.registerSheet(foundry.documents.Actor, SYSTEM_ID, EchoesCharacterSheet, {
    types: ["character"],
    label: "ECHOES.Sheets.character",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Actor, SYSTEM_ID, EchoesNpcSheet, {
    types: ["npc"],
    label: "ECHOES.Sheets.npc",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesWeaponSheet, {
    types: ["weapon"],
    label: "ECHOES.Sheets.weapon",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesArmorSheet, {
    types: ["armor"],
    label: "ECHOES.Sheets.armor",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesGearSheet, {
    types: ["gear"],
    label: "ECHOES.Sheets.gear",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesGiftSheet, {
    types: ["gift"],
    label: "ECHOES.Sheets.gift",
    makeDefault: true
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, SYSTEM_ID, EchoesManifestationSheet, {
    types: ["manifestation"],
    label: "ECHOES.Sheets.manifestation",
    makeDefault: true
  });

  // Configurações do Mundo
  game.settings.register(SYSTEM_ID, "maxShiftDamageBonus", {
    name: "ECHOES.Settings.maxShiftDamageBonus.name",
    hint: "ECHOES.Settings.maxShiftDamageBonus.hint",
    scope: "world",
    config: true,
    type: Number,
    default: RULES.maxShiftDamageBonus,
    range: { min: 0, max: 10, step: 1 }
  });

  game.settings.register(SYSTEM_ID, "systemMigrationVersion", {
    name: "Versão da Migração de Dados",
    scope: "world",
    config: false,
    type: String,
    default: "0.0.0"
  });

  // Helpers Handlebars mínimos e seguros
  Handlebars.registerHelper("echoesSigned", (value) => {
    const num = Number(value) || 0;
    return num >= 0 ? `+${num}` : `${num}`;
  });

  Handlebars.registerHelper("echoesEq", (a, b) => a === b);

  // API pública utilitária do sistema para macros/GM/testes
  game.echoes = {
    version: SYSTEM_VERSION,
    effectCatalog: EFFECT_CATALOG,
    weaponPresets: DEFAULT_WEAPON_PRESETS,
    getWeaponPresetData,
    migrateWorldToV03
  };

  // Preload de parciais com a API namespaced de v14
  await foundry.applications.handlebars.loadTemplates(PARTIAL_TEMPLATES);
});

async function ensureEchoesTranslations() {
  if (game.i18n?.translations?.ECHOES) return;
  try {
    const response = await fetch("systems/echoes/lang/pt-BR.json");
    if (!response.ok) return;
    const ptBr = await response.json();
    foundry.utils.mergeObject(game.i18n.translations, ptBr, { inplace: true, overwrite: false });
  } catch (err) {
    console.warn("Echoes | Falha ao carregar fallback pt-BR:", err);
  }
}

Hooks.once("i18nInit", () => {
  void ensureEchoesTranslations();
});

Hooks.once("ready", async () => {
  await ensureEchoesTranslations();
  if (game.user?.isGM) {
    await migrateWorldToV03();
  }
  console.info(`Echoes | Sistema pronto v${SYSTEM_VERSION} (Foundry VTT v14 — Revisão v0.3)`);
});
