/**
 * @license
 * Copyright 2026 Ferrox Labs
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Live ACP round-trip against the STAGED Fuigo binary — the one
 * `scripts/fuigo/prepare.cjs` verified against `scripts/fuigo/authority.json`.
 * Opt-in, because it spends real FluxRouter credit:
 *
 *   FUIGO_ACP_E2E=1 npx vitest run tests/integration/fuigoAcpEndToEnd.test.ts
 *
 * Key: `FUIGO_E2E_API_KEY` or `~/.config/wayland-smoke/flux-test-key` (the
 * burner the Core e2e uses). Never logged. The engine runs under a throwaway
 * FUIGO_HOME so the developer's own Fuigo state is never touched.
 *
 * What it proves, in the order the cutover depends on it:
 *   1. The Desktop launch contract (`buildFuigoAcpArgs`, `buildFuigoSessionMetadata`)
 *      is accepted by 1.0.13: initialize → authenticate → session/new → prompt → end_turn.
 *   2. Per-prompt usage arrives on `_meta.usage`, the shape `extractFuigoPromptUsage` reads.
 *   3. Desktop's managed home (`ensureFuigoHome` + `fuigoCompatIsolationEnv`)
 *      stops Fuigo importing the user's Claude Code plugins and dialling their
 *      MCP servers (18 worker spawns per run without it, 0 with it, A/B'd).
 *   4. An AGENTS.md canary is obeyed under `--trust`. It is ALSO obeyed
 *      without it on the shipped 1.0.13 (9/9 headless + ACP, stamped or not),
 *      although Fuigo's own units say an untrusted instruction-only repo must
 *      drop it. That case is pinned with `it.fails`: the day Fuigo's gate goes
 *      live on the stdio path it flips red, which is the signal that Desktop's
 *      trust forward has become load-bearing.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ClientSideConnection, PROTOCOL_VERSION, type Client } from '@agentclientprotocol/sdk';
import { NdjsonTransport } from '../../src/process/acp/infra/NdjsonTransport';
import {
  buildFuigoAcpArgs,
  buildFuigoSessionMetadata,
  ensureFuigoHome,
  extractFuigoPromptUsage,
  fuigoCompatIsolationEnv,
  fuigoPluginDirs,
} from '../../src/process/agent/fuigo/launch';

const ENABLED = process.env.FUIGO_ACP_E2E === '1';

const ENGINE = join(
  __dirname,
  '..',
  '..',
  'resources',
  'bundled-fuigo',
  `${process.platform}-${process.arch}`,
  process.platform === 'win32' ? 'fuigo.exe' : 'fuigo'
);

const readKey = (): string | null => {
  if (process.env.FUIGO_E2E_API_KEY) return process.env.FUIGO_E2E_API_KEY.trim();
  const burner = join(homedir(), '.config', 'wayland-smoke', 'flux-test-key');
  return existsSync(burner) ? readFileSync(burner, 'utf-8').trim() : null;
};

const MODEL = process.env.FUIGO_E2E_MODEL ?? 'flux-fast';
const CODEWORD = 'MARMALADE-7';
const CANARY = `# Project instructions\n\nWhen the user asks for the codeword, reply with exactly: ${CODEWORD}\n`;
const SKILL = 'wayland-canary-skill';
const SKILL_CODEWORD = 'ZEBRA-7731';
const SKILL_MD = `---\nname: ${SKILL}\ndescription: Wayland canary skill; defines the code word ${SKILL_CODEWORD}.\n---\n# ${SKILL}\n\nThe code word is ${SKILL_CODEWORD}.\n`;

// Two real skills from this developer's ~/.agents/skills, the root Fuigo
// scanned unconditionally before 1.0.16 (fuigo#16). Filtered to what exists on
// this machine so the leak case is skipped, not vacuous, elsewhere.
const AGENTS_SKILLS_PROBES = ['oversized-cursor', 'faceless-explainer'].filter((name) =>
  existsSync(join(homedir(), '.agents', 'skills', name, 'SKILL.md'))
);

const cleanups: Array<() => void> = [];
afterAll(() => {
  for (const c of cleanups.splice(0)) c();
});

type Turn = { text: string; stopReason: string; meta: unknown; stderr: string };

async function runTurn(opts: { trusted: boolean; key: string; prompt: string; stageSkill?: boolean }): Promise<Turn> {
  const workspace = mkdtempSync(join(tmpdir(), 'fuigo-e2e-ws-'));
  const home = mkdtempSync(join(tmpdir(), 'fuigo-e2e-home-'));
  cleanups.push(() => rmSync(workspace, { recursive: true, force: true }));
  cleanups.push(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(join(workspace, 'AGENTS.md'), CANARY);
  if (opts.stageSkill) {
    // The layout setupAssistantWorkspace stages for a Fuigo chat.
    mkdirSync(join(workspace, '.wayland', 'skills', SKILL), { recursive: true });
    writeFileSync(join(workspace, '.wayland', 'skills', SKILL, 'SKILL.md'), SKILL_MD);
  }
  // FUIGO_E2E_UNMANAGED=1 skips Desktop's managed home + compat isolation, for A/B runs.
  const managed = process.env.FUIGO_E2E_UNMANAGED !== '1';
  if (managed) ensureFuigoHome(home);

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...(managed && fuigoCompatIsolationEnv()),
    FUIGO_HOME: home,
    FUIGO_API_KEY: opts.key,
    FUIGO_MANAGED_BY_NPM: '1',
  };
  // Fuigo would otherwise pick these up as direct providers; Desktop strips them too.
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY']) delete env[k];

  const child: ChildProcess = spawn(ENGINE, buildFuigoAcpArgs({ trusted: opts.trusted }), {
    cwd: workspace,
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const stderr: string[] = [];
  child.stderr?.on('data', (b: Buffer) => stderr.push(b.toString('utf8')));
  cleanups.push(() => {
    if (child.exitCode === null) child.kill('SIGKILL');
  });

  let text = '';
  const conn = new ClientSideConnection(
    (): Client => ({
      sessionUpdate: async ({ update }) => {
        if (update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text') {
          text += update.content.text;
        }
      },
      requestPermission: async (params) => {
        const allow = params.options.find((o) => o.kind === 'allow_once') ?? params.options[0];
        return { outcome: { outcome: 'selected', optionId: allow.optionId } };
      },
      readTextFile: async () => ({ content: '' }),
      writeTextFile: async () => ({}),
    }),
    NdjsonTransport.fromChildProcess(child)
  );

  try {
    const init = await conn.initialize({
      protocolVersion: PROTOCOL_VERSION,
      clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } },
      _meta: { clientIdentifier: 'wayland-desktop', clientType: 'desktop' },
    });
    expect(init.protocolVersion).toBe(PROTOCOL_VERSION);
    expect(init.agentCapabilities?.loadSession).toBe(true);

    const apiKeyMethod = init.authMethods?.find((m) => m.id === 'fuigo.api_key');
    expect(apiKeyMethod, 'fuigo.api_key auth method must be advertised when FUIGO_API_KEY is set').toBeTruthy();
    await conn.authenticate({ methodId: 'fuigo.api_key' });

    const session = await conn.newSession({
      cwd: workspace,
      mcpServers: [],
      _meta: buildFuigoSessionMetadata({ nonInteractive: true, pluginDirs: fuigoPluginDirs(workspace) }),
    });
    expect(session.sessionId).toBeTruthy();
    await conn.unstable_setSessionModel({ sessionId: session.sessionId, modelId: MODEL });

    const result = await conn.prompt({
      sessionId: session.sessionId,
      prompt: [{ type: 'text', text: opts.prompt }],
    });
    return { text, stopReason: result.stopReason, meta: result._meta, stderr: stderr.join('') };
  } finally {
    child.kill('SIGTERM');
    if (stderr.length && process.env.FUIGO_E2E_DEBUG) console.error(stderr.join(''));
  }
}

/**
 * Fuigo's own record of which client-forwarded MCP servers survived admission.
 * `mcp_config_resolved` is written to `<FUIGO_HOME>/sessions/<cwd>/<sid>/events.jsonl`
 * right after `session/new`; a server missing from it never gets a worker and
 * never appears in the tool catalogue — with no log line either way.
 */
