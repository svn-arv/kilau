import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "karatku",
    compatibilityDate: "2026-12-22",
    entrypoint: "./src/worker/index.ts",
    assets: {
      notFoundHandling: "single-page-application",
    },
    domains: ["karatku.my.id"],
    env: {
      SUPABASE_URL: bindings.text("https://wwdkmkfaqjhnodwyglij.supabase.co"),
      SUPABASE_SECRET_KEY: bindings.secret(),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      MAYAR_API_KEY: bindings.secret(),
      MAYAR_WEBHOOK_TOKEN: bindings.secret(),
      RESEND_API_KEY: bindings.secret(),
    },
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    triggers: [triggers.scheduled({ schedule: "0 2 * * *" })],
  },
});
