import type { Match, Team } from "../types"
import { isMatchPlayed, sortMatchesById } from "./standings"

export const DEFAULT_INITIAL_ELO = 1500
export const DEFAULT_K_FACTOR = 32

/**
 * ELO is path-dependent, so matches are sorted by date with the schedule's
 * week/day/match order as tiebreaker; undated matches fall back to that order.
 */
export function sortMatchesChronologically(matches: Match[]): Match[] {
  const byId = sortMatchesById(matches)
  const idOrder = new Map(byId.map((m, idx) => [m.id, idx]))

  return [...matches].sort((a, b) => {
    const aTime = a.date ? new Date(a.date).getTime() : NaN
    const bTime = b.date ? new Date(b.date).getTime() : NaN
    const aValid = !isNaN(aTime)
    const bValid = !isNaN(bTime)

    if (aValid && bValid && aTime !== bTime) return aTime - bTime
    // A dated match is placed before an undated one so known kickoff times win.
    if (aValid !== bValid) return aValid ? -1 : 1

    return (idOrder.get(a.id) ?? 0) - (idOrder.get(b.id) ?? 0)
  })
}

export function calculateWinProbability(eloA: number, eloB: number): number {
  return 1 / (1 + Math.pow(10, (eloB - eloA) / 400))
}

export function calculateTeamElos(
  matches: Match[],
  teams: Team[],
  initialRating: number = DEFAULT_INITIAL_ELO,
  kFactor: number = DEFAULT_K_FACTOR
): Record<string, number> {
  const elos: Record<string, number> = {}

  teams.forEach((t) => {
    elos[t.id] = initialRating
  })

  const playedMatches = sortMatchesChronologically(
    matches.filter((m) => isMatchPlayed(m))
  )

  for (const match of playedMatches) {
    const eloA = elos[match.teamA] ?? initialRating
    const eloB = elos[match.teamB] ?? initialRating

    const expectedA = calculateWinProbability(eloA, eloB)
    const expectedB = 1 - expectedA

    const actualA = match.scoreA > match.scoreB ? 1 : 0
    const actualB = match.scoreB > match.scoreA ? 1 : 0

    // Sweep multiplier: 2-0 / 0-2 gives 1.2x ELO shift, 2-1 / 1-2 gives 1.0x
    const isSweep = Math.abs(match.scoreA - match.scoreB) === 2
    const multiplier = isSweep ? 1.2 : 1.0

    elos[match.teamA] = Math.round(
      eloA + kFactor * multiplier * (actualA - expectedA)
    )
    elos[match.teamB] = Math.round(
      eloB + kFactor * multiplier * (actualB - expectedB)
    )
  }

  return elos
}

/** Bo3 outcome by game-by-game Bernoulli sampling. */
export function simulateBo3Match(
  eloA: number,
  eloB: number
): { scoreA: number; scoreB: number } {
  const pA = calculateWinProbability(eloA, eloB)

  let scoreA = 0
  let scoreB = 0

  while (scoreA < 2 && scoreB < 2) {
    if (Math.random() < pA) {
      scoreA++
    } else {
      scoreB++
    }
  }

  return { scoreA, scoreB }
}
