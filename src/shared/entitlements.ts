export type SubscriptionPlan =
  | "free"
  | "pro_trial"
  | "pro_yearly"
  | "pro_lifetime";

export type SubscriptionStatus =
  | "inactive"
  | "active"
  | "expired"
  | "canceled";

export type PaidPlanKey = "pro_yearly" | "pro_lifetime";

export interface SubscriptionRecord {
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  provider: string | null;
}

export interface ProPlanSpec {
  key: PaidPlanKey;
  title: string;
  badge?: string;
  priceIdr: number;
  priceLabel: string;
  periodLabel: string;
  subtitle: string;
  durationDays: number | null;
}

export const PRO_PLANS: Record<PaidPlanKey, ProPlanSpec> = {
  pro_lifetime: {
    key: "pro_lifetime",
    title: "Pro Perintis (Sekali Bayar)",
    badge: "Paling Hemat",
    priceIdr: 299_000,
    priceLabel: "Rp 299.000",
    periodLabel: "sekali bayar selamanya",
    subtitle: "Setara ~0,13 gram emas untuk melindungi brankas selamanya",
    durationDays: null,
  },
  pro_yearly: {
    key: "pro_yearly",
    title: "Pro 1 Tahun",
    priceIdr: 149_000,
    priceLabel: "Rp 149.000",
    periodLabel: "per tahun · tidak otomatis diperpanjang",
    subtitle: "Sekitar Rp 12.400/bulan, bayar ulang hanya jika masih butuh",
    durationDays: 365,
  },
};

export interface EntitlementState {
  isPro: boolean;
  isTrial: boolean;
  isLifetime: boolean;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  daysRemaining: number | null;
  label: string;
}

export function resolveEntitlement(
  subscription: SubscriptionRecord | null | undefined,
  now: Date = new Date(),
): EntitlementState {
  if (!subscription) {
    return {
      isPro: false,
      isTrial: false,
      isLifetime: false,
      plan: "free",
      status: "inactive",
      daysRemaining: null,
      label: "Mode Lokal (Gratis)",
    };
  }

  if (subscription.status !== "active" || subscription.plan === "free") {
    return {
      isPro: false,
      isTrial: false,
      isLifetime: false,
      plan: subscription.plan,
      status: subscription.status,
      daysRemaining: null,
      label: subscription.status === "expired" ? "Pro Berakhir" : "Gratis",
    };
  }

  if (subscription.plan === "pro_lifetime") {
    return {
      isPro: true,
      isTrial: false,
      isLifetime: true,
      plan: "pro_lifetime",
      status: "active",
      daysRemaining: null,
      label: "Karatku Pro · Selamanya",
    };
  }

  const endMs = subscription.currentPeriodEnd
    ? Date.parse(subscription.currentPeriodEnd)
    : Number.NaN;
  if (!Number.isFinite(endMs) || endMs <= now.getTime()) {
    return {
      isPro: false,
      isTrial: false,
      isLifetime: false,
      plan: subscription.plan,
      status: "expired",
      daysRemaining: 0,
      label:
        subscription.plan === "pro_trial"
          ? "Uji Coba Cloud Berakhir"
          : "Pro 1 Tahun Berakhir",
    };
  }

  const daysRemaining = Math.max(
    1,
    Math.ceil((endMs - now.getTime()) / (24 * 60 * 60 * 1000)),
  );
  const isTrial = subscription.plan === "pro_trial";

  return {
    isPro: true,
    isTrial,
    isLifetime: false,
    plan: subscription.plan,
    status: "active",
    daysRemaining,
    label: isTrial
      ? `Uji Coba Cloud (${daysRemaining} hari lagi)`
      : `Karatku Pro (${daysRemaining} hari lagi)`,
  };
}
