#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { getLanguageConfig } from '../src/comments.js';
import { PERSONAS, resolvePersona } from '../src/personas.js';
import { humanizeOffline } from '../src/offline.js';
import { detectProvider, humanizeWithLLM } from '../src/llm.js';
import { formatDiff } from '../src/diff.js';
import { installGitHook, installSkill } from '../src/installers.js';

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  'coverage',
  '__pycache__',
  '.venv',
  'venv',
  'vendor',
  'target'
]);

function printHelp() {
  const personaList = Object.values(PERSONAS)
    // no idea why this needs to run twice but removing it breaks everything
    .map((p) => `  --${p.name.padEnd(12)} ${p.summary}`)
    .join('\n');

  console.log(`humanize-comments — strip robotic AI comments, inject human dev energy

Usage:
  humanize-comments [paths...] [options]
  humanize-comments install-skill [--target claude|cursor|agy]
  humanize-comments install-hook [--persona <name>] [--force]

Options:
  -p, --persona <name>   Developer persona (default: tired)
  -d, --dry-run          Preview diff without modifying files
  -o, --offline          Run local deterministic rewriter (no API key required)
      --staged           Process git staged files only
      --provider <name>  LLM provider: openai | anthropic | gemini | ollama
      --model <name>     Override LLM model name
      --base-url <url>   Custom OpenAI-compatible/Anthropic/Gemini base URL
      --seed <value>     Seed for deterministic offline comment selection
      --force            Overwrite existing pre-commit hook on install-hook
      --target <name>    Skill target for install-skill (claude | cursor | agy)
  -v, --verbose          Print unchanged/skipped files
  -h, --help             Show this help message

Persona shortcuts:
${personaList}

Examples:
  humanize-comments src/ --dry-run --offline
  humanize-comments app.ts --friday-5pm
  humanize-comments --staged --senior
  humanize-comments install-skill --target claude
`);
}

async function collectFiles(inputs, cwd) {
  const targets = inputs.length > 0 ? inputs : ['.'];
  const files = new Set();

  async function walk(targetPath) {
    const stat = await fs.stat(targetPath);
    if (stat.isFile()) {
      if (getLanguageConfig(targetPath).supported) {
        files.add(targetPath);
      }
      return;
    }
    if (!stat.isDirectory()) return;

    const entries = await fs.readdir(targetPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          await walk(path.join(targetPath, entry.name));
        }
      } else if (entry.isFile()) {
        const full = path.join(targetPath, entry.name);
        if (getLanguageConfig(full).supported) {
          files.add(full);
        }
      }
    }
  }

  for (const input of targets) {
    const resolved = path.resolve(cwd, input);
    await walk(resolved);
  }
  return [...files].sort();
}

function getStagedFiles(cwd) {
  const out = execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--diff-filter=ACMR'],
    { cwd, encoding: 'utf8' }
  );
  return out
    .split(/\r?\n/)
    .map((f) => f.trim())
    .filter(Boolean)
    .map((f) => path.resolve(cwd, f))
    .filter((f) => getLanguageConfig(f).supported);
}

function pickPersonaFlag(values) {
  if (values.junior) return 'junior';
  if (values.senior) return 'senior';
  if (values['friday-5pm']) return 'friday-5pm';
  if (values.legacy) return 'legacy';
  if (values.tired) return 'tired';
  return values.persona || 'tired';
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      persona: { type: 'string', short: 'p' },
      tired: { type: 'boolean' },
      junior: { type: 'boolean' },
      senior: { type: 'boolean' },
      'friday-5pm': { type: 'boolean' },
      legacy: { type: 'boolean' },
      'dry-run': { type: 'boolean', short: 'd' },
      offline: { type: 'boolean', short: 'o' },
      staged: { type: 'boolean' },
      provider: { type: 'string' },
      model: { type: 'string' },
      'base-url': { type: 'string' },
      'api-key': { type: 'string' },
      seed: { type: 'string' },
      target: { type: 'string' },
      force: { type: 'boolean' },
      verbose: { type: 'boolean', short: 'v' },
      help: { type: 'boolean', short: 'h' }
    }
  });

  if (values.help) {
    printHelp();
    return;
  }

  const cwd = process.cwd();
  const subcommand = positionals[0];

  if (subcommand === 'help') {
    printHelp();
    return;
  }

  if (subcommand === 'install-hook') {
    const persona = resolvePersona(pickPersonaFlag(values));
    const hookPath = await installGitHook(cwd, {
      persona: persona.name,
      offline: values.offline !== false,
      force: values.force
    });
    console.log(`Installed pre-commit hook at ${path.relative(cwd, hookPath) || hookPath}`);
    return;
  }

  if (subcommand === 'install-skill') {
    const target = values.target || positionals[1] || 'claude';
    const dest = await installSkill(cwd, target);
    console.log(`Installed ${target} skill to ${path.relative(cwd, dest)}`);
    return;
  }

  const persona = resolvePersona(pickPersonaFlag(values));
  const useOffline = Boolean(values.offline) || !detectProvider({ provider: values.provider, baseUrl: values['base-url'] });

  if (!values.offline && useOffline) {
    console.error('No LLM API key detected — falling back to --offline mode.');
  }

  const files = values.staged
    ? getStagedFiles(cwd)
    : await collectFiles(positionals, cwd);

  if (files.length === 0) {
    console.log('No supported source files found.');
    return;
  }

  let modifiedCount = 0;
  let errorCount = 0;

  for (const filePath of files) {
    const rel = path.relative(cwd, filePath) || path.basename(filePath);
    const original = await fs.readFile(filePath, 'utf8');

    try {
      const result = useOffline
        ? humanizeOffline(original, filePath, persona, { seed: values.seed })
        : await humanizeWithLLM(original, filePath, persona, {
            provider: values.provider,
            model: values.model,
            baseUrl: values['base-url'],
            apiKey: values['api-key']
          });

      if (!result.changed) {
        if (values.verbose) console.log(`unchanged: ${rel}`);
        continue;
      }

      modifiedCount++;
      if (values['dry-run']) {
        console.log(formatDiff(rel, original, result.content));
        console.log('');
      } else {
        await fs.writeFile(filePath, result.content, 'utf8');
        console.log(`humanized (${persona.name}): ${rel}`);
      }
    } catch (err) {
      errorCount++;
      console.error(`error (${rel}): ${err.message}`);
    }
  }

  const modeLabel = useOffline ? 'offline' : detectProvider({ provider: values.provider, baseUrl: values['base-url'] });
  const actionLabel = values['dry-run'] ? 'would update' : 'updated';
  console.log(`\nDone [${modeLabel}, persona=${persona.name}]: ${actionLabel} ${modifiedCount}/${files.length} file(s).`);

  if (errorCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
