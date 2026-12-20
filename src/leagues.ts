import { TEAMS_BY_LEAGUE } from "./teams"
import type { LeagueMeta } from "./types"

export const LEAGUES: Record<string, LeagueMeta> = {
  ID: {
    id: "ID",
    name: "Indonesia",
    teams: TEAMS_BY_LEAGUE.ID,
    pointSystem: "standard",
  },
  PH: {
    id: "PH",
    name: "Philippines",
    teams: TEAMS_BY_LEAGUE.PH,
    pointSystem: "standard",
  },
  MY: {
    id: "MY",
    name: "Malaysia",
    teams: TEAMS_BY_LEAGUE.MY,
    pointSystem: "standard",
  },
  MCC: {
    id: "MCC",
    name: "EECA",
    teams: TEAMS_BY_LEAGUE.MCC,
    pointSystem: "three_point",
  },
}

export const LEAGUE_OPTIONS = Object.values(LEAGUES).map((league) => ({
  value: league.id,
  label: league.name,
}))
