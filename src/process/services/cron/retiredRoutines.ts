/**
 * @license
 * Copyright 2026 Ferrox Labs
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CronJob } from './CronStore';
import { ROUTINE_GENERATED_SENTENCES, routinePromptHeader } from './BuiltinRoutinesSeeder';

const RETIRED_ROUTINE_ID = 'weekday-morning-report';
const RETIRED_ROUTINE_WORKFLOW = 'wayland-morning-report';
const RETIRED_ROUTINE_INPUT_KEYS = new Set(['watchlist_path', 'positions_path', 'output_dir']);

/** True when the stored prompt is exactly what the seeder wrote for the retired routine, at any version. */
export function isUnmodifiedRetiredRoutinePrompt(prompt: string): boolean {
  const lines = prompt.split('\n');
  if (lines[0] !== routinePromptHeader(RETIRED_ROUTINE_WORKFLOW)) return false;
  return lines.slice(1).every((line) => {
    if (line === 'Inputs:' || ROUTINE_GENERATED_SENTENCES.includes(line)) return true;
    const m = line.match(/^- ([^:]+): /);
    return m !== null && RETIRED_ROUTINE_INPUT_KEYS.has(m[1]);
  });
}

/**
 * Remove the seeded job for the retired routine so it cannot keep firing at a
 * missing workflow. Only when the stored prompt is still the seeder's own; an
 * edited job is left as the user made it. Past conversations are kept (the
 * cron store archives the job, it does not delete its conversations).
 */
export async function removeRetiredSeededRoutine(cron: {
  listJobs: () => Promise<CronJob[]>;
  removeJob: (id: string) => Promise<unknown>;
}): Promise<string[]> {
  const removed: string[] = [];
  for (const job of await cron.listJobs()) {
    const cfg = job.metadata.agentConfig?.configOptions;
    if (cfg?.kind !== 'routine' || cfg.routineId !== RETIRED_ROUTINE_ID) continue;
    if (!isUnmodifiedRetiredRoutinePrompt(job.target.payload.text ?? '')) continue;
    await cron.removeJob(job.id);
    removed.push(job.id);
  }
  return removed;
}
