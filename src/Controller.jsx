import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useChannel } from './useChannel'
import { useTimer, formatTime } from './useTimer'

const DEFAULT_TIMERS = [
  { id: 1, label: 'Session 1', seconds: 300, mode: 'countdown', message: '' },
  { id: 2, label: 'Break', seconds: 600, mode: 'countdown', message: 'Take a break!' },
]

let nextId = 3

export default function Controller() {
  const [timers, setTimers] = useState(DEFAULT_TIMERS)
  const [activeId, setActiveId] = useState(1)
  const [globalMessage, setGlobalMessage] = useState('')
  const [displayOpen, setDisplayOpen] = useState(false)
  const [screens, setScreens] = useState([])
  const [selectedScreenId, setSelectedScreenId] = useState('')
  const [screenPermission, setScreenPermission] = useState('prompt')
  const [screenDetectionAttempted, setScreenDetectionAttempted] = useState(false)
  const displayWindowRef = useRef(null)

  const detectScreens = useCallback(async () => {
    try {
      if (!('getScreenDetails' in window)) {
        alert('Window Management API not supported in this browser. Please use Chrome/Edge.')
        return
      }
      const details = await window.getScreenDetails()
      const updateScreens = () => {
        setScreens(details.screens)
        console.log('Available screens:', details.screens.map(s => ({ id: s.id, label: s.label, isInternal: s.isInternal, width: s.width, height: s.height })))
        if (details.screens.length > 0) {
          setSelectedScreenId(prev => {
            const isValid = details.screens.some(s => s.id === prev)
            if (isValid) return prev
            // Prefer external/secondary screens (non-internal)
            const external = details.screens.find(s => !s.isInternal)
            if (external) {
              console.log('Selecting external screen:', external.label || external.id)
              return external.id
            }
            // Fallback to second screen if available
            if (details.screens.length > 1) {
              console.log('Selecting second screen')
              return details.screens[1].id
            }
            // Fallback to primary screen
            console.log('Using primary screen')
            return details.screens[0].id
          })
        } else {
          setSelectedScreenId('')
        }
      }
      updateScreens()
      details.addEventListener('screenschange', updateScreens)
      setScreenPermission('granted')
    } catch (err) {
      console.error('Failed to get screen details:', err)
      setScreenPermission('denied')
    }
  }, [])

  useEffect(() => {
    if (screenDetectionAttempted) return
    setScreenDetectionAttempted(true)
    
    const attemptDetection = async () => {
      // Try to detect screens immediately - don't wait for permission query
      // The getScreenDetails() call will prompt the user if needed
      try {
        console.log('Attempting immediate screen detection...')
        await detectScreens()
        console.log('Immediate detection successful')
      } catch (err) {
        console.warn('Immediate detection failed:', err)
        
        // Fallback: try via permissions API
        if ('permissions' in navigator) {
          try {
            const result = await navigator.permissions.query({ name: 'window-management' })
            console.log('window-management permission state:', result.state)
            if (result.state === 'granted') {
              await detectScreens()
              return
            }
          } catch (permErr) {
            console.log('window-management API not available')
          }
          
          try {
            const result = await navigator.permissions.query({ name: 'window-placement' })
            console.log('window-placement permission state:', result.state)
            if (result.state === 'granted') {
              await detectScreens()
              return
            }
          } catch (permErr) {
            console.log('window-placement API not available')
          }
        }
      }
    }
    
    attemptDetection()
  }, [screenDetectionAttempted, detectScreens])

  const activeTimer = timers.find(t => t.id === activeId) || timers[0]

  const [elapsed, setElapsed] = useState(activeTimer.seconds)
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const intervalRef = useRef(null)
  const elapsedRef = useRef(activeTimer.seconds)

  const send = useChannel(useCallback((data) => {
    // controller doesn't need to receive, but handle ping
    if (data.type === 'ping') {
      sendState()
    }
  }, []))

  const getCurrentState = useCallback(() => ({
    type: 'state',
    seconds: elapsedRef.current,
    running,
    finished,
    mode: activeTimer?.mode || 'countdown',
    message: globalMessage || activeTimer?.message || '',
    label: activeTimer?.label || '',
    activeId,
    timers,
  }), [running, finished, activeTimer, globalMessage, activeId, timers])

  const sendState = useCallback(() => {
    send({
      type: 'state',
      seconds: elapsedRef.current,
      running,
      finished,
      mode: activeTimer?.mode || 'countdown',
      message: globalMessage || activeTimer?.message || '',
      label: activeTimer?.label || '',
      activeId,
      timers,
    })
  }, [send, running, finished, activeTimer, globalMessage, activeId, timers])

  // Sync on any state change
  useEffect(() => { sendState() }, [running, finished, elapsed, activeId, globalMessage])

  // Timer tick
  useEffect(() => {
    if (!running) { clearInterval(intervalRef.current); return }
    intervalRef.current = setInterval(() => {
      setElapsed(prev => {
        let next
        if (activeTimer.mode === 'countdown') {
          if (prev <= 1) {
            setRunning(false); setFinished(true)
            clearInterval(intervalRef.current)
            next = 0
          } else {
            next = prev - 1
          }
        } else {
          next = prev + 1
        }
        elapsedRef.current = next
        return next
      })
    }, 1000)
    return () => clearInterval(intervalRef.current)
  }, [running, activeTimer.mode])

  // Switch active timer
  const switchTimer = useCallback((id) => {
    setRunning(false)
    setFinished(false)
    clearInterval(intervalRef.current)
    const t = timers.find(t => t.id === id)
    if (t) {
      setActiveId(id)
      setElapsed(t.seconds)
      elapsedRef.current = t.seconds
    }
  }, [timers])

  const doStart = () => {
    // If screens not detected yet, try to detect them first
    if (screens.length === 0) {
      console.log('No screens detected, attempting detection before starting')
      detectScreens().then(() => {
        setFinished(false)
        setRunning(true)
        // Schedule openDisplay to run after state updates
        setTimeout(() => openDisplay(true), 100)
      })
    } else {
      setFinished(false)
      setRunning(true)
      openDisplay(true)
    }
  }
  const doPause = () => setRunning(false)
  const doReset = () => {
    setRunning(false); setFinished(false)
    const t = timers.find(t => t.id === activeId)
    const val = t?.seconds || 300
    setElapsed(val); elapsedRef.current = val
  }
  const doCancel = () => {
    console.log('Cancelling presentation')
    setRunning(false)
    setFinished(false)
    const t = timers.find(t => t.id === activeId)
    const val = t?.seconds || 300
    setElapsed(val)
    elapsedRef.current = val
    // Close the display window
    if (displayWindowRef.current && !displayWindowRef.current.closed) {
      displayWindowRef.current.close()
      console.log('Display window closed')
    }
    setDisplayOpen(false)
  }

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
      if (e.code === 'Space') { e.preventDefault(); running ? doPause() : doStart() }
      if (e.code === 'KeyR') doReset()
      if (e.code === 'KeyO') openDisplay()
      timers.forEach((t, i) => {
        if (e.code === `Digit${i + 1}`) switchTimer(t.id)
      })
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [running, timers, activeId])

  const openDisplay = (autoFullscreen) => {
    const isAuto = autoFullscreen === true;
    console.log('openDisplay called with autoFullscreen:', isAuto)
    console.log('Current state - screens:', screens.length, 'selectedScreenId:', selectedScreenId, 'screens:', screens.map(s => ({ id: s.id, label: s.label, isInternal: s.isInternal, left: s.left, top: s.top })))
    
    if (displayWindowRef.current && !displayWindowRef.current.closed) {
      console.log('Display window already open, focusing and sending fullscreen message')
      displayWindowRef.current.focus()
      if (isAuto) {
        const s = screens.find(scr => scr.id === selectedScreenId);
        displayWindowRef.current.postMessage({
          type: 'fullscreen',
          screenId: selectedScreenId,
          left: s?.left,
          top: s?.top
        }, window.location.origin)
      }
    } else {
      console.log('Opening new display window')
      let features = 'popup=yes,width=1280,height=720'
      let url = '/display'
      let targetScreen = null
      
      // Determine target screen
      if (screens.length > 0 && selectedScreenId) {
        targetScreen = screens.find(scr => scr.id === selectedScreenId)
      }
      
      // If no target screen, try to find external screen
      if (!targetScreen && screens.length > 1) {
        console.log('No selected screen, looking for external screen...')
        targetScreen = screens.find(s => !s.isInternal)
        if (!targetScreen) {
          // If no external screen, use second screen
          targetScreen = screens[1]
        }
        console.log('Found target screen:', targetScreen?.label || targetScreen?.id)
      }
      
      // Position window on target screen
      if (targetScreen) {
        console.log('Positioning window on screen:', targetScreen.label || targetScreen.id, `(${targetScreen.left},${targetScreen.top}) ${targetScreen.width}x${targetScreen.height}`)
        features = `popup=yes,left=${targetScreen.left},top=${targetScreen.top},width=${targetScreen.width},height=${targetScreen.height}`
      }
      
      if (isAuto) {
        const screenId = targetScreen?.id || selectedScreenId || ''
        const left = targetScreen?.left || 0
        const top = targetScreen?.top || 0
        url += `?fullscreen=true&screenId=${screenId}&left=${left}&top=${top}`
        console.log('Setting auto-fullscreen with URL:', url)
      }
      
      displayWindowRef.current = window.open(url, 'projection-display', features)
      
      if (!displayWindowRef.current) {
        console.error('Failed to open display window - popup may be blocked')
        alert('Failed to open display window. Please check popup blocker settings.')
      } else {
        setDisplayOpen(true)
      }
    }
  }

  const updateTimer = (id, field, value) => {
    setTimers(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t))
    if (id === activeId && field === 'seconds' && !running) {
      setElapsed(value); elapsedRef.current = value
    }
  }

  const addTimer = () => {
    const newTimer = { id: nextId++, label: `Timer ${nextId - 1}`, seconds: 300, mode: 'countdown', message: '' }
    setTimers(prev => [...prev, newTimer])
  }

  const removeTimer = (id) => {
    if (timers.length === 1) return
    const remaining = timers.filter(t => t.id !== id)
    setTimers(remaining)
    if (activeId === id) switchTimer(remaining[0].id)
  }

  // Clock
  const [clock, setClock] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  // Warning color
  const getColor = () => {
    if (finished) return '#ef4444'
    if (activeTimer.mode === 'countdown') {
      if (elapsed <= 30) return '#ef4444'
      if (elapsed <= 60) return '#f59e0b'
    }
    return '#00d4ff'
  }

  const parseTimeInput = (str) => {
    const parts = str.split(':').map(Number)
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if (parts.length === 2) return parts[0] * 60 + parts[1]
    return parseInt(str) || 0
  }

  return (
    <div style={styles.root}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.headerLeft}>
          <span style={styles.logo}>⬡ SEPCAM PROJECTOR</span>
          <span style={styles.clockBadge}>{clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
        </div>
        <div style={styles.headerRight}>
          <kbd style={styles.kbdHint}>SPACE play/pause</kbd>
          <kbd style={styles.kbdHint}>R reset</kbd>
          <kbd style={styles.kbdHint}>O open display</kbd>

          {screens.length > 0 ? (
            <select
              style={styles.screenSelect}
              value={selectedScreenId}
              onChange={e => setSelectedScreenId(e.target.value)}
            >
              {screens.map(s => (
                <option key={s.id} value={s.id}>
                  {s.label || `Screen ${s.id}`} {s.isInternal ? '(Primary)' : '(Projector)'}
                </option>
              ))}
            </select>
          ) : screenPermission === 'denied' ? (
            <span style={styles.screenDenied}>Screen Access Denied</span>
          ) : (
            <button style={styles.detectBtn} onClick={detectScreens}>
              Detect Screens
            </button>
          )}

          <button style={styles.openBtn} onClick={openDisplay}>
            ⊞ Open Display Window
          </button>
        </div>
      </div>

      <div style={styles.body}>
        {/* Left: Active Timer Control */}
        <div style={styles.mainPanel}>
          <div style={styles.timerCard}>
            {/* Label */}
            <div style={styles.timerLabel}>{activeTimer.label}</div>

            {/* Big display */}
            <div
              style={{ ...styles.bigTime, color: getColor(), textShadow: `0 0 40px ${getColor()}55` }}
              className={finished ? 'flash-urgent' : ''}
            >
              {formatTime(elapsed)}
            </div>

            {/* Progress bar */}
            {activeTimer.mode === 'countdown' && (
              <div style={styles.progressTrack}>
                <div style={{
                  ...styles.progressFill,
                  width: `${Math.max(0, (elapsed / activeTimer.seconds) * 100)}%`,
                  background: getColor(),
                  boxShadow: `0 0 8px ${getColor()}88`,
                }} />
              </div>
            )}

            {/* Controls */}
            <div style={styles.controls}>
              <button style={{ ...styles.ctrlBtn, ...styles.ctrlBtnSecondary }} onClick={doReset}>↺ Reset</button>
              {running
                ? <button style={{ ...styles.ctrlBtn, ...styles.ctrlBtnPause }} onClick={doPause}>⏸ Pause</button>
                : <button style={{ ...styles.ctrlBtn, ...styles.ctrlBtnPlay }} onClick={doStart}>▶ Start</button>
              }
              {displayOpen && (
                <button style={{ ...styles.ctrlBtn, ...styles.ctrlBtnCancel }} onClick={doCancel}>✕ Cancel</button>
              )}
            </div>

            {/* Mode badge */}
            <div style={styles.modeBadge}>
              <span style={{ color: activeTimer.mode === 'countdown' ? '#00d4ff' : '#10b981' }}>
                {activeTimer.mode === 'countdown' ? '▼ COUNTDOWN' : '▲ COUNT UP'}
              </span>
              {finished && <span style={{ color: '#ef4444', marginLeft: 16 }}>⚠ TIME UP</span>}
            </div>
          </div>

          {/* Global Message */}
          <div style={styles.section}>
            <label style={styles.sectionLabel}>DISPLAY MESSAGE</label>
            <div style={styles.msgRow}>
              <input
                style={styles.msgInput}
                placeholder="Message shown on projection display..."
                value={globalMessage}
                onChange={e => setGlobalMessage(e.target.value)}
              />
              {globalMessage && (
                <button style={styles.clearBtn} onClick={() => setGlobalMessage('')}>✕</button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Timer list */}
        <div style={styles.sidebar}>
          <div style={styles.sidebarHeader}>
            <span style={styles.sectionLabel}>TIMERS</span>
            <button style={styles.addBtn} onClick={addTimer}>+ Add</button>
          </div>

          <div style={styles.timerList}>
            {timers.map((t, i) => (
              <TimerRow
                key={t.id}
                timer={t}
                active={t.id === activeId}
                index={i}
                onSelect={() => switchTimer(t.id)}
                onUpdate={(field, val) => updateTimer(t.id, field, val)}
                onRemove={() => removeTimer(t.id)}
                parseTimeInput={parseTimeInput}
              />
            ))}
          </div>

          {/* Clock section */}
          <div style={{ ...styles.section, marginTop: 'auto' }}>
            <label style={styles.sectionLabel}>CLOCK</label>
            <div style={styles.clockDisplay}>
              {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div style={styles.clockDate}>
              {clock.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function TimerRow({ timer, active, index, onSelect, onUpdate, onRemove, parseTimeInput }) {
  const [editing, setEditing] = useState(false)
  const [timeStr, setTimeStr] = useState(formatTime(timer.seconds))

  const commitTime = () => {
    const secs = parseTimeInput(timeStr)
    if (secs > 0) onUpdate('seconds', secs)
    else setTimeStr(formatTime(timer.seconds))
    setEditing(false)
  }

  return (
    <div style={{ ...styles.timerRow, ...(active ? styles.timerRowActive : {}) }}>
      <div style={styles.timerRowTop}>
        <div style={styles.timerRowLeft} onClick={onSelect}>
          <span style={styles.timerIndex}>{index + 1}</span>
          <input
            style={styles.timerNameInput}
            value={timer.label}
            onChange={e => onUpdate('label', e.target.value)}
            onClick={e => e.stopPropagation()}
          />
        </div>
        <div style={styles.timerRowRight}>
          <select
            style={styles.modeSelect}
            value={timer.mode}
            onChange={e => onUpdate('mode', e.target.value)}
            onClick={e => e.stopPropagation()}
          >
            <option value="countdown">▼ Down</option>
            <option value="countup">▲ Up</option>
          </select>
          <button style={styles.removeBtn} onClick={e => { e.stopPropagation(); onRemove() }}>✕</button>
        </div>
      </div>
      <div style={styles.timerRowBottom}>
        {editing ? (
          <input
            autoFocus
            style={styles.timeEditInput}
            value={timeStr}
            onChange={e => setTimeStr(e.target.value)}
            onBlur={commitTime}
            onKeyDown={e => { if (e.key === 'Enter') commitTime(); if (e.key === 'Escape') { setEditing(false); setTimeStr(formatTime(timer.seconds)) } }}
            placeholder="mm:ss or hh:mm:ss"
          />
        ) : (
          <span style={styles.timerRowTime} onClick={() => { setEditing(true); setTimeStr(formatTime(timer.seconds)) }}>
            {formatTime(timer.seconds)} ✎
          </span>
        )}
        <input
          style={styles.timerMsgInput}
          value={timer.message}
          onChange={e => onUpdate('message', e.target.value)}
          placeholder="Timer message..."
        />
      </div>
    </div>
  )
}

const styles = {
  root: { display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--bg)', overflow: 'hidden' },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '0 24px', height: 56, borderBottom: '1px solid var(--border)',
    background: 'var(--bg2)', flexShrink: 0,
  },
  headerLeft: { display: 'flex', alignItems: 'center', gap: 16 },
  logo: { fontFamily: 'var(--font-display)', fontSize: 22, letterSpacing: 4, color: 'var(--accent)' },
  clockBadge: {
    fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--text2)',
    background: 'var(--bg3)', padding: '4px 10px', borderRadius: 4, border: '1px solid var(--border)',
  },
  headerRight: { display: 'flex', alignItems: 'center', gap: 8 },
  kbdHint: {
    fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text3)',
    background: 'var(--bg3)', padding: '3px 7px', borderRadius: 3,
    border: '1px solid var(--border)', display: 'none',
  },
  screenSelect: {
    fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text)',
    background: 'var(--bg2)', padding: '4px 8px', borderRadius: 4,
    border: '1px solid var(--border)', cursor: 'pointer', outline: 'none',
  },
  screenDenied: {
    fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--warn)',
    background: 'var(--bg3)', padding: '4px 8px', borderRadius: 4,
    border: '1px solid var(--warn)',
  },
  detectBtn: {
    fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text2)',
    background: 'var(--bg3)', padding: '4px 8px', borderRadius: 4,
    border: '1px solid var(--border)', cursor: 'pointer',
  },
  openBtn: {
    background: 'var(--accent)', color: '#000', fontFamily: 'var(--font-ui)',
    fontWeight: 700, fontSize: 14, letterSpacing: 1, padding: '8px 18px',
    borderRadius: 6, cursor: 'pointer',
  },
  body: { display: 'flex', flex: 1, overflow: 'hidden' },
  mainPanel: { flex: 1, padding: 24, display: 'flex', flexDirection: 'column', gap: 20, overflow: 'auto' },
  sidebar: {
    width: 340, borderLeft: '1px solid var(--border)', padding: 20,
    display: 'flex', flexDirection: 'column', gap: 16, overflow: 'auto',
    background: 'var(--bg2)',
  },
  sidebarHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  timerCard: {
    background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 12,
    padding: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20,
  },
  timerLabel: {
    fontFamily: 'var(--font-ui)', fontSize: 14, letterSpacing: 4, color: 'var(--text2)',
    textTransform: 'uppercase', fontWeight: 600,
  },
  bigTime: {
    fontFamily: 'var(--font-display)', fontSize: 120, lineHeight: 1,
    letterSpacing: 8, transition: 'color 0.5s, text-shadow 0.5s',
  },
  progressTrack: {
    width: '100%', height: 4, background: 'var(--border)', borderRadius: 2, overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 2, transition: 'width 1s linear, background 0.5s' },
  controls: { display: 'flex', gap: 12 },
  ctrlBtn: {
    fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 16, letterSpacing: 2,
    padding: '12px 32px', borderRadius: 8, cursor: 'pointer', textTransform: 'uppercase',
  },
  ctrlBtnPlay: { background: 'var(--green)', color: '#000' },
  ctrlBtnPause: { background: 'var(--warn)', color: '#000' },
  ctrlBtnSecondary: { background: 'var(--bg3)', color: 'var(--text2)', border: '1px solid var(--border2)' },
  ctrlBtnCancel: { background: '#ef4444', color: '#fff' },
  modeBadge: {
    fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: 2,
    display: 'flex', gap: 8,
  },
  section: { display: 'flex', flexDirection: 'column', gap: 8 },
  sectionLabel: {
    fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: 3,
    color: 'var(--text3)', textTransform: 'uppercase',
  },
  msgRow: { display: 'flex', gap: 8 },
  msgInput: {
    flex: 1, padding: '10px 14px', borderRadius: 6, fontSize: 14,
    background: 'var(--bg3)', border: '1px solid var(--border)', color: 'var(--text)',
  },
  clearBtn: {
    background: 'var(--bg3)', color: 'var(--text2)', border: '1px solid var(--border)',
    padding: '0 14px', borderRadius: 6, cursor: 'pointer', fontSize: 16,
  },
  addBtn: {
    fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 13, letterSpacing: 1,
    background: 'transparent', color: 'var(--accent)', border: '1px solid var(--accent)',
    padding: '4px 12px', borderRadius: 4, cursor: 'pointer',
  },
  timerList: { display: 'flex', flexDirection: 'column', gap: 8 },
  timerRow: {
    background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 8,
    padding: 12, cursor: 'pointer', transition: 'border-color 0.2s',
    display: 'flex', flexDirection: 'column', gap: 8,
  },
  timerRowActive: { border: '1px solid var(--accent)', background: '#00d4ff08' },
  timerRowTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  timerRowLeft: { display: 'flex', alignItems: 'center', gap: 8, flex: 1 },
  timerRowRight: { display: 'flex', alignItems: 'center', gap: 6 },
  timerIndex: {
    fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text3)',
    background: 'var(--border)', width: 20, height: 20, borderRadius: 3,
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  timerNameInput: {
    background: 'transparent', border: 'none', color: 'var(--text)',
    fontFamily: 'var(--font-ui)', fontWeight: 600, fontSize: 14, width: '100%',
  },
  modeSelect: {
    background: 'var(--bg2)', border: '1px solid var(--border)', color: 'var(--text2)',
    fontFamily: 'var(--font-mono)', fontSize: 11, padding: '3px 6px', borderRadius: 4,
  },
  removeBtn: {
    background: 'transparent', color: 'var(--text3)', border: 'none',
    fontSize: 14, cursor: 'pointer', padding: '2px 6px',
  },
  timerRowBottom: { display: 'flex', gap: 8, alignItems: 'center' },
  timerRowTime: {
    fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--accent)',
    cursor: 'pointer', whiteSpace: 'nowrap',
  },
  timeEditInput: {
    fontFamily: 'var(--font-mono)', fontSize: 13, padding: '3px 8px',
    borderRadius: 4, background: 'var(--bg)', border: '1px solid var(--accent)',
    color: 'var(--accent)', width: 120,
  },
  timerMsgInput: {
    flex: 1, fontFamily: 'var(--font-mono)', fontSize: 11, padding: '4px 8px',
    background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text2)',
    borderRadius: 4,
  },
  clockDisplay: {
    fontFamily: 'var(--font-display)', fontSize: 42, letterSpacing: 4, color: 'var(--text)',
  },
  clockDate: {
    fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text3)', letterSpacing: 1,
  },
}
