import { describe, expect, it } from 'vitest'
import {
  computeStreak,
  countByHabit,
  dateAdd,
  evalBadges,
  hasPerfectDay,
  levelForXp,
  monthDay,
  sumEnergy,
  sumXp,
  todayStr,
  weekRange,
} from './game'
import type { Checkin, LedgerEntry } from './types'

describe('date helpers', () => {
  it('adds days across month boundary', () => {
    expect(dateAdd('2026-12-31', 1)).toBe('2027-01-01')
    expect(dateAdd('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('weekRange starts on Monday', () => {
    // 2026-12-22 是周二
    const w = weekRange('2026-12-22')
    expect(w.start).toBe('2026-12-21')
    expect(w.end).toBe('2026-12-27')
    expect(w.dates).toHaveLength(7)
  })

  it('todayStr uses local date', () => {
    const ts = new Date(2026, 11, 22, 23, 59).getTime()
    expect(todayStr(ts)).toBe('2026-12-22')
  })

  it('formats monthDay', () => {
    expect(monthDay('2026-12-02')).toBe('12.2')
  })
})

describe('levelForXp', () => {
  it('starts at level 1', () => {
    const r = levelForXp(0)
    expect(r.current.level).toBe(1)
    expect(r.next?.level).toBe(2)
    expect(r.progress).toBe(0)
  })

  it('reaches level 2 at 200 xp', () => {
    const r = levelForXp(200)
    expect(r.current.level).toBe(2)
    expect(r.next?.level).toBe(3)
    expect(r.into).toBe(0)
  })

  it('caps at max level', () => {
    const r = levelForXp(99999)
    expect(r.current.level).toBe(8)
    expect(r.next).toBeNull()
    expect(r.progress).toBe(1)
  })
})

describe('computeStreak', () => {
  it('counts consecutive days ending today', () => {
    const r = computeStreak(['2026-12-20', '2026-12-21', '2026-12-22'], '2026-12-22')
    expect(r.current).toBe(3)
    expect(r.longest).toBe(3)
  })

  it('keeps streak alive if yesterday active but today not yet', () => {
    const r = computeStreak(['2026-12-20', '2026-12-21'], '2026-12-22')
    expect(r.current).toBe(2)
  })

  it('resets when gap is more than one day', () => {
    const r = computeStreak(['2026-12-17', '2026-12-18', '2026-12-20'], '2026-12-22')
    expect(r.current).toBe(0)
    expect(r.longest).toBe(2)
  })

  it('dedupes multiple checkins in one day', () => {
    const r = computeStreak(['2026-12-22', '2026-12-22', '2026-12-21'], '2026-12-22')
    expect(r.current).toBe(2)
    expect(r.longest).toBe(2)
  })
})

describe('energy & xp', () => {
  const ledger: LedgerEntry[] = [
    { id: '1', delta: 5, type: 'checkin', gameDate: '2026-12-22', createdAt: 1 },
    { id: '2', delta: 3, type: 'checkin', gameDate: '2026-12-22', createdAt: 2 },
    { id: '3', delta: -50, type: 'redeem', gameDate: '2026-12-22', createdAt: 3 },
    { id: '4', delta: 30, type: 'streak_bonus', gameDate: '2026-12-22', createdAt: 4 },
  ]

  it('energy is sum of all deltas', () => {
    expect(sumEnergy(ledger)).toBe(-12)
  })

  it('xp only counts positive deltas', () => {
    expect(sumXp(ledger)).toBe(38)
  })
})

describe('badges', () => {
  const base = {
    totalCheckins: 0,
    habitCounts: {},
    longestStreak: 0,
    totalPositiveEnergy: 0,
    redemptionCount: 0,
    hasPerfectDay: false,
  }

  it('unlocks first checkin and streak badges', () => {
    const codes = evalBadges({ ...base, totalCheckins: 1, longestStreak: 14 })
    expect(codes).toContain('first_checkin')
    expect(codes).toContain('streak_7')
    expect(codes).toContain('streak_14')
    expect(codes).not.toContain('streak_30')
  })

  it('unlocks habit count and energy badges', () => {
    const codes = evalBadges({
      ...base,
      habitCounts: { sleep_before_12: 20, study_ai_1h: 50 },
      totalPositiveEnergy: 1000,
      redemptionCount: 1,
    })
    expect(codes).toContain('early_sleep_20')
    expect(codes).toContain('ai_50')
    expect(codes).toContain('energy_1000')
    expect(codes).toContain('first_redeem')
  })

  it('detects perfect day', () => {
    const ids = ['a', 'b', 'c']
    const checkins: Checkin[] = [
      { id: '1', habitId: 'a', gameDate: '2026-12-22', checkedAt: 1 },
      { id: '2', habitId: 'b', gameDate: '2026-12-22', checkedAt: 2 },
      { id: '3', habitId: 'c', gameDate: '2026-12-22', checkedAt: 3 },
    ]
    expect(hasPerfectDay(checkins, ids)).toBe(true)
    expect(hasPerfectDay(checkins.slice(0, 2), ids)).toBe(false)
    expect(countByHabit(checkins)['a']).toBe(1)
  })
})
