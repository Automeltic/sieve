import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

export function generateId(): string {
  return uuidv4();
}

export function hashContent(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function generateDiffPreview(
  oldContent: string,
  newContent: string,
  filePath: string,
): string {
  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');
  const hunks: string[] = [];
  let hunk: string[] = [];
  let oldStart = 1;
  let newStart = 1;

  const maxLen = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLen; i++) {
    if (oldLines[i] !== newLines[i]) {
      if (hunk.length === 0) {
        oldStart = i + 1;
        newStart = i + 1;
      }
      if (oldLines[i] !== undefined) {
        hunk.push(`- ${oldLines[i]}`);
      }
      if (newLines[i] !== undefined) {
        hunk.push(`+ ${newLines[i]}`);
      }
    } else {
      if (hunk.length > 0) {
        hunks.push(
          `@@ -${oldStart},${hunk.filter(l => l.startsWith('-')).length || 1} +${newStart},${hunk.filter(l => l.startsWith('+')).length || 1} @@\n${hunk.join('\n')}`,
        );
        hunk = [];
      }
    }
  }

  if (hunk.length > 0) {
    hunks.push(
      `@@ -${oldStart},${hunk.filter(l => l.startsWith('-')).length || 1} +${newStart},${hunk.filter(l => l.startsWith('+')).length || 1} @@\n${hunk.join('\n')}`,
    );
  }

  if (hunks.length === 0) return '';

  return `--- a/${filePath}\n+++ b/${filePath}\n${hunks.join('\n')}`;
}

export function estimateSizeSavings(content: string): number {
  return Buffer.byteLength(content, 'utf-8');
}
