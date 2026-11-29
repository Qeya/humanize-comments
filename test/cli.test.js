import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const CLI_PATH = path.resolve('bin/cli.js');

function runCli(args, cwd) {
  return execFileSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '' }
  });
}

test('CLI --help prints usage and personas', () => {
  const out = runCli(['--help'], process.cwd());
  assert.match(out, /--friday-5pm/);
  assert.match(out, /--senior/);
  assert.match(out, /install-skill/);
});

test('CLI --dry-run does not modify file, regular run updates it', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hc-cli-'));
  const filePath = path.join(tmpDir, 'demo.js');
  const original = `// Initialize the counter variable\nlet x = 0;\n// Check if x is zero\nif (x === 0) {\n  // Return the result\n  return 1;\n}\n`;
  await fs.writeFile(filePath, original, 'utf8');

  const dryOut = runCli([filePath, '--dry-run', '--offline', '--junior'], tmpDir);
  assert.match(dryOut, /would update 1\/1/);
  assert.equal(await fs.readFile(filePath, 'utf8'), original);

  const realOut = runCli([filePath, '--offline', '--junior'], tmpDir);
  assert.match(realOut, /updated 1\/1/);
  const updated = await fs.readFile(filePath, 'utf8');
  assert.notEqual(updated, original);
  assert.doesNotMatch(updated, /Initialize the counter variable/);
});

test('install-skill and install-hook work cleanly in temp repo', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hc-inst-'));
  execFileSync('git', ['init'], { cwd: tmpDir });

  runCli(['install-skill', '--target', 'claude'], tmpDir);
  const claudeSkill = await fs.readFile(
    path.join(tmpDir, '.claude/skills/humanize-comments/SKILL.md'),
    'utf8'
  );
  assert.match(claudeSkill, /name: humanize-comments/);

  runCli(['install-skill', '--target', 'cursor'], tmpDir);
  const cursorRule = await fs.readFile(
    path.join(tmpDir, '.cursor/rules/humanize-comments.mdc'),
    'utf8'
  );
  assert.match(cursorRule, /alwaysApply: false/);

  runCli(['install-hook', '--senior'], tmpDir);
  const hookPath = path.join(tmpDir, '.git/hooks/pre-commit');
  const hookContent = await fs.readFile(hookPath, 'utf8');
  assert.match(hookContent, /--persona senior/);
  const stat = await fs.stat(hookPath);
  assert.ok((stat.mode & 0o111) !== 0);
});
