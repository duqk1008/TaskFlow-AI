import { app, BrowserWindow, Tray, Menu, nativeImage, Notification, dialog } from 'electron';

// Remove the native menu bar (File, Edit, View, Window, Help)
Menu.setApplicationMenu(null);
import path from 'path';
import { initDatabase, closeDatabase, checkDatabaseIntegrity, isDatabaseReady, getInitError, getDb } from './database';
import { registerAllIpcHandlers } from './ipc';
import { ensureDefaultAdmin } from './services/auth.service';
import { performAutoBackupIfNeeded } from './services/backup.service';
import { getAlertSummary } from './services/alert.service';
import { seedDefaultModels, seedDefaultAiConfig } from './services/ai.service';
import { seedDefaultSkills } from './services/skill.service';
import { DEFAULT_ADMIN } from './services/auth.service';
import { runSeed } from './services/seed.service';

const appWithFlags = app as typeof app & { isQuitting?: boolean };
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let dbInitSuccess = false;
const isDev = !app.isPackaged;

function getIconPath(): string {
  // Try multiple paths for robustness
  const candidates = isDev
    ? [
        path.join(app.getAppPath(), 'resources', 'icon.png'),
        path.join(app.getAppPath(), 'resources', 'icon.ico'),
        path.join(__dirname, '..', '..', 'resources', 'icon.png'),
      ]
    : [
        path.join(process.resourcesPath, 'icon.png'),
        path.join(process.resourcesPath, 'icon.ico'),
        path.join(app.getAppPath(), 'resources', 'icon.png'),
        path.join(__dirname, '..', '..', '..', 'resources', 'icon.png'),
      ];
  for (const p of candidates) {
    try {
      if (require('fs').existsSync(p)) return p;
    } catch { /* ignore */ }
  }
  return candidates[0]; // fallback to first candidate
}

function getRendererPath(): string {
  return path.join(__dirname, '../../renderer/index.html');
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    title: 'TaskFlow-AI',
    icon: getIconPath(),
    backgroundColor: '#f0f2f5',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
    show: false,
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    const rendererPath = getRendererPath();
    console.log('[App] Loading renderer from:', rendererPath);
    mainWindow.loadFile(rendererPath);
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    console.error('[App] Failed to load renderer:', errorCode, errorDescription);
  });

  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[App] Renderer loaded successfully');
    mainWindow?.webContents.executeJavaScript(`
      console.log('[Renderer] Electron version:', '${process.versions.electron}');
      console.log('[Renderer] Node version:', '${process.versions.node}');
      console.log('[Renderer] Platform:', '${process.platform}');
      console.log('[Renderer] DB init success:', ${dbInitSuccess});
    `).catch(() => {});
  });

  mainWindow.on('close', (event) => {
    if (!appWithFlags.isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    } else {
      mainWindow = null;
    }
  });
}

/**
 * Get the tray icon, with a programmatic fallback if the icon file is not found.
 * This ensures the tray icon always appears (fixes "background tray icon not showing").
 *
 * Windows tray icons MUST be at least 32x32 for proper rendering on high-DPI
 * displays. 16x16 icons may be invisible on Windows 10/11.
 *
 * NOTE: nativeImage.createFromBuffer() on Windows expects BGRA pixel order
 * (Blue, Green, Red, Alpha), NOT RGBA. The fallback must use BGRA.
 */
function getTrayIcon(): Electron.NativeImage {
  try {
    const iconPath = getIconPath();
    console.log('[App] Loading tray icon from:', iconPath);
    const icon = nativeImage.createFromPath(iconPath);
    if (!icon.isEmpty()) {
      // Use 32x32 for high-DPI Windows tray compatibility
      const resized = icon.resize({ width: 32, height: 32 });
      console.log('[App] Tray icon loaded successfully from file');
      return resized;
    }
    console.warn('[App] Tray icon file found but isEmpty() — fallback');
  } catch (err) {
    console.warn('[App] Tray icon file not found or error:', err);
  }

  // Fallback: generate a 32x32 blue circular icon programmatically
  // Uses BGRA byte order (Windows requirement for createFromBuffer)
  console.warn('[App] Using programmatic tray icon fallback');
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;      // center x
  const cy = size / 2;      // center y
  const outerR = size / 2 - 1;  // outer radius
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // BGRA format: B=idx[0], G=idx[1], R=idx[2], A=idx[3]
      if (dist <= outerR) {
        // Anti-aliased circle edge
        const alpha = dist <= outerR - 1 ? 255 : Math.round((outerR - dist) * 255);
        // Blue circle (#1677ff = R:22 G:119 B:255)
        buf[idx]     = 0xff;  // B
        buf[idx + 1] = 0x77;  // G
        buf[idx + 2] = 0x16;  // R
        buf[idx + 3] = alpha; // Alpha
      } else {
        // transparent
        buf[idx]     = 0x00;
        buf[idx + 1] = 0x00;
        buf[idx + 2] = 0x00;
        buf[idx + 3] = 0x00;
      }
    }
  }
  const fallbackIcon = nativeImage.createFromBuffer(buf, { width: size, height: size });
  console.log('[App] Programmatic fallback icon created, isEmpty:', fallbackIcon.isEmpty());
  return fallbackIcon;
}

