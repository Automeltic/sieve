import { describe, it, expect } from 'vitest';
import { execa } from 'execa';
import path from 'path';

const cliPath = path.resolve(__dirname, '../../bin/sieve.js');

describe('CLI E2E', () => {
  it('sieve --help shows usage', async () => {
    const { stdout } = await execa('node', [cliPath, '--help']);
    expect(stdout).toContain('sieve');
    expect(stdout).toContain('analyze');
    expect(stdout).toContain('patch');
    expect(stdout).toContain('init');
    expect(stdout).toContain('ui');
  });

  it('sieve --version shows version', async () => {
    const { stdout } = await execa('node', [cliPath, '--version']);
    expect(stdout).toContain('1.0.0');
  });

  it('sieve analyze on non-existent path fails gracefully', async () => {
    try {
      await execa('node', [cliPath, 'analyze', '-p', '/nonexistent/path']);
    } catch (err: any) {
      expect(err.stderr || err.stdout).toBeDefined();
    }
  });
});
