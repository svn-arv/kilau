import { useEffect, useState } from "react";
import {
  Bell,
  Check,
  Cloud,
  FileText,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  PRO_PLANS,
  type EntitlementState,
  type PaidPlanKey,
} from "../../shared/entitlements";
import { formatIdr } from "../../shared/gold";

interface ProPaywallModalProps {
  isGuest: boolean;
  entitlement: EntitlementState;
  vaultValueIdr: number;
  highlightFeature?: string | null;
  onClose: () => void;
  onStartTrialSignIn: () => void;
  onStartCheckout: (plan: PaidPlanKey) => Promise<{
    checkoutUrl?: string;
    message?: string;
    code?: string;
  }>;
}

const PRO_BENEFITS = [
  {
    icon: Cloud,
    title: "Cadangan Cloud & Multi-Perangkat",
    desc: "Catatan & foto surat tetap aman meski HP hilang atau ganti perangkat.",
  },
  {
    icon: FileText,
    title: "Dossier PDF Brankas & Waris",
    desc: "Laporan rapi per lokasi, nomor seri & surat siap cetak untuk keluarga.",
  },
  {
    icon: Bell,
    title: "Alert Harga Buyback Harian",
    desc: "Notifikasi email saat buyback Antam, UBS, atau Galeri 24 tembus target.",
  },
] as const;

export function ProPaywallModal({
  isGuest,
  entitlement,
  vaultValueIdr,
  highlightFeature,
  onClose,
  onStartTrialSignIn,
  onStartCheckout,
}: ProPaywallModalProps) {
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

  const activeSpec = PRO_PLANS[selectedPlan];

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
          "Pembayaran QRIS otomatis belum aktif. Hubungi kami untuk aktivasi Pro Perintis.",
        mailto: res.code === "billing_not_configured",
      });
    } catch (err) {
      setNotice({
        text:
          err instanceof Error
            ? err.message
            : "Gagal memulai pembayaran. Silakan coba lagi.",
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
              aria-label="Tutup"
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--well)] text-[var(--ink-secondary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4">
          {/* Trust-first header */}
          <div className="titanium-card rounded-[20px] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--titanium-warm)]">
              {highlightFeature ?? "Tanpa Batas Item di Mode Lokal"}
            </p>
            <h2 className="mt-1 text-[20px] font-semibold leading-snug tracking-[-0.02em] text-[#f5f6f4]">
              {vaultValueIdr > 0
                ? `Lindungi brankas senilai ${formatIdr(Math.round(vaultValueIdr))} Anda`
                : "Cadangan cloud & dossier waris untuk ketenangan jangka panjang"}
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#c9c3c5]">
              Pencatatan lokal tetap gratis tanpa batas item selamanya. Karatku
              Pro hadir untuk cadangan cloud anti-hilang, PDF waris, dan alert
              harga.
            </p>
          </div>

          {/* Benefits */}
          <div className="mineral-group divide-y divide-[var(--sep)] overflow-hidden">
            {PRO_BENEFITS.map(({ icon: Icon, title, desc }) => (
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

          {/* Plan cards */}
          {!entitlement.isLifetime && (
            <div className="space-y-2.5">
              {(["pro_lifetime", "pro_yearly"] as const).map((planKey) => {
                const spec = PRO_PLANS[planKey];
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
            <div className="animate-view space-y-2 rounded-2xl bg-[var(--surface)] p-3.5 text-[13px] text-[var(--ink-secondary)] shadow-xs border border-[var(--sep)]">
              <p>{notice.text}</p>
              {notice.mailto && (
                <a
                  href={`mailto:halo@karatku.my.id?subject=${encodeURIComponent(`Aktivasi ${activeSpec.title}`)}`}
                  className="inline-block font-semibold text-[var(--accent)] underline underline-offset-2"
                >
                  Kirim email ke halo@karatku.my.id
                </a>
              )}
            </div>
          )}

          {entitlement.isLifetime ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-[var(--malachite-bg)] px-4 py-3 text-[14px] font-medium text-[var(--malachite)]">
              <ShieldCheck className="h-4 w-4" />
              Karatku Pro Selamanya sudah aktif di akun Anda.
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
                  ? "Menyiapkan pembayaran..."
                  : isGuest
                    ? "Mulai Uji Coba Cloud 14 Hari Gratis"
                    : `Aktifkan via QRIS / VA · ${activeSpec.priceLabel}`}
              </button>
              <p className="text-center text-[11px] text-[var(--ink-muted)]">
                {isGuest
                  ? "Masuk dengan Google atau Email · Data lokal otomatis dipindahkan · Tanpa kartu kredit."
                  : "Bayar via QRIS / Virtual Account · Tidak ada potongan bulanan otomatis."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
