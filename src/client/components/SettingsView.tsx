import { useState, type FormEvent } from "react";
import {
  Check,
  ChevronRight,
  Cloud,
  Download,
  FileText,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  Printer,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { EntitlementState } from "../../shared/entitlements";
import type { StorageLocation, UserProfile } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { hashPin, isValidPin, saveStoredPinHash } from "../lib/pin";
import { CurrencyInput, DecimalInput } from "./FormattedInputs";
import { IosToggle } from "./IosToggle";
import type { LegalPage } from "./LegalScreen";

interface SettingsViewProps {
  profile: UserProfile;
  isGuest: boolean;
  canSyncCloud: boolean;
  entitlement: EntitlementState;
  locations: StorageLocation[];
  hasPin: boolean;
  onPinChanged: (hasPin: boolean) => void;
  onUpdateProfile: (patch: {
    default_jewelry_cut_pct?: number;
    default_jewelry_cut_idr?: number | null;
    default_no_receipt_cut_pct?: number;
    default_no_receipt_cut_idr?: number | null;
    privacy_mode_default?: boolean;
    zakat_enabled?: boolean;
    zakat_exclude_daily_wear?: boolean;
  }) => Promise<void>;
  onAddLocation: (name: string, note: string | null) => Promise<void>;
  onDeleteLocation: (id: string) => Promise<void>;
  onExportJson: () => void;
  onExportCsv: () => void;
  onPrintDossier: () => void;
  onOpenLegal: (page: LegalPage) => void;
  onOpenAuth: () => void;
  onOpenProPaywall: (highlight?: string) => void;
  onDeleteAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsView({
  profile,
  isGuest,
  canSyncCloud,
  entitlement,
  locations,
  hasPin,
  onPinChanged,
  onUpdateProfile,
  onAddLocation,
  onDeleteLocation,
  onExportJson,
  onExportCsv,
  onPrintDossier,
  onOpenLegal,
  onOpenAuth,
  onOpenProPaywall,
  onDeleteAccount,
  onSignOut,
}: SettingsViewProps) {
  const { locale, setLocale, pick } = useI18n();
  const [cutMode, setCutMode] = useState<"pct" | "idr">(() =>
    profile.default_jewelry_cut_idr !== null &&
    profile.default_jewelry_cut_idr !== undefined
      ? "idr"
      : "pct",
  );
  const [cutPct, setCutPct] = useState(Number(profile.default_jewelry_cut_pct));
  const [cutIdr, setCutIdr] = useState<number | null>(
    profile.default_jewelry_cut_idr === null
      ? null
      : Number(profile.default_jewelry_cut_idr),
  );

  const [noReceiptCutMode, setNoReceiptCutMode] = useState<"pct" | "idr">(() =>
    profile.default_no_receipt_cut_idr !== null &&
    profile.default_no_receipt_cut_idr !== undefined
      ? "idr"
      : "pct",
  );
  const [noReceiptCutPct, setNoReceiptCutPct] = useState(
    Number(profile.default_no_receipt_cut_pct),
  );
  const [noReceiptCutIdr, setNoReceiptCutIdr] = useState<number | null>(
    profile.default_no_receipt_cut_idr === null
      ? null
      : Number(profile.default_no_receipt_cut_idr),
  );

  const [locName, setLocName] = useState("");
  const [locNote, setLocNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedCuts, setSavedCuts] = useState(false);

  const [pinInput, setPinInput] = useState("");
  const [pinMessage, setPinMessage] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function handleSaveCuts(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSavedCuts(false);
    setActionError(null);
    try {
      await onUpdateProfile({
        default_jewelry_cut_pct: cutPct,
        default_jewelry_cut_idr: cutMode === "idr" ? cutIdr : null,
        default_no_receipt_cut_pct: noReceiptCutPct,
        default_no_receipt_cut_idr:
          noReceiptCutMode === "idr" ? noReceiptCutIdr : null,
      });
      setSavedCuts(true);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : pick(
              "Gagal menyimpan default potongan.",
              "Failed to save default haircuts.",
            ),
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAddLoc(event: FormEvent) {
    event.preventDefault();
    if (!locName.trim()) return;
    await onAddLocation(locName, locNote || null);
    setLocName("");
    setLocNote("");
  }

  async function handleSavePin(event: FormEvent) {
    event.preventDefault();
    setPinMessage(null);
    if (!isValidPin(pinInput)) {
      setPinMessage(
        pick(
          "PIN harus 4 sampai 6 digit angka.",
          "PIN must be 4 to 6 digits.",
        ),
      );
      return;
    }
    const hash = await hashPin(pinInput, profile.id);
    saveStoredPinHash(profile.id, hash);
    onPinChanged(true);
    setPinInput("");
    setPinMessage(
      pick(
        "PIN lokal disimpan di perangkat ini.",
        "Local PIN saved on this device.",
      ),
    );
  }

  function handleDisablePin() {
    saveStoredPinHash(profile.id, null);
    onPinChanged(false);
    setPinMessage(pick("PIN lokal dinonaktifkan.", "Local PIN disabled."));
  }

  async function handleDeleteAccountClick() {
    setActionError(null);
    const confirmed = window.confirm(
      isGuest
        ? pick(
            "Hapus seluruh data aset, lampiran foto, dan preferensi lokal di perangkat ini?",
            "Delete all local assets, photos, and preferences from this device?",
          )
        : pick(
            "Hapus akun dan seluruh data aset serta lampiran secara permanen?",
            "Permanently delete your account, all assets, and all attachments?",
          ),
    );
    if (!confirmed) return;
    if (!isGuest) {
      const expected = pick("HAPUS", "DELETE");
      const typed = window.prompt(
        pick(
          "Ketik HAPUS untuk mengonfirmasi penghapusan akun:",
          "Type DELETE to confirm permanent account deletion:",
        ),
      );
      if (typed !== expected && typed !== "HAPUS" && typed !== "DELETE") return;
    }

    setDeleting(true);
    try {
      saveStoredPinHash(profile.id, null);
      await onDeleteAccount();
      if (isGuest) {
        onPinChanged(false);
        setDeleting(false);
      }
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isGuest
            ? pick("Gagal menghapus data lokal.", "Failed to clear local data.")
            : pick("Gagal menghapus akun.", "Failed to delete account."),
      );
      setDeleting(false);
    }
  }

  return (
    <div className="animate-view space-y-5">
      {/* Account / Local-first Guest status */}
      <section>
        <p className="group-label mb-1.5 px-4">
          {isGuest
            ? pick("Penyimpanan & Sinkronisasi", "Storage & Sync")
            : pick("Akun", "Account")}
        </p>
        {isGuest ? (
          <div className="mineral-group space-y-3 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--malachite-bg)] text-[var(--malachite)]">
                <Smartphone className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-[var(--ink)]">
                  {pick("Mode Lokal (Tanpa Akun)", "Local Mode (No Account)")}
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--ink-muted)]">
                  {pick(
                    "Catatan dan foto surat tersimpan hanya di perangkat ini dan tidak pernah dikirim ke server.",
                    "Records and receipt photos stay on this device only and are never sent to our servers.",
                  )}
                </p>
              </div>
            </div>
            {canSyncCloud && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="btn-primary flex w-full items-center justify-center gap-2 text-[14px]"
                >
                  <Cloud className="h-4 w-4 text-[var(--titanium-warm)]" />
                  {pick(
                    "Masuk untuk Cadangan Cloud (Opsional)",
                    "Sign In for Cloud Backup (Optional)",
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProPaywall()}
                  className="btn-tinted flex w-full items-center justify-center gap-2 text-[14px]"
                >
                  <Sparkles className="h-4 w-4" />
                  {pick("Lihat Keuntungan Karatku Pro", "Explore Karatku Pro Benefits")}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="mineral-group overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3">
              <div className="min-w-0 pr-3">
                <p className="truncate text-[15px] font-medium text-[var(--ink)]">
                  {profile.email}
                </p>
                <p className="text-[12px] text-[var(--ink-muted)]">
                  {entitlement.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="ios-press inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--hematite-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--hematite)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                {pick("Keluar", "Sign Out")}
              </button>
            </div>
            {!entitlement.isLifetime && (
              <>
                <div className="ml-4 h-px bg-[var(--sep)]" />
                <button
                  type="button"
                  onClick={() => onOpenProPaywall()}
                  className="ios-row flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                    <span className="text-[14px] font-medium text-[var(--accent)]">
                      {entitlement.isTrial
                        ? pick(
                            "Aktifkan Karatku Pro Permanen (QRIS)",
                            "Upgrade to Lifetime Karatku Pro (QRIS)",
                          )
                        : pick("Upgrade ke Karatku Pro", "Upgrade to Karatku Pro")}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--ink-tertiary)]" />
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {/* Preferences with Language Switcher & native iOS toggles */}
      <section>
        <p className="group-label mb-1.5 px-4">
          {pick("Preferensi", "Preferences")}
        </p>
        <div className="mineral-group overflow-hidden">
          <div className="space-y-2 px-4 py-3">
            <div>
              <p className="text-[15px] text-[var(--ink)]">
                {pick("Bahasa / Language", "Language / Bahasa")}
              </p>
              <p className="text-[12px] text-[var(--ink-muted)]">
                {pick(
                  "Tersimpan langsung di perangkat ini",
                  "Saved immediately on this device",
                )}
              </p>
            </div>
            <div className="segmented-track grid-cols-2">
              <button
                type="button"
                data-active={locale === "id"}
                onClick={() => setLocale("id")}
                className="segmented-item"
              >
                Bahasa Indonesia
              </button>
              <button
                type="button"
                data-active={locale === "en"}
                onClick={() => setLocale("en")}
                className="segmented-item"
              >
                English
              </button>
            </div>
          </div>
          <div className="ml-4 h-px bg-[var(--sep)]" />
          <div className="flex min-h-[54px] items-center justify-between gap-4 px-4 py-2.5">
            <div>
              <p className="text-[15px] text-[var(--ink)]">
                {pick("Mode Privasi Awal", "Default Privacy Mode")}
              </p>
              <p className="text-[12px] text-[var(--ink-muted)]">
                {pick(
                  "Sembunyikan nominal saat membuka aplikasi",
                  "Hide currency amounts on launch",
                )}
              </p>
            </div>
            <IosToggle
              checked={profile.privacy_mode_default}
              ariaLabel={pick(
                "Aktifkan Mode Privasi saat membuka brankas",
                "Enable Privacy Mode when opening the vault",
              )}
              onChange={(checked) =>
                void onUpdateProfile({ privacy_mode_default: checked })
              }
            />
          </div>
          <div className="ml-4 h-px bg-[var(--sep)]" />
          <div className="flex min-h-[54px] items-center justify-between gap-4 px-4 py-2.5">
            <div>
              <p className="text-[15px] text-[var(--ink)]">
                {pick("Fitur Zakat Emas", "Gold Zakat Tracker")}
              </p>
              <p className="text-[12px] text-[var(--ink-muted)]">
                {pick(
                  "Tampilkan kartu zakat, nisab, dan opsi terkait",
                  "Show Zakat card, nisab progress, and options",
                )}
              </p>
            </div>
            <IosToggle
              checked={profile.zakat_enabled}
              ariaLabel={pick(
                "Tampilkan fitur Zakat dan Nisab",
                "Show Zakat and Nisab features",
              )}
              onChange={(checked) =>
                void onUpdateProfile({ zakat_enabled: checked })
              }
            />
          </div>
          {profile.zakat_enabled && (
            <>
              <div className="ml-4 h-px bg-[var(--sep)]" />
              <div className="flex min-h-[54px] items-center justify-between gap-4 px-4 py-2.5">
                <div>
                  <p className="text-[15px] text-[var(--ink)]">
                    {pick(
                      "Kecualikan Perhiasan Harian",
                      "Exclude Daily-Wear Jewelry",
                    )}
                  </p>
                  <p className="text-[12px] text-[var(--ink-muted)]">
                    {pick(
                      "Tidak dihitung ke nisab Zakat Emas",
                      "Excluded from Gold Zakat nisab calculation",
                    )}
                  </p>
                </div>
                <IosToggle
                  checked={profile.zakat_exclude_daily_wear}
                  ariaLabel={pick(
                    "Kecualikan perhiasan harian dari Zakat Emas",
                    "Exclude daily-wear jewelry from Gold Zakat",
                  )}
                  onChange={(checked) =>
                    void onUpdateProfile({ zakat_exclude_daily_wear: checked })
                  }
                />
              </div>
            </>
          )}
        </div>
      </section>

      {/* Default haircuts */}
      <section>
        <p className="group-label mb-1.5 px-4">
          {pick("Potongan Buyback Perhiasan", "Default Jewelry Haircuts")}
        </p>
        <form onSubmit={handleSaveCuts} className="mineral-group space-y-3 p-4">
          <div className="grid grid-cols-2 items-start gap-3">
            <div>
              <label className="group-label mb-1 block px-0.5">
                {pick("Dengan Surat", "With Receipt")} (
                {cutMode === "pct" ? "%" : "Rp"})
              </label>
              {cutMode === "pct" ? (
                <DecimalInput
                  value={cutPct}
                  onChange={(val) => {
                    setCutPct(val ?? 0);
                    setSavedCuts(false);
                  }}
                  placeholder="10"
                />
              ) : (
                <CurrencyInput
                  allowEmpty
                  value={cutIdr}
                  onChange={(val) => {
                    setCutIdr(val);
                    setSavedCuts(false);
                  }}
                  placeholder="50.000"
                />
              )}
              <div className="segmented-track mt-1.5 grid-cols-2">
                <button
                  type="button"
                  data-active={cutMode === "pct"}
                  onClick={() => {
                    setCutMode("pct");
                    setCutIdr(null);
                    setSavedCuts(false);
                  }}
                  className="segmented-item"
                >
                  %
                </button>
                <button
                  type="button"
                  data-active={cutMode === "idr"}
                  onClick={() => {
                    setCutMode("idr");
                    setSavedCuts(false);
                  }}
                  className="segmented-item"
                >
                  Rp
                </button>
              </div>
            </div>

            <div>
              <label className="group-label mb-1 block px-0.5">
                {pick("Tanpa Surat", "No Receipt")} (
                {noReceiptCutMode === "pct" ? "%" : "Rp"})
              </label>
              {noReceiptCutMode === "pct" ? (
                <DecimalInput
                  value={noReceiptCutPct}
                  onChange={(val) => {
                    setNoReceiptCutPct(val ?? 0);
                    setSavedCuts(false);
                  }}
                  placeholder="20"
                />
              ) : (
                <CurrencyInput
                  allowEmpty
                  value={noReceiptCutIdr}
                  onChange={(val) => {
                    setNoReceiptCutIdr(val);
                    setSavedCuts(false);
                  }}
                  placeholder="150.000"
                />
              )}
              <div className="segmented-track mt-1.5 grid-cols-2">
                <button
                  type="button"
                  data-active={noReceiptCutMode === "pct"}
                  onClick={() => {
                    setNoReceiptCutMode("pct");
                    setNoReceiptCutIdr(null);
                    setSavedCuts(false);
                  }}
                  className="segmented-item"
                >
                  %
                </button>
                <button
                  type="button"
                  data-active={noReceiptCutMode === "idr"}
                  onClick={() => {
                    setNoReceiptCutMode("idr");
                    setSavedCuts(false);
                  }}
                  className="segmented-item"
                >
                  Rp
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-secondary flex w-full items-center justify-center gap-1.5 text-[14px]"
          >
            {savedCuts ? (
              <Check className="h-4 w-4 text-[var(--malachite)]" />
            ) : null}
            {saving
              ? pick("Menyimpan...", "Saving...")
              : savedCuts
                ? pick("Tersimpan", "Saved")
                : pick("Simpan Default", "Save Defaults")}
          </button>
        </form>
      </section>

      {/* Storage Locations */}
      <section>
        <p className="group-label mb-1.5 px-4">
          {pick("Label Lokasi Simpan", "Storage Location Labels")}
        </p>
        <div className="mineral-group overflow-hidden">
          <form onSubmit={handleAddLoc} className="space-y-2 p-3.5">
            <input
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              placeholder={pick(
                "Misal: Brankas Utama, SDB BCA",
                "e.g. Home Safe, Bank SDB",
              )}
              className="mineral-input"
            />
            <div className="flex gap-2">
              <input
                value={locNote}
                onChange={(e) => setLocNote(e.target.value)}
                placeholder={pick(
                  "Catatan singkat (opsional)",
                  "Short note (optional)",
                )}
                className="mineral-input min-w-0 flex-1"
              />
              <button
                type="submit"
                className="btn-primary inline-flex shrink-0 items-center gap-1 rounded-[12px] px-3.5 text-[14px]"
              >
                <Plus className="h-4 w-4" />
                {pick("Tambah", "Add")}
              </button>
            </div>
          </form>

          {locations.length > 0 && (
            <ul className="border-t border-[var(--sep)]">
              {locations.map((loc, idx) => (
                <li key={loc.id}>
                  <div className="flex min-h-[48px] items-center justify-between px-4 py-2.5">
                    <div>
                      <p className="text-[15px] font-medium text-[var(--ink)]">
                        {loc.name}
                      </p>
                      {loc.note && (
                        <p className="text-[12px] text-[var(--ink-muted)]">
                          {loc.note}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteLocation(loc.id)}
                      className="ios-press flex h-8 w-8 items-center justify-center rounded-full text-[var(--hematite)] hover:bg-[var(--hematite-bg)]"
                      aria-label={pick(`Hapus ${loc.name}`, `Delete ${loc.name}`)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {idx < locations.length - 1 && (
                    <div className="ml-4 h-px bg-[var(--sep)]" />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-1.5 px-4 text-[12px] text-[var(--ink-muted)]">
          {pick(
            "Hindari menyimpan alamat rumah lengkap demi keamanan Anda.",
            "Avoid storing full home addresses for your safety.",
          )}
        </p>
      </section>

      {/* Local PIN lock */}
      <section>
        <p className="group-label mb-1.5 px-4">
          {pick("Keamanan Perangkat", "Device Security")}
        </p>
        <div className="mineral-group space-y-2.5 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[var(--accent)]" />
              <span className="text-[14px] font-medium text-[var(--ink)]">
                {pick("PIN Lokal", "Local PIN")}{" "}
                {hasPin
                  ? pick("(Aktif)", "(Enabled)")
                  : pick("(Nonaktif)", "(Off)")}
              </span>
            </div>
            {hasPin && (
              <button
                type="button"
                onClick={handleDisablePin}
                className="text-[12px] font-medium text-[var(--hematite)]"
              >
                {pick("Nonaktifkan", "Disable")}
              </button>
            )}
          </div>
          <form onSubmit={handleSavePin} className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(e) =>
                setPinInput(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder={
                hasPin
                  ? pick("PIN baru (4-6 digit)", "New PIN (4-6 digits)")
                  : pick("Buat PIN (4-6 digit)", "Set PIN (4-6 digits)")
              }
              className="mineral-input tnum min-w-0 flex-1"
            />
            <button
              type="submit"
              className="btn-secondary shrink-0 rounded-[12px] px-4 text-[14px]"
            >
              {pick("Simpan", "Save")}
            </button>
          </form>
          {pinMessage && (
            <p className="text-[12px] text-[var(--ink-muted)]">{pinMessage}</p>
          )}
        </div>
      </section>

      {/* Data Export & Account Deletion */}
      <section>
        <p className="group-label mb-1.5 px-4">
          {pick("Data & Privasi", "Data & Privacy")}
        </p>
        <div className="mineral-group space-y-2.5 p-4">
          <button
            type="button"
            onClick={onPrintDossier}
            className="btn-tinted flex w-full items-center justify-center gap-2 text-[14px]"
          >
            <Printer className="h-4 w-4" />
            <span>
              {pick("Dossier PDF Brankas & Waris", "Vault & Estate PDF Dossier")}
            </span>
            {!entitlement.isPro && (
              <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                Pro
              </span>
            )}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onExportCsv}
              className="btn-secondary flex items-center justify-center gap-1.5 text-[14px]"
            >
              <Download className="h-4 w-4" />
              {pick("Ekspor CSV", "Export CSV")}
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="btn-secondary flex items-center justify-center gap-1.5 text-[14px]"
            >
              <Download className="h-4 w-4" />
              {pick("Ekspor JSON", "Export JSON")}
            </button>
          </div>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleDeleteAccountClick()}
            className="ios-press flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--hematite-bg)] text-[14px] font-medium text-[var(--hematite)] disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            {deleting
              ? isGuest
                ? pick("Menghapus data lokal...", "Deleting local data...")
                : pick("Menghapus akun...", "Deleting account...")
              : isGuest
                ? pick("Hapus Semua Data Lokal", "Clear All Local Data")
                : pick("Hapus Akun Permanen", "Delete Account Permanently")}
          </button>
          {actionError && (
            <p className="text-[12px] text-[var(--hematite)]">{actionError}</p>
          )}
        </div>
      </section>

      {/* Help & Legal */}
      <section>
        <p className="group-label mb-1.5 px-4">
          {pick("Bantuan & Legal", "Help & Legal")}
        </p>
        <div className="mineral-group overflow-hidden">
          <a
            href={`mailto:halo@karatku.my.id?subject=${encodeURIComponent(`Karatku Feedback v${__APP_VERSION__}`)}`}
            className="ios-row flex min-h-[50px] items-center justify-between gap-3 px-4 py-2.5"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                <MessageSquare className="h-4 w-4" />
              </span>
              <span className="text-[15px] text-[var(--ink)]">
                {pick("Kirim Masukan & Laporkan Bug", "Send Feedback & Report Bug")}
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-[var(--ink-tertiary)]" />
          </a>
          <div className="ml-14 h-px bg-[var(--sep)]" />
          <button
            type="button"
            onClick={() => onOpenLegal("privacy")}
            className="ios-row flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--well)] text-[var(--ink-secondary)]">
                <Shield className="h-4 w-4" />
              </span>
              <span className="text-[15px] text-[var(--ink)]">
                {pick("Kebijakan Privasi", "Privacy Policy")}
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-[var(--ink-tertiary)]" />
          </button>
          <div className="ml-14 h-px bg-[var(--sep)]" />
          <button
            type="button"
            onClick={() => onOpenLegal("terms")}
            className="ios-row flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--well)] text-[var(--ink-secondary)]">
                <FileText className="h-4 w-4" />
              </span>
              <span className="text-[15px] text-[var(--ink)]">
                {pick("Syarat & Ketentuan", "Terms of Service")}
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-[var(--ink-tertiary)]" />
          </button>
        </div>
      </section>

      {/* Native iOS app version footer */}
      <footer className="pb-2 pt-3 text-center">
        <p className="font-mono-code text-[12px] text-[var(--ink-muted)]">
          Karatku v{__APP_VERSION__}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--ink-tertiary)]">
          {pick(
            "Arsip privat · karatku.my.id",
            "Private vault · karatku.my.id",
          )}
        </p>
      </footer>
    </div>
  );
}
