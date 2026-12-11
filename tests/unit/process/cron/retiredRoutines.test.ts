import { describe, expect, it, vi } from 'vitest';

vi.mock('@process/utils/initStorage', () => ({ getBuiltinSkillsCopyDir: () => '/unused' }));
import type { CronJob } from '@process/services/cron/CronStore';
import { removeRetiredSeededRoutine } from '@process/services/cron/retiredRoutines';
import {
  ROUTINE_NO_ATTACHMENT_SENTENCE,
  ROUTINE_OUTPUT_DIR_SENTENCE,
  routinePromptHeader,
} from '@process/services/cron/BuiltinRoutinesSeeder';

const seeded = [
  routinePromptHeader('wayland-morning-report'),
  'Inputs:\n- output_dir: artifacts/market/',
  ROUTINE_OUTPUT_DIR_SENTENCE,
  ROUTINE_NO_ATTACHMENT_SENTENCE,
].join('\n');

const job = (id: string, text: string, routineId = 'weekday-morning-report'): CronJob =>
  ({
    id,
    target: { payload: { kind: 'message', text } },
    metadata: { agentConfig: { configOptions: { kind: 'routine', routineId } } },
  }) as unknown as CronJob;

function fakeCron(jobs: CronJob[]) {
  const removed: string[] = [];
  return { removed, listJobs: async () => jobs, removeJob: async (id: string) => void removed.push(id) };
}

describe('removeRetiredSeededRoutine', () => {
  it('removes the unmodified seeded job, in its current and legacy shapes', async () => {
    const legacy = seeded.replace('- output_dir', '- watchlist_path: ~/wayland/market/watchlist.csv\n- output_dir');
    const cron = fakeCron([job('a', seeded), job('b', legacy)]);
    expect(await removeRetiredSeededRoutine(cron)).toEqual(['a', 'b']);
  });

  it('leaves a user-edited job, another routine, and a non-routine job alone', async () => {
    const edited = `${seeded}\nAlso email it to me.`;
    const cron = fakeCron([
      job('edited', edited),
      job('other', seeded, 'friday-weekly-review'),
      job('plain', seeded, ''),
    ]);
    expect(await removeRetiredSeededRoutine(cron)).toEqual([]);
    expect(cron.removed).toEqual([]);
  });

  it('is idempotent on an empty store', async () => {
    expect(await removeRetiredSeededRoutine(fakeCron([]))).toEqual([]);
  });
});
