type FailureKind = 'network' | 'authentication' | 'permission' | 'schema' | 'input' | 'unknown'

export function getGuestbookFailure(error: unknown, operation: 'load' | 'save' | 'realtime') {
  const detail = typeof error === 'object' && error !== null ? error as Record<string, unknown> : {}
  const rawCode = typeof detail.code === 'string' ? detail.code : ''
  const code = /^[A-Z0-9_]{1,24}$/.test(rawCode) ? rawCode : undefined
  // Inspect errors locally, but never echo raw messages, URLs, keys or row values.
  const message = typeof detail.message === 'string' ? detail.message : ''
  const name = typeof detail.name === 'string' ? detail.name : ''
  let kind: FailureKind = 'unknown'
  let guidance = operation === 'load' ? '방명록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.' : '저장 결과를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'
  if (/failed to fetch|fetch failed|networkerror|load failed|aborted|aborterror|timed?\s*out/i.test(`${name} ${message}`)) {
    kind = 'network'
    guidance = '방명록 서버에 연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'
  } else if (/^PGRST30[123]$/.test(code ?? '') || /invalid api key|invalid jwt|jwt.*expired/i.test(message)) {
    kind = 'authentication'
    guidance = '방명록 연결 인증을 확인하고 있어요. 잠시 후 다시 방문해 주세요.'
  } else if (code === '42501') {
    kind = 'permission'
    guidance = '방명록 이용 권한을 확인하고 있어요. 잠시 후 다시 방문해 주세요.'
  } else if (code === 'PGRST204' || code === 'PGRST205' || code === '42P01' || code === '42703') {
    kind = 'schema'
    guidance = '방명록 저장 공간을 확인하고 있어요. 잠시 후 다시 방문해 주세요.'
  } else if (code === '23514' || code === '23502') {
    kind = 'input'
    guidance = '이름과 내용이 비어 있지 않은지, 입력 길이를 초과하지 않았는지 확인해 주세요.'
  }
  return { message: guidance, diagnostic: { operation, kind, code } }
}

export function reportGuestbookFailure(error: unknown, operation: 'load' | 'save' | 'realtime') {
  const failure = getGuestbookFailure(error, operation)
  console.error('[방명록] 요청 실패', failure.diagnostic)
  return failure.message
}
