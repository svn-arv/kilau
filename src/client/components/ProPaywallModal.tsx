import { useEffect, useState } from "react";
import {
  Bell,
  Calculator,
  Check,
  Cloud,
  FileText,
  LineChart,
  Minus,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  getProPlans,
  type EntitlementState,
  type PaidPlanKey,
} from "../../shared/entitlements";
import { formatIdr } from "../../shared/gold";
import { useI18n } from "../lib/i18n";

interface ProPaywallModalProps {
  isGuest: boolean;
  entitlement: EntitlementState;
  vaultValueIdr: number;
  ref24kBuybackIdr?: number;
  activeAssetCount?: number;
  highlightFeature?: string | null;
  onClose: () => void;
  onStartTrialSignIn: () => void;
  onStartCheckout: (plan: PaidPlanKey) => Promise<{
    checkoutUrl?: string;
    message?: string;
    code?: string;
  }>;
}

export function ProPaywallModal({
  isGuest,
  entitlement,
  vaultValueIdr,
  ref24kBuybackIdr = 0,
  activeAssetCount = 0,
  highlightFeature,
  onClose,
  onStartTrialSignIn,
  onStartCheckout,
}: ProPaywallModalProps) {
  const { locale, pick } = useI18n();
  const plans = getProPlans(locale);
  const [selectedPlan, setSelectedPlan] = useState<PaidPlanKey>("pro_lifetime");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{
    text: string;
    mailto?: boolean;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const activeSpec = plans[selectedPlan];
  const yearlyPrice = plans.pro_yearly.priceIdr;
  const goldEquivGrams =
    ref24kBuybackIdr > 0 ? yearlyPrice / ref24kBuybackIdr : null;
  const pctOfVault =
    vaultValueIdr > 0 ? (yearlyPrice / vaultValueIdr) * 100 : null;

  const benefits = [
    {
      icon: Cloud,
      title: pick(
        "Cadangan Cloud & Multi-Perangkat",
        "Cloud Backup & Multi-Device Sync",
      ),
      desc: pick(
        "Catatan & foto surat tetap aman meski HP hilang atau ganti perangkat.",
        "Keep records and receipt photos safe even if you lose or switch phones.",
      ),
    },
    {
      icon: Calculator,
      title: pick(
        "Simulasi Jual (Jual yang Mana?)",
        "Cash-Out Optimizer (What to Sell)",
      ),
      desc: pick(
        "Pilih kombinasi aset terbaik saat butuh dana agar potongan buyback paling kecil.",
        "Pick the optimal gold pieces when cashing out to minimize shop haircut losses.",
      ),
    },
    {
      icon: LineChart,
      title: pick(
        "Analitik Break-Even & What-If",
        "Break-Even & What-If Analytics",
      ),
      desc: pick(
        "Hitung titik impas bersih setelah potongan toko, spread tersembunyi, dan proyeksi harga.",
        "Track net break-even after haircuts, hidden spread drag, and live price scenarios.",
      ),
    },
    {
      icon: FileText,
      title: pick(
        "Dossier PDF Brankas & Waris",
        "Vault & Estate PDF Dossier",
      ),
      desc: pick(
        "Laporan siap cetak per lokasi lengkap dengan catatan keluarga & ringkasan Zakat.",
        "Print-ready inventory by location with optional heir note and Zakat summary.",
      ),
    },
    {
      icon: Bell,
      title: pick(
        "Alert Harga Buyback Harian",
        "Daily Buyback Target Alerts",
      ),
      desc: pick(
        "Notifikasi email saat buyback Antam, UBS, atau Galeri 24 tembus target.",
        "Automated email alerts when Antam, UBS, or Galeri 24 buyback hits your target.",
      ),
    },
  ];

  const comparisonRows = [
    {
      label: pick("Jumlah aset & foto surat", "Asset & receipt limits"),
      free: pick("Tanpa batas", "Unlimited"),
      pro: pick("Tanpa batas", "Unlimited"),
    },
    {
      label: pick("Mode Privasi, PIN, CSV/JSON", "Privacy Mode, PIN, CSV/JSON"),
      free: true,
      pro: true,
    },
    {
      label: pick("Kartu Kado & Serah Terima", "Gift Cards & Handoff Links"),
      free: true,
      pro: true,
    },
    {
      label: pick("Cadangan Cloud & Sinkronisasi", "Cloud Backup & Sync"),
      free: false,
      pro: true,
    },
    {
      label: pick("Simulasi Jual (Optimasi)", "Cash-Out Optimizer"),
      free: false,
      pro: true,
    },
    {
      label: pick("Break-Even & What-If", "Break-Even & What-If"),
      free: false,
      pro: true,
    },
    {
      label: pick("Dossier PDF & Catatan Waris", "Estate PDF & Heir Note"),
      free: false,
      pro: true,
    },
    {
      label: pick("Alert Email Harga Buyback", "Daily Buyback Alerts"),
      free: false,
      pro: true,
    },
  ];

  async function handleCheckoutClick() {
    if (isGuest) {
      onClose();
      onStartTrialSignIn();
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await onStartCheckout(selectedPlan);
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      setNotice({
        text:
          res.message ||
          pick(
            "Pembayaran QRIS otomatis belum aktif. Hubungi kami untuk aktivasi Pro Perintis.",
            "Automated QRIS checkout is not active yet. Email us to activate Founding Pro.",
          ),
        mailto: res.code === "billing_not_configured",
      });
    } catch (err) {
      setNotice({
        text:
          err instanceof Error
            ? err.message
            : pick(
                "Gagal memulai pembayaran. Silakan coba lagi.",
                "Failed to start checkout. Please try again.",
              ),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="animate-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet sheet-scroll flex max-h-[93dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[26px] bg-[var(--ground)] shadow-2xl sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nav-glass shrink-0 border-b border-[var(--sep)] px-4 pb-3 pt-2.5">
          <div className="mx-auto mb-2.5 h-[5px] w-9 rounded-full bg-black/15 sm:hidden" />
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--ink)]">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" />
              Karatku Pro
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={pick("Tutup", "Close")}
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--well)] text-[var(--ink-secondary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4">
          {/* Trust-first header with live gold-gram ROI anchor */}
          <div className="titanium-card rounded-[20px] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--titanium-warm)]">
              {highlightFeature ??
                pick(
                  "Tanpa Batas Item di Mode Lokal",
                  "Unlimited Items in Local Mode",
                )}
            </p>
            <h2 className="mt-1 text-[20px] font-semibold leading-snug tracking-[-0.02em] text-[#f5f6f4]">
              {vaultValueIdr > 0
                ? pick(
                    `Lindungi brankas senilai ${formatIdr(Math.round(vaultValueIdr))} Anda`,
                    `Protect your ${formatIdr(Math.round(vaultValueIdr))} vault`,
                  )
                : pick(
                    "Cadangan cloud, optimasi jual & dossier waris untuk jangka panjang",
                    "Cloud backup, cash-out optimization & estate dossier for peace of mind",
                  )}
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#c9c3c5]">
              {pick(
                "Pencatatan lokal tetap gratis tanpa batas item selamanya. Karatku Pro menambahkan proteksi cloud, optimasi jual, analitik, dan PDF waris.",
                "Local tracking stays free with unlimited items forever. Karatku Pro adds cloud backup, sell optimization, analytics, and estate PDFs.",
              )}
            </p>

            {(goldEquivGrams !== null || pctOfVault !== null) && (
              <div className="mt-3 inline-flex flex-wrap items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-[var(--titanium-warm)]">
                {goldEquivGrams !== null && (
                  <span className="tnum">
                    {pick(
                      `≈ ${goldEquivGrams.toFixed(2).replace(".", ",")} g emas/thn`,
                      `≈ ${goldEquivGrams.toFixed(2)} g gold/yr`,
                    )}
                  </span>
                )}
                {goldEquivGrams !== null && pctOfVault !== null && (
                  <span aria-hidden="true">·</span>
                )}
                {pctOfVault !== null && (
                  <span className="tnum">
                    {pick(
                      `${pctOfVault < 0.1 ? "<0,1" : pctOfVault.toFixed(1).replace(".", ",")}% dari brankas${activeAssetCount > 0 ? ` (${activeAssetCount} aset)` : ""}`,
                      `${pctOfVault < 0.1 ? "<0.1" : pctOfVault.toFixed(1)}% of vault${activeAssetCount > 0 ? ` (${activeAssetCount} items)` : ""}`,
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 5 Concrete Benefits */}
          <div className="mineral-group divide-y divide-[var(--sep)] overflow-hidden">
            {benefits.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3 px-4 py-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-[var(--ink)]">
                    {title}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--ink-muted)]">
                    {desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Free Forever vs Pro Comparison Matrix */}
          <div className="mineral-group overflow-hidden">
            <div className="grid grid-cols-[1fr_68px_68px] items-center border-b border-[var(--sep)] bg-[var(--surface-subtle)] px-4 py-2 text-[11px] font-semibold text-[var(--ink-muted)]">
              <span>{pick("Perbandingan", "Comparison")}</span>
              <span className="text-center">{pick("Gratis", "Free")}</span>
              <span className="text-center text-[var(--accent)]">Pro</span>
            </div>
            <div className="divide-y divide-[var(--sep)] text-[12px]">
              {comparisonRows.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[1fr_68px_68px] items-center px-4 py-2"
                >
                  <span className="pr-2 text-[var(--ink-secondary)]">
                    {row.label}
                  </span>
                  <span className="flex justify-center text-center text-[11px] font-medium text-[var(--ink-muted)]">
                    {typeof row.free === "string" ? (
                      row.free
                    ) : row.free ? (
                      <Check className="h-3.5 w-3.5 text-[var(--malachite)]" />
                    ) : (
                      <Minus className="h-3.5 w-3.5 text-[var(--ink-tertiary)]" />
                    )}
                  </span>
                  <span className="flex justify-center text-center text-[11px] font-semibold text-[var(--ink)]">
                    {typeof row.pro === "string" ? (
                      row.pro
                    ) : (
                      <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2.5} />
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Plan cards */}
          {!entitlement.isLifetime && (
            <div className="space-y-2.5">
              {(["pro_lifetime", "pro_yearly"] as const).map((planKey) => {
                const spec = plans[planKey];
                const active = selectedPlan === planKey;
                return (
                  <button
                    key={planKey}
                    type="button"
                    onClick={() => {
                      setSelectedPlan(planKey);
                      setNotice(null);
                    }}
                    className={`ios-press flex w-full items-start justify-between gap-3 rounded-[18px] border p-4 text-left transition-colors ${
                      active
                        ? "border-[var(--accent)] bg-[var(--surface)] shadow-sm"
                        : "border-[var(--sep)] bg-[var(--surface)]/80"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[15px] font-semibold text-[var(--ink)]">
                          {spec.title}
                        </span>
                        {spec.badge && (
                          <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                            {spec.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[12px] text-[var(--ink-muted)]">
                        {spec.subtitle}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="tnum text-[16px] font-semibold text-[var(--ink)]">
                        {spec.priceLabel}
                      </p>
                      <span
                        className={`mt-1 inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                          active
                            ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                            : "border-[var(--sep-strong)]"
                        }`}
                      >
                        {active && <Check className="h-3 w-3" strokeWidth={3} />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {notice && (
            <div className="animate-view space-y-2 rounded-2xl border border-[var(--sep)] bg-[var(--surface)] p-3.5 text-[13px] text-[var(--ink-secondary)] shadow-xs">
              <p>{notice.text}</p>
              {notice.mailto && (
                <a
                  href={`mailto:halo@karatku.my.id?subject=${encodeURIComponent(`Aktivasi ${activeSpec.title}`)}`}
                  className="inline-block font-semibold text-[var(--accent)] underline underline-offset-2"
                >
                  {pick(
                    "Kirim email ke halo@karatku.my.id",
                    "Email halo@karatku.my.id",
                  )}
                </a>
              )}
            </div>
          )}

          {entitlement.isLifetime ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-[var(--malachite-bg)] px-4 py-3 text-[14px] font-medium text-[var(--malachite)]">
              <ShieldCheck className="h-4 w-4" />
              {pick(
                "Karatku Pro Selamanya sudah aktif di akun Anda.",
                "Karatku Pro Lifetime is active on your account.",
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCheckoutClick()}
                className="btn-primary w-full text-[15px]"
              >
                {submitting
                  ? pick("Menyiapkan pembayaran...", "Preparing checkout...")
                  : isGuest
                    ? pick(
                        "Mulai Uji Coba Cloud 14 Hari Gratis",
                        "Start 14-Day Free Cloud Trial",
                      )
                    : pick(
                        `Aktifkan via QRIS / VA · ${activeSpec.priceLabel}`,
                        `Activate via QRIS / VA · ${activeSpec.priceLabel}`,
                      )}
              </button>
              <p className="text-center text-[11px] text-[var(--ink-muted)]">
                {isGuest
                  ? pick(
                      "Masuk dengan Google atau Email · Data lokal otomatis dipindahkan · Tanpa kartu kredit.",
                      "Sign in with Google or Email · Local vault syncs automatically · No credit card required.",
                    )
                  : pick(
                      "Bayar via QRIS / Virtual Account · Tidak ada potongan bulanan otomatis.",
                      "Pay via QRIS / Virtual Account · Zero automatic recurring charges.",
                    )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
