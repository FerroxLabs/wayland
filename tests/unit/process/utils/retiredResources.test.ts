import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { IMcpServer } from '@/common/config/storage';
import { pruneDirectoryToMatch } from '@process/utils/utils';
import {
  isManagedRetiredConnectorEntry,
  removeRetiredAppCopies,
  removeRetiredMcpEntries,
} from '@process/utils/retiredResources';

const roots: string[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await fs.rm(r, { recursive: true, force: true });
});
async function setup() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'retired-'));
  roots.push(root);
  const assistantsDir = path.join(root, 'assistants');
  const userDataDir = path.join(root, 'userData');
  await fs.mkdir(assistantsDir, { recursive: true });
  await fs.mkdir(path.join(userDataDir, 'mcp-runtimes', 'tvcontrol', 'abc'), { recursive: true });
  await fs.mkdir(path.join(userDataDir, 'mcp-runtimes', 'other'), { recursive: true });
  return { root, assistantsDir, userDataDir };
}

describe('removeRetiredAppCopies', () => {
  it('removes only the retired app-owned copies and leaves everything else', async () => {
    const { assistantsDir, userDataDir } = await setup();
    const keep = [
      'builtin-cowork.en-US.md',
      'custom-smart-trader.en-US.md',
      'builtin-smart-trader-notes.md',
      'mine.md',
    ];
    const drop = ['builtin-smart-trader.en-US.md', 'builtin-smart-trader-skills.en-US.md'];
    for (const f of [...keep, ...drop]) await fs.writeFile(path.join(assistantsDir, f), 'x');

    const result = await removeRetiredAppCopies({ assistantsDir, userDataDir });

    expect((await fs.readdir(assistantsDir)).sort()).toEqual([...keep].sort());
    await expect(fs.stat(path.join(userDataDir, 'mcp-runtimes', 'tvcontrol'))).rejects.toThrow();
    await fs.stat(path.join(userDataDir, 'mcp-runtimes', 'other'));
    expect(result.removed).toHaveLength(3);
    expect(result.failed).toEqual([]);
  });

  it('is idempotent, tolerates missing folders, and never follows a symlink', async () => {
    const { root, assistantsDir, userDataDir } = await setup();
    await removeRetiredAppCopies({ assistantsDir, userDataDir });
    expect(await removeRetiredAppCopies({ assistantsDir, userDataDir })).toEqual({ removed: [], failed: [] });
    expect(await removeRetiredAppCopies({ assistantsDir: path.join(root, 'nope') })).toEqual({
      removed: [],
      failed: [],
    });

    const precious = path.join(root, 'precious');
    await fs.mkdir(precious);
    await fs.symlink(precious, path.join(userDataDir, 'mcp-runtimes', 'tvcontrol'));
    await removeRetiredAppCopies({ assistantsDir, userDataDir });
    await fs.stat(precious);
  });
});

describe('built-in skill copies', () => {
  it('a skill dropped from the shipped set is pruned from the app-managed copy dir, user skills untouched', async () => {
    const { root } = await setup();
    const shipped = path.join(root, 'shipped');
    const copy = path.join(root, 'builtin-skills');
    const userSkills = path.join(root, 'skills');
    for (const d of [
      path.join(shipped, 'kept'),
      path.join(copy, 'kept'),
      path.join(copy, 'removed-skill'),
      path.join(userSkills, 'removed-skill'),
    ])
      await fs.mkdir(d, { recursive: true });
    await pruneDirectoryToMatch(shipped, copy);
    expect(await fs.readdir(copy)).toEqual(['kept']);
    expect(await fs.readdir(userSkills)).toEqual(['removed-skill']);
  });
});

describe('stored connector entry', () => {
  const entry = (over: Record<string, unknown>) =>
    ({
      id: 'x',
      name: 'x',
      libraryEntryId: 'com.ferroxlabs/tvcontrol',
      transport: { type: 'stdio', command: 'npx', args: ['-y', '@ferroxlabs/tvcontrol@2.5.1'] },
      ...over,
    }) as unknown as IMcpServer;

  it('matches only the managed declaration forms', () => {
    expect(isManagedRetiredConnectorEntry(entry({}))).toBe(true);
    expect(
      isManagedRetiredConnectorEntry(
        entry({ transport: { type: 'stdio', command: 'bun', args: ['x', '--bun', '@ferroxlabs/tvcontrol@2.4.7'] } })
      )
    ).toBe(true);
    expect(isManagedRetiredConnectorEntry(entry({ libraryEntryId: 'com.example/other' }))).toBe(false);
    expect(
      isManagedRetiredConnectorEntry(
        entry({ transport: { type: 'stdio', command: 'npx', args: ['-y', '@ferroxlabs/tvcontrol@9.9.9'] } })
      )
    ).toBe(false);
    expect(
      isManagedRetiredConnectorEntry(
        entry({ transport: { type: 'stdio', command: 'node', args: ['/mine/server.js'] } })
      )
    ).toBe(false);
  });

  it('removes only managed entries, writes once, and is idempotent', async () => {
    const custom = entry({ id: 'c', transport: { type: 'stdio', command: 'node', args: ['/mine.js'] } });
    const other = entry({ id: 'o', libraryEntryId: 'com.example/other' });
    let stored = [entry({}), custom, other];
    const writes: number[] = [];
    const io = {
      get: async () => stored,
      set: async (v: IMcpServer[]) => {
        stored = v;
        writes.push(v.length);
      },
    };
    expect(await removeRetiredMcpEntries(io)).toBe(1);
    expect(stored.map((s) => s.id)).toEqual(['c', 'o']);
    expect(await removeRetiredMcpEntries(io)).toBe(0);
    expect(writes).toEqual([2]);
  });

  it('propagates a failing write so the caller can log it and carry on', async () => {
    await expect(
      removeRetiredMcpEntries({ get: async () => [entry({})], set: async () => Promise.reject(new Error('disk')) })
    ).rejects.toThrow('disk');
  });
});
