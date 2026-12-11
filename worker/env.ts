/** Bindings the Worker needs. Mirrors what `wrangler types` generates. */
export interface Env {
  /** D1 database holding `leagues` + `matches`. */
  DB: D1Database
  /** Static assets built by Vite (`./dist`). */
  ASSETS: Fetcher
  /** Liquipedia OpenAPI key. Set with `wrangler secret put`. */
  LIQUIPEDIA_API_KEY: string
  /** Bearer token guarding `POST /api/sync`. Set with `wrangler secret put`. */
  SYNC_TOKEN?: string
  /**
   * Comma-separated origins the Worker serves, used to purge the edge cache
   * from the cron handler, which has no request URL. See `wrangler.jsonc`.
   */
  CACHE_ORIGINS: string
}
