import type { Match, Team, Probability } from "../types"
import { calculateStandings, isMatchPlayed } from "./standings"

export type SimulationMode = "uniform" | "elo"

/** Injected so the ELO module stays out of the entry and worker bundles. */
export interface EloEngine {
  calculateTeamElos: (matches: Match[], teams: Team[]) => Record<string, number>
  simulateBo3Match: (
    eloA: number,
    eloB: number
  ) => { scoreA: number; scoreB: number }
}

/** Dynamic import keeps `./elo` in its own chunk. */
export const loadEloEngine = (): Promise<EloEngine> => import("./elo")

const POSSIBLE_SCORES = [
  { a: 2, b: 0 },
  { a: 2, b: 1 },
  { a: 1, b: 2 },
  { a: 0, b: 2 },
]

/**
 * Maximum number of competitors that can finish with at least `tMin` match
 * wins, where `tMin` is the target's tally after losing every remaining match.
 *
 * Baseball Elimination network flow: each remaining match has capacity 1 and
 * credits one winner, so mutual opponents cannot both be counted. The target
 * loses all remaining matches (so its matches only credit the opponent), and
 * non-subset teams have no edge to the sink. The answer is the largest
 * feasible subset plus competitors already at or above `tMin`.
 *
 * A competitor who can only tie `tMin` counts only when `tieBreakViable`
 * proves it out-ranks the target on game difference; otherwise it must clear
 * `tMin + 1`. Keeps the bound sound without constructing ties the target wins.
 */
function maxCompetitorsReachingWins(
  targetTeamId: string,
  tMin: number,
  teams: Team[],
  baseWins: Map<string, number>,
  unplayed: Match[],
  tieBreakViable?: Map<string, boolean>
): number {
  const candidates: Array<{ id: string; needed: number }> = []
  let already = 0

  for (const u of teams) {
    if (u.id === targetTeamId) continue
    const uWins = baseWins.get(u.id) ?? 0
    const uRem = unplayed.filter(
      (m) => m.teamA === u.id || m.teamB === u.id
    ).length
    // Viable competitors count at a tie (tMin); others must strictly exceed.
    const threshold =
      tieBreakViable && !(tieBreakViable.get(u.id) ?? false) ? tMin + 1 : tMin
    if (uWins >= threshold) {
      already += 1
      continue
    }
    if (uWins + uRem >= threshold) {
      candidates.push({ id: u.id, needed: threshold - uWins })
    }
  }

  if (candidates.length === 0) return already

  const M = unplayed.length
  const teamIdx = new Map(teams.map((t, i) => [t.id, i]))
  const S = 0
  const T = M + teams.length + 1

  function canSubsetAchieve(
    subset: Array<{ id: string; needed: number }>
  ): boolean {
    const totalNeeded = subset.reduce((acc, c) => acc + c.needed, 0)
    const cap: number[][] = Array.from({ length: T + 1 }, () =>
      Array(T + 1).fill(0)
    )
    const adj: number[][] = Array.from({ length: T + 1 }, () => [])

    function addEdge(u: number, v: number, c: number) {
      cap[u][v] += c
      adj[u].push(v)
      adj[v].push(u)
    }

    unplayed.forEach((m, i) => {
      const mNode = 1 + i
      addEdge(S, mNode, 1)
      // The target always loses, so its matches can only credit the opponent.
      if (m.teamA !== targetTeamId) {
        const uIdx = teamIdx.get(m.teamA)
        if (uIdx !== undefined) addEdge(mNode, M + 1 + uIdx, 1)
      }
      if (m.teamB !== targetTeamId) {
        const vIdx = teamIdx.get(m.teamB)
        if (vIdx !== undefined) addEdge(mNode, M + 1 + vIdx, 1)
      }
    })

    // Only subset teams need wins. Everyone else gets no sink edge, because a
    // win for them cannot help the subset reach `tMin`.
    const subsetMap = new Map(subset.map((c) => [c.id, c.needed]))
    teams.forEach((t, i) => {
      const neededWins = subsetMap.get(t.id)
      if (neededWins !== undefined) {
        addEdge(M + 1 + i, T, neededWins)
      }
    })

    let flow = 0
    while (true) {
      const parent = Array(T + 1).fill(-1)
      const queue = [S]
      parent[S] = S
      while (queue.length > 0 && parent[T] === -1) {
        const u = queue.shift()!
        for (const v of adj[u]) {
          if (parent[v] === -1 && cap[u][v] > 0) {
            parent[v] = u
            queue.push(v)
          }
        }
      }
      if (parent[T] === -1) break

      let push = Infinity
      for (let v = T; v !== S; v = parent[v]) {
        const u = parent[v]
        push = Math.min(push, cap[u][v])
      }
      for (let v = T; v !== S; v = parent[v]) {
        const u = parent[v]
        cap[u][v] -= push
        cap[v][u] += push
      }
      flow += push
    }

    return flow >= totalNeeded
  }

  function* combinations<T>(
    arr: T[],
    k: number,
    start = 0,
    current: T[] = []
  ): Generator<T[]> {
    if (current.length === k) {
      yield current
      return
    }
    for (let i = start; i < arr.length; i++) {
      yield* combinations(arr, k, i + 1, [...current, arr[i]])
    }
  }

  for (let size = candidates.length; size >= 1; size--) {
    for (const sub of combinations(candidates, size)) {
      if (canSubsetAchieve(sub)) {
        return already + size
      }
    }
  }

  return already
}

