import { useState, useEffect, useRef, useCallback } from "react"
import type { Match } from "@/types"
import type { MergeResult } from "@/lib/mediawiki"

export type SyncStatus = "idle" | "syncing" | "success" | "error"

interface UseLiquipediaSyncOptions {
  leagueId: string
  season: number
  matches: Match[]
  hasScoreChanges: boolean
  onUpdateMatches: (newMatches: Match[]) => void
}

export interface UseLiquipediaSyncReturn {
  isSyncing: boolean
  syncStatus: SyncStatus
  lastSyncTime: Date | null
  syncMessage: string | null
  autoSyncInterval: number
  pendingUpdate: MergeResult | null
  syncNow: (forceOverwrite?: boolean) => Promise<boolean>
  setAutoSyncInterval: (intervalSeconds: number) => void
  applyPendingUpdate: () => void
  dismissPendingUpdate: () => void
  resetSync: () => void
}

const STORAGE_KEY = "mpl-auto-sync"

export function useLiquipediaSync({
  leagueId,
  season,
  matches,
  hasScoreChanges,
  onUpdateMatches,
}: UseLiquipediaSyncOptions): UseLiquipediaSyncReturn {
  const [isSyncing, setIsSyncing] = useState<boolean>(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle")
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [pendingUpdate, setPendingUpdate] = useState<MergeResult | null>(null)

  const [autoSyncInterval, setAutoSyncIntervalState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved !== null) {
        const parsed = parseInt(saved, 10)
        return isNaN(parsed) || parsed < 0 ? 0 : parsed
      }
    } catch {
      // Storage unavailable
    }
    return 0
  })

  // Refs avoid stale closures in async callbacks and interval loops.
  const matchesRef = useRef(matches)
  const leagueIdRef = useRef(leagueId)
  const seasonRef = useRef(season)
  const hasScoreChangesRef = useRef(hasScoreChanges)
  const onUpdateMatchesRef = useRef(onUpdateMatches)

  useEffect(() => {
    matchesRef.current = matches
    leagueIdRef.current = leagueId
    seasonRef.current = season
    hasScoreChangesRef.current = hasScoreChanges
    onUpdateMatchesRef.current = onUpdateMatches
  })

  const activeAbortControllerRef = useRef<AbortController | null>(null)

  // Sync state belongs to one league. Callers invoke this when switching
  // leagues: discard any pending merge (built from the old fixtures) and abort
  // an in-flight request so it cannot write the old league's matches into the
  // new one.
  const resetSync = useCallback(() => {
    activeAbortControllerRef.current?.abort()
    setPendingUpdate(null)
    setSyncMessage(null)
    setSyncStatus("idle")
    setLastSyncTime(null)
    setIsSyncing(false)
  }, [])

  const setAutoSyncInterval = useCallback((intervalSeconds: number) => {
    const clamped = Math.max(0, intervalSeconds)
    setAutoSyncIntervalState(clamped)
    try {
      localStorage.setItem(STORAGE_KEY, String(clamped))
    } catch {
      // Storage unavailable
    }
  }, [])

  const syncNow = useCallback(
    async (forceOverwrite = false): Promise<boolean> => {
      if (activeAbortControllerRef.current) {
        activeAbortControllerRef.current.abort()
      }

      const abortController = new AbortController()
      activeAbortControllerRef.current = abortController

      setIsSyncing(true)
      setSyncStatus("syncing")
      setSyncMessage(null)

      try {
        // Lazy chunk: the parser is only imported when a sync is triggered.
        const { fetchMediaWikiLeague, mergeMatchesWithLive } =
          await import("@/lib/mediawiki")

        const targetLeague = leagueIdRef.current
        const remoteData = await fetchMediaWikiLeague(
          targetLeague,
          abortController.signal,
          seasonRef.current
        )

        // A league switch aborts this request; do not merge its fixtures into
        // whatever league is now selected.
        if (abortController.signal.aborted) return false

        const currentMatchesList = matchesRef.current
        const mergeResult = mergeMatchesWithLive(
          currentMatchesList,
          remoteData.matches
        )

        setLastSyncTime(new Date())

        // A mismatch between a local fixture and the live entry for the same
        // positional ID means upstream reordered or rescheduled matches. Never
        // write those scores; surface the problem so the user can re-import.
        if (mergeResult.conflicts.length > 0) {
          setPendingUpdate(null)
          setSyncStatus("error")
          setSyncMessage(
            `${mergeResult.conflicts.length} fixture(s) no longer match Liquipedia's schedule order. ` +
              `Scores were not applied. Reset to default or re-import the schedule to continue.`
          )
          return false
        }

        if (
          hasScoreChangesRef.current &&
          !forceOverwrite &&
          mergeResult.updatedCount > 0
        ) {
          setPendingUpdate(mergeResult)
          setSyncStatus("success")
          setSyncMessage(
            `${mergeResult.updatedCount} updated score(s) found on Liquipedia.`
          )
          return false
        }

        onUpdateMatchesRef.current(mergeResult.mergedMatches)
        setPendingUpdate(null)
        setSyncStatus("success")

        if (mergeResult.updatedCount > 0) {
          setSyncMessage(
            `Successfully synced ${mergeResult.updatedCount} updated match(es).`
          )
        } else {
          setSyncMessage("All match scores are up to date.")
        }

        return true
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          return false
        }

        const errMsg =
          err instanceof Error
            ? err.message
            : "Failed to connect to Liquipedia MediaWiki"

        setSyncStatus("error")
        setSyncMessage(errMsg)
        return false
      } finally {
        // A newer request (or a league-switch reset) may already own the
        // controller; only clear state that still belongs to this call.
        if (activeAbortControllerRef.current === abortController) {
          activeAbortControllerRef.current = null
          setIsSyncing(false)
        }
      }
    },
    []
  )

  const applyPendingUpdate = useCallback(() => {
    if (!pendingUpdate) return
    onUpdateMatchesRef.current(pendingUpdate.mergedMatches)
    setSyncMessage(
      `Applied ${pendingUpdate.updatedCount} match update(s) from Liquipedia.`
    )
    setPendingUpdate(null)
  }, [pendingUpdate])

  const dismissPendingUpdate = useCallback(() => {
    setPendingUpdate(null)
    setSyncMessage("Liquipedia updates dismissed. Custom scenario retained.")
  }, [])

  useEffect(() => {
    if (autoSyncInterval <= 0) return

    const timer = setInterval(() => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return
      }

      syncNow(false)
    }, autoSyncInterval * 1000)

    return () => {
      clearInterval(timer)
    }
  }, [autoSyncInterval, leagueId, season, syncNow])

  useEffect(() => {
    return () => {
      if (activeAbortControllerRef.current) {
        activeAbortControllerRef.current.abort()
      }
    }
  }, [])

  return {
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
  }
}
