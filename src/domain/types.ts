export interface Habit {
  id: string
  name: string
  emoji: string
  energy: number
  repeatable: boolean
  dailyLimit: number | null
  sortOrder: number
  active: boolean
}

export interface Checkin {
  id: string
  habitId: string
  gameDate: string
  checkedAt: number
}

export type LedgerType = 'checkin' | 'redeem' | 'streak_bonus' | 'adjust'

export interface LedgerEntry {
  id: string
  delta: number
  type: LedgerType
  refId?: string
  gameDate: string
  createdAt: number
  note?: string
}

export type RewardCategory = 'experience' | 'spend'

export interface Reward {
  id: string
  name: string
  cost: number
  category: RewardCategory
  active: boolean
}

export interface Redemption {
  id: string
  rewardId: string
  rewardName: string
  cost: number
  redeemedAt: number
  fulfilledAt: number | null
}

export interface BadgeDef {
  code: string
  name: string
  description: string
  icon: string
}

export interface UserBadge {
  code: string
  earnedAt: number
}

export interface LevelDef {
  level: number
  name: string
  xp: number
}

export interface StreakMilestone {
  days: number
  energy: number
}
