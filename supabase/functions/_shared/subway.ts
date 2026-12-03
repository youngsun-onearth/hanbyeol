export const stations = [
  { id: 'cityhall', name: '시청', english: 'City Hall', line: '2', lineId: '1002', color: '#36a665', number: '201', previous: '을지로입구', next: '충정로', tagline: '오늘도 평화로운 시청역… 이었는데!', poster: '서울 산책', tile: '#ede5cd' },
  { id: 'hongdae', name: '홍대입구', english: 'Hongik Univ.', line: '2', lineId: '1002', color: '#36a665', number: '239', previous: '신촌', next: '합정', tagline: '홍대의 작은 소동을 해결해 주세요.', poster: '동네 음악회', tile: '#f0dfd4' },
  { id: 'gangnam', name: '강남', english: 'Gangnam', line: '2', lineId: '1002', color: '#36a665', number: '222', previous: '역삼', next: '교대', tagline: '퇴근길 승강장에 수상한 손님들이!', poster: '오늘의 쉼표', tile: '#e3e7e4' },
  { id: 'jongno3', name: '종로3가', english: 'Jongno 3-ga', line: '1', lineId: '1001', color: '#315aaf', number: '130', previous: '종로5가', next: '종각', tagline: '종로의 일상을 지키는 작은 영웅.', poster: '골목 책방', tile: '#e8ddc6' },
  { id: 'gwanghwamun', name: '광화문', english: 'Gwanghwamun', line: '5', lineId: '1005', color: '#9566bc', number: '533', previous: '서대문', next: '종로3가', tagline: '광화문행 열차, 귀여운 침공이 시작됩니다.', poster: '우리의 광장', tile: '#e3deeb' },
] as const
export type Station = typeof stations[number]
export type Arrival = {
  id: string; train: string; direction: string; destination: string;
  code: string; eta: number | null; receivedAt: number; message: string;
}
export type ArrivalSnapshot = { fetchedAt: number; arrivals: Arrival[] }
export function seoulTimestamp(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(value)) return NaN
  return Date.parse(value.replace(' ', 'T') + '+09:00')
}
export function normalizeArrivals(payload: unknown, station: Station, now = Date.now()): ArrivalSnapshot {
  if (!payload || typeof payload !== 'object') throw new Error('UPSTREAM_FORMAT')
  const data = payload as Record<string, unknown>
  const error = (data.errorMessage ?? data) as Record<string, unknown>
  if (error.code === 'INFO-200') return { fetchedAt: now, arrivals: [] }
  if (error.code && error.code !== 'INFO-000') throw new Error('UPSTREAM_REJECTED')
  if (!Array.isArray(data.realtimeArrivalList)) throw new Error('UPSTREAM_FORMAT')
  const unique = new Map<string, Arrival>()
  for (const row of data.realtimeArrivalList) {
    if (!row || typeof row !== 'object' || String(row.subwayId) !== station.lineId || row.statnNm !== station.name) continue
    const receivedAt = seoulTimestamp(row.recptnDt)
    if (!Number.isFinite(receivedAt) || receivedAt > now + 60_000 || now - receivedAt > 90_000) continue
    const train = String(row.btrainNo ?? '').trim()
    const direction = String(row.updnLine ?? '').slice(0, 24)
    if (!train || !direction) continue
    const rawEta = row.barvlDt == null || row.barvlDt === '' ? NaN : Number(row.barvlDt)
    const eta = Number.isFinite(rawEta) && rawEta > 0 ? Math.max(0, rawEta - Math.max(0, (now - receivedAt) / 1000)) : null
    const id = [String(row.recptnDt).slice(0, 10), station.id, station.lineId, train, direction].join(':')
    const arrival: Arrival = { id, train: train.slice(0, 20), direction, destination: String(row.bstatnNm ?? '').slice(0, 40), code: String(row.arvlCd ?? ''), eta, receivedAt, message: String(row.arvlMsg2 ?? '').slice(0, 100) }
    if ((unique.get(id)?.receivedAt ?? 0) <= receivedAt) unique.set(id, arrival)
  }
  return { fetchedAt: now, arrivals: [...unique.values()].sort((a, b) => (a.eta ?? Infinity) - (b.eta ?? Infinity)) }
}

// Only explicit approach/arrival observations trigger waves. Zero ETA means
// unknown/awaiting confirmation, never a fabricated arrival.
export function arrivalTriggersWave(arrival: Arrival, now = Date.now()) {
  return ['0', '1'].includes(arrival.code) && now - arrival.receivedAt <= 90_000 && arrival.receivedAt <= now + 60_000
}
