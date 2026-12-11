/**
 * D1 persistence for schedules. Replaces the old `fs` + `git push` path: the
 * whole league is replaced inside one `batch()`, so a sync never leaves a
 * half-written schedule behind.
 */

import type { MatchData, ScheduleJson } from "./parse.ts"

export interface LeagueRow {
  league_key: string
  league_name: string
  current_week: number
  last_updated: string
  synced_at: string
}

export interface MatchRow {
  league_key: string
  id: string
  team_a: string
  team_b: string
  score_a: number
  score_b: number
  date: string | null
  postponed: number
  sort_index: number
}

/**
 * The newest `synced_at` across leagues, used as an edge-cache version.
 *
 * The Worker's Cache API is per zone, so one hostname cannot delete entries
 * written for another. Folding this value into the cache key makes a sync
 * invalidate every origin at once: new data changes the key, and the previous
 * entries are simply never read again.
 */
export async function getScheduleVersion(db: D1Database): Promise<string> {
  const row = await db
    .prepare("SELECT MAX(synced_at) AS version FROM leagues")
    .first<{ version: string | null }>()
  return row?.version ?? "0"
}

/** All schedules, keyed by the uppercase league ID the frontend uses. */
export async function getAllSchedules(
  db: D1Database
): Promise<Record<string, ScheduleJson>> {
  const [leagues, matches] = await Promise.all([
    db.prepare("SELECT * FROM leagues ORDER BY league_key").all<LeagueRow>(),
    db
      .prepare("SELECT * FROM matches ORDER BY league_key, sort_index")
      .all<MatchRow>(),
  ])

  const byLeague = new Map<string, MatchRow[]>()
  for (const row of matches.results ?? []) {
    const list = byLeague.get(row.league_key) ?? []
    list.push(row)
    byLeague.set(row.league_key, list)
  }

  const out: Record<string, ScheduleJson> = {}
  for (const league of leagues.results ?? []) {
    out[league.league_key.toUpperCase()] = toScheduleJson(
      league,
      byLeague.get(league.league_key) ?? []
    )
  }
  return out
}

export async function getSchedule(
  db: D1Database,
  leagueKey: string
): Promise<ScheduleJson | null> {
  const league = await db
    .prepare("SELECT * FROM leagues WHERE league_key = ?")
    .bind(leagueKey)
    .first<LeagueRow>()
  if (!league) return null

  const matches = await db
    .prepare("SELECT * FROM matches WHERE league_key = ? ORDER BY sort_index")
    .bind(leagueKey)
    .all<MatchRow>()

  return toScheduleJson(league, matches.results ?? [])
}

/** Existing schedule in the shape `buildSchedule` expects, or null. */
export async function readExisting(
  db: D1Database,
  leagueKey: string
): Promise<{
  leagueName: string
  lastUpdated: string
  matches: MatchData[]
} | null> {
  const schedule = await getSchedule(db, leagueKey)
  if (!schedule) return null
  return {
    leagueName: schedule.LEAGUE_NAME,
    lastUpdated: schedule.LAST_UPDATED,
    matches: schedule.ALL_MATCHES,
  }
}

/** Replace a league atomically: one batch, delete then insert in order. */
export async function replaceLeague(
  db: D1Database,
  leagueKey: string,
  schedule: ScheduleJson
): Promise<void> {
  const statements = [
    db.prepare("DELETE FROM matches WHERE league_key = ?").bind(leagueKey),
    db
      .prepare(
        `INSERT INTO leagues (league_key, league_name, current_week, last_updated, synced_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(league_key) DO UPDATE SET
           league_name  = excluded.league_name,
           current_week = excluded.current_week,
           last_updated = excluded.last_updated,
           synced_at    = excluded.synced_at`
      )
      .bind(
        leagueKey,
        schedule.LEAGUE_NAME,
        schedule.CURRENT_WEEK,
        schedule.LAST_UPDATED,
        new Date().toISOString()
      ),
  ]

  schedule.ALL_MATCHES.forEach((match, index) => {
    statements.push(
      db
        .prepare(
          `INSERT INTO matches
             (league_key, id, team_a, team_b, score_a, score_b, date, postponed, sort_index)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          leagueKey,
          match.id,
          match.teamA,
          match.teamB,
          match.scoreA,
          match.scoreB,
          match.date ?? null,
          match.postponed ? 1 : 0,
          index
        )
    )
  })

  await db.batch(statements)
}

function toScheduleJson(league: LeagueRow, rows: MatchRow[]): ScheduleJson {
  return {
    LEAGUE_NAME: league.league_name,
    CURRENT_WEEK: league.current_week,
    LAST_UPDATED: league.last_updated,
    ALL_MATCHES: rows.map((row) => {
      const match: MatchData = {
        id: row.id,
        teamA: row.team_a,
        teamB: row.team_b,
        scoreA: row.score_a,
        scoreB: row.score_b,
      }
      if (row.date) match.date = row.date
      if (row.postponed) match.postponed = true
      return match
    }),
  }
}
