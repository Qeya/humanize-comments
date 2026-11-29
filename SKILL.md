---
name: humanize-comments
description: Strips overly polite, tutorial-style AI comments and replaces them with sparse, realistic developer comments while preserving critical directives and code behavior.
---

# Humanize Comments

Rewrite comments across target source files so the codebase reads like it was written by a real, slightly tired human developer instead of an eager LLM assistant.

## Hard Safety Rules (Never Violate)

1. **Zero code changes**: Never alter executable code, types, imports, variable names, whitespace inside strings, or control flow. Only add, edit, or remove comments.
2. **Protect critical directives**: Never remove or modify:
   - License / copyright / `SPDX-License-Identifier` headers
   - Shebangs (`#!/...`)
   - Compiler, type-checker, and linter directives (`@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `eslint-disable`, `prettier-ignore`, `biome-ignore`, `type: ignore`, `noqa`, `pylint:`, `rubocop:`, `nolint`, `clippy::`, `#pragma`)
   - Existing `TODO`, `FIXME`, `HACK`, `XXX`, `BUG` markers
   - Triple-slash directives (`/// <reference ... />`)
3. **Keep workplace-safe**: Dry humor, mild exhaustion, and relatable engineering realism only. No slurs, NSFW jokes, or anything that would get flagged in a real PR review.

## Instructions

1. **Delete robotic narration**: Remove obvious comments that restate syntax or narrate line-by-line steps, such as:
   - `// Initialize the counter variable`
   - `// Loop through each item in the array`
   - `// Helper function to format the date`
   - `// Check if the user is authenticated`
   - `// Return the final result`
   - `# Import required libraries`
   - `// Step 1: Validate the input`
2. **Condense verbose docstrings**: Keep public API JSDoc/docstrings or non-obvious regex/protocol explanations, but trim filler phrasing ("This function gracefully handles...") down to blunt, accurate one-liners.
3. **Add 1–2 human comments per complex file**: Place short, lowercase comments only above genuinely gnarly blocks, magic numbers, workarounds, or edge-case guards. Match the requested persona if specified:
   - `tired` (default): `// do not touch this, it breaks prod for reasons unknown`, `// why does this work? i am too afraid to ask`
   - `junior`: `// i followed a stackoverflow post from 2017 for this`, `// please work`
   - `senior`: Delete ~90% of comments and leave at most one terse note like `// see ENG-402` or `// load-bearing hack`
   - `friday-5pm`: `// works on my machine, shipping it`, `// future me problem`
   - `legacy`: `// DO NOT REMOVE - breaks billing for 1 customer in ohio`
4. **Verify**: Run `git diff` after editing and confirm only comments changed.
