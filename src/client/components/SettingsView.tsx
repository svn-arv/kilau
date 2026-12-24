import { useState, type FormEvent } from "react";
import { LogOut, Plus, Trash2 } from "lucide-react";
import type { StorageLocation, UserProfile } from "../lib/api";
import { IosToggle } from "./IosToggle";
import { DecimalInput } from "./FormattedInputs";

interface SettingsViewProps {
  profile: UserProfile;
  locations: StorageLocation[];
  onUpdateProfile: (patch: {
    default_jewelry_cut_pct?: number;
    default_no_receipt_cut_pct?: number;
    privacy_mode_default?: boolean;
    zakat_exclude_daily_wear?: boolean;
  }) => Promise<void>;
  onAddLocation: (name: string, note: string | null) => Promise<void>;
  onDeleteLocation: (id: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsView({
  profile,
  locations,
  onUpdateProfile,
  onAddLocation,
  onDeleteLocation,
  onSignOut,
}: SettingsViewProps) {
  const [cutPct, setCutPct] = useState(Number(profile.default_jewelry_cut_pct));
  const [noReceiptCutPct, setNoReceiptCutPct] = useState(
    Number(profile.default_no_receipt_cut_pct),
  );
  const [locName, setLocName] = useState("");
  const [locNote, setLocNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSaveCuts(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile({
        default_jewelry_cut_pct: cutPct,
        default_no_receipt_cut_pct: noReceiptCutPct,
      });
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

  return (
    <div className="animate-view space-y-5">
      {/* Account */}
      <section>
        <p className="group-label mb-1.5 px-4">Akun</p>
        <div className="mineral-group flex items-center justify-between px-4 py-3">
          <div className="min-w-0 pr-3">
            <p className="truncate text-[15px] font-medium text-[var(--ink)]">
              {profile.email}
            </p>
            <p className="text-[12px] text-[var(--ink-muted)]">Sesi aktif</p>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="ios-press inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--hematite-bg)] px-3 py-1.5 text-[12px] font-medium text-[var(--hematite)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </section>

      {/* Preferences with native iOS toggles */}
      <section>
        <p className="group-label mb-1.5 px-4">Preferensi</p>
        <div className="mineral-group overflow-hidden">
          <div className="flex min-h-[54px] items-center justify-between gap-4 px-4 py-2.5">
            <div>
              <p className="text-[15px] text-[var(--ink)]">Mode Privasi Awal</p>
              <p className="text-[12px] text-[var(--ink-muted)]">
                Sembunyikan nominal saat membuka aplikasi
              </p>
            </div>
            <IosToggle
              checked={profile.privacy_mode_default}
              ariaLabel="Aktifkan Mode Privasi saat membuka brankas"
              onChange={(checked) =>
                void onUpdateProfile({ privacy_mode_default: checked })
              }
            />
          </div>
          <div className="ml-4 h-px bg-[var(--sep)]" />
          <div className="flex min-h-[54px] items-center justify-between gap-4 px-4 py-2.5">
            <div>
              <p className="text-[15px] text-[var(--ink)]">
                Kecualikan Perhiasan Harian
              </p>
              <p className="text-[12px] text-[var(--ink-muted)]">
                Tidak dihitung ke nisab Zakat Emas
              </p>
            </div>
            <IosToggle
              checked={profile.zakat_exclude_daily_wear}
              ariaLabel="Kecualikan perhiasan harian dari Zakat Emas"
              onChange={(checked) =>
                void onUpdateProfile({ zakat_exclude_daily_wear: checked })
              }
            />
          </div>
        </div>
      </section>

      {/* Storage Locations */}
      <section>
        <p className="group-label mb-1.5 px-4">Label Lokasi Simpan</p>
        <div className="mineral-group overflow-hidden">
          <form onSubmit={handleAddLoc} className="space-y-2 p-3.5">
            <input
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              placeholder="Misal: Brankas Utama, SDB BCA"
              className="mineral-input"
            />
            <div className="flex gap-2">
              <input
                value={locNote}
                onChange={(e) => setLocNote(e.target.value)}
                placeholder="Catatan singkat (opsional)"
                className="mineral-input min-w-0 flex-1"
              />
              <button
                type="submit"
                className="btn-primary inline-flex shrink-0 items-center gap-1 rounded-[12px] px-3.5 text-[14px]"
              >
                <Plus className="h-4 w-4" />
                Tambah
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
                      aria-label={`Hapus ${loc.name}`}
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
          Hindari menyimpan alamat rumah lengkap demi keamanan Anda.
        </p>
      </section>

      {/* Default haircuts */}
      <section>
        <p className="group-label mb-1.5 px-4">Potongan Buyback Perhiasan</p>
        <form onSubmit={handleSaveCuts} className="mineral-group space-y-3 p-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="group-label mb-1 block px-0.5">
                Dengan Surat (%)
              </label>
              <DecimalInput
                value={cutPct}
                onChange={(val) => setCutPct(val ?? 0)}
                placeholder="10"
              />
            </div>
            <div>
              <label className="group-label mb-1 block px-0.5">
                Tanpa Surat (%)
              </label>
              <DecimalInput
                value={noReceiptCutPct}
                onChange={(val) => setNoReceiptCutPct(val ?? 0)}
                placeholder="20"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="btn-secondary w-full text-[14px]"
          >
            {saving ? "Menyimpan..." : "Simpan Default"}
          </button>
        </form>
      </section>

      {/* Native iOS app version footer */}
      <footer className="pb-2 pt-3 text-center">
        <p className="font-mono-code text-[12px] text-[var(--ink-muted)]">
          Karatku v{__APP_VERSION__}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--ink-tertiary)]">
          Arsip privat &middot; karatku.my.id
        </p>
      </footer>
    </div>
  );
}
