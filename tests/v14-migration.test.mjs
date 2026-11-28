import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeMessageMode,
  buildMessageModeOptions,
  createEchoesChatMessage
} from "../module/services/chat.mjs";

test("v14: normalizeMessageMode converte modos legados v13 e preserva modos nativos v14", () => {
  assert.equal(normalizeMessageMode("public"), "public");
  assert.equal(normalizeMessageMode("gm"), "gm");
  assert.equal(normalizeMessageMode("blind"), "blind");
  assert.equal(normalizeMessageMode("self"), "self");

  assert.equal(normalizeMessageMode("publicroll"), "public");
  assert.equal(normalizeMessageMode("gmroll"), "gm");
  assert.equal(normalizeMessageMode("blindroll"), "blind");
  assert.equal(normalizeMessageMode("selfroll"), "self");

  assert.equal(normalizeMessageMode(null), "public");
  assert.equal(normalizeMessageMode(""), "public");
});

test("v14: buildMessageModeOptions lê CONFIG.ChatMessage.modes e filtra ic/ooc", () => {
  const v14Modes = {
    public: { label: "CHAT.ModePublic", icon: "fa-solid fa-globe" },
    gm: { label: "CHAT.ModePrivate", icon: "fa-solid fa-user-secret" },
    blind: { label: "CHAT.ModeBlind", icon: "fa-solid fa-eye-slash" },
    self: { label: "CHAT.ModeSelf", icon: "fa-solid fa-user" },
    ic: { label: "CHAT.ModeIC", icon: "fa-solid fa-theater-masks" }
  };

  const options = buildMessageModeOptions(v14Modes, "gm", (k) => `LOC:${k}`);
  assert.deepEqual(
    options.map((o) => ({ value: o.value, label: o.label, selected: o.selected })),
    [
      { value: "public", label: "LOC:CHAT.ModePublic", selected: false },
      { value: "gm", label: "LOC:CHAT.ModePrivate", selected: true },
      { value: "blind", label: "LOC:CHAT.ModeBlind", selected: false },
      { value: "self", label: "LOC:CHAT.ModeSelf", selected: false }
    ]
  );
});

test("v14: createEchoesChatMessage usa author, ChatMessage#applyMode e não usa user/applyRollMode", async () => {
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
      if (mode === "gm") {
        this.whisper = ["gm-1"];
        this.blind = false;
      } else if (mode === "blind") {
        this.whisper = ["gm-1"];
        this.blind = true;
      } else if (mode === "self") {
        this.whisper = ["user-1"];
        this.blind = false;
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
    globalThis.foundry = {
      documents: {
        ChatMessage: {
          implementation: MockChatMessage
        }
      }
    };
    globalThis.game = {
      user: { id: "user-1" },
      settings: {
        get: (ns, key) => (ns === "core" && key === "messageMode" ? "blind" : null)
      }
    };

    const result = await createEchoesChatMessage(
      { content: "<div>Teste</div>", rolls: [{ total: 9 }], user: "legacy-should-strip" },
      null
    );

    assert.deepEqual(appliedModes, ["blind"]);
    assert.equal(createdPayloads.length, 1);
    assert.equal(result.author, "user-1");
    assert.equal("user" in result, false);
    assert.deepEqual(result.whisper, ["gm-1"]);
    assert.equal(result.blind, true);
    assert.equal(result.rolls[0].total, 9);
  } finally {
    globalThis.foundry = prevFoundry;
    globalThis.game = prevGame;
  }
});
