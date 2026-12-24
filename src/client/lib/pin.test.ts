import { describe, expect, it } from "vitest";
import { hashPin, isValidPin, verifyPin } from "./pin";

describe("PIN helpers", () => {
  it("validates 4 to 6 digit numeric PINs", () => {
    expect(isValidPin("1234")).toBe(true);
    expect(isValidPin("123456")).toBe(true);
    expect(isValidPin("123")).toBe(false);
    expect(isValidPin("1234567")).toBe(false);
    expect(isValidPin("12ab")).toBe(false);
  });

  it("hashes and verifies matching PINs without storing plaintext", async () => {
    const hash = await hashPin("4829", "user-1");
    expect(hash).not.toContain("4829");
    expect(await verifyPin("4829", "user-1", hash)).toBe(true);
    expect(await verifyPin("0000", "user-1", hash)).toBe(false);
    expect(await verifyPin("4829", "user-2", hash)).toBe(false);
  });
});
