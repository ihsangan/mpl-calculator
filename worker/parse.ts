/**
 * Liquipedia OpenAPI v3 parsing. Everything here is runtime-agnostic: no
 * `node:*`, so it runs on workerd.
 */

const API_ENDPOINT = "https://api.liquipedia.net/api/v3/match"
export const DEFAULT_USER_AGENT =
  "MPL-Sync-Script/1.0 (https://mpl.isan.eu.org/; me@isan.eu.org)"

/**
 * A non-2xx answer from the Liquipedia API, carrying the status so callers can
 * treat `429` (rate limited) differently from a genuine upstream failure.
 */
export class LiquipediaHttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "LiquipediaHttpError"
    this.status = status
  }
}

export interface LeagueSourceConfig {
  page: string
  defaultLeagueName: string
}

export interface MatchData {
  id: string
  teamA: string
  teamB: string
  scoreA: number
  scoreB: number
  date?: string
  postponed?: boolean
}

export interface ScheduleJson {
  LEAGUE_NAME: string
  CURRENT_WEEK: number
  LAST_UPDATED: string
  ALL_MATCHES: MatchData[]
}

/** Liquipedia OpenAPI v3 match object, only the fields we read. */
export interface ApiMatch {
  match2id?: string
  match2bracketid?: string
  date?: string
  match2bracketdata?: {
    header?: string
    inheritedheader?: string
    title?: string
    matchIndex?: number
    type?: string
    bracketindex?: number
    next?: string
  }
  finished?: number
  pagename?: string
  match2opponents?: Array<{
    id?: number
    type?: string
    name?: string
    score?: number
    status?: string
    placement?: number
    teamtemplate?: {
      name?: string
      shortname?: string
      bracketname?: string
      page?: string
    }
  }>
  match2games?: Array<{
    winner?: string
    date?: string
    status?: string
    extradata?: {
      timestamp?: number
      dateexact?: boolean
    }
  }>
}

export interface ApiResponse {
  result?: ApiMatch[]
  error?: string
  message?: string
}

export const LEAGUES_CONFIG: Record<string, LeagueSourceConfig> = {
  id: {
    page: "MPL/Indonesia/Season_18/Regular_Season",
    defaultLeagueName: "MPL Indonesia Season 18",
  },
  ph: {
    page: "MPL/Philippines/Season_18/Regular_Season",
    defaultLeagueName: "MPL Philippines Season 18",
  },
  my: {
    page: "MPL/Malaysia/Season_18/Regular_Season",
    defaultLeagueName: "MPL Malaysia Season 18",
  },
  mcc: {
    page: "MLBB_Continental_Championships/Season_8/Regular_Season",
    defaultLeagueName: "MCC Season 8",
  },
}

/**
 * Liquipedia page per season. Server-side season number is the MPL season;
 * MCC is one behind (season 17 = MCC Season 7, season 18 = MCC Season 8).
 */
export const SEASON_SOURCES: Record<
  number,
  Record<string, LeagueSourceConfig>
> = {
  18: LEAGUES_CONFIG,
  17: {
    id: {
      page: "MPL/Indonesia/Season_17/Regular_Season",
      defaultLeagueName: "MPL Indonesia Season 17",
    },
    ph: {
      page: "MPL/Philippines/Season_17/Regular_Season",
      defaultLeagueName: "MPL Philippines Season 17",
    },
    my: {
      page: "MPL/Malaysia/Season_17/Regular_Season",
      defaultLeagueName: "MPL Malaysia Season 17",
    },
    mcc: {
      page: "MLBB_Continental_Championships/Season_7/Regular_Season",
      defaultLeagueName: "MCC Season 7",
    },
  },
}

export const SEASON_KEYS = [18, 17] as const
export const DEFAULT_SEASON = 18

/** Split slug <-> internal season number (2026-1 = MPL S17/MCC S7). */
export const SPLIT_BY_SEASON: Record<number, string> = {
  17: "2026-1",
  18: "2026-2",
}
const SEASON_BY_SPLIT: Record<string, number> = Object.fromEntries(
  Object.entries(SPLIT_BY_SEASON).map(([season, split]) => [
    split,
    Number(season),
  ])
)

/** Resolve `split=2026-1` to its season number, or null when unknown. */
export function seasonFromSplit(raw: string | null): number | null {
  if (!raw) return null
  return SEASON_BY_SPLIT[raw.trim()] ?? null
}

