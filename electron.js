import { app, BrowserWindow, screen } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let displayWindow = null;

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        title: 'SEPCAM Projector Controller',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    })

    // ─── Step 1: Handle window creation
    win.webContents.on('did-create-window', (childWin, details) => {
        if (details.url.includes('/display')) {
            displayWindow = childWin;
            console.log('Display window created. Attempting to force-position...');

            const displays = screen.getAllDisplays();
            const primaryDisplay = screen.getPrimaryDisplay();
            const externalDisplay = displays.find(d => d.id !== primaryDisplay.id);
            
            // Check if displays are mirrored
            const isMirrored = externalDisplay && 
                              externalDisplay.bounds.x === primaryDisplay.bounds.x && 
                              externalDisplay.bounds.y === primaryDisplay.bounds.y;

            const target = (externalDisplay && !isMirrored) ? externalDisplay : null;

            if (target) {
                const { x, y, width, height } = target.bounds;
                console.log(`Force-moving display window to: ${x},${y} (${width}x${height})`);

                // A: Move while hidden
                childWin.setPosition(x, y);
                childWin.setSize(width, height);
                
                // B: Small delay for the Window Manager to register the move
                setTimeout(() => {
                    if (!childWin.isDestroyed()) {
                        childWin.show();
                        childWin.setFullScreen(true);
                        console.log('Window shown and set to Fullscreen on target screen.');
                    }
                }, 500);
            } else {
                console.warn('No separate external display found. Showing on primary screen.');
                childWin.show();
            }

            childWin.on('closed', () => {
                displayWindow = null;
            });
        }
    });

    // ─── Step 2: Intercept window.open
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (url.includes('/display') && displayWindow && !displayWindow.isDestroyed()) {
            displayWindow.focus();
            return { action: 'deny' };
        }

        if (url.includes('/display')) {
            return {
                action: 'allow',
                overrideBrowserWindowOptions: {
                    show: false, // Create it hidden so we can move it first
                    fullscreen: false,
                    autoHideMenuBar: true,
                    backgroundColor: '#000000',
                    webPreferences: {
                        nodeIntegration: true,
                        contextIsolation: false
                    }
                }
            };
        }
        return { action: 'allow' };
    });

    const isDev = !app.isPackaged
    if (isDev) {
        win.loadURL('http://localhost:5173')
    } else {
        win.loadFile(path.join(__dirname, 'dist/index.html'))
    }

    win.on('closed', () => {
        app.quit();
    });
}

app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
})
