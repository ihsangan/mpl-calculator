/**
 * Liquipedia unblock helper.
 *
 * When an IP exceeds Liquipedia's limits it stops serving data and returns a
 * CAPTCHA page instead. That page tells server IPs to request an unblock URL
 * from `/token/generate`, which answers with plain text: either a URL a human
 * opens in a browser, or "This IP address is not blocked."
 *
 * The Worker's egress IP is the blocked one, so the request has to be made from
 * the Worker for the URL to refer to the right address.
 */

import { DEFAULT_USER_AGENT } from "./parse.ts"

export const UNBLOCK_ENDPOINT = "https://liquipedia.net/token/generate"

/** Keep the upstream status so callers can tell "blocked" from "not blocked". */
export interface UnblockInfo {
  status: number
  body: string
}

/**
 * Fetch the unblock page as text.
 *
 * The body is served to the browser verbatim, so it is bounded in size and the
 * caller must send it as `text/plain` with `nosniff`: it is third-party content
 * and must never be parsed as HTML.
 */
export async function fetchUnblockInfo(
  userAgent: string = DEFAULT_USER_AGENT
): Promise<UnblockInfo> {
  const response = await fetch(UNBLOCK_ENDPOINT, {
    headers: { "User-Agent": userAgent, Accept: "text/plain" },
    signal: AbortSignal.timeout(10_000),
  })

  const body = await response.text()
  return { status: response.status, body: body.slice(0, 8192) }
}
