# Karatku v1 Product Specification

Personal gold vault and valuation PWA for the Indonesian market.

## 1. Overview & Positioning

- Covers two physical asset types: **Logam Mulia (LM) kepingan** (Antam, UBS, Galeri 24, Lotus Archi, MiniGold) and **Perhiasan emas** (cincin, kalung, gelang, anting, liontin).
- Non-custodial record-keeping and valuation software. No gold trading, storage, or money movement, so no OJK or Bappebti licensing is required.
- Primary language: Bahasa Indonesia with IDR formatting (for example `Rp 1.250.000`).
- Platform: web-based mobile-first PWA deployed to Cloudflare first, built as a SPA so it can be wrapped with Capacitor for Play Store and App Store later without rewriting the app. Includes offline read cache for viewing receipts inside a toko emas with weak signal.

## 2. Target Users & Core Pain Points

- Households and retail gold savers holding 10+ physical items across home safes, bank SDBs, or family safekeeping.
- Lost paper surat or kwitansi causes a 15% to 30% resale haircut on jewelry.
- Holdings sit scattered across WhatsApp chats, photo galleries, and spreadsheets.
- Resale math is hard to estimate manually because kadar, stone weight, and ongkos bikin differ per item.
- Zakat Emas calculation requires tracking pure gold equivalent and a 1-year holding period (haul).

## 3. Indonesian Gold Domain Rules

### Logam Mulia (LM) attributes

| Attribute | Allowed values / format | Notes |
| --- | --- | --- |
| `brand` | `antam`, `ubs`, `galeri24`, `lotus_archi`, `minigold`, `other` | Drives buyback price lookup |
| `series` | CertiCard/CertiEye, Retro, Gift Series, Batik, other | Free text or preset list |
| `denomination` | `0.025g` to `100g` (stored in `net_gold_weight_g`) | Matches published kepingan price tables |
| `serial_number` | String, optional | Useful for theft/loss records and verification |
| `production_year` | 4-digit integer, optional | Some buyers price older prints differently |
| `packaging_intact` | Boolean, default `true` | Opened CertiCard packaging lowers buyback |

### Perhiasan Emas purity mapping

| Karat label | Purity (`purity_pct`) |
| --- | --- |
| `24K` | `99.9` |
| `22K` | `91.6` |
| `18K` | `75.0` |
| `17K` | `70.0` |
| `16K` | `66.7` |
| `9K` | `37.5` |
| `8K` | `33.3` |
| Custom | User-entered percentage |

### Jewelry valuation rules

- Store `gross_weight_g` (berat kotor including stones) and `net_gold_weight_g` (berat bersih emas used for resale).
- Store `purchase_price_idr` (harga beli emas) separately from `making_fee_idr` (ongkos bikin, unrecoverable on resale).
- `has_receipt` (surat toko flag) picks the resale haircut percentage:

| `has_receipt` | Haircut source | Default |
| --- | --- | --- |
| `true` | `shop_buyback_cut_pct` on item, or user's `default_jewelry_cut_pct` | `10%` |
| `false` | User's `default_no_receipt_cut_pct` (melt/lebur cut) | `20%` |

### Valuation formulas

- `gold_price_snapshots` stores both `sell_price_idr` (harga jual / replacement value) and `buyback_price_idr` (harga buyback / liquidation value) per brand and denomination.
- **Logam Mulia**: exact `brand` + `denomination` buyback price if available; fallback to `net_gold_weight_g * brand_per_gram_buyback_idr`.
- **Perhiasan**: `net_gold_weight_g * (purity_pct / 100) * ref_24k_buyback_idr * (1 - cut_pct / 100)`.
- Portfolio dashboard defaults to buyback value (realistic cash-out value) and lets users inspect sell price and brand buyback spread.
- Unrealized P&L compares estimated buyback value against total cost (`purchase_price_idr + making_fee_idr`).

### Zakat Emas rules

| Rule | Value / formula |
| --- | --- |
| Pure gold equivalent | `net_gold_weight_g * (purity_pct / 100)` |
| Nisab | `85g` pure gold |
| Haul | Held for at least 1 year (based on `acquired_at`) |
| Zakat rate | `2.5%` |
| Daily-wear jewelry | `is_daily_wear` flag on item; excluded when `zakat_exclude_daily_wear` is `true` (default) |