/**
 * Sound outer bounds on each team's final regular-season rank: guaranteed to
 * contain the true best/worst achievable rank. Standard-system worst rank uses
 * network flow so mutual opponents are not both counted as winners.
 */
export const computeCertifiedRankBounds = (
  teams: Team[],
  matches: Match[],
  pointSystem: "standard" | "three_point" = "standard"
): Record<string, { bestRank: number; worstRank: number }> => {
  const played = matches.filter((m) => isMatchPlayed(m))
  const unplayed = matches.filter((m) => !isMatchPlayed(m))
  const base = calculateStandings(played, teams, pointSystem)

  const primaryOf = (id: string): number => {
    const row = base.find((r) => r.id === id)
    if (!row) return 0
    return pointSystem === "three_point" ? row.pts : row.matchW
  }

  const baseWins = new Map(base.map((r) => [r.id, r.matchW]))
  const baseDiff = new Map(base.map((r) => [r.id, r.diff]))
  const maxGainPerMatch = pointSystem === "three_point" ? 3 : 1

  const remaining: Record<string, number> = {}
  teams.forEach((t) => {
    remaining[t.id] = 0
  })
  unplayed.forEach((m) => {
    if (remaining[m.teamA] !== undefined) remaining[m.teamA] += 1
    if (remaining[m.teamB] !== undefined) remaining[m.teamB] += 1
  })

  // Target's worst case is losing every remaining game 0-2; a competitor's best
  // case is winning its required games 2-0 and losing the rest 1-2. Ties on
  // BOTH wins and game difference count as viable: head-to-head cycles in
  // multi-team ties, so treating them as certain would overstate bestRank.
  const viabilityFor = (targetId: string): Map<string, boolean> => {
    const map = new Map<string, boolean>()
    const tMin = primaryOf(targetId)
    const tWorstDiff = (baseDiff.get(targetId) ?? 0) - 2 * remaining[targetId]
    for (const u of teams) {
      if (u.id === targetId) continue
      const uWins = baseWins.get(u.id) ?? 0
      const neededWins = Math.max(0, tMin - uWins)
      const uBestDiff =
        (baseDiff.get(u.id) ?? 0) + 3 * neededWins - remaining[u.id]
      map.set(u.id, uBestDiff >= tWorstDiff)
    }
    return map
  }

  // A competitor whose minimum wins exceed the target's maximum is certainly
  // above, as is one that ties it with strictly better worst-case game diff.
  // Equal wins AND equal diff is never counted (head-to-head is ambiguous).
  const guaranteedAboveFor = (tId: string): number => {
    let count = 0
    const tMax = primaryOf(tId) + remaining[tId] * maxGainPerMatch
    const tBestDiff = (baseDiff.get(tId) ?? 0) + 2 * remaining[tId]
    for (const u of teams) {
      if (u.id === tId) continue
      const uMin = primaryOf(u.id)
      if (uMin > tMax) {
        count += 1
      } else if (
        pointSystem === "standard" &&
        uMin === tMax &&
        (baseDiff.get(u.id) ?? 0) - 2 * remaining[u.id] > tBestDiff
      ) {
        count += 1
      }
    }
    return count
  }

  const bounds: Record<string, { bestRank: number; worstRank: number }> = {}

  teams.forEach((t) => {
    const tMin = primaryOf(t.id)

    const guaranteedAbove = guaranteedAboveFor(t.id)

    let worstRank: number
    if (pointSystem === "standard" && unplayed.length > 0) {
      const maxCompetitors = maxCompetitorsReachingWins(
        t.id,
        tMin,
        teams,
        baseWins,
        unplayed,
        viabilityFor(t.id)
      )
      worstRank = 1 + maxCompetitors
    } else {
      let maybeAbove = 0
      teams.forEach((u) => {
        if (u.id === t.id) return
        const uMin = primaryOf(u.id)
        const uMax = uMin + remaining[u.id] * maxGainPerMatch
        if (uMax >= tMin) maybeAbove += 1
      })
      worstRank = 1 + maybeAbove
    }

    bounds[t.id] = {
      bestRank: 1 + guaranteedAbove,
      worstRank,
    }
  })

  return bounds
}

