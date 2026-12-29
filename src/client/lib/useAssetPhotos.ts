import { useEffect, useMemo, useState } from "react";
import {
  getSignedDocumentUrl,
  type AssetDocumentRow,
  type FullAsset,
} from "./api";
import { isPdfPath } from "./image";
import { getLocalDocumentUrl, isLocalStoragePath } from "./localVault";

const SIGNED_URL_TTL_MS = 20 * 60 * 1000;
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function findPrimaryItemPhotoDoc(
  asset: FullAsset,
): AssetDocumentRow | null {
  for (const doc of asset.documents) {
    if (doc.doc_type === "item_photo" && !isPdfPath(doc.storage_path)) {
      return doc;
    }
  }
  return null;
}

export function useAssetPhotos(assets: FullAsset[]): Record<string, string> {
  const [urlsByAssetId, setUrlsByAssetId] = useState<Record<string, string>>({});

  const photoEntries = useMemo(() => {
    const list: Array<{ assetId: string; storagePath: string }> = [];
    for (const asset of assets) {
      const doc = findPrimaryItemPhotoDoc(asset);
      if (doc) {
        list.push({ assetId: asset.id, storagePath: doc.storage_path });
      }
    }
    return list;
  }, [assets]);

  const entriesKey = useMemo(
    () => photoEntries.map((e) => `${e.assetId}:${e.storagePath}`).join("|"),
    [photoEntries],
  );

  useEffect(() => {
    if (photoEntries.length === 0) {
      setUrlsByAssetId({});
      return;
    }

    let active = true;
    const createdBlobUrls: string[] = [];

    async function loadAll() {
      const resolved = await Promise.all(
        photoEntries.map(async ({ assetId, storagePath }) => {
          try {
            if (isLocalStoragePath(storagePath)) {
              const url = await getLocalDocumentUrl(storagePath);
              if (url.startsWith("blob:")) createdBlobUrls.push(url);
              return [assetId, url] as const;
            }
            const cached = signedUrlCache.get(storagePath);
            if (cached && cached.expiresAt > Date.now()) {
              return [assetId, cached.url] as const;
            }
            const url = await getSignedDocumentUrl(storagePath);
            signedUrlCache.set(storagePath, {
              url,
              expiresAt: Date.now() + SIGNED_URL_TTL_MS,
            });
            return [assetId, url] as const;
          } catch {
            return [assetId, ""] as const;
          }
        }),
      );

      if (!active) {
        for (const u of createdBlobUrls) URL.revokeObjectURL(u);
        return;
      }

      const nextMap: Record<string, string> = {};
      for (const [assetId, url] of resolved) {
        if (url) nextMap[assetId] = url;
      }
      setUrlsByAssetId(nextMap);
    }

    void loadAll();

    return () => {
      active = false;
      for (const u of createdBlobUrls) URL.revokeObjectURL(u);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entriesKey]);

  return urlsByAssetId;
}
