import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execa } from 'execa';
import path from 'path';
import fs from 'fs';
import os from 'os';

const cliPath = path.resolve(__dirname, '../../bin/sieve.js');

describe('CLI Integration', () => {
  const testDir = path.join(os.tmpdir(), 'sieve-test-cli-' + Date.now());

  beforeEach(() => {
    fs.mkdirSync(testDir, { recursive: true });
    fs.writeFileSync(
      path.join(testDir, 'index.ts'),
      `export function usedFunc() { return 1; }\nexport function unusedFunc() { return 2; }\n`,
    );
    fs.writeFileSync(
      path.join(testDir, 'main.ts'),
      `import { usedFunc } from './index';\nconsole.log(usedFunc());\n`,
    );
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('sieve init creates config file', async () => {
    const { stdout } = await execa('node', [cliPath, 'init', testDir]);
    expect(fs.existsSync(path.join(testDir, 'sieve.config.json'))).toBe(true);
  });

  it('sieve analyze runs and produces output', async () => {
    await execa('node', [cliPath, 'init', testDir]);
    const { stdout } = await execa('node', [cliPath, 'analyze', '-p', testDir]);
    expect(stdout).toContain('SIEVE DEAD CODE ANALYSIS REPORT');
    expect(stdout).toContain('Files analyzed');
  });

  it('sieve analyze --json produces JSON output', async () => {
    await execa('node', [cliPath, 'init', testDir]);
    const { stdout } = await execa('node', [cliPath, 'analyze', '-p', testDir, '--json']);
    const parsed = JSON.parse(stdout);
    expect(parsed.run).toBeDefined();
    expect(parsed.suggestions).toBeDefined();
  });

  it('sieve analyze --output html produces HTML file', async () => {
    await execa('node', [cliPath, 'init', testDir]);
    const { stdout } = await execa('node', [cliPath, 'analyze', '-p', testDir, '-o', 'html']);
    const reportPath = path.join(process.cwd(), 'sieve-report.html');
    expect(fs.existsSync(reportPath)).toBe(true);
    if (fs.existsSync(reportPath)) fs.unlinkSync(reportPath);
  });
});
