import type {
  BattleHistoryEntry,
  BotId,
  BotSavedState,
  ModuleEquippedRole,
  ParsedSaveInfo,
  SaveAnalyticsData,
  SavedModuleItem,
  SaveOverviewStats,
  SaveProgressData,
  SaveRerollData,
  SlotId,
  TournamentRecordEntry,
} from '@/types/module'
import { slotByInfoIndex } from '@/data/modules'
import {
  MODULE_BAN_MAX_LEVELS,
  VAULT_HARMONY_REROLL_DISCOUNT_INDICES,
  getModuleDisplayName,
  getModuleRarityLevelCap,
} from '@/data/moduleOptions'
import { hashStringToUint32 } from '@/utils/optimizer'
import { extractBattleRawStats } from '@/utils/battleReportTemplate'

// v29.1+ 암호화 저장본: "TDS1" + 버전1 + IV16 + HMAC32, 본문 AES-256-CBC -> tds1Unmask -> gzip -> .NET NRBF
function tds1KeyPrimary(): Uint8Array {
  const b = new Uint8Array(32)
  let t = 0x9e3779b1
  let k = 7
  for (let i = 0; i < 32; i++, k = (k + 0x83) >>> 0) {
    t = Math.imul((k ^ t) >>> 0, 0x9e3779b1) >>> 0
    t = (t ^ (t >>> 15)) >>> 0
    b[i] = (29 * i + t) & 0xff
  }
  return b
}

function tds1Unmask(data: Uint8Array): Uint8Array {
  const key = new Uint8Array(32)
  let a = 0x165667b1
  for (let i = 0; i < 32; i++) {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1) >>> 0
    t = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0
    key[i] = (t ^ (t >>> 14)) & 0xff
  }
  let h = 0x811c9dc5
  for (let i = 0; i < 32; i++) {
    h = Math.imul(h ^ key[i]!, 0x1000193) >>> 0
  }
  for (let i = 0, j = 3; i < data.length; i++, j += 5) {
    h = (key[i & 31]! + Math.imul(h, 0x19660d) + 0x3c6ef35f) >>> 0
    const x = (key[j & 31]! ^ (h >>> 24) ^ (h >>> 9)) & 0xff
    const r = (h >>> 6) & 7
    const c = (h >>> 13) & 0xff
    const v = data[i]!
    const rot = ((v << (8 - r)) & 0xfe) | (v >> r)
    data[i] = ((rot - c) & 0xff) ^ x
  }
  return data
}

// AES-256-CBC 순수 JS 폴백 (HTTP 등 WebCrypto 미지원 환경 대응, PKCS7 패딩 제거)
function aes256CbcDecryptJs(keyBytes: Uint8Array, iv: Uint8Array, ct: Uint8Array): Uint8Array {
  const S = new Uint8Array(256)
  const Si = new Uint8Array(256)
  let p = 1
  let q = 1
  do {
    p = p ^ ((p << 1) & 0xff) ^ (p & 0x80 ? 0x1b : 0)
    q ^= q << 1
    q ^= q << 2
    q ^= q << 4
    q &= 0xff
    if (q & 0x80) q ^= 0x09
    const x =
      q ^
      (((q << 1) | (q >> 7)) & 0xff) ^
      (((q << 2) | (q >> 6)) & 0xff) ^
      (((q << 3) | (q >> 5)) & 0xff) ^
      (((q << 4) | (q >> 4)) & 0xff)
    S[p] = (x ^ 0x63) & 0xff
  } while (p !== 1)
  S[0] = 0x63
  for (let i = 0; i < 256; i++) Si[S[i]!] = i

  const xt = (a: number) => ((a << 1) ^ (a & 0x80 ? 0x1b : 0)) & 0xff
  const mul = (a: number, b: number) => {
    let r = 0
    while (b) {
      if (b & 1) r ^= a
      a = xt(a)
      b >>= 1
    }
    return r
  }

  const w = new Uint8Array(240)
  w.set(keyBytes)
  let rcon = 1
  for (let i = 32; i < 240; i += 4) {
    let t0 = w[i - 4]!
    let t1 = w[i - 3]!
    let t2 = w[i - 2]!
    let t3 = w[i - 1]!
    if (i % 32 === 0) {
      const tmp = t0
      t0 = S[t1]! ^ rcon
      t1 = S[t2]!
      t2 = S[t3]!
      t3 = S[tmp]!
      rcon = xt(rcon)
    } else if (i % 32 === 16) {
      t0 = S[t0]!
      t1 = S[t1]!
      t2 = S[t2]!
      t3 = S[t3]!
    }
    w[i] = w[i - 32]! ^ t0
    w[i + 1] = w[i - 31]! ^ t1
    w[i + 2] = w[i - 30]! ^ t2
    w[i + 3] = w[i - 29]! ^ t3
  }

  const out = new Uint8Array(ct.length)
  const st = new Uint8Array(16)
  const tmp = new Uint8Array(16)
  let prev = iv

  for (let off = 0; off < ct.length; off += 16) {
    for (let i = 0; i < 16; i++) st[i] = ct[off + i]! ^ w[224 + i]!
    for (let r = 13; r >= 0; r--) {
      for (let c = 0; c < 4; c++) {
        for (let rr = 0; rr < 4; rr++) {
          tmp[((c + rr) % 4) * 4 + rr] = st[c * 4 + rr]!
        }
      }
      for (let i = 0; i < 16; i++) st[i] = Si[tmp[i]!]! ^ w[r * 16 + i]!
      if (r > 0) {
        for (let c = 0; c < 4; c++) {
          const a0 = st[c * 4]!
          const a1 = st[c * 4 + 1]!
          const a2 = st[c * 4 + 2]!
          const a3 = st[c * 4 + 3]!
          st[c * 4] = mul(a0, 14) ^ mul(a1, 11) ^ mul(a2, 13) ^ mul(a3, 9)
          st[c * 4 + 1] = mul(a0, 9) ^ mul(a1, 14) ^ mul(a2, 11) ^ mul(a3, 13)
          st[c * 4 + 2] = mul(a0, 13) ^ mul(a1, 9) ^ mul(a2, 14) ^ mul(a3, 11)
          st[c * 4 + 3] = mul(a0, 11) ^ mul(a1, 13) ^ mul(a2, 9) ^ mul(a3, 14)
        }
      }
    }
    for (let i = 0; i < 16; i++) out[off + i] = st[i]! ^ prev[i]!
    prev = ct.subarray(off, off + 16)
  }

  const pad = out[out.length - 1] ?? 0
  if (!(pad >= 1 && pad <= 16)) {
    throw new Error('TDS1 저장본 복호화 실패 (패딩 오류)')
  }
  return out.subarray(0, out.length - pad)
}

export function isTds1Save(u8: Uint8Array): boolean {
  return (
    u8.length >= 53 &&
    u8[0] === 0x54 &&
    u8[1] === 0x44 &&
    u8[2] === 0x53 &&
    u8[3] === 0x31 &&
    u8[4] === 1
  )
}

export function isNrbfBuffer(u8: Uint8Array): boolean {
  return (
    u8.length >= 17 &&
    u8[0] === 0x00 &&
    u8[1] === 0x01 &&
    u8[2] === 0x00 &&
    u8[3] === 0x00 &&
    u8[4] === 0x00
  )
}

async function tds1Decrypt(u8: Uint8Array): Promise<Uint8Array> {
  const iv = u8.slice(5, 21)
  const ct = u8.slice(53)
  let plain: Uint8Array
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const keyBytes = tds1KeyPrimary()
      const key = await window.crypto.subtle.importKey(
        'raw',
        keyBytes.buffer as ArrayBuffer,
        { name: 'AES-CBC' },
        false,
        ['decrypt'],
      )
      plain = new Uint8Array(
        await window.crypto.subtle.decrypt(
          { name: 'AES-CBC', iv: iv.buffer as ArrayBuffer },
          key,
          ct.buffer as ArrayBuffer,
        ),
      )
    } catch {
      plain = new Uint8Array(aes256CbcDecryptJs(tds1KeyPrimary(), iv, ct))
    }
  } else {
    plain = new Uint8Array(aes256CbcDecryptJs(tds1KeyPrimary(), iv, ct))
  }
  return tds1Unmask(plain)
}

export async function normalizeInputBuffer(
  arrayBuffer: ArrayBuffer,
): Promise<{ buffer: ArrayBuffer; steps: string[] }> {
  let u8: Uint8Array = new Uint8Array(arrayBuffer)
  const steps: string[] = []
  let current = arrayBuffer

  if (u8.length >= 2 && isTds1Save(u8)) {
    u8 = await tds1Decrypt(u8)
    current = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer
    steps.push('TDS1 복호화')
  }

  if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
    if (typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('gzip')
      const stream = new Blob([current]).stream().pipeThrough(ds)
      current = await new Response(stream).arrayBuffer()
      steps.push('Gzip 해제')
    } else {
      throw new Error('이 브라우저는 gzip 해제(DecompressionStream)를 지원하지 않습니다.')
    }
  }

  return { buffer: current, steps }
}