function createTray(): void {
  try {
    const icon = getTrayIcon();
    tray = new Tray(icon);

    const contextMenu = Menu.buildFromTemplate([
      {
        label: '打开 TaskFlow-AI',
        click: () => { mainWindow?.show(); mainWindow?.focus(); },
      },
      { type: 'separator' },
      {
        label: '打开开发者工具',
        click: () => { mainWindow?.webContents.openDevTools({ mode: 'detach' }); },
      },
      { type: 'separator' },
      {
        label: '退出',
        click: () => { appWithFlags.isQuitting = true; app.quit(); },
      },
    ]);

    tray.setToolTip('TaskFlow-AI - 智能任务管理工具');
    tray.setContextMenu(contextMenu);
    tray.on('double-click', () => { mainWindow?.show(); mainWindow?.focus(); });

    if (dbInitSuccess) {
      setTimeout(async () => {
        try {
          if (!isDatabaseReady()) return;
          const summary = await getAlertSummary();
          if (summary.severeOverdue > 0) {
            new Notification({
              title: 'TaskFlow-AI 延期预警',
              body: `有 ${summary.severeOverdue} 个任务严重延期，请及时处理！`,
            }).show();
          } else if (summary.overdue > 0) {
            new Notification({
              title: 'TaskFlow-AI 延期预警',
              body: `有 ${summary.overdue} 个任务已延期`,
            }).show();
          }
        } catch (e) { /* ignore */ }
      }, 5000);
    }
  } catch (error) {
    console.error('[App] Failed to create tray:', error);
  }
}

app.whenReady().then(async () => {
  console.log('[App] ========================================');
  console.log('[App] TaskFlow-AI starting (sql.js embedded SQLite)...');
  console.log('[App] App version:', app.getVersion());
  console.log('[App] Is packaged:', !isDev);
  console.log('[App] ========================================');

  try {

  // Phase 1: Database (sql.js embedded SQLite)
  console.log('[App] Phase 1: Database initialization...');
  const dbInstance = await initDatabase();

  if (dbInstance) {
    dbInitSuccess = true;
    console.log('[App] Database initialized successfully');

    const isHealthy = await checkDatabaseIntegrity();
    console.log('[App] Database integrity:', isHealthy ? 'OK' : 'FAILED');

    try {
      const db = getDb();
      const tables = await db?.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
      console.log('[App] Tables:', (tables || []).map((t: any) => t.name).join(', '));
      const uc = await db?.prepare('SELECT COUNT(*) as cnt FROM users').get() as any;
      console.log('[App] Users count:', uc?.cnt ?? 0);
    } catch (e: any) {
      console.error('[App] Could not query tables:', e.message);
    }

    try {
      await ensureDefaultAdmin();
      console.log('[App] Default admin seeded');

      await runSeed();
      console.log('[App] Demo data seeded');

      await seedDefaultModels();
      console.log('[App] AI models seeded');

      await seedDefaultAiConfig();
      console.log('[App] Default AI config seeded (DeepSeek)');

      await seedDefaultSkills();
      console.log('[App] Built-in skills seeded');
    } catch (error) {
      console.error('[App] Failed to seed:', error);
    }
  } else {
    const errorMsg = getInitError() || 'Unknown error';
    console.error('[App] Database initialization FAILED:', errorMsg);
    // Don't crash — the renderer will show a friendly error screen
  }

  // Phase 2: IPC handlers
  console.log('[App] Phase 2: Registering IPC handlers...');
  registerAllIpcHandlers();
  console.log('[App] IPC handlers registered');

  // Phase 3: Post-init
  if (dbInitSuccess) {
    try {
      await performAutoBackupIfNeeded();
    } catch (error) {
      console.error('[App] Auto-backup check failed:', error);
    }
  }

  // Phase 4: Window and tray
  createWindow();
  createTray();
  console.log('[App] TaskFlow-AI started successfully');

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });

  } catch (fatalError: any) {
    console.error('[App] FATAL ERROR during startup:', fatalError.message);
    console.error(fatalError.stack);
    try {
      dialog.showErrorBox(
        'TaskFlow-AI 启动失败',
        `应用启动时发生错误：\n\n${fatalError.message}\n\n请尝试：\n1. 双击「启动TaskFlow-AI.bat」重新启动\n2. 删除 %APPDATA%\\TaskFlow-AI 后重试`
      );
    } catch (_) { /* last resort failed */ }
    app.quit();
  }
});

app.on('window-all-closed', () => {});

app.on('before-quit', async () => {
  console.log('[App] Shutting down...');
  await closeDatabase();
});

// Global uncaught exception handler — prevents silent crashes
process.on('uncaughtException', (error: Error) => {
  console.error('[App] Uncaught Exception:', error.message);
  console.error(error.stack);
  try {
    dialog.showErrorBox(
      'TaskFlow-AI 错误',
      `应用发生意外错误：\n\n${error.message}\n\n请重启应用。如果问题持续，请删除 %APPDATA%\\TaskFlow-AI 后重试。`
    );
  } catch (_) { /* ignore */ }
});

process.on('unhandledRejection', (reason: any) => {
  console.error('[App] Unhandled Promise Rejection:', reason?.message || reason);
  console.error(reason?.stack);
});
