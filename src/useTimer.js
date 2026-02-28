import { useState, useEffect, useRef, useCallback } from 'react'

export function useTimer(initialSeconds = 300, mode = 'countdown') {
  const [seconds, setSeconds] = useState(initialSeconds)
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const intervalRef = useRef(null)
  const startSecondsRef = useRef(initialSeconds)

  const clear = () => { if (intervalRef.current) clearInterval(intervalRef.current) }

  useEffect(() => {
    if (!running) { clear(); return }
    intervalRef.current = setInterval(() => {
      setSeconds(prev => {
        if (mode === 'countdown') {
          if (prev <= 1) { setRunning(false); setFinished(true); clear(); return 0 }
          return prev - 1
        } else {
          return prev + 1
        }
      })
    }, 1000)
    return clear
  }, [running, mode])

  const start = useCallback(() => { setFinished(false); setRunning(true) }, [])
  const pause = useCallback(() => setRunning(false), [])
  const reset = useCallback((secs) => {
    clear()
    setRunning(false)
    setFinished(false)
    const val = secs !== undefined ? secs : startSecondsRef.current
    startSecondsRef.current = val
    setSeconds(val)
  }, [])
  const setTime = useCallback((secs) => {
    startSecondsRef.current = secs
    setSeconds(secs)
    setFinished(false)
  }, [])

  return { seconds, running, finished, start, pause, reset, setTime, startSeconds: startSecondsRef.current }
}

export function formatTime(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  if (h > 0) return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
}
