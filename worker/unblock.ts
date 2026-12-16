/**
 * Liquipedia unblock helper.
 *
 * When blocked, Liquipedia asks server IPs to request an unblock URL from
 * `/token/generate`, which answers in plain text. The request must be made from
 * the Worker because its egress IP is the one that gets blocked.
 */

import { DEFAULT_USER_AGENT } from "./parse.ts"

export const UNBLOCK_ENDPOINT = "https://liquipedia.net/token/generate"

export interface UnblockInfo {
  status: number
  body: string
}

/**
 * Fetch the unblock page as text. The body is bounded in size and must be sent
 * as `text/plain` with `nosniff`: it is third-party content and must never be
 * parsed as HTML.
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
