import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  addCheckin,
  db,
  evaluateProgress,
  exportData,
  fulfillRedemption,
  importData,
  initDB,
  redeemReward,
  undoLastCheckin,
} from './db'
import { dateAdd, sumEnergy, sumXp, todayStr } from '../domain/game'
import type { Checkin } from '../domain/types'

beforeEach(async () => {
  db.close()
  await db.delete()
  await initDB()
})

describe('db actions', () => {
  it('seeds habits and rewards', async () => {
    expect(await db.habits.count()).toBe(9)
    expect(await db.rewards.count()).toBe(10)
  })

  it('adds a non-repeatable checkin once per day', async () => {
    const first = await addCheckin('sleep_before_12')
    expect(first.ok).toBe(true)
    expect(first.energy).toBe(3)

    const second = await addCheckin('sleep_before_12')
    expect(second.ok).toBe(false)

    const ledger = await db.ledger.toArray()
    expect(sumEnergy(ledger)).toBe(3)
    expect(sumXp(ledger)).toBe(3)

    const badges = await db.userBadges.toArray()
    expect(badges.map((b) => b.code)).toContain('first_checkin')
  })

  it('allows repeatable habits multiple times and undo', async () => {
    await addCheckin('read_book_1h')
    await addCheckin('read_book_1h')
    expect(sumEnergy(await db.ledger.toArray())).toBe(10)

    const undo = await undoLastCheckin('read_book_1h')
    expect(undo.ok).toBe(true)
    expect(sumEnergy(await db.ledger.toArray())).toBe(5)
    expect(await db.checkins.count()).toBe(1)
  })

  it('redeems reward and keeps xp unchanged', async () => {
    await db.ledger.add({
      id: 'adjust-1',
      delta: 100,
      type: 'adjust',
      gameDate: todayStr(),
      createdAt: Date.now(),
    })
    const before = sumXp(await db.ledger.toArray())

    const res = await redeemReward('sp_bbq')
    expect(res.ok).toBe(true)
    expect(sumEnergy(await db.ledger.toArray())).toBe(50)
    expect(sumXp(await db.ledger.toArray())).toBe(before)

    const redemptions = await db.redemptions.toArray()
    expect(redemptions).toHaveLength(1)
    await fulfillRedemption(redemptions[0].id)
    const updated = await db.redemptions.get(redemptions[0].id)
    expect(updated?.fulfilledAt).toBeTypeOf('number')

    const badges = await db.userBadges.toArray()
    expect(badges.map((b) => b.code)).toContain('first_redeem')
  })

  it('rejects redemption when balance is insufficient', async () => {
    const res = await redeemReward('sp_trip')
    expect(res.ok).toBe(false)
    expect(res.reason).toContain('还差')
  })

  it('awards 7-day streak bonus only once', async () => {
    const today = todayStr()
    const rows: Checkin[] = Array.from({ length: 7 }, (_, i) => ({
      id: `c-${i}`,
      habitId: 'meditation_10',
      gameDate: dateAdd(today, -i),
      checkedAt: Date.now(),
    }))
    await db.checkins.bulkAdd(rows)

    await evaluateProgress()
    let bonus = (await db.ledger.toArray()).filter((e) => e.type === 'streak_bonus')
    expect(bonus).toHaveLength(1)
    expect(bonus[0].delta).toBe(30)

    await evaluateProgress()
    bonus = (await db.ledger.toArray()).filter((e) => e.type === 'streak_bonus')
    expect(bonus).toHaveLength(1)
  })

  it('exports and imports data round-trip', async () => {
    await addCheckin('study_ai_1h')
    const payload = await exportData()
    const snapshot = JSON.stringify(payload)

    await addCheckin('study_ai_1h')
    expect(await db.checkins.count()).toBe(2)

    await importData(JSON.parse(snapshot))
    expect(await db.checkins.count()).toBe(1)
    expect(await db.rewards.count()).toBe(10)
    expect(sumEnergy(await db.ledger.toArray())).toBe(5)
  })

  it('rejects malformed import payload', async () => {
    await expect(importData({ version: 2 } as never)).rejects.toThrow('备份文件格式不正确')
  })
})
