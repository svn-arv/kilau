import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ChevronRight,
  Eye,
  EyeOff,
  Gift,
  Home,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  TrendingUp,
  Vault,
  X,
} from "lucide-react";
import {
  resolveEntitlement,
  type PaidPlanKey,
  type SubscriptionPlan,
  type SubscriptionStatus,
} from "../shared/entitlements";
import { formatGrams, formatIdr, getWibDateIso } from "../shared/gold";
import {
  estimateAssetBuybackIdr,
  explainAssetValuation,
  summarizePortfolio,
  type AssetCategory,
  type DisposalType,
  type ValuationSettings,
} from "../shared/portfolio";
import {
  createAsset,
  createPriceAlert,
  createStorageLocation,
  deleteAsset,
  deletePriceAlert,
  deleteStorageLocation,
  fetchAssets,
  fetchLatestPriceSnapshots,
  fetchPriceAlerts,
  fetchProfile,
  fetchStorageLocations,
  fetchSubscription,
  recordDisposal,
  updateAsset,
  updateProfile,
  type AssetFormInput,
  type FullAsset,
  type PriceAlertRow,
  type PriceSnapshotRow,
  type StorageLocation,
  type SubscriptionRow,
  type UserProfile,
} from "./lib/api";
import { openPrintableVaultDossier } from "./lib/dossier";
import {
  buildAssetsCsv,
  buildAssetsJson,
  downloadTextFile,
} from "./lib/export";
import { migrateGuestVaultToCloud } from "./lib/guestMigration";
import {
  BRAND_LABELS,
  PRICE_SOURCE_LABELS,
  STATUS_LABELS,
} from "./lib/labels";
import {
  clearGuestVault,
  createGuestAsset,
  createGuestLocation,
  deleteGuestAsset,
  deleteGuestLocation,
  GUEST_USER_ID,
  hasGuestVaultData,
  loadGuestVault,
  recordGuestDisposal,
  updateGuestAsset,
  updateGuestProfile,
} from "./lib/localVault";
import {
  formatAuthError,
  parseAuthConfirmLocation,
  type AuthConfirmRoute,
} from "./lib/authConfirm";
import {
  decodeGiftCardHash,
  decodeHandoffHash,
  giftCardToAssetFormInput,
  handoffToAssetFormInput,
  type GiftCardPayload,
  type HandoffAssetPayload,
} from "./lib/shareGold";
import { loadStoredPinHash, saveStoredPinHash } from "./lib/pin";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { AssetDetailModal } from "./components/AssetDetailModal";
import { AssetFormModal } from "./components/AssetFormModal";
import { AuthConfirmScreen } from "./components/AuthConfirmScreen";
import { AuthScreen } from "./components/AuthScreen";
import { BrandSeal } from "./components/BrandSeal";
import { GiftCardComposerModal } from "./components/GiftCardComposerModal";
import { GiftCardReceiveScreen } from "./components/GiftCardReceiveScreen";
import { HandoffReceiveScreen } from "./components/HandoffReceiveScreen";
import { LegalScreen, type LegalPage } from "./components/LegalScreen";
import { PinLockScreen } from "./components/PinLockScreen";
import { PricesView } from "./components/PricesView";
import { ProPaywallModal } from "./components/ProPaywallModal";
import { SettingsView } from "./components/SettingsView";

type TabKey = "home" | "vault" | "prices" | "settings";
type StatusFilter = "active" | "disposed" | "all";

const TAB_TITLES: Record<TabKey, string> = {
  home: "Beranda",
  vault: "Brankas",
  prices: "Harga",
  settings: "Setelan",
};

function parseLegalPath(pathname: string): LegalPage | null {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (normalized === "/privacy") return "privacy";
  if (normalized === "/terms") return "terms";
  return null;
}

type ShareRoute =
  | { kind: "kado"; card: GiftCardPayload | null }
  | { kind: "hibah"; payload: HandoffAssetPayload | null };

function parseShareRoute(pathname: string, hash: string): ShareRoute | null {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (normalized === "/kado") {
    return { kind: "kado", card: decodeGiftCardHash(hash) };
  }
  if (normalized === "/hibah") {
    return { kind: "hibah", payload: decodeHandoffHash(hash) };
  }
  return null;
}

const GOOGLE_AUTH_ERRORS: Record<string, string> = {
  google_not_configured:
    "Masuk dengan Google sedang dalam konfigurasi. Silakan gunakan email atau tautan masuk untuk sementara.",
  google_cancelled: "Masuk dengan Google dibatalkan.",
  google_state_invalid:
    "Sesi masuk Google tidak valid atau kedaluwarsa. Silakan coba lagi.",
  google_exchange_failed:
    "Gagal menyelesaikan autentikasi Google. Silakan coba lagi.",
  google_failed: "Gagal masuk dengan Google. Silakan coba lagi.",
};

