// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Gold3DAssetLike } from "../../shared/gold3d";
import { I18nProvider } from "../lib/i18n";
import { Gold3DViewer } from "./Gold3DViewer";

afterEach(() => {
  cleanup();
});

const SEALED_BAR: Gold3DAssetLike = {
  id: "bar-1",
  name: "Antam CertiCard 10g",
  category: "logam_mulia",
  status: "owned",
  details: {
    brand: "antam",
    series: null,
    serialNumber: "AT998877",
    productionYear: 2025,
    packagingIntact: true,
    jewelryType: null,
    karatLabel: "24K",
    goldColor: null,
    purityPct: 99.99,
    grossWeightG: 10,
    netGoldWeightG: 10,
  },
};

const ROSE_RING: Gold3DAssetLike = {
  id: "ring-1",
  name: "Cincin Rose Gold",
  category: "perhiasan",
  status: "owned",
  details: {
    brand: null,
    series: null,
    serialNumber: null,
    productionYear: 2024,
    packagingIntact: false,
    jewelryType: "cincin",
    karatLabel: "18K",
    goldColor: "rose",
    purityPct: 75,
    grossWeightG: 3.5,
    netGoldWeightG: 3.5,
  },
};

describe("Gold3DViewer", () => {
  it("renders graceful fallback with CertiCard toggle, light cycle, zoom, reset, and showcase button", async () => {
    const onOpenShowcase = vi.fn();
    render(<Gold3DViewer asset={SEALED_BAR} onOpenShowcase={onOpenShowcase} />);

    expect(screen.getByText("3D")).toBeTruthy();
    expect(screen.getByText("Logam Mulia · 24K · 10 g")).toBeTruthy();
    expect(await screen.findByText("AT998877")).toBeTruthy();

    const certiBtn = screen.getByRole("button", { name: /CertiCard/i });
    expect(certiBtn.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(certiBtn);
    expect(certiBtn.getAttribute("aria-pressed")).toBe("false");

    const lightBtn = screen.getByRole("button", { name: /Studio Obsidian/i });
    fireEvent.click(lightBtn);
    expect(screen.getByRole("button", { name: /Cahaya Champagne/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Cahaya Champagne/i }));
    expect(screen.getByRole("button", { name: /Galeri Terang/i })).toBeTruthy();

    const zoomBtn = screen.getByRole("button", { name: /Perbesar tampilan 3D/i });
    expect(zoomBtn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(zoomBtn);
    expect(screen.getByRole("button", { name: /Perkecil tampilan 3D/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Reset sudut 3D/i }));
    expect(screen.getByRole("button", { name: /Perbesar tampilan 3D/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Buka Galeri Brankas 3D/i }));
    expect(onOpenShowcase).toHaveBeenCalledTimes(1);
  });

  it("hides CertiCard toggle for jewelry and localizes controls in English", async () => {
    render(
      <I18nProvider initialLocale="en">
        <Gold3DViewer asset={ROSE_RING} />
      </I18nProvider>,
    );

    expect(screen.getByText("Ring · 18K · Rose Gold")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /CertiCard/i })).toBeNull();
    expect(await screen.findByText("Drag to rotate 360°")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Obsidian Studio/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Zoom in 3D view/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Reset 3D angle/i })).toBeTruthy();
  });

  it("shows Photo / Default toggle when photoUrl is provided", async () => {
    render(
      <I18nProvider initialLocale="en">
        <Gold3DViewer asset={ROSE_RING} photoUrl="https://example.com/ring.jpg" />
      </I18nProvider>,
    );

    const toggleBtn = screen.getByRole("button", {
      name: /Switch to default 3D model/i,
    });
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Photo")).toBeTruthy();
    expect(await screen.findByAltText("Cincin Rose Gold")).toBeTruthy();

    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("Default")).toBeTruthy();
    expect(screen.queryByAltText("Cincin Rose Gold")).toBeNull();

    // Open interactive Focus & Extract studio modal and apply custom settings
    fireEvent.click(
      screen.getByRole("button", { name: /Focus and extract 3D object from photo/i }),
    );
    expect(
      screen.getByRole("dialog", { name: "Focus & Extract 3D Object" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Gold Frame" }));
    fireEvent.click(screen.getByRole("button", { name: /Apply to 3D/i }));
    expect(
      screen.queryByRole("dialog", { name: "Focus & Extract 3D Object" }),
    ).toBeNull();
    expect(window.localStorage.getItem("karatku:photo3d-prefs:v1")).toContain(
      '"mode":"framed"',
    );
  });
});
