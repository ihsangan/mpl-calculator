#!/usr/bin/env node
/**
 * Trigger a schedule sync on the deployed Worker, replacing the old
 * `node liquipedia.ts` CLI. The Worker cron does this on match days; this is
 * the manual path.
 *
 * Env (from `.env` or the shell):
 *   SYNC_URL   base URL of the deployment, e.g. https://mpl.isan.eu.org
 *   SYNC_TOKEN bearer token matching the Worker's SYNC_TOKEN secret
 */

// Native Node .env loading without external dependencies
try {
  if (typeof process.loadEnvFile === "function") process.loadEnvFile()
} catch {
  // Ignored when .env is absent (e.g. CI)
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

  const response = await fetch(`${baseUrl}/api/sync`, {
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

  console.log(`Fetched ${body.fetched ?? 0} matches from Liquipedia`)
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