export function App() {
  const [authConfirmRoute, setAuthConfirmRoute] = useState<AuthConfirmRoute>(
    () =>
      parseAuthConfirmLocation(
        window.location.pathname,
        window.location.search,
        window.location.hash,
      ),
  );
  const [legalPage, setLegalPage] = useState<LegalPage | null>(() =>
    parseLegalPath(window.location.pathname),
  );
  const [shareRoute, setShareRoute] = useState<ShareRoute | null>(() =>
    parseShareRoute(window.location.pathname, window.location.hash),
  );
  const [authBannerError, setAuthBannerError] = useState<string | null>(() => {
    const query = new URLSearchParams(window.location.search);
    const code = query.get("auth_error");
    if (!code) return null;
    window.history.replaceState({}, "", window.location.pathname);
    return GOOGLE_AUTH_ERRORS[code] ?? "Gagal masuk. Silakan coba lagi.";
  });
  const [showAuth, setShowAuth] = useState(() => Boolean(authBannerError));
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallHighlight, setPaywallHighlight] = useState<string | null>(null);
  const [showGiftComposer, setShowGiftComposer] = useState(false);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get("payment") === "success") {
      window.history.replaceState({}, "", window.location.pathname);
      return "Terima kasih! Pembayaran diterima — status Karatku Pro sedang diperbarui.";
    }
    return null;
  });
  const [dismissedGuestNotice, setDismissedGuestNotice] = useState(false);
  const [completingGoogleAuth, setCompletingGoogleAuth] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionRow | null>(null);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlertRow[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [assets, setAssets] = useState<FullAsset[]>([]);
  const [snapshots, setSnapshots] = useState<PriceSnapshotRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<TabKey>("home");
  const [privacyMode, setPrivacyMode] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | AssetCategory>(
    "all",
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");

  const [showForm, setShowForm] = useState(false);
  const [formDefaultCategory, setFormDefaultCategory] =
    useState<AssetCategory>("logam_mulia");
  const [editingAsset, setEditingAsset] = useState<FullAsset | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  const [syncingPrices, setSyncingPrices] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [pinHash, setPinHash] = useState<string | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState(true);

  const openLegalPage = useCallback((page: LegalPage) => {
    const targetPath = page === "privacy" ? "/privacy" : "/terms";
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, "", targetPath);
    }
    setLegalPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const closeLegalPage = useCallback(() => {
    if (window.location.pathname !== "/") {
      window.history.pushState({}, "", "/");
    }
    setLegalPage(null);
  }, []);

  const closeShareRoute = useCallback(() => {
    if (window.location.pathname !== "/" || window.location.hash) {
      window.history.replaceState({}, "", "/");
    }
    setShareRoute(null);
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      setLegalPage(parseLegalPath(window.location.pathname));
      setShareRoute(
        parseShareRoute(window.location.pathname, window.location.hash),
      );
      setAuthConfirmRoute(
        parseAuthConfirmLocation(
          window.location.pathname,
          window.location.search,
          window.location.hash,
        ),
      );
    };
    window.addEventListener("popstate", syncRoute);
    window.addEventListener("hashchange", syncRoute);
    return () => {
      window.removeEventListener("popstate", syncRoute);
      window.removeEventListener("hashchange", syncRoute);
    };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    async function initAuth() {
      if (!supabase) return;

      // Fallback if an older cached PWA Service Worker intercepted /api/auth/google/callback
      if (window.location.pathname === "/api/auth/google/callback") {
        const query = new URLSearchParams(window.location.search);
        const oauthErr = query.get("error");
        const code = query.get("code");
        const state = query.get("state");
        window.history.replaceState({}, "", "/");

        if (oauthErr) {
          const errKey =
            oauthErr === "access_denied" ? "google_cancelled" : "google_failed";
          setAuthBannerError(GOOGLE_AUTH_ERRORS[errKey] ?? "Gagal masuk dengan Google.");
          setAuthReady(true);
          return;
        }

        if (code && state) {
          setCompletingGoogleAuth(true);
          try {
            const res = await fetch("/api/auth/google/callback", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ code, state }),
            });
            const body = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              idToken?: string;
              nonce?: string;
              code?: string;
            };
            if (!active) return;
            if (!res.ok || !body.idToken) {
              setAuthBannerError(
                (body.code && GOOGLE_AUTH_ERRORS[body.code]) ||
                  GOOGLE_AUTH_ERRORS.google_exchange_failed,
              );
            } else {
              const { data, error: idErr } =
                await supabase.auth.signInWithIdToken({
                  provider: "google",
                  token: body.idToken,
                  nonce: body.nonce,
                });
              if (!active) return;
              if (idErr) {
                setAuthBannerError(formatAuthError(idErr.message));
              } else {
                setSession(data.session);
              }
            }
          } catch (err) {
            if (!active) return;
            setAuthBannerError(
              formatAuthError(
                err instanceof Error
                  ? err.message
                  : "Gagal masuk dengan Google.",
              ),
            );
          } finally {
            if (active) {
              setCompletingGoogleAuth(false);
              setAuthReady(true);
            }
          }
          return;
        }
      }

      const hash = window.location.hash;
      if (hash.includes("google_id_token=")) {
        const hashParams = new URLSearchParams(hash.slice(1));
        const idToken = hashParams.get("google_id_token");
        const nonce = hashParams.get("google_nonce") ?? undefined;
        window.history.replaceState({}, "", "/");

        if (idToken) {
          setCompletingGoogleAuth(true);
          try {
            const { data, error: idErr } =
              await supabase.auth.signInWithIdToken({
                provider: "google",
                token: idToken,
                nonce,
              });
            if (!active) return;
            if (idErr) {
              setAuthBannerError(formatAuthError(idErr.message));
            } else {
              setSession(data.session);
            }
          } catch (err) {
            if (!active) return;
            setAuthBannerError(
              formatAuthError(
                err instanceof Error
                  ? err.message
                  : "Gagal masuk dengan Google.",
              ),
            );
          } finally {
            if (active) {
              setCompletingGoogleAuth(false);
              setAuthReady(true);
            }
          }
          return;
        }
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setSession(data.session);
      setAuthReady(true);
    }

    void initAuth();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (next) {
        setShowAuth(false);
        setAuthBannerError(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const loadGuestWorkspace = useCallback(async () => {
    const vault = loadGuestVault();
    setProfile(vault.profile);
    setSubscription(null);
    setPriceAlerts([]);
    setPrivacyMode((prev) => prev || vault.profile.privacy_mode_default);
    setLocations(vault.locations);
    setAssets(vault.assets);
    setError(null);

    if (isSupabaseConfigured) {
      try {
        const nextPrices = await fetchLatestPriceSnapshots();
        setSnapshots(nextPrices);
      } catch {
        // Offline or unreachable — keep any cached snapshots silently
      }
    }
  }, []);

  const loadWorkspace = useCallback(async (userId: string) => {
    setLoadingData(true);
    setError(null);
    try {
      const [
        nextProfile,
        nextLocs,
        nextAssets,
        nextPrices,
        nextSub,
        nextAlerts,
      ] = await Promise.all([
        fetchProfile(userId),
        fetchStorageLocations(),
        fetchAssets(),
        fetchLatestPriceSnapshots(),
        fetchSubscription(userId).catch(() => null),
        fetchPriceAlerts().catch(() => []),
      ]);
      setProfile(nextProfile);
      setSubscription(nextSub);
      setPriceAlerts(nextAlerts);
      setPrivacyMode((prev) => prev || nextProfile.privacy_mode_default);
      setLocations(nextLocs);
      setAssets(nextAssets);
      setSnapshots(nextPrices);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data brankas.",
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;

    if (!session?.user.id) {
      const storedHash = loadStoredPinHash(GUEST_USER_ID);
      setPinHash(storedHash);
      setPinUnlocked(!storedHash);
      void loadGuestWorkspace();
      return;
    }

    const userId = session.user.id;
    const storedHash = loadStoredPinHash(userId);
    setPinHash(storedHash);
    setPinUnlocked(!storedHash);

    let active = true;
    async function syncAndLoadCloud() {
      if (hasGuestVaultData()) {
        setLoadingData(true);
        try {
          const result = await migrateGuestVaultToCloud(userId);
          if (!active) return;
          if (result.migratedAssets > 0 || result.migratedLocations > 0) {
            setMigrationNotice(
              `Berhasil memindahkan ${result.migratedAssets} aset lokal ke akun cloud Anda.`,
            );
          }
          if (result.warnings.length > 0) {
            setError(
              `Sebagian data lokal gagal dipindahkan: ${result.warnings.join("; ")}`,
            );
          }
        } catch (err) {
          if (active) {
            setError(
              err instanceof Error
                ? err.message
                : "Gagal memindahkan data lokal ke cloud.",
            );
          }
        }
      }
      if (active) {
        await loadWorkspace(userId);
      }
    }

    void syncAndLoadCloud();
    return () => {
      active = false;
    };
  }, [authReady, session?.user.id, loadGuestWorkspace, loadWorkspace]);

  const zakatEnabled = profile?.zakat_enabled ?? true;

  const valuationSettings: ValuationSettings = useMemo(
    () => ({
      defaultJewelryCutPct: profile
        ? Number(profile.default_jewelry_cut_pct)
        : 10,
      defaultJewelryCutIdr:
        profile?.default_jewelry_cut_idr !== null &&
        profile?.default_jewelry_cut_idr !== undefined
          ? Number(profile.default_jewelry_cut_idr)
          : null,
      defaultNoReceiptCutPct: profile
        ? Number(profile.default_no_receipt_cut_pct)
        : 20,
      defaultNoReceiptCutIdr:
        profile?.default_no_receipt_cut_idr !== null &&
        profile?.default_no_receipt_cut_idr !== undefined
          ? Number(profile.default_no_receipt_cut_idr)
          : null,
      zakatExcludeDailyWear: profile?.zakat_exclude_daily_wear ?? true,
      manual24kBuybackIdr: profile?.manual_24k_buyback_idr
        ? Number(profile.manual_24k_buyback_idr)
        : null,
    }),
    [profile],
  );

  const summary = useMemo(
    () =>
      summarizePortfolio({
        assets,
        snapshots,
        settings: valuationSettings,
        asOfDate: getWibDateIso(),
      }),
    [assets, snapshots, valuationSettings],
  );

  const missingReceiptCount = useMemo(
    () =>
      assets.filter((asset) => {
        const isActive = asset.status === "owned" || asset.status === "pawned";
        if (!isActive || !asset.details.hasReceipt) return false;
        return !asset.documents.some((doc) => doc.doc_type === "receipt");
      }).length,
    [assets],
  );

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((asset) => {
      const isActive = asset.status === "owned" || asset.status === "pawned";
      if (statusFilter === "active" && !isActive) return false;
      if (statusFilter === "disposed" && isActive) return false;
      if (categoryFilter !== "all" && asset.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        asset.name.toLowerCase().includes(q) ||
        (asset.details.brand ?? "").toLowerCase().includes(q) ||
        (asset.sellerName ?? "").toLowerCase().includes(q) ||
        (asset.details.invoiceNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [assets, search, categoryFilter, statusFilter]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedAssetId) ?? null,
    [assets, selectedAssetId],
  );

  const privacyBlur = privacyMode ? "privacy-blur" : "";

  const activeUserId = session?.user.id ?? GUEST_USER_ID;
  const isGuest = !session;

  const entitlement = useMemo(
    () =>
      resolveEntitlement(
        subscription
          ? {
              plan: subscription.plan as SubscriptionPlan,
              status: subscription.status as SubscriptionStatus,
              currentPeriodEnd: subscription.current_period_end,
              provider: subscription.provider,
            }
          : null,
      ),
    [subscription],
  );

  const openProPaywall = useCallback((highlight?: string) => {
    setPaywallHighlight(highlight ?? null);
    setPaywallOpen(true);
  }, []);

  const refreshActiveWorkspace = useCallback(async () => {
    if (session?.user.id) {
      await loadWorkspace(session.user.id);
    } else {
      await loadGuestWorkspace();
    }
  }, [session?.user.id, loadWorkspace, loadGuestWorkspace]);

  async function handleStartCheckout(plan: PaidPlanKey) {
    if (!session) {
      return { message: "Silakan masuk terlebih dahulu." };
    }
    const response = await fetch("/api/billing/checkout", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ plan }),
    });
    const body = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      checkoutUrl?: string;
      message?: string;
      code?: string;
    };
    return body;
  }

  function handlePrintDossier() {
    if (!entitlement.isPro) {
      openProPaywall("Dossier PDF Brankas & Waris");
      return;
    }
    const opened = openPrintableVaultDossier({
      ownerLabel: profile?.email || "Pemilik Brankas Karatku",
      assets,
      locations,
      snapshots,
      summary,
      settings: valuationSettings,
      zakatEnabled,
    });
    if (!opened) {
      setError(
        "Izinkan pop-up browser untuk membuka Dossier PDF Brankas & Waris.",
      );
    }
  }

  function openNewAsset(category: AssetCategory) {
    setEditingAsset(null);
    setFormDefaultCategory(category);
    setShowForm(true);
  }

  async function handleSaveAsset(input: AssetFormInput) {
    const result = session
      ? editingAsset
        ? await updateAsset(session.user.id, editingAsset.id, input)
        : await createAsset(session.user.id, input)
      : editingAsset
        ? await updateGuestAsset(editingAsset.id, input)
        : await createGuestAsset(input);

    setEditingAsset(null);
    await refreshActiveWorkspace();
    if (result.uploadErrors.length > 0) {
      setError(
        `Aset tersimpan, tetapi sebagian lampiran gagal disimpan: ${result.uploadErrors.join("; ")}`,
      );
    }
  }

  async function handleDeleteAsset(asset: FullAsset) {
    if (session) {
      await deleteAsset(asset);
    } else {
      await deleteGuestAsset(asset);
    }
    await refreshActiveWorkspace();
  }

  async function handleDisposeAsset(
    assetId: string,
    input: {
      disposedAt: string;
      disposalType: DisposalType;
      salePriceIdr: number;
      buyerName: string | null;
      notes: string | null;
    },
  ) {
    if (session) {
      await recordDisposal(assetId, input);
    } else {
      recordGuestDisposal(assetId, input);
    }
    await refreshActiveWorkspace();
  }

  async function handleUpdateProfile(
    patch: Parameters<typeof updateProfile>[1],
  ) {
    if (session) {
      const updated = await updateProfile(session.user.id, patch);
      setProfile(updated);
    } else {
      const updated = updateGuestProfile(patch);
      setProfile(updated);
    }
  }

  async function handleSyncPrices() {
    setSyncingPrices(true);
    setSyncMessage(null);
    try {
      if (!session) {
        if (!isSupabaseConfigured) {
          setSyncMessage("Gunakan acuan manual di bawah saat mode offline.");
          return;
        }
        const refreshed = await fetchLatestPriceSnapshots();
        setSnapshots(refreshed);
        setSyncMessage(
          refreshed.length > 0
            ? `Memuat ${refreshed.length} harga referensi terbaru.`
            : "Belum ada data harga terbaru.",
        );
        return;
      }

      const response = await fetch("/api/prices/sync", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const body = (await response.json()) as {
        ok?: boolean;
        message?: string;
        count?: number;
        sources?: string[];
      };
      if (!response.ok) {
        throw new Error(body.message || "Gagal sinkronisasi harga.");
      }
      setSyncMessage(
        body.message ??
          `Tersinkron ${body.count ?? 0} harga (${(body.sources ?? []).join(", ")}).`,
      );
      const refreshed = await fetchLatestPriceSnapshots();
      setSnapshots(refreshed);
    } catch (err) {
      setSyncMessage(
        err instanceof Error ? err.message : "Gagal sinkronisasi harga.",
      );
    } finally {
      setSyncingPrices(false);
    }
  }

  async function handleDeleteAccount() {
    if (!session) {
      await clearGuestVault();
      saveStoredPinHash(GUEST_USER_ID, null);
      setPinHash(null);
      setPinUnlocked(true);
      await loadGuestWorkspace();
      return;
    }

    const response = await fetch("/api/account", {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });
    const body = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
    };
    if (!response.ok) {
      throw new Error(body.message || "Gagal menghapus akun.");
    }
    await supabase?.auth.signOut();
  }

  function handleExportCsv() {
    const stamp = getWibDateIso();
    downloadTextFile(
      `karatku-aset-${stamp}.csv`,
      buildAssetsCsv(assets, locations),
      "text/csv;charset=utf-8",
    );
  }

  function handleExportJson() {
    const stamp = getWibDateIso();
    downloadTextFile(
      `karatku-aset-${stamp}.json`,
      buildAssetsJson(assets, locations),
      "application/json;charset=utf-8",
    );
  }

  async function handleSaveGiftCard(card: GiftCardPayload) {
    const brandLabel = BRAND_LABELS[card.brand] ?? card.brand;
    const input = giftCardToAssetFormInput(card, brandLabel);
    if (session) {
      await createAsset(session.user.id, input);
    } else {
      await createGuestAsset(input);
    }
    setTab("vault");
    await refreshActiveWorkspace();
  }

  async function handleImportHandoff(payload: HandoffAssetPayload) {
    const input = handoffToAssetFormInput(payload);
    if (session) {
      await createAsset(session.user.id, input);
    } else {
      await createGuestAsset(input);
    }
    setTab("vault");
    await refreshActiveWorkspace();
  }

  if (legalPage) {
    return (
      <LegalScreen
        page={legalPage}
        onBack={closeLegalPage}
        onSwitchPage={openLegalPage}
      />
    );
  }

  if (!authReady || completingGoogleAuth) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 text-[var(--ink-muted)]">
        <BrandSeal size="md" />
        <span className="text-[13px]">
          {completingGoogleAuth
            ? "Menyelesaikan masuk dengan Google..."
            : "Membuka Karatku..."}
        </span>
      </div>
    );
  }

  if (authConfirmRoute.active) {
    const clearConfirmRoute = () => {
      window.history.replaceState({}, "", "/");
      setAuthConfirmRoute({ active: false });
    };
    return (
      <AuthConfirmScreen
        route={authConfirmRoute}
        onComplete={clearConfirmRoute}
        onCancel={clearConfirmRoute}
      />
    );
  }

  if (shareRoute?.kind === "kado") {
    return (
      <GiftCardReceiveScreen
        card={shareRoute.card}
        snapshots={snapshots}
        ref24kBuybackIdr={summary.ref24kBuybackIdr}
        onSaveToVault={handleSaveGiftCard}
        onCreateOwn={() => {
          closeShareRoute();
          setShowGiftComposer(true);
        }}
        onOpenVault={closeShareRoute}
      />
    );
  }

  if (shareRoute?.kind === "hibah") {
    return (
      <HandoffReceiveScreen
        payload={shareRoute.payload}
        snapshots={snapshots}
        ref24kBuybackIdr={summary.ref24kBuybackIdr}
        settings={valuationSettings}
        onImportAsset={handleImportHandoff}
        onOpenVault={closeShareRoute}
      />
    );
  }

  if (showAuth && !session && isSupabaseConfigured) {
    return (
      <AuthScreen
        initialError={authBannerError}
        onOpenLegal={openLegalPage}
        onBack={() => {
          setShowAuth(false);
          setAuthBannerError(null);
        }}
      />
    );
  }

  if (pinHash && !pinUnlocked) {
    return (
      <PinLockScreen
        userId={activeUserId}
        storedHash={pinHash}
        signOutLabel={
          isGuest ? "Lupa PIN? Atur ulang PIN lokal" : "Lupa PIN? Keluar akun"
        }
        onUnlock={() => setPinUnlocked(true)}
        onSignOut={async () => {
          saveStoredPinHash(activeUserId, null);
          setPinHash(null);
          setPinUnlocked(true);
          if (session) {
            await supabase?.auth.signOut();
          }
        }}
      />
    );
  }

  const totalForSplit = summary.lmBuybackIdr + summary.jewelryBuybackIdr;
  const lmSplitPct =
    totalForSplit > 0 ? (summary.lmBuybackIdr / totalForSplit) * 100 : 0;

  return (
    <div className="min-h-[100dvh]">
      {/* Sticky translucent iOS navigation bar */}
      <header className="nav-glass sticky top-0 z-20 border-b border-[var(--sep)] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-md items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <BrandSeal size="sm" />
            <div className="leading-tight">
              <p className="text-[14px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
                Karatku
              </p>
              <p className="tnum text-[11px] text-[var(--ink-muted)]">
                {summary.refPriceSource
                  ? `${PRICE_SOURCE_LABELS[summary.refPriceSource]} ${privacyMode ? "••••••" : formatIdr(summary.ref24kBuybackIdr)}/g`
                  : `v${__APP_VERSION__}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPrivacyMode((prev) => !prev)}
              className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--well)] text-[var(--ink-secondary)]"
              aria-label={
                privacyMode ? "Tampilkan nominal" : "Sembunyikan nominal"
              }
              aria-pressed={privacyMode}
            >
              {privacyMode ? (
                <EyeOff className="h-[17px] w-[17px]" />
              ) : (
                <Eye className="h-[17px] w-[17px]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => openNewAsset("logam_mulia")}
              className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--basalt)] text-[#f5f6f4]"
              aria-label="Tambah aset emas"
            >
              <Plus className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 pb-[calc(env(safe-area-inset-bottom)+6.25rem)] pt-4">
        {/* Native iOS Large Title */}
        <div className="mb-4 flex items-baseline justify-between px-0.5">
          <h1 className="text-[30px] font-semibold leading-none tracking-[-0.03em] text-[var(--ink)]">
            {TAB_TITLES[tab]}
          </h1>
          {tab === "vault" && (
            <span className="tnum text-[13px] text-[var(--ink-muted)]">
              {filteredAssets.length} item
            </span>
          )}
          {tab === "home" && (
            <span className="font-mono-code text-[11px] text-[var(--ink-tertiary)]">
              v{__APP_VERSION__}
            </span>
          )}
        </div>

        {migrationNotice && (
          <div className="animate-view mb-4 flex items-center justify-between gap-2 rounded-2xl bg-[var(--malachite-bg)] px-4 py-3 text-[13px] text-[var(--malachite)]">
            <span>{migrationNotice}</span>
            <button
              type="button"
              onClick={() => setMigrationNotice(null)}
              aria-label="Tutup pemberitahuan"
              className="ios-press shrink-0 rounded-full p-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {error && (
          <p className="mb-4 rounded-2xl bg-[var(--hematite-bg)] px-4 py-3 text-[13px] text-[var(--hematite)]">
            {error}
          </p>
        )}

        {loadingData && !profile ? (
          <div className="space-y-3 py-4">
            <div className="h-44 animate-pulse rounded-[22px] bg-[var(--well)]" />
            <div className="h-28 animate-pulse rounded-[18px] bg-[var(--well)]" />
            <div className="h-24 animate-pulse rounded-[18px] bg-[var(--well)]" />
          </div>
        ) : tab === "home" ? (
          <div className="animate-view space-y-4">
            {isGuest && !dismissedGuestNotice && (
              <div className="mineral-group flex items-center justify-between gap-2.5 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--malachite-bg)] text-[var(--malachite)]">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-[var(--ink)]">
                      Mode Lokal · Tanpa akun
                    </p>
                    <p className="truncate text-[11px] text-[var(--ink-muted)]">
                      Data hanya tersimpan di perangkat ini
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {isSupabaseConfigured && (
                    <button
                      type="button"
                      onClick={() => openProPaywall("Cadangan Cloud & Sinkronisasi")}
                      className="ios-press rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)]"
                    >
                      Cadangkan
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDismissedGuestNotice(true)}
                    aria-label="Sembunyikan info mode lokal"
                    className="ios-press flex h-6 w-6 items-center justify-center rounded-full text-[var(--ink-tertiary)] hover:bg-[var(--well)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
            {/* Brushed Mineral Titanium Hero Card */}
            <section className="titanium-card rounded-[22px] p-5">
              <div className="relative">
                <div className="flex items-center justify-between">
                  <p className="text-[12px] font-medium text-[#a3aaa7]">
                    Estimasi Buyback
                  </p>
                  <span className="tnum text-[12px] text-[#a3aaa7]">
                    {summary.activeCount} aset
                  </span>
                </div>

                <p
                  className={`tnum mt-2 text-[34px] font-semibold leading-none tracking-[-0.035em] text-[#f5f6f4] ${privacyBlur}`}
                >
                  {formatIdr(Math.round(summary.totalBuybackIdr))}
                </p>

                <p
                  className={`tnum mt-2 text-[13px] font-medium ${privacyBlur} ${
                    summary.unrealizedPnlIdr >= 0
                      ? "text-[var(--malachite-dark)]"
                      : "text-[var(--hematite-dark)]"
                  }`}
                >
                  {summary.unrealizedPnlIdr >= 0 ? "+" : ""}
                  {formatIdr(Math.round(summary.unrealizedPnlIdr))} (
                  {summary.unrealizedPnlPct.toFixed(1)}%)
                </p>

                <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/[0.1] pt-3.5">
                  <div>
                    <p className="text-[11px] text-[#98a09d]">Modal</p>
                    <p
                      className={`tnum mt-0.5 truncate text-[13px] font-medium text-[#eceeea] ${privacyBlur}`}
                    >
                      {formatIdr(summary.totalCostIdr)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#98a09d]">Berat Fisik</p>
                    <p className="tnum mt-0.5 text-[13px] font-medium text-[#eceeea]">
                      {formatGrams(summary.totalPhysicalGrams)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#98a09d]">Murni 24K</p>
                    <p className="tnum mt-0.5 text-[13px] font-medium text-[var(--titanium-warm)]">
                      {formatGrams(summary.totalPureGrams)}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {summary.activeCount === 0 ? (
              <section className="mineral-group p-5">
                <h2 className="text-[17px] font-semibold tracking-[-0.015em]">
                  Mulai arsip emas Anda
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  Bandingkan harga jual dan buyback dari Antam, Galeri 24, dan
                  UBS langsung saat menambah barang beserta foto suratnya.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => openNewAsset("logam_mulia")}
                    className="btn-primary px-3 text-[14px]"
                  >
                    Logam Mulia
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewAsset("perhiasan")}
                    className="btn-secondary px-3 text-[14px]"
                  >
                    Perhiasan
                  </button>
                </div>
              </section>
            ) : (
              <>
                {missingReceiptCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab("vault")}
                    className="ios-press mineral-group flex w-full items-center justify-between px-4 py-3.5 text-left"
                  >
                    <div className="flex items-center gap-3">
                      <span className="h-2 w-2 rounded-full bg-[var(--hematite)]" />
                      <div>
                        <p className="text-[14px] font-medium text-[var(--ink)]">
                          {missingReceiptCount} aset belum ada foto surat
                        </p>
                        <p className="text-[12px] text-[var(--ink-muted)]">
                          Ketuk untuk mengunggah kwitansi toko
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[var(--ink-tertiary)]" />
                  </button>
                )}

                <section className="mineral-group p-4">
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
                      Komposisi
                    </h2>
                    <span className="tnum text-[12px] text-[var(--ink-muted)]">
                      {summary.activeCount} aktif
                    </span>
                  </div>
                  <div className="mt-3 flex h-[6px] overflow-hidden rounded-full bg-[var(--well)]">
                    <div
                      className="bg-[var(--slate-mineral)] transition-all duration-300"
                      style={{ width: `${lmSplitPct}%` }}
                    />
                    <div
                      className="bg-[var(--basalt)] transition-all duration-300"
                      style={{
                        width: `${totalForSplit > 0 ? 100 - lmSplitPct : 0}%`,
                      }}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <p className="flex items-center gap-1.5 text-[12px] text-[var(--ink-muted)]">
                        <span className="h-2 w-2 rounded-full bg-[var(--slate-mineral)]" />
                        Logam Mulia ({summary.lmCount})
                      </p>
                      <p
                        className={`tnum mt-0.5 text-[14px] font-medium ${privacyBlur}`}
                      >
                        {formatIdr(Math.round(summary.lmBuybackIdr))}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="flex items-center justify-end gap-1.5 text-[12px] text-[var(--ink-muted)]">
                        Perhiasan ({summary.jewelryCount})
                        <span className="h-2 w-2 rounded-full bg-[var(--basalt)]" />
                      </p>
                      <p
                        className={`tnum mt-0.5 text-[14px] font-medium ${privacyBlur}`}
                      >
                        {formatIdr(Math.round(summary.jewelryBuybackIdr))}
                      </p>
                    </div>
                  </div>
                </section>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowGiftComposer(true)}
              className="ios-press mineral-group flex w-full items-center justify-between px-4 py-3.5 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Gift className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <p className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
                    Kartu Kado / THR Emas
                  </p>
                  <p className="text-[12px] text-[var(--ink-muted)]">
                    Kirim ucapan &amp; catatan nilai emas via WhatsApp
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-tertiary)]" />
            </button>

            {zakatEnabled && (
              <section className="mineral-group p-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
                    Zakat Emas
                  </h2>
                  <span className="text-[12px] font-medium text-[var(--accent)]">
                    {summary.zakat.meetsNisab ? "Wajib Zakat" : "Belum Nisab"}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                  Nisab 85 g murni, haul 1 tahun, tarif 2,5%.
                  {valuationSettings.zakatExcludeDailyWear
                    ? " Pemakaian harian dikecualikan."
                    : " Pemakaian harian dihitung."}
                </p>
                <div className="tnum mt-3 flex items-center justify-between text-[12px]">
                  <span className="text-[var(--ink-secondary)]">
                    {formatGrams(summary.zakat.eligiblePureGrams)} / 85 g
                  </span>
                  <span className="font-medium text-[var(--ink)]">
                    {Math.min(100, summary.zakat.nisabProgressPct).toFixed(0)}%
                  </span>
                </div>
                <div className="mt-1.5 h-[6px] w-full overflow-hidden rounded-full bg-[var(--well)]">
                  <div
                    className="h-full rounded-full bg-[var(--slate-mineral)] transition-all duration-300"
                    style={{
                      width: `${Math.min(100, summary.zakat.nisabProgressPct)}%`,
                    }}
                  />
                </div>
                {summary.zakat.meetsNisab && (
                  <p
                    className={`tnum mt-2.5 text-[13px] font-medium text-[var(--ink)] ${privacyBlur}`}
                  >
                    Estimasi: {formatGrams(summary.zakat.zakatDueGrams)} (
                    {formatIdr(Math.round(summary.zakat.zakatDueIdr))})
                  </p>
                )}
              </section>
            )}

            {summary.realizedPnlIdr !== 0 && (
              <section className="mineral-group flex items-center justify-between px-4 py-3.5">
                <span className="text-[14px] text-[var(--ink-secondary)]">
                  Realisasi Aset Keluar
                </span>
                <span
                  className={`tnum text-[14px] font-semibold ${privacyBlur} ${
                    summary.realizedPnlIdr >= 0
                      ? "text-[var(--malachite)]"
                      : "text-[var(--hematite)]"
                  }`}
                >
                  {summary.realizedPnlIdr >= 0 ? "+" : ""}
                  {formatIdr(Math.round(summary.realizedPnlIdr))}
                </span>
              </section>
            )}
          </div>
        ) : tab === "vault" ? (
          <div className="animate-view space-y-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, merek, atau no. surat"
                className="mineral-input pl-10"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="segmented-track flex-1 grid-cols-3">
                {(
                  [
                    ["all", "Semua"],
                    ["logam_mulia", "LM"],
                    ["perhiasan", "Perhiasan"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    data-active={categoryFilter === value}
                    onClick={() => setCategoryFilter(value)}
                    className="segmented-item"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as StatusFilter)
                }
                className="mineral-select h-[38px] rounded-[11px] bg-[var(--well)] pl-3 pr-8 text-[12px] font-medium text-[var(--ink-secondary)] outline-none"
                aria-label="Filter status"
              >
                <option value="active">Aktif</option>
                <option value="disposed">Keluar</option>
                <option value="all">Semua</option>
              </select>
            </div>

            {filteredAssets.length === 0 ? (
              <div className="mineral-group p-8 text-center">
                <p className="text-[15px] font-medium text-[var(--ink)]">
                  Belum ada aset
                </p>
                <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                  Ketuk tombol + di kanan atas untuk mencatat aset emas baru.
                </p>
              </div>
            ) : (
              <ul className="mineral-group overflow-hidden">
                {filteredAssets.map((asset, index) => {
                  const valueIdr = asset.disposal
                    ? asset.disposal.salePriceIdr
                    : estimateAssetBuybackIdr(
                        asset,
                        snapshots,
                        summary.ref24kBuybackIdr,
                        valuationSettings,
                      );
                  const hasReceiptDoc = asset.documents.some(
                    (doc) => doc.doc_type === "receipt",
                  );
                  const needsReceipt =
                    asset.details.hasReceipt && !hasReceiptDoc;

                  return (
                    <li key={asset.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedAssetId(asset.id)}
                        className="ios-press flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-[var(--surface-subtle)]"
                      >
                        <div className="min-w-0 pr-3">
                          <p className="truncate text-[16px] font-medium tracking-[-0.015em] text-[var(--ink)]">
                            {asset.name}
                          </p>
                          <p className="tnum mt-0.5 text-[13px] text-[var(--ink-muted)]">
                            {asset.category === "logam_mulia" &&
                            asset.details.brand
                              ? BRAND_LABELS[asset.details.brand]
                              : `${asset.details.karatLabel ?? `${asset.details.purityPct}%`}`}
                            {" · "}
                            {formatGrams(asset.details.netGoldWeightG)}
                            {" · "}
                            {STATUS_LABELS[asset.status]}
                          </p>
                          {(hasReceiptDoc || needsReceipt) && (
                            <p
                              className={`mt-1 flex items-center gap-1.5 text-[12px] ${
                                hasReceiptDoc
                                  ? "text-[var(--malachite)]"
                                  : "text-[var(--hematite)]"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  hasReceiptDoc
                                    ? "bg-[var(--malachite)]"
                                    : "bg-[var(--hematite)]"
                                }`}
                              />
                              {hasReceiptDoc
                                ? "Surat tersimpan"
                                : "Surat belum diunggah"}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <div className="text-right">
                            <p
                              className={`tnum text-[15px] font-medium text-[var(--ink)] ${privacyBlur}`}
                            >
                              {formatIdr(Math.round(valueIdr))}
                            </p>
                            <p className="tnum mt-0.5 text-[12px] text-[var(--ink-tertiary)]">
                              {asset.documents.length} arsip
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 text-[var(--ink-tertiary)]" />
                        </div>
                      </button>
                      {index < filteredAssets.length - 1 && (
                        <div className="ml-4 h-px bg-[var(--sep)]" />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : tab === "prices" && profile ? (
          <PricesView
            profile={profile}
            snapshots={snapshots}
            syncing={syncingPrices}
            syncMessage={syncMessage}
            entitlement={entitlement}
            alerts={priceAlerts}
            onSyncPrices={handleSyncPrices}
            onSaveManualPrice={(val) =>
              handleUpdateProfile({ manual_24k_buyback_idr: val })
            }
            onCreateAlert={async (input) => {
              if (!session) {
                openProPaywall("Alert Harga Buyback Harian");
                return;
              }
              await createPriceAlert({ userId: session.user.id, ...input });
              const nextAlerts = await fetchPriceAlerts();
              setPriceAlerts(nextAlerts);
            }}
            onDeleteAlert={async (id) => {
              await deletePriceAlert(id);
              setPriceAlerts((prev) => prev.filter((a) => a.id !== id));
            }}
            onOpenProPaywall={openProPaywall}
          />
        ) : tab === "settings" && profile ? (
          <SettingsView
            profile={profile}
            isGuest={isGuest}
            canSyncCloud={isSupabaseConfigured}
            entitlement={entitlement}
            locations={locations}
            hasPin={Boolean(pinHash)}
            onPinChanged={(enabled) => {
              const nextHash = enabled
                ? loadStoredPinHash(activeUserId)
                : null;
              setPinHash(nextHash);
              setPinUnlocked(true);
            }}
            onUpdateProfile={handleUpdateProfile}
            onAddLocation={async (name, note) => {
              if (session) {
                await createStorageLocation(session.user.id, name, note);
              } else {
                createGuestLocation(name, note);
              }
              await refreshActiveWorkspace();
            }}
            onDeleteLocation={async (id) => {
              if (session) {
                await deleteStorageLocation(id);
              } else {
                deleteGuestLocation(id);
              }
              await refreshActiveWorkspace();
            }}
            onExportJson={handleExportJson}
            onExportCsv={handleExportCsv}
            onPrintDossier={handlePrintDossier}
            onOpenLegal={openLegalPage}
            onOpenAuth={() => setShowAuth(true)}
            onOpenProPaywall={openProPaywall}
            onDeleteAccount={handleDeleteAccount}
            onSignOut={async () => {
              await supabase?.auth.signOut();
            }}
          />
        ) : null}
      </main>

      {/* Native iOS frosted glass tab bar */}
      <nav className="tab-glass fixed bottom-0 left-0 right-0 z-20 pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {(
            [
              ["home", "Beranda", Home],
              ["vault", "Brankas", Vault],
              ["prices", "Harga", TrendingUp],
              ["settings", "Setelan", Settings],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`ios-press flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  active ? "text-[var(--accent)]" : "text-[var(--ink-muted)]"
                }`}
              >
                <Icon
                  className="h-[21px] w-[21px]"
                  strokeWidth={active ? 2.15 : 1.65}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {showForm && (
        <AssetFormModal
          initial={editingAsset}
          defaultCategory={formDefaultCategory}
          locations={locations}
          snapshots={snapshots}
          ref24kBuybackIdr={summary.ref24kBuybackIdr}
          settings={valuationSettings}
          zakatEnabled={zakatEnabled}
          onClose={() => {
            setShowForm(false);
            setEditingAsset(null);
          }}
          onSave={handleSaveAsset}
        />
      )}

      {selectedAsset && (
        <AssetDetailModal
          userId={activeUserId}
          asset={selectedAsset}
          explanation={explainAssetValuation({
            category: selectedAsset.category,
            brand: selectedAsset.details.brand,
            purityPct: selectedAsset.details.purityPct,
            grossWeightG: selectedAsset.details.grossWeightG,
            netGoldWeightG: selectedAsset.details.netGoldWeightG,
            hasReceipt: selectedAsset.details.hasReceipt,
            buybackBasis: selectedAsset.details.buybackBasis,
            purchasePriceIdr: selectedAsset.purchasePriceIdr,
            shopBuybackCutPct: selectedAsset.details.shopBuybackCutPct,
            shopBuybackCutIdr: selectedAsset.details.shopBuybackCutIdr,
            snapshots,
            ref24kBuybackIdr: summary.ref24kBuybackIdr,
            settings: valuationSettings,
          })}
          locations={locations}
          privacyBlur={privacyBlur}
          onClose={() => setSelectedAssetId(null)}
          onEdit={() => {
            setEditingAsset(selectedAsset);
            setSelectedAssetId(null);
            setShowForm(true);
          }}
          onDelete={() => handleDeleteAsset(selectedAsset)}
          onDispose={(input) => handleDisposeAsset(selectedAsset.id, input)}
          onDocumentsChanged={refreshActiveWorkspace}
        />
      )}

      {paywallOpen && (
        <ProPaywallModal
          isGuest={isGuest}
          entitlement={entitlement}
          vaultValueIdr={summary.totalBuybackIdr}
          highlightFeature={paywallHighlight}
          onClose={() => setPaywallOpen(false)}
          onStartTrialSignIn={() => setShowAuth(true)}
          onStartCheckout={handleStartCheckout}
        />
      )}

      {showGiftComposer && (
        <GiftCardComposerModal
          defaultSenderName={
            profile?.email && profile.email.includes("@")
              ? (profile.email.split("@")[0] ?? "")
              : ""
          }
          snapshots={snapshots}
          ref24kBuybackIdr={summary.ref24kBuybackIdr}
          onClose={() => setShowGiftComposer(false)}
        />
      )}
    </div>
  );
}
