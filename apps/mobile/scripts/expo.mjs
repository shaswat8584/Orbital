import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(scriptsDir, '..');
const requireFromMobile = createRequire(import.meta.url);
const expoPkgPath = requireFromMobile.resolve('expo/package.json');
const expoDir = path.dirname(expoPkgPath);
const expoBin = path.join(expoDir, 'bin', 'cli');
const expoNodeModules = path.resolve(expoDir, '..');

// Prepend the directory holding expo so hoisted tools (e.g. babel-preset-expo) resolve expo/config.
const nodePath = [expoNodeModules, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
const args = process.argv.slice(2);

const result = spawnSync(process.execPath, [expoBin, ...args], {
  cwd: mobileRoot,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_PATH: nodePath,
    EXPO_NO_TELEMETRY: process.env.EXPO_NO_TELEMETRY ?? '1',
  },
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
