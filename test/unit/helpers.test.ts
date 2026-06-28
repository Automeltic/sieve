import { describe, it, expect } from 'vitest';
import { generateId, hashContent, generateDiffPreview, estimateSizeSavings } from '../../src/utils/helpers';

describe('helpers', () => {
  it('generateId returns a string', () => {
    const id = generateId();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });

  it('generateId returns unique values', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateId()));
    expect(ids.size).toBe(100);
  });

  it('hashContent returns a sha256 hex string', () => {
    const hash = hashContent('hello world');
    expect(hash).toBe('b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9');
  });

  it('hashContent is deterministic', () => {
    expect(hashContent('test')).toBe(hashContent('test'));
  });

  it('generateDiffPreview returns correct format', () => {
    const oldContent = 'line1\nline2\nline3';
    const newContent = 'line1\nmodified\nline3';
    const diff = generateDiffPreview(oldContent, newContent, 'test.ts');
    expect(diff).toContain('--- a/test.ts');
    expect(diff).toContain('+++ b/test.ts');
    expect(diff).toContain('- line2');
    expect(diff).toContain('+ modified');
  });

  it('generateDiffPreview returns empty for identical content', () => {
    const diff = generateDiffPreview('same\ncontent', 'same\ncontent', 'f.ts');
    expect(diff).toBe('');
  });

  it('estimateSizeSavings returns byte count', () => {
    const bytes = estimateSizeSavings('hello');
    expect(bytes).toBe(5);
  });
});