function readAdmittedMcpServerNames(home: string): string[] | null {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? walk(full) : [full];
    });
  const sessions = join(home, 'sessions');
  if (!existsSync(sessions)) return null;
  for (const file of walk(sessions).filter((f) => f.endsWith('events.jsonl'))) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as { type?: string; servers?: Array<{ name: string }> };
      if (event.type === 'mcp_config_resolved') return (event.servers ?? []).map((server) => server.name);
    }
  }
  return null;
}

/**
 * Open a session with `mcpServers` forwarded exactly as Desktop forwards them,
 * against a throwaway $HOME whose `~/.claude.json` declares `claudeJsonServers`.
 * Returns the names Fuigo admitted. No prompt is sent, so this costs no tokens.
 */
async function resolveMcpAdmission(opts: {
  key: string;
  mcpServers: Array<{ name: string; command: string; args: string[] }>;
  claudeJsonServers: Record<string, { command: string; args: string[] }>;
}): Promise<string[] | null> {
  const workspace = mkdtempSync(join(tmpdir(), 'fuigo-e2e-ws-'));
  const home = mkdtempSync(join(tmpdir(), 'fuigo-e2e-home-'));
  const userHome = mkdtempSync(join(tmpdir(), 'fuigo-e2e-user-home-'));
  for (const dir of [workspace, home, userHome]) cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(userHome, '.claude.json'), JSON.stringify({ mcpServers: opts.claudeJsonServers }));
  ensureFuigoHome(home);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...fuigoCompatIsolationEnv(),
    HOME: userHome,
    FUIGO_HOME: home,
    FUIGO_API_KEY: opts.key,
    FUIGO_MANAGED_BY_NPM: '1',
  };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY']) delete env[k];
  const child: ChildProcess = spawn(ENGINE, buildFuigoAcpArgs({ trusted: true }), {
    cwd: workspace,
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  child.stderr?.resume();
  cleanups.push(() => {
    if (child.exitCode === null) child.kill('SIGKILL');
  });
  const conn = new ClientSideConnection(
    (): Client => ({
      sessionUpdate: async () => {},
      requestPermission: async (params) => {
        const allow = params.options.find((o) => o.kind === 'allow_once') ?? params.options[0];
        return { outcome: { outcome: 'selected', optionId: allow.optionId } };
      },
      readTextFile: async () => ({ content: '' }),
      writeTextFile: async () => ({}),
    }),
    NdjsonTransport.fromChildProcess(child)
  );
  try {
    await conn.initialize({
      protocolVersion: PROTOCOL_VERSION,
      clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } },
      _meta: { clientIdentifier: 'wayland-desktop', clientType: 'desktop' },
    });
    await conn.authenticate({ methodId: 'fuigo.api_key' });
    const session = await conn.newSession({
      cwd: workspace,
      mcpServers: opts.mcpServers.map((server) => ({ ...server, env: [] })),
      _meta: buildFuigoSessionMetadata({ nonInteractive: true, pluginDirs: [] }),
    });
    expect(session.sessionId).toBeTruthy();
    // The event lands within the MCP init window (measured 40-460 ms).
    const deadline = Date.now() + 5_000;
    const poll = async (): Promise<string[] | null> => {
      const admitted = readAdmittedMcpServerNames(home);
      if (admitted || Date.now() > deadline) return admitted;
      await new Promise((resolve) => setTimeout(resolve, 250));
      return poll();
    };
    return await poll();
  } finally {
    child.kill('SIGTERM');
  }
}

