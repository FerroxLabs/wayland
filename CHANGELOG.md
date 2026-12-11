# Changelog

All notable changes to the Wayland Electron app are documented in this file. Format follows [Keep a Changelog](https://keepachangelog.com/). Versions track the `v0.1.x-wayland-*` tag series on FerroxLabs/wayland.

## [Unreleased]

## [0.13.3] - 2026-12-11

### Removed

- **The bundled chart connector, and the Smart Trader assistant, skills and morning report routine that depended on it.** Updating removes the connector entry and the files Wayland installed for it. Your conversations are kept. If you edited the connector entry or the routine, your version stays until you remove it, and a copy you published to another tool stays in that tool's settings.

### Changed

- **Skill packs installed through the Concierge** are switched on for the assistant you are using.

## [0.13.2] - 2026-09-19

Fresh installs, fixed. A brand-new install can hold a chat, the built-in connectors start on Windows, skills you build reach the next turn, and one agent refusing a connector no longer takes it away from the rest.

### Fixed

- **A brand-new install can hold a chat.** The npm package never shipped the managed OfficeCLI shims, so on a machine that had never run Wayland before, every chat failed at the first tool call. Broken since 0.12.13. (#1316)
- **Windows: the built-in connectors start again.** The bundled Bun could not read its own files, so every built-in MCP server failed to launch on Windows. The bundled Bun moves to 1.4.2. (#1393, #1154)
- **Skills you build reach the next chat turn.** A skill built in a chat was written where the engine never looks, and without the header the engine needs to load it, so it silently did nothing. Skills stranded in the old location are moved across on first launch. (#1190)
- **One agent refusing a connector no longer revokes it from all of them.** Adding an MCP connector failed outright if any single agent rejected it, removing it everywhere. The connector now stays on for the agents that took it, and the card names the ones that did not. (#1196)
- **Reporting a problem no longer publishes your conversation titles.** A bug report could carry up to eight conversation and workspace names into a public issue. It now reports counts and shapes only. (#1366)

### Added

- **Thinking effort on Ollama models.** Models that report thinking support offer the effort setting; the ones that do not are left alone, because sending it to them breaks the chat. (#1135)

### Security

- **adm-zip 0.6.1.** Clears a high-severity advisory (GHSA-7q85-xj36-vmfc) on archive extraction.

## [0.13.1] - 2026-09-17

The first week on Fuigo, fixed. Mac updates install again, the first turn of a chat behaves, and the engine moves to Fuigo 1.0.19.

### Fixed

- **Mac in-app updates install again.** Since v0.11.14 the app quit before Squirrel.Mac had taken the downloaded update, so every "Install and restart" and every quit-to-install ended with the old version still running. Install and Cmd+Q now wait for Squirrel to hold the update (bounded, with a visible failure), and a self-updated OfficeCLI that had broken the app's code seal is restored at startup; an update is refused with a clear message while the bundle is damaged. (#1382, #1383)
- **No false "failed" banner mid-run, and the persona reaches the engine.** A Smart Trader chat could read "failed · The run stopped before it finished" while the run was still going, and the assistant persona and rules were sent as a giant first message the engine then offloaded to a file. The persona now travels on the session itself, and the banner only appears when the turn really ended. (#1384)
- **Skills read through a symlinked Wayland home.** On a Mac where `~/.wayland` is a symlink, staged skills were refused as "outside permitted directories". Paths are canonicalised on both sides; a symlink planted inside a workspace that points outside it is now refused too. (#1384)
- **New Fuigo chats start on Flux Reasoning.** New chats fell back to the engine's own default (Flux Auto), and a chat that carried a model did not always run it. A cached Flux Auto default is cleared once. (#1389)
- **Long tool calls no longer time out the turn.** A tool call running past five minutes with nothing streamed (a bundled connector scanning 56 symbols) was cancelled as a prompt timeout. An in-flight tool call now counts as progress; a real hang says "Stopped: … ran longer than N minutes". (#1391)
- **A bundled report no longer stalls on panels that never render.** The collector re-read the same unreadable symbols every pass; they are now recorded, skipped and retried once, and the report names them. (#1388)
- **A bundled connector in the Library shows "Connecting…" and then stays On.** A probe that finished during the publication revoked it, so the card silently flipped back to Off. (#1385)
- **Retry and Continue work in Fuigo chats.** Both buttons only listened on the engine that was removed in 0.13.0. (#1386)
- **Provider API keys are no longer stored in plain text on chat rows.** Chats migrated from Wayland Core kept the Flux Router key in the local database's conversations table; migration v60 removes it and it is never written again. Keys were never sent anywhere by this. (#1390)
- **Windows: the app opens after an elevated run and with TEMP on a missing drive.** A file written while Wayland ran as administrator locked a normal launch out; both failures now start the app and explain the repair. Re-importing an already-installed skill pack shows an error instead of hanging. (#1381)
- **Windows: the app opens promptly.** Start-up fired one PowerShell probe per agent CLI, around twenty at once; on a busy machine that starved the window and the probes outlived quit. It is one batched probe now. (#1397)
- **Engines started just by opening a chat are reaped.** Opening an old chat without sending started an engine and its MCP servers that were never stopped; the idle reaper now covers them and stops the whole process tree. (#1392)

### Added

- **Local and more BYOK providers in Fuigo chats.** Ollama and LM Studio, OpenRouter, Gemini, Azure and other OpenAI-compatible keys appear under "Your API keys" in the picker; on a machine with no Flux key the first of them becomes the default. (#1387)

### Changed

- **Fuigo 1.0.19 is the bundled engine.** Every engine error now carries a typed reason, which Wayland shows as words; a run that hits its budget still ends with "Stopped by the run budget". Provider retries appear as thinking text during the turn. (#1395)

## [0.13.0] - 2026-09-13

One engine. Wayland Core and Wayland Nano are gone; Fuigo is the only engine bundled, and every chat, routine and scheduled job runs on it.

### Changed

- **Fuigo 1.0.16 is the only bundled engine.** Wayland Core and Wayland Nano are removed, along with the Core settings pane and the in-app engine updater. The engine ships per platform from npm, pinned by hash and verified before it starts. (#1367, #1372)
- **Existing chats migrate on first launch.** Conversations, routines and scheduled jobs carry over and answer from Fuigo. Core chats whose transcript lived only in the engine journal open empty; those transcripts are not recoverable. (#1367)
- **Fuigo chats run on FluxRouter or on your own keys.** Any connected Anthropic, OpenAI or OpenAI-compatible provider appears in the picker under "Your API keys" above the engine catalog. Keys never touch the engine config; each provider is handed to the engine as an environment variable at spawn. (#1373)
- **Unattended routines are bounded by an engine run budget.** Routines and team runs stop after 200 model calls or 60 minutes and end the turn with a "Stopped by the run budget" message instead of an internal error. Interactive chats are not capped. (#1373)
- **No kernel sandbox is applied to the engine.** Fuigo's workspace sandbox was measured and deliberately not wired: on macOS it blocks writes to the home directory and the npx cache, which breaks every npx-launched connector. Windows has no engine sandbox at all. (#1373)
- **The engine runs inside a Wayland-owned home** with plugin discovery off, so it never dials MCP servers configured for other tools on the machine. Folder trust, unattended mode and per-prompt cost travel over ACP. (#1367)
- **Skills load natively.** Workspace skills reach the engine directly, and the engine no longer scans the personal `~/.agents/skills` library into every session. (#1371, #1372)
- **GPT Image 2.5 is the default image model.** The image ids the picker used to offer returned 403 from the router; they are remapped at boot so an old selection keeps working. (#1367)
- **Bundled connector 2.5.1.** Windows npm-shim spawning and NT-prefixed scratch paths repaired; a report workflow restored. (#1345, #1346)

### Added

- **Permission modes in plain language** for Fuigo chats: ask first, accept edits, plan, full auto, with a guarded default for unattended routines. (#1367)
- **Sub-agent cards** show what a delegated agent is doing inside the turn, and **AskUserQuestion** renders as a card you answer in place. (#1367)
- **Settings → Agents engine card** with the engine version, verified state and home directory. (#1367)
- **Connector tool names are projected onto the engine's charset**, so Playwright, Google Workspace and hosted GitHub register every tool. (#1367)

### Fixed

- **First chat on a fresh profile no longer stalls.** The engine's prompt-offload read is allowed read-only, so a large system prompt no longer blocks the first reply. (#1371)
- **A bundled connector was silently dropped from every Fuigo chat** on a machine with Claude Code installed. Wayland's own connectors share names with entries in `~/.claude.json`, and the engine's Claude-compat filter discarded them without a log line. The filter now sees an already-imported marker, so Wayland's five connectors register and the user's own Claude servers are still never dialled. (#1374)
- **Custom ACP agents keep their launch args, env and model catalog** on first connection. (#1344)
- **CI retries only the Azure signing client crash**, not every build failure, so a compile error still fails on the first attempt. (#1321)

## [0.12.16] - 2026-09-07

### Fixed

- Preserve the first chat message while recovery state loads, without sending it twice.
- Keep newer turn activity when delayed status responses arrive after navigation, so completed turns stay idle and active turns stay busy.
- Bundle a connector at version **2.4.7** and provision it for sandboxed collector scripts, including the temporary directory confirmed by the engine.

## [0.12.2] - 2026-08-19

Two bugs that made a fully configured install look broken, and the engine everyone is already running.

### Fixed

- **"No model configured yet" on a machine with every model configured.** With providers connected and a model already chosen, the home screen could still claim nothing was set up and leave Send greyed out, while the composer showed a different model from the one actually pinned. Picking a model from the list did nothing.
- **The assistant and agent selector works again.** On a preset assistant such as Smart Trader, choosing a different backend or agent silently did nothing at all: no change, no error.

  Both had the same origin. A save that never completed left the app waiting forever with no way to fail, so the error handling written for exactly this case could never run. Saves now give up rather than hang, which also closes the same failure for every other setting that writes to disk.

### Changed

- **Bundled engine moves to wayland-core v0.13.3.**
- **You are told when a search leaves for a third party.** The keyless default web search sends queries to `parallel.ai`. The notice saying so was being written to the log file instead of shown to you, so in practice you never saw it. It now shows up where you are, once.

## [0.12.1] - 2026-08-18

A focused follow-up to 0.12.0. Every change here was found by adversarially auditing the fixes themselves, not just the code they fixed, and several of the most serious were introduced by the very changes meant to close them.

### Security

- **Your passphrase is masked in full, not just its first word.** Passphrases with spaces reached the log file and the support bundle either completely unmasked or, worse, masked only up to the first space, which looks handled while most of the secret ships. Sync passphrases allow spaces by design, so this was the ordinary case rather than an edge one.
- **Secrets are masked in the shapes they actually appear in.** Labelled credentials written in JSON, with prefixes or with suffixes (`SECRET_KEY=`, `GITHUB_TOKEN=`, `API_KEY_PROD=`), plus npm and Hugging Face tokens, are now recognised. The masked output stays valid JSON.
- **Crash reports no longer carry pieces of a credential.** A key split across two reads of an agent's output could leave part of itself in the message shown in chat and stored with the conversation. Agent output is now kept as whole lines and only ever masked as complete text.
- **Doctor reports stop naming things that identify you.** The engine profile name and MCP server names no longer appear in the report you are asked to copy into a support request.
- **Deleted project knowledge is really gone.** In conversations created before this release, knowledge you removed could stay in the system prompt for the life of that conversation, out of reach of every later refresh.
- **Project-private notes stay in the project.** The global memory store could appear as the default save destination, sending a note meant for one project into the store that is injected into every chat in every project.

### Fixes

- **Teammates no longer sit in Processing forever**, and a leader's state reconciles instead of drifting.
- **Per-tool switches are honoured on every backend.** Turning a tool off could be reported as enforced while the connector still handed the model its whole inventory.
- **First-party MCP servers run on a real JavaScript runtime**, so the tools they publish match what the connection test found.
- **A dropped connection is reported as a dropped connection**, not as an agent that exited, and the message no longer suggests resending work that may already have run.
- **An invalid engine config.toml can be repaired from inside the app**, and a repair that cannot be completed safely leaves your file and a named backup rather than guessing.
- **Diagnostics collect the newest logs.** They previously reported whichever files the filesystem happened to list first, which is usually the oldest.

## [0.12.0] - 2026-08-15

Two months of work, 442 commits, and the largest release Wayland has shipped. Major parts of the app were taken apart and rebuilt rather than patched.

### Highlights

- **Wayland Nano — our own agent, built in.** A first-party sandboxed Rust agent that speaks ACP natively over stdio. It draws on every provider on your Models page, and it ships **inside the app**: the runtime is bundled and checksum-pinned, so there is no download and no npm on first run. Every release archive is verified against its published checksums **and** a signed SLSA provenance attestation before it is ever unpacked or executed.
- **Nano fixes that landed with it (v0.1.1).** Hooks now actually run when Nano is driven over ACP, which is how Desktop drives it, so hook configuration that silently did nothing before now takes effect. Checkpoint tools are reachable too; they shipped wired to nothing.
- **The Cockpit shell.** A new way to drive Wayland, offered as an explicit choice instead of being forced on you. Classic is still there; you pick, and you can change your mind.
- **Bundled engine → wayland-core v0.13.0.** Including the MCP tool-name fix: tools from large servers now resolve by their real names instead of being folded into unusable placeholders.
- **Voice, on device.** Dictation works offline on a fresh install with no download, backed by a bundled speech model.
- **Teams.** Run several agents against one shared workspace, each on the backend and model you choose.
- **Agent installation from inside the app.** Detection was never the hard part; installation was. Pinned versions, verified checksums, explicit per-install consent, and uninstall driven by a manifest rather than by guessing at names.
- **A first-class bundled connector** in the MCP catalog.

### Security

- **The release itself is now evidence-backed.** Every packaged build carries a capability seal bound to the exact source commit, and publishing is gated on an independent, attested acceptance receipt produced by protected code from a pinned trust root — not by the build that made the artifact.
- **Supply chain, end to end.** The bundled engine, the Nano runtime, and the authoring runtime are each pinned by exact release tag and verified by archive digest, extracted-binary digest, and publisher attestation before use. Anything missing or malformed fails the build rather than shipping.

### Fixes

We fixed a great deal — far more than is worth listing. The one worth calling out:

- **The app no longer lands in an error screen on launch.** Roughly one start in three could drop into "Something went wrong" and stay there until you reloaded by hand. It hid for weeks because an error boundary swallows the crash, so no test could see it. Root cause was a single default value rebuilding an array on every render until React's update-depth guard tripped. Found, fixed, and verified.

## [0.11.9] - 2026-07-01

### Highlights

- **Bundled engine → wayland-core v0.12.19.** Carries the GHSA-8r7g-7556-hj3j security batch: approval-token binding, project-config posture clamp, a boot-only opt-in gate for wire-driven Force/AutoEdit (`--force` / `WAYLAND_ALLOW_WIRE_FORCE=1`), default-deny project-config hooks, and shared MCP tool-name sanitization across all providers.

### Security

- **Adopt the engine's boot-only wire-Force gate (#495).** The desktop now opts the bundled engine into wire-driven mode changes (`WAYLAND_ALLOW_WIRE_FORCE=1`) so Autopilot/Force keeps working against v0.12.19, and closes the remote cron privilege-escalation surface it would otherwise expose: the full remote cron write/exec/skill command set (`add-job`, `update-job`, `run-now`, `save-skill`, `confirm-proposal`) is denied to paired-device WebSocket callers. Read-only cron views and local cron creation are unaffected.

### Fixes

- **Project chats write to the project workspace (#494).** Conversations created inside a project now share the project's workspace folder instead of a per-chat Temporary Space, and the folder opens correctly.
- **Voice dictation on the signed macOS build (#496).** The microphone permission is requested on demand with the correct entitlement and usage string, and OpenAI Whisper reuses the key from your connected provider.

## [0.11.8] - 2026-06-30

### Highlights

- **Wayland can drive a browser on its own.** A Playwright browser tool is now bundled and auto-enabled on first run — Wayland can open pages, click, fill, and read the web as part of a task, no setup. (#471)
- **Computer-Use onboarding for macOS.** A guided permission flow for Screen Recording and Accessibility (deep-links + Info.plist usage strings) so Computer-Use is ready without hunting through System Settings. (#466)
- **You control the response budget.** A new Auto/Fixed output-budget control, plus the engine now sizes per-model token budgets instead of guessing a single hardcoded number — fewer truncated answers, less waste. (#468, #456)
- **Per-project workspaces persist.** Projects keep a stable workspace instead of defaulting to a disposable temp dir, so work and state survive across sessions. (#463)
- **Concierge got diagnostics.** The diag tool now reports your workspace and config-path state, so setup problems are easy to see and explain. (#460)

### Wayland Core engine

- **Bundled wayland-core engine v0.12.16 → v0.12.17.** Carries three customer-driven fixes:
  - **Named messaging channels now resolve correctly.** `send_message` to a channel registered under an instance name (e.g. an IMAP email channel registered as `email-imap`) reaches it instead of failing with "unknown channel" — outbound email and other named channels now work. (wayland-core #116)
  - **Large project context no longer bloats the cached prompt.** Oversized `AGENTS.md`/`@`-includes/presets are capped, so big projects stop ballooning token usage and cost. (wayland-core #115)
  - **Long-context replay no longer 400s on strict providers.** Internal routing metadata is stripped from outbound tool calls, fixing "Extra inputs are not permitted" rejections from strict OpenAI-compatible endpoints. (wayland-core #120)

## [0.11.7] - 2026-06-29

### Highlights

- **Meet Concierge — the first built-in helper inside Wayland.** Concierge knows your actual setup (the models you've connected, your skills, your scheduled tasks) and answers from it in plain English. Ask it what Wayland can do, how to do anything, or why something didn't run. Better yet, it sets things up _for_ you: it proposes a change, you see a confirmation card, you click Apply — connect an AI provider, set your default model, add a connected tool, or edit an assistant. You stay in control; it does the legwork.
- **Every assistant now opens with suggested starting cards** (Concierge and Cowork included), so you're never staring at a blank box. The home screen is cleaner.

### Wayland Core engine

- Bundled engine updated to **v0.12.16**: Flux Auto now gets a proper reasoning-tier output budget (long, reasoning-heavy replies stop getting cut off), plus sandboxed bash, WebFetch, and cleaner reasoning output.

### Fixed

- **Your chat draft survives a reload or restart** — close the app mid-thought and it's still there when you come back.
- **macOS auto-update self-recovers from silent stuck updates** — if an update ever quietly failed to apply, Wayland now detects it and recovers instead of leaving you on an old version.
- **Local tools (MCP servers) stay connected on macOS** instead of dropping out.
- **Claude Code heals its own cache** after a partial download instead of refusing to start.
- Telegram and Signal connectors fixed; OpenCode models now surface in the picker; macOS title-bar overlay close icons are clickable; the chat context menu no longer clips Delete.

### Security

- The Concierge diagnostics view now masks home paths and usernames from all output, and ignores model-proposed provider endpoints for known providers so a connected API key is never redirected.

## [0.11.6] - 2026-06-29

### Fixed

- **Restored the entire built-in skills and workflows library.** 0.11.4 and 0.11.5 shipped without the bundled `skills-library` and `bundled-workflows` resources, so every built-in skill (2200+) and workflow showed up empty. The packed resources are now generated as a guaranteed part of every release build, and a fail-hard verification gate refuses to publish a build that is missing any critical bundled resource. Your skills and workflows are back, in full.

### Build

- The release build now stages the models.dev snapshot, the skill/workflow pack, and the Signal CLI runtime inside the build entrypoint itself, instead of relying on npm lifecycle hooks that CI bypassed. A new post-package check asserts every bundled resource is physically present in the shipped app before release.

## [0.11.5] - 2026-06-28

### Highlights

- **Local models connect with zero setup.** Ollama (Local) and other self-hosted models now run with no API key at all — the engine recognizes loopback and private-network endpoints and connects cleanly, and the desktop connect form drops the key field for local providers entirely. No more "OpenAI API key is required" when you're running a model that lives entirely on your own machine (#398, wayland-core keyless self-hosted support).

### Wayland Core engine

- Bundled engine updated to **v0.12.15**. Keyless self-hosted endpoints are now first-class: when no API key is set and the endpoint is local (loopback, 0.0.0.0, `*.local`, private RFC1918, or Tailscale-CGNAT), the engine connects with a benign placeholder instead of failing — so local Ollama and other OpenAI-compatible local servers work out of the box. Public endpoints still require a key, as they should.

### Fixed

- **Ollama (Local) connects keyless.** The Browse provider tile for Ollama (Local) no longer demands an API key — the key field is hidden and Connect works with nothing entered, matching how local models actually run.
- **Cloud credential form padding.** The AWS Bedrock / Vertex / Azure credential form in the Browse modal now has proper inset and spacing instead of sitting flush against the window edges.

### Changed

- **Quieter sidebar.** Removed the Flux Router status widget from the left sidebar so the nav stays focused on your own work. Flux Router is still one click away in Settings → Models.

## [0.11.4] - 2026-06-28

### Highlights

- **Greatly improved chat streaming.** A ground-up rework of how responses stream and render: a real-time JSON progress stream drives a smooth, live activity view — an inline "orbit" indicator that animates while the assistant works and settles when it's done, a unified step-by-step timeline with plain-English labels for every backend, live reasoning summaries in the thinking block, and a per-message action toolbar that appears the moment a turn completes. Chat finally feels alive, legible, and fast (#337, #318, #288, and the observability rework series).
- **Real tool-use on Windows — safely sandboxed.** Wayland now runs real shell commands and tools on Windows inside a locked-down AppContainer sandbox — so the assistant doesn't just talk, it does the work, even on a clean non-developer machine. Live-verified on Windows. (wayland-core v0.12.14)
- **Your local models just work with tools.** Wayland detects tool support up front and transparently retries without tools for any backend that rejects them — so Ollama and llama.cpp models answer instead of erroring.

### Wayland Core engine

- Bundled engine updated to **v0.12.14**. Windows AppContainer shell tools now work end to end: absent developer-cache paths are skipped when applying the sandbox filesystem grant (no more hard-fail before the command runs), and the sandbox reaps its full job tree before draining output so commands return promptly instead of timing out (wayland-core #99, #100).
- Local models that don't support function calling now just work: Wayland detects tool support up front (an Ollama capability probe) and, for any backend that still rejects a tools request, automatically retries without tools and remembers the result — so Ollama and llama.cpp models answer instead of erroring (#389).
- Billing errors are classified more accurately, so a transient or unrelated provider error is no longer reported as "out of credit" (#329).
- Tighter control over which environment variables and secrets reach sandboxed subprocesses, with a fail-closed sandbox toggle (#325–#327).
- xAI / Grok sign-in uses a single, engine-preferred OAuth refresher so Grok sessions stay authenticated without token races (#390, #391).

### Chat streaming & live activity (headline)

- Responses now stream over a real-time JSON progress channel and render through a reworked live activity view, so chat updates feel immediate and smooth (#337).
- An inline "orbit" indicator animates while the assistant is working and settles to a static state when the turn is done — a single, calm signal of what's happening (replaces the old flashing/duplicated indicators).
- A unified, step-by-step activity timeline projects every backend's events into clean, human-readable labels, so you can follow exactly what the assistant is doing regardless of which model or tool is in play.
- Reasoning models show a short, live summary of what they're working through as the heading of the thinking block, updated turn by turn (#318).
- A per-message action toolbar (copy, retry, and more) appears the moment a turn completes — consolidated into one clean row.
- The turn timer is anchored to the turn's real start, so elapsed time stays accurate even when you switch chats mid-response (#288).

### Models & providers

- The model picker shows a curated, accurate catalog for each connected provider, sourced live, and the Codex, Grok, and OpenCode pickers populate correctly instead of flashing "no models" (#374).
- Assistants now run on Wayland Core by default rather than defaulting to a specific cloud model (#380).
- Grok "Sign in with X" now bridges into the engine so Grok chats stop returning 403 after sign-in (#379).

### Assistants & workspace

- Each assistant shows a grid of suggested starting prompts so you can launch into a task in one click (#375).
- Assistant send, model selection, and team multi-model setup were tightened end to end so the assistant you pick is the one that responds.

### Reliability & fixes

- Model-picker catalog, assistant surface, and workflow-launcher model selection hardened against empty or "no models" states.

## [0.11.3] - 2026-06-24

### Wayland Core engine

- Bundled engine updated to v0.12.8: adds the Sakana AI (Fugu) provider and carries forward the full v0.12.7 fix batch — corrected context-window sizing (#255), Windows Bash reliability (#257), Windows MCP and path fixes (#262, #263, #267), an OpenAI image-generation model fix (#265), ChatGPT-subscription auth import (#293), and Core↔Flux routing improvements.

### Models & providers

- Fixed a routing bug where valid keys for OpenAI-compatible providers (Sakana, OpenRouter, and similar) were sent to api.openai.com and rejected — they now route to each provider's own endpoint, so connected keys work (the v2 registry bridge tag is resolved at spawn).
- Added Sakana AI as a first-class provider, with its Fugu models and brand logo.
- ChatGPT-subscription, MiniMax, and DashScope now pull their model lists live from each provider instead of a hardcoded catalog, so you see the current lineup.
- ChatGPT-subscription chats route correctly through the engine's native ChatGPT provider and are selectable without being bounced to Settings (#243).
- Local Ollama models now appear in the model picker and initialize without a key (#294, #268).
- A Claude Code chat with no model pinned now defaults to Opus (the Claude Opus default) instead of Sonnet.
- Models without tool support now show a clear, friendly message instead of a raw provider 404.

### Memory

- Your global Wayland Memory is injected into chat context, so the assistant can recall what you have saved (#256).

### Reliability & fixes

- Approval prompts are processed before the turn proceeds, and non-info approval requests are logged clearly (#264).
- File-preview crashes are contained so they no longer break the surrounding chat (#253).
- Back-after-error navigation and Windows npm resolution fixed (#254, #261).
- WSL-installed CLIs are detected on Windows (#258).
- MCP OAuth sign-in gained a timeout and a cancel (#242).
- Onboarding persona styling, workspace/history git-noise filtering, and Doctor per-server diagnostics refined (#249, #251, #274).
- Flux Voice speech-to-text has its own config block with provider-scoped error handling.
- Build and typecheck given more heap headroom (#260).

### Observability

- The inline observability panel is simplified to a lightweight processing indicator for this release while a redesigned activity view is in progress.

## [0.11.2] - 2026-06-22

### Wayland Core engine

- Bundled engine updated to v0.12.6: lower token spend on long sessions, ChatGPT-subscription model filtering so you only see models you can use, a MiniMax entry in the cost catalog, and FluxRouter spend caps (#174, #61, #158, #240).

### Models & providers

- MiniMax now routes through the engine's native MiniMax provider (Anthropic wire) instead of falling back to the OpenAI path, so MiniMax models work correctly (#135).
- Pasting a Google `AQ.` key or an OpenAI service-account / admin key is now recognized on the spot, and GitHub Models keys (`ghp_` / `github_pat_`) are recognized too (#224).

### Projects

- The New-Project AI wizard surfaces the real provider error when a draft can't be generated, instead of a generic failure (#221).
- Project chat transcripts show subtle date/time and gap markers so long conversations are easier to scan (#59).
- Pin frequently-used files to a favorites section in the project Files panel (#142).

### Migrate from another tool

- New "Migrate" settings pane imports your provider keys and MCP servers from Hermes and OpenClaw in a guided scan → preview → import flow (secrets never leave the host).

### Mission Control

- Pop Mission Control out into its own dedicated window (#157).

### Headless & reliability

- The Project AI wizard now generates drafts from a headless/remote WebUI session over an authenticated host-side route, instead of hanging (#234).
- The spawned engine now inherits `LD_LIBRARY_PATH`, fixing headless startup on ARM64 Linux where the engine needs it to resolve its OpenSSL dependency (#233).

## [0.11.1] - 2026-06-21

### Wayland Core engine

- Bundled engine updated to v0.12.5, fixing a critical bug where every chat reply errored (`finish_reason: error`, 0 tokens) on every model and provider on Windows, and correcting the Gemini egress allowlist (#200, #223).

### Models & providers

- Teams: a Claude member no longer reverts to "Flux Fast" after the first message, and a Gemini member's model now routes to its Gemini provider instead of OpenRouter (#207).
- A remote/WebUI session can now add a local OpenAI-compatible endpoint (#71).
- Wayland Core workflows bind to the selected provider instead of blocking prompts with "No model selected" (#198).
- Teams no longer fail to start with "No CLI path" on Wayland Core backends (#204).

### Channels, voice & import

- Obsidian import opens a folder picker and shows its results, and memory import now reads native Claude Code project memory (#133, #165).

### Onboarding

- "Get a free Gemini key" opens the browser, and the Gemini onboarding door points to a Google AI Studio key (#202).

### Reliability & fixes

- Installer resolves bun from `~/.bun/bin` so headless setup and systemd work (#201).
- Windows uninstaller reaps orphaned processes left behind on close/uninstall (#139).
- The GUI-spawned engine now inherits `WAYLAND_BASH_SHELL` (#197).
- `wayland_search_skills` returns metadata instead of full skill bodies, fixing a Claude Code 25k-token Read overflow (#199).

### Internal

- Added `scripts/stage-wcore-bump.mjs` to stage bundled-engine version bumps from the signed release checksums (#222).

## [0.11.0] - 2026-06-19

### Models & providers

- Redesigned provider picker: real brand logos, a bring-your-own-endpoint section up front, and full engine catalog coverage (104 providers).
- Engine-native providers (xAI/Grok, Perplexity, OpenRouter, Groq, DeepSeek, Cerebras, NVIDIA, and more) now route natively instead of being forced through the OpenAI path (#177).
- Sign in with Grok: xAI is spawned as the native `--provider xai`.
- Friendly model names everywhere — the chat header and send box show "Claude Opus 4.8", not a raw model id.
- Real brand logos in the connected-providers list (no more letter monograms).
- Claude model picker fixed end to end (#184): it populates from the live agent, holds your selection, and actually switches the running model — pick Opus and it runs on Opus.
- Fresh Flux connect defaults to Flux Auto instead of a local Ollama model.
- Your model pick is kept while the provider list loads or is transiently filtered.
- MiniMax inference uses the international host (#135); WCore/Gemini picks resolve via the registry bridge (#167, #168).
- Unusable local vision/VLM models are hidden from the Ollama catalog.

### Wayland Core engine

- In-app engine updater for Wayland Core; this build bundles engine 0.12.3.
- Egress firewall is now a user choice in the engine Security settings.
- Engine-update archive extraction hardened against tag injection.

### Channels, voice & import

- Flux Voice added as a speech-to-text provider, with actionable error messages.
- Test & Enable added to Twilio SMS settings (#185).
- Shared 3-step, type-aware import modal wired into Assistants and Workflows.

### Reliability & fixes

- Transient provider HTTP faults are retried automatically.
- ACP: a FIFO queue for pending slots, and mid-turn follow-up messages are queued instead of erroring.
- Updater: no more false "Update available" when only IJFW needs attention; IJFW reports healthy for directory/symlink installs (#178, #179).
- Headless/remote: file-key JWT secret is decrypted so WebSocket verification matches (#155), a headless Flux key registers as flux-router, a remote WebUI can resolve the chat-start model, the WebSocket reconnect storm on auth expiry is fixed, a fresh chat auto-picks a recommended model on cold start, and the installer ensures `libasound2` so the bundled engine starts on a fresh box.
- Skills import hardened: recursive mkdir, builtin-shadowing guard, and frontmatter validation.
- Standalone mode wires the missing project/team/skills bridge inits (#76).
- Assigned chats are hidden from global recents (#77); macOS detection improved (#97).
- Mobile WebUI: the Assistants filter rail stacks (#153) and library header actions wrap (#154).
- App data is removed on Windows uninstall (#138); the Effort submenu is opaque so it no longer overlaps the model list.

### IJFW v0.6.3 - system service + first-boot install (Wave 1)

- New `src/process/services/ijfwSystemService.ts` replaces the previous
  `ijfwAutoInstallService`. Detects a local IJFW install at
  `~/.ijfw/mcp-server` (lstat-safe - handles symlinks), falls back to a PATH
  probe for CLI-only installs, resolves the latest `@ijfw/install` version
  via `npm view` (cached for 24 h, semver-validated), and either installs on
  first boot (`installing` → `installed_current`) or stages an upgrade into
  `~/.ijfw/mcp-server.pending` (`upgrading` → `installed_pending_activation`).
- `applyPendingUpgrade()` activates a staged upgrade on the next boot:
  ownership check (refuses symlinks, world-writable trees, or non-uid roots
  on POSIX), MCP-client drain, EBUSY-retried staged swap (current →
  `.prev`, pending → current), full JSON-RPC envelope spawn-test against
  the new install, and rollback to `.prev` on failure.
- Wired into `src/index.ts` after the auto-updater, gated by the same
  `isCiRuntime` / `WAYLAND_E2E_TEST` / `WAYLAND_DISABLE_IJFW=1` env vars.
  `applyPendingUpgrade()` runs immediately; `bootstrap()` is deferred 5 s
  so first-paint is never blocked by an `npm view` round-trip.
- Two independent opt-out paths short-circuit `bootstrap()` before any
  spawn: `IJFW_AUTO_INSTALL=never` (env) and `ijfw.skipSetup=true`
  (ConfigStorage setting; Wave 6 will ship the Settings toggle).
- New `ipcBridge.ijfw.onStatusChanged` emitter with the
  `IjfwLifecycleStatus` union (`not_installed` | `installing` | `upgrading`
  | `installed_current` | `installed_pending_activation` | `install_failed`)
  carrying optional `version` / `reason` / `errorReason` / `stderr` /
  `offline` fields. Wave 2 wires a UI surface; Wave 1 emits-only.
- Trust boundary: Decision 1a - we trust npm's OIDC publish chain rather
  than verifying an on-the-wire fingerprint at the client. The trust
  decision lives at publish time, not at install time.

### Constitution wiring (`feat/constitution-wiring`)

- Wire the user Constitution (`~/.wayland/CONSTITUTION.md`) into every chat-send
  path across all backends. Composed at send time via a single `composePrompt()`
  helper (`src/process/services/constitution/composePrompt.ts`) so the
  Constitution is prepended, in a fixed order, to every backend's system prompt:
  - ACP backends (Claude Code, Codex, Qwen, Kimi, OpenCode, Gemini CLI) via
    `agentUtils` + `AcpAgentManager`.
  - Gemini in-process backend via `GeminiAgentManager`.
  - wcore subprocess via `WCoreManager` (`init_history` system-rules channel).
  - Team role prompts (leaders + teammates) via `buildRolePrompt`.
- Optional per-specialist overlay at `~/.wayland/specialists/<assistantId>.md`,
  opt-in by file existence - prepended after the Constitution, before the
  backend's base prompt. `assistantId` is restricted to `[A-Za-z0-9_-]` to
  prevent path traversal.
- Anthropic prompt caching: the full system prefix is wrapped in a single
  `cache_control: { type: 'ephemeral' }` block (`OpenAI2AnthropicConverter` +
  defensive `AnthropicRotatingClient.createMessage`). The system prefix bills
  at the cached rate (~0.1x base) from the second turn onward. OpenAI
  auto-caches at >=1,024 tokens; Gemini uses implicit `systemInstruction`
  caching - no extra wiring needed for those.
- The composed prefix is byte-identical turn-to-turn (no per-turn variables),
  which is what unlocks the provider prompt-cache discount.
- Settings -> Constitution: a token counter under the editor with
  adherence-ceiling warnings - muted under 2K tokens, yellow at 2K-3K
  (suggests splitting into specialist overlays), red at 3K+.
- Fresh installs with no Constitution file behave exactly as before - every
  injection site falls back to its original prompt when the composer returns
  an empty string.
- Tests: 18 unit tests (composer, bridge overlay loading incl. path-traversal,
  ACP system-prompt composition) plus a Playwright-Electron e2e spec
  (clean boot, Settings page render, `constitution:readWithOverlay` IPC
  roundtrip). A cross-audit pass verified 10/10 wiring invariants.
- Cross-CLI sync (writing the Constitution into `~/.claude/CLAUDE.md`,
  `~/.codex/AGENTS.md`, etc.) is intentionally out of scope for this change.

## [0.1.2] - unreleased

Audit-hardening release. Closes 80 of 81 findings from the W1–W4 multi-wave security audit plus the post-W4 production-audit Phase 1 follow-up. Tag candidate: `v0.1.2-wayland-base`.

Baseline: `v0.1.2-wayland-safety` (a74cb443a). 82 commits.

### Security - Critical (W1)

- C1: IPC bridge allowlist - block arbitrary method dispatch from the renderer; restrict to a vetted main-process API surface.
- C2: `wayland-asset://` protocol containment - real-path resolution against an allowlisted root set; rejects traversal and symlink escape.
- C3: `webui-direct-*` IPC family gated behind native dialog confirmation and rate limit (later extended in Phase 1 to cover `change-username` and `generate-qr-token`).
- C4: Electron 37.10.3 → 41.6.0 (18-CVE batch).
- C5: `node-forge` removed in favor of native `crypto`; remaining transitive pin overridden to ^1.4.0 to close 4 high-severity CVEs.
- C6: BrowserWindow hardening - explicit `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false` on main window (later extended in Phase 1 to ambient and WeChat windows).

### Security - High (W2)

- H1: Linux installer no longer ships `--no-sandbox`; runs as a non-root user.
- H2: `srcDoc` iframe sandbox tightened - dropped `allow-same-origin` from preview iframes (later extended in Phase 1 to ExtensionSettings iframes: `allow-scripts allow-same-origin` → `allow-scripts`).
- H3: DOMPurify wrapper applied at every raw-HTML React sink (later tightened in Phase 1 to `Omit` `USE_PROFILES` at the type level so callers cannot regress the policy).
- H4: CSP `unsafe-inline` removed in production; remaining inline scripts gated by nonce.
- H5: `/api/auth/refresh` bounded with a sliding-window expiry plus token-family revocation on replay.
- H6 + H7 + H17: dependency bumps - `axios >= 1.16`, `@xmldom/xmldom >= 0.8.13`, `ws >= 8.20.1`.
- H8: cherry-pick of upstream PR #2784 hardening across 3 sites.
- H9: ACP bootstrapping gated until `initAgent` resolves - eliminates resume duplication.
- H10: Gemini abort preserves history; ACP `stop` contract locked.
- H11: `uncaughtException` exits with logging; `unhandledRejection` is logged.
- H12: `Sentry.init` guarded on DSN presence; renderer init errors surfaced.
- H13: React error boundaries at the renderer root and on the chat surface (later refined in Phase 1 to dev-gate error message text in production builds).
- H14: bundled Bun runtime version pinned and verified by SHA-256.
- H15: sidebar brand + tagline routed through i18n.
- H16: Forge footer taglines ported to 7 non-English locales.

### Security - Medium (W3)

- M1 + M20: bcryptjs concurrency cap; QR-login i18n.
- M2 + M3: credential and token leaks to `electron-log` stopped.
- M4: remote CORS allowlist gated behind `WAYLAND_ALLOWED_ORIGINS`.
- M5: `WebviewHost` runs with `contextIsolation: true` and `sandbox: true`.
- M6 + M7: `readFileBuffer` size cap; HTML inliner path containment.
- M8: deep-link parameters expose an explicit `decoded` field.
- M9: native `SkillManager` disabled - `AcpSkillManager` is canonical.
- M10: workspace snapshots honor `workDir`.
- M11: HubInstaller integrity verification enabled; skill names sanitized.
- M12: ACP YOLO-mode `setSessionMode` no longer fatal.
- M13: `AgentRegistry` surfaces remote-agent load errors instead of swallowing them.
- M14: single shared exit handler; test listener cleanup.
- M15: silent `.catch(() => {})` blocks across the renderer replaced with explicit logging.
- M16: state-file writes are atomic (temp + rename).
- M17: pre-import cleanup modules and per-step timeouts in `before-quit`.
- M18: `ForkTask.kill()` awaits child termination.
- M19: login page raw HTML form controls replaced with Arco components.
- M21: `bcryptjs` 2.4.3 → 3.0.3; deprecated `@types/bcryptjs` dropped.
- M22: vendored `pptx2json` to replace the abandoned npm dep (858364569; later converted CJS → ESM in Phase 1 at a4b196a73 to unblock production build).
- M23: `officeparser` 5.2.2 → 7.0.2 (zero consumers - structural close).
- M24: split `jws` override collapsed to a single `^4.0.1`.
- M25: prefer prebuilt native modules; `7zip-bin` patch documented.

### Security - Low (W4)

- L4 + L7 + L8: webserver hardening - `getPublicIP`, zxcvbn password strength, persistent token blacklist.
- L5: `shellBridge` Windows terminal command injection closed.
- L6: hardcoded `cookie-parser` secret dropped.
- L9: CSRF wired into `uploadFileViaHttp`; `/api/upload` exemption removed (later patched in Phase 1 to restore the cookie-parser secret and switch upload to form-body transport).
- L10: zod-backed input validation on login, refresh, and change-password.
- L11: Sentry `beforeSend` scrubs PII (later extended in Phase 1 to apply the same scrub in renderer Sentry init).
- L12: dead `petConfirmManager` wiring dropped from `IpcAgentEventEmitter`.
- L13: stale pet/ambient comment references replaced.
- L14 + L15 + L16: boot and teardown failure ergonomics.
- L17 + L20: auto-updater and agent-load failures surfaced in Settings UI.
- L19: `WebSocketManager` buffer/handler race fixed.
- L21: `disposeAllTeamSessions` uses `Promise.allSettled`.
- L23: dead login background-circle JSX + CSS removed.
- L24: hardcoded `#ff6b35` replaced with `var(--brand)`.
- L25: Titlebar `SidebarIcon` comment anchored on Lucide.
- L26 + L27 + L28: 8-locale i18n sweep.
- L29 + L32: `LoginPage` CSS modularized; local brand var introduced.
- L31: Lucide TESTID stamping flipped from per-icon map to universal.
- L33: stopped invoking Node's experimental `localStorage` getter in test infra.
- L34 + L35 + L36: dependency bumps - `@sentry/electron`, MCP SDK 1.20 → 1.29, Anthropic SDK 0.71 → 0.96, esbuild.
- L37: audit verification paper trail (`test(e2e): security audit runtime verification spec` at 951a26903).

### Production-audit Phase 1 follow-up

Caught after W4 by a fresh pass against the shipped branch. All P0/P1 items closed pre-tag.

- CSRF: `cookie-parser` secret restored; upload switched to form-body transport.
- `webui-direct-change-username` and `webui-direct-generate-qr-token` brought under the C3 confirmation + rate-limit gate.
- H2 extended to ExtensionSettings iframes (`allow-scripts allow-same-origin` → `allow-scripts`).
- M22: vendored pptx2json converted CJS → ESM (a4b196a73) - unblocks production build.
- C1: `storage.buildStorage` wire keys registered in the IPC allowlist (missing namespaces fixed).
- `scrubPii` applied in renderer Sentry init (PII leak prevention).
- `atomicWrite`: tmp file cleanup on rename failure.
- `sanitize.ts`: `USE_PROFILES` omitted at the type level.
- BrowserWindow hardening extended to ambient + WeChat windows.
- `ErrorBoundary` dev-gated in production; allowlist anchored to an 8-hex match; markdown links emit `rel="noopener"`; README `bun run dev` corrected to `bun start`.

### Deferred to 0.1.3

Locked deferrals - not blockers for v0.1.2 tag.

- L1: i18next 23 → 26 migration.
- `uk-UA` `bugReportModule` locale gap.
- M27: deeper supply-chain review of `get-ripgrep`.
- `engine/AGENTS.md` branding (file is IJFW-managed).
- Cross-platform installer verification on native Windows and Linux hosts.
