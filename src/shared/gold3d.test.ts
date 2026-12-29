import { describe, expect, it } from "vitest";
import {
  buildGold3DSpec,
  getGold3DFinishLabel,
  getGold3DKindLabel,
  type Gold3DAssetLike,
} from "./gold3d";

function makeAsset(overrides: Omit<Partial<Gold3DAssetLike>, "details"> & {
  details?: Partial<Gold3DAssetLike["details"]>;
}): Gold3DAssetLike {
  return {
    id: "asset-001",
    name: "Test Gold",
    category: "logam_mulia",
    status: "owned",
    ...overrides,
    details: {
      brand: "antam",
      series: null,
      serialNumber: "AB123456",
      productionYear: 2025,
      packagingIntact: true,
      jewelryType: null,
      karatLabel: "24K",
      goldColor: null,
      purityPct: 99.99,
      grossWeightG: 10,
      netGoldWeightG: 10,
      ...overrides.details,
    },
  };
}

describe("buildGold3DSpec", () => {
  it("scales bullion bar dimensions progressively from 0.1g wafer to 10g to 100g", () => {
    const wafer = buildGold3DSpec(makeAsset({ details: { brand: "minigold", grossWeightG: 0.1, netGoldWeightG: 0.1 } }));
    const bar10 = buildGold3DSpec(makeAsset({ details: { grossWeightG: 10, netGoldWeightG: 10 } }));
    const bar100 = buildGold3DSpec(makeAsset({ details: { grossWeightG: 100, netGoldWeightG: 100 } }));

    expect(wafer.kind).toBe("bar");
    expect(wafer.barDimensions.width).toBeLessThan(bar10.barDimensions.width);
    expect(bar10.barDimensions.width).toBeLessThan(bar100.barDimensions.width);
    expect(wafer.barDimensions.depth).toBeLessThan(bar10.barDimensions.depth);
    expect(bar10.barDimensions.depth).toBeLessThan(bar100.barDimensions.depth);
    expect(wafer.barDimensions.height).toBeLessThan(bar100.barDimensions.height);
  });

  it("toggles CertiCard sleeve based on packagingIntact and category", () => {
    const sealed = buildGold3DSpec(makeAsset({ details: { packagingIntact: true } }));
    const unsealed = buildGold3DSpec(makeAsset({ details: { packagingIntact: false } }));
    const ring = buildGold3DSpec(
      makeAsset({
        category: "perhiasan",
        details: { jewelryType: "cincin", packagingIntact: true },
      }),
    );

    expect(sealed.hasCertiCard).toBe(true);
    expect(unsealed.hasCertiCard).toBe(false);
    expect(ring.hasCertiCard).toBe(false);
  });

  it("assigns authentic CertiCard palettes for supported brands", () => {
    const antam = buildGold3DSpec(makeAsset({ details: { brand: "antam" } }));
    const ubs = buildGold3DSpec(makeAsset({ details: { brand: "ubs" } }));
    const g24 = buildGold3DSpec(makeAsset({ details: { brand: "galeri24" } }));
    const lotus = buildGold3DSpec(makeAsset({ details: { brand: "lotus_archi" } }));
    const mini = buildGold3DSpec(makeAsset({ details: { brand: "minigold" } }));
    const other = buildGold3DSpec(makeAsset({ details: { brand: null } }));

    expect(antam.brandTitle).toBe("ANTAM");
    expect(ubs.brandTitle).toBe("UBS");
    expect(g24.brandTitle).toBe("GALERI 24");
    expect(lotus.brandTitle).toBe("LOTUS ARCHI");
    expect(mini.brandTitle).toBe("MINIGOLD");
    expect(other.brandTitle).toBe("FINE GOLD");
    expect(antam.cardPrimaryHex).not.toBe(ubs.cardPrimaryHex);
    expect(g24.cardPrimaryHex).not.toBe(lotus.cardPrimaryHex);
  });

  it("maps all 6 jewelry types and fallback to medallion", () => {
    const cases: Array<[Gold3DAssetLike["details"]["jewelryType"], string]> = [
      ["cincin", "ring"],
      ["gelang", "bracelet"],
      ["kalung", "necklace"],
      ["liontin", "pendant"],
      ["anting", "earrings"],
      ["lainnya", "medallion"],
      [null, "medallion"],
    ];

    for (const [jewelryType, expectedKind] of cases) {
      const spec = buildGold3DSpec(
        makeAsset({
          category: "perhiasan",
          details: { jewelryType, purityPct: 75, karatLabel: "18K" },
        }),
      );
      expect(spec.kind).toBe(expectedKind);
      expect(spec.metalness).toBe(0.97);
      expect(spec.roughness).toBe(0.14);
    }
  });

  it("maps all 4 gold finishes and shifts yellow tone by karat purity", () => {
    const y24 = buildGold3DSpec(
      makeAsset({ category: "perhiasan", details: { goldColor: "kuning", purityPct: 99.9 } }),
    );
    const y18 = buildGold3DSpec(
      makeAsset({ category: "perhiasan", details: { goldColor: "kuning", purityPct: 75 } }),
    );
    const y10 = buildGold3DSpec(
      makeAsset({ category: "perhiasan", details: { goldColor: "kuning", purityPct: 41.7 } }),
    );
    const white = buildGold3DSpec(
      makeAsset({ category: "perhiasan", details: { goldColor: "putih", purityPct: 75 } }),
    );
    const rose = buildGold3DSpec(
      makeAsset({ category: "perhiasan", details: { goldColor: "rose", purityPct: 75 } }),
    );
    const twoTone = buildGold3DSpec(
      makeAsset({ category: "perhiasan", details: { goldColor: "kombinasi", purityPct: 75 } }),
    );

    expect(y24.primaryHex).toBe("#f5c759");
    expect(y18.primaryHex).toBe("#ecc66b");
    expect(y10.primaryHex).toBe("#e4c47f");
    expect(white.finish).toBe("white");
    expect(white.primaryHex).toBe("#e5e5e8");
    expect(rose.finish).toBe("rose");
    expect(rose.primaryHex).toBe("#e3a496");
    expect(twoTone.finish).toBe("two_tone");
    expect(twoTone.primaryHex).toBe("#ecc66b");
    expect(twoTone.secondaryHex).toBe("#e5e5e8");
  });

  it("returns localized ID and EN labels", () => {
    expect(getGold3DKindLabel("bar", "id")).toBe("Logam Mulia");
    expect(getGold3DKindLabel("bar", "en")).toBe("Gold Bar");
    expect(getGold3DKindLabel("ring", "id")).toBe("Cincin");
    expect(getGold3DKindLabel("earrings", "en")).toBe("Earrings");
    expect(getGold3DFinishLabel("two_tone", "id")).toBe("Kombinasi");
    expect(getGold3DFinishLabel("two_tone", "en")).toBe("Two-Tone");
  });
});