interface SimulationStats {
  [teamId: string]: {
    top2: number
    lowerBracket: number
    eliminated: number
  }
}

const createStats = (teams: Team[]): SimulationStats => {
  const stats: SimulationStats = {}
  teams.forEach((t) => {
    stats[t.id] = { top2: 0, lowerBracket: 0, eliminated: 0 }
  })
  return stats
}

interface EloSimulation {
  ratings: Record<string, number>
  simulate: (eloA: number, eloB: number) => { scoreA: number; scoreB: number }
}

const prepareEloSimulation = (
  mode: SimulationMode,
  played: Match[],
  teams: Team[],
  engine: EloEngine | null | undefined
): EloSimulation | null => {
  if (mode !== "elo" || !engine) return null
  return {
    ratings: engine.calculateTeamElos(played, teams),
    simulate: engine.simulateBo3Match,
  }
}

/** Shared by the sync and chunked entry points so results stay identical. */
const accumulateIterations = (
  count: number,
  stats: SimulationStats,
  played: Match[],
  unplayed: Match[],
  teams: Team[],
  mode: SimulationMode,
  eloSimulation: EloSimulation | null,
  pointSystem: "standard" | "three_point"
): void => {
  const unplayedLen = unplayed.length
  const possibleLen = POSSIBLE_SCORES.length

  for (let i = 0; i < count; i++) {
    const simMatches: Match[] = new Array(unplayedLen)
    for (let j = 0; j < unplayedLen; j++) {
      const uMatch = unplayed[j]
      let scoreA = 0
      let scoreB = 0

      if (mode === "elo" && eloSimulation) {
        const eloA = eloSimulation.ratings[uMatch.teamA] ?? 1500
        const eloB = eloSimulation.ratings[uMatch.teamB] ?? 1500
        const simRes = eloSimulation.simulate(eloA, eloB)
        scoreA = simRes.scoreA
        scoreB = simRes.scoreB
      } else {
        const score = POSSIBLE_SCORES[Math.floor(Math.random() * possibleLen)]
        scoreA = score.a
        scoreB = score.b
      }

      simMatches[j] = {
        id: uMatch.id,
        teamA: uMatch.teamA,
        teamB: uMatch.teamB,
        scoreA,
        scoreB,
      }
    }

    const simStandings = calculateStandings(
      [...played, ...simMatches],
      teams,
      pointSystem
    )
    simStandings.forEach((team, index) => {
      const rank = index + 1
      if (rank <= 2) {
        stats[team.id].top2++
      } else if (rank <= 6) {
        stats[team.id].lowerBracket++
      } else {
        stats[team.id].eliminated++
      }
    })
  }
}

