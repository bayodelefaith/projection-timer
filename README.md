# ⬡ Projection Timer

A dual-screen countdown/countup timer built with React + Vite.  
Control from one screen, project to another.

## Setup

```bash
npm install
npm run dev
```

Then open **http://localhost:5173** in your browser.

## How to Use

1. Open **http://localhost:5173** → Controller (your laptop screen)
2. Click **"⊞ Open Display Window"** → opens the projection view
3. Drag the display window to your projector/second screen
4. Press **F** or double-click the display to go fullscreen

## Keyboard Shortcuts (Controller window)

| Key | Action |
|-----|--------|
| `Space` | Start / Pause |
| `R` | Reset active timer |
| `O` | Open display window |
| `1–9` | Switch to timer 1–9 |

## Features

- **Multiple timers** — add as many as you need, switch with keyboard
- **Countdown & Count Up** modes per timer
- **Live Clock** displayed on projection screen
- **Color warnings** — yellow at 1 min, red at 30 sec, flashes on finish
- **Custom messages** — global message or per-timer message shown on display
- **BroadcastChannel sync** — real-time, no server needed
- **Fullscreen** display with scanline overlay

## Architecture

```
Controller (/)  ──BroadcastChannel──▶  Display (/display)
  - timer state                          - renders state
  - user input                           - fullscreen
  - keyboard shortcuts                   - auto-reconnects
```

## Build for Production

```bash
npm run build
npm run preview
```
