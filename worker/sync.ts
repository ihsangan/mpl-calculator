/**
 * Liquipedia → D1 sync. Shared by the cron trigger and `POST /api/sync`.
 */

import { readExisting, replaceLeague } from "./db.ts"
import {
  DEFAULT_USER_AGENT,
  LEAGUE_KEYS,
  LEAGUES_CONFIG,
  buildSchedule,
  fetchMatchesBatch,
  type ApiMatch,
} from "./parse.ts"
import type { Env } from "./env.ts"

export interface LeagueSyncResult {
  league: string
  ok: boolean
  matches?: number
  currentWeek?: number
  error?: string
}

/**
 * Fetch every league page in one request, then rebuild and replace each
 * league's rows. A failure in one league must not abandon the others, so each
 * is caught and reported separately; its stored rows stay untouched.
 */
export async function syncAll(env: Env): Promise<{
  fetched: number
  results: LeagueSyncResult[]
}> {
  if (!env.LIQUIPEDIA_API_KEY) {
    throw new Error("LIQUIPEDIA_API_KEY is not configured")
  }

  const pageNames = LEAGUE_KEYS.map((key) => LEAGUES_CONFIG[key].page)
  const allMatches = await fetchMatchesBatch(
    pageNames,
    env.LIQUIPEDIA_API_KEY,
    DEFAULT_USER_AGENT
  )

  // Group by normalized pagename, the way the CLI did.
  const matchesByPage = new Map<string, ApiMatch[]>()
  for (const match of allMatches) {
    const pageKey = (match.pagename || "").replace(/ /g, "_").toLowerCase()
    const list = matchesByPage.get(pageKey) ?? []
    list.push(match)
    matchesByPage.set(pageKey, list)
  }

  const results: LeagueSyncResult[] = []
  for (const league of LEAGUE_KEYS) {
    const pageKey = LEAGUES_CONFIG[league].page.replace(/ /g, "_").toLowerCase()
    try {
      const apiMatches = matchesByPage.get(pageKey) ?? []
      const existing = await readExisting(env.DB, league)
      const schedule = buildSchedule(league, apiMatches, existing)
      await replaceLeague(env.DB, league, schedule)
      results.push({
        league,
        ok: true,
        matches: schedule.ALL_MATCHES.length,
        currentWeek: schedule.CURRENT_WEEK,
      })
    } catch (error) {
      results.push({
        league,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return { fetched: allMatches.length, results }
}
