import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadConfig, initConfig, saveConfig } from '../../src/utils/config';
import { SieveConfig } from '../../src/types';
import path from 'path';
import fs from 'fs';
import os from 'os';

describe('config', () => {
  const testDir = path.join(os.tmpdir(), 'sieve-test-config-' + Date.now());

  beforeEach(() => {
    fs.mkdirSync(testDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('loadConfig returns defaults when no config file exists', () => {
    const config = loadConfig();
    expect(config.include).toContain('src/**/*.{js,jsx,ts,tsx}');
    expect(config.exclude).toContain('node_modules');
    expect(config.output).toBe('text');
    expect(config.dynamicAnalysis).toBe(false);
  });

  it('loadConfig reads from specified path', () => {
    const configPath = path.join(testDir, 'sieve.config.json');
    const customConfig: Partial<SieveConfig> = { output: 'json', dynamicAnalysis: true };
    fs.writeFileSync(configPath, JSON.stringify(customConfig));
    const config = loadConfig(configPath);
    expect(config.output).toBe('json');
    expect(config.dynamicAnalysis).toBe(true);
  });

  it('initConfig creates a config file', () => {
    initConfig(testDir);
    const configPath = path.join(testDir, 'sieve.config.json');
    expect(fs.existsSync(configPath)).toBe(true);
    const content = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    expect(content.include).toBeDefined();
  });

  it('saveConfig writes config to file', () => {
    const configPath = path.join(testDir, 'custom-config.json');
    const config: SieveConfig = {
      include: ['src/**/*.ts'],
      exclude: ['node_modules'],
      dynamicAnalysis: true,
      output: 'json',
      dbPath: '/tmp/test.db',
      uiPort: 4000,
      logLevel: 'debug',
      plugins: [],
      ignorePatterns: [],
      threshold: 5,
      telemetry: false,
    };
    saveConfig(config, configPath);
    const loaded = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    expect(loaded.include).toEqual(['src/**/*.ts']);
    expect(loaded.output).toBe('json');
  });
});
