import { describe, it, expect } from "vitest";
import {
  ATTRIBUTE_IDS,
  SKILL_IDS,
  CONSEQUENCE_SLOTS,
  RANGE_BANDS,
  ACTOR_TYPES,
  ITEM_TYPES,
  RULES
} from "../../module/constants.mjs";
import {
  normalizeMessageMode,
  buildMessageModeOptions,
  createEchoesChatMessage
} from "../../module/services/chat.mjs";

describe("Normalização de Dados, Constantes Canônicas e Compatibilidade Foundry v14", () => {
  it("preserva exatamente os IDs canônicos da especificação Echoes", () => {
    expect(ACTOR_TYPES).toEqual(["character", "npc"]);
    expect(ITEM_TYPES).toEqual(["weapon", "armor", "gear", "gift", "manifestation"]);
    expect(ATTRIBUTE_IDS).toEqual(["physical", "reflexes", "intellect", "presence", "spirit"]);
    expect(SKILL_IDS).toHaveLength(15);
    expect(CONSEQUENCE_SLOTS).toEqual(["light", "moderate", "severe"]);
    expect(RANGE_BANDS).toEqual(["immediate", "short", "medium", "long", "veryLong"]);
    expect(RULES.devastatingDamageEnabled).toBe(false);
  });

  it("normaliza modos legados v13 para modos nativos v14 (CONFIG.ChatMessage.modes)", () => {
    expect(normalizeMessageMode("public")).toBe("public");
    expect(normalizeMessageMode("gm")).toBe("gm");
    expect(normalizeMessageMode("blind")).toBe("blind");
    expect(normalizeMessageMode("self")).toBe("self");

    expect(normalizeMessageMode("publicroll")).toBe("public");
    expect(normalizeMessageMode("gmroll")).toBe("gm");
    expect(normalizeMessageMode("blindroll")).toBe("blind");
    expect(normalizeMessageMode("selfroll")).toBe("self");

    expect(normalizeMessageMode(null)).toBe("public");
    expect(normalizeMessageMode("")).toBe("public");
  });

  it("constrói opções de visibilidade a partir de CONFIG.ChatMessage.modes filtrando ic/ooc", () => {
    const v14Modes = {
      public: { label: "CHAT.ModePublic", icon: "fa-solid fa-globe" },
      gm: { label: "CHAT.ModePrivate", icon: "fa-solid fa-user-secret" },
      blind: { label: "CHAT.ModeBlind", icon: "fa-solid fa-eye-slash" },
      self: { label: "CHAT.ModeSelf", icon: "fa-solid fa-user" },
      ic: { label: "CHAT.ModeIC", icon: "fa-solid fa-theater-masks" }
    };

    const options = buildMessageModeOptions(v14Modes, "gm", (k) => `LOC:${k}`);
    expect(options).toEqual([
      { value: "public", label: "LOC:CHAT.ModePublic", selected: false },
      { value: "gm", label: "LOC:CHAT.ModePrivate", selected: true },
      { value: "blind", label: "LOC:CHAT.ModeBlind", selected: false },
      { value: "self", label: "LOC:CHAT.ModeSelf", selected: false }
    ]);
  });

  it("createEchoesChatMessage usa author + ChatMessage#applyMode e remove campo legado user", async () => {
    const createdPayloads = [];
    const appliedModes = [];

    class MockChatMessage {
      constructor(data) {
        this.data = data;
        this.whisper = [];
        this.blind = false;
      }

      applyMode(mode) {
        appliedModes.push(mode);
        if (mode === "blind") {
          this.whisper = ["gm-1"];
          this.blind = true;
        }
      }

      static async create(payload) {
        createdPayloads.push(payload);
        return payload;
      }
    }

    const prevFoundry = globalThis.foundry;
    const prevGame = globalThis.game;
    try {
      globalThis.foundry = { documents: { ChatMessage: { implementation: MockChatMessage } } };
      globalThis.game = {
        user: { id: "user-1" },
        settings: { get: (ns, key) => (ns === "core" && key === "messageMode" ? "blind" : null) }
      };

      const res = await createEchoesChatMessage(
        { content: "<div>Teste</div>", rolls: [{ total: 11 }], user: "legacy-id" },
        null
      );

      expect(appliedModes).toEqual(["blind"]);
      expect(createdPayloads).toHaveLength(1);
      expect(res.author).toBe("user-1");
      expect("user" in res).toBe(false);
      expect(res.whisper).toEqual(["gm-1"]);
      expect(res.blind).toBe(true);
    } finally {
      globalThis.foundry = prevFoundry;
      globalThis.game = prevGame;
    }
  });
});
