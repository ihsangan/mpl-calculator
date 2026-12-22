import { useState, useMemo, useEffect, useRef } from "react"
import { LEAGUES } from "./leagues"
import { DEFAULT_SEASON, isValidSeason } from "./seasons"
import { getTeamsForLeague } from "./teams"
import type { LeagueConfig, Match, ScheduleJson } from "./types"
import {
  calculateStandings,
  getWeekFromId,
  isMatchPlayed,
} from "./lib/standings"
import { loadEloEngine, type SimulationMode } from "./lib/simulation"
import { useSimulation } from "./hooks/use-simulation"
import { useLiquipediaSync } from "./hooks/use-liquipedia-sync"
import { useSchedules } from "./hooks/use-schedules"
import { useTheme } from "./components/theme-provider"
import { Header } from "./components/header"
import { Footer } from "./components/footer"
import { StandingsTable } from "./components/standings/standings-table"
import { ProbabilitiesCard } from "./components/probabilities/probabilities-card"
import { RankScenariosCard } from "./components/probabilities/rank-scenarios-card"
import { ScheduleEditor } from "./components/schedule/schedule-editor"
import { NextMatchCard } from "./components/schedule/next-match-card"
import { Button } from "./components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./components/ui/alert-dialog"

const EMPTY_MATCHES: Match[] = []

const getLeagueFromUrl = (): string | null => {
  const slug = window.location.pathname.replace(/^\/+|\/+$/g, "").toUpperCase()
  return slug && LEAGUES[slug] ? slug : null
}

const getSeasonFromUrl = (): number | null => {
  const raw = new URLSearchParams(window.location.search).get("season")
  if (!raw) return null
  const parsed = parseInt(raw, 10)
  return isValidSeason(parsed) ? parsed : null
}

// Restore the week the user last viewed for a league/season, falling back to
// that league's current week. Shared by initial load, back/forward navigation,
// and the league switcher so all three paths restore the same value instead of
// clobbering the saved week with currentWeek.
const getSavedWeek = (
  season: number,
  leagueId: string,
  currentWeek: number
): number | "ALL" => {
  const saved = localStorage.getItem(`mpl-week-${season}-${leagueId}`)
  if (saved === "ALL") return "ALL"
  const parsed = saved ? parseInt(saved, 10) : NaN
  if (!isNaN(parsed) && parsed >= 1) return parsed
  return currentWeek
}