/** League keys in display order, used for the API payload. */
export const LEAGUE_KEYS = ["id", "ph", "my", "mcc"] as const

// Map Liquipedia team names / shortnames to project team IDs
export const TEAM_MAP: Record<string, string> = {
  // --- INDONESIA (ID) ---
  "team liquid id": "TLID",
  "dewa united esports": "DEWA",
  "alter ego": "AE",
  "bigetron by vitality": "BTR",
  "natus vincere": "NAVI",
  "geek fam id": "GEEK",
  "rrq hoshi": "RRQ",

  // --- PHILIPPINES (PH) ---
  "ap.bren": "APBR",
  "aurora gaming ph": "RORA",
  "aurora ph": "RORA",
  "team falcons ph": "FLCN",
  flcp: "FLCN",
  "onic philippines": "ONIC",
  "onic ph": "ONIC",
  onph: "ONIC",
  "omega esports": "OMG",
  "team liquid ph": "TLPH",
  "twisted minds ph": "TWIS",
  twph: "TWIS",
  "tnc pro team": "TNC",

  // --- MALAYSIA (MY) ---
  "ac esports": "AC",
  "bigetron my by vit": "BTRM",
  "invictus gaming": "iG",
  ig: "iG",
  "team rey": "TR",
  rey: "TR",
  "team vamos": "VMS",
  "rrq tora": "RRQ",
  rrqt: "RRQ",
  "selangor red giants": "SRG",
  "team flash": "FL",

  // --- CONTINENTAL (MCC) ---
  "team spirit": "TS",
  spirit: "TS",
  ts: "TS",
  "team yandex": "YNDX",
  yandex: "YNDX",
  yndx: "YNDX",
  "level up": "LVL",
  "level up esports": "LVL",
  lvl: "LVL",
  rakuzan: "RKZ",
  rkz: "RKZ",
  "aurevia team": "ARV",
  aurevia: "ARV",
  arv: "ARV",
  cyberhero: "CH",
  ch: "CH",
  "rune eaters": "RUNE",
  rune: "RUNE",
  omnix: "OMNX",
  omnx: "OMNX",

  // --- CONTINENTAL (MCC S7) ---
  "aura farmers": "AF",
  af: "AF",
  "forze esports": "FRZ",
  frz: "FRZ",
  magic: "MAG",
  mag: "MAG",
  "virtus.pro": "VP",
  vp: "VP",
  "verso time": "VRSO",
  vrso: "VRSO",
}

/** Normalize a raw Liquipedia team name to a project team ID. */
export function normalizeTeam(name?: string, shortname?: string): string {
  if (shortname) {
    const cleanShort = shortname.trim().toLowerCase()
    if (TEAM_MAP[cleanShort]) return TEAM_MAP[cleanShort]
  }
  if (name) {
    const cleanName = name.trim().toLowerCase()
    if (TEAM_MAP[cleanName]) return TEAM_MAP[cleanName]
  }
  return (shortname || name || "").trim().toUpperCase()
}

export function extractWeekNumber(
  bdata?: ApiMatch["match2bracketdata"],
  match2id?: string,
  bracketId?: string
): number {
  if (bdata) {
    if (typeof bdata.bracketindex === "number") {
      return bdata.bracketindex + 1
    }
    if (bdata.title) {
      const tMatch = bdata.title.match(/Week\s*(\d+)/i)
      if (tMatch) return parseInt(tMatch[1], 10)
    }
    if (bdata.next) {
      const nMatch = bdata.next.match(/W(\d+)/i)
      if (nMatch) return parseInt(nMatch[1], 10)
    }
  }
  const idStr = bracketId || match2id || ""
  const bMatch = idStr.match(/W(\d+)/i)
  if (bMatch) return parseInt(bMatch[1], 10)

  return 1
}

export function extractDayNumber(
  inheritedHeader?: string,
  header?: string
): number {
  const text = inheritedHeader || header || ""
  const dMatch = text.match(/Day\s*(\d+)/i)
  return dMatch ? parseInt(dMatch[1], 10) : 1
}

/**
 * Fetch matches for one or more league pages in a single request using OR
 * conditions.
 */