const buildResult = (
  stats: SimulationStats,
  teams: Team[],
  matches: Match[],
  iterations: number,
  pointSystem: "standard" | "three_point"
): Record<string, Probability> => {
  const bounds = computeCertifiedRankBounds(teams, matches, pointSystem)

  const result: Record<string, Probability> = {}
  Object.keys(stats).forEach((id) => {
    const { top2, lowerBracket, eliminated } = stats[id]
    const { bestRank, worstRank } = bounds[id] ?? {
      bestRank: teams.length,
      worstRank: 1,
    }
    const top2Pct = (top2 / iterations) * 100
    const lowerPct = (lowerBracket / iterations) * 100
    const totalPlayoffPct = top2Pct + lowerPct
    const elimPct = (eliminated / iterations) * 100

    result[id] = {
      top2: top2Pct.toFixed(2),
      playoffs: lowerPct.toFixed(2),
      totalPlayoffs: totalPlayoffPct.toFixed(2),
      eliminated: elimPct.toFixed(2),
      // Certainty needs both the certified rank bound and full agreement in
      // the counts, so a bug in either path cannot assert it silently.
      top2Clinched: iterations > 0 && worstRank <= 2 && top2 === iterations,
      playoffsClinched:
        iterations > 0 && worstRank <= 6 && top2 + lowerBracket === iterations,
      eliminatedOut:
        iterations > 0 && bestRank > 6 && eliminated === iterations,
      bestRank,
      worstRank,
    }
  })

  return result
}

export const runMonteCarloSimulation = (
  matches: Match[],
  teams: Team[],
  iterations: number,
  mode: SimulationMode = "uniform",
  pointSystem: "standard" | "three_point" = "standard",
  eloEngine?: EloEngine | null
): Record<string, Probability> => {
  const stats = createStats(teams)

  const played = matches.filter((m) => isMatchPlayed(m))
  const unplayed = matches.filter((m) => !isMatchPlayed(m))

  if (unplayed.length === 0) {
    const finalStandings = calculateStandings(matches, teams, pointSystem)
    const result: Record<string, Probability> = {}
    finalStandings.forEach((team, idx) => {
      const rank = idx + 1
      const isTop2 = rank <= 2
      const isLower = rank > 2 && rank <= 6
      const isElim = rank > 6
      result[team.id] = {
        top2: isTop2 ? "100.00" : "0.00",
        playoffs: isLower ? "100.00" : "0.00",
        totalPlayoffs: isTop2 || isLower ? "100.00" : "0.00",
        eliminated: isElim ? "100.00" : "0.00",
        top2Clinched: isTop2,
        playoffsClinched: isTop2 || isLower,
        eliminatedOut: isElim,
        bestRank: rank,
        worstRank: rank,
      }
    })
    return result
  }

  if (mode === "elo" && !eloEngine) {
    throw new Error(
      "ELO mode requires an ELO engine; load it with loadEloEngine() first"
    )
  }
  const eloSimulation = prepareEloSimulation(mode, played, teams, eloEngine)

  accumulateIterations(
    iterations,
    stats,
    played,
    unplayed,
    teams,
    mode,
    eloSimulation,
    pointSystem
  )

  return buildResult(stats, teams, matches, iterations, pointSystem)
}

/**
 * Main-thread fallback: runs the same iterations in slices, yielding between
 * them so the UI stays responsive and `shouldCancel` can abandon an obsolete
 * run. Returns `null` if cancelled before completing.
 */
export const runMonteCarloSimulationAsync = async (
  matches: Match[],
  teams: Team[],
  iterations: number,
  mode: SimulationMode = "uniform",
  pointSystem: "standard" | "three_point" = "standard",
  options: { chunkSize?: number; shouldCancel?: () => boolean } = {}
): Promise<Record<string, Probability> | null> => {
  const { chunkSize = 250, shouldCancel } = options

  const played = matches.filter((m) => isMatchPlayed(m))
  const unplayed = matches.filter((m) => !isMatchPlayed(m))

  if (unplayed.length === 0) {
    return runMonteCarloSimulation(matches, teams, 0, mode, pointSystem)
  }

  // After the early return, so a finished season never loads the ELO chunk.
  const eloEngine = mode === "elo" ? await loadEloEngine() : null
  const eloSimulation = prepareEloSimulation(mode, played, teams, eloEngine)

  const stats = createStats(teams)

  let completed = 0
  while (completed < iterations) {
    if (shouldCancel?.()) return null

    const slice = Math.min(chunkSize, iterations - completed)
    accumulateIterations(
      slice,
      stats,
      played,
      unplayed,
      teams,
      mode,
      eloSimulation,
      pointSystem
    )
    completed += slice

    await new Promise((resolve) => setTimeout(resolve, 0))
  }

  if (shouldCancel?.()) return null

  return buildResult(stats, teams, matches, iterations, pointSystem)
}
