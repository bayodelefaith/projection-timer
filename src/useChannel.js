import { useEffect, useRef, useCallback } from 'react'

const CHANNEL_NAME = 'projection-timer-v1'

export function useChannel(onMessage) {
  const channelRef = useRef(null)
  const onMessageRef = useRef(onMessage)
  onMessageRef.current = onMessage

  useEffect(() => {
    // BroadcastChannel (Local Tabs)
    channelRef.current = new BroadcastChannel(CHANNEL_NAME)
    channelRef.current.onmessage = (e) => onMessageRef.current(e.data)

    return () => {
      channelRef.current.close()
    }
  }, [])

  const send = useCallback((data) => {
    // Send to local tabs
    channelRef.current?.postMessage(data)
  }, [])

  return send
}