export async function fetchMatchesBatch(
  pageNames: string[],
  apiKey: string,
  userAgent: string = DEFAULT_USER_AGENT
): Promise<ApiMatch[]> {
  const conditions = pageNames.map((p) => `[[pagename::${p}]]`).join(" OR ")
  const limit = Math.max(200, pageNames.length * 100)

  const params = new URLSearchParams({
    wiki: "mobilelegends",
    conditions,
    query: "pagename,match2bracketdata,match2opponents,match2games,date",
    limit: String(limit),
  })

  const response = await fetch(`${API_ENDPOINT}?${params.toString()}`, {
    headers: {
      Authorization: `Apikey ${apiKey}`,
      "User-Agent": userAgent,
    },
  })

  if (!response.ok) {
    const errorText = await response.text().catch(() => "")
    throw new LiquipediaHttpError(
      response.status,
      `Liquipedia API HTTP ${response.status}: ${response.statusText} ${errorText}`
    )
  }

  const data = (await response.json()) as ApiResponse

  if (data.error || data.message) {
    throw new Error(`Liquipedia API Error: ${data.error || data.message}`)
  }

  return data.result || []
}

/**
 * Parse OpenAPI match results into standard matches.
 *
 * Match IDs are positional (`w{week}d{day}m{index}`): `mInDay` counts matches in
 * the order the API returns them, so callers must not re-sort the result first.
 */
export function parseApiMatches(apiMatches: ApiMatch[]): MatchData[] {
  const dayMatchCount: Record<string, number> = {}
  const parsedMatches: MatchData[] = []

  for (const m of apiMatches) {
    const bdata = m.match2bracketdata || {}
    const weekNum = extractWeekNumber(bdata, m.match2id, m.match2bracketid)
    const dayNum = extractDayNumber(bdata.inheritedheader, bdata.header)

    const dayKey = `w${weekNum}d${dayNum}`
    dayMatchCount[dayKey] = (dayMatchCount[dayKey] || 0) + 1
    const mInDay = dayMatchCount[dayKey]

    const opps = m.match2opponents || []
    const opp1 = opps[0] || {}
    const opp2 = opps[1] || {}

    const teamA = normalizeTeam(opp1.name, opp1.teamtemplate?.shortname)
    const teamB = normalizeTeam(opp2.name, opp2.teamtemplate?.shortname)

    let scoreA =
      typeof opp1.score === "number"
        ? opp1.score
        : parseInt(String(opp1.score || 0), 10) || 0
    let scoreB =
      typeof opp2.score === "number"
        ? opp2.score
        : parseInt(String(opp2.score || 0), 10) || 0

    // match2games[].winner overrides the opponent score.
    const games = m.match2games || []
    if (games.length > 0) {
      let s1 = 0
      let s2 = 0
      for (const g of games) {
        if (g.winner === "1") s1++
        else if (g.winner === "2") s2++
      }
      if (s1 > 0 || s2 > 0) {
        scoreA = s1
        scoreB = s2
      }
    }

    // Only decided Bo3s count; in-progress or negative scores stay 0-0.
    if (Math.max(scoreA, scoreB) < 2 || scoreA < 0 || scoreB < 0) {
      scoreA = 0
      scoreB = 0
    }

    let matchDate: string | undefined
    if (m.date) {
      const parsed = new Date(m.date.replace(" ", "T") + "Z")
      if (!isNaN(parsed.getTime())) {
        matchDate = parsed.toISOString()
      }
    } else if (m.match2games?.[0]?.date) {
      const parsed = new Date(m.match2games[0].date.replace(" ", "T") + "Z")
      if (!isNaN(parsed.getTime())) {
        matchDate = parsed.toISOString()
      }
    } else if (m.match2games?.[0]?.extradata?.timestamp) {
      matchDate = new Date(
        m.match2games[0].extradata.timestamp * 1000
      ).toISOString()
    }

    const matchId = `w${weekNum}d${dayNum}m${mInDay}`

    parsedMatches.push({
      id: matchId,
      teamA,
      teamB,
      scoreA,
      scoreB,
      ...(matchDate ? { date: matchDate } : {}),
    })
  }

  return parsedMatches
}

export interface ExistingSchedule {
  leagueName: string
  lastUpdated: string
  matches: MatchData[]
}

function weekFromMatchId(id: string): number {
  return parseInt(id.split("d")[0].substring(1), 10)
}

