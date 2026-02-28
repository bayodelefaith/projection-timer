import React, { useState, useEffect, useCallback } from 'react'
import { useChannel } from './useChannel'
import { formatTime } from './useTimer'

const DEFAULT_STATE = {
  seconds: 300,
  running: false,
  finished: false,
  mode: 'countdown',
  message: '',
  label: '',
  activeId: null,
  timers: [],
}

export default function Display() {
  const [state, setState] = useState(DEFAULT_STATE)
  const [clock, setClock] = useState(new Date())
  const [connected, setConnected] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  // Clock tick
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  const send = useChannel(useCallback((data) => {
    if (data.type === 'state') {
      setState(data)
      setConnected(true)
    }
  }, []))

  // Ping controller on mount
  useEffect(() => {
    send({ type: 'ping' })
    const retry = setInterval(() => {
      if (!connected) send({ type: 'ping' })
      else clearInterval(retry)
    }, 1000)
    return () => clearInterval(retry)
  }, [connected])

  const executeFullscreen = async (targetScreenId, left, top) => {
    try {
      console.log('executeFullscreen called with screenId:', targetScreenId, 'position:', left, top)
      
      // Move window to target position FIRST, before fullscreen
      if (left !== undefined && top !== undefined && !isNaN(left) && !isNaN(top)) {
        try { 
          // On some browsers, moveTo might need to happen before fullscreen
          window.moveTo(left, top)
          console.log('Window moved to:', left, top)
        } catch (e) { 
          console.warn('Could not move window:', e)
        }
      }
      
      // Ensure we're not already in fullscreen
      if (!document.fullscreenElement) {
        let options = undefined;
        
        // Try to use screen-specific fullscreen if available and we have a valid screenId
        if (targetScreenId && targetScreenId !== '' && 'getScreenDetails' in window) {
          try {
            const details = await window.getScreenDetails();
            const targetScreen = details.screens.find(s => s.id === targetScreenId);
            console.log('Available screens:', details.screens.map(s => ({ id: s.id, label: s.label, isInternal: s.isInternal, left: s.left, top: s.top })))
            if (targetScreen) {
              console.log('Entering fullscreen on screen:', targetScreen.label || targetScreen.id)
              options = { navigationUI: 'hide', screen: targetScreen };
            } else {
              console.warn('Target screen not found, entering fullscreen on current screen')
            }
          } catch (e) {
            console.warn('Could not get screen details for explicit fullscreen:', e);
          }
        } else {
          console.log('No screenId or getScreenDetails not available, entering fullscreen on current screen')
        }
        
        // Request fullscreen with options if available
        await document.documentElement.requestFullscreen(options);
        console.log('Fullscreen entered successfully')
        setFullscreen(true);
      } else {
        console.log('Already in fullscreen')
      }
    } catch (err) {
      console.error('Fullscreen failed:', err);
      // Fallback: try without screen specification
      try {
        console.log('Trying fallback fullscreen...')
        await document.documentElement.requestFullscreen();
        setFullscreen(true);
        console.log('Fullscreen entered with fallback')
      } catch (fallbackErr) {
        console.error('Fullscreen fallback also failed:', fallbackErr);
      }
    }
  };

  // Auto-fullscreen from URL param
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('fullscreen') === 'true') {
      const targetScreenId = params.get('screenId');
      const left = parseInt(params.get('left'), 10);
      const top = parseInt(params.get('top'), 10);
      console.log('Auto-fullscreen requested via URL')
      // Give window more time to fully initialize before fullscreen
      setTimeout(() => executeFullscreen(targetScreenId, left, top), 500);
    }
  }, []);

  // Fullscreen from postMessage
  useEffect(() => {
    const handleMsg = (e) => {
      if (e.origin === window.location.origin && e.data?.type === 'fullscreen') {
        executeFullscreen(e.data.screenId, e.data.left, e.data.top);
      }
    };
    window.addEventListener('message', handleMsg);
    return () => window.removeEventListener('message', handleMsg);
  }, []);

  // Fullscreen toggle on F key or double click
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'f' || e.key === 'F') toggleFullscreen()
      if (e.key === 'Escape' && document.fullscreenElement) document.exitFullscreen()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      executeFullscreen()
    } else {
      document.exitFullscreen()
      setFullscreen(false)
    }
  }

  // Color logic
  const getTimerColor = () => {
    if (state.finished) return '#ef4444'
    if (state.mode === 'countdown') {
      if (state.seconds <= 30) return '#ef4444'
      if (state.seconds <= 60) return '#f59e0b'
    }
    return '#00d4ff'
  }

  const timerColor = getTimerColor()
  const progress = state.mode === 'countdown' && state.timers?.length > 0
    ? (() => {
      const active = state.timers.find(t => t.id === state.activeId)
      return active ? Math.max(0, state.seconds / active.seconds) : 1
    })()
    : null

  return (
    <div style={{ ...styles.root, background: '#000000' }}
      onDoubleClick={toggleFullscreen}
    >
      {/* Scanline overlay */}
      <div style={styles.scanlines} />

      {/* Corner: clock */}
      <div style={styles.cornerTopLeft}>
        <div style={styles.clockTime}>
          {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </div>
        <div style={styles.clockDate}>
          {clock.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
        </div>
      </div>

      {/* Corner: connection status */}
      <div style={styles.cornerTopRight}>
        <div style={{ ...styles.connDot, background: connected ? '#10b981' : '#ef4444' }} />
        <span style={styles.connText}>{connected ? 'LIVE' : 'WAITING...'}</span>
        <button style={styles.fsBtn} onClick={toggleFullscreen} title="Toggle fullscreen (F)">
          {fullscreen ? '⊡' : '⊞'}
        </button>
      </div>

      {/* Logo */}
      <div style={styles.logoContainer}>
        <img src="/logo.jpg" alt="SEPCAM Logo" style={styles.logo} />
      </div>

      {/* Main content */}
      <div style={styles.center}>
        {/* Timer label */}
        {state.label && (
          <div style={styles.label}>{state.label}</div>
        )}

        {/* Big timer */}
        <div
          className={state.finished ? 'flash-urgent' : ''}
          style={{
            ...styles.timer,
            color: timerColor,
            textShadow: `0 0 60px ${timerColor}44, 0 0 120px ${timerColor}22`,
            transform: state.finished ? 'scale(1.05)' : 'scale(1)',
            transition: 'color 0.4s, text-shadow 0.4s, transform 0.3s',
          }}
        >
          {formatTime(state.seconds)}
        </div>

        {/* Progress arc/bar */}
        {progress !== null && (
          <div style={styles.progressTrack}>
            <div style={{
              ...styles.progressFill,
              width: `${progress * 100}%`,
              background: `linear-gradient(90deg, ${timerColor}88, ${timerColor})`,
              boxShadow: `0 0 12px ${timerColor}66`,
              transition: 'width 1s linear, background 0.5s',
            }} />
          </div>
        )}

        {/* Finished message */}
        {state.finished && (
          <div style={styles.finishedBadge}>⏱ TIME IS UP</div>
        )}

        {/* Custom message */}
        {state.message && (
          <div style={styles.message}>{state.message}</div>
        )}
      </div>

      {/* Mode indicator bottom */}
      <div style={styles.bottomBar}>
        <div style={styles.modePill}>
          {state.mode === 'countdown' ? '▼ COUNTDOWN' : '▲ COUNT UP'}
        </div>
        {state.running && <div style={styles.runningPill}>● RUNNING</div>}
        {!state.running && !state.finished && connected && <div style={styles.pausedPill}>⏸ PAUSED</div>}
        <div style={styles.hint}>Double-click or F = fullscreen</div>
      </div>
    </div>
  )
}

const styles = {
  root: {
    width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column',
    justifyContent: 'center', alignItems: 'center', position: 'relative',
    overflow: 'hidden', userSelect: 'none', cursor: 'none',
    fontFamily: 'var(--font-ui)',
    transition: 'background 0.3s',
  },
  scanlines: {
    position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1,
    background: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px)',
  },
  cornerTopLeft: {
    position: 'absolute', top: 24, left: 32, zIndex: 10,
    display: 'flex', flexDirection: 'column', gap: 2,
  },
  clockTime: {
    fontFamily: 'var(--font-mono)', fontSize: 48, letterSpacing: 3,
    color: 'rgba(255,255,255,0.8)',
    textShadow: '0 0 10px rgba(0,212,255,0.4)',
    fontWeight: 600,
  },
  clockDate: {
    fontFamily: 'var(--font-mono)', fontSize: 16, letterSpacing: 2,
    color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase',
    textShadow: '0 0 5px rgba(0,212,255,0.2)',
  },
  cornerTopRight: {
    position: 'absolute', top: 24, right: 32, zIndex: 10,
    display: 'flex', alignItems: 'center', gap: 8,
  },
  connDot: { width: 8, height: 8, borderRadius: '50%' },
  connText: { fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: 2, color: 'rgba(255,255,255,0.2)' },
  fsBtn: {
    background: 'transparent', border: '1px solid rgba(255,255,255,0.1)',
    color: 'rgba(255,255,255,0.3)', padding: '4px 10px', borderRadius: 4,
    cursor: 'pointer', fontSize: 16,
  },
  center: {
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    justifyContent: 'center', gap: 24, zIndex: 5, width: '100%', padding: '0 48px',
  },
  label: {
    fontFamily: 'var(--font-mono)', fontSize: 18, letterSpacing: 8,
    color: 'rgba(255,255,255,0.25)', textTransform: 'uppercase',
  },
  timer: {
    fontFamily: 'var(--font-display)', fontSize: 'min(22vw, 200px)',
    lineHeight: 0.9, letterSpacing: '0.05em',
  },
  progressTrack: {
    width: '70%', maxWidth: 800, height: 6,
    background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 3 },
  finishedBadge: {
    fontFamily: 'var(--font-display)', fontSize: 48, letterSpacing: 8,
    color: '#ef4444', animation: 'pulse 0.6s ease-in-out infinite alternate',
  },
  message: {
    fontFamily: 'var(--font-ui)', fontSize: 'min(4vw, 52px)',
    fontWeight: 600, letterSpacing: 3, color: 'rgba(255,255,255,0.7)',
    textAlign: 'center', maxWidth: '80%',
  },
  bottomBar: {
    position: 'absolute', bottom: 24, left: 0, right: 0, zIndex: 10,
    display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16,
  },
  modePill: {
    fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: 3,
    color: 'rgba(255,255,255,0.15)', textTransform: 'uppercase',
  },
  runningPill: {
    fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: 2,
    color: '#10b981', opacity: 0.6,
  },
  pausedPill: {
    fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: 2,
    color: 'rgba(255,255,255,0.2)',
  },
  hint: {
    fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: 2,
    color: 'rgba(255,255,255,0.08)',
    position: 'absolute', right: 32, bottom: 0,
  },
  logoContainer: {
    position: 'absolute', bottom: 32, right: 32, zIndex: 10,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  logo: {
    height: 120, width: 'auto', opacity: 0.85,
    filter: 'drop-shadow(0 0 10px rgba(0,0,0,0.5))',
  },
}