// .NET BinaryFormatter (NRBF) 파서
export function parseNrbfRoot(arrayBuffer: ArrayBuffer): Record<string, unknown> | null {
  const dataView = new DataView(arrayBuffer)
  const u8 = new Uint8Array(arrayBuffer)
  const decoder = new TextDecoder('utf-8')
  const RT = {
    Header: 0,
    ClassWithId: 1,
    SysMembers: 2,
    Members: 3,
    SysMembersTypes: 4,
    MembersTypes: 5,
    String: 6,
    BinaryArray: 7,
    PrimTyped: 8,
    Ref: 9,
    Null: 10,
    End: 11,
    Lib: 12,
    Null256: 13,
    NullN: 14,
    ArrPrim: 15,
    ArrObj: 16,
    ArrStr: 17,
  } as const
  const BT = {
    Primitive: 0,
    String: 1,
    Object: 2,
    SystemClass: 3,
    Class: 4,
    ObjectArray: 5,
    StringArray: 6,
    PrimitiveArray: 7,
  } as const

  class Reader {
    off = 0
    constructor(
      readonly u8a: Uint8Array,
      readonly dv: DataView,
    ) {}
    eof() {
      return this.off >= this.u8a.length
    }
    u8() {
      return this.u8a[this.off++]!
    }
    i32() {
      const v = this.dv.getInt32(this.off, true)
      this.off += 4
      return v
    }
    u16() {
      const v = this.dv.getUint16(this.off, true)
      this.off += 2
      return v
    }
    u32() {
      const v = this.dv.getUint32(this.off, true)
      this.off += 4
      return v
    }
    i64() {
      const v = this.dv.getBigInt64(this.off, true)
      this.off += 8
      return v
    }
    f32() {
      const v = this.dv.getFloat32(this.off, true)
      this.off += 4
      return v
    }
    f64() {
      const v = this.dv.getFloat64(this.off, true)
      this.off += 8
      return v
    }
    read7() {
      let c = 0
      let s = 0
      let b = 0
      do {
        b = this.u8()
        c |= (b & 0x7f) << s
        s += 7
      } while (b & 0x80)
      return c
    }
    str() {
      const len = this.read7()
      const s = decoder.decode(this.u8a.subarray(this.off, this.off + len))
      this.off += len
      return s
    }
  }

  interface ClassMeta {
    name: string
    names: string[]
    bts: number[]
    ais: unknown[]
  }

  class Parser {
    rootId: number | null = null
    objects = new Map<number, unknown>()
    meta = new Map<number, ClassMeta>()
    constructor(readonly r: Reader) {}

    parse(): unknown {
      while (!this.r.eof()) {
        const v = this.rec() as { __end?: boolean } | null
        if (v && v.__end) break
      }
      return this.rootId !== null ? (this.objects.get(this.rootId) ?? null) : null
    }

    rec(): unknown {
      const t = this.r.u8()
      switch (t) {
        case RT.Header:
          this.rootId = this.r.i32()
          this.r.i32()
          this.r.i32()
          this.r.i32()
          return null
        case RT.Lib:
          this.r.i32()
          this.r.str()
          return null
        case RT.String: {
          const id = this.r.i32()
          const s = this.r.str()
          this.objects.set(id, s)
          return s
        }
        case RT.MembersTypes:
          return this.classMembers(false)
        case RT.SysMembersTypes:
          return this.classMembers(true)
        case RT.ClassWithId:
          return this.classWithId()
        case RT.ArrPrim:
          return this.arrPrim()
        case RT.ArrObj:
        case RT.ArrStr:
          return this.arrObj()
        case RT.BinaryArray:
          return this.binArr()
        case RT.PrimTyped:
          return this.prim(this.r.u8())
        case RT.Ref:
          return { __ref: this.r.i32() }
        case RT.Null:
          return null
        case RT.Null256:
          return { __nulls: this.r.u8() }
        case RT.NullN:
          return { __nulls: this.r.i32() }
        case RT.End:
          return { __end: true }
        case RT.SysMembers:
        case RT.Members:
          return this.classLegacy(t === RT.SysMembers)
        default:
          throw new Error(`NRBF 미지원 레코드: ${t}`)
      }
    }

    classLegacy(isSys: boolean) {
      const id = this.r.i32()
      const name = this.r.str()
      const cnt = this.r.i32()
      const names: string[] = []
      for (let i = 0; i < cnt; i++) names.push(this.r.str())
      if (!isSys) this.r.i32()
      const obj: Record<string, unknown> = { __class: name }
      this.objects.set(id, obj)
      this.meta.set(id, {
        name,
        names,
        bts: names.map(() => BT.Object),
        ais: names.map(() => null),
      })
      for (let i = 0; i < cnt; i++) obj[names[i]!] = this.rec()
      return obj
    }

    classMembers(isSys: boolean) {
      const id = this.r.i32()
      const name = this.r.str()
      const cnt = this.r.i32()
      const names: string[] = []
      const bts: number[] = []
      const ais: unknown[] = []
      for (let i = 0; i < cnt; i++) names.push(this.r.str())
      for (let i = 0; i < cnt; i++) bts.push(this.r.u8())
      for (let i = 0; i < cnt; i++) ais.push(this.ai(bts[i]!))
      if (!isSys) this.r.i32()
      const obj: Record<string, unknown> = { __class: name }
      this.objects.set(id, obj)
      this.meta.set(id, { name, names, bts, ais })
      for (let i = 0; i < cnt; i++) obj[names[i]!] = this.member(bts[i]!, ais[i])
      return obj
    }

    classWithId() {
      const id = this.r.i32()
      const mid = this.r.i32()
      const m = this.meta.get(mid)
      if (!m) throw new Error(`NRBF 메타데이터 누락: ${mid}`)
      const obj: Record<string, unknown> = { __class: m.name }
      this.objects.set(id, obj)
      for (let i = 0; i < m.names.length; i++) {
        obj[m.names[i]!] = this.member(m.bts[i]!, m.ais[i])
      }
      return obj
    }

    arrPrim() {
      const id = this.r.i32()
      const len = this.r.i32()
      const pt = this.r.u8()
      const a = new Array<unknown>(len)
      for (let i = 0; i < len; i++) a[i] = this.prim(pt)
      this.objects.set(id, a)
      return a
    }

    arrObj() {
      const id = this.r.i32()
      const len = this.r.i32()
      const a = this.readObjArray(len)
      this.objects.set(id, a)
      return a
    }

    binArr() {
      const id = this.r.i32()
      const arrayType = this.r.u8()
      const rank = this.r.i32()
      const lens: number[] = []
      for (let i = 0; i < rank; i++) lens.push(this.r.i32())
      if (arrayType === 3 || arrayType === 4 || arrayType === 5) {
        for (let i = 0; i < rank; i++) this.r.i32()
      }
      const bt = this.r.u8()
      const ai = this.ai(bt)
      const total = lens.reduce((x, y) => x * y, 1)
      const a = this.readObjArray(total, () => this.member(bt, ai))
      this.objects.set(id, a)
      return a
    }

    readObjArray(len: number, read: () => unknown = () => this.rec()) {
      const out: unknown[] = []
      for (let i = 0; i < len; i++) {
        const v = read() as { __nulls?: number } | null
        if (v && typeof v === 'object' && Number.isInteger(v.__nulls)) {
          const nulls = v.__nulls!
          for (let k = 0; k < nulls; k++) out.push(null)
          i += nulls - 1
        } else {
          out.push(v)
        }
      }
      return out
    }

    ai(bt: number): unknown {
      if (bt === BT.Primitive || bt === BT.PrimitiveArray) return this.r.u8()
      if (bt === BT.SystemClass) return this.r.str()
      if (bt === BT.Class) return { typeName: this.r.str(), libId: this.r.i32() }
      return null
    }

    member(bt: number, ai: unknown): unknown {
      if (bt === BT.Primitive) return this.prim(ai as number)
      return this.rec()
    }

    prim(pt: number): unknown {
      switch (pt) {
        case 0:
          return null
        case 1:
          return this.r.u8() !== 0
        case 2:
          return this.r.u8()
        case 3:
          return String.fromCharCode(this.r.u16())
        case 5:
          return { __decimal: [this.r.u32(), this.r.u32(), this.r.u32(), this.r.u32()] }
        case 6:
          return this.r.f64()
        case 7: {
          const v = this.r.dv.getInt16(this.r.off, true)
          this.r.off += 2
          return v
        }
        case 8:
          return this.r.i32()
        case 9:
          return this.r.i64()
        case 10: {
          const v = this.r.u8()
          return v > 127 ? v - 256 : v
        }
        case 11:
          return this.r.f32()
        case 12:
          return this.r.i64()
        case 13: {
          const v = this.r.dv.getBigUint64(this.r.off, true)
          this.r.off += 8
          return v
        }
        case 14:
          return this.r.u16()
        case 15:
          return this.r.u32()
        case 16: {
          const v = this.r.dv.getBigUint64(this.r.off, true)
          this.r.off += 8
          return v
        }
        case 17:
          return null
        case 18:
          return this.rec()
        default:
          throw new Error(`NRBF 미지원 원시 타입: ${pt}`)
      }
    }
  }

  const p = new Parser(new Reader(u8, dataView))
  const root = p.parse()
  if (!root || typeof root !== 'object') return null

  const seen = new Set<unknown>()
  const stack = new Set<number>()
  function resolve(v: unknown): unknown {
    if (!v || typeof v !== 'object') return v
    if (Array.isArray(v)) {
      if (seen.has(v)) return v
      seen.add(v)
      for (let i = 0; i < v.length; i++) v[i] = resolve(v[i])
      return v
    }
    const obj = v as Record<string, unknown>
    if (Object.keys(obj).length === 1 && Object.prototype.hasOwnProperty.call(obj, '__ref')) {
      const id = obj.__ref
      if (typeof id !== 'number' || !Number.isInteger(id) || stack.has(id)) return obj
      const target = p.objects.get(id)
      if (target === undefined) return obj
      stack.add(id)
      const out = resolve(target)
      stack.delete(id)
      return out
    }
    if (seen.has(obj)) return obj
    seen.add(obj)
    for (const k of Object.keys(obj)) obj[k] = resolve(obj[k])
    return obj
  }

  return resolve(root) as Record<string, unknown>
}