- Show total pure gold equivalent, nisab progress, and estimated zakat payable when haul is met.
- Exclude daily-wear items by default to match common Indonesian fiqh practice, while letting users include them in settings.

## 4. V1 Scope (MVP) vs Deferred (V2+)

### V1 in scope

- Account auth via Google or email magic link.
- **Mode Privasi** toggle that blurs IDR totals on screen, plus optional local PIN lock.
- Asset CRUD for `logam_mulia` and `perhiasan` with status (`owned`, `pawned`, `sold`, `gifted`).
- Photo vault for item photo, surat/kwitansi, and certificate stored in a private bucket and served via signed URLs.
- Storage location labels as free-form tags (for example "Brankas Utama", "SDB BCA"); UI nudges users not to enter street addresses.
- Disposal (Cairkan) flow recording sale date, actual sale price, buyer/toko, and realized P&L.
- Portfolio dashboard: total estimated buyback value (IDR), total purchase cost, unrealized P&L (Rp and %), total physical grams vs 24K-equivalent grams, and LM vs Perhiasan split.
- Daily IDR gold price sync via Cloudflare Cron Trigger for brand prices (Antam, UBS, Galeri 24), storing both sell and buyback across denominations (`0.5g` to `100g`), with `XAU/IDR` spot fallback and manual override when a brand source is unreachable.
- Zakat Emas summary card.
- Offline read cache (PWA) for viewing saved items and receipt photos with poor signal.

### Deferred to V2+

- OCR scanning of paper receipts or CertiEye QR scanning.
- Family or waris shared access and PDF inheritance dossier.
- Buyback price target alerts.
- Non-gold assets (watches, bags, property, stocks).
- Client-side zero-knowledge encryption for photos and notes.

## 5. Data Model (Postgres / Relational)

| Table | Columns |
| --- | --- |
| `users` | `id`, `email`, `preferred_currency`, `default_jewelry_cut_pct`, `default_no_receipt_cut_pct`, `privacy_mode_default`, `zakat_exclude_daily_wear`, `created_at` |
| `storage_locations` | `id`, `user_id`, `name`, `note`, `created_at` |
| `assets` | `id`, `user_id`, `category`, `name`, `status`, `storage_location_id`, `acquired_at`, `purchase_price_idr`, `making_fee_idr`, `seller_name`, `notes`, `created_at`, `updated_at` |
| `gold_details` | `asset_id`, `brand`, `series`, `serial_number`, `production_year`, `packaging_intact`, `jewelry_type`, `karat_label`, `purity_pct`, `gross_weight_g`, `net_gold_weight_g`, `has_receipt`, `shop_buyback_cut_pct`, `is_daily_wear` |
| `asset_documents` | `id`, `asset_id`, `doc_type`, `storage_path`, `uploaded_at` |
| `asset_disposals` | `id`, `asset_id`, `disposed_at`, `disposal_type`, `sale_price_idr`, `buyer_name`, `notes` |
| `gold_price_snapshots` | `id`, `price_date`, `source`, `denomination_g`, `sell_price_idr`, `buyback_price_idr`, `fetched_at` |

- `assets.category` is `logam_mulia` or `perhiasan`.
- `assets.status` is `owned`, `pawned`, `sold`, or `gifted`.
- `gold_details` shares a 1:1 primary key (`asset_id`) with `assets`.
- `asset_documents.doc_type` distinguishes item photo, receipt/surat, and certificate.
- `asset_disposals` stores exit records for `sold` or `gifted` items so realized P&L stays separate from current holdings.
- All user-owned tables enforce row-level isolation scoped to `user_id` (directly or via `assets.user_id`).

## 6. Monetization & Pricing (IDR)

- **Model (Obsidian-style, zero item caps)**: Core local recording is **100% free and unlimited forever** on-device with no login required, eliminating trust barriers and distinguishing Karatku from item-capped trackers. **Karatku Pro** monetizes cloud protection, family/waris reporting, and automation via non-auto-renewing Indonesian QRIS / Virtual Account passes.

