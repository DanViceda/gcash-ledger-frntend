import { useEffect, useRef, useState } from 'react'
import { businessDateChanged, millisecondsUntilManilaMidnight } from '../utils/businessDate'
import { localDate } from '../utils/format'

const REFRESH_INTERVAL_MS = 60_000
const EVENT_DEBOUNCE_MS = 1_500

export function useBusinessDateRefresh(onRefresh) {
  const [businessDate, setBusinessDate] = useState(() => localDate())
  const currentDateRef = useRef(businessDate)
  const callbackRef = useRef(onRefresh)
  const lastRefreshRef = useRef(0)

  useEffect(() => {
    callbackRef.current = onRefresh
  }, [onRefresh])

  useEffect(() => {
    function refreshIfNeeded(force = false) {
      const currentDate = localDate()
      const changed = businessDateChanged(currentDateRef.current, currentDate)
      if (changed) {
        currentDateRef.current = currentDate
        setBusinessDate(currentDate)
      }
      const now = Date.now()
      if (!changed && (!force || now - lastRefreshRef.current < EVENT_DEBOUNCE_MS)) return
      lastRefreshRef.current = now
      callbackRef.current()
    }

    const midnightTimer = window.setTimeout(() => refreshIfNeeded(), millisecondsUntilManilaMidnight())
    const refreshInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshIfNeeded(true)
    }, REFRESH_INTERVAL_MS)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshIfNeeded(true)
    }
    const onFocus = () => refreshIfNeeded(true)
    const onOnline = () => refreshIfNeeded(true)

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    return () => {
      window.clearTimeout(midnightTimer)
      window.clearInterval(refreshInterval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
    }
  }, [businessDate])

  return businessDate
}
