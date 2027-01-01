const REMOTE_SAVE_STORAGE_KEY = 'the_tower_remote_save_config_v1'
const PBKDF2_ITERATIONS = 100000

export const DEFAULT_REMOTE_SAVE_URL =
  String(import.meta.env.VITE_REMOTE_SAVE_URL ?? '').trim() ||
  'https://game-server-896204.tail739f52.ts.net:8443/player-info'

function getEncryptedRemoteTokenEnv(): string {
  return String(import.meta.env.VITE_REMOTE_SAVE_TOKEN_ENC ?? '').trim()
}

export function hasEncryptedRemoteToken(): boolean {
  return getEncryptedRemoteTokenEnv().length > 0
}

function base64ToBytes(b64: string): Uint8Array {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const bin = atob(padded)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i)
  }
  return out
}

export type DecryptTokenResult =
  | { ok: true; token: string }
  | { ok: false; reason: 'not_configured' | 'no_subtle' | 'invalid_format' | 'decrypt_failed' }

/**
 * Decrypts VITE_REMOTE_SAVE_TOKEN_ENC (format: "v1.<saltB64>.<ivB64>.<cipherAndTagB64>")
 * using PBKDF2-SHA256 + AES-256-GCM with the user's login passcode.
 */
export async function decryptRemoteTokenWithPasscode(
  passcode: string,
): Promise<DecryptTokenResult> {
  const payload = getEncryptedRemoteTokenEnv()
  const secret = passcode.trim()
  if (!payload || !secret) return { ok: false, reason: 'not_configured' }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return { ok: false, reason: 'no_subtle' }
  }

  const parts = payload.split('.')
  if (parts.length !== 4 || parts[0] !== 'v1') {
    return { ok: false, reason: 'invalid_format' }
  }

  try {
    const salt = base64ToBytes(parts[1]!)
    const iv = base64ToBytes(parts[2]!)
    const cipherAndTag = base64ToBytes(parts[3]!)

    const baseKey = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      'PBKDF2',
      false,
      ['deriveKey'],
    )
    const aesKey = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt.buffer as ArrayBuffer,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    )
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      aesKey,
      cipherAndTag.buffer as ArrayBuffer,
    )
    const token = new TextDecoder('utf-8').decode(plainBuf).trim()
    return token.length > 0 ? { ok: true, token } : { ok: false, reason: 'decrypt_failed' }
  } catch {
    return { ok: false, reason: 'decrypt_failed' }
  }
}

export interface RemoteSaveConfig {
  url: string
  token: string
  autoLoad: boolean
}

export type RemoteSaveErrorCode =
  | 'config'
  | 'unauthorized'
  | 'adb'
  | 'http'
  | 'network'
  | 'timeout'
  | 'empty'

export class RemoteSaveError extends Error {
  readonly code: RemoteSaveErrorCode
  readonly status?: number

  constructor(code: RemoteSaveErrorCode, message: string, status?: number) {
    super(message)
    this.name = 'RemoteSaveError'
    this.code = code
    this.status = status
  }
}

export function loadRemoteSaveConfig(): RemoteSaveConfig {
  const fallback: RemoteSaveConfig = {
    url: DEFAULT_REMOTE_SAVE_URL,
    token: '',
    autoLoad: true,
  }
  try {
    const raw = window.localStorage.getItem(REMOTE_SAVE_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<RemoteSaveConfig> | null
    if (!parsed || typeof parsed !== 'object') return fallback
    const url =
      typeof parsed.url === 'string' && parsed.url.trim().length > 0
        ? parsed.url.trim()
        : DEFAULT_REMOTE_SAVE_URL
    const token = typeof parsed.token === 'string' ? parsed.token.trim() : ''
    const autoLoad = typeof parsed.autoLoad === 'boolean' ? parsed.autoLoad : true
    return { url, token, autoLoad }
  } catch {
    return fallback
  }
}

export function saveRemoteSaveConfig(next: RemoteSaveConfig): RemoteSaveConfig {
  const normalized: RemoteSaveConfig = {
    url: next.url.trim() || DEFAULT_REMOTE_SAVE_URL,
    token: next.token.trim(),
    autoLoad: Boolean(next.autoLoad),
  }
  try {
    window.localStorage.setItem(REMOTE_SAVE_STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    // Ignore storage quota errors
  }
  return normalized
}

export function clearRemoteSaveToken(): RemoteSaveConfig {
  const current = loadRemoteSaveConfig()
  return saveRemoteSaveConfig({ ...current, token: '' })
}

export async function fetchRemotePlayerInfo(
  config: RemoteSaveConfig,
  timeoutMs = 15000,
): Promise<File> {
  const url = config.url.trim()
  const token = config.token.trim()

  if (!url) {
    throw new RemoteSaveError('config', '서버 URL이 설정되어 있지 않습니다.')
  }
  if (!token) {
    throw new RemoteSaveError(
      'config',
      '인증 토큰이 설정되어 있지 않습니다. 서버 설정에서 토큰을 입력해 주세요.',
    )
  }

  const controller = new AbortController()
  const timerId = window.setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      signal: controller.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new RemoteSaveError(
        'timeout',
        '서버 응답 시간이 초과되었습니다. 서버 및 클라우드폰 상태를 확인해 주세요.',
      )
    }
    throw new RemoteSaveError(
      'network',
      '서버에 연결할 수 없습니다. Tailscale 연결·서버 상태 또는 CORS 설정을 확인해 주세요.',
    )
  } finally {
    window.clearTimeout(timerId)
  }

  if (response.status === 401) {
    throw new RemoteSaveError(
      'unauthorized',
      '인증 토큰이 올바르지 않습니다 (401). 서버 설정에서 토큰을 확인해 주세요.',
      401,
    )
  }

  if (response.status === 502) {
    throw new RemoteSaveError(
      'adb',
      '서버에서 ADB로 playerInfo.dat를 읽지 못했습니다 (502). 클라우드폰 연결 상태를 확인해 주세요.',
      502,
    )
  }

  if (!response.ok) {
    throw new RemoteSaveError(
      'http',
      `서버에서 파일을 가져오지 못했습니다 (HTTP ${response.status}).`,
      response.status,
    )
  }

  const blob = await response.blob()
  if (!blob || blob.size === 0) {
    throw new RemoteSaveError('empty', '서버에서 빈 playerInfo.dat 응답이 반환되었습니다.')
  }

  return new File([blob], 'playerInfo.dat', {
    type: 'application/octet-stream',
    lastModified: Date.now(),
  })
}
