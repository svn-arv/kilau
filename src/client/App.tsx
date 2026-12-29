import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Box,
  Calculator,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Gift,
  Home,
  LineChart,
  List,
  Lock,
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
  computeVaultHealthScore,
  type VaultHealthAction,
} from "../shared/proInsights";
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
import { LanguageTogglePill, useI18n } from "./lib/i18n";
import {
  getBrandLabels,
  getPriceSourceLabels,
  getStatusLabels,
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
import { DossierPreviewModal } from "./components/DossierPreviewModal";
import { GiftCardComposerModal } from "./components/GiftCardComposerModal";
import { GiftCardReceiveScreen } from "./components/GiftCardReceiveScreen";
import { HandoffReceiveScreen } from "./components/HandoffReceiveScreen";
import { LegalScreen, type LegalPage } from "./components/LegalScreen";
import { LiquidationModal } from "./components/LiquidationModal";
import { PinLockScreen } from "./components/PinLockScreen";
import { PricesView } from "./components/PricesView";
import { ProPaywallModal } from "./components/ProPaywallModal";
import { SettingsView } from "./components/SettingsView";
import { Vault3DShowcase } from "./components/Vault3DShowcase";
import { VaultAnalyticsModal } from "./components/VaultAnalyticsModal";

type TabKey = "home" | "vault" | "prices" | "settings";
type StatusFilter = "active" | "disposed" | "all";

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

const GOOGLE_AUTH_ERRORS_ID: Record<string, string> = {
  google_not_configured:
    "Masuk dengan Google sedang dalam konfigurasi. Silakan gunakan email atau tautan masuk untuk sementara.",
  google_cancelled: "Masuk dengan Google dibatalkan.",
  google_state_invalid:
    "Sesi masuk Google tidak valid atau kedaluwarsa. Silakan coba lagi.",
  google_exchange_failed:
    "Gagal menyelesaikan autentikasi Google. Silakan coba lagi.",
  google_failed: "Gagal masuk dengan Google. Silakan coba lagi.",
};

const GOOGLE_AUTH_ERRORS_EN: Record<string, string> = {
  google_not_configured:
    "Google Sign-In is still being configured. Please use email or a sign-in link for now.",
  google_cancelled: "Google Sign-In was cancelled.",
  google_state_invalid:
    "Your Google sign-in session is invalid or expired. Please try again.",
  google_exchange_failed:
    "Failed to complete Google authentication. Please try again.",
  google_failed: "Failed to sign in with Google. Please try again.",
};

export function App() {
  const { locale, pick } = useI18n();
  const brandLabels = getBrandLabels(locale);
  const priceSourceLabels = getPriceSourceLabels(locale);
  const statusLabels = getStatusLabels(locale);
  const googleAuthErrors = locale === "en" ? GOOGLE_AUTH_ERRORS_EN : GOOGLE_AUTH_ERRORS_ID;
  const TAB_TITLES: Record<TabKey, string> = {
    home: pick("Beranda", "Home"),
    vault: pick("Brankas", "Vault"),
    prices: pick("Harga", "Prices"),
    settings: pick("Setelan", "Settings"),
  };

  const [authConfirmRoute, setAuthConfirmRoute] = useState<AuthConfirmRoute>(
    () =>
      parseAuthConfirmLocation(
        window.location.pathname,
        window.location.search,
        window.location.hash,
        locale,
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
    return (
      googleAuthErrors[code] ??
      pick("Gagal masuk. Silakan coba lagi.", "Sign-in failed. Please try again.")
    );
  });
  const [showAuth, setShowAuth] = useState(() => Boolean(authBannerError));
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallHighlight, setPaywallHighlight] = useState<string | null>(null);
  const [showGiftComposer, setShowGiftComposer] = useState(false);
  const [showLiquidation, setShowLiquidation] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showDossierPreview, setShowDossierPreview] = useState(false);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get("payment") === "success") {
      window.history.replaceState({}, "", window.location.pathname);
      return pick(
        "Terima kasih! Pembayaran diterima — status Karatku Pro sedang diperbarui.",
        "Thank you! Payment received — your Karatku Pro status is updating.",
      );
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
  const [vaultViewMode, setVaultViewMode] = useState<"list" | "3d">("list");
  const [showcaseFocusId, setShowcaseFocusId] = useState<string | null>(null);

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
          setAuthBannerError(
            googleAuthErrors[errKey] ??
              pick("Gagal masuk dengan Google.", "Failed to sign in with Google."),
          );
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
                (body.code && googleAuthErrors[body.code]) ||
                  googleAuthErrors.google_exchange_failed,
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
        undefined,
        locale,
      ),
    [subscription, locale],
  );

  const assignedLocationCount = useMemo(
    () =>
      assets.filter((asset) => {
        const isActive = asset.status === "owned" || asset.status === "pawned";
        return isActive && Boolean(asset.storageLocationId);
      }).length,
    [assets],
  );

  const vaultHealth = useMemo(
    () =>
      computeVaultHealthScore({
        isGuest,
        isPro: entitlement.isPro,
        activeCount: summary.activeCount,
        missingReceiptCount,
        assignedLocationCount,
        hasPin: Boolean(pinHash),
        privacyModeDefault: profile?.privacy_mode_default ?? false,
      }),
    [
      isGuest,
      entitlement.isPro,
      summary.activeCount,
      missingReceiptCount,
      assignedLocationCount,
      pinHash,
      profile?.privacy_mode_default,
    ],
  );

  const openProPaywall = useCallback((highlight?: string) => {
    setPaywallHighlight(highlight ?? null);
    setPaywallOpen(true);
  }, []);

  const handleHealthAction = useCallback(
    (action: VaultHealthAction) => {
      if (action === "upgrade_cloud") {
        openProPaywall(
          pick("Cadangan Cloud & Multi-Perangkat", "Cloud Backup & Multi-Device Sync"),
        );
      } else if (action === "open_dossier") {
        setShowDossierPreview(true);
      } else if (action === "setup_pin") {
        setTab("settings");
      } else {
        setTab("vault");
      }
    },
    [openProPaywall, pick],
  );

  const refreshActiveWorkspace = useCallback(async () => {
    if (session?.user.id) {
      await loadWorkspace(session.user.id);
    } else {
      await loadGuestWorkspace();
    }
  }, [session?.user.id, loadWorkspace, loadGuestWorkspace]);

  async function handleStartCheckout(plan: PaidPlanKey) {
    if (!session) {
      return {
        message: pick("Silakan masuk terlebih dahulu.", "Please sign in first."),
      };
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

  function handlePrintDossier(familyNote?: string) {
    if (!entitlement.isPro) {
      openProPaywall(
        pick("Dossier PDF Brankas & Waris", "Vault & Estate PDF Dossier"),
      );
      return;
    }
    const opened = openPrintableVaultDossier({
      ownerLabel:
        profile?.email ||
        pick("Pemilik Brankas Karatku", "Karatku Vault Owner"),
      assets,
      locations,
      snapshots,
      summary,
      settings: valuationSettings,
      zakatEnabled,
      locale,
      familyNote,
    });
    if (!opened) {
      setError(
        pick(
          "Izinkan pop-up browser untuk membuka Dossier PDF Brankas & Waris.",
          "Allow browser pop-ups to open the Vault & Estate PDF Dossier.",
        ),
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
    const brandLabel = brandLabels[card.brand] ?? card.brand;
    const input = giftCardToAssetFormInput(card, brandLabel, locale);
    if (session) {
      await createAsset(session.user.id, input);
    } else {
      await createGuestAsset(input);
    }
    setTab("vault");
    await refreshActiveWorkspace();
  }

  async function handleImportHandoff(payload: HandoffAssetPayload) {
    const input = handoffToAssetFormInput(payload, locale);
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
            ? pick(
                "Menyelesaikan masuk dengan Google...",
                "Completing Google Sign-In...",
              )
            : pick("Membuka Karatku...", "Opening Karatku...")}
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
          isGuest
            ? pick("Lupa PIN? Atur ulang PIN lokal", "Forgot PIN? Reset local PIN")
            : pick("Lupa PIN? Keluar akun", "Forgot PIN? Sign out")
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
                  ? `${priceSourceLabels[summary.refPriceSource]} ${privacyMode ? "••••••" : formatIdr(summary.ref24kBuybackIdr)}/g`
                  : `v${__APP_VERSION__}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <LanguageTogglePill />
            <button
              type="button"
              onClick={() => setPrivacyMode((prev) => !prev)}
              className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--well)] text-[var(--ink-secondary)]"
              aria-label={
                privacyMode
                  ? pick("Tampilkan nominal", "Show amounts")
                  : pick("Sembunyikan nominal", "Hide amounts")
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
              aria-label={pick("Tambah aset emas", "Add gold asset")}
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
              {filteredAssets.length} {pick("item", filteredAssets.length === 1 ? "item" : "items")}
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
              aria-label={pick("Tutup pemberitahuan", "Dismiss notice")}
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
                      {pick("Mode Lokal · Tanpa akun", "Local Mode · No account")}
                    </p>
                    <p className="truncate text-[11px] text-[var(--ink-muted)]">
                      {pick(
                        "Data hanya tersimpan di perangkat ini",
                        "Data stays on this device only",
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {isSupabaseConfigured && (
                    <button
                      type="button"
                      onClick={() =>
                        openProPaywall(
                          pick(
                            "Cadangan Cloud & Sinkronisasi",
                            "Cloud Backup & Sync",
                          ),
                        )
                      }
                      className="ios-press rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)]"
                    >
                      {pick("Cadangkan", "Back up")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDismissedGuestNotice(true)}
                    aria-label={pick(
                      "Sembunyikan info mode lokal",
                      "Hide local mode notice",
                    )}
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
                    {pick("Estimasi Buyback", "Estimated Buyback")}
                  </p>
                  <span className="tnum text-[12px] text-[#a3aaa7]">
                    {summary.activeCount}{" "}
                    {pick("aset", summary.activeCount === 1 ? "item" : "items")}
                  </span>
                </div>

                <p
                  className={`tnum mt-2 text-[34px] font-semibold leading-none tracking-[-0.035em] text-[#f5f6f4] ${privacyBlur}`}
                >
                  {formatIdr(Math.round(summary.totalBuybackIdr))}
                </p>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <p
                    className={`tnum text-[13px] font-medium ${privacyBlur} ${
                      summary.unrealizedPnlIdr >= 0
                        ? "text-[var(--malachite-dark)]"
                        : "text-[var(--hematite-dark)]"
                    }`}
                  >
                    {summary.unrealizedPnlIdr >= 0 ? "+" : ""}
                    {formatIdr(Math.round(summary.unrealizedPnlIdr))} (
                    {summary.unrealizedPnlPct.toFixed(1)}%)
                  </p>
                  {summary.activeCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowcaseFocusId(null);
                        setVaultViewMode("3d");
                        setTab("vault");
                      }}
                      className="ios-press inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.1] px-2.5 py-1 text-[11px] font-semibold text-[var(--titanium-warm)] backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--titanium-warm)]"
                    >
                      <Box className="h-3.5 w-3.5" />
                      {pick("3D Brankas", "3D Vault")}
                    </button>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/[0.1] pt-3.5">
                  <div>
                    <p className="text-[11px] text-[#98a09d]">
                      {pick("Modal", "Cost Basis")}
                    </p>
                    <p
                      className={`tnum mt-0.5 truncate text-[13px] font-medium text-[#eceeea] ${privacyBlur}`}
                    >
                      {formatIdr(summary.totalCostIdr)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#98a09d]">
                      {pick("Berat Fisik", "Physical Wt.")}
                    </p>
                    <p className="tnum mt-0.5 text-[13px] font-medium text-[#eceeea]">
                      {formatGrams(summary.totalPhysicalGrams)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#98a09d]">
                      {pick("Murni 24K", "Pure 24K")}
                    </p>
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
                  {pick("Mulai arsip emas Anda", "Start your gold archive")}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  {pick(
                    "Bandingkan harga jual dan buyback dari Antam, Galeri 24, dan UBS langsung saat menambah barang beserta foto suratnya.",
                    "Compare live sell and buyback prices from Antam, Galeri 24, and UBS as you log each bar or piece with its receipt photo.",
                  )}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => openNewAsset("logam_mulia")}
                    className="btn-primary px-3 text-[14px]"
                  >
                    {pick("Logam Mulia", "Gold Bar")}
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewAsset("perhiasan")}
                    className="btn-secondary px-3 text-[14px]"
                  >
                    {pick("Perhiasan", "Jewelry")}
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
                          {pick(
                            `${missingReceiptCount} aset belum ada foto surat`,
                            `${missingReceiptCount} item(s) missing receipt photo`,
                          )}
                        </p>
                        <p className="text-[12px] text-[var(--ink-muted)]">
                          {pick(
                            "Ketuk untuk mengunggah kwitansi toko",
                            "Tap to upload your purchase receipt",
                          )}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[var(--ink-tertiary)]" />
                  </button>
                )}

                {/* Vault Protection Score & Organic Upgrade Nudges */}
                {vaultHealth.score < 100 && (
                  <section className="mineral-group space-y-3 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck
                          className={`h-4 w-4 ${
                            vaultHealth.level === "strong"
                              ? "text-[var(--malachite)]"
                              : vaultHealth.level === "medium"
                                ? "text-[var(--accent)]"
                                : "text-[var(--hematite)]"
                          }`}
                        />
                        <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
                          {pick("Skor Perlindungan Brankas", "Vault Protection Score")}
                        </h2>
                      </div>
                      <span
                        className={`tnum rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          vaultHealth.level === "strong"
                            ? "bg-[var(--malachite-bg)] text-[var(--malachite)]"
                            : vaultHealth.level === "medium"
                              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "bg-[var(--hematite-bg)] text-[var(--hematite)]"
                        }`}
                      >
                        {vaultHealth.score}/100
                      </span>
                    </div>

                    <div className="h-[6px] overflow-hidden rounded-full bg-[var(--well)]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          vaultHealth.level === "strong"
                            ? "bg-[var(--malachite)]"
                            : vaultHealth.level === "medium"
                              ? "bg-[var(--accent)]"
                              : "bg-[var(--hematite)]"
                        }`}
                        style={{ width: `${vaultHealth.score}%` }}
                      />
                    </div>

                    <div className="divide-y divide-[var(--sep)]">
                      {vaultHealth.checks
                        .filter((c) => !c.passed)
                        .slice(0, 2)
                        .map((check) => {
                          const labelMap: Record<VaultHealthAction, { title: string; sub: string; pro?: boolean }> = {
                            upgrade_cloud: {
                              title: pick(
                                "Aktifkan cadangan cloud anti-hilang",
                                "Enable loss-proof cloud backup",
                              ),
                              sub: pick(
                                `Lindungi ${formatIdr(Math.round(summary.totalBuybackIdr))} dari risiko HP hilang`,
                                `Protect ${formatIdr(Math.round(summary.totalBuybackIdr))} if you lose this phone`,
                              ),
                              pro: true,
                            },
                            upload_receipts: {
                              title: pick(
                                "Lengkapi foto surat pembelian",
                                "Upload missing receipt photos",
                              ),
                              sub: pick(
                                `${missingReceiptCount} aset berisiko potongan buyback lebih tinggi`,
                                `${missingReceiptCount} item(s) risk steeper buyback cuts`,
                              ),
                            },
                            assign_locations: {
                              title: pick(
                                "Tentukan lokasi simpan aset",
                                "Assign storage locations",
                              ),
                              sub: pick(
                                "Memudahkan pengecekan & dossier keluarga",
                                "Helps quick checks & your family dossier",
                              ),
                            },
                            open_dossier: {
                              title: pick(
                                "Siapkan Dossier PDF Waris",
                                "Prepare your Estate PDF Dossier",
                              ),
                              sub: pick(
                                "Agar keluarga tahu lokasi & nilai emas Anda",
                                "So family knows where items are kept & worth",
                              ),
                              pro: true,
                            },
                            setup_pin: {
                              title: pick(
                                "Pasang PIN lokal perangkat",
                                "Set a local device PIN",
                              ),
                              sub: pick(
                                "Kunci akses cepat saat HP dipinjam orang lain",
                                "Lock vault access when sharing your phone",
                              ),
                            },
                          };
                          const info = labelMap[check.key];
                          return (
                            <button
                              key={check.key}
                              type="button"
                              onClick={() => handleHealthAction(check.key)}
                              className="ios-press flex w-full items-center justify-between gap-2 py-2.5 text-left"
                            >
                              <div className="min-w-0">
                                <p className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink)]">
                                  <span className="truncate">{info.title}</span>
                                  {info.pro && (
                                    <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)]">
                                      Pro
                                    </span>
                                  )}
                                </p>
                                <p className={`truncate text-[11px] text-[var(--ink-muted)] ${check.key === "upgrade_cloud" ? privacyBlur : ""}`}>
                                  {info.sub}
                                </p>
                              </div>
                              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-tertiary)]" />
                            </button>
                          );
                        })}
                    </div>
                  </section>
                )}

                <section className="mineral-group p-4">
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
                      {pick("Komposisi", "Composition")}
                    </h2>
                    <span className="tnum text-[12px] text-[var(--ink-muted)]">
                      {summary.activeCount} {pick("aktif", "active")}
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
                        {pick("Logam Mulia", "Gold Bars")} ({summary.lmCount})
                      </p>
                      <p
                        className={`tnum mt-0.5 text-[14px] font-medium ${privacyBlur}`}
                      >
                        {formatIdr(Math.round(summary.lmBuybackIdr))}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="flex items-center justify-end gap-1.5 text-[12px] text-[var(--ink-muted)]">
                        {pick("Perhiasan", "Jewelry")} ({summary.jewelryCount})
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

            {/* Vault Tools 2x2 Grid (High-visibility Pro & Viral tools) */}
            <section className="space-y-1.5">
              <p className="group-label px-1">
                {pick("Alat Brankas", "Vault Tools")}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowLiquidation(true)}
                  className="ios-press mineral-group flex flex-col justify-between p-3.5 text-left"
                >
                  <div className="flex w-full items-start justify-between">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Calculator className="h-4 w-4" />
                    </span>
                    {!entitlement.isPro && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)]">
                        <Lock className="h-2.5 w-2.5" />
                        Pro
                      </span>
                    )}
                  </div>
                  <div className="mt-3">
                    <p className="text-[13px] font-semibold text-[var(--ink)]">
                      {pick("Simulasi Jual", "Cash-Out Plan")}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                      {pick("Optimasi potongan terkecil", "Minimize buyback cuts")}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setShowAnalytics(true)}
                  className="ios-press mineral-group flex flex-col justify-between p-3.5 text-left"
                >
                  <div className="flex w-full items-start justify-between">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <LineChart className="h-4 w-4" />
                    </span>
                    {!entitlement.isPro && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)]">
                        <Lock className="h-2.5 w-2.5" />
                        Pro
                      </span>
                    )}
                  </div>
                  <div className="mt-3">
                    <p className="text-[13px] font-semibold text-[var(--ink)]">
                      {pick("Analitik & What-If", "Analytics & What-If")}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                      {pick("DCA, break-even & proyeksi", "DCA, break-even & target")}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDossierPreview(true)}
                  className="ios-press mineral-group flex flex-col justify-between p-3.5 text-left"
                >
                  <div className="flex w-full items-start justify-between">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <FileText className="h-4 w-4" />
                    </span>
                    {!entitlement.isPro && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)]">
                        <Lock className="h-2.5 w-2.5" />
                        Pro
                      </span>
                    )}
                  </div>
                  <div className="mt-3">
                    <p className="text-[13px] font-semibold text-[var(--ink)]">
                      {pick("Dossier Waris PDF", "Estate Dossier")}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                      {pick("Laporan cetak keluarga", "Printable heir report")}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setShowGiftComposer(true)}
                  className="ios-press mineral-group flex flex-col justify-between p-3.5 text-left"
                >
                  <div className="flex w-full items-start justify-between">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--well)] text-[var(--ink-secondary)]">
                      <Gift className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-[13px] font-semibold text-[var(--ink)]">
                      {pick("Kartu Kado / THR", "Gold Gift Card")}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                      {pick("Kirim via WhatsApp", "Share via WhatsApp")}
                    </p>
                  </div>
                </button>
              </div>
            </section>

            {zakatEnabled && (
              <section className="mineral-group p-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
                    {pick("Zakat Emas", "Gold Zakat")}
                  </h2>
                  <span className="text-[12px] font-medium text-[var(--accent)]">
                    {summary.zakat.meetsNisab
                      ? pick("Wajib Zakat", "Zakat Due")
                      : pick("Belum Nisab", "Below Nisab")}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                  {pick(
                    "Nisab 85 g murni, haul 1 tahun, tarif 2,5%.",
                    "85 g pure gold nisab, 1-year haul, 2.5% rate.",
                  )}{" "}
                  {valuationSettings.zakatExcludeDailyWear
                    ? pick("Pemakaian harian dikecualikan.", "Daily wear excluded.")
                    : pick("Pemakaian harian dihitung.", "Daily wear included.")}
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
                    {pick("Estimasi:", "Estimate:")}{" "}
                    {formatGrams(summary.zakat.zakatDueGrams)} (
                    {formatIdr(Math.round(summary.zakat.zakatDueIdr))})
                  </p>
                )}
              </section>
            )}

            {summary.realizedPnlIdr !== 0 && (
              <section className="mineral-group flex items-center justify-between px-4 py-3.5">
                <span className="text-[14px] text-[var(--ink-secondary)]">
                  {pick("Realisasi Aset Keluar", "Realized Gains (Exited)")}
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
                placeholder={pick(
                  "Cari nama, merek, atau no. surat",
                  "Search name, brand, or invoice no.",
                )}
                className="mineral-input pl-10"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="segmented-track flex-1 grid-cols-3">
                {(
                  [
                    ["all", pick("Semua", "All")],
                    ["logam_mulia", pick("LM", "Bars")],
                    ["perhiasan", pick("Perhiasan", "Jewelry")],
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
                aria-label={pick("Filter status", "Status filter")}
              >
                <option value="active">{pick("Aktif", "Active")}</option>
                <option value="disposed">{pick("Keluar", "Exited")}</option>
                <option value="all">{pick("Semua", "All")}</option>
              </select>
            </div>

            <div className="flex items-center justify-between px-0.5">
              <p className="tnum text-[12px] font-medium text-[var(--ink-muted)]">
                {filteredAssets.length}{" "}
                {pick(
                  "aset",
                  filteredAssets.length === 1 ? "asset" : "assets",
                )}
              </p>
              <div
                className="segmented-track grid-cols-2"
                role="group"
                aria-label={pick("Mode tampilan brankas", "Vault view mode")}
              >
                <button
                  type="button"
                  data-active={vaultViewMode === "list"}
                  aria-pressed={vaultViewMode === "list"}
                  onClick={() => setVaultViewMode("list")}
                  className="segmented-item inline-flex min-h-[28px] items-center gap-1.5 px-2.5 text-[12px]"
                >
                  <List className="h-3.5 w-3.5" />
                  {pick("Daftar", "List")}
                </button>
                <button
                  type="button"
                  data-active={vaultViewMode === "3d"}
                  aria-pressed={vaultViewMode === "3d"}
                  onClick={() => setVaultViewMode("3d")}
                  className="segmented-item inline-flex min-h-[28px] items-center gap-1.5 px-2.5 text-[12px]"
                >
                  <Box className="h-3.5 w-3.5" />
                  3D
                </button>
              </div>
            </div>

            {filteredAssets.length === 0 ? (
              <div className="mineral-group p-8 text-center">
                <p className="text-[15px] font-medium text-[var(--ink)]">
                  {pick("Belum ada aset", "No assets yet")}
                </p>
                <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                  {pick(
                    "Ketuk tombol + di kanan atas untuk mencatat aset emas baru.",
                    "Tap the + button above to log a new gold asset.",
                  )}
                </p>
              </div>
            ) : vaultViewMode === "3d" ? (
              <Vault3DShowcase
                assets={filteredAssets}
                initialAssetId={showcaseFocusId}
                locations={locations}
                snapshots={snapshots}
                ref24kBuybackIdr={summary.ref24kBuybackIdr}
                valuationSettings={valuationSettings}
                privacyBlur={privacyBlur}
                onSelectAsset={(id) => setSelectedAssetId(id)}
              />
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
                              ? brandLabels[asset.details.brand]
                              : `${asset.details.karatLabel ?? `${asset.details.purityPct}%`}`}
                            {" · "}
                            {formatGrams(asset.details.netGoldWeightG)}
                            {" · "}
                            {statusLabels[asset.status]}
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
                                ? pick("Surat tersimpan", "Receipt archived")
                                : pick("Surat belum diunggah", "Receipt missing")}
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
                              {asset.documents.length}{" "}
                              {pick("arsip", asset.documents.length === 1 ? "file" : "files")}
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
                openProPaywall(
                  pick(
                    "Alert Harga Buyback Harian",
                    "Daily Buyback Target Alerts",
                  ),
                );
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
            onPrintDossier={() => setShowDossierPreview(true)}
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
              ["home", pick("Beranda", "Home"), Home],
              ["vault", pick("Brankas", "Vault"), Vault],
              ["prices", pick("Harga", "Prices"), TrendingUp],
              ["settings", pick("Setelan", "Settings"), Settings],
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
          onOpen3DShowcase={(id) => {
            setShowcaseFocusId(id);
            setVaultViewMode("3d");
            setTab("vault");
          }}
        />
      )}

      {paywallOpen && (
        <ProPaywallModal
          isGuest={isGuest}
          entitlement={entitlement}
          vaultValueIdr={summary.totalBuybackIdr}
          ref24kBuybackIdr={summary.ref24kBuybackIdr}
          activeAssetCount={summary.activeCount}
          highlightFeature={paywallHighlight}
          onClose={() => setPaywallOpen(false)}
          onStartTrialSignIn={() => setShowAuth(true)}
          onStartCheckout={handleStartCheckout}
        />
      )}

      {showLiquidation && (
        <LiquidationModal
          assets={assets}
          snapshots={snapshots}
          ref24kBuybackIdr={summary.ref24kBuybackIdr}
          settings={valuationSettings}
          isPro={entitlement.isPro}
          privacyBlur={privacyBlur}
          onClose={() => setShowLiquidation(false)}
          onOpenProPaywall={openProPaywall}
        />
      )}

      {showAnalytics && (
        <VaultAnalyticsModal
          assets={assets}
          snapshots={snapshots}
          summary={summary}
          settings={valuationSettings}
          isPro={entitlement.isPro}
          privacyBlur={privacyBlur}
          onClose={() => setShowAnalytics(false)}
          onOpenProPaywall={openProPaywall}
        />
      )}

      {showDossierPreview && (
        <DossierPreviewModal
          ownerLabel={
            profile?.email ||
            pick("Pemilik Brankas Karatku", "Karatku Vault Owner")
          }
          assets={assets}
          locations={locations}
          snapshots={snapshots}
          summary={summary}
          settings={valuationSettings}
          zakatEnabled={zakatEnabled}
          isPro={entitlement.isPro}
          privacyBlur={privacyBlur}
          onClose={() => setShowDossierPreview(false)}
          onPrintDossier={handlePrintDossier}
          onOpenProPaywall={openProPaywall}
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
