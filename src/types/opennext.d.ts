declare module "@opennextjs/cloudflare" {
  export function initOpenNextCloudflareForDev(options?: Record<string, unknown>): Promise<void>;
  export function getCloudflareContext(options: { async: true }): Promise<{
    env: Record<string, unknown>;
    cf: unknown;
    ctx: unknown;
  }>;
  export function getCloudflareContext(options?: { async: false }): {
    env: Record<string, unknown>;
    cf: unknown;
    ctx: unknown;
  };
}
