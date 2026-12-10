import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';

const LOGIN_SHELL_TIMEOUT_MS = 3000;
const PATH_START = '__MODELS_MONITOR_PATH_START__';
const PATH_END = '__MODELS_MONITOR_PATH_END__';

let loginShellPathPromise: Promise<string | null> | undefined;
let spawnPathPromise: Promise<string> | undefined;

function splitPath(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(path.delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/**
 * GUI apps on macOS start with PATH=/usr/bin:/bin:/usr/sbin:/sbin, so tools
 * installed by Homebrew, nvm, Volta or pnpm are invisible. Ask the user's
 * login shell for its PATH once and reuse it for every spawned MCP server.
 */
function readLoginShellPath(shell: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      shell,
      ['-ilc', `printf '%s%s%s' '${PATH_START}' "\${PATH}" '${PATH_END}'`],
      {
        timeout: LOGIN_SHELL_TIMEOUT_MS,
        maxBuffer: 64 * 1024,
        env: process.env,
        windowsHide: true,
      },
      (error, stdout) => {
        if (error) {
          resolve(null);
          return;
        }
        const start = stdout.indexOf(PATH_START);
        const end = start === -1 ? -1 : stdout.indexOf(PATH_END, start + PATH_START.length);
        if (start === -1 || end === -1) {
          resolve(null);
          return;
        }
        const value = stdout.slice(start + PATH_START.length, end).trim();
        resolve(value || null);
      },
    );
  });
}

async function detectLoginShellPath(): Promise<string | null> {
  if (process.platform === 'win32') return null;
  const configured = process.env.SHELL?.trim();
  const candidates = [...new Set([configured, '/bin/zsh', '/bin/bash', '/bin/sh'].filter(
    (value): value is string => Boolean(value),
  ))];
  for (const shell of candidates) {
    const value = await readLoginShellPath(shell);
    if (value) return value;
  }
  return null;
}

function fallbackDirs(): string[] {
  const home = process.env.HOME ?? process.env.USERPROFILE ?? '';
  const dirs = [
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/usr/bin',
    '/bin',
    '/usr/sbin',
    '/sbin',
  ];
  if (home) {
    dirs.push(
      path.join(home, '.local', 'bin'),
      path.join(home, '.volta', 'bin'),
      path.join(home, '.bun', 'bin'),
      path.join(home, 'Library', 'pnpm'),
      path.join(home, '.npm-global', 'bin'),
    );
  }
  return dirs;
}

async function nvmBinDirs(): Promise<string[]> {
  const home = process.env.HOME ?? process.env.USERPROFILE;
  if (!home) return [];
  const versionsDir = path.join(home, '.nvm', 'versions', 'node');
  try {
    const entries = await readdir(versionsDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((left, right) => right.localeCompare(left, undefined, { numeric: true }))
      .map((name) => path.join(versionsDir, name, 'bin'));
  } catch {
    return [];
  }
}

async function resolveSpawnPath(): Promise<string> {
  if (!spawnPathPromise) {
    spawnPathPromise = (async () => {
      loginShellPathPromise ??= detectLoginShellPath();
      const shellPath = await loginShellPathPromise;
      const dirs = [
        ...splitPath(shellPath ?? undefined),
        ...splitPath(process.env.PATH),
        ...fallbackDirs(),
        ...(await nvmBinDirs()),
      ];
      const seen = new Set<string>();
      const unique: string[] = [];
      for (const dir of dirs) {
        if (seen.has(dir)) continue;
        seen.add(dir);
        unique.push(dir);
      }
      return unique.join(path.delimiter);
    })();
  }
  return spawnPathPromise;
}

/**
 * Environment for a stdio MCP child process. An explicit PATH in the server
 * config is respected verbatim; otherwise the process PATH is augmented with
 * the login shell PATH plus common Node installation directories.
 */
export async function buildSpawnEnv(
  extra?: Record<string, string>,
): Promise<NodeJS.ProcessEnv> {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
  if (process.platform === 'win32') return env;
  if (extra?.PATH) return env;
  env.PATH = await resolveSpawnPath();
  return env;
}
