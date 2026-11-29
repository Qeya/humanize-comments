import test from 'node:test';
import assert from 'node:assert/strict';
import { parseComments, verifyCodeUnchanged } from '../src/comments.js';

test('ignores comment tokens inside strings, template literals, and regex literals', () => {
  const src = [
    'const url = "https://example.com/a//b/*c*/";',
    'const tpl = `prefix // ${1 + 2} /* not a comment */`;',
    'const re = /https?:\\/\\/[a-z]+/gi;',
    'const ratio = 10 / 2; // real trailing comment',
    '// real standalone comment'
  ].join('\n');

  const parsed = parseComments(src, 'sample.js');
  assert.equal(parsed.supported, true);
  assert.equal(parsed.comments.length, 2);
  assert.equal(parsed.comments[0].text, 'real trailing comment');
  assert.equal(parsed.comments[0].standalone, false);
  assert.equal(parsed.comments[1].text, 'real standalone comment');
  assert.equal(parsed.comments[1].standalone, true);
});

test('ignores # inside Python strings and triple-quoted docstrings', () => {
  const src = [
    '#!/usr/bin/env python3',
    '"""',
    'Docstring with # hash inside',
    '"""',
    'color = "#ff00aa"',
    '# Initialize the counter variable',
    'count = 0  # type: ignore'
  ].join('\n');

  const parsed = parseComments(src, 'app.py');
  assert.equal(parsed.comments.length, 3);
  assert.equal(parsed.comments[0].protected, true); // shebang
  assert.equal(parsed.comments[1].protected, false);
  assert.equal(parsed.comments[1].text, 'Initialize the counter variable');
  assert.equal(parsed.comments[2].protected, true); // type: ignore
});

test('protects license headers, linter directives, and TODO/FIXME markers', () => {
  const src = [
    '// SPDX-License-Identifier: MIT',
    '// @ts-ignore',
    '// eslint-disable-next-line no-console',
    '// TODO: fix this later',
    '// Initialize helper variable',
    'console.log(1);'
  ].join('\n');

  const parsed = parseComments(src, 'test.ts');
  const protectedFlags = parsed.comments.map((c) => c.protected);
  assert.deepEqual(protectedFlags, [true, true, true, true, false]);
});

test('verifyCodeUnchanged passes on comment-only edits including new TODOs', () => {
  const orig = [
    '// @ts-ignore',
    '// Initialize counter',
    'let count = 0;',
    'return count;'
  ].join('\n');

  const valid = [
    '// @ts-ignore',
    '// TODO: refactor this nightmare when we have time (we never will)',
    'let count = 0;',
    'return count;'
  ].join('\n');

  assert.equal(verifyCodeUnchanged(orig, valid, 'a.ts').ok, true);
});

test('verifyCodeUnchanged rejects code modifications or deleted directives', () => {
  const orig = [
    '// @ts-ignore',
    'let count = 0;'
  ].join('\n');

  const changedCode = [
    '// @ts-ignore',
    'let count = 1;'
  ].join('\n');

  const removedDirective = [
    'let count = 0;'
  ].join('\n');

  assert.equal(verifyCodeUnchanged(orig, changedCode, 'a.ts').ok, false);
  assert.equal(verifyCodeUnchanged(orig, removedDirective, 'a.ts').ok, false);
});
