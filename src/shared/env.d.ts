declare global {
  const __APP_VERSION__: string;

  interface Env {
    MAYAR_API_KEY?: string;
    MAYAR_WEBHOOK_TOKEN?: string;
    RESEND_API_KEY?: string;
  }
}

export {};
