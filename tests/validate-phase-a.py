#!/usr/bin/env python3
"""
Validador automatizado da Fase A — Echoes (Foundry VTT v13).
Executa sem dependências externas usando apenas biblioteca padrão do Python 3.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ERRORS: list[str] = []
WARNINGS: list[str] = []
PASSED: list[str] = []


def ok(msg: str) -> None:
    PASSED.append(msg)


def fail(msg: str) -> None:
    ERRORS.append(msg)


def warn(msg: str) -> None:
    WARNINGS.append(msg)


def flatten_json(data: dict, prefix: str = "") -> set[str]:
    keys: set[str] = set()
    for k, v in data.items():
        full = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            keys |= flatten_json(v, full)
        else:
            keys.add(full)
    return keys


def check_required_root_files() -> None:
    required = [
        "Echoes_Foundry_v13_Antigravity_SPEC.md",
        "AGENTS.md",
        "README.md",
        "CHANGELOG.md",
        "system.json",
        "package.json",
        "lang/pt-BR.json",
        "tests/MANUAL-SMOKE-TESTS.md",
    ]
    missing = [rel for rel in required if not (ROOT / rel).is_file()]
    if missing:
        fail(f"Arquivos obrigatórios ausentes: {', '.join(missing)}")
    else:
        ok("Todos os arquivos obrigatórios na raiz e docs existem")

    if (ROOT / "template.json").exists():
        fail("template.json legado detectado — Foundry v13 deve usar documentTypes + TypeDataModel")
    else:
        ok("Sem template.json legado")


def check_system_manifest() -> dict | None:
    manifest_path = ROOT / "system.json"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        fail(f"system.json inválido: {exc}")
        return None

    if manifest.get("id") != "echoes":
        fail(f"system.json id esperado 'echoes', encontrado {manifest.get('id')!r}")
    else:
        ok("system.json id === 'echoes'")

    compat = manifest.get("compatibility", {})
    if compat.get("minimum") != "14" or not str(compat.get("verified", "")).startswith("14"):
        fail(f"compatibility inválida para alvo v14: {compat}")
    else:
        ok(f"system.json compatibility minimum='14', verified='{compat.get('verified')}'")

    for url_field in ("url", "manifest", "download"):
        if url_field in manifest:
            val = manifest[url_field]
            if not isinstance(val, str) or not val.startswith("https://") or "example.com" in val or "seu-usuario" in val:
                fail(f"system.json '{url_field}' contém URL inválida ou placeholder: {val!r}")
            else:
                ok(f"system.json '{url_field}' configurado com URL HTTPS válida")

    if manifest.get("socket") is not True:
        fail("system.json deve declarar 'socket': true")
    else:
        ok("system.json socket === true")

    if manifest.get("initiative") != "2d10 + @initiativeBonus":
        fail(f"Fórmula de iniciativa inesperada: {manifest.get('initiative')!r}")
    else:
        ok("system.json initiative === '2d10 + @initiativeBonus'")

    doc_types = manifest.get("documentTypes", {})
    actor_types = set(doc_types.get("Actor", {}).keys())
    item_types = set(doc_types.get("Item", {}).keys())
    expected_actors = {"character", "npc"}
    expected_items = {"weapon", "armor", "gear", "gift", "manifestation"}

    if actor_types != expected_actors:
        fail(f"Actor types incorretos: esperado {expected_actors}, encontrado {actor_types}")
    else:
        ok("documentTypes.Actor contém exatamente character e npc")

    if item_types != expected_items:
        fail(f"Item types incorretos: esperado {expected_items}, encontrado {item_types}")
    else:
        ok("documentTypes.Item contém exatamente weapon, armor, gear, gift, manifestation")

    # Verifica existência de esmodules, styles e languages
    missing_refs: list[str] = []
    for rel in manifest.get("esmodules", []) + manifest.get("styles", []):
        if not (ROOT / rel).is_file():
            missing_refs.append(rel)
    for lang in manifest.get("languages", []):
        path = lang.get("path", "")
        if not (ROOT / path).is_file():
            missing_refs.append(path)

    if missing_refs:
        fail(f"Referências inexistentes no system.json: {', '.join(missing_refs)}")
    else:
        ok("Todos os arquivos de esmodules, styles e languages em system.json existem")

    return manifest


def check_json_files() -> set[str]:
    for rel in ("package.json", "lang/pt-BR.json"):
        try:
            json.loads((ROOT / rel).read_text(encoding="utf-8"))
            ok(f"{rel} é JSON válido")
        except Exception as exc:
            fail(f"{rel} inválido: {exc}")

    pt_br = json.loads((ROOT / "lang/pt-BR.json").read_text(encoding="utf-8"))
    return flatten_json(pt_br)


def check_esm_imports_and_v13_rules() -> None:
    mjs_files = sorted((ROOT / "module").rglob("*.mjs"))
    if not mjs_files:
        fail("Nenhum arquivo .mjs encontrado em module/")
        return

    import_re = re.compile(r'import\s+(?:[\s\S]*?)\s+from\s+["\'](\.[^"\']+)["\']')
    asset_re = re.compile(r'["\'](systems/echoes/[^"\']+)["\']')

    forbidden_patterns = [
        (re.compile(r'\bextends\s+ActorSheet\b'), "Uso de ActorSheet V1 proibido (use ActorSheetV2)"),
        (re.compile(r'\bextends\s+ItemSheet\b'), "Uso de ItemSheet V1 proibido (use ItemSheetV2)"),
        (re.compile(r'\bextends\s+Actor\b'), "Use foundry.documents.Actor em v14"),
        (re.compile(r'\bextends\s+Item\b'), "Use foundry.documents.Item em v14"),
        (re.compile(r'\bFormApplication\b'), "Uso de FormApplication V1 proibido (use ApplicationV2)"),
        (re.compile(r'\.data\.data\b'), "Uso de .data.data legado proibido"),
        (re.compile(r'\bjQuery\b'), "Uso de jQuery proibido em v14"),
        (re.compile(r'\beval\s*\('), "Uso de eval() proibido"),
        (re.compile(r'\bnew\s+Function\b'), "Uso de new Function() proibido"),
        (re.compile(r'(?<!handlebars\.)\bloadTemplates\s*\('), "Use foundry.applications.handlebars.loadTemplates em v14"),
        (re.compile(r'(?<!handlebars\.)\brenderTemplate\s*\('), "Use foundry.applications.handlebars.renderTemplate em v14"),
        (re.compile(r'\bMath\.random\s*\('), "Nunca usar Math.random() para dados de jogo (use foundry.dice.Roll)"),
        (re.compile(r'(?<!dice\.)\bnew\s+Roll\s*\('), "Use new foundry.dice.Roll(...) em v14"),
        (re.compile(r'CONFIG\.Dice\.rollModes'), "CONFIG.Dice.rollModes obsoleto na v14 (use CONFIG.ChatMessage.modes)"),
        (re.compile(r'ChatMessage\.applyRollMode'), "ChatMessage.applyRollMode obsoleto na v14 (use ChatMessage#applyMode)"),
        (re.compile(r'settings\.get\(\s*["\']core["\']\s*,\s*["\']rollMode["\']\s*\)'), "core.rollMode removido na v14 (use core.messageMode)"),
        (re.compile(r'\bMeasuredTemplate\b'), "MeasuredTemplate substituído por Template Regions na v14"),
        (re.compile(r'\bkeepId\s*:\s*true\b'), "keepId: true restrito na v14.371"),
    ]

    for file_path in mjs_files:
        text = file_path.read_text(encoding="utf-8")
        rel = file_path.relative_to(ROOT)

        for target in import_re.findall(text):
            resolved = (file_path.parent / target).resolve()
            if not resolved.is_file():
                fail(f"{rel}: import relativo não encontrado -> {target}")

        for asset in asset_re.findall(text):
            local_rel = asset.removeprefix("systems/echoes/")
            if not (ROOT / local_rel).is_file():
                fail(f"{rel}: caminho de asset/template inexistente -> {asset}")

        for pat, message in forbidden_patterns:
            if pat.search(text):
                fail(f"{rel}: {message}")

    ok(f"Verificados {len(mjs_files)} módulos .mjs: imports relativos, referências e regras v13")


def check_character_tabs_and_gift_fields() -> None:
    char_sheet = (ROOT / "module/sheets/character-sheet.mjs").read_text(encoding="utf-8")
    tab_ids = re.findall(r'\{\s*id:\s*"([^"]+)"[^}]*label:\s*"ECHOES\.Tabs\.[^"]+"', char_sheet)
    expected_tabs = ["bio", "stats", "gifts", "inventory", "protections"]
    if tab_ids != expected_tabs:
        fail(f"Abas da ficha PC devem ser exatamente {expected_tabs}, encontrado {tab_ids}")
    else:
        ok("Ficha PC declara exatamente 5 abas na ordem obrigatória (bio, stats, gifts, inventory, protections)")

    tabs_hbs = (ROOT / "templates/actor/parts/character-tabs.hbs").read_text(encoding="utf-8")
    if 'class="sheet-tabs tabs' not in tabs_hbs or 'data-group="primary"' not in tabs_hbs:
        fail("character-tabs.hbs deve declarar <nav class=\"sheet-tabs tabs ...\" data-group=\"primary\"> para ApplicationV2")
    else:
        ok("character-tabs.hbs possui marcação compatível com ApplicationV2 (.tabs + data-group)")

    # Verifica todos os campos obrigatórios de Dom em character-gifts.hbs e item/gift.hbs
    # (Etapa 6: Ativação, Alcance e Duração pertencem às Manifestações; preservados apenas no DataModel legado)
    required_gift_fields = [
        "name",
        "system.origin",
        "system.concept",
        "system.domain",
        "system.limitations",
        "system.price",
        "system.degree",
    ]
    gifts_tab = (ROOT / "templates/actor/parts/character-gifts.hbs").read_text(encoding="utf-8")
    gift_item = (ROOT / "templates/item/gift.hbs").read_text(encoding="utf-8")

    missing_tab = [f for f in required_gift_fields if f not in gifts_tab]
    missing_item = [f for f in required_gift_fields if f not in gift_item]
    if missing_tab:
        fail(f"character-gifts.hbs omitiu campos obrigatórios de Dom: {missing_tab}")
    if missing_item:
        fail(f"templates/item/gift.hbs omitiu campos obrigatórios de Dom: {missing_item}")
    if not missing_tab and not missing_item:
        ok("Todos os campos obrigatórios de Dom estão presentes na aba Dons e na ItemSheetV2")


def check_templates_and_localization(lang_keys: set[str]) -> None:
    hbs_files = sorted((ROOT / "templates").rglob("*.hbs"))
    if not hbs_files:
        fail("Nenhum template .hbs encontrado em templates/")
        return

    main_text = (ROOT / "module/main.mjs").read_text(encoding="utf-8")
    partial_re = re.compile(r'\{\{>\s*["\'](systems/echoes/[^"\']+)["\']')
    loc_key_re = re.compile(r'["\']((?:ECHOES|TYPES)\.[A-Za-z0-9_.]+)["\']')

    missing_keys: set[str] = set()

    for hbs in hbs_files:
        text = hbs.read_text(encoding="utf-8")
        rel = hbs.relative_to(ROOT)

        # Balanceamento básico de blocos Handlebars
        for block in ("if", "each", "unless"):
            opens = len(re.findall(rf'\{{\{{#{block}\b', text))
            closes = len(re.findall(rf'\{{\{{/{block}\b', text))
            if opens != closes:
                fail(f"{rel}: bloco Handlebars desbalanceado (#{block}={opens}, /{block}={closes})")

        # Verifica parciais e pré-carregamento no main.mjs
        for partial in partial_re.findall(text):
            local_rel = partial.removeprefix("systems/echoes/")
            if not (ROOT / local_rel).is_file():
                fail(f"{rel}: partial inexistente -> {partial}")
            if partial not in main_text:
                fail(f"{rel}: partial não pré-carregado em module/main.mjs -> {partial}")

        # Verifica chaves de localização literais
        for key in loc_key_re.findall(text):
            if key.endswith("."):
                continue
            if key not in lang_keys:
                missing_keys.add(f"{rel} -> {key}")

    # Verifica também chaves ECHOES.* usadas nos arquivos .mjs
    for mjs in sorted((ROOT / "module").rglob("*.mjs")):
        text = mjs.read_text(encoding="utf-8")
        rel = mjs.relative_to(ROOT)
        for key in loc_key_re.findall(text):
            if key.endswith("."):
                continue
            if key not in lang_keys:
                missing_keys.add(f"{rel} -> {key}")

    if missing_keys:
        fail("Chaves de localização ausentes em lang/pt-BR.json:\n  - " + "\n  - ".join(sorted(missing_keys)))
    else:
        ok(f"Verificados {len(hbs_files)} templates .hbs: blocos balanceados, parciais e 100% das chaves pt-BR")


def check_canonical_ids(lang_keys: set[str]) -> None:
    expected_attrs = ["physical", "reflexes", "intellect", "presence", "spirit"]
    expected_skills = [
        "athletics", "unarmed", "melee", "ranged", "stealth",
        "perception", "investigation", "technology", "medicine", "knowledge",
        "influence", "deception", "channeling", "survival", "piloting",
    ]
    missing = []
    for attr in expected_attrs:
        if f"ECHOES.Attributes.{attr}.label" not in lang_keys:
            missing.append(attr)
    for skill in expected_skills:
        if f"ECHOES.Skills.{skill}" not in lang_keys:
            missing.append(skill)
    if missing:
        fail(f"IDs canônicos sem tradução em lang/pt-BR.json: {missing}")
    else:
        ok("Todos os 5 atributos e 15 skills canônicos estão localizados em pt-BR")


def check_phase_b_components() -> None:
    required_phase_b = [
        "module/services/chat.mjs",
        "module/services/rolls.mjs",
        "module/services/modifiers.mjs",
        "module/ui/dialogs.mjs",
        "templates/dialogs/roll-test.hbs",
        "templates/chat/roll-card.hbs",
        "tests/unit/rolls-and-difficulties.test.mjs",
        "tests/unit/defenses-thresholds-initiative.test.mjs",
        "tests/unit/data-normalization-v14.test.mjs",
        "scripts/check-foundry.mjs",
        "scripts/run-e2e.mjs",
        "scripts/run-all-tests.mjs",
    ]
    missing = [rel for rel in required_phase_b if not (ROOT / rel).is_file()]
    if missing:
        fail(f"Arquivos obrigatórios da Fase B / v14 ausentes: {', '.join(missing)}")
        return

    chat_src = (ROOT / "module/services/chat.mjs").read_text(encoding="utf-8")
    if (
        "CONFIG.ChatMessage?.modes" not in chat_src
        or '"messageMode"' not in chat_src
        or ".applyMode(" not in chat_src
        or "author: game.user.id" not in chat_src
    ):
        fail("module/services/chat.mjs deve usar CONFIG.ChatMessage.modes, core.messageMode, ChatMessage#applyMode e author")
    else:
        ok("v14: chat.mjs utiliza CONFIG.ChatMessage.modes, core.messageMode, ChatMessage#applyMode e author")

    rolls_src = (ROOT / "module/services/rolls.mjs").read_text(encoding="utf-8")
    if "new foundry.dice.Roll(" not in rolls_src or "createEchoesChatMessage(" not in rolls_src:
        fail("module/services/rolls.mjs deve usar foundry.dice.Roll e createEchoesChatMessage")
    else:
        ok("Fase B / v14: rolls.mjs utiliza foundry.dice.Roll e createEchoesChatMessage")

    dialogs_src = (ROOT / "module/ui/dialogs.mjs").read_text(encoding="utf-8")
    if "foundry.applications.api.DialogV2" not in dialogs_src or "getCurrentMessageMode" not in dialogs_src:
        fail("module/ui/dialogs.mjs deve usar foundry.applications.api.DialogV2 e getCurrentMessageMode (core.messageMode)")
    else:
        ok("Fase B / H1 / v14: dialogs.mjs utiliza DialogV2 nativo e obedece core.messageMode do Foundry v14")

    char_sheet_src = (ROOT / "module/sheets/character-sheet.mjs").read_text(encoding="utf-8")
    npc_sheet_src = (ROOT / "module/sheets/npc-sheet.mjs").read_text(encoding="utf-8")
    if "this.document.limited" not in char_sheet_src or "_configureRenderParts" not in char_sheet_src:
        fail("EchoesCharacterSheet deve restringir permissão LIMITED apenas à aba Bio via _configureRenderParts")
    else:
        ok("Fase B: EchoesCharacterSheet restringe permissão LIMITED apenas à aba Bio")

    if "async _onRender(" not in char_sheet_src or "async _onRender(" not in npc_sheet_src:
        fail("ActorSheetV2 v14 deve declarar async _onRender(context, options) com await super._onRender")
    else:
        ok("v14: EchoesCharacterSheet e EchoesNpcSheet usam async _onRender")


def check_phase_c_components() -> None:
    required_phase_c = [
        "module/services/ranges.mjs",
        "module/services/combat.mjs",
        "templates/dialogs/attack.hbs",
        "templates/chat/attack-card.hbs",
        "templates/chat/damage-card.hbs",
        "tests/unit/combat-weapons-damage.test.mjs",
        "tests/e2e/01-system-and-sheets.spec.mjs",
        "tests/e2e/02-inventory-rolls-and-combat.spec.mjs",
        "tests/e2e/03-visual-regression.spec.mjs",
        "tests/e2e/04-player-limited-permissions.spec.mjs",
    ]
    missing = [rel for rel in required_phase_c if not (ROOT / rel).is_file()]
    if missing:
        fail(f"Arquivos obrigatórios da Fase C ausentes: {', '.join(missing)}")
        return

    combat_src = (ROOT / "module/services/combat.mjs").read_text(encoding="utf-8")
    if "new foundry.dice.Roll(" not in combat_src or "createEchoesChatMessage(" not in combat_src:
        fail("module/services/combat.mjs deve usar foundry.dice.Roll e createEchoesChatMessage")
    else:
        ok("Fase C / v14: combat.mjs utiliza foundry.dice.Roll e createEchoesChatMessage")

    if "testUserPermission" not in combat_src:
        fail("module/services/combat.mjs deve verificar permissão antes de revelar Defesa/Limiares de NPC")
    else:
        ok("Fase C: combat.mjs protege Defesa/Limiares de NPC secreto contra vazamento a jogadores")


def main() -> int:
    print("=== Echoes — Validação Automatizada (Fases A–C | Foundry VTT v14) ===\n")
    check_required_root_files()
    check_system_manifest()
    lang_keys = check_json_files()
    check_esm_imports_and_v13_rules()
    check_character_tabs_and_gift_fields()
    check_templates_and_localization(lang_keys)
    check_canonical_ids(lang_keys)
    check_phase_b_components()
    check_phase_c_components()

    for msg in PASSED:
        print(f"[PASS] {msg}")
    for msg in WARNINGS:
        print(f"[WARN] {msg}")
    for msg in ERRORS:
        print(f"[FAIL] {msg}")

    print(f"\nResumo: {len(PASSED)} PASS, {len(WARNINGS)} WARN, {len(ERRORS)} FAIL")
    return 1 if ERRORS else 0


if __name__ == "__main__":
    sys.exit(main())
