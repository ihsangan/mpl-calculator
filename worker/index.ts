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
  // s-maxage is the Cloudflare edge TTL (5 minutes), max-age the browser's.
  "Cache-Control": "public, max-age=60, s-maxage=300",
}

const EDGE_CACHE_TTL = 300

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { ...JSON_HEADERS, ...(init.headers ?? {}) },
  })
}

/**
 * Serve a GET from the Cloudflare edge cache when possible.
 *
 * Worker-generated responses are not cached by the CDN on their own, so the
 * Cache API is used explicitly with a 5-minute TTL. Non-200 responses are
 * passed through and never stored.
 *
 * `key` is the cache key and is usually a fresh Request for the same URL, so
 * aliases and casing collapse onto one entry.
 */
async function edgeCached(
  key: Request,
  ctx: ExecutionContext,
  build: () => Promise<Response>
): Promise<Response> {
  const cache = caches.default

  const hit = await cache.match(key)
  if (hit) return hit

  const response = await build()
  if (response.status !== 200) return response

  const cacheable = new Response(response.body, response)
  cacheable.headers.set(
    "Cache-Control",
    `public, max-age=60, s-maxage=${EDGE_CACHE_TTL}`
  )
  ctx.waitUntil(cache.put(key, cacheable.clone()))
  return cacheable
}

/** Drop the cached schedule payloads so a sync shows up immediately. */
async function purgeScheduleCache(origin: string): Promise<void> {
  const cache = caches.default
  await Promise.all(
    ["/api/schedule", ...LEAGUE_KEYS.map((k) => `/api/schedule/${k}`)].map(
      (path) => cache.delete(new Request(`${origin}${path}`, { method: "GET" }))
    )
  )
}

/**
 * Purge every hostname the Worker serves, plus the caller's own origin.
 *
 * The Cache API key includes the origin, so a sync triggered from one domain
 * would otherwise leave the others serving the previous schedule for the full
 * TTL.
 */
async function purgeAllScheduleCaches(
  env: Env,
  callerOrigin?: string
): Promise<void> {
  const origins = new Set(
    env.CACHE_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  )
  if (callerOrigin) origins.add(callerOrigin)
  await Promise.all([...origins].map((origin) => purgeScheduleCache(origin)))
}

function normalizeLeagueSlug(raw: string): string | null {
  const slug = raw.trim().toLowerCase()
  return (LEAGUE_KEYS as readonly string[]).includes(slug) ? slug : null
}

async function handleApi(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url)
  // `/api/schedule` is the canonical path (it is what `_headers` preloads);
  // the older plural spelling stays as an alias so existing clients keep
  // working. Both spellings share one cache entry.
  const path = url.pathname
    .replace(/\/+$/, "")
    .replace(/^\/api\/schedules/, "/api/schedule")

  if (path === "/api/health") {
    const schedules = await getAllSchedules(env.DB)
    return json({ ok: true, leagues: Object.keys(schedules).length })
  }

  if (path === "/api/schedule") {
    if (request.method !== "GET") {
      return json({ error: "Method not allowed" }, { status: 405 })
    }
    return edgeCached(
      new Request(`${url.origin}${path}`, { method: "GET" }),
      ctx,
      async () => json(await getAllSchedules(env.DB))
    )
  }

  const leagueMatch = path.match(/^\/api\/schedule\/([^/]+)$/)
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
    return edgeCached(
      // Key on the normalised slug so `/api/schedule/ID` and `/api/schedule/id`
      // share one entry, which is the form `purgeScheduleCache` deletes.
      new Request(`${url.origin}/api/schedule/${league}`, { method: "GET" }),
      ctx,
      async () => {
        const schedule = await getSchedule(env.DB, league)
        if (!schedule) {
          return json(
            { error: `No schedule stored for '${league}'` },
            { status: 404 }
          )
        }
        return json(schedule)
      }
    )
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
      // Fresh data is already stored; drop the stale edge copies so the next
      // request does not serve up to five minutes of the previous schedule.
      ctx.waitUntil(purgeAllScheduleCaches(env, url.origin))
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
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return handleApi(request, env, ctx)
    }
    return env.ASSETS.fetch(request)
  },

  async scheduled(_controller, env, ctx): Promise<void> {
    ctx.waitUntil(
      syncAll(env).then(async (result) => {
        for (const league of result.results) {
          if (!league.ok) {
            console.error(`[sync] ${league.league} failed: ${league.error}`)
          }
        }
        await purgeAllScheduleCaches(env)
      })
    )
  },
} satisfies ExportedHandler<Env>
