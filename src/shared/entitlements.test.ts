import { describe, expect, it } from "vitest";
import { resolveEntitlement } from "./entitlements";

describe("resolveEntitlement", () => {
  const now = new Date("2026-12-26T12:00:00Z");

  it("returns free local state when subscription is null", () => {
    const res = resolveEntitlement(null, now);
    expect(res.isPro).toBe(false);
    expect(res.isTrial).toBe(false);
    expect(res.plan).toBe("free");
  });

  it("activates pro_lifetime regardless of currentPeriodEnd", () => {
    const res = resolveEntitlement(
      {
        plan: "pro_lifetime",
        status: "active",
        currentPeriodEnd: null,
        provider: "mayar",
      },
      now,
    );
    expect(res.isPro).toBe(true);
    expect(res.isLifetime).toBe(true);
    expect(res.daysRemaining).toBeNull();
  });

  it("resolves active and expired pro_trial", () => {
    const active = resolveEntitlement(
      {
        plan: "pro_trial",
        status: "active",
        currentPeriodEnd: "2027-01-05T12:00:00Z",
        provider: "trial",
      },
      now,
    );
    expect(active.isPro).toBe(true);
    expect(active.isTrial).toBe(true);
    expect(active.daysRemaining).toBe(10);

    const expired = resolveEntitlement(
      {
        plan: "pro_trial",
        status: "active",
        currentPeriodEnd: "2026-12-20T12:00:00Z",
        provider: "trial",
      },
      now,
    );
    expect(expired.isPro).toBe(false);
    expect(expired.status).toBe("expired");
  });

  it("resolves active pro_yearly with remaining days", () => {
    const res = resolveEntitlement(
      {
        plan: "pro_yearly",
        status: "active",
        currentPeriodEnd: "2027-12-26T12:00:00Z",
        provider: "mayar",
      },
      now,
    );
    expect(res.isPro).toBe(true);
    expect(res.isTrial).toBe(false);
    expect(res.daysRemaining).toBe(365);
  });
});
