import type { BadgeDef, Habit, LevelDef, Reward, StreakMilestone } from './types'

export const HABITS: Habit[] = [
  { id: 'sleep_before_12', name: '12 点前睡觉', emoji: '🌙', energy: 3, repeatable: false, dailyLimit: null, sortOrder: 1, active: true },
  { id: 'wake_before_9', name: '9 点前起床', emoji: '☀️', energy: 3, repeatable: false, dailyLimit: null, sortOrder: 2, active: true },
  { id: 'english_video', name: '听一期英文短视频', emoji: '🎧', energy: 2, repeatable: false, dailyLimit: null, sortOrder: 3, active: true },
  { id: 'meditation_10', name: '冥想 10 分钟', emoji: '🧘', energy: 2, repeatable: false, dailyLimit: null, sortOrder: 4, active: true },
  { id: 'yoga_20', name: '瑜伽 20 分钟', emoji: '🤸', energy: 3, repeatable: false, dailyLimit: null, sortOrder: 5, active: true },
  { id: 'read_book_1h', name: '读纸书 1 小时', emoji: '📖', energy: 5, repeatable: true, dailyLimit: null, sortOrder: 6, active: true },
  { id: 'study_ai_1h', name: '研究 AI 1 小时', emoji: '🤖', energy: 5, repeatable: true, dailyLimit: null, sortOrder: 7, active: true },
  { id: 'fitness_30', name: '体能训练半小时', emoji: '💪', energy: 5, repeatable: false, dailyLimit: null, sortOrder: 8, active: true },
  { id: 'eat_no_phone', name: '吃饭不看手机', emoji: '🍚', energy: 2, repeatable: true, dailyLimit: null, sortOrder: 9, active: true },
]

export const LEVELS: LevelDef[] = [
  { level: 1, name: '启程者', xp: 0 },
  { level: 2, name: '践行者', xp: 200 },
  { level: 3, name: '稳定者', xp: 500 },
  { level: 4, name: '掌控者', xp: 900 },
  { level: 5, name: '长期主义者', xp: 1400 },
  { level: 6, name: '人生玩家', xp: 2000 },
  { level: 7, name: '自律大师', xp: 2800 },
  { level: 8, name: '传奇', xp: 3800 },
]

export const STREAK_MILESTONES: StreakMilestone[] = [
  { days: 7, energy: 30 },
  { days: 14, energy: 50 },
  { days: 30, energy: 120 },
  { days: 60, energy: 250 },
  { days: 100, energy: 400 },
]

export const BADGES: BadgeDef[] = [
  { code: 'first_checkin', name: '初次启程', description: '完成第 1 次打卡', icon: '🎉' },
  { code: 'streak_7', name: '七日之约', description: '连续 7 天活跃', icon: '🌱' },
  { code: 'streak_14', name: '半月坚持', description: '连续 14 天活跃', icon: '🌿' },
  { code: 'streak_30', name: '满月', description: '连续 30 天活跃', icon: '🌕' },
  { code: 'streak_60', name: '双月', description: '连续 60 天活跃', icon: '🌗' },
  { code: 'streak_100', name: '百日', description: '连续 100 天活跃', icon: '💯' },
  { code: 'early_sleep_20', name: '早睡冠军', description: '累计 20 次 12 点前睡觉', icon: '😴' },
  { code: 'early_rise_20', name: '早起鸟', description: '累计 20 次 9 点前起床', icon: '🌅' },
  { code: 'meditation_30', name: '静心者', description: '累计 30 次冥想', icon: '🧘' },
  { code: 'reading_30', name: '阅读者', description: '累计 30 次读纸书', icon: '📚' },
  { code: 'ai_50', name: 'AI 探索者', description: '累计 50 次研究 AI', icon: '🤖' },
  { code: 'first_redeem', name: '第一次兑换', description: '完成第 1 次兑换', icon: '🎁' },
  { code: 'energy_1000', name: '能量富翁', description: '累计获得 1000 能量', icon: '⚡' },
  { code: 'perfect_day', name: '全勤日', description: '单日完成全部 9 个习惯各至少 1 次', icon: '🏆' },
]

export const REWARDS: Reward[] = [
  { id: 'exp_show', name: '看一集喜欢的剧', cost: 30, category: 'experience', active: true },
  { id: 'exp_game', name: '打一小时游戏', cost: 40, category: 'experience', active: true },
  { id: 'exp_phone', name: '刷 30 分钟手机', cost: 30, category: 'experience', active: true },
  { id: 'exp_ball', name: '约朋友打球/聚会', cost: 80, category: 'experience', active: true },
  { id: 'exp_lie', name: '躺平半天', cost: 80, category: 'experience', active: true },
  { id: 'exp_eat', name: '吃一顿想吃的', cost: 100, category: 'experience', active: true },
  { id: 'sp_bbq', name: '烧烤', cost: 50, category: 'spend', active: true },
  { id: 'sp_hotpot', name: '小火锅', cost: 80, category: 'spend', active: true },
  { id: 'sp_massage', name: '按摩', cost: 250, category: 'spend', active: true },
  { id: 'sp_trip', name: '短途游', cost: 500, category: 'spend', active: true },
]

export const REWARD_CATEGORY_LABEL: Record<string, string> = {
  experience: '体验 / 时间',
  spend: '消费',
}