describe("computeJewelryBoxLayout", () => {
  it("handles empty vault cleanly", async () => {
    const { computeJewelryBoxLayout } = await import("./gold3d");
    const layout = computeJewelryBoxLayout([]);
    expect(layout.slots).toHaveLength(0);
    expect(layout.boxWidth).toBeGreaterThan(0);
    expect(layout.boxDepth).toBeGreaterThan(0);
  });

  it("places 1, 3, 6, and 12 mixed items with zero overlaps and accurate slot types", async () => {
    const { computeJewelryBoxLayout } = await import("./gold3d");
    const makeSpec = (id: string, category: "logam_mulia" | "perhiasan", jewelryType: Gold3DAssetLike["details"]["jewelryType"]) =>
      buildGold3DSpec(
        makeAsset({
          id,
          category,
          details: { jewelryType, grossWeightG: category === "logam_mulia" ? 10 : 4, netGoldWeightG: 4 },
        }),
      );

    for (const count of [1, 3, 6, 12]) {
      const specs = Array.from({ length: count }, (_, idx) => {
        if (idx % 3 === 0) return makeSpec(`bar-${idx}`, "logam_mulia", null);
        if (idx % 3 === 1) return makeSpec(`ring-${idx}`, "perhiasan", "cincin");
        return makeSpec(`pend-${idx}`, "perhiasan", idx % 2 === 0 ? "gelang" : "liontin");
      });
      const layout = computeJewelryBoxLayout(specs);
      expect(layout.slots).toHaveLength(count);
      expect(layout.boxWidth).toBeGreaterThan(layout.trayWidth);
      expect(layout.boxDepth).toBeGreaterThan(layout.trayDepth);

      // Every slot lies inside tray boundaries
      for (const slot of layout.slots) {
        expect(Math.abs(slot.x) + slot.slotWidth / 2).toBeLessThanOrEqual(layout.trayWidth / 2 + 1e-6);
        expect(Math.abs(slot.z) + slot.slotDepth / 2).toBeLessThanOrEqual(layout.trayDepth / 2 + 1e-6);
        expect(slot.fitScale).toBeGreaterThan(0.2);
        if (slot.spec.kind === "bar") expect(slot.slotType).toBe("bar_well");
        else if (slot.spec.kind === "ring") expect(slot.slotType).toBe("ring_roll");
        else expect(slot.slotType).toBe("cushion");
      }

      // No two slots overlap
      for (let i = 0; i < layout.slots.length; i++) {
        for (let j = i + 1; j < layout.slots.length; j++) {
          const a = layout.slots[i];
          const b = layout.slots[j];
          const overlapX = Math.abs(a.x - b.x) < (a.slotWidth + b.slotWidth) / 2 - 1e-5;
          const overlapZ = Math.abs(a.z - b.z) < (a.slotDepth + b.slotDepth) / 2 - 1e-5;
          expect(overlapX && overlapZ).toBe(false);
        }
      }
    }
  });
});