function formatSummaryValue(val: unknown): unknown {
  if (typeof val === 'bigint') return val.toString()
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>
    if (obj.s0 != null && obj.s1 != null && obj.s2 != null && obj.s3 != null) {
      return {
        s0: Number(obj.s0) >>> 0,
        s1: Number(obj.s1) >>> 0,
        s2: Number(obj.s2) >>> 0,
        s3: Number(obj.s3) >>> 0,
      }
    }
    if (Array.isArray(val)) return `[Array(${val.length})]`
    if (Array.isArray(obj._items)) return `[List(${obj._size ?? obj._items.length})]`
    return `{Object(${Object.keys(obj).length} keys)}`
  }
  return val
}

export async function parseSaveFile(file: File): Promise<ParsedSaveInfo> {
  const rawBuf = await file.arrayBuffer()
  const { buffer: normBuf, steps } = await normalizeInputBuffer(rawBuf)
  const normU8 = new Uint8Array(normBuf)

  let parsedObj: Record<string, unknown> | null = null
  let method = ''
  let rawTextPreview = ''

  if (isNrbfBuffer(normU8)) {
    parsedObj = parseNrbfRoot(normBuf)
    method = steps.length ? `${steps.join(' → ')} → NRBF` : 'NRBF 바이너리'
  } else {
    const text = new TextDecoder('utf-8').decode(normU8)
    rawTextPreview = text
    try {
      const json = JSON.parse(text)
      if (json && typeof json === 'object') {
        parsedObj = json as Record<string, unknown>
        method = steps.length ? `${steps.join(' → ')} → JSON` : 'Plain JSON'
      }
    } catch {
      // ignore
    }
    if (!parsedObj) {
      try {
        const json = JSON.parse(atob(text.trim()))
        if (json && typeof json === 'object') {
          parsedObj = json as Record<string, unknown>
          method = 'Base64 JSON'
        }
      } catch {
        // ignore
      }
    }
  }

  if (!parsedObj) {
    throw new Error('지원하지 않는 파일 형식입니다. playerInfo.dat 또는 JSON 파일을 올려주세요.')
  }

  // 1) Extract Unity Xorshift128 moduleRandom state (s0~s3)
  const mr = parsedObj.moduleRandom as Record<string, unknown> | undefined
  let hasRealRngState = false
  let seed = ''
  if (mr && typeof mr === 'object' && mr.s0 != null && mr.s1 != null && mr.s2 != null && mr.s3 != null) {
    const s0 = Number(mr.s0) >>> 0
    const s1 = Number(mr.s1) >>> 0
    const s2 = Number(mr.s2) >>> 0
    const s3 = Number(mr.s3) >>> 0
    if (s0 || s1 || s2 || s3) {
      seed = `${s0},${s1},${s2},${s3}`
      hasRealRngState = true
    }
  }

  // 2) Extract modulePity & moduleRarePity
  const rawPity = parsedObj.modulePity ?? parsedObj.ModulePity
  const pity =
    rawPity != null && !Number.isNaN(Number(rawPity))
      ? Math.max(0, Math.min(149, Math.floor(Number(rawPity))))
      : null

  const rawRarePity = parsedObj.moduleRarePity ?? parsedObj.ModuleRarePity
  const rarePity =
    rawRarePity != null && !Number.isNaN(Number(rawRarePity))
      ? Math.max(0, Math.min(9, Math.floor(Number(rawRarePity))))
      : null

  // Extract 5-star Ancestral module infoIndexes (rarity === 15)
  const fiveStarSet = new Set<number>()
  const inspectModuleList = (listLike: unknown) => {
    const arr = Array.isArray(listLike)
      ? listLike
      : listLike && typeof listLike === 'object' && Array.isArray((listLike as { _items?: unknown[] })._items)
        ? (listLike as { _items: unknown[] })._items
        : []
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      const idx = Number(rec.infoIndex ?? rec.InfoIndex ?? 0)
      if (!(idx > 0)) continue
      const rawRar = rec.rarity ?? rec.Rarity
      const rarNum =
        rawRar && typeof rawRar === 'object'
          ? Number((rawRar as Record<string, unknown>).value__ ?? 0)
          : Number(rawRar ?? 0)
      if (rarNum === 15) fiveStarSet.add(idx)
    }
  }
  inspectModuleList(parsedObj.moduleEquipped)
  inspectModuleList(parsedObj.moduleInventory)
  inspectModuleList(parsedObj.modules)
  const fiveStarIndexes = Array.from(fiveStarSet)

  // 3) Fallback seed for plain JSON files
  const interestingKeys = Object.keys(parsedObj).filter((k) =>
    /mod|seed|rng|pity|pull|ban|gacha|roll|epic|gems|version/i.test(k),
  )
  if (!hasRealRngState) {
    const seedKey = interestingKeys.find(
      (k) => /seed|rng/i.test(k) && typeof parsedObj[k] !== 'object',
    )
    if (seedKey && parsedObj[seedKey] != null) {
      seed = String(parsedObj[seedKey])
    } else {
      seed = `DAT-${hashStringToUint32(rawTextPreview.slice(0, 4096) || file.name, file.size)
        .toString(16)
        .toUpperCase()}`
    }
  }

  const priorityKeys = [
    'versionNumber',
    'dataVersion',
    'gems',
    'moduleTickets',
    'moduleRandom',
    'modulePity',
    'moduleRarePity',
    'armorSubstatBans',
    'cannonSubstatBans',
    'generatorSubstatBans',
    'coreSubstatBans',
    'totalGemsSpentOnModules',
    'commonModulesObtained',
    'rareModulesObtained',
    'epicModulesObtained',
  ]
  const summaryObj: Record<string, unknown> = {}
  for (const k of priorityKeys) {
    if (Object.prototype.hasOwnProperty.call(parsedObj, k)) {
      summaryObj[k] = formatSummaryValue(parsedObj[k])
    }
  }
  for (const k of interestingKeys) {
    if (Object.keys(summaryObj).length >= 25) break
    if (!Object.prototype.hasOwnProperty.call(summaryObj, k)) {
      summaryObj[k] = formatSummaryValue(parsedObj[k])
    }
  }

  const gemsVal = parsedObj.gems ?? parsedObj.Gems
  const gems = gemsVal != null && !Number.isNaN(Number(gemsVal)) ? Number(gemsVal) : null
  const verVal = parsedObj.versionNumber ?? parsedObj.VersionNumber
  const versionNumber = verVal != null && !Number.isNaN(Number(verVal)) ? Number(verVal) : null

  const toNumArray = (v: unknown): number[] => {
    const arr = Array.isArray(v)
      ? v
      : v && typeof v === 'object' && Array.isArray((v as { _items?: unknown[] })._items)
        ? (v as { _items: unknown[] })._items
        : []
    return arr.map((x) => {
      const n = Number(x)
      return Number.isFinite(n) ? n : 0
    })
  }
  const toBoolArray = (v: unknown): boolean[] => {
    const arr = Array.isArray(v)
      ? v
      : v && typeof v === 'object' && Array.isArray((v as { _items?: unknown[] })._items)
        ? (v as { _items: unknown[] })._items
        : []
    return arr.map((x) => Boolean(x))
  }
  const pickLooseNum = (v: unknown): number | null => {
    if (v == null) return null
    if (typeof v === 'number') return Number.isFinite(v) ? v : null
    if (typeof v === 'bigint') return Number(v)
    if (typeof v === 'object') {
      const o = v as Record<string, unknown>
      if (o.mantissa != null && o.exponent != null) {
        const n = Number(o.mantissa) * Math.pow(10, Number(o.exponent))
        return Number.isFinite(n) ? n : null
      }
    }
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }

  const progress: SaveProgressData = {
    coins: pickLooseNum(parsedObj.coins ?? parsedObj.Coins),
    stones: pickLooseNum(parsedObj.stones ?? parsedObj.Stones),
    researchLevels: toNumArray(parsedObj.researchLevel ?? parsedObj.ResearchLevel),
    labSpeedUpSpeed: toNumArray(parsedObj.labSpeedUpSpeed ?? parsedObj.LabSpeedUpSpeed),
    uwUnlocked: toBoolArray(parsedObj.ultimateWeaponUnlocked ?? parsedObj.UltimateWeaponUnlocked),
    uwLevels: toNumArray(parsedObj.ultimateWeaponLevel ?? parsedObj.UltimateWeaponLevel),
    workshopAttack: toNumArray(parsedObj.upgradeWorkshopLevel ?? parsedObj.UpgradeWorkshopLevel),
    workshopDefense: toNumArray(
      parsedObj.upgradeWorkshopDefenseLevel ?? parsedObj.UpgradeWorkshopDefenseLevel,
    ),
    workshopUtility: toNumArray(
      parsedObj.upgradeWorkshopUtilityLevel ?? parsedObj.UpgradeWorkshopUtilityLevel,
    ),
    enhAttack: toNumArray(parsedObj.enhancementLevel ?? parsedObj.EnhancementLevel),
    enhDefense: toNumArray(parsedObj.enhancementDefenseLevel ?? parsedObj.EnhancementDefenseLevel),
    enhUtility: toNumArray(parsedObj.enhancementUtilityLevel ?? parsedObj.EnhancementUtilityLevel),
  }

  const readEnumOrNum = (v: unknown): number => {
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      const inner = o.value__ ?? o.Value ?? o.value ?? o._value ?? o.m_value
      if (inner !== undefined && inner !== null && inner !== v) {
        return readEnumOrNum(inner)
      }
      return 0
    }
    const n = Number(v ?? 0)
    return Number.isFinite(n) ? n : 0
  }

  const readListItems = (v: unknown): unknown[] => {
    if (Array.isArray(v)) return v
    if (ArrayBuffer.isView(v)) return Array.from(v as unknown as ArrayLike<unknown>)
    if (v && typeof v === 'object') {
      const o = v as { _items?: unknown[]; _size?: number }
      if (Array.isArray(o._items)) {
        const size = Number.isFinite(Number(o._size)) ? Number(o._size) : o._items.length
        return o._items.slice(0, Math.max(0, Math.min(o._items.length, size)))
      }
    }
    return []
  }

  const slotLevelsRaw = toNumArray(parsedObj.slotLevels ?? parsedObj.SlotLevels)
  const usesSlotLevels = slotLevelsRaw.length > 0
  const SLOT_INDEX_BY_SLOT: Record<SlotId, number> = {
    cannon: 0,
    armor: 1,
    generator: 2,
    core: 3,
  }

  const rolePriority: Record<ModuleEquippedRole, number> = {
    equipped: 3,
    assist: 2,
    inventory: 1,
  }
  const modulesByGuid = new Map<string, SavedModuleItem>()
  const modulesWithoutGuid: SavedModuleItem[] = []

  const registerModule = (
    rawItem: unknown,
    role: ModuleEquippedRole,
    slotIdxOverride?: number,
    assistSlotLevel?: number,
  ) => {
    if (!rawItem || typeof rawItem !== 'object') return
    const rec = rawItem as Record<string, unknown>
    const infoIndex = Math.floor(Number(rec.infoIndex ?? rec.InfoIndex ?? 0) || 0)
    const rarity = Math.floor(
      readEnumOrNum(rec.currentRarity ?? rec.CurrentRarity ?? rec.rarity ?? rec.Rarity),
    )
    const effects = toNumArray(rec.effects ?? rec.Effects)
    if (infoIndex <= 0 && rarity <= 0 && !effects.some((x) => x > 0)) return
    if (infoIndex <= 0) return

    const slot = slotByInfoIndex(infoIndex)
    const cap = getModuleRarityLevelCap(rarity)
    let level: number
    if (role === 'assist') {
      const rawLv = usesSlotLevels
        ? Number(assistSlotLevel ?? 0)
        : Number(rec.level ?? rec.Level ?? 0)
      level = Math.max(0, Math.min(Math.floor(rawLv || 0), cap))
    } else if (usesSlotLevels) {
      const slIdx = role === 'equipped' && slotIdxOverride !== undefined ? slotIdxOverride : SLOT_INDEX_BY_SLOT[slot]
      const slotLv = Number(slotLevelsRaw[slIdx] ?? 0)
      level = Math.max(0, Math.min(Math.floor(slotLv || 0), cap))
    } else {
      level = Math.max(0, Math.floor(Number(rec.level ?? rec.Level ?? 0) || 0))
    }

    const guid = typeof rec.guid === 'string' ? rec.guid : ''
    const effectLocked = toBoolArray(rec.effectLocked ?? rec.EffectLocked)
    const rerollCounter = Math.max(0, Math.floor(Number(rec.rerollCounter ?? rec.RerollCounter ?? 0) || 0))

    const item: SavedModuleItem = {
      guid,
      infoIndex,
      slot,
      name: getModuleDisplayName(infoIndex),
      rarity,
      level,
      effects,
      effectLocked,
      rerollCounter,
      role,
    }

    if (!guid) {
      modulesWithoutGuid.push(item)
      return
    }

    const existing = modulesByGuid.get(guid)
    if (!existing) {
      modulesByGuid.set(guid, item)
      return
    }

    const incomingBetter = rolePriority[role] > rolePriority[existing.role]
    if (incomingBetter) {
      if (!item.effects.some((x) => x > 0) && existing.effects.some((x) => x > 0)) {
        item.effects = existing.effects.slice()
        item.effectLocked = existing.effectLocked.slice()
      }
      modulesByGuid.set(guid, item)
    } else if (!existing.effects.some((x) => x > 0) && item.effects.some((x) => x > 0)) {
      existing.effects = item.effects.slice()
      existing.effectLocked = item.effectLocked.slice()
    }
  }

  const equippedList = readListItems(parsedObj.moduleEquipped)
  equippedList.forEach((m, idx) => registerModule(m, 'equipped', idx))

  const assistList = readListItems(parsedObj.assistModuleSlots)
  assistList.forEach((slotObj, idx) => {
    if (!slotObj || typeof slotObj !== 'object') return
    const s = slotObj as Record<string, unknown>
    if (s.equippedModule && typeof s.equippedModule === 'object') {
      registerModule(s.equippedModule, 'assist', idx, Number(s.level ?? 0))
    }
  })

  const inventoryList = readListItems(parsedObj.inventory ?? parsedObj.moduleInventory)
  inventoryList.forEach((m) => registerModule(m, 'inventory'))
  if (parsedObj.inventory && parsedObj.moduleInventory) {
    readListItems(parsedObj.moduleInventory).forEach((m) => registerModule(m, 'inventory'))
  }

  const readClusterBans = (v: unknown): number[] =>
    readListItems(v)
      .map((x) => readEnumOrNum(x))
      .filter((n) => n > 0)

  const substatBans: Record<SlotId, number[]> = {
    cannon: readClusterBans(parsedObj.cannonSubstatBans),
    armor: readClusterBans(parsedObj.armorSubstatBans),
    generator: readClusterBans(parsedObj.generatorSubstatBans),
    core: readClusterBans(parsedObj.coreSubstatBans),
  }

  const banResearchLevels: Record<SlotId, number> = {
    cannon: Math.max(
      0,
      Math.min(MODULE_BAN_MAX_LEVELS.cannon, Math.floor(progress.researchLevels[164] ?? 0)),
    ),
    armor: Math.max(
      0,
      Math.min(MODULE_BAN_MAX_LEVELS.armor, Math.floor(progress.researchLevels[165] ?? 0)),
    ),
    generator: Math.max(
      0,
      Math.min(MODULE_BAN_MAX_LEVELS.generator, Math.floor(progress.researchLevels[166] ?? 0)),
    ),
    core: Math.max(
      0,
      Math.min(MODULE_BAN_MAX_LEVELS.core, Math.floor(progress.researchLevels[167] ?? 0)),
    ),
  }

  const rerollShards = Math.max(
    0,
    Math.floor(
      Number(
        pickLooseNum(
          parsedObj.moduleRerollCurrency_v2 ??
            parsedObj.moduleRerollCurrency ??
            parsedObj.ModuleRerollCurrency ??
            parsedObj.moduleRerollCurrencyCurrent ??
            parsedObj.rerollShards,
        ) ?? 0,
      ),
    ),
  )

  const harmonyUnlocked = toBoolArray(parsedObj.harmonyNodesUnlocked)
  let discountSum = 0
  for (const idx of VAULT_HARMONY_REROLL_DISCOUNT_INDICES) {
    if (harmonyUnlocked[idx]) discountSum += 0.025
  }
  const rerollDiscount = Math.max(0, Math.min(0.95, discountSum))

  const isV30 = versionNumber == null || versionNumber <= 0 || versionNumber >= 1320

  const reroll: SaveRerollData = {
    modules: [...modulesByGuid.values(), ...modulesWithoutGuid],
    rerollShards,
    rerollDiscount,
    substatBans,
    banResearchLevels,
    isV30,
  }

  // --- Analytics: Battle History, Tournament Records, Bots, Cards, Assist Efficiency ---
  const decodeDotNetDateTimeMs = (raw: unknown): { ms: number; iso: string | null } => {
    if (raw == null) return { ms: 0, iso: null }
    try {
      const b = typeof raw === 'bigint' ? raw : BigInt(String(raw))
      const ticks = b & ((1n << 62n) - 1n)
      if (ticks <= 0n) return { ms: 0, iso: null }
      const unixTicks = ticks - 621355968000000000n
      let ms = Number(unixTicks / 10000n)
      if (!Number.isFinite(ms) || ms <= 0) return { ms: 0, iso: null }
      const kind = Number(BigInt.asUintN(64, b) >> 62n)
      if (kind === 2) {
        const offMin = new Date(ms).getTimezoneOffset()
        if (Number.isFinite(offMin)) ms += offMin * 60000
      }
      return { ms, iso: new Date(ms).toISOString() }
    } catch {
      return { ms: 0, iso: null }
    }
  }

  const ENEMY_TYPE_KO: Record<number, string> = {
    0: '기본',
    1: '빠름',
    2: '탱크',
    3: '보스',
    4: '원거리',
    5: '수호자',
    6: '흡혈귀',
    7: '분열체',
    8: '분열체',
    9: '광선',
    10: '파괴자',
    11: '지휘관',
    12: '과충전',
  }

  const rawBattleItems = readListItems(parsedObj.battleHistory ?? parsedObj.BattleHistory)
  const battleHistory: BattleHistoryEntry[] = []
  for (const rawEntry of rawBattleItems) {
    if (!rawEntry || typeof rawEntry !== 'object') continue
    const it = rawEntry as Record<string, unknown>
    if (it.battleDate === undefined && it.wave === undefined) continue
    const { ms: dateMs, iso: dateIso } = decodeDotNetDateTimeMs(it.battleDate)
    const tier = Math.max(0, Math.floor(Number(it.tier ?? 0) || 0))
    const wave = Math.max(0, Math.floor(Number(it.wave ?? 0) || 0))
    if (wave <= 0 && tier <= 0) continue
    const realTimeSec = Math.max(0, Number(it.realTime ?? 0) || 0)
    const gameTimeSec = Math.max(0, Number(it.gameTime ?? 0) || 0)
    const coins = Math.max(0, Number(pickLooseNum(it.coinsEarned) ?? 0))
    const cells = Math.max(0, Number(pickLooseNum(it.cellsEarned) ?? 0))
    const rerollShardsVal = Math.max(0, Number(pickLooseNum(it.rerollShardsEarned) ?? 0))
    const isTournament = Boolean(it.isTournament)
    const rawDis = Math.floor(readEnumOrNum(it.dissonanceType ?? it.DissonanceType ?? it.dissonantType))
    const dissonanceType = rawDis >= 1 && rawDis <= 4 ? rawDis : 0
    const killedRaw = it.killedBy ?? it.killedByEnemyType
    let killedBy = ''
    if (killedRaw != null) {
      const kNum = readEnumOrNum(killedRaw)
      if (kNum !== 99 && ENEMY_TYPE_KO[kNum]) killedBy = ENEMY_TYPE_KO[kNum]!
    }
    const numField = (...ks: string[]): number => {
      for (const k of ks) {
        if (it[k] !== undefined && it[k] !== null) {
          const v = pickLooseNum(it[k])
          if (v !== null && Number.isFinite(v)) return Math.max(0, v)
        }
      }
      return 0
    }
    const rawStats = extractBattleRawStats(it, pickLooseNum)
    battleHistory.push({
      id: `save_${dateMs}_${tier}_${wave}_${isTournament ? 1 : 0}`,
      dateMs,
      dateIso,
      tier,
      wave,
      realTimeSec,
      gameTimeSec,
      coins,
      cells,
      rerollShards: rerollShardsVal,
      coinsPerHour: realTimeSec > 0 ? (coins / realTimeSec) * 3600 : 0,
      cellsPerHour: realTimeSec > 0 ? (cells / realTimeSec) * 3600 : 0,
      rerollShardsPerHour: realTimeSec > 0 ? (rerollShardsVal / realTimeSec) * 3600 : 0,
      isTournament,
      dissonanceType,
      killedBy,
      source: 'save',
      details: {
        highestCpm: numField('highestCoinsPerMinute'),
        damageDealt: numField('damageDealt'),
        totalEnemies: Math.floor(numField('totalEnemies')),
        totalElites: Math.floor(numField('totalElites')),
        totalBoss: Math.floor(numField('totalBoss')),
        wavesSkipped: Math.floor(numField('wavesSkipped')),
        attackLevelSkips: Math.floor(numField('attackLevelSkips', 'enemyAttackLevelSkip')),
        healthLevelSkips: Math.floor(numField('healthLevelSkips', 'enemyHealthLevelSkip')),
        deathDefy: Math.floor(numField('deathDefy')),
        gemsThisRound: Math.floor(numField('gemsThisRound') + numField('adGemsThisRound')),
        coinsGoldenTower: numField('coinsFromGoldenTower') + numField('coinsFromGoldenTowerPlus'),
        coinsBlackHole: numField('coinsFromBlackHole'),
        coinsDeathWave: numField('coinsFromDeathWave'),
        coinsSpotlight: numField('coinsFromSpotlight'),
        coinsGoldenBot: numField('goldenBotCoinsEarned'),
        coinsCriticalCoin: numField('coinsFromCriticalCoin'),
        coinsWaveSkip: numField('coinsFromWaveSkip'),
      },
      rawStats: Object.keys(rawStats).length > 0 ? rawStats : undefined,
    })
  }
  battleHistory.sort((a, b) => b.dateMs - a.dateMs || b.wave - a.wave)

  // Tournament records + cross-reference with battleHistory
  const TOURNAMENT_TIER_TO_LEAGUE: Record<number, number> = {
    1: 0,
    3: 1,
    5: 2,
    8: 3,
    12: 4,
    17: 5,
    23: 6,
  }
  const battleTourneyWavesByDay = new Map<number, Map<number, number>>()
  for (const b of battleHistory) {
    if (!b.isTournament || !(b.dateMs > 0) || !(b.wave > 0)) continue
    const league = TOURNAMENT_TIER_TO_LEAGUE[b.tier]
    if (league === undefined) continue
    const day = Math.floor(b.dateMs / 86400000)
    let byLeague = battleTourneyWavesByDay.get(day)
    if (!byLeague) {
      byLeague = new Map()
      battleTourneyWavesByDay.set(day, byLeague)
    }
    byLeague.set(league, Math.max(byLeague.get(league) ?? 0, b.wave))
  }

  const rawTourneyItems = readListItems(parsedObj.tournamentRecords ?? parsedObj.TournamentRecords)
  const tournamentRecords: TournamentRecordEntry[] = []
  for (const rawItem of rawTourneyItems) {
    if (!rawItem || typeof rawItem !== 'object') continue
    const it = rawItem as Record<string, unknown>
    const tournamentNumber = Math.floor(Number(it.tournamentNumber ?? 0) || 0)
    const leagueId = Math.floor(readEnumOrNum(it.leagueID))
    let wave = Math.max(0, Math.floor(Number(it.wave ?? 0) || 0))
    const rankNum = Math.floor(Number(it.rank ?? 0) || 0)
    const rank = rankNum > 0 ? rankNum : null
    const { ms: dateMs, iso: dateIso } = decodeDotNetDateTimeMs(it.date)
    if (!(tournamentNumber > 0 || dateMs > 0) || !(wave > 0 || rank !== null || leagueId > 0)) continue
    let fromBattleHistory = false
    if (rank === null && dateMs > 0) {
      const dayWave = battleTourneyWavesByDay.get(Math.floor(dateMs / 86400000))?.get(leagueId)
      if (dayWave && dayWave > wave) {
        wave = dayWave
        fromBattleHistory = true
      }
    }
    tournamentRecords.push({
      id: `tourney_${tournamentNumber}_${leagueId}_${dateMs}`,
      tournamentNumber,
      leagueId,
      wave,
      rank,
      dateMs,
      dateIso,
      fromBattleHistory,
    })
  }
  tournamentRecords.sort((a, b) => b.dateMs - a.dateMs || b.tournamentNumber - a.tournamentNumber)

  // Per-tier highest wave
  const rawHighestWaves = toNumArray(parsedObj.highestWaveThisTier)
  const startIdx =
    rawHighestWaves.length > 2 &&
    (rawHighestWaves[0] ?? 0) === 0 &&
    (rawHighestWaves[1] ?? 0) > 0
      ? 1
      : 0
  const highestWaveByTier: number[] = []
  for (let t = 1; t <= 24; t++) {
    highestWaveByTier.push(Math.max(0, Math.floor(rawHighestWaves[startIdx + (t - 1)] ?? 0)))
  }

  // Bots
  const currentBotPreset = Math.max(0, Math.floor(Number(parsedObj.currentBotPreset ?? 0) || 0))
  const BOT_KEYS: { id: BotId; name: string; key: string }[] = [
    { id: 'golden', name: '황금 봇', key: 'goldenBotPresets' },
    { id: 'amplify', name: '증폭 봇', key: 'amplifyBotPresets' },
    { id: 'thunder', name: '천둥 봇', key: 'thunderBotPresets' },
    { id: 'flame', name: '화염 봇', key: 'flameBotPresets' },
    { id: 'bot', name: '봇봇', key: 'botBotPresets' },
  ]
  const parseBotPresetObj = (presetRaw: unknown): Record<string, unknown> | null => {
    if (typeof presetRaw === 'string') {
      try {
        return JSON.parse(presetRaw) as Record<string, unknown>
      } catch {
        return null
      }
    }
    if (presetRaw && typeof presetRaw === 'object') {
      return presetRaw as Record<string, unknown>
    }
    return null
  }
  const botRawLists = BOT_KEYS.map(({ id, name, key }) => ({
    id,
    name,
    list: readListItems(parsedObj[key]),
  }))
  const bots: BotSavedState[] = botRawLists.map(({ id, name, list }) => {
    const presetObj = parseBotPresetObj(list[currentBotPreset] ?? list[0])
    const unlocked = Boolean(presetObj?.unlocked)
    const active = Boolean(presetObj?.active ?? unlocked)
    const levels = toNumArray(presetObj?.selectedLevels ?? presetObj?.levels)
    return { id, name, unlocked, active, levels }
  })
  const botPresetNameArr = readListItems(parsedObj.botPresetName).map((v) => String(v ?? '').trim())
  const botPresetSlotCount = Math.max(
    botPresetNameArr.length,
    ...botRawLists.map((b) => b.list.length),
  )
  const botPresets: SaveOverviewStats['botPresets'] = []
  for (let pi = 0; pi < botPresetSlotCount; pi++) {
    const pBots: BotSavedState[] = botRawLists.map(({ id, name, list }) => {
      const presetObj = parseBotPresetObj(list[pi])
      const unlocked = Boolean(presetObj?.unlocked)
      const active = Boolean(presetObj?.active ?? unlocked)
      const levels = toNumArray(presetObj?.selectedLevels ?? presetObj?.levels)
      return { id, name, unlocked, active, levels }
    })
    const anyUnlocked = pBots.some((b) => b.unlocked)
    botPresets.push({
      index: pi,
      name: botPresetNameArr[pi] || `프리셋 ${pi + 1}`,
      isCurrent: pi === currentBotPreset,
      unlocked: anyUnlocked,
      bots: pBots,
    })
  }

  // Cards (Recovery Package = 23, Wave Accelerator = 31)
  const cardUnlocked = toBoolArray(parsedObj.cardUnlocked ?? parsedObj.CardUnlocked)
  const cardLevel = toNumArray(parsedObj.cardLevel ?? parsedObj.CardLevel)
  const getOwnedCardLevel = (cardId: number): number => {
    if (cardUnlocked.length > cardId && !cardUnlocked[cardId]) return 0
    return Math.max(0, Math.min(7, Math.floor(cardLevel[cardId] ?? 0)))
  }
  const recoveryPackageCardLevel = getOwnedCardLevel(23)
  const waveAcceleratorCardLevel = getOwnedCardLevel(31)

  // Assist substat efficiency % per slot
  const assistSubstatEffPct: Record<SlotId, number> = {
    cannon: 0,
    armor: 0,
    generator: 0,
    core: 0,
  }
  const SLOT_BY_IDX: SlotId[] = ['cannon', 'armor', 'generator', 'core']
  assistList.forEach((slotObj, idx) => {
    const slotId = SLOT_BY_IDX[idx]
    if (!slotId || !slotObj || typeof slotObj !== 'object') return
    const s = slotObj as Record<string, unknown>
    const subLv = Math.max(0, Math.floor(Number(s.substatEfficiencyLevel ?? 0) || 0))
    assistSubstatEffPct[slotId] = Math.min(100, subLv)
  })

  const uwOn = toBoolArray(parsedObj.ultimateWeaponOn ?? parsedObj.UltimateWeaponOn)

  // --- Full Overview Stats (matching reference.html 모아보기) ---
  const numOf = (...keys: string[]): number => {
    for (const k of keys) {
      if (parsedObj[k] !== undefined && parsedObj[k] !== null) {
        const v = pickLooseNum(parsedObj[k])
        if (v !== null && Number.isFinite(v)) return v
      }
    }
    return 0
  }

  const rawHighestCoins = toNumArray(parsedObj.highestCoinsEarnedThisTier)
  const rawHighestCells = toNumArray(parsedObj.highestCellsEarnedThisTier)
  const rawRoundsByTier = toNumArray(parsedObj.roundsStartedThisTier)
  const highestCoinsByTier: number[] = []
  const highestCellsByTier: number[] = []
  const roundsByTier: number[] = []
  for (let t = 1; t <= 24; t++) {
    const idx = startIdx + (t - 1)
    highestCoinsByTier.push(Math.max(0, Number(rawHighestCoins[idx] ?? 0) || 0))
    highestCellsByTier.push(Math.max(0, Number(rawHighestCells[idx] ?? 0) || 0))
    roundsByTier.push(Math.max(0, Math.floor(Number(rawRoundsByTier[idx] ?? 0) || 0)))
  }

  const cardMasteryUnlocked = toBoolArray(parsedObj.cardMasteryUnlocked)
  const cardSlotsUnlocked = Math.max(0, Math.floor(numOf('slotsUnlocked')))

  // Card Presets (stride 28 slots per preset, matching reference.html)
  const presetNameArr = readListItems(parsedObj.presetName).map((v) => String(v ?? '').trim())
  const wsPresetNameArr = readListItems(parsedObj.workshopPresetName).map((v) =>
    String(v ?? '').trim(),
  )
  const currentCardPreset = Math.floor(numOf('currentPreset'))
  const slotPresetCardInt = readListItems(parsedObj.slotPresetCardInt).map((x) =>
    Math.floor(readEnumOrNum(x)),
  )
  const slotPresetCardAssignedBool = toBoolArray(parsedObj.slotPresetCardAssignedBool)
  const CARDS_PER_PRESET = 28
  const cardPresetCount =
    slotPresetCardInt.length >= CARDS_PER_PRESET
      ? Math.floor(slotPresetCardInt.length / CARDS_PER_PRESET)
      : Math.max(presetNameArr.length, 0)
  const cardPresets: SaveOverviewStats['cardPresets'] = []
  for (let pi = 0; pi < cardPresetCount; pi++) {
    const start = pi * CARDS_PER_PRESET
    const ids = slotPresetCardInt.slice(start, start + CARDS_PER_PRESET)
    const assigned = slotPresetCardAssignedBool.slice(start, start + CARDS_PER_PRESET)
    const equippedIds: number[] = []
    for (let si = 0; si < ids.length; si++) {
      const id = ids[si] ?? 0
      const isAssigned = assigned.length > si ? Boolean(assigned[si]) : id > 0
      if (isAssigned && id >= 0) equippedIds.push(id)
    }
    const name = presetNameArr[pi] || wsPresetNameArr[pi] || `프리셋 ${pi + 1}`
    cardPresets.push({
      index: pi,
      name,
      isCurrent: pi === currentCardPreset,
      cardIds: equippedIds,
    })
  }

  // Module Presets
  const currentModulePreset = Math.floor(numOf('currentModulePreset'))
  const modulePresetsRaw = readListItems(parsedObj.modulePresets)
  const modulePresets: SaveOverviewStats['modulePresets'] = modulePresetsRaw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p, idx) => ({
      index: idx,
      name: String(p.presetName ?? '').trim() || `프리셋 ${idx + 1}`,
      isCurrent: idx === currentModulePreset,
      primaryGuids: readListItems(p.primaryModuleGuids).map((x) => String(x ?? '').trim()),
      assistGuids: readListItems(p.assistModuleGuids).map((x) => String(x ?? '').trim()),
    }))

  // Guardian Presets
  const currentGuardianPreset = Math.floor(numOf('currentGuardianPreset'))
  const guardianPresetsRaw = readListItems(parsedObj.guardianPresets)
  const guardianPresets: SaveOverviewStats['guardianPresets'] = guardianPresetsRaw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p, idx) => ({
      index: idx,
      name: String(p.presetName ?? '').trim() || `프리셋 ${idx + 1}`,
      isCurrent: idx === currentGuardianPreset,
      unlocked: Boolean(p.unlocked),
      slotsUnlocked: Math.max(0, Math.floor(readEnumOrNum(p.slotsUnlocked))),
      chips: readListItems(p.chipSlot)
        .map((c) => Math.floor(readEnumOrNum(c)))
        .filter((c) => c >= 0),
    }))

  // Workshop Presets (with per-preset level arrays)
  const currentWorkshopPreset = Math.floor(numOf('currentWorkshopPreset'))
  const presetWsCoins = toNumArray(parsedObj.presetTotalCoinsSpentWorkshop)
  const presetEnhCoins = toNumArray(parsedObj.presetTotalCoinsSpentEnhancements)
  const wsPresetCount = Math.max(
    wsPresetNameArr.length,
    presetWsCoins.length,
    presetEnhCoins.length,
  )
  const cutPresetArr = (raw: unknown, pi: number): number[] => {
    const items = readListItems(raw)
    if (items.length === 0) return []
    const el = items[pi]
    if (
      Array.isArray(el) ||
      ArrayBuffer.isView(el) ||
      (el && typeof el === 'object' && '_items' in (el as Record<string, unknown>))
    ) {
      return toNumArray(el)
    }
    const flat = toNumArray(items)
    if (!wsPresetCount || flat.length === 0) return []
    const stride = Math.floor(flat.length / wsPresetCount)
    if (stride <= 0) return []
    return flat.slice(pi * stride, (pi + 1) * stride)
  }
  const workshopPresets: SaveOverviewStats['workshopPresets'] = []
  for (let pi = 0; pi < wsPresetCount; pi++) {
    const isCur = pi === currentWorkshopPreset
    const wsCoins = isCur ? numOf('totalCoinsSpentWorkshop') : (presetWsCoins[pi] ?? 0)
    const enhCoins = isCur ? numOf('totalCoinsSpentEnhancements') : (presetEnhCoins[pi] ?? 0)
    workshopPresets.push({
      index: pi,
      name: wsPresetNameArr[pi] || `프리셋 ${pi + 1}`,
      isCurrent: isCur,
      workshopCoinsSpent: wsCoins,
      enhCoinsSpent: enhCoins,
      attack: isCur ? progress.workshopAttack : cutPresetArr(parsedObj.presetUpgradeWorkshopLevel, pi),
      defense: isCur ? progress.workshopDefense : cutPresetArr(parsedObj.presetUpgradeWorkshopDefenseLevel, pi),
      utility: isCur ? progress.workshopUtility : cutPresetArr(parsedObj.presetUpgradeWorkshopUtilityLevel, pi),
      enhAttack: isCur ? progress.enhAttack : cutPresetArr(parsedObj.presetEnhancementLevel, pi),
      enhDefense: isCur ? progress.enhDefense : cutPresetArr(parsedObj.presetEnhancementDefenseLevel, pi),
      enhUtility: isCur ? progress.enhUtility : cutPresetArr(parsedObj.presetEnhancementUtilityLevel, pi),
    })
  }

  // Active Labs (5 slots: running research index, speed, remaining speedup & completion date)
  const labResearchInt = toNumArray(parsedObj.labResearchInt)
  const labActiveBool = toBoolArray(parsedObj.labActiveBool)
  const labSpeedUpRemainingSeconds = toNumArray(parsedObj.labSpeedUpRemainingSeconds)
  const researchPercentComplete = toNumArray(parsedObj.researchPercentComplete)
  const researchCompleteDateRaw = readListItems(parsedObj.researchCompleteDate)
  const activeLabs: SaveOverviewStats['activeLabs'] = []
  const labSlotCount = Math.max(labResearchInt.length, labActiveBool.length, progress.labSpeedUpSpeed.length)
  for (let i = 0; i < labSlotCount; i++) {
    const absIdx = Math.floor(labResearchInt[i] ?? -1)
    const active = Boolean(labActiveBool[i])
    const speed = Number(progress.labSpeedUpSpeed[i] ?? 1) || 1
    const speedUpRemSec = Math.max(0, Number(labSpeedUpRemainingSeconds[i] ?? 0) || 0)
    if (absIdx < 0 && !active && speedUpRemSec <= 0) continue
    const pct = absIdx >= 0 ? Number(researchPercentComplete[absIdx] ?? 0) || 0 : 0
    const compMs =
      absIdx >= 0 && researchCompleteDateRaw[absIdx] !== undefined
        ? decodeDotNetDateTimeMs(researchCompleteDateRaw[absIdx]).ms
        : 0
    activeLabs.push({
      slot: i,
      absIdx,
      active,
      speed,
      speedUpRemSec,
      percentComplete: pct,
      completeDateMs: compMs,
    })
  }

  // Dissonance waves by tier (index 0 = tournament, 1..24 = T1..T24)
  const dissonanceWaves: SaveOverviewStats['dissonanceWaves'] = {
    damage: toNumArray(parsedObj.dissonanceDamageBoost),
    health: toNumArray(parsedObj.dissonanceHealthBoost),
    coin: toNumArray(parsedObj.dissonanceCoinBoost),
    ult: toNumArray(parsedObj.dissonanceUltDamageBoost),
  }

  // Battle Sliders & Target Priority
  const optNum = (...keys: string[]): number | null => {
    for (const k of keys) {
      if (parsedObj[k] !== undefined && parsedObj[k] !== null) {
        const v = pickLooseNum(parsedObj[k])
        if (v !== null && Number.isFinite(v)) return v
      }
    }
    return null
  }
  const rawWsOrb = optNum('savedWorkshopOrbDistance', 'workshopOrbDistance') ?? 0
  const rawInnerOrb = optNum('savedInnerOrbDistance', 'innerOrbDistance') ?? 0
  const battleSliders: SaveOverviewStats['battleSliders'] = {
    rangeLevelSelected: optNum('rangeLevelSelected'),
    shockwaveSizeLevelSelected: optNum('shockwaveSizeLevelSelected'),
    swampRangeLevelSelected: optNum('swampRangeLevelSelected'),
    workshopOrbDistanceM: rawWsOrb > 0 ? Math.round(rawWsOrb * 1000) / 100 : 0,
    innerOrbDistanceM: rawInnerOrb > 0 ? Math.round(rawInnerOrb * 1000) / 100 : 0,
    damageAdjustmentLog: optNum('damageAdjustmentLog'),
    targetPriority: Math.floor(readEnumOrNum(parsedObj.targetPriority)),
    targetPriorityList: readListItems(parsedObj.targetPriorityList).map((x) =>
      Math.floor(readEnumOrNum(x)),
    ),
  }

  // Perk Presets
  const currentPerkPreset = Math.floor(numOf('currentPerkPreset'))
  const perkPresetsRaw = readListItems(parsedObj.perkPresets)
  const perkPresets: SaveOverviewStats['perkPresets'] = perkPresetsRaw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p, idx) => {
      const fSlots = toNumArray(p.firstPerkIndices).filter((x) => x >= 0)
      const singleF = p.firstPerkIndex !== undefined ? Math.floor(readEnumOrNum(p.firstPerkIndex)) : -1
      const firstSlots = fSlots.length > 0 ? fSlots : singleF >= 0 ? [singleF] : []
      const banIds = toNumArray(p.bannedPerkIndices ?? p.bannedPerksIndex).filter((x) => x >= 0)
      const autoIds = toNumArray(p.autoPickOrder).filter((x) => x >= 0)
      return {
        index: idx,
        name: String(p.presetName ?? '').trim() || `프리셋 ${idx + 1}`,
        isCurrent: idx === currentPerkPreset,
        firstSlots,
        banIds,
        autoIds,
      }
    })

  // Global Presets (v29)
  const currentGlobalPreset = Math.floor(numOf('currentGlobalPreset'))
  const globalPresetsRaw = readListItems(parsedObj.globalPresets)
  const globalPresets: SaveOverviewStats['globalPresets'] = globalPresetsRaw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p, idx) => ({
      index: idx,
      name: String(p.presetName ?? '').trim() || `글로벌 ${idx + 1}`,
      isCurrent: idx === currentGlobalPreset,
      workshopIdx: Math.floor(readEnumOrNum(p.workshopIndex)),
      cardsIdx: Math.floor(readEnumOrNum(p.cardsIndex)),
      botsIdx: Math.floor(readEnumOrNum(p.botsIndex)),
      modulesIdx: Math.floor(readEnumOrNum(p.modulesIndex)),
      guardiansIdx: Math.floor(readEnumOrNum(p.guardiansIndex)),
      perksIdx:
        p.perksIndex !== undefined && p.perksIndex !== null
          ? Math.floor(readEnumOrNum(p.perksIndex))
          : null,
    }))

  // Guardian
  const guardianSlotsUnlocked = Math.max(0, Math.floor(numOf('guardianSlotsUnlocked')))
  const guardianChipUnlocked = toBoolArray(parsedObj.guardianChipUnlocked)
  const guardianChipSlot = readListItems(parsedObj.guardianChipSlot).map((x) => readEnumOrNum(x))
  const guardianChipLevel = toNumArray(parsedObj.guardianChipLevel)

  // Perks
  const rawFirstPerks = toNumArray(parsedObj.firstPerkIndices)
  const singleFirstPerk = Math.floor(numOf('firstPerkIndex'))
  const perkFirstIndices =
    rawFirstPerks.length > 0
      ? rawFirstPerks.filter((x) => x >= 0)
      : singleFirstPerk >= 0 && parsedObj.firstPerkIndex !== undefined
        ? [singleFirstPerk]
        : []
  const perkBannedIndices = toNumArray(parsedObj.bannedPerksIndex).filter((x) => x >= 0)
  const perkAutoPickOrder = toNumArray(parsedObj.autoPickOrder).filter((x) => x >= 0)

  // Relics (NRBF elements can be RelicState enum objects { value__: 0|1|2 } or plain ints)
  const relicsRaw = readListItems(parsedObj.relicsUnlocked).map((x) => readEnumOrNum(x))
  const relicsOwnedCount = relicsRaw.filter((v) => v > 0).length
  const relicsTotalCount = relicsRaw.length

  // Vault (v29 + legacy)
  const vaultObj = parsedObj.vault as Record<string, unknown> | null | undefined
  let vaultIsV29 = false
  let vaultV29GroupsCount = 0
  const vaultV29Upgrades: Array<{ id: number; level: number }> = []
  if (vaultObj && typeof vaultObj === 'object') {
    vaultIsV29 = true
    const gField = vaultObj['<UnlockedGroups>k__BackingField'] as Record<string, unknown> | undefined
    const gEls = readListItems(gField?.Elements ?? gField?.elements ?? gField)
    vaultV29GroupsCount = gEls.length
    const uField = vaultObj['<UpgradesLevel>k__BackingField'] as Record<string, unknown> | undefined
    const kvPairs = readListItems(uField?.KeyValuePairs ?? uField?.keyValuePairs)
    if (kvPairs.length > 0) {
      for (const pair of kvPairs) {
        if (!pair || typeof pair !== 'object') continue
        const p = pair as Record<string, unknown>
        const id = readEnumOrNum(p.key ?? p.Key)
        const level = Math.floor(Number(p.value ?? p.Value ?? 0) || 0)
        if (id > 0 && level > 0) vaultV29Upgrades.push({ id, level })
      }
    } else if (uField) {
      const ks = readListItems(uField.Keys ?? uField.keys)
      const vs = toNumArray(uField.Values ?? uField.values)
      for (let i = 0; i < ks.length; i++) {
        const id = readEnumOrNum(ks[i])
        const level = Math.floor(Number(vs[i] ?? 0) || 0)
        if (id > 0 && level > 0) vaultV29Upgrades.push({ id, level })
      }
    }
  }
  const vaultPowerUnlocked = toBoolArray(parsedObj.powerNodesUnlocked)
  const vaultPowerLevels = toNumArray(parsedObj.powerNodesLevel)

  const rerollLifetimeRaw = numOf('moduleRerollCurrencyLifetime_v2', 'moduleRerollCurrencyLifetime')
  const rerollLifetimeFallback =
    rerollLifetimeRaw > 0
      ? rerollLifetimeRaw
      : battleHistory.reduce((s, b) => s + b.rerollShards, 0)

  const overview: SaveOverviewStats = {
    gameStartedDateIso: decodeDotNetDateTimeMs(parsedObj.gameStartedDate).iso,
    currencies: {
      coinsCur: numOf('coins', 'Coins'),
      coinsTotal: numOf('totalCoinsEarned'),
      gemsCur: numOf('gems', 'Gems'),
      gemsTotal: numOf('totalGemsEarned') + numOf('totalGemsBought'),
      stonesCur: numOf('stones', 'Stones'),
      stonesTotal: numOf('totalStonesEarned') + numOf('totalStonesBought'),
      cellsCur: numOf('cells', 'Cells'),
      cellsTotal: numOf('totalCellsEarned_v2', 'totalCellsEarned'),
      keysCur: numOf('keys'),
      keysTotal: numOf('totalKeysEarned'),
      keysSpent: numOf('totalKeysSpent'),
      medalsCur: numOf('medals'),
      medalsTotal: numOf('totalMedalsEarned'),
      tokensCur: numOf('tokens'),
      tokensTotal: numOf('totalTokensEarned'),
      bitsCur: numOf('bits'),
      bitsTotal: numOf('totalBitsEarned'),
      rerollCur: rerollShards,
      rerollTotal: rerollLifetimeFallback,
    },
    lifetime: {
      totalWavesCompleted: Math.floor(numOf('totalWavesCompleted')),
      totalEnemiesDestroyed: Math.floor(numOf('totalEnemiesDestroyed')),
      totalWavesSkipped: Math.floor(numOf('totalWavesSkipped')),
      researchesComplete: Math.floor(numOf('researchesComplete')),
      totalFreeUpgrades: Math.floor(
        numOf('totalFreeAttackUpgrades') +
          numOf('totalFreeDefenseUpgrades') +
          numOf('totalFreeUtilityUpgrades'),
      ),
      totalCoinsSpentWorkshop: numOf('totalCoinsSpentWorkshop'),
      totalCoinsSpentResearch: numOf('totalCoinsSpentOnResearch'),
      totalDamageDealt: numOf('totalDamageDealt', 'damageDealtThisRound'),
    },
    highestCoinsByTier,
    highestCellsByTier,
    roundsByTier,
    cardUnlocked,
    cardLevel,
    cardMasteryUnlocked,
    cardSlotsUnlocked,
    cardPresets,
    modulePresets,
    guardianPresets,
    botPresets,
    workshopPresets,
    perkPresets,
    globalPresets,
    activeLabs,
    dissonanceWaves,
    battleSliders,
    guardianSlotsUnlocked,
    guardianChipUnlocked,
    guardianChipSlot,
    guardianChipLevel,
    perkFirstIndices,
    perkBannedIndices,
    perkAutoPickOrder,
    relicsUnlocked: relicsRaw,
    relicsOwnedCount,
    relicsTotalCount,
    vaultIsV29,
    vaultV29GroupsCount,
    vaultV29Upgrades,
    vaultHarmonyUnlocked: harmonyUnlocked,
    vaultPowerUnlocked,
    vaultPowerLevels,
  }

  const analytics: SaveAnalyticsData = {
    battleHistory,
    tournamentRecords,
    highestWaveByTier,
    bots,
    currentBotPreset,
    uwOn,
    recoveryPackageCardLevel,
    waveAcceleratorCardLevel,
    assistSubstatEffPct,
    overview,
  }

  const summaryText =
    `파싱 방식: ${method} · 전체 키 ${Object.keys(parsedObj).length}개\n` +
    (hasRealRngState ? `실제 moduleRandom 상태(s0~s3) 및 천장(${pity ?? 0}) 자동 적용됨\n` : '') +
    JSON.stringify(summaryObj, null, 2)

  return {
    fileName: file.name,
    fileSize: file.size,
    method,
    totalKeys: Object.keys(parsedObj).length,
    hasRealRngState,
    seed,
    pity,
    rarePity,
    gems,
    versionNumber,
    fiveStarIndexes,
    progress,
    reroll,
    analytics,
    summaryText,
  }
}
