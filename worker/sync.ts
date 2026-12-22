import { readExisting, replaceLeague } from "./db.ts"
import {
  DEFAULT_SEASON,
  DEFAULT_USER_AGENT,
  LEAGUE_KEYS,
  SEASON_SOURCES,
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
 * league's rows. Each league is caught separately, so one failure leaves the
 * others (and that league's stored rows) untouched.
 */
export async function syncAll(
  env: Env,
  season: number = DEFAULT_SEASON
): Promise<{
  season: number
  fetched: number
  results: LeagueSyncResult[]
}> {
  if (!env.LIQUIPEDIA_API_KEY) {
    throw new Error("LIQUIPEDIA_API_KEY is not configured")
  }

  const sources = SEASON_SOURCES[season]
  if (!sources) {
    throw new Error(`Unknown season: ${season}`)
  }

  const pageNames = LEAGUE_KEYS.map((key) => sources[key].page)
  const allMatches = await fetchMatchesBatch(
    pageNames,
    env.LIQUIPEDIA_API_KEY,
    DEFAULT_USER_AGENT
  )

  const matchesByPage = new Map<string, ApiMatch[]>()
  for (const match of allMatches) {
    const pageKey = (match.pagename || "").replace(/ /g, "_").toLowerCase()
    const list = matchesByPage.get(pageKey) ?? []
    list.push(match)
    matchesByPage.set(pageKey, list)
  }

  const results: LeagueSyncResult[] = []
  for (const league of LEAGUE_KEYS) {
    const pageKey = sources[league].page.replace(/ /g, "_").toLowerCase()
    try {
      const apiMatches = matchesByPage.get(pageKey) ?? []
      const existing = await readExisting(env.DB, league, season)
      const schedule = buildSchedule(league, apiMatches, existing, season)
      await replaceLeague(env.DB, league, season, schedule)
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

  return { season, fetched: allMatches.length, results }
}
