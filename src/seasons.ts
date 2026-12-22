export interface SeasonMeta {
  id: number
  label: string
}

export const SEASONS: SeasonMeta[] = [
  { id: 17, label: "2026 Split 1" },
  { id: 18, label: "2026 Split 2" },
]

export const DEFAULT_SEASON = 18

export const isValidSeason = (value: unknown): value is number =>
  typeof value === "number" && SEASONS.some((season) => season.id === value)

export const seasonLabel = (id: number): string =>
  SEASONS.find((season) => season.id === id)?.label ?? `${id}`
