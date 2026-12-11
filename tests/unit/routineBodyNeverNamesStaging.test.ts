/**
 * @license
 * Copyright 2026 Ferrox Labs
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * B13 - THE RUN TOLD THE USER A PATH THAT NO LONGER EXISTED.
 *
 * A run's staging directory IS the run: `commitRun` publishes by RENAMING it onto
 * the dated run directory, and a run that staged nothing is `abandonRun`'d, which
 * removes the tree outright. Either way the path stops existing at the instant
 * of publication, and the model cannot know better because publication happens
 * on the idle callback AFTER the turn ends. This asserts that fact against the
 * real `beginTaskRun` / `commitTaskRun`.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { beginTaskRun, commitTaskRun } from '@process/services/artifacts/taskRun';

const dirs: string[] = [];
function tmp(prefix: string): string {
  const d = mkdtempSync(path.join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop() as string, { recursive: true, force: true });
});

describe('PRODUCTION: publication destroys the staging directory it published from', () => {
  it('the path the run wrote into does not exist once commitTaskRun resolves', async () => {
    const workspace = tmp('b13-ws-');
    const dataDir = tmp('b13-data-');
    const handle = await beginTaskRun({ workspace, taskId: 'job-b13', series: 'market' });

    // The run's own deliverable, written where the run was told to write it.
    writeFileSync(path.join(handle.stagingDir, 'morning-brief.html'), '<html>brief</html>', 'utf8');
    expect(existsSync(handle.stagingDir)).toBe(true); // known positive

    const outcome = await commitTaskRun(handle, {
      ledgerPath: path.join(dataDir, 'artifact-ledger.jsonl'),
      declaredBy: 'test',
    });

    expect(outcome.published).toBe(true);
    if (!outcome.published) return;

    // THE FACT THE DOCTRINE ENCODES: the address the model had is gone, and the
    // file is somewhere it never saw.
    expect(existsSync(handle.stagingDir)).toBe(false);
    expect(existsSync(path.join(outcome.publication.runDir, 'morning-brief.html'))).toBe(true);
  });
});
