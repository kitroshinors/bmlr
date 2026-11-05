import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, basename, resolve } from 'node:path';
import { ValidationError, createIssue } from '../../errors/index.mjs';
import { assertWritablePath } from './paths.mjs';

/**
 * Write a file atomically via a unique temporary sibling and rename.
 * On any failure the temp file is removed; if cleanup itself fails, a warning
 * diagnostic is attached to the thrown ValidationError so callers can report
 * the leftover temp path for manual recovery.
 */
export function writeJsonAtomic(outPath, value, options = {}) {
  const target = assertWritablePath(outPath);
  const temp = options.tempPath
    ? assertWritablePath(options.tempPath)
    : resolve(dirname(target), `.${basename(target)}.${process.pid}.${Date.now()}.tmp`);
  const issues = [];
  try {
    mkdirSync(dirname(target), { recursive: true });
    const payload = `${JSON.stringify(value, null, 2)}\n`;
    writeFileSync(temp, payload, 'utf8');
    renameSync(temp, target);
    return { path: target, tempPath: temp, bytes: Buffer.byteLength(payload, 'utf8'), issues };
  } catch (error) {
    let cleanupFailed = false;
    if (existsSync(temp)) {
      try {
        rmSync(temp, { force: true });
      } catch (cleanupError) {
        cleanupFailed = true;
        issues.push(createIssue('ATOMIC_TEMP_CLEANUP_FAILED', {
          message: `Cannot remove temporary file: ${temp}`,
          path: temp,
          context: { cause: String(cleanupError?.message ?? cleanupError) },
        }));
      }
    }
    const code = options.errorCode ?? 'ATOMIC_WRITE_FAILED';
    throw new ValidationError(code, `Cannot write ${target}: ${error.message}`, {
      path: target,
      cause: error,
      issues,
      context: { tempPath: temp, cleanupFailed },
    });
  }
}

/**
 * Recover from an interrupted atomic write: a stale `.tmp` sibling is removed
 * when the final target exists and is valid, or reported for manual inspection
 * when the target is missing. Never deletes the committed target.
 */
