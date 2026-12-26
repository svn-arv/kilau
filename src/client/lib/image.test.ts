import { describe, expect, it } from "vitest";
import { compressImageIfNeeded, formatBytes, isPdfPath } from "./image";

describe("image helpers", () => {
  it("formats byte sizes cleanly", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(1_572_864)).toBe("1.5 MB");
  });

  it("detects PDF paths case-insensitively", () => {
    expect(isPdfPath("user/asset/receipt.pdf")).toBe(true);
    expect(isPdfPath("user/asset/RECEIPT.PDF")).toBe(true);
    expect(isPdfPath("user/asset/photo.jpg")).toBe(false);
  });

  it("skips compression for PDFs, GIFs, and small images", async () => {
    const pdf = new File([new Uint8Array(500_000)], "nota.pdf", {
      type: "application/pdf",
    });
    expect(await compressImageIfNeeded(pdf)).toBe(pdf);

    const gif = new File([new Uint8Array(500_000)], "anim.gif", {
      type: "image/gif",
    });
    expect(await compressImageIfNeeded(gif)).toBe(gif);

    const smallJpg = new File([new Uint8Array(100_000)], "small.jpg", {
      type: "image/jpeg",
    });
    expect(await compressImageIfNeeded(smallJpg)).toBe(smallJpg);
  });
});
