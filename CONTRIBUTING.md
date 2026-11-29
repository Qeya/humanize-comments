# Contributing

Contributions are welcome — especially new personas, language support, and edge-case tests.

## Local Setup

Requires Node.js >= 20 (no `npm install` needed):

```bash
npm run check
npm test
```

## Adding a Persona

1. Open `src/personas.js` and add a new entry to `PERSONAS` with `name`, `aliases`, `summary`, `llmInstructions`, `injections`, and `rewrites`.
2. Keep all jokes workplace-safe.
3. Add or verify coverage in `test/offline.test.js` and run `npm test`.
