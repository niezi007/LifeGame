import { LEVELS } from './constants'
import type { Checkin, LedgerEntry, LevelDef } from './types'

const DAY_MS = 24 * 60 * 60 * 1000

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

/** 本地日期 YYYY-MM-DD（自然日 00:00 切分） */
export function gameDateOf(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function todayStr(now: number = Date.now()): string {
  return gameDateOf(now)
}

/** 解析 YYYY-MM-DD 为本地零点 */
export function parseDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function dateAdd(date: string, days: number): string {
  const d = parseDate(date)
  d.setDate(d.getDate() + days)
  return gameDateOf(d.getTime())
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / DAY_MS)
}

/** 以周一为一周开始 */
export function weekRange(dateStr: string): { start: string; end: string; dates: string[] } {
  const dow = parseDate(dateStr).getDay() // 0=周日
  const offset = (dow + 6) % 7 // 周一=0
  const start = dateAdd(dateStr, -offset)
  const dates = Array.from({ length: 7 }, (_, i) => dateAdd(start, i))
  return { start, end: dates[6], dates }
}

const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六']

export function weekdayShort(dateStr: string): string {
  return WEEKDAY_CN[parseDate(dateStr).getDay()]
}

export function monthDay(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map(Number)
  return `${m}.${d}`
}

export function levelForXp(xp: number): {
  current: LevelDef
  next: LevelDef | null
  into: number
  need: number
  progress: number
} {
  let idx = 0
  for (let i = 0; i < LEVELS.length; i++) {
    if (xp >= LEVELS[i].xp) idx = i
  }
  const current = LEVELS[idx]
  const next = LEVELS[idx + 1] ?? null
  const into = xp - current.xp
  const need = next ? next.xp - current.xp : 0
  const progress = next ? Math.min(1, into / need) : 1
  return { current, next, into, need, progress }
}

/** 连续活跃天数：当天有打卡从今天倒数；否则若昨天有打卡从昨天倒数；否则为 0 */
export function computeStreak(dates: string[], today: string): { current: number; longest: number } {
  const set = new Set(dates)
  const sorted = [...set].sort()

  let longest = 0
  let run = 0
  let prev: string | null = null
  for (const d of sorted) {
    if (prev && diffDays(prev, d) === 1) run += 1
    else run = 1
    if (run > longest) longest = run
    prev = d
  }

  let cursor: string | null = null
  if (set.has(today)) cursor = today
  else {
    const yesterday = dateAdd(today, -1)
    if (set.has(yesterday)) cursor = yesterday
  }
  let current = 0
  while (cursor && set.has(cursor)) {
    current += 1
    cursor = dateAdd(cursor, -1)
  }
  return { current, longest }
}

export function sumEnergy(ledger: LedgerEntry[]): number {
  return ledger.reduce((sum, e) => sum + e.delta, 0)
}

/** 经验 = 历史累计获得的正向能量（只增不减） */
export function sumXp(ledger: LedgerEntry[]): number {
  return ledger.reduce((sum, e) => sum + (e.delta > 0 ? e.delta : 0), 0)
}

export interface BadgeInput {
  totalCheckins: number
  habitCounts: Record<string, number>
  longestStreak: number
  totalPositiveEnergy: number
  redemptionCount: number
  hasPerfectDay: boolean
}

export function evalBadges(input: BadgeInput): string[] {
  const earned: string[] = []
  const add = (code: string, ok: boolean) => {
    if (ok) earned.push(code)
  }
  add('first_checkin', input.totalCheckins >= 1)
  add('streak_7', input.longestStreak >= 7)
  add('streak_14', input.longestStreak >= 14)
  add('streak_30', input.longestStreak >= 30)
  add('streak_60', input.longestStreak >= 60)
  add('streak_100', input.longestStreak >= 100)
  add('early_sleep_20', (input.habitCounts['sleep_before_12'] ?? 0) >= 20)
  add('early_rise_20', (input.habitCounts['wake_before_9'] ?? 0) >= 20)
  add('meditation_30', (input.habitCounts['meditation_10'] ?? 0) >= 30)
  add('reading_30', (input.habitCounts['read_book_1h'] ?? 0) >= 30)
  add('ai_50', (input.habitCounts['study_ai_1h'] ?? 0) >= 50)
  add('first_redeem', input.redemptionCount >= 1)
  add('energy_1000', input.totalPositiveEnergy >= 1000)
  add('perfect_day', input.hasPerfectDay)
  return earned
}

export function countByHabit(checkins: Checkin[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const c of checkins) counts[c.habitId] = (counts[c.habitId] ?? 0) + 1
  return counts
}

export function hasPerfectDay(checkins: Checkin[], habitIds: string[]): boolean {
  if (habitIds.length === 0) return false
  const byDate = new Map<string, Set<string>>()
  for (const c of checkins) {
    let s = byDate.get(c.gameDate)
    if (!s) {
      s = new Set()
      byDate.set(c.gameDate, s)
    }
    s.add(c.habitId)
  }
  for (const s of byDate.values()) {
    if (habitIds.every((id) => s.has(id))) return true
  }
  return false
}

export function positiveByDate(ledger: LedgerEntry[]): Record<string, number> {
  const map: Record<string, number> = {}
  for (const e of ledger) {
    if (e.delta > 0) map[e.gameDate] = (map[e.gameDate] ?? 0) + e.delta
  }
  return map
}
