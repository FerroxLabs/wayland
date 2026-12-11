/**
 * @license
 * Copyright 2026 Ferrox Labs
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Rewrite a LEADING `skills/` path segment in a bundled preset rule/skill file to
 * the absolute user skills directory, so the model can find scripts it is told to run.
 *
 * ANCHORED DELIBERATELY. The original was `content.replace(/skills\//g, dir + '/')`,
 * duplicated at both copy sites. Almost every preset writes `skills/<name>/...`
 * at the start of a path, so the unanchored form looked correct for years.
 *
 * A rule file can carry a workspace-relative `<dir>/skills/<name>` path that must
 * stay relative. The unanchored rewrite spliced an absolute path into the middle of
 * it and seeded `cd <dir>//Users/<user>/.wayland-config/skills/<name>` - a `cd`
 * that can never succeed, which the rule file then reads as "the skill is not
 * enabled", so the assistant confidently reported its own skill as missing.
 *
 * The lead character is preserved so a rewrite still fires at a line start and after
 * the delimiters the presets actually use (backtick, quote, space, open paren), while
 * any `<segment>/skills/` is left alone.
 */
export function absolutizeSkillPaths(content: string, userSkillsDir: string): string {
  return content.replace(/(^|[\s`'"(])skills\//g, (_m, lead: string) => `${lead}${userSkillsDir}/`);
}
