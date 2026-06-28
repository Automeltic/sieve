import { SieveConfig } from '../types';
import path from 'path';
import fs from 'fs';
import os from 'os';

const DEFAULT_CONFIG: SieveConfig = {
  include: ['src/**/*.{js,jsx,ts,tsx}'],
  exclude: ['node_modules', 'dist', '.git', 'build', 'coverage'],
  dynamicAnalysis: false,
  output: 'text',
  dbPath: path.join(os.homedir(), '.sieve', 'sieve.db'),
  uiPort: 3000,
  logLevel: 'info',
  plugins: [],
  ignorePatterns: [],
  threshold: 0,
  telemetry: false,
};

export function loadConfig(configPath?: string): SieveConfig {
  if (configPath) {
    const resolved = path.resolve(configPath);
    if (fs.existsSync(resolved)) {
      const userConfig = JSON.parse(fs.readFileSync(resolved, 'utf-8'));
      return { ...DEFAULT_CONFIG, ...userConfig };
    }
  }

  const cwdConfig = path.resolve(process.cwd(), 'sieve.config.json');
  if (fs.existsSync(cwdConfig)) {
    const userConfig = JSON.parse(fs.readFileSync(cwdConfig, 'utf-8'));
    return { ...DEFAULT_CONFIG, ...userConfig };
  }

  const cwdConfigJs = path.resolve(process.cwd(), 'sieve.config.js');
  if (fs.existsSync(cwdConfigJs)) {
    const userConfig = require(cwdConfigJs);
    return { ...DEFAULT_CONFIG, ...userConfig };
  }

  return { ...DEFAULT_CONFIG };
}

export function saveConfig(config: SieveConfig, configPath?: string): void {
  const target = configPath || path.resolve(process.cwd(), 'sieve.config.json');
  fs.writeFileSync(target, JSON.stringify(config, null, 2));
}

export function initConfig(projectPath?: string): void {
  const target = projectPath
    ? path.resolve(projectPath, 'sieve.config.json')
    : path.resolve(process.cwd(), 'sieve.config.json');
  saveConfig(DEFAULT_CONFIG, target);
  console.log(`Created sieve.config.json at ${target}`);
}
