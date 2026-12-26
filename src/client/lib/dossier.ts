import {
  calculatePureGoldGrams,
  formatGrams,
  formatIdr,
  getWibDateIso,
} from "../../shared/gold";
import {
  estimateAssetBuybackIdr,
  type PortfolioSummary,
  type ValuationSettings,
} from "../../shared/portfolio";
import type { FullAsset, PriceSnapshotRow, StorageLocation } from "./api";
import { BRAND_LABELS, STATUS_LABELS } from "./labels";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface DossierInput {
  ownerLabel: string;
  assets: FullAsset[];
  locations: StorageLocation[];
  snapshots: PriceSnapshotRow[];
  summary: PortfolioSummary;
  settings: ValuationSettings;
  zakatEnabled: boolean;
  generatedDate?: string;
}

export function buildVaultDossierHtml(input: DossierInput): string {
  const dateStr = input.generatedDate ?? getWibDateIso();
  const locById = new Map(input.locations.map((l) => [l.id, l.name]));
  const activeAssets = input.assets.filter(
    (a) => a.status === "owned" || a.status === "pawned",
  );

  const groupedByLoc = new Map<string, FullAsset[]>();
  for (const asset of activeAssets) {
    const locName = asset.storageLocationId
      ? (locById.get(asset.storageLocationId) ?? "Lokasi Lain")
      : "Belum Ditentukan";
    const list = groupedByLoc.get(locName) ?? [];
    list.push(asset);
    groupedByLoc.set(locName, list);
  }

  const locationSections = Array.from(groupedByLoc.entries())
    .map(([locName, items]) => {
      const rows = items
        .map((asset, idx) => {
          const buyback = estimateAssetBuybackIdr(
            asset,
            input.snapshots,
            input.summary.ref24kBuybackIdr,
            input.settings,
          );
          const pureG = calculatePureGoldGrams(
            asset.details.netGoldWeightG,
            asset.details.purityPct,
          );
          const metaParts: string[] = [];
          if (asset.category === "logam_mulia" && asset.details.brand) {
            metaParts.push(BRAND_LABELS[asset.details.brand]);
          }
          if (asset.details.karatLabel) {
            metaParts.push(asset.details.karatLabel);
          } else {
            metaParts.push(`${asset.details.purityPct}%`);
          }
          if (asset.details.serialNumber) {
            metaParts.push(`SN: ${asset.details.serialNumber}`);
          }
          if (asset.details.invoiceNumber) {
            metaParts.push(`Nota: ${asset.details.invoiceNumber}`);
          }
          const receiptLabel = asset.details.hasReceipt
            ? asset.documents.some((d) => d.doc_type === "receipt")
              ? "Ada (terarsip)"
              : "Ada (fisik)"
            : "Tanpa surat";

          return `
            <tr>
              <td class="num">${idx + 1}</td>
              <td>
                <div class="item-name">${escapeHtml(asset.name)}</div>
                <div class="item-meta">${escapeHtml(metaParts.join(" · "))}</div>
                ${asset.notes ? `<div class="item-note">${escapeHtml(asset.notes)}</div>` : ""}
              </td>
              <td>${escapeHtml(STATUS_LABELS[asset.status])}</td>
              <td class="num">${escapeHtml(formatGrams(asset.details.netGoldWeightG))}<div class="item-meta">24K: ${escapeHtml(formatGrams(pureG))}</div></td>
              <td>${escapeHtml(receiptLabel)}<div class="item-meta">${asset.documents.length} lampiran</div></td>
              <td class="num">${escapeHtml(formatIdr(Math.round(buyback)))}</td>
            </tr>
          `;
        })
        .join("");

      return `
        <section class="loc-section">
          <h2>${escapeHtml(locName)} <span class="count">(${items.length} item)</span></h2>
          <table>
            <thead>
              <tr>
                <th style="width:28px">#</th>
                <th>Aset &amp; Identitas</th>
                <th>Status</th>
                <th class="num">Berat</th>
                <th>Surat</th>
                <th class="num">Est. Buyback</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </section>
      `;
    })
    .join("");

  const zakatSection = input.zakatEnabled
    ? `
      <section class="zakat-box">
        <h3>Ringkasan Zakat Emas (Nisab 85 g 24K · Haul 1 Tahun)</h3>
        <div class="grid-3">
          <div>
            <div class="k">Emas Murni Memenuhi Haul</div>
            <div class="v">${escapeHtml(formatGrams(input.summary.zakat.eligiblePureGrams))}</div>
          </div>
          <div>
            <div class="k">Status Nisab</div>
            <div class="v">${input.summary.zakat.meetsNisab ? "Wajib Zakat (2,5%)" : `${Math.min(100, input.summary.zakat.nisabProgressPct).toFixed(1)}% dari 85 g`}</div>
          </div>
          <div>
            <div class="k">Estimasi Zakat</div>
            <div class="v">${escapeHtml(formatIdr(Math.round(input.summary.zakat.zakatDueIdr)))}</div>
          </div>
        </div>
      </section>
    `
    : "";

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Dossier Brankas Karatku — ${escapeHtml(dateStr)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif;
      color: #18181b;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.5;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #1f1b1c;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .brand { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
    .sub { color: #66666f; font-size: 11px; margin-top: 2px; }
    .meta { text-align: right; font-size: 11px; color: #43434a; }
    .summary {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    .card {
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 10px 12px;
      background: #fafafa;
    }
    .k { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #66666f; }
    .v { font-size: 15px; font-weight: 600; margin-top: 3px; font-variant-numeric: tabular-nums; }
    h2 {
      font-size: 13px;
      font-weight: 600;
      margin: 18px 0 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e4e4e7;
    }
    .count { color: #66666f; font-weight: 400; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th, td {
      padding: 7px 6px;
      border-bottom: 1px solid #ececef;
      text-align: left;
      vertical-align: top;
    }
    th {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #66666f;
      background: #f7f7f8;
    }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .item-name { font-weight: 600; color: #18181b; }
    .item-meta { font-size: 10px; color: #66666f; margin-top: 2px; }
    .item-note { font-size: 10px; color: #43434a; font-style: italic; margin-top: 2px; }
    .zakat-box {
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 12px 14px;
      margin-top: 16px;
      background: #fdfbfc;
    }
    .zakat-box h3 { margin: 0 0 8px; font-size: 12px; color: #944b56; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .footer {
      margin-top: 24px;
      padding-top: 10px;
      border-top: 1px solid #e4e4e7;
      font-size: 10px;
      color: #66666f;
      display: flex;
      justify-content: space-between;
    }
    .print-bar {
      margin-bottom: 16px;
      display: flex;
      gap: 8px;
      justify-content: flex-end;
    }
    .print-btn {
      background: #1f1b1c;
      color: #fff;
      border: 0;
      border-radius: 10px;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    @media print {
      body { padding: 0; }
      .print-bar { display: none; }
      .loc-section { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">Cetak / Simpan sebagai PDF</button>
  </div>
  <header class="header">
    <div>
      <div class="brand">Karatku — Dossier Brankas &amp; Waris</div>
      <div class="sub">Dokumen inventaris pribadi logam mulia &amp; perhiasan emas · Rahasia</div>
    </div>
    <div class="meta">
      <div><strong>Pemilik:</strong> ${escapeHtml(input.ownerLabel)}</div>
      <div><strong>Tanggal:</strong> ${escapeHtml(dateStr)} (WIB)</div>
      <div><strong>Acuan 24K:</strong> ${escapeHtml(formatIdr(Math.round(input.summary.ref24kBuybackIdr)))}/g</div>
    </div>
  </header>

  <section class="summary">
    <div class="card">
      <div class="k">Estimasi Buyback</div>
      <div class="v">${escapeHtml(formatIdr(Math.round(input.summary.totalBuybackIdr)))}</div>
    </div>
    <div class="card">
      <div class="k">Total Modal Beli</div>
      <div class="v">${escapeHtml(formatIdr(Math.round(input.summary.totalCostIdr)))}</div>
    </div>
    <div class="card">
      <div class="k">Berat Fisik / 24K</div>
      <div class="v">${escapeHtml(formatGrams(input.summary.totalPhysicalGrams))}</div>
      <div class="item-meta">Setara 24K: ${escapeHtml(formatGrams(input.summary.totalPureGrams))}</div>
    </div>
    <div class="card">
      <div class="k">Jumlah Aset Aktif</div>
      <div class="v">${activeAssets.length} item</div>
      <div class="item-meta">${input.summary.lmCount} LM · ${input.summary.jewelryCount} perhiasan</div>
    </div>
  </section>

  ${locationSections || '<p style="color:#66666f">Belum ada aset aktif yang tercatat.</p>'}
  ${zakatSection}

  <footer class="footer">
    <span>Catatan untuk keluarga / ahli waris: simpan dokumen ini bersama surat &amp; sertifikat asli di tempat aman.</span>
    <span>karatku.my.id</span>
  </footer>
</body>
</html>`;
}

export function openPrintableVaultDossier(input: DossierInput): boolean {
  const html = buildVaultDossierHtml(input);
  const popup = window.open("", "_blank", "noopener,noreferrer");
  if (!popup) return false;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}
