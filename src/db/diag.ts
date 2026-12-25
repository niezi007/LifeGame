export interface DiagEntry {
  t: number
  tag: string
  detail?: string
}

const KEY = 'lg:diag'
const MAX = 120

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    return null
  }
}

function safeDetail(detail: unknown): string {
  if (detail instanceof Error) return `${detail.name}: ${detail.message}`
  if (typeof detail === 'string') return detail
  try {
    return JSON.stringify(detail)
  } catch {
    return String(detail)
  }
}

export function readDiagLog(): DiagEntry[] {
  const s = storage()
  if (!s) return []
  try {
    const raw = s.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as DiagEntry[]) : []
  } catch {
    return []
  }
}

/**
 * 把一条诊断信息写入 localStorage 的环形缓冲。
 * 故意不用 IndexedDB：它可能在后台冻结后出问题，日志必须独立且同步可写。
 */
export function diagLog(tag: string, detail?: unknown): void {
  const s = storage()
  if (!s) return
  try {
    const list = readDiagLog()
    const entry: DiagEntry = { t: Date.now(), tag }
    if (detail !== undefined) entry.detail = safeDetail(detail)
    list.push(entry)
    while (list.length > MAX) list.shift()
    s.setItem(KEY, JSON.stringify(list))
  } catch {
    // 存储不可用时静默忽略，日志不能影响主流程
  }
}

export function clearDiagLog(): void {
  const s = storage()
  if (!s) return
  try {
    s.removeItem(KEY)
  } catch {
    // ignore
  }
}

export function formatDiagTime(t: number): string {
  const d = new Date(t)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
