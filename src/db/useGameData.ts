import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'

export function useGameData() {
  const habits = useLiveQuery(() => db.habits.orderBy('sortOrder').toArray(), [])
  const checkins = useLiveQuery(() => db.checkins.toArray(), [])
  const ledger = useLiveQuery(() => db.ledger.toArray(), [])
  const rewards = useLiveQuery(() => db.rewards.toArray(), [])
  const redemptions = useLiveQuery(() => db.redemptions.toArray(), [])
  const userBadges = useLiveQuery(() => db.userBadges.toArray(), [])
  const meta = useLiveQuery(() => db.meta.toArray(), [])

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
