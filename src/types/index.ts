export interface Team {
  id: string
  name: string
  logo: string
  logoDark?: string
}

export interface Match {
  id: string
  teamA: string
  teamB: string
  scoreA: number
  scoreB: number
  date?: string
  postponed?: boolean
}

export interface TeamRow {
  id: string
  name: string
  matchW: number
  matchL: number
  gameW: number
  gameL: number
  diff: number
  pts: number
  winrate: string
}

export interface Probability {
  top2: string
  playoffs: string
  eliminated: string
  totalPlayoffs: string
  /**
   * Certainty flags derived from raw simulation counts, not the rounded
   * percentage strings. A value like "100.00" can come from 99.995% and must
   * not be read as mathematically guaranteed.
   */
  top2Clinched: boolean
  playoffsClinched: boolean
  eliminatedOut: boolean
  bestRank: number
  worstRank: number
}

/** Static per-league config: teams and scoring rules, no match data. */
export interface LeagueMeta {
  id: string
  name: string
  teams: Team[]
  pointSystem?: "standard" | "three_point"
}

/** Schedule payload served by `GET /api/schedules`. */
export interface ScheduleJson {
  LEAGUE_NAME: string
  CURRENT_WEEK: number
  LAST_UPDATED: string
  ALL_MATCHES: Match[]
}

/** Static config joined with the schedule fetched from the API. */
export interface LeagueConfig extends LeagueMeta {
  leagueName: string
  currentWeek: number
  allMatches: Match[]
}

export interface ExportData {
  leagueId: string
  matches: Match[]
  selectedWeek: number | "ALL"
  timestamp: string
  iterations?: number
}
