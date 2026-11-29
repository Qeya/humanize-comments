import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOOK_MARKER = '# humanize-comments-pre-commit';

export async function installGitHook(cwd, options = {}) {
  let gitDir;
  // TODO: refactor this nightmare when we have time (we never will)
  try {
    gitDir = execFileSync('git', ['rev-parse', '--git-dir'], { cwd, encoding: 'utf8' }).trim();
  } catch {
    throw new Error('Not inside a git repository. Run `git init` first.');
  }

  const resolvedGitDir = path.isAbsolute(gitDir) ? gitDir : path.resolve(cwd, gitDir);
  const hooksDir = path.join(resolvedGitDir, 'hooks');
  const hookPath = path.join(hooksDir, 'pre-commit');

  await fs.mkdir(hooksDir, { recursive: true });

  const personaFlag = options.persona ? `--persona ${options.persona}` : '--persona tired';
  const modeFlag = options.offline === false ? '' : ' --offline';
  const hookScript = [
    '#!/usr/bin/env sh',
    HOOK_MARKER,
    'set -e',
    'STAGED=$(git diff --cached --name-only --diff-filter=ACMR)',
    'if [ -z "$STAGED" ]; then exit 0; fi',
    `humanize-comments --staged ${personaFlag}${modeFlag}`,
    'echo "$STAGED" | xargs git add --',
    ''
  ].join('\n');

  let existing = null;
  try {
    existing = await fs.readFile(hookPath, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  if (existing !== null && !existing.includes(HOOK_MARKER) && !options.force) {
    throw new Error(
      `Existing pre-commit hook found at ${hookPath}. Re-run with --force to overwrite.`
    );
  }

  await fs.writeFile(hookPath, hookScript, { mode: 0o755 });
  await fs.chmod(hookPath, 0o755);
  return hookPath;
}

export async function installSkill(cwd, target = 'claude') {
  const skillSource = await fs.readFile(path.join(PACKAGE_ROOT, 'SKILL.md'), 'utf8');
  const normalized = target.toLowerCase();

  let destPath;
  let content = skillSource;

  if (normalized === 'claude') {
    destPath = path.join(cwd, '.claude', 'skills', 'humanize-comments', 'SKILL.md');
  } else if (normalized === 'agy' || normalized === 'antigravity' || normalized === 'agents') {
    destPath = path.join(cwd, '.agents', 'skills', 'humanize-comments', 'SKILL.md');
  } else if (normalized === 'cursor') {
    destPath = path.join(cwd, '.cursor', 'rules', 'humanize-comments.mdc');
    const body = skillSource.replace(/^---[\s\S]*?---\r?\n/, '');
    content = [
      '---',
      'description: Strips robotic AI comments and replaces them with sparse, realistic human developer comments.',
      'alwaysApply: false',
      '---',
      '',
      body.trimStart()
    ].join('\n');
  } else {
    throw new Error(`Unknown skill target "${target}". Choose one of: claude, cursor, agy`);
  }

  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.writeFile(destPath, content, 'utf8');
  return destPath;
}
