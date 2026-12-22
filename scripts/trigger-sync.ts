#!/usr/bin/env node
/**
 * Manual sync trigger on the deployed Worker.
 *
 * Env (from `.env` or the shell):
 *   SYNC_URL   base URL of the deployment, e.g. https://mpl.isan.eu.org
 *   SYNC_TOKEN bearer token matching the Worker's SYNC_TOKEN secret
 *
 * Optional argument: `--season=17` (defaults to the current season).
 */

// Native Node .env loading; absent in CI is fine.
try {
  if (typeof process.loadEnvFile === "function") process.loadEnvFile()
} catch {
  // No .env file
}

interface LeagueSyncResult {
  league: string
  ok: boolean
  matches?: number
  currentWeek?: number
  error?: string
}

interface SyncResponse {
  fetched?: number
  results?: LeagueSyncResult[]
  error?: string
}

async function main() {
  const baseUrl = (process.env.SYNC_URL || "").replace(/\/+$/, "")
  const token = process.env.SYNC_TOKEN || ""

  if (!baseUrl) {
    console.error("Error: SYNC_URL is required (e.g. https://mpl.isan.eu.org).")
    process.exit(1)
  }
  if (!token) {
    console.error(
      "Error: SYNC_TOKEN is required. It must match the Worker secret."
    )
    process.exit(1)
  }

  const seasonArg = process.argv
    .find((arg) => arg.startsWith("--season="))
    ?.split("=")[1]
  const syncUrl = new URL(`${baseUrl}/api/sync`)
  if (seasonArg) {
    if (!/^\d+$/.test(seasonArg)) {
      console.error(`Error: invalid --season '${seasonArg}'.`)
      process.exit(1)
    }
    syncUrl.searchParams.set("season", seasonArg)
  }

  const response = await fetch(syncUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  })

  const body = (await response.json().catch(() => null)) as SyncResponse | null

  if (!body) {
    console.error(`Sync failed: HTTP ${response.status} (no JSON body)`)
    process.exit(1)
  }
  if (body.error) {
    console.error(`Sync failed: ${body.error}`)
    process.exit(1)
  }

  const seasonLabel = seasonArg ? `season ${seasonArg}` : "current season"
  console.log(
    `Fetched ${body.fetched ?? 0} matches from Liquipedia (${seasonLabel})`
  )
  for (const league of body.results ?? []) {
    if (league.ok) {
      console.log(
        `  ${league.league.toUpperCase().padEnd(4)} ${String(league.matches ?? 0).padStart(3)} matches, week ${league.currentWeek}`
      )
    } else {
      console.error(
        `  ${league.league.toUpperCase().padEnd(4)} FAILED: ${league.error}`
      )
    }
  }

  if ((body.results ?? []).some((league) => !league.ok)) process.exit(1)
}

main().catch((error) => {
  console.error(
    `Fatal Error: ${error instanceof Error ? error.message : error}`
  )
  process.exit(1)
})
