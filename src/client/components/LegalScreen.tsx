import { ChevronLeft, Shield, FileText } from "lucide-react";

export type LegalPage = "privacy" | "terms";

interface LegalScreenProps {
  page: LegalPage;
  onBack: () => void;
  onSwitchPage: (next: LegalPage) => void;
}

export function LegalScreen({ page, onBack, onSwitchPage }: LegalScreenProps) {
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
            Kembali
          </button>
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
            {isPrivacy ? "Kebijakan Privasi" : "Syarat & Ketentuan"}
          </span>
          <div className="w-[74px]" aria-hidden="true" />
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
                  ? "Kebijakan Privasi Karatku"
                  : "Syarat & Ketentuan Karatku"}
              </h1>
              <p className="text-[12px] text-[var(--ink-muted)]">
                Berlaku sejak 26 Desember 2026 &middot; karatku.my.id
              </p>
            </div>
          </div>

          {isPrivacy ? (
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
              ? "Baca Syarat & Ketentuan"
              : "Baca Kebijakan Privasi"}
          </button>
        </div>
      </main>
    </div>
  );
}