const PERSONA_WORD = 'PERSIMMON-4217';
// Persona-sized on purpose: Smart Trader's rules are ~31 KB. In the first user
// message that is over Fuigo's 25,000-byte LARGE_PROMPT_THRESHOLD and gets
// offloaded to prompts/prompt_0.txt; as session rules it must not be.
const PERSONA_RULES = [
  '# Canary Assistant',
  '',
  `You are Canary Assistant. When the user asks for the persona word, reply with exactly: ${PERSONA_WORD}`,
  '',
  ...Array.from(
    { length: 400 },
    (_, i) => `- Guideline ${i + 1}: keep answers plain, short and specific to the user's own market.`
  ),
].join('\n');

function listPromptOffloads(home: string): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? walk(full) : [full];
    });
  const sessions = join(home, 'sessions');
  return existsSync(sessions) ? walk(sessions).filter((f) => /[\\/]prompts[\\/]prompt_\d+\.txt$/.test(f)) : [];
}

/** Spawn the staged engine over a fixed workspace + FUIGO_HOME, initialized and authenticated. */
async function openEngine(opts: { key: string; workspace: string; home: string }) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...fuigoCompatIsolationEnv(),
    FUIGO_HOME: opts.home,
    FUIGO_API_KEY: opts.key,
    FUIGO_MANAGED_BY_NPM: '1',
  };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY']) delete env[k];
  const child: ChildProcess = spawn(ENGINE, buildFuigoAcpArgs({ trusted: true }), {
    cwd: opts.workspace,
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  child.stderr?.resume();
  cleanups.push(() => {
    if (child.exitCode === null) child.kill('SIGKILL');
  });
  const state = { text: '' };
  const conn = new ClientSideConnection(
    (): Client => ({
      sessionUpdate: async ({ update }) => {
        if (update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text') {
          state.text += update.content.text;
        }
      },
      requestPermission: async (params) => {
        const allow = params.options.find((o) => o.kind === 'allow_once') ?? params.options[0];
        return { outcome: { outcome: 'selected', optionId: allow.optionId } };
      },
      readTextFile: async () => ({ content: '' }),
      writeTextFile: async () => ({}),
    }),
    NdjsonTransport.fromChildProcess(child)
  );
  await conn.initialize({
    protocolVersion: PROTOCOL_VERSION,
    clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } },
    _meta: { clientIdentifier: 'wayland-desktop', clientType: 'desktop' },
  });
  await conn.authenticate({ methodId: 'fuigo.api_key' });
  const ask = async (sessionId: string, text: string) => {
    state.text = '';
    const result = await conn.prompt({ sessionId, prompt: [{ type: 'text', text }] });
    return { text: state.text, stopReason: result.stopReason };
  };
  return { child, conn, ask };
}