export default function App() {
  const [selectedLeague, setSelectedLeague] = useState<string>(() => {
    const fromUrl = getLeagueFromUrl()
    if (fromUrl) return fromUrl

    const saved = localStorage.getItem("mpl-league")
    return saved && LEAGUES[saved] ? saved : "ID"
  })

  const [selectedSeason, setSelectedSeason] = useState<number>(() => {
    const fromUrl = getSeasonFromUrl()
    if (fromUrl) return fromUrl

    const saved = localStorage.getItem("mpl-season")
    return saved !== null && isValidSeason(Number(saved))
      ? Number(saved)
      : DEFAULT_SEASON
  })

  const { schedules, status, error, reload } = useSchedules(selectedSeason)

  // Schedule fields fall back to empty values while the fetch is in flight so
  // the hooks below can be called unconditionally.
  const currentLeague = useMemo<LeagueConfig>(() => {
    const meta = LEAGUES[selectedLeague] ?? LEAGUES.ID
    const schedule: ScheduleJson | undefined = schedules?.[selectedLeague]
    return {
      ...meta,
      teams: getTeamsForLeague(meta.id, selectedSeason),
      leagueName: schedule?.LEAGUE_NAME ?? meta.name,
      currentWeek: schedule?.CURRENT_WEEK ?? 1,
      allMatches: schedule?.ALL_MATCHES ?? EMPTY_MATCHES,
    }
  }, [selectedLeague, selectedSeason, schedules])

  const [matches, setMatches] = useState<Match[]>([])
  // Week is remembered per league/season, so switching does not carry one
  // selection into another.
  const [selectedWeek, setSelectedWeek] = useState<number | "ALL">(() =>
    getSavedWeek(selectedSeason, selectedLeague, 1)
  )

  // Adopt the baseline whenever a league's schedule arrives or the
  // league/season changes. Tracked by array identity so an ordinary re-render
  // (or a score edit) does not reset the user's what-if scenario.
  const appliedBaselineRef = useRef<Match[] | null>(null)
  useEffect(() => {
    if (appliedBaselineRef.current === currentLeague.allMatches) return
    appliedBaselineRef.current = currentLeague.allMatches
    setMatches(JSON.parse(JSON.stringify(currentLeague.allMatches)))
    setSelectedWeek(
      getSavedWeek(selectedSeason, selectedLeague, currentLeague.currentWeek)
    )
  }, [currentLeague, selectedLeague, selectedSeason])

  const [iterations, setIterations] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const urlIter = params.get("iteration") || params.get("i")
    if (urlIter) {
      const parsed = parseInt(urlIter, 10)
      if (!isNaN(parsed) && parsed > 0) {
        // URL-supplied iterations are capped at 10,000
        return Math.min(parsed, 10000)
      }
    }
    return 1000
  })
  const [iterationsInput, setIterationsInput] = useState(iterations.toString())
  const [highIterationsPrompt, setHighIterationsPrompt] = useState<
    number | null
  >(null)
  const confirmHighIterationsRef = useRef<HTMLButtonElement>(null)
  const [simulationMode, setSimulationMode] =
    useState<SimulationMode>("uniform")

  // The ELO engine is a lazy chunk, fetched only after ELO mode is selected.
  const [teamElos, setTeamElos] = useState<Record<string, number> | undefined>(
    undefined
  )
  useEffect(() => {
    if (simulationMode !== "elo") return

    let cancelled = false
    loadEloEngine()
      .then((engine) => {
        if (cancelled) return
        setTeamElos(engine.calculateTeamElos(matches, currentLeague.teams))
      })
      .catch((error) => {
        // Ratings are display-only, so a failed chunk load degrades to the
        // fallback rating in the table instead of surfacing an error.
        console.error("Failed to load ELO engine for ratings:", error)
      })

    return () => {
      cancelled = true
    }
  }, [simulationMode, matches, currentLeague.teams])

  const { probabilities, isSimulating, triggerSimulation } = useSimulation({
    matches,
    teams: currentLeague.teams,
    iterations,
    mode: simulationMode,
    pointSystem: currentLeague.pointSystem,
  })

  useEffect(() => {
    const expectedPath = `/${selectedLeague.toLowerCase()}${selectedSeason === DEFAULT_SEASON ? "" : `?season=${selectedSeason}`}`
    if (window.location.pathname + window.location.search !== expectedPath) {
      window.history.replaceState(null, "", expectedPath)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const { theme } = useTheme()
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light")

  const standings = useMemo(
    () =>
      calculateStandings(
        matches,
        currentLeague.teams,
        currentLeague.pointSystem
      ),
    [matches, currentLeague.teams, currentLeague.pointSystem]
  )

  // Check if scores differ from official league schedule baseline.
  // Compared by match ID rather than array position, so a reordered import or
  // sync merge is not misreported as a score change (and vice versa).
  const hasScoreChanges = useMemo(() => {
    const initial = currentLeague.allMatches
    // No schedule yet (loading or failed fetch): nothing to compare against,
    // and reporting "changed" would silently stage every sync update.
    if (initial.length === 0) return false
    if (matches.length !== initial.length) return true

    const baseline = new Map(initial.map((m) => [m.id, m]))
    return matches.some((m) => {
      const initMatch = baseline.get(m.id)
      if (!initMatch) return true
      return m.scoreA !== initMatch.scoreA || m.scoreB !== initMatch.scoreB
    })
  }, [matches, currentLeague.allMatches])

  const {
    isSyncing,
    syncStatus,
    lastSyncTime,
    syncMessage,
    autoSyncInterval,
    pendingUpdate,
    syncNow,
    setAutoSyncInterval,
    applyPendingUpdate,
    dismissPendingUpdate,
    resetSync,
  } = useLiquipediaSync({
    leagueId: selectedLeague,
    season: selectedSeason,
    matches,
    hasScoreChanges,
    onUpdateMatches: setMatches,
  })

  // Handle browser back/forward navigation. Defined after the sync hook so a
  // league switch can clear sync state that belongs to the old league.
  useEffect(() => {
    const handlePopState = () => {
      const nextLeague = getLeagueFromUrl()
      const nextSeason = getSeasonFromUrl() ?? selectedSeason
      if (nextSeason !== selectedSeason) {
        resetSync()
        setSelectedSeason(nextSeason)
      }
      if (nextLeague && nextLeague !== selectedLeague) {
        const league = LEAGUES[nextLeague]
        if (!league) return
        resetSync()
        setSelectedLeague(nextLeague)
        const schedule = schedules?.[nextLeague]
        setSelectedWeek(
          getSavedWeek(nextSeason, nextLeague, schedule?.CURRENT_WEEK ?? 1)
        )
      }
    }

    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [selectedLeague, selectedSeason, resetSync, schedules])

  const allMatchesUnplayed = useMemo(() => {
    return matches.every((m) => !isMatchPlayed(m))
  }, [matches])

  const hasUnplayedMatch = useMemo(() => {
    return matches.some((m) => !isMatchPlayed(m))
  }, [matches])

  useEffect(() => {
    localStorage.setItem("mpl-league", selectedLeague)
  }, [selectedLeague])

  useEffect(() => {
    localStorage.setItem("mpl-season", String(selectedSeason))
  }, [selectedSeason])

  useEffect(() => {
    localStorage.setItem(
      `mpl-week-${selectedSeason}-${selectedLeague}`,
      String(selectedWeek)
    )
  }, [selectedWeek, selectedLeague, selectedSeason])

  useEffect(() => {
    const updateTheme = () => {
      const isDark = document.documentElement.classList.contains("dark")
      setResolvedTheme(isDark ? "dark" : "light")
    }

    updateTheme()

    const observer = new MutationObserver(updateTheme)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    })

    return () => observer.disconnect()
  }, [theme])

  const syncUrl = (leagueId: string, season: number) => {
    const base = `/${leagueId.toLowerCase()}`
    return season === DEFAULT_SEASON ? base : `${base}?season=${season}`
  }

  const handleLeagueChange = (leagueId: string) => {
    const league = LEAGUES[leagueId]
    if (!league) return
    resetSync()
    setSelectedLeague(leagueId)
    // Restore this league's own saved week instead of snapping to currentWeek,
    // which would overwrite the saved value via the persistence effect.
    setSelectedWeek(
      getSavedWeek(
        selectedSeason,
        leagueId,
        schedules?.[leagueId]?.CURRENT_WEEK ?? 1
      )
    )
    // Push new URL so browser history tracks league switches
    window.history.pushState(null, "", syncUrl(leagueId, selectedSeason))
  }

  const handleSeasonChange = (season: number) => {
    if (!isValidSeason(season) || season === selectedSeason) return
    resetSync()
    setSelectedSeason(season)
    setSelectedWeek(
      getSavedWeek(
        season,
        selectedLeague,
        schedules?.[selectedLeague]?.CURRENT_WEEK ?? 1
      )
    )
    window.history.pushState(null, "", syncUrl(selectedLeague, season))
  }

  const handleSimulate = () => {
    const parsed = parseInt(iterationsInput, 10)
    const clamped =
      isNaN(parsed) || parsed < 100 ? 100 : Math.min(parsed, 1000000)
    // Above 100K requires confirmation (heavy computation)
    if (clamped > 100000) {
      setHighIterationsPrompt(clamped)
      return
    }
    setIterations(clamped)
    setIterationsInput(String(clamped))
    triggerSimulation()
  }

  const handleConfirmHighIterations = () => {
    if (highIterationsPrompt === null) return
    setIterations(highIterationsPrompt)
    setIterationsInput(String(highIterationsPrompt))
    setHighIterationsPrompt(null)
    triggerSimulation()
  }

  const handleRejectHighIterations = () => {
    setIterations(100000)
    setIterationsInput(String(100000))
    setHighIterationsPrompt(null)
    triggerSimulation()
  }

  const handleScoreChange = (matchId: string, value: string) => {
    setMatches((prev) =>
      prev.map((m) => {
        if (m.id !== matchId) return m
        if (value === "unplayed") return { ...m, scoreA: 0, scoreB: 0 }
        const [scoreA, scoreB] = value.split("-").map(Number)
        return { ...m, scoreA, scoreB }
      })
    )
  }

  const handleResetToDefault = () => {
    setMatches(JSON.parse(JSON.stringify(currentLeague.allMatches)))
    setSelectedWeek(currentLeague.currentWeek)
  }

  const handleResetAllMatches = () => {
    const resetMatches = matches.map((m) => ({
      ...m,
      scoreA: 0,
      scoreB: 0,
    }))
    setMatches(resetMatches)
    setSelectedWeek(1)
  }

  const handleResetSelectedWeek = () => {
    if (selectedWeek === "ALL") return

    setMatches((prev) =>
      prev.map((match) =>
        getWeekFromId(match.id) === selectedWeek
          ? { ...match, scoreA: 0, scoreB: 0 }
          : match
      )
    )
  }

  const handleLoadMatches = (
    importedMatches: Match[],
    week?: number | "ALL"
  ) => {
    setMatches(importedMatches)
    if (week !== undefined) {
      setSelectedWeek(week)
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-200">
      <div className="mx-auto max-w-7xl space-y-8 p-4 md:p-8">
        <Header
          leagueName={currentLeague.leagueName}
          selectedLeague={selectedLeague}
          onLeagueChange={handleLeagueChange}
          selectedSeason={selectedSeason}
          onSeasonChange={handleSeasonChange}
          isSyncing={isSyncing}
          autoSyncInterval={autoSyncInterval}
          lastSyncTime={lastSyncTime}
          onSyncNow={() => syncNow()}
        />

        {status === "error" ? (
          <main className="flex flex-col items-center gap-3 rounded-xl border p-10 text-center">
            <h2 className="text-lg font-semibold">Could not load schedules</h2>
            <p className="max-w-md text-sm text-muted-foreground">
              {error ?? "The schedule API is unreachable."}
            </p>
            <Button type="button" onClick={reload}>
              Retry
            </Button>
          </main>
        ) : status === "loading" ? (
          <main className="flex flex-col items-center gap-3 rounded-xl border p-10 text-center">
            <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-sm text-muted-foreground">Loading schedules…</p>
          </main>
        ) : (
          <main className="grid grid-cols-1 gap-8 xl:grid-cols-12">
            <div className="space-y-8 xl:col-span-7">
              <StandingsTable
                standings={standings}
                teams={currentLeague.teams}
                probabilities={probabilities}
                resolvedTheme={resolvedTheme}
                leagueName={currentLeague.leagueName}
                pointSystem={currentLeague.pointSystem}
              />

              <ProbabilitiesCard
                standings={standings}
                teams={currentLeague.teams}
                probabilities={probabilities}
                isSimulating={isSimulating}
                iterations={iterations}
                iterationsInput={iterationsInput}
                simulationMode={simulationMode}
                teamElos={teamElos}
                onSimulationModeChange={setSimulationMode}
                onIterationsInputChange={setIterationsInput}
                onSimulate={handleSimulate}
                resolvedTheme={resolvedTheme}
                leagueName={currentLeague.leagueName}
              />

              <RankScenariosCard
                standings={standings}
                teams={currentLeague.teams}
                probabilities={probabilities}
                isSimulating={isSimulating}
                resolvedTheme={resolvedTheme}
                leagueName={currentLeague.leagueName}
                pointSystem={currentLeague.pointSystem}
              />
            </div>

            <div className="space-y-6 xl:col-span-5">
              {hasUnplayedMatch && (
                <NextMatchCard
                  matches={matches}
                  teams={currentLeague.teams}
                  resolvedTheme={resolvedTheme}
                />
              )}

              <ScheduleEditor
                leagueId={selectedLeague}
                season={selectedSeason}
                matches={matches}
                teams={currentLeague.teams}
                selectedWeek={selectedWeek}
                hasScoreChanges={hasScoreChanges}
                allMatchesUnplayed={allMatchesUnplayed}
                resolvedTheme={resolvedTheme}
                isSyncing={isSyncing}
                syncStatus={syncStatus}
                syncMessage={syncMessage}
                lastSyncTime={lastSyncTime}
                autoSyncInterval={autoSyncInterval}
                pendingUpdate={pendingUpdate}
                iterations={iterations}
                onWeekChange={setSelectedWeek}
                onScoreChange={handleScoreChange}
                onResetToDefault={handleResetToDefault}
                onResetAll={handleResetAllMatches}
                onResetWeek={handleResetSelectedWeek}
                onLoadMatches={handleLoadMatches}
                onLoadIterations={(val) => {
                  // Imported files carry arbitrary values; apply the same
                  // 100–1,000,000 bounds and confirmation gate as manual input.
                  const raw = Number(val)
                  const clamped = Number.isFinite(raw)
                    ? Math.max(100, Math.min(Math.floor(raw), 1000000))
                    : 1000
                  if (clamped > 100000) {
                    setHighIterationsPrompt(clamped)
                    return
                  }
                  setIterations(clamped)
                  setIterationsInput(String(clamped))
                }}
                onSyncNow={syncNow}
                onAutoSyncIntervalChange={setAutoSyncInterval}
                onApplyPendingUpdate={applyPendingUpdate}
                onDismissPendingUpdate={dismissPendingUpdate}
              />
            </div>
          </main>
        )}

        <Footer />

        <AlertDialog
          open={highIterationsPrompt !== null}
          onOpenChange={(open) => {
            if (!open) setHighIterationsPrompt(null)
          }}
        >
          <AlertDialogContent
            size="sm"
            // Focus "Continue" instead of Radix's default (the Cancel
            // button), so a repeated Enter confirms the high iteration
            // count rather than silently falling back to 100k.
            onOpenAutoFocus={(e) => {
              e.preventDefault()
              confirmHighIterationsRef.current?.focus()
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Run heavy simulation?</AlertDialogTitle>
              <AlertDialogDescription>
                {highIterationsPrompt?.toLocaleString()} iterations is a heavy
                computation and may take a while. Continue, or use 100,000
                iterations instead?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={handleRejectHighIterations}>
                Use 100,000
              </AlertDialogCancel>
              <AlertDialogAction
                ref={confirmHighIterationsRef}
                onClick={handleConfirmHighIterations}
              >
                Continue
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}
