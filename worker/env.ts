export interface Env {
  DB: D1Database
  ASSETS: Fetcher
  LIQUIPEDIA_API_KEY: string
  /** Bearer token guarding `POST /api/sync`. */
  SYNC_TOKEN?: string
}