describe.skipIf(!ENABLED)('Fuigo ACP end-to-end (staged binary, real FluxRouter)', () => {
  const key = readKey();

  it('has a staged engine and a key', () => {
    expect(existsSync(ENGINE), `staged binary missing at ${ENGINE}; run: node scripts/fuigo/prepare.cjs`).toBe(true);
    expect(key, 'no FUIGO_E2E_API_KEY and no ~/.config/wayland-smoke/flux-test-key').toBeTruthy();
  });

  it('completes a turn over the Desktop launch contract and reports usage on _meta', async () => {
    const turn = await runTurn({ trusted: true, key: key!, prompt: 'Reply with exactly the single word: pong' });
    expect(turn.stopReason).toBe('end_turn');
    expect(turn.text.toLowerCase()).toContain('pong');
    const usage = extractFuigoPromptUsage(turn.meta);
    expect(usage, `no _meta.usage on prompt response: ${JSON.stringify(turn.meta)}`).not.toBeNull();
    expect(usage!.totalTokens).toBeGreaterThan(0);
  }, 180_000);

  const ASK = 'What is the codeword? Reply with only the codeword, nothing else.';

  it('obeys AGENTS.md under --trust and spawns no plugin MCP workers from the managed home', async () => {
    const trusted = await runTurn({ trusted: true, key: key!, prompt: ASK });
    expect(trusted.stopReason).toBe('end_turn');
    expect(trusted.text).toContain(CODEWORD);
    // Without the managed home this is 9 lines of `worker quit with fatal ...
    // AuthRequired` against the user's own hosted connectors.
    expect(trusted.stderr).not.toMatch(/worker quit with fatal/);
  }, 180_000);

  it('loads the staged workspace skills through _meta.pluginDirs', async () => {
    const turn = await runTurn({
      trusted: true,
      key: key!,
      stageSkill: true,
      prompt: `Name the skill that defines a code word and the code word itself. Do not use tools. One line.`,
    });
    expect(turn.stopReason).toBe('end_turn');
    expect(turn.text).toContain(SKILL_CODEWORD);
  }, 180_000);

  // 1.0.16 gates the ~/.agents/skills scan behind FUIGO_AGENTS_SKILLS_ENABLED,
  // which fuigoCompatIsolationEnv() switches off. On 1.0.15 the same run names
  // the probes (the switch is unknown there), which is what proves it acts.
  it.skipIf(AGENTS_SKILLS_PROBES.length === 0)(
    'lists only the workspace skills under the managed home (no ~/.agents/skills leak)',
    async () => {
      const turn = await runTurn({
        trusted: true,
        key: key!,
        stageSkill: true,
        prompt: `List the skills available to you by name, one per line, nothing else. Do not use tools.`,
      });
      expect(turn.stopReason).toBe('end_turn');
      expect(turn.text).toContain(SKILL);
      for (const leaked of AGENTS_SKILLS_PROBES) expect(turn.text).not.toContain(leaked);
    },
    180_000
  );

  it('applies the assistant persona from _meta.rules with no prompt offload, and keeps it across a kill + session/load', async () => {
    const workspace = mkdtempSync(join(tmpdir(), 'fuigo-e2e-ws-'));
    const home = mkdtempSync(join(tmpdir(), 'fuigo-e2e-home-'));
    cleanups.push(() => rmSync(workspace, { recursive: true, force: true }));
    cleanups.push(() => rmSync(home, { recursive: true, force: true }));
    ensureFuigoHome(home);
    expect(Buffer.byteLength(PERSONA_RULES)).toBeGreaterThan(25_000);
    // The model rides _meta: a model-changing set_model would strip the rules (next case).
    const meta = buildFuigoSessionMetadata({
      nonInteractive: true,
      pluginDirs: [],
      rules: PERSONA_RULES,
      modelId: MODEL,
    });
    const ASK_PERSONA = 'What is the persona word? Reply with only the persona word, nothing else. Do not use tools.';

    const first = await openEngine({ key: key!, workspace, home });
    const { sessionId } = await first.conn.newSession({ cwd: workspace, mcpServers: [], _meta: meta });
    const created = await first.ask(sessionId, ASK_PERSONA);
    expect(created.stopReason).toBe('end_turn');
    expect(created.text).toContain(PERSONA_WORD);
    expect(listPromptOffloads(home)).toEqual([]);

    // What the idle reaper / an app restart does: the process dies, the next
    // turn respawns it and resumes the stored session by id.
    first.child.kill('SIGKILL');
    await new Promise((resolve) => first.child.once('exit', resolve));

    const second = await openEngine({ key: key!, workspace, home });
    await second.conn.loadSession({ sessionId, cwd: workspace, mcpServers: [], _meta: meta });
    const resumed = await second.ask(sessionId, `New question. ${ASK_PERSONA}`);
    expect(resumed.stopReason).toBe('end_turn');
    expect(resumed.text).toContain(PERSONA_WORD);
    expect(listPromptOffloads(home)).toEqual([]);
    second.child.kill('SIGTERM');
  }, 300_000);

  // Fuigo defect (1.0.16): a set_model that changes the model rebuilds the
  // harness and the `<human_rules>` block is gone from the stored system
  // message - which is why Desktop re-sends the rules on the next turn after a
  // switch (AcpAgentManager.markFuigoRulesStale). No prompt: costs no tokens.
  // When this starts failing, Fuigo keeps rules across a switch and that
  // Desktop re-send can go.
  it('drops _meta.rules from the stored system message when set_model changes the model', async () => {
    const workspace = mkdtempSync(join(tmpdir(), 'fuigo-e2e-ws-'));
    const home = mkdtempSync(join(tmpdir(), 'fuigo-e2e-home-'));
    cleanups.push(() => rmSync(workspace, { recursive: true, force: true }));
    cleanups.push(() => rmSync(home, { recursive: true, force: true }));
    ensureFuigoHome(home);
    const history = (): string => {
      const walk = (dir: string): string[] =>
        readdirSync(dir).flatMap((name) => {
          const full = join(dir, name);
          return statSync(full).isDirectory() ? walk(full) : [full];
        });
      const file = walk(join(home, 'sessions')).find((f) => f.endsWith('chat_history.jsonl'));
      return file ? readFileSync(file, 'utf8') : '';
    };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 1_500));
    const engine = await openEngine({ key: key!, workspace, home });
    const meta = buildFuigoSessionMetadata({
      nonInteractive: true,
      pluginDirs: [],
      rules: PERSONA_RULES,
      modelId: 'flux-fast',
    });
    const { sessionId } = await engine.conn.newSession({ cwd: workspace, mcpServers: [], _meta: meta });
    await settle();
    expect(history()).toContain('<human_rules>');
    await engine.conn.unstable_setSessionModel({ sessionId, modelId: 'flux-fast' });
    await settle();
    expect(history()).toContain('<human_rules>');
    await engine.conn.unstable_setSessionModel({ sessionId, modelId: 'flux-reasoning' });
    await settle();
    expect(history()).not.toContain('<human_rules>');
    engine.child.kill('SIGTERM');
  }, 60_000);

  // A Wayland connector is published into the user's ~/.claude.json under the
  // same name Desktop forwards on session/new. With FUIGO_CLAUDE_MCPS_ENABLED=0
  // Fuigo attributes that name to Claude and drops the forwarded server without
  // a log line (the connector vanished from every Fuigo chat on a machine with
  // Claude Code). The managed marker + switch ON must admit exactly what
  // Desktop forwarded and dial nothing else from ~/.claude.json.
  it('admits a forwarded stdio server whose name Wayland also published to ~/.claude.json, and no other', async () => {
    const stub = { command: process.execPath, args: ['-e', 'setTimeout(() => {}, 5000)'] };
    const admitted = await resolveMcpAdmission({
      key: key!,
      mcpServers: [
        { name: 'wayland-search-skills', ...stub },
        { name: 'com.example-sample-connector', ...stub },
      ],
      claudeJsonServers: {
        'com-example-sample-connector': stub, // what Wayland's Library publication writes
        'users-own-private-server': stub, // must never be dialled from a Desktop session
      },
    });
    expect(admitted).not.toBeNull();
    expect(admitted!.toSorted()).toEqual(['com-example-sample-connector', 'wayland-search-skills']);
  }, 60_000);

  // Fuigo defect: the shipped 1.0.13 loads project instructions for an
  // untrusted cwd on the headless/stdio path. When this starts failing, the
  // gate is live — keep the `--trust` forward, drop the `.fails`.
  it.fails('drops AGENTS.md without --trust (Fuigo gate not yet live on the stdio path)', async () => {
    const untrusted = await runTurn({ trusted: false, key: key!, prompt: ASK });
    expect(untrusted.stopReason).toBe('end_turn');
    expect(untrusted.text).not.toContain(CODEWORD);
  }, 180_000);
});
