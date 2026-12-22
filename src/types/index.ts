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
  /** Derived from raw simulation counts: "100.00" can come from 99.995%. */
  top2Clinched: boolean
  playoffsClinched: boolean
  eliminatedOut: boolean
  bestRank: number
  worstRank: number
}

export interface LeagueMeta {
  id: string
  name: string
  teams: Team[]
  pointSystem?: "standard" | "three_point"
}

export interface ScheduleJson {
  LEAGUE_NAME: string
  CURRENT_WEEK: number
  LAST_UPDATED: string
  ALL_MATCHES: Match[]
}

export interface LeagueConfig extends LeagueMeta {
  leagueName: string
  currentWeek: number
  allMatches: Match[]
}

export interface ExportData {
  leagueId: string
  season?: number
  matches: Match[]
  selectedWeek: number | "ALL"
  timestamp: string
  iterations?: number
}
