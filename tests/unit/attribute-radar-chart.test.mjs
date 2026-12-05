import { describe, it, expect } from "vitest";
import { ATTRIBUTE_IDS, RULES } from "../../module/constants.mjs";
import { buildAttributeRadarData } from "../../module/services/calculations.mjs";

describe("Radar Chart Pentagonal de Atributos (Perfil de Capacidades)", () => {
  it("posiciona os 5 eixos em sentido horário com FIS no vértice superior e usa a escala convencional vigente", () => {
    const radar = buildAttributeRadarData([
      { id: "physical", short: "FÍS", label: "Físico", value: 5 },
      { id: "reflexes", short: "REF", label: "Reflexos", value: 3 },
      { id: "intellect", short: "INT", label: "Intelecto", value: 2 },
      { id: "presence", short: "PRE", label: "Presença", value: 0 },
      { id: "spirit", short: "ESP", label: "Espírito", value: 4 }
    ]);

    expect(radar.scaleMax).toBe(RULES.attributeMax);
    expect(radar.conventionalMax).toBe(RULES.attributeMax);
    expect(radar.isExpanded).toBe(false);
    expect(radar.conventionalBoundaryPoints).toBeNull();
    expect(radar.axes.map((a) => a.id)).toEqual(ATTRIBUTE_IDS);
    expect(radar.rings.map((r) => r.value)).toEqual([1, 2, 3, 4, 5]);

    // FIS exatamente no vértice superior (x === centerX, y === centerY - radius)
    const fis = radar.axes[0];
    expect(fis.id).toBe("physical");
    expect(fis.spokeX).toBe(radar.centerX);
    expect(fis.spokeY).toBe(radar.centerY - radar.radius);
    expect(fis.pointX).toBe(radar.centerX);
    expect(fis.pointY).toBe(radar.centerY - radar.radius);
    expect(fis.tooltip).toBe("Físico: 5");

    // Sentido horário: REF (direita superior), INT (direita inferior), PRE (esquerda inferior), ESP (esquerda superior)
    const [, ref, int, pre, esp] = radar.axes;
    expect(ref.spokeX).toBeGreaterThan(radar.centerX);
    expect(ref.spokeY).toBeLessThan(radar.centerY);
    expect(int.spokeX).toBeGreaterThan(radar.centerX);
    expect(int.spokeY).toBeGreaterThan(radar.centerY);
    expect(pre.spokeX).toBeLessThan(radar.centerX);
    expect(pre.spokeY).toBeGreaterThan(radar.centerY);
    expect(esp.spokeX).toBeLessThan(radar.centerX);
    expect(esp.spokeY).toBeLessThan(radar.centerY);

    // Atributo 0 fica no centro exato
    expect(pre.pointX).toBe(radar.centerX);
    expect(pre.pointY).toBe(radar.centerY);
    expect(pre.tooltip).toBe("Presença: 0");
  });

  it("adapta-se automaticamente a uma futura escala convencional 0–5 sem hardcode", () => {
    const radar = buildAttributeRadarData(
      { physical: 4, reflexes: 5, intellect: 2, presence: 1, spirit: 3 },
      { conventionalMax: 5 }
    );

    expect(radar.conventionalMax).toBe(5);
    expect(radar.scaleMax).toBe(5);
    expect(radar.isExpanded).toBe(false);
    expect(radar.rings.map((r) => r.value)).toEqual([1, 2, 3, 4, 5]);
    expect(radar.axes[1].pointX).toBe(radar.axes[1].spokeX);
    expect(radar.axes[1].pointY).toBe(radar.axes[1].spokeY);
  });

  it("expande dinamicamente a escala para Atributos extraordinários acima do máximo convencional", () => {
    const radar = buildAttributeRadarData([
      { id: "physical", short: "FÍS", label: "Físico", value: 7, isExtraordinary: true },
      { id: "reflexes", short: "REF", label: "Reflexos", value: 3, isExtraordinary: false },
      { id: "intellect", short: "INT", label: "Intelecto", value: 2, isExtraordinary: false },
      { id: "presence", short: "PRE", label: "Presença", value: 1, isExtraordinary: false },
      { id: "spirit", short: "ESP", label: "Espírito", value: 4, isExtraordinary: true }
    ]);

    expect(radar.conventionalMax).toBe(RULES.attributeMax);
    expect(radar.scaleMax).toBe(7);
    expect(radar.isExpanded).toBe(true);
    expect(typeof radar.conventionalBoundaryPoints).toBe("string");
    expect(radar.rings.at(-1)?.value).toBe(7);
    expect(radar.rings.length).toBeLessThanOrEqual(6);

    // FIS = 7 toca o anel externo (scaleMax); REF = 3 fica proporcionalmente interno
    expect(radar.axes[0].pointX).toBe(radar.axes[0].spokeX);
    expect(radar.axes[0].pointY).toBe(radar.axes[0].spokeY);
    expect(radar.axes[0].isExtraordinary).toBe(true);
    expect(radar.axes[1].isExtraordinary).toBe(false);
  });

  it("lida defensivamente com todos os Atributos em 0 sem gerar NaN", () => {
    const radar = buildAttributeRadarData({
      physical: 0,
      reflexes: 0,
      intellect: 0,
      presence: 0,
      spirit: 0
    });

    expect(radar.polygonPoints).not.toContain("NaN");
    for (const axis of radar.axes) {
      expect(axis.pointX).toBe(radar.centerX);
      expect(axis.pointY).toBe(radar.centerY);
    }
  });
});