| Feature | Mode Lokal (Gratis Selamanya) | Karatku Pro |
| --- | --- | --- |
| Price | `Rp 0` (tanpa wajib akun) | `Rp 149.000/tahun` (tidak diperpanjang otomatis) · Early-bird Sekali Bayar `Rp 299.000` (14-day free cloud trial on signup) |
| Active items | **Unlimited** (on-device) | **Unlimited** (cloud-synced) |
| Photos & surat | **Unlimited** (local IndexedDB) | **Unlimited** (private cloud vault across devices) |
| Reference prices | Daily Antam, UBS, Galeri 24 & spot | Daily Antam, UBS, Galeri 24 & spot |
| Mode Privasi, PIN & CSV/JSON export | Included (never paywalled) | Included |
| Dossier PDF Brankas & Waris | Preview only (not printable) | Included (interactive preview, heir note & printable PDF) |
| Simulasi Jual ("Jual yang Mana?") | Headline savings preview | Included (optimal item-by-item cash-out plan) |
| Analitik Break-Even, DCA & What-If | Avg. cost / 24K gram | Included (true break-even, spread drag, brand ROI & simulator) |
| Alert Harga Buyback (Email) | Not included | Included (automated daily threshold alerts) |
| Scan Surat Toko (AI OCR) | Planned (Pro) | Planned (Pro) |
| Kartu Kado / THR Emas (`/kado#...`) & Serah Terima Hibah (`/hibah#...`) | Included (100% client-side, non-custodial) | Included |
| Bahasa Indonesia & English (`ID / EN`) | Included | Included |

- Indonesian payment rails: **QRIS, e-wallets, and Virtual Accounts** via **Mayar.id** (or Midtrans Snap) — no credit-card auto-debit required.
- Non-custodial social sharing: Karatku never holds funds or custodial digital gold (avoiding BI PJP / Bappebti / OJK custodial licensing). Both **Kartu Kado / THR Emas** (`/kado#<base64url>`) and **Hibah / Serah Terima Catatan** (`/hibah#<base64url>`) encode payloads strictly in URL hash fragments (never transmitted to servers) and strip private storage locations and private photos.
- **Interactive 3D Vault Objects (`v0.9.0`–`v0.10.0`)**: Free for everyone (lazy-loaded Three.js PBR bundle). When an asset has an uploaded **`item_photo`**, Karatku performs on-device background segmentation & distance-field sculpting (100% in-browser, zero third-party AI GPU uploads) to build a volumetric 3D object with a 1-tap `Foto / Default` toggle; items without a photo seamlessly fall back to procedural gold objects (`bar` with optional CertiCard blister, `ring`, `bracelet`, `necklace`, `pendant`, `earrings`, `medallion`). The `Brankas` → `3D` view opens by default in the **Open 3D Velvet Jewelry Box Showcase (`Kotak Brankas`)** laying all items bare across ring rolls, bullion wells, and velvet cushions with tap-to-inspect and top-down toggle, alongside the **1-by-1 Carousel (`Satu per Satu`)** mode.

## 7. Architecture

Locked Cloudflare-first stack (Option B):
- **Frontend**: Vite + React + TypeScript + Tailwind CSS (PWA, Capacitor-ready for Play Store and App Store later).
- **Hosting, API, and Cron**: Cloudflare Workers (`@cloudflare/vite-plugin`, Hono API, Cron Triggers, Workers Logs and Traces enabled).
- **Data, Auth, and Storage**: Supabase (Auth, Postgres with RLS, private Storage bucket with signed URLs).

## 8. Self-critique

What's the weakest part of this plan?

- **Price feed fragility**: Antam, UBS, and Galeri 24 have no official public API, and scrapers break behind Cloudflare. Building the fallback chain (Indonesian reference, then `XAU/USD * USD/IDR` spot, then manual override) into v1 prevents stale or blank valuations.
- **Free-to-paid conversion risk**: Small holders (2 to 5 items) are unlikely to outgrow Notes or Sheets. Paid conversion depends on reaching households with 10+ items who feel the pain of lost surat, jewelry resale math, and Zakat Emas.
- **Privacy trust barrier**: Users hesitate to upload photos of physical gold and storage notes to a new app. Mitigation is strict row-level isolation, private signed URLs, no street address fields, Mode Privasi, and clear export/delete controls.
- **Store-review risk when wrapping later**: Wrapping a PWA with Capacitor for App Store later requires native polish (haptics, biometric lock, offline state) so Apple does not reject it as a thin web wrapper.
