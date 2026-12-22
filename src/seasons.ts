export interface SeasonMeta {
  id: number
  label: string
}

export const SEASONS: SeasonMeta[] = [
  { id: 18, label: "Season 18 · MCC Season 8" },
  { id: 17, label: "Season 17 · MCC Season 7" },
]

export const DEFAULT_SEASON = 18

export const isValidSeason = (value: unknown): value is number =>
  typeof value === "number" && SEASONS.some((season) => season.id === value)

export const seasonLabel = (id: number): string =>
  SEASONS.find((season) => season.id === id)?.label ?? `Season ${id}`
