/**
 * Worker entry: same-origin JSON API over D1, static assets for everything
 * else, plus the cron trigger that refreshes the schedules from Liquipedia.
 */

import { getAllSchedules, getSchedule } from "./db.ts"
import { LEAGUE_KEYS } from "./parse.ts"
import { syncAll } from "./sync.ts"
import type { Env } from "./env.ts"

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  // Schedules change at most a few times a day; the cron refreshes them.
  "Cache-Control": "public, max-age=60, s-maxage=300",
}

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { ...JSON_HEADERS, ...(init.headers ?? {}) },
  })
}

function normalizeLeagueSlug(raw: string): string | null {
  const slug = raw.trim().toLowerCase()
  return (LEAGUE_KEYS as readonly string[]).includes(slug) ? slug : null
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/+$/, "")

  if (path === "/api/health") {
    const schedules = await getAllSchedules(env.DB)
    return json({ ok: true, leagues: Object.keys(schedules).length })
  }

  if (path === "/api/schedules") {
    if (request.method !== "GET") {
      return json({ error: "Method not allowed" }, { status: 405 })
    }
    return json(await getAllSchedules(env.DB))
  }

  const leagueMatch = path.match(/^\/api\/schedules\/([^/]+)$/)
  if (leagueMatch) {
    if (request.method !== "GET") {
      return json({ error: "Method not allowed" }, { status: 405 })
    }
    const league = normalizeLeagueSlug(leagueMatch[1])
    if (!league) {
      return json(
        { error: `Unknown league '${leagueMatch[1]}'` },
        { status: 404 }
      )
    }
    const schedule = await getSchedule(env.DB, league)
    if (!schedule) {
      return json(
        { error: `No schedule stored for '${league}'` },
        { status: 404 }
      )
    }
    return json(schedule)
  }

  if (path === "/api/sync") {
    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, { status: 405 })
    }
    if (!env.SYNC_TOKEN) {
      return json({ error: "SYNC_TOKEN is not configured" }, { status: 503 })
    }
    const auth = request.headers.get("Authorization") ?? ""
    const token = auth.replace(/^Bearer\s+/i, "")
    if (token !== env.SYNC_TOKEN) {
      return json({ error: "Unauthorized" }, { status: 401 })
    }

    try {
      const result = await syncAll(env)
      const failed = result.results.filter((r) => !r.ok)
      return json(result, { status: failed.length === 0 ? 200 : 207 })
    } catch (error) {
      return json(
        { error: error instanceof Error ? error.message : String(error) },
        { status: 502 }
      )
    }
  }

  return json({ error: "Not found" }, { status: 404 })
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return handleApi(request, env)
    }
    return env.ASSETS.fetch(request)
  },

  async scheduled(_controller, env, ctx): Promise<void> {
    ctx.waitUntil(
      syncAll(env).then((result) => {
        for (const league of result.results) {
          if (!league.ok) {
            console.error(`[sync] ${league.league} failed: ${league.error}`)
          }
        }
      })
    )
  },
} satisfies ExportedHandler<Env>
