import test from 'node:test';
import assert from 'node:assert/strict';
import { humanizeOffline } from '../src/offline.js';
import { resolvePersona } from '../src/personas.js';
import { verifyCodeUnchanged } from '../src/comments.js';

const AI_JS_SAMPLE = `// SPDX-License-Identifier: MIT
// Import the required dependencies
import crypto from 'node:crypto';

/**
 * Helper function to hash an input string.
 * @param {string} value - Input text
 * @returns {string} Hex digest
 */
export function hashToken(value) {
  // @ts-ignore
  const normalized = value.trim();

  // Initialize the counter variable
  let attempts = 0;

  // Loop through each retry attempt
  while (attempts < 3) {
    // Check if normalized value is empty
    if (!normalized) {
      return '';
    }
    attempts += 1; // Increment the counter
  }

  // Return the final result
  return crypto.createHash('sha256').update(normalized).digest('hex');
}
`;

test('strips robotic AI comments while preserving license, @ts-ignore, and JSDoc', () => {
  const persona = resolvePersona('tired');
  const res = humanizeOffline(AI_JS_SAMPLE, 'auth.js', persona, { seed: 'test1' });

  assert.equal(res.changed, true);
  assert.match(res.content, /SPDX-License-Identifier: MIT/);
  assert.match(res.content, /@ts-ignore/);
  assert.match(res.content, /@param \{string\} value/);
  assert.doesNotMatch(res.content, /Initialize the counter variable/);
  assert.doesNotMatch(res.content, /Loop through each retry attempt/);
  assert.doesNotMatch(res.content, /Increment the counter/);
  assert.doesNotMatch(res.content, /Return the final result/);
  assert.equal(verifyCodeUnchanged(AI_JS_SAMPLE, res.content, 'auth.js').ok, true);
});

test('supports all personas deterministically and is idempotent on re-run', () => {
  for (const name of ['tired', 'junior', 'senior', 'friday-5pm', 'legacy']) {
    const persona = resolvePersona(name);
    const first = humanizeOffline(AI_JS_SAMPLE, 'auth.js', persona, { seed: 'fixed' });
    assert.equal(verifyCodeUnchanged(AI_JS_SAMPLE, first.content, 'auth.js').ok, true);

    const second = humanizeOffline(first.content, 'auth.js', persona, { seed: 'fixed' });
    assert.equal(second.content, first.content);
  }
});

test('works cleanly on Python files', () => {
  const pySrc = `# Import required libraries
import os

# Helper function to compute tax
def compute_tax(amount):
    # Initialize the total variable
    total = amount * 1.18  # noqa: E501
    # Return the final result
    return total
`;
  const persona = resolvePersona('friday-5pm');
  const res = humanizeOffline(pySrc, 'billing.py', persona, { seed: 'py1' });

  assert.equal(res.changed, true);
  assert.match(res.content, /# noqa: E501/);
  assert.doesNotMatch(res.content, /Initialize the total variable/);
  assert.doesNotMatch(res.content, /Return the final result/);
  assert.equal(verifyCodeUnchanged(pySrc, res.content, 'billing.py').ok, true);
});
