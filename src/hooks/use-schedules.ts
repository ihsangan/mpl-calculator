import { useCallback, useEffect, useRef, useState } from "react"
import { DEFAULT_SEASON } from "@/seasons"
import type { ScheduleJson } from "@/types"

export type SchedulesStatus = "loading" | "ready" | "error"

export interface UseSchedulesReturn {
  /** Keyed by uppercase league ID (`ID`, `PH`, `MY`, `MCC`). */
  schedules: Record<string, ScheduleJson> | null
  status: SchedulesStatus
  error: string | null
  reload: () => void
}

const scheduleUrl = (season: number) =>
  season === DEFAULT_SEASON ? "/api/schedule" : `/api/schedule?season=${season}`

/**
 * Loads every league's schedule of one season from the Worker API; results are
 * cached per season so switching back does not refetch.
 */
export function useSchedules(
  season: number = DEFAULT_SEASON
): UseSchedulesReturn {
  const [cache, setCache] = useState<
    Record<number, Record<string, ScheduleJson>>
  >({})
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [attempt, setAttempt] = useState(0)
  const inflightRef = useRef<number | null>(null)
  const cached = cache[season]

  const reload = useCallback(() => {
    setCache((prev) => {
      const next = { ...prev }
      delete next[season]
      return next
    })
    setErrors((prev) => {
      const next = { ...prev }
      delete next[season]
      return next
    })
    setAttempt((n) => n + 1)
  }, [season])

  useEffect(() => {
    if (cached) return
    if (inflightRef.current === season) return

    const controller = new AbortController()
    inflightRef.current = season

    const load = async () => {
      try {
        // Same URL as `<link rel="preload" as="fetch">` in `_headers` for the
        // default season, so the browser reuses that response.
        const response = await fetch(scheduleUrl(season), {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        })
        if (!response.ok) {
          throw new Error(`Failed to load schedules (HTTP ${response.status})`)
        }
        const data = (await response.json()) as Record<string, ScheduleJson>
        if (controller.signal.aborted) return
        setCache((prev) => ({ ...prev, [season]: data }))
      } catch (err) {
        if (controller.signal.aborted) return
        const message = err instanceof Error ? err.message : String(err)
        setErrors((prev) => ({ ...prev, [season]: message }))
      } finally {
        if (inflightRef.current === season) inflightRef.current = null
      }
    }

    void load()
    return () => {
      controller.abort()
      if (inflightRef.current === season) inflightRef.current = null
    }
  }, [season, attempt, cached])

  const error = cached ? null : (errors[season] ?? null)

  return {
    schedules: cached ?? null,
    status: cached ? "ready" : error ? "error" : "loading",
    error,
    reload,
  }
}
