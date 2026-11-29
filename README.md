# humanize-comments

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-20+-339933?style=flat&logo=nodedotjs&logoColor=white" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/Dependencies-Zero-111113?style=flat" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/Languages-17+-3776AB?style=flat" alt="17+ Languages" />
  <img src="https://img.shields.io/badge/LLM-OpenAI_%7C_Anthropic_%7C_Gemini_%7C_Ollama-6E40C9?style=flat" alt="Multi-Provider LLM" />
  <img src="https://img.shields.io/badge/Agent_Skill-Claude_%7C_Cursor_%7C_Agy-DE5FE9?style=flat" alt="Agent Skill" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=flat" alt="MIT License" />
</p>

Deletes robotic AI comments (`// Initialize the counter variable`) and replaces them with sparse, realistic developer comments — **without touching a single line of code**.

<p align="center">
  <img src="assets/demo.svg" alt="humanize-comments terminal demo" width="820" />
</p>

## Try It in 5 Seconds

Requires **Node.js 20+** and **zero dependencies**. Try it safely with `--dry-run` (no files edited, no API key needed):

```bash
node bin/cli.js examples/ --dry-run --friday-5pm
```

Want an LLM to write jokes tailored to your actual code? Set an API key and drop `--offline`:

```bash
OPENAI_API_KEY=... node bin/cli.js src/ --tired
# Also supports ANTHROPIC_API_KEY, GEMINI_API_KEY, or --provider ollama
```

## Personas

| Flag | Style | Example |
| :--- | :--- | :--- |
| `--tired` *(default)* | Burnt-out weekday dev | `// why does this work? i am too afraid to ask` |
| `--junior` | StackOverflow + prayers | `// i followed a stackoverflow post from 2018 for this` |
| `--senior` | Deletes ~90% of comments | `// see jira ticket ENG-402` |
| `--friday-5pm` | 4:58 PM deploy energy | `// works on my machine, shipping it` |
| `--legacy` | 2014 tribal knowledge | `// DO NOT REMOVE - breaks billing for 1 customer in ohio` |

## Use as an Agent Skill or Git Hook

Install the bundled [SKILL.md](SKILL.md) into your AI coding tool:

```bash
node bin/cli.js install-skill --target claude   # .claude/skills/humanize-comments/SKILL.md
node bin/cli.js install-skill --target cursor   # .cursor/rules/humanize-comments.mdc
node bin/cli.js install-skill --target agy      # .agents/skills/humanize-comments/SKILL.md
```

Or run automatically on staged files before every commit:

```bash
npm link
humanize-comments install-hook --senior
```

## Why It Won’t Break Your Build

- **Code-integrity check**: Verifies zero executable code, strings, or indentation changed before saving any file.
- **String & regex safe**: Ignores `//` and `#` inside URLs, template literals, regexes, and Python docstrings.
- **Directive protection**: Always keeps license headers, `#!` shebangs, `TODO`/`FIXME`, `@ts-ignore`, `eslint-disable`, `prettier-ignore`, `type: ignore`, `noqa`, and JSDoc `@type` tags.

## Supported Languages & Tests

Supports JS/TS, Python, Go, Rust, Java, C/C++, C#, Swift, Kotlin, PHP, Ruby, Shell, SQL, YAML, CSS/SCSS, and `Dockerfile`.

```bash
npm run check
npm test
```

## License

MIT
