import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { main, parseArgs } from '../scripts/build-manifest.mjs';
import { readManifest } from '../scripts/lib/manifest-core.mjs';

