import Dexie, { type Table } from 'dexie'
import { HABITS, RETIRED_REWARD_IDS, REWARDS, STREAK_MILESTONES } from '../domain/constants'
import {
  computeStreak,
  countByHabit,
  evalBadges,
  hasPerfectDay,
  sumEnergy,
  todayStr,
} from '../domain/game'
import type {
  Checkin,
  Habit,
  LedgerEntry,
  Redemption,
  Reward,
  UserBadge,
} from '../domain/types'

export interface MetaRow {
  key: string
  value: string
}

export interface ExportPayload {
  version: number
  exportedAt: number
  habits: Habit[]
  checkins: Checkin[]
  ledger: LedgerEntry[]
  rewards: Reward[]
  redemptions: Redemption[]
  userBadges: UserBadge[]
  meta: MetaRow[]
}

class LifeGameDB extends Dexie {
  habits!: Table<Habit, string>
  checkins!: Table<Checkin, string>
  ledger!: Table<LedgerEntry, string>
  rewards!: Table<Reward, string>
  redemptions!: Table<Redemption, string>
  userBadges!: Table<UserBadge, string>
  meta!: Table<MetaRow, string>

  constructor() {
    super('life-game')
    this.version(1).stores({
      habits: 'id, sortOrder, active',
      checkins: 'id, habitId, gameDate, [habitId+gameDate]',
      ledger: 'id, type, gameDate, createdAt',
      rewards: 'id, category, active',
      redemptions: 'id, redeemedAt',
      userBadges: 'code, earnedAt',
      meta: 'key',
    })
  }
}

export const db = new LifeGameDB()

function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

type SeedItem = { id: string; active: boolean }

/**
 * 把种子定义同步到已有本地库：
 * - 新 id → 插入
 * - 已有 id 但字段变了（名称/分值/顺序等）→ 更新定义，历史打卡与流水不动
 * - 常量里删掉的 id → 软下线（active=false），不物理删除，历史统计仍可追溯
 */
async function syncSeed<T extends SeedItem>(
  table: Table<T, string>,
  seeds: T[],
): Promise<void> {
  const existing = await table.toArray()
  const byId = new Map(existing.map((e) => [e.id, e]))
  const seedIds = new Set(seeds.map((s) => s.id))

  const toPut: T[] = []
  for (const s of seeds) {
    const cur = byId.get(s.id)
    if (!cur || JSON.stringify(cur) !== JSON.stringify(s)) toPut.push(s)
  }
  const toRetire: T[] = existing
    .filter((e) => e.active && !seedIds.has(e.id))
    .map((e) => ({ ...e, active: false }))

  if (toPut.length > 0) await table.bulkPut(toPut)
  if (toRetire.length > 0) await table.bulkPut(toRetire)
}

export async function syncSeedData(
  habits: Habit[] = HABITS,
  rewards: Reward[] = REWARDS,
): Promise<void> {
  await syncSeed(db.habits, habits)
  await syncSeed(db.rewards, rewards)
}

export async function initDB(): Promise<void> {
  await db.open()
  await syncSeedData()
  if (RETIRED_REWARD_IDS.length > 0) await db.rewards.bulkDelete(RETIRED_REWARD_IDS)
}

export async function addCheckin(
  habitId: string,
): Promise<{ ok: boolean; reason?: string; energy?: number }> {
  const habit = await db.habits.get(habitId)
  if (!habit) return { ok: false, reason: '习惯不存在' }

  const gameDate = todayStr()
  const todays = await db.checkins
    .where('[habitId+gameDate]')
    .equals([habitId, gameDate])
    .toArray()

  if (!habit.repeatable && todays.length >= 1) return { ok: false, reason: '今日已完成' }
  if (habit.repeatable && habit.dailyLimit != null && todays.length >= habit.dailyLimit) {
    return { ok: false, reason: '今日已达上限' }
  }

  const now = Date.now()
  const checkin: Checkin = { id: uuid(), habitId, gameDate, checkedAt: now }
  const entry: LedgerEntry = {
    id: uuid(),
    delta: habit.energy,
    type: 'checkin',
    refId: checkin.id,
    gameDate,
    createdAt: now,
  }

  await db.transaction('rw', db.checkins, db.ledger, async () => {
    await db.checkins.add(checkin)
    await db.ledger.add(entry)
  })
  await evaluateProgress()
  return { ok: true, energy: habit.energy }
}

export async function undoLastCheckin(habitId: string): Promise<{ ok: boolean; energy?: number }> {
  const gameDate = todayStr()
  const todays = await db.checkins
    .where('[habitId+gameDate]')
    .equals([habitId, gameDate])
    .toArray()
  if (todays.length === 0) return { ok: false }

  todays.sort((a, b) => b.checkedAt - a.checkedAt)
  const latest = todays[0]
  const habit = await db.habits.get(habitId)

  await db.transaction('rw', db.checkins, db.ledger, async () => {
    await db.checkins.delete(latest.id)
    const entries = await db.ledger
      .where('type')
      .equals('checkin')
      .filter((e) => e.refId === latest.id)
      .toArray()
    await db.ledger.bulkDelete(entries.map((e) => e.id))
  })
  return { ok: true, energy: habit?.energy ?? 0 }
}

