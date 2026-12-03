import { normalizeArrivals, stations } from '../_shared/subway.ts'
import type { ArrivalSnapshot } from '../_shared/subway.ts'

type Options = { key: string; origins: string[]; fetcher?: typeof fetch; now?: () => number }
export function createArrivalHandler(options: Options) {
  const fetcher = options.fetcher ?? fetch, now = options.now ?? Date.now
  const cache = new Map<string, { at: number; data: ArrivalSnapshot }>()
  const pending = new Map<string, Promise<ArrivalSnapshot>>()
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin') ?? ''
    const allowed = options.origins.includes(origin)
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Vary': 'Origin',
      'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'apikey, content-type',
    }
    if (allowed) headers['Access-Control-Allow-Origin'] = origin
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers })
    if (!allowed) return reply({ error: 'ORIGIN_NOT_ALLOWED' }, 403)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'GET') return reply({ error: 'METHOD_NOT_ALLOWED' }, 405)
    const station = stations.find(item => item.id === new URL(request.url).searchParams.get('station'))
    if (!station) return reply({ error: 'INVALID_STATION' }, 400)
    if (!options.key || options.key === 'sample') return reply({ error: 'SEOUL_KEY_NOT_CONFIGURED' }, 503)
    const hit = cache.get(station.id)
    if (hit && now() - hit.at < 20_000) return reply(hit.data)
    try {
      let work = pending.get(station.id)
      if (!work) {
        work = (async () => {
          // Fixed Seoul host + allowlisted station: this is not a general proxy.
          const url = 'http://swopenapi.seoul.go.kr/api/subway/' + encodeURIComponent(options.key) + '/json/realtimeStationArrival/0/20/' + encodeURIComponent(station.name)
          const response = await fetcher(url, { signal: AbortSignal.timeout(9000), redirect: 'error' })
          if (!response.ok) throw new Error('UPSTREAM_UNAVAILABLE')
          const snapshot = normalizeArrivals(await response.json(), station, now())
          cache.set(station.id, { at: now(), data: snapshot })
          return snapshot
        })()
        pending.set(station.id, work)
      }
      return reply(await work)
    } catch {
      // Never return/log the request URL, key or upstream response.
      return reply({ error: 'SEOUL_API_UNAVAILABLE' }, 502)
    } finally { pending.delete(station.id) }
  }
}
