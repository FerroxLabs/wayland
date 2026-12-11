/**
 * @license
 * Copyright 2026 Ferrox Labs
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * The Windows half of the external-GUI-app prune.
 *
 * SYNTHETIC TABLE, for the same reason as the macOS sibling and one more: a real
 * fixture would need a signed application install on a CI runner, and the macOS
 * lesson was that hand-made app bundles get SIGKILLed rather than exempted.
 *
 * What makes the Windows case different, and what these tests pin:
 *   - `%PROGRAMFILES%` / `WindowsApps` are admin-writable, so a path anchor is
 *     evidence on its own, exactly as `/Applications` is on macOS.
 *   - `%LOCALAPPDATA%` is USER-writable. A path there proves nothing, so it is
 *     exempt only with a valid Authenticode signature. That is the whole reason
 *     the Windows path is not a straight port of the POSIX one.
 */
import { describe, expect, it } from 'vitest';

import {
  _normalizeWindowsPath,
  _resolveWin32ExemptPaths,
  _win32TableCommands,
  _collectDescendantPidsFromProcTable,
  _win32KillPlanFromProcTable,
} from '@process/agent/acp/utils';

// The shipped anchor set is empty; the mechanism is exercised with synthetic anchors.
const ANCHORS = {
  trusted: ['c:\\program files\\sampleapp\\sampleapp.exe', 'c:\\program files\\windowsapps\\'],
  userWritable: ['c:\\users\\trader\\appdata\\local\\sampleapp\\sampleapp.exe'],
};

const APP_MSIX = 'C:\\Program Files\\WindowsApps\\Sample.Desktop_3.1.0_x64__v\\SampleApp.exe';
const APP_LOCAL = 'C:\\Users\\trader\\AppData\\Local\\SampleApp\\SampleApp.exe';

const TABLE = [
  '100 4 C:\\Users\\trader\\AppData\\Local\\Programs\\Wayland\\fuigo.exe',
  '200 100 C:\\Program Files\\nodejs\\node.exe',
  `300 200 ${APP_MSIX}`,
  `301 300 ${APP_MSIX}`, // helper shares the exe path on Windows
  '201 100 C:\\Windows\\System32\\cmd.exe',
  '202 201 C:\\Windows\\System32\\where.exe',
  '203 100 ', // NULL ExecutablePath -> unknown -> must still be collected
  '999 4 C:\\Windows\\explorer.exe',
].join('\n');

const never = async () => false;
const always = async () => true;

async function collect(table: string, verify: (p: string) => Promise<boolean>) {
  const exempt = await _resolveWin32ExemptPaths(_win32TableCommands(table), verify, ANCHORS);
  return _collectDescendantPidsFromProcTable(table, 100, (command) => {
    const n = _normalizeWindowsPath(command);
    return n !== null && exempt.has(n);
  });
}

describe('killChild spares a exempt application on Windows', () => {
  it('does not collect the chart or its helpers, but does collect everything else', async () => {
    const pids = await collect(TABLE, never);
    expect(pids).not.toContain(300);
    expect(pids).not.toContain(301);
    expect(pids).toEqual(expect.arrayContaining([200, 201, 202, 203]));
  });

  it('never reaches outside the engine subtree', async () => {
    expect(await collect(TABLE, never)).not.toContain(999);
  });

  it('collects a process whose ExecutablePath is unreadable', async () => {
    // Win32_Process.ExecutablePath is privilege-qualified and can come back
    // empty. Unknown must mean "kill", never "spare": an unkillable unknown is
    // an orphan escape (#139), which is worse than losing a chart.
    expect(await collect(TABLE, never)).toContain(203);
  });
});

describe('the Windows anchor set refuses forgeries the macOS regex never had to', () => {
  const forgeries = [
    ['a download', 'C:\\Users\\trader\\Downloads\\SampleApp.exe'],
    ['a temp dir', 'C:\\Users\\trader\\AppData\\Local\\Temp\\SampleApp\\SampleApp.exe'],
    ['a sibling directory under Program Files', 'C:\\Program Files\\NotSampleApp\\SampleApp.exe'],
  ] as const;

  for (const [label, path] of forgeries) {
    it(`refuses ${label}`, async () => {
      const exempt = await _resolveWin32ExemptPaths([path], always, ANCHORS);
      expect(exempt.size).toBe(0);
    });
  }

  it('matches case-insensitively, because Windows paths are', async () => {
    // Asserted so nobody "fixes" this back to the macOS regex's case-sensitivity:
    // on Windows that would make the exemption trivially evadable AND unreliable.
    const exempt = await _resolveWin32ExemptPaths([APP_MSIX.toUpperCase()], never, ANCHORS);
    expect(exempt.size).toBe(1);
  });
});

describe('a user-writable install is exempt only with a valid signature', () => {
  it('exempts %LOCALAPPDATA% when Authenticode is Valid', async () => {
    const exempt = await _resolveWin32ExemptPaths([APP_LOCAL], always, ANCHORS);
    expect(exempt.has(APP_LOCAL.toLowerCase())).toBe(true);
  });

  it('refuses %LOCALAPPDATA% when the signature is not valid', async () => {
    const exempt = await _resolveWin32ExemptPaths([APP_LOCAL], never, ANCHORS);
    expect(exempt.size).toBe(0);
  });

  it('refuses %LOCALAPPDATA% when the signature check itself throws', async () => {
    const boom = async () => {
      throw new Error('powershell blocked by policy');
    };
    const exempt = await _resolveWin32ExemptPaths([APP_LOCAL], boom, ANCHORS);
    expect(exempt.size).toBe(0);
  });

  it('does NOT consult the signature for an admin-writable path', async () => {
    // Parity with macOS: under Program Files the location is the evidence, so a
    // signature call would be pure cost on every engine teardown.
    let called = 0;
    await _resolveWin32ExemptPaths(
      [APP_MSIX],
      async () => {
        called += 1;
        return true;
      },
      ANCHORS
    );
    expect(called).toBe(0);
  });
});

describe('the shipped anchor set', () => {
  it('is empty, so nothing is exempt by default', async () => {
    const exempt = await _resolveWin32ExemptPaths([APP_MSIX, APP_LOCAL], always);
    expect(exempt.size).toBe(0);
  });
});

describe('the kill plan keeps /T away from the ancestors of an exempt process', () => {
  const isExempt = (command: string) => command === APP_MSIX;

  it('tree-kills exempt-free subtrees, single-kills the path down to the exempt app, spares it', () => {
    const plan = _win32KillPlanFromProcTable(TABLE, 100, isExempt);
    expect(plan.treeKill.sort()).toEqual([201, 203]);
    expect(plan.single).toEqual([200]);
    expect(plan.rootTreeKill).toBe(false);
    expect(plan.pruned).toEqual(expect.arrayContaining([200, 201, 202, 203]));
    expect(plan.pruned).not.toContain(300);
    expect(plan.pruned).not.toContain(301);
    expect(plan.pruned).not.toContain(999);
  });

  it('tree-kills everything when nothing is exempt', () => {
    const plan = _win32KillPlanFromProcTable(TABLE, 100, () => false);
    expect(plan.single).toEqual([]);
    expect(plan.treeKill.sort()).toEqual([200, 201, 203]);
    expect(plan.rootTreeKill).toBe(true);
  });

  it('tree-kills the root when the table predates it, so its late children still die', () => {
    // A cached table taken before the root was spawned has no row for it.
    const plan = _win32KillPlanFromProcTable(TABLE, 4242, isExempt);
    expect(plan).toEqual({ treeKill: [], single: [], pruned: [], rootTreeKill: true });
  });
});