export async function redeemReward(
  rewardId: string,
): Promise<{ ok: boolean; reason?: string }> {
  const reward = await db.rewards.get(rewardId)
  if (!reward) return { ok: false, reason: '礼品不存在' }

  const ledger = await db.ledger.toArray()
  const balance = sumEnergy(ledger)
  if (balance < reward.cost) return { ok: false, reason: `还差 ${reward.cost - balance} 能量` }

  const now = Date.now()
  const redemption: Redemption = {
    id: uuid(),
    rewardId,
    rewardName: reward.name,
    cost: reward.cost,
    redeemedAt: now,
    fulfilledAt: null,
  }
  const entry: LedgerEntry = {
    id: uuid(),
    delta: -reward.cost,
    type: 'redeem',
    refId: redemption.id,
    gameDate: todayStr(),
    createdAt: now,
    note: reward.name,
  }

  await db.transaction('rw', db.redemptions, db.ledger, async () => {
    await db.redemptions.add(redemption)
    await db.ledger.add(entry)
  })
  await evaluateProgress()
  return { ok: true }
}

export async function fulfillRedemption(id: string): Promise<void> {
  await db.redemptions.update(id, { fulfilledAt: Date.now() })
}

export async function evaluateProgress(): Promise<void> {
  const [checkins, habits, ledger, redemptions, userBadges, metaRows] = await Promise.all([
    db.checkins.toArray(),
    db.habits.toArray(),
    db.ledger.toArray(),
    db.redemptions.toArray(),
    db.userBadges.toArray(),
    db.meta.toArray(),
  ])

  const today = todayStr()
  const streak = computeStreak(
    checkins.map((c) => c.gameDate),
    today,
  )

  const awardedRow = metaRows.find((m) => m.key === 'milestone_awarded')
  let awarded: number[] = []
  try {
    awarded = awardedRow ? (JSON.parse(awardedRow.value) as number[]) : []
  } catch {
    awarded = []
  }

  const now = Date.now()
  const newEntries: LedgerEntry[] = []
  for (const m of STREAK_MILESTONES) {
    if (streak.current >= m.days && !awarded.includes(m.days)) {
      awarded.push(m.days)
      newEntries.push({
        id: uuid(),
        delta: m.energy,
        type: 'streak_bonus',
        gameDate: today,
        createdAt: now,
        note: `连续 ${m.days} 天`,
      })
    }
  }

  if (newEntries.length > 0) {
    await db.transaction('rw', db.ledger, db.meta, async () => {
      await db.ledger.bulkAdd(newEntries)
      await db.meta.put({ key: 'milestone_awarded', value: JSON.stringify(awarded) })
    })
    ledger.push(...newEntries)
  }

  const habitIds = habits.filter((h) => h.active).map((h) => h.id)
  const totalPositiveEnergy = ledger.reduce((s, e) => s + (e.delta > 0 ? e.delta : 0), 0)
  const earned = evalBadges({
    totalCheckins: checkins.length,
    habitCounts: countByHabit(checkins),
    longestStreak: streak.longest,
    totalPositiveEnergy,
    redemptionCount: redemptions.length,
    hasPerfectDay: hasPerfectDay(checkins, habitIds),
  })

  const owned = new Set(userBadges.map((b) => b.code))
  const toAdd: UserBadge[] = earned
    .filter((code) => !owned.has(code))
    .map((code) => ({ code, earnedAt: now }))
  if (toAdd.length > 0) await db.userBadges.bulkAdd(toAdd)
}

export async function exportData(): Promise<ExportPayload> {
  const [habits, checkins, ledger, rewards, redemptions, userBadges, meta] = await Promise.all([
    db.habits.toArray(),
    db.checkins.toArray(),
    db.ledger.toArray(),
    db.rewards.toArray(),
    db.redemptions.toArray(),
    db.userBadges.toArray(),
    db.meta.toArray(),
  ])
  return {
    version: 1,
    exportedAt: Date.now(),
    habits,
    checkins,
    ledger,
    rewards,
    redemptions,
    userBadges,
    meta,
  }
}

export async function importData(payload: ExportPayload): Promise<void> {
  if (
    !payload ||
    payload.version !== 1 ||
    !Array.isArray(payload.habits) ||
    !Array.isArray(payload.checkins) ||
    !Array.isArray(payload.ledger) ||
    !Array.isArray(payload.rewards) ||
    !Array.isArray(payload.redemptions) ||
    !Array.isArray(payload.userBadges) ||
    !Array.isArray(payload.meta)
  ) {
    throw new Error('备份文件格式不正确')
  }

  await db.transaction(
    'rw',
    [db.habits, db.checkins, db.ledger, db.rewards, db.redemptions, db.userBadges, db.meta],
    async () => {
      await Promise.all([
        db.habits.clear(),
        db.checkins.clear(),
        db.ledger.clear(),
        db.rewards.clear(),
        db.redemptions.clear(),
        db.userBadges.clear(),
        db.meta.clear(),
      ])
      if (payload.habits.length) await db.habits.bulkAdd(payload.habits)
      if (payload.checkins.length) await db.checkins.bulkAdd(payload.checkins)
      if (payload.ledger.length) await db.ledger.bulkAdd(payload.ledger)
      if (payload.rewards.length) await db.rewards.bulkAdd(payload.rewards)
      if (payload.redemptions.length) await db.redemptions.bulkAdd(payload.redemptions)
      if (payload.userBadges.length) await db.userBadges.bulkAdd(payload.userBadges)
      if (payload.meta.length) await db.meta.bulkAdd(payload.meta)
    },
  )
  await initDB()
  await evaluateProgress()
}

export async function markBackupNow(): Promise<void> {
  await db.meta.put({ key: 'lastBackupAt', value: String(Date.now()) })
}