/**
 * Build a schedule from freshly parsed matches, inheriting the stored
 * `postponed` flag for matches that are still unplayed.
 */
export function buildSchedule(
  leagueKey: string,
  apiMatches: ApiMatch[],
  existing: ExistingSchedule | null,
  season: number = DEFAULT_SEASON
): ScheduleJson {
  const config = SEASON_SOURCES[season]?.[leagueKey]
  if (!config) throw new Error(`Unknown league/season: ${leagueKey}@${season}`)

  const parsedMatches = parseApiMatches(apiMatches)
  if (parsedMatches.length === 0) {
    throw new Error(`No matches could be parsed for ${leagueKey}`)
  }

  const existingMatches = new Map<string, MatchData>()
  for (const m of existing?.matches ?? []) existingMatches.set(m.id, m)

  const finalMatches: MatchData[] = []
  for (const match of parsedMatches) {
    const oldMatch = existingMatches.get(match.id)
    const isPlayed = match.scoreA > 0 || match.scoreB > 0
    if (isPlayed) {
      delete match.postponed
    } else if (oldMatch?.postponed) {
      match.postponed = true
    }
    finalMatches.push(match)
  }

  // Postponed = unplayed and scheduled >7 days from the week's median date.
  const matchesByWeek: Record<number, MatchData[]> = {}
  for (const m of finalMatches) {
    if (!m.date) continue
    const weekNum = weekFromMatchId(m.id)
    if (!matchesByWeek[weekNum]) matchesByWeek[weekNum] = []
    matchesByWeek[weekNum].push(m)
  }

  for (const wMatches of Object.values(matchesByWeek)) {
    if (wMatches.length === 0) continue
    const sortedTimes = wMatches
      .map((m) => new Date(m.date!).getTime())
      .sort((a, b) => a - b)
    const medianTime = sortedTimes[Math.floor(sortedTimes.length / 2)]

    for (const m of wMatches) {
      if (m.scoreA > 0 || m.scoreB > 0 || !m.date) continue
      const diffDays =
        Math.abs(new Date(m.date).getTime() - medianTime) /
        (1000 * 60 * 60 * 24)
      if (diffDays > 7) m.postponed = true
    }
  }

  // Current week: first week with an unplayed non-postponed match, else the
  // final week once the season is complete.
  const unplayedRegular = finalMatches.filter(
    (m) => m.scoreA === 0 && m.scoreB === 0 && !m.postponed
  )

  let currentWeek = 1
  if (unplayedRegular.length > 0) {
    const withDates = unplayedRegular
      .filter((m) => m.date && !isNaN(new Date(m.date).getTime()))
      .sort((a, b) => new Date(a.date!).getTime() - new Date(b.date!).getTime())

    const targetMatch = withDates[0] || unplayedRegular[0]
    currentWeek = weekFromMatchId(targetMatch.id)
  } else {
    let foundUnplayed = false
    for (const m of finalMatches) {
      if (m.scoreA === 0 && m.scoreB === 0) {
        currentWeek = weekFromMatchId(m.id)
        foundUnplayed = true
        break
      }
    }

    if (!foundUnplayed) {
      const lastWeek = finalMatches.reduce((max, m) => {
        const weekNum = weekFromMatchId(m.id)
        return isNaN(weekNum) ? max : Math.max(max, weekNum)
      }, 1)
      currentWeek = lastWeek
    }
  }

  // Last updated = timestamp of the latest played game, not the sync time.
  let latestMatchTimestamp = ""
  for (const m of apiMatches) {
    for (const g of m.match2games || []) {
      if (g.winner && g.date) {
        const parsedDate = new Date(g.date.replace(" ", "T") + "Z")
        if (!isNaN(parsedDate.getTime())) {
          const iso = parsedDate.toISOString().replace(/\.\d{3}Z$/, "Z")
          if (!latestMatchTimestamp || iso > latestMatchTimestamp) {
            latestMatchTimestamp = iso
          }
        }
      }
    }
  }

  const lastUpdated =
    latestMatchTimestamp ||
    existing?.lastUpdated ||
    new Date().toISOString().replace(/\.\d{3}Z$/, "Z")

  return {
    LEAGUE_NAME: existing?.leagueName || config.defaultLeagueName,
    CURRENT_WEEK: currentWeek,
    LAST_UPDATED: lastUpdated,
    ALL_MATCHES: finalMatches,
  }
}
