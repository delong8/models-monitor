import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, session, shell } from 'electron';
import type { FastifyInstance } from 'fastify';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../server/app.js';

type ThemePreference = 'light' | 'dark' | 'system';
type LanguagePreference = 'zh-CN' | 'en' | 'system';

interface DesktopSettings {
  theme?: ThemePreference;
  language?: LanguagePreference;
}

const THEME_VALUES: readonly ThemePreference[] = ['light', 'dark', 'system'];
const LANGUAGE_VALUES: readonly LanguagePreference[] = ['zh-CN', 'en', 'system'];

const devUrl = process.env.ELECTRON_DEV_URL?.trim() ?? '';
const gotLock = app.requestSingleInstanceLock();

let mainWindow: BrowserWindow | null = null;
let server: FastifyInstance | null = null;
let baseUrl = '';
let settingsFile = '';
let currentTheme: ThemePreference = 'dark';
let currentLanguage: LanguagePreference = 'zh-CN';
let settingsWriteQueue: Promise<void> = Promise.resolve();
let quitting = false;

function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_VALUES as readonly string[]).includes(value);
}

function isLanguagePreference(value: unknown): value is LanguagePreference {
  return typeof value === 'string' && (LANGUAGE_VALUES as readonly string[]).includes(value);
}

async function readSettings(file: string): Promise<DesktopSettings> {
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8')) as DesktopSettings;
    return {
      ...(isThemePreference(parsed.theme) ? { theme: parsed.theme } : {}),
      ...(isLanguagePreference(parsed.language) ? { language: parsed.language } : {}),
    };
  } catch {
    return {};
  }
}

async function writeSettings(file: string, settings: DesktopSettings): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(settings, null, 2), 'utf8');
}

function isAllowedNavigation(url: string): boolean {
  if (!baseUrl) return false;
  try {
    return new URL(url).origin === new URL(baseUrl).origin;
  } catch {
    return false;
  }
}

async function startServer(): Promise<string> {
  const fastify = await buildApp({
    dataDir: app.isPackaged
      ? path.join(app.getPath('userData'), 'data')
      : path.resolve(app.getAppPath(), 'data'),
    webDir: app.isPackaged
      ? path.join(process.resourcesPath, 'renderer')
      : path.resolve(app.getAppPath(), 'dist', 'renderer'),
    logger: false,
  });

  await fastify.listen({ host: '127.0.0.1', port: 0 });
  const address = fastify.server.address();
  if (!address || typeof address === 'string') {
    await fastify.close();
    throw new Error('无法获取本地服务端口');
  }

  server = fastify;
  return `http://127.0.0.1:${address.port}`;
}

async function createWindow(theme: ThemePreference, language: LanguagePreference): Promise<void> {
  const effectiveTheme =
    theme === 'system' ? (nativeTheme.shouldUseDarkColors ? 'dark' : 'light') : theme;
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    title: 'Models Monitor',
    backgroundColor: effectiveTheme === 'light' ? '#f7f3ea' : '#0b0a08',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      devTools: !app.isPackaged,
      spellcheck: false,
      preload: path.join(path.dirname(fileURLToPath(import.meta.url)), 'preload.cjs'),
      additionalArguments: [`--mm-theme=${theme}`, `--mm-language=${language}`],
    },
  });
  mainWindow = window;

  window.once('ready-to-show', () => window.show());
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null;
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    if (isAllowedNavigation(url)) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });

  await window.loadURL(baseUrl);
}

async function bootstrap(): Promise<void> {
  app.setName('Models Monitor');
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.hopeyourich.modelsmonitor');
  }
  if (app.isPackaged && process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
  }
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });

  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  const settings = await readSettings(settingsFile);
  ipcMain.handle('theme:set', async (_event, value: unknown) => {
    if (!isThemePreference(value)) throw new Error('无效的主题设置');
    settings.theme = value;
    currentTheme = value;
    nativeTheme.themeSource = value;
    const snapshot: DesktopSettings = { ...settings };
    settingsWriteQueue = settingsWriteQueue
      .catch(() => undefined)
      .then(() => writeSettings(settingsFile, snapshot));
    await settingsWriteQueue;
    return true;
  });

  ipcMain.handle('language:set', async (_event, value: unknown) => {
    if (!isLanguagePreference(value)) throw new Error('无效的语言设置');
    settings.language = value;
    currentLanguage = value;
    const snapshot: DesktopSettings = { ...settings };
    settingsWriteQueue = settingsWriteQueue
      .catch(() => undefined)
      .then(() => writeSettings(settingsFile, snapshot));
    await settingsWriteQueue;
    return true;
  });

  currentTheme = settings.theme ?? 'dark';
  currentLanguage = settings.language ?? 'zh-CN';
  nativeTheme.themeSource = currentTheme;
  baseUrl = devUrl || (await startServer());
  await createWindow(currentTheme, currentLanguage);
}

function fail(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error('Models Monitor failed to start:', error);
  dialog.showErrorBox('Models Monitor 启动失败', message);
  app.quit();
}

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(bootstrap).catch(fail);

  app.on('activate', () => {
    if (baseUrl && BrowserWindow.getAllWindows().length === 0) {
      void createWindow(currentTheme, currentLanguage).catch(fail);
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', (event) => {
    if (!server || quitting) return;
    event.preventDefault();
    quitting = true;
    void server
      .close()
      .catch(() => undefined)
      .finally(() => {
        server = null;
        app.quit();
      });
  });
}
