import { useCallback, useEffect, useRef, useState } from "react"
import type { ScheduleJson } from "@/types"

export type SchedulesStatus = "loading" | "ready" | "error"

export interface UseSchedulesReturn {
  /** Keyed by uppercase league ID (`ID`, `PH`, `MY`, `MCC`). */
  schedules: Record<string, ScheduleJson> | null
  status: SchedulesStatus
  error: string | null
  reload: () => void
}

/**
 * Load every league's schedule once from the Worker API.
 *
 * There is no polling: freshness comes from the Worker's cron trigger, which
 * refreshes D1 from Liquipedia. The in-app "Live Sync" button remains the
 * manual refresh path for the currently selected league.
 */
export function useSchedules(): UseSchedulesReturn {
  const [schedules, setSchedules] = useState<Record<
    string,
    ScheduleJson
  > | null>(null)
  const [status, setStatus] = useState<SchedulesStatus>("loading")
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const abortRef = useRef<AbortController | null>(null)

  const reload = useCallback(() => {
    setStatus("loading")
    setError(null)
    setAttempt((n) => n + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    abortRef.current = controller

    const load = async () => {
      try {
        // Same URL as the `<link rel="preload" as="fetch">` in `_headers`, so
        // the browser reuses that response instead of fetching twice.
        const response = await fetch("/api/schedule", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        })
        if (!response.ok) {
          throw new Error(`Failed to load schedules (HTTP ${response.status})`)
        }
        const data = (await response.json()) as Record<string, ScheduleJson>
        if (controller.signal.aborted) return
        setSchedules(data)
        setStatus("ready")
      } catch (err) {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : String(err))
        setStatus("error")
      }
    }

    void load()
    return () => controller.abort()
  }, [attempt])

  useEffect(() => () => abortRef.current?.abort(), [])

  return { schedules, status, error, reload }
}
