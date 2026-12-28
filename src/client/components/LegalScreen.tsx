import { ChevronLeft, Shield, FileText } from "lucide-react";
import { LanguageTogglePill, useI18n } from "../lib/i18n";

export type LegalPage = "privacy" | "terms";

interface LegalScreenProps {
  page: LegalPage;
  onBack: () => void;
  onSwitchPage: (next: LegalPage) => void;
}

export function LegalScreen({ page, onBack, onSwitchPage }: LegalScreenProps) {
  const { isEn, pick } = useI18n();
  const isPrivacy = page === "privacy";

  return (
    <div className="min-h-[100dvh] pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
      <header className="nav-glass sticky top-0 z-20 border-b border-[var(--sep)] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-md items-center justify-between px-3">
          <button
            type="button"
            onClick={onBack}
            className="ios-press inline-flex items-center gap-0.5 rounded-xl px-2 py-1.5 text-[15px] font-medium text-[var(--accent)]"
          >
            <ChevronLeft className="h-5 w-5 -ml-1" />
            {pick("Kembali", "Back")}
          </button>
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
            {isPrivacy
              ? pick("Kebijakan Privasi", "Privacy Policy")
              : pick("Syarat & Ketentuan", "Terms of Service")}
          </span>
          <LanguageTogglePill />
        </div>
      </header>

      <main className="animate-view mx-auto max-w-md space-y-5 px-4 pt-5">
        <div className="mineral-group p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              {isPrivacy ? (
                <Shield className="h-5 w-5" />
              ) : (
                <FileText className="h-5 w-5" />
              )}
            </div>
            <div>
              <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                {isPrivacy
                  ? pick("Kebijakan Privasi Karatku", "Karatku Privacy Policy")
                  : pick("Syarat & Ketentuan Karatku", "Karatku Terms of Service")}
              </h1>
              <p className="text-[12px] text-[var(--ink-muted)]">
                {pick(
                  "Berlaku sejak 26 Desember 2026 · karatku.my.id",
                  "Effective December 26, 2026 · karatku.my.id",
                )}
              </p>
            </div>
          </div>

          {isPrivacy ? (
            isEn ? (
              <div className="mt-4 space-y-4 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    1. Local Mode (No Account) &amp; Data Collected
                  </h2>
                  <p>
                    By default, Karatku runs in{" "}
                    <strong>Local Mode (No Account)</strong>: all gold records,
                    storage labels, and photo attachments stay solely inside your
                    browser (localStorage &amp; IndexedDB) and are{" "}
                    <strong>never sent to our servers</strong>. If you
                    optionally sign in (email or Google Sign-In) for cloud
                    backup, Karatku only stores your email address and the vault
                    data you sync.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    2. Security &amp; Data Isolation
                  </h2>
                  <p>
                    All synced data is protected by Row-Level Security so only
                    your account can access it. Photo attachments live in a
                    private bucket accessed via time-limited signed URLs. Your
                    local PIN is hashed on-device and never leaves your browser.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    3. Non-Custodial &amp; No Home Addresses
                  </h2>
                  <p>
                    Karatku is personal record-keeping software (non-custodial).
                    We do not ask for home addresses and recommend short labels
                    (e.g. &ldquo;Home Safe&rdquo; or &ldquo;Bank SDB&rdquo;) for
                    storage locations.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    4. Google Sign-In Data Usage
                  </h2>
                  <p>
                    When signing in with Google, Karatku uses only your email
                    address and basic account identity for authentication. We do
                    not request access to Gmail, Google Drive, or contacts, and
                    we never sell or share data with advertisers.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    5. Export &amp; Permanent Deletion
                  </h2>
                  <p>
                    You can export all vault records to CSV or JSON anytime in{" "}
                    <strong>Settings</strong>, and permanently delete your
                    account, records, and attachments directly inside the app.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    6. Contact
                  </h2>
                  <p>
                    Questions about privacy can be sent to{" "}
                    <a
                      href="mailto:halo@karatku.my.id"
                      className="font-medium text-[var(--accent)] underline underline-offset-2"
                    >
                      halo@karatku.my.id
                    </a>
                    .
                  </p>
                </section>
              </div>
            ) : (
              <div className="mt-4 space-y-4 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    1. Mode Lokal (Tanpa Akun) &amp; Data yang Dikumpulkan
                  </h2>
                  <p>
                    Secara default, Karatku berjalan dalam{" "}
                    <strong>Mode Lokal (Tanpa Akun)</strong>: seluruh catatan
                    emas, lokasi, dan foto lampiran disimpan hanya di browser
                    perangkat Anda (localStorage &amp; IndexedDB) dan{" "}
                    <strong>tidak pernah dikirim ke server kami</strong>. Jika
                    Anda memilih masuk secara opsional (email atau Google
                    Sign-In) untuk cadangan cloud, Karatku hanya menyimpan alamat
                    email serta data brankas yang Anda sinkronkan.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    2. Keamanan &amp; Isolasi Data
                  </h2>
                  <p>
                    Seluruh data dilindungi oleh isolasi tingkat baris (Row-Level
                    Security) sehingga hanya akun Anda yang dapat mengaksesnya.
                    Lampiran foto disimpan pada bucket privat dan diakses melalui
                    tautan bertanda tangan berbatas waktu. PIN lokal disimpan
                    sebagai hash di perangkat Anda dan tidak pernah dikirim ke
                    server.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    3. Tanpa Penyimpanan Fisik &amp; Alamat Rumah
                  </h2>
                  <p>
                    Karatku adalah perangkat lunak pencatatan pribadi
                    (non-custodial). Kami tidak meminta alamat rumah dan
                    menyarankan Anda hanya menggunakan label ringkas (misalnya
                    &ldquo;Brankas Utama&rdquo; atau &ldquo;SDB BCA&rdquo;) untuk
                    lokasi penyimpanan.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    4. Penggunaan Data Google Sign-In
                  </h2>
                  <p>
                    Saat Anda masuk dengan Google, Karatku hanya menggunakan
                    alamat email dan identitas dasar akun Google Anda untuk
                    autentikasi. Kami tidak meminta akses ke Gmail, Google Drive,
                    atau kontak Anda, dan tidak pernah menjual atau membagikan
                    data Anda kepada pihak ketiga untuk iklan.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    5. Hak Ekspor &amp; Penghapusan Permanen
                  </h2>
                  <p>
                    Anda dapat mengekspor seluruh data aset ke format CSV atau
                    JSON kapan saja melalui menu <strong>Setelan</strong>, serta
                    menghapus akun beserta seluruh catatan dan foto lampiran
                    secara permanen langsung dari aplikasi.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                    6. Kontak
                  </h2>
                  <p>
                    Pertanyaan terkait privasi dapat dikirim ke{" "}
                    <a
                      href="mailto:halo@karatku.my.id"
                      className="font-medium text-[var(--accent)] underline underline-offset-2"
                    >
                      halo@karatku.my.id
                    </a>
                    .
                  </p>
                </section>
              </div>
            )
          ) : isEn ? (
            <div className="mt-4 space-y-4 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  1. Nature of Service
                </h2>
                <p>
                  Karatku is a personal gold inventory and valuation-estimate
                  app. Karatku is <strong>not</strong> a financial institution,
                  bullion dealer, custodian, or licensed investment/Sharia advisor.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  2. Price Accuracy &amp; Estimates
                </h2>
                <p>
                  Reference prices (Antam, UBS, Galeri 24, and XAU/IDR spot),
                  buyback estimates, optimization simulations, and Gold Zakat
                  calculations are informational only. Actual transaction prices
                  depend on item condition, receipt completeness, and dealer
                  policies.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  3. Account Responsibility
                </h2>
                <p>
                  You are responsible for safeguarding your email, password,
                  device, and local PIN. Keep physical originals of receipts and
                  certificates secure and export backups periodically.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  4. Availability &amp; Updates
                </h2>
                <p>
                  The service is provided &ldquo;as is&rdquo;. We may update
                  features or these terms over time to improve reliability,
                  security, and clarity.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  5. Contact
                </h2>
                <p>
                  Reach us at{" "}
                  <a
                    href="mailto:halo@karatku.my.id"
                    className="font-medium text-[var(--accent)] underline underline-offset-2"
                  >
                    halo@karatku.my.id
                  </a>{" "}
                  if you need help.
                </p>
              </section>
            </div>
          ) : (
            <div className="mt-4 space-y-4 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  1. Sifat Layanan
                </h2>
                <p>
                  Karatku adalah aplikasi pencatatan dan estimasi valuasi aset
                  emas pribadi. Karatku <strong>bukan</strong> lembaga
                  keuangan, pedagang emas, jasa penitipan (custodian), maupun
                  penasihat investasi atau syariah resmi.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  2. Akurasi Harga &amp; Estimasi
                </h2>
                <p>
                  Harga referensi (Antam, UBS, Galeri 24, maupun spot XAU/IDR),
                  estimasi buyback, serta perhitungan Zakat Emas bersifat
                  informatif. Harga transaksi aktual di toko emas atau butik
                  dapat berbeda tergantung kondisi fisik, kelengkapan surat, dan
                  kebijakan masing-masing pembeli.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  3. Tanggung Jawab Akun
                </h2>
                <p>
                  Anda bertanggung jawab menjaga kerahasiaan akun email,
                  password, perangkat, dan PIN lokal Anda. Simpan salinan fisik
                  surat atau sertifikat asli di tempat aman dan lakukan ekspor
                  cadangan data secara berkala.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  4. Ketersediaan Beta
                </h2>
                <p>
                  Selama masa beta, layanan disediakan secara gratis &ldquo;apa
                  adanya&rdquo;. Kami dapat memperbarui fitur atau syarat ini
                  dari waktu ke waktu demi peningkatan keandalan dan keamanan.
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                  5. Kontak
                </h2>
                <p>
                  Hubungi kami di{" "}
                  <a
                    href="mailto:halo@karatku.my.id"
                    className="font-medium text-[var(--accent)] underline underline-offset-2"
                  >
                    halo@karatku.my.id
                  </a>{" "}
                  jika membutuhkan bantuan.
                </p>
              </section>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-4 text-[13px] font-medium text-[var(--accent)]">
          <button
            type="button"
            onClick={() => onSwitchPage(isPrivacy ? "terms" : "privacy")}
            className="ios-press py-1 underline-offset-2 hover:underline"
          >
            {isPrivacy
              ? pick("Baca Syarat & Ketentuan", "Read Terms of Service")
              : pick("Baca Kebijakan Privasi", "Read Privacy Policy")}
          </button>
        </div>
      </main>
    </div>
  );
}
