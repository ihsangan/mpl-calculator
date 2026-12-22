import { getAllSchedules, getSchedule, getScheduleVersion } from "./db.ts"
import {
  DEFAULT_SEASON,
  LEAGUE_KEYS,
  LiquipediaHttpError,
  SEASON_KEYS,
  seasonFromSplit,
} from "./parse.ts"
import { syncAll } from "./sync.ts"
import { fetchUnblockInfo } from "./unblock.ts"
import type { Env } from "./env.ts"

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  // max-age is the browser TTL, s-maxage the edge TTL.
  "Cache-Control": "public, max-age=60, s-maxage=300",
}

const EDGE_CACHE_TTL = 300

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { ...JSON_HEADERS, ...(init.headers ?? {}) },
  })
}

/** Plain text, never cached and never sniffed as HTML (third-party content). */
function text(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  })
}

/**
 * Serve a GET from the Cloudflare edge cache when possible.
 *
 * Worker-generated responses are not cached by the CDN on their own, so the
 * Cache API is used explicitly. Non-200 responses are passed through and never
 * stored.
 *
 * `key` is the cache key: a Request for the normalised path plus a `v` query
 * carrying the schedule version. A sync bumps that version, so every origin
 * starts on fresh keys without needing to delete other zones' entries.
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

function normalizeLeagueSlug(raw: string): string | null {
  const slug = raw.trim().toLowerCase()
  return (LEAGUE_KEYS as readonly string[]).includes(slug) ? slug : null
}

/** `season` query: absent = current season, anything outside SEASON_KEYS = null. */
function parseSeason(url: URL): number | null {
  const raw = url.searchParams.get("season")
  if (!raw) return DEFAULT_SEASON
  const season = parseInt(raw, 10)
  return (SEASON_KEYS as readonly number[]).includes(season) ? season : null
}

/**
 * Sync uses `split` (`2026-1` / `2026-2`); `season=17` stays accepted so older
 * callers do not break. Absent = current season; unknown = null.
 */
function parseSyncSeason(url: URL): number | null {
  const split = url.searchParams.get("split")
  if (split !== null) return seasonFromSplit(split)
  return parseSeason(url)
}

async function handleApi(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url)
  // `/api/schedule` is canonical; the older plural alias shares one cache entry.
  const path = url.pathname
    .replace(/\/+$/, "")
    .replace(/^\/api\/schedules/, "/api/schedule")

  if (path === "/api/health") {
    const schedules = await getAllSchedules(env.DB)
    return json({
      ok: true,
      leagues: Object.keys(schedules).length,
      seasons: SEASON_KEYS,
    })
  }

  if (path === "/api/schedule") {
    if (request.method !== "GET") {
      return json({ error: "Method not allowed" }, { status: 405 })
    }
    const season = parseSeason(url)
    if (season === null) {
      return json(
        { error: `Unknown season '${url.searchParams.get("season")}'` },
        { status: 404 }
      )
    }
    return edgeCached(
      new Request(
        `${url.origin}${path}?v=${await getScheduleVersion(env.DB)}&season=${season}`
      ),
      ctx,
      async () => json(await getAllSchedules(env.DB, season))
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
    const season = parseSeason(url)
    if (season === null) {
      return json(
        { error: `Unknown season '${url.searchParams.get("season")}'` },
        { status: 404 }
      )
    }
    return edgeCached(
      new Request(
        `${url.origin}/api/schedule/${league}?v=${await getScheduleVersion(env.DB)}&season=${season}`
      ),
      ctx,
      async () => {
        const schedule = await getSchedule(env.DB, league, season)
        if (!schedule) {
          return json(
            { error: `No schedule stored for '${league}'@${season}` },
            { status: 404 }
          )
        }
        return json(schedule)
      }
    )
  }

  if (path === "/api/unblock") {
    if (request.method !== "GET") {
      return json({ error: "Method not allowed" }, { status: 405 })
    }
    try {
      const { status, body } = await fetchUnblockInfo()
      return text(body, status)
    } catch (error) {
      return text(
        `Could not reach Liquipedia: ${error instanceof Error ? error.message : String(error)}`,
        502
      )
    }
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

    const season = parseSyncSeason(url)
    if (season === null) {
      const raw =
        url.searchParams.get("split") ?? url.searchParams.get("season")
      return json({ error: `Unknown split/season '${raw}'` }, { status: 404 })
    }

    try {
      const result = await syncAll(env, season)
      const failed = result.results.filter((r) => !r.ok)
      return json(result, { status: failed.length === 0 ? 200 : 207 })
    } catch (error) {
      // 429 means Liquipedia blocked this Worker's egress IP; point at unblock.
      if (error instanceof LiquipediaHttpError && error.status === 429) {
        return json(
          {
            error: "Liquipedia rate limited this Worker",
            status: 429,
            unblock: "/api/unblock",
          },
          { status: 429 }
        )
      }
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
      syncAll(env).then(
        async (result) => {
          for (const league of result.results) {
            if (!league.ok) {
              console.error(`[sync] ${league.league} failed: ${league.error}`)
            }
          }
        },
        (error: unknown) => {
          if (error instanceof LiquipediaHttpError && error.status === 429) {
            console.error(
              "[sync] Liquipedia rate limited this Worker; open /api/unblock to get an unblock URL"
            )
          } else {
            console.error(
              `[sync] failed: ${error instanceof Error ? error.message : String(error)}`
            )
          }
        }
      )
    )
  },
} satisfies ExportedHandler<Env>
