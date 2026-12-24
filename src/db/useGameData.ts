import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { DATA_REFRESH_EVENT } from './connection'

/**
 * 在 useLiveQuery 之上加一层「刷新信号」：
 * 收到 DATA_REFRESH_EVENT（操作成功 / 回到前台 / 重连）时重新订阅并重读一次库。
 * 原因：手机把页面挂到后台再切回来时，数据库连接可能还在、但 liveQuery 的订阅
 * 已经失效——写入成功了界面却不刷新，看起来就像「后面的点击都没生效」。
 * 重新订阅期间沿用上一次的结果，避免闪一下「加载中」。
 */
function useFreshQuery<T>(query: () => Promise<T>): T | undefined {
  const [rev, setRev] = useState(0)
  useEffect(() => {
    const bump = () => setRev((v) => v + 1)
    window.addEventListener(DATA_REFRESH_EVENT, bump)
    return () => window.removeEventListener(DATA_REFRESH_EVENT, bump)
  }, [])
  const value = useLiveQuery(query, [rev])
  const latest = useRef<T | undefined>(value)
  if (value !== undefined) latest.current = value
  return latest.current
}

export function useGameData() {
  const habits = useFreshQuery(() => db.habits.orderBy('sortOrder').toArray())
  const checkins = useFreshQuery(() => db.checkins.toArray())
  const ledger = useFreshQuery(() => db.ledger.toArray())
  const rewards = useFreshQuery(() => db.rewards.toArray())
  const redemptions = useFreshQuery(() => db.redemptions.toArray())
  const userBadges = useFreshQuery(() => db.userBadges.toArray())
  const meta = useFreshQuery(() => db.meta.toArray())

  const loading =
    habits === undefined ||
    checkins === undefined ||
    ledger === undefined ||
    rewards === undefined ||
    redemptions === undefined ||
    userBadges === undefined ||
    meta === undefined

  return {
    loading,
    habits: habits ?? [],
    checkins: checkins ?? [],
    ledger: ledger ?? [],
    rewards: rewards ?? [],
    redemptions: redemptions ?? [],
    userBadges: userBadges ?? [],
    meta: meta ?? [],
  }
}
