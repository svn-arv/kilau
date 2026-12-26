import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export interface VcrInteraction {
  method: string;
  url: string;
  status: number;
  contentType: string | null;
  body: string;
  recordedAt: string;
}

export interface VcrCassette {
  version: 1;
  name: string;
  interactions: VcrInteraction[];
}

export type VcrMode = "replay" | "record" | "auto";

export function getVcrMode(): VcrMode {
  const raw = process.env.VCR_MODE?.toLowerCase();
  if (raw === "record" || raw === "replay" || raw === "auto") return raw;
  return "replay";
}

export function createVcrFetch(cassettePath: string, mode: VcrMode = getVcrMode()): {
  fetch: typeof fetch;
  save: () => void;
  getInteractionCount: () => number;
} {
  const absolutePath = resolve(cassettePath);
  const exists = existsSync(absolutePath);
  const shouldRecord = mode === "record" || (mode === "auto" && !exists);

  if (!shouldRecord && !exists) {
    throw new Error(
      `VCR cassette not found at ${absolutePath}. Run with VCR_MODE=record to record live interactions.`,
    );
  }

  const cassette: VcrCassette = shouldRecord
    ? { version: 1, name: cassettePath, interactions: [] }
    : (JSON.parse(readFileSync(absolutePath, "utf8")) as VcrCassette);

  let replayCursor = 0;

  const vcrFetch: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? "GET").toUpperCase();

    if (shouldRecord) {
      const response = await globalThis.fetch(input, init);
      const body = await response.text();
      const contentType = response.headers.get("content-type");
      cassette.interactions.push({
        method,
        url,
        status: response.status,
        contentType,
        body,
        recordedAt: new Date().toISOString(),
      });
      return new Response(body, {
        status: response.status,
        headers: contentType ? { "content-type": contentType } : undefined,
      });
    }

    const interaction =
      cassette.interactions.find(
        (entry, idx) => idx >= replayCursor && entry.method === method && entry.url === url,
      ) ??
      cassette.interactions.find(
        (entry) => entry.method === method && entry.url === url,
      );

    if (!interaction) {
      throw new Error(
        `VCR replay miss for ${method} ${url} in ${absolutePath}. Run with VCR_MODE=record to refresh.`,
      );
    }

    replayCursor += 1;
    return new Response(interaction.body, {
      status: interaction.status,
      headers: interaction.contentType
        ? { "content-type": interaction.contentType }
        : undefined,
    });
  };

  return {
    fetch: vcrFetch,
    save: () => {
      if (!shouldRecord) return;
      mkdirSync(dirname(absolutePath), { recursive: true });
      writeFileSync(absolutePath, `${JSON.stringify(cassette, null, 2)}\n`, "utf8");
    },
    getInteractionCount: () => cassette.interactions.length,
  };
}
