import { ID_TEAMS, PH_TEAMS, MY_TEAMS, MCC_TEAMS } from "./teams"
import type { LeagueMeta } from "./types"

/**
 * Static league config only. Match schedules are fetched from
 * `GET /api/schedules` (Worker + D1) instead of being imported from
 * `src/schedule-*.json`.
 */
export const LEAGUES: Record<string, LeagueMeta> = {
  ID: {
    id: "ID",
    name: "Indonesia",
    teams: ID_TEAMS,
    pointSystem: "standard",
  },
  PH: {
    id: "PH",
    name: "Philippines",
    teams: PH_TEAMS,
    pointSystem: "standard",
  },
  MY: {
    id: "MY",
    name: "Malaysia",
    teams: MY_TEAMS,
    pointSystem: "standard",
  },
  MCC: {
    id: "MCC",
    name: "EECA",
    teams: MCC_TEAMS,
    pointSystem: "three_point",
  },
}

export const LEAGUE_OPTIONS = Object.values(LEAGUES).map((league) => ({
  value: league.id,
  label: league.name,
}))
