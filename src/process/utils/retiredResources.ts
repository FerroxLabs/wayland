/**
 * @license
 * Copyright 2026 Ferrox Labs
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import type { IMcpServer } from '@/common/config/storage';

/**
 * Preset assistants that no longer ship. Their stored record is already pruned
 * by the `builtin-` stale-record sweep in initStorage; this removes the rule and
 * skill files the app itself copied for them (`builtin-<id>.<locale>.md`,
 * `builtin-<id>-skills.<locale>.md`). Those copies are overwritten on every boot,
 * so they are app-owned by definition and never hold user edits.
 */
export const RETIRED_PRESET_IDS: readonly string[] = ['smart-trader'];

/**
 * App-owned runtime copies under `<userData>/mcp-runtimes/` for connectors that
 * no longer ship. Only these exact directory names are touched.
 */
export const RETIRED_MCP_RUNTIME_DIRS: readonly string[] = ['tvcontrol'];

/**
 * Remove files the app copied into the user's data folder for resources it no
 * longer ships. Best-effort and idempotent: a failure is returned, never thrown,
 * so a boot is never blocked. It deletes nothing it cannot prove is app-owned:
 * exact retired file-name patterns in the assistants dir, and exact retired
 * directory names (real directories only, never a symlink) under mcp-runtimes.
 * User conversations, user skills and user-created assistants are never read.
 */
export async function removeRetiredAppCopies(opts: {
  assistantsDir: string;
  userDataDir?: string;
}): Promise<{ removed: string[]; failed: string[] }> {
  const removed: string[] = [];
  const failed: string[] = [];

  try {
    const names = await fs.readdir(opts.assistantsDir).catch((): string[] => []);
    for (const id of RETIRED_PRESET_IDS) {
      const pattern = new RegExp(`^builtin-${id}(-skills)?\\.[A-Za-z-]+\\.md$`);
      for (const name of names.filter((n) => pattern.test(n))) {
        const target = path.join(opts.assistantsDir, name);
        try {
          await fs.rm(target, { force: true });
          removed.push(target);
        } catch {
          failed.push(target);
        }
      }
    }
  } catch {
    // best-effort
  }

  if (opts.userDataDir) {
    for (const dir of RETIRED_MCP_RUNTIME_DIRS) {
      const target = path.join(opts.userDataDir, 'mcp-runtimes', dir);
      try {
        const stat = await fs.lstat(target);
        if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
        await fs.rm(target, { recursive: true, force: true });
        removed.push(target);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') failed.push(target);
      }
    }
  }
  return { removed, failed };
}

// ---------------------------------------------------------------------------
// Stored MCP entry for a connector that no longer ships
// ---------------------------------------------------------------------------

const RETIRED_CONNECTOR_ENTRY_ID = 'com.ferroxlabs/tvcontrol';
const RETIRED_CONNECTOR_PACKAGE = '@ferroxlabs/tvcontrol@';
const RETIRED_CONNECTOR_VERSIONS = new Set(['2.4.6', '2.4.7', '2.4.8', '2.4.9', '2.5.0', '2.5.1']);

/**
 * True only for the exact declaration the Library install wrote: the catalog
 * entry id plus one of the known npx / bun launch forms at a known version.
 * A user-customised entry (other args, other command, other id) is NOT matched.
 */
export function isManagedRetiredConnectorEntry(server: Pick<IMcpServer, 'libraryEntryId' | 'transport'>): boolean {
  if (server.libraryEntryId !== RETIRED_CONNECTOR_ENTRY_ID) return false;
  const t = server.transport;
  if (t.type !== 'stdio') return false;
  const args = t.args ?? [];
  const npx = t.command === 'npx' && (args.length === 1 || (args.length === 2 && args[0] === '-y'));
  const bun =
    (t.command === 'bun' || t.command === 'bun.exe') && args.length === 3 && args[0] === 'x' && args[1] === '--bun';
  const last = args.at(-1) ?? '';
  return (
    (npx || bun) &&
    last.startsWith(RETIRED_CONNECTOR_PACKAGE) &&
    RETIRED_CONNECTOR_VERSIONS.has(last.slice(RETIRED_CONNECTOR_PACKAGE.length))
  );
}

/**
 * Drop the stored, unmodified declaration of the retired connector. Copies the
 * app published into other agents' own config files are NOT touched here.
 */
export async function removeRetiredMcpEntries(io: {
  get: () => Promise<IMcpServer[] | undefined>;
  set: (servers: IMcpServer[]) => Promise<unknown>;
}): Promise<number> {
  const servers = (await io.get()) ?? [];
  const kept = servers.filter((s) => !isManagedRetiredConnectorEntry(s));
  if (kept.length === servers.length) return 0;
  await io.set(kept);
  return servers.length - kept.length;
}
