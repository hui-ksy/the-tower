#!/usr/bin/env node
/**
 * Encrypts a remote save Bearer token with the app login passcode
 * using PBKDF2-SHA256 (100,000 iterations) + AES-256-GCM.
 *
 * Output format (compatible with Web Crypto API in src/utils/remoteSave.ts):
 *   VITE_REMOTE_SAVE_TOKEN_ENC=v1.<saltB64>.<ivB64>.<cipherAndTagB64>
 *
 * Usage:
 *   node scripts/encrypt-token.mjs
 */

import crypto from 'node:crypto'
import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'

const PBKDF2_ITERATIONS = 100000

export function encryptToken(passcode, token) {
  const secret = String(passcode).trim()
  const plain = String(token).trim()
  if (!secret || !plain) {
    throw new Error('패스코드와 토큰을 모두 입력해야 합니다.')
  }

  const salt = crypto.randomBytes(16)
  const iv = crypto.randomBytes(12)
  const key = crypto.pbkdf2Sync(secret, salt, PBKDF2_ITERATIONS, 32, 'sha256')

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  const cipherAndTag = Buffer.concat([encrypted, authTag])

  return `v1.${salt.toString('base64')}.${iv.toString('base64')}.${cipherAndTag.toString('base64')}`
}

async function verifyWithWebCrypto(passcode, payload) {
  const [ver, saltB64, ivB64, cipherB64] = payload.split('.')
  if (ver !== 'v1') throw new Error('Invalid payload version')
  const salt = Buffer.from(saltB64, 'base64')
  const iv = Buffer.from(ivB64, 'base64')
  const cipherAndTag = Buffer.from(cipherB64, 'base64')

  const baseKey = await crypto.webcrypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode.trim()),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  const aesKey = await crypto.webcrypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  const plainBuf = await crypto.webcrypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    cipherAndTag,
  )
  return new TextDecoder('utf-8').decode(plainBuf)
}

async function main() {
  const rl = readline.createInterface({ input, output })
  try {
    const passcode = (await rl.question('로그인 패스코드 입력: ')).trim()
    const token = (await rl.question('서버 Bearer 토큰 입력: ')).trim()

    if (!passcode || !token) {
      console.error('\n오류: 패스코드와 토큰을 모두 입력해 주세요.')
      process.exitCode = 1
      return
    }

    const encoded = encryptToken(passcode, token)
    const decrypted = await verifyWithWebCrypto(passcode, encoded)
    if (decrypted !== token) {
      throw new Error('자체 복호화 검증에 실패했습니다.')
    }

    console.log('\n암호화 및 WebCrypto 복호화 검증 완료!\n')
    console.log('아래 한 줄을 .env 파일 또는 GitHub Repository Secrets(VITE_REMOTE_SAVE_TOKEN_ENC)에 등록하세요:\n')
    console.log(`VITE_REMOTE_SAVE_TOKEN_ENC=${encoded}\n`)
  } finally {
    rl.close()
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('encrypt-token.mjs')) {
  main().catch((err) => {
    console.error('\n오류:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
}
