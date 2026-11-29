import path from 'node:path';

const C_STYLE_EXTS = new Set([
  '.js', '.jsx', '.mjs', '.cjs',
  '.ts', '.tsx', '.mts', '.cts',
  '.go', '.rs', '.java', '.c', '.h',
  '.cpp', '.hpp', '.cc', '.cs', '.swift',
  '.kt', '.kts', '.php', '.scala', '.scss', '.less'
]);

const CSS_ONLY_EXTS = new Set(['.css']);

const JS_REGEX_EXTS = new Set([
  '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts'
]);

const HASH_STYLE_EXTS = new Set([
  '.py', '.pyw', '.sh', '.bash', '.zsh',
  '.rb', '.yml', '.yaml', '.toml', '.pl', '.r', '.R'
]);

const HASH_FILENAMES = new Set(['Dockerfile', 'Makefile', '.env.example']);

const DASH_STYLE_EXTS = new Set(['.sql', '.lua', '.hs']);

const PY_EXTS = new Set(['.py', '.pyw']);

export function getLanguageConfig(filePath) {
  const base = path.basename(filePath);
  const ext = path.extname(filePath);

  if (C_STYLE_EXTS.has(ext)) {
    return {
      supported: true,
      family: 'c',
      linePrefix: '//',
      supportsBlock: true,
      supportsTemplate: JS_REGEX_EXTS.has(ext),
      supportsRegexLiteral: JS_REGEX_EXTS.has(ext),
      supportsTripleQuotes: false
    };
  }
  if (CSS_ONLY_EXTS.has(ext)) {
    return {
      supported: true,
      family: 'css',
      linePrefix: null,
      supportsBlock: true,
      supportsTemplate: false,
      supportsRegexLiteral: false,
      supportsTripleQuotes: false
    };
  }
  if (HASH_STYLE_EXTS.has(ext) || HASH_FILENAMES.has(base)) {
    return {
      supported: true,
      family: 'hash',
      linePrefix: '#',
      supportsBlock: false,
      supportsTemplate: false,
      supportsRegexLiteral: false,
      supportsTripleQuotes: PY_EXTS.has(ext)
    };
  }
  if (DASH_STYLE_EXTS.has(ext)) {
    return {
      supported: true,
      family: 'dash',
      linePrefix: '--',
      supportsBlock: ext === '.sql',
      supportsTemplate: false,
      supportsRegexLiteral: false,
      supportsTripleQuotes: false
    };
  }

  return { supported: false, family: null, linePrefix: null };
}

const PROTECTED_PATTERNS = [
  /^#!/,
  /SPDX-License-Identifier/i,
  /\bCopyright\b/i,
  /\(c\)\s*\d{4}/i,
  /\b(MIT|Apache|GPL|BSD|ISC)\s+License\b/i,
  /@ts-ignore\b/,
  /@ts-expect-error\b/,
  /@ts-nocheck\b/,
  /@ts-check\b/,
  /\beslint-disable\b/,
  /\beslint-enable\b/,
  /\beslint\b/,
  /\bprettier-ignore\b/,
  /\bbiome-ignore\b/,
  /\boxlint-ignore\b/,
  /\bistanbul\s+ignore\b/,
  /\b(?:c8|v8)\s+ignore\b/,
  /\bwebpackChunkName\b/,
  /@vite-ignore\b/,
  /^\/\/\/\s*<(?:reference|amd-)/,
  /\btype:\s*ignore\b/,
  /\bpyright:/,
  /\bmypy:/,
  /\bnoqa\b/,
  /\bnosec\b/,
  /\bpylint:/,
  /\bflake8:/,
  /\bfmt:\s*(?:off|on)\b/,
  /\bpragma:\s*no\s+cover\b/,
  /^\/\/go:/,
  /^\/\/\+build\b/,
  /\bnolint\b/,
  /\bclippy::/,
  /\brustfmt::/,
  /^\s*#\s*pragma\b/,
  /\brubocop:/,
  /\b(TODO|FIXME|XXX|HACK|BUG|SAFETY)\b/,
  /@(?:typedef|type|template|satisfies|augments)\b/
];

export function isProtectedComment(raw) {
  for (const pattern of PROTECTED_PATTERNS) {
    if (pattern.test(raw)) {
      return true;
    }
  }
  return false;
}

export function stripCommentDelimiters(raw, type, linePrefix) {
  if (type === 'line') {
    if (linePrefix && raw.startsWith(linePrefix)) {
      return raw.slice(linePrefix.length).trim();
    }
    return raw.trim();
  }
  // block comment /* ... */
  let inner = raw.replace(/^\/\*\*?/, '').replace(/\*\/$/, '');
  const lines = inner
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\*\s?/, '').trim())
    .filter(Boolean);
  return lines.join(' ');
}

function isRegexStart(prevToken) {
  if (!prevToken) return true;
  if (prevToken.type === 'punct') {
    return !new Set([')', ']', '}', '++', '--']).has(prevToken.value);
  }
  if (prevToken.type === 'ident') {
    return new Set([
      'return', 'throw', 'case', 'yield', 'await',
      'typeof', 'void', 'delete', 'in', 'of', 'new', 'else', 'do'
    ]).has(prevToken.value);
  }
  return false;
}

export function parseComments(source, filePath) {
  const cfg = getLanguageConfig(filePath);
  if (!cfg.supported) {
    return { supported: false, config: cfg, comments: [] };
  }

  const comments = [];
  const len = source.length;
  let i = 0;
  let line = 1;
  let lineStart = 0;
  let prevToken = null;
  const templateBraceDepths = [];

  const advance = (count = 1) => {
    for (let k = 0; k < count; k++) {
      if (source[i] === '\n') {
        line++;
        lineStart = i + 1;
      }
      i++;
    }
  };

  const skipQuoted = (quote) => {
    const start = i;
    advance(1);
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        advance(i + 1 < len ? 2 : 1);
        continue;
      }
      if (ch === quote) {
        advance(1);
        break;
      }
      if (ch === '\n' && cfg.family === 'c' && quote !== '`') {
        break;
      }
      advance(1);
    }
    prevToken = { type: 'string', value: source.slice(start, i) };
  };

  const skipTripleQuoted = (quote) => {
    const delim = quote.repeat(3);
    advance(3);
    while (i < len) {
      if (source[i] === '\\') {
        advance(i + 1 < len ? 2 : 1);
        continue;
      }
      if (source.startsWith(delim, i)) {
        advance(3);
        break;
      }
      advance(1);
    }
    prevToken = { type: 'string', value: delim };
  };

  const skipTemplateBody = () => {
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        advance(i + 1 < len ? 2 : 1);
        continue;
      }
      if (ch === '`') {
        advance(1);
        prevToken = { type: 'string', value: '`' };
        return;
      }
      if (ch === '$' && source[i + 1] === '{') {
        advance(2);
        templateBraceDepths.push(1);
        prevToken = { type: 'punct', value: '${' };
        return;
      }
      advance(1);
    }
  };

  const skipRegexLiteral = () => {
    advance(1);
    let inCharClass = false;
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        advance(i + 1 < len ? 2 : 1);
        continue;
      }
      if (ch === '[') {
        inCharClass = true;
        advance(1);
        continue;
      }
      if (ch === ']' && inCharClass) {
        inCharClass = false;
        advance(1);
        continue;
      }
      if (ch === '/' && !inCharClass) {
        advance(1);
        while (i < len && /[a-z]/i.test(source[i])) advance(1);
        prevToken = { type: 'regex', value: '/.../' };
        return;
      }
      if (ch === '\n') {
        return;
      }
      advance(1);
    }
  };

  const recordComment = (type, start, end, commentLine, commentLineStart) => {
    const raw = source.slice(start, end);
    const beforeOnLine = source.slice(commentLineStart, start);
    const afterStart = end;
    let lineEnd = source.indexOf('\n', afterStart);
    if (lineEnd === -1) lineEnd = len;
    const afterOnLine = source.slice(afterStart, lineEnd);

    const standalone =
      /^[ \t]*$/.test(beforeOnLine) &&
      (type === 'line' || /^[ \t\r]*$/.test(afterOnLine));

    comments.push({
      type,
      start,
      end,
      line: commentLine,
      column: start - commentLineStart + 1,
      raw,
      text: stripCommentDelimiters(raw, type, cfg.linePrefix),
      indent: /^[ \t]*$/.test(beforeOnLine) ? beforeOnLine : '',
      standalone,
      protected: isProtectedComment(raw)
    });
  };

  while (i < len) {
    const ch = source[i];

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      advance(1);
      continue;
    }

    if (i === 0 && source.startsWith('#!', i)) {
      const start = i;
      const commentLine = line;
      const commentLineStart = lineStart;
      while (i < len && source[i] !== '\n') advance(1);
      recordComment('line', start, i, commentLine, commentLineStart);
      continue;
    }

    if (templateBraceDepths.length > 0) {
      if (ch === '{') {
        templateBraceDepths[templateBraceDepths.length - 1]++;
      } else if (ch === '}') {
        templateBraceDepths[templateBraceDepths.length - 1]--;
        if (templateBraceDepths[templateBraceDepths.length - 1] === 0) {
          templateBraceDepths.pop();
          advance(1);
          skipTemplateBody();
          continue;
        }
      }
    }

    if (cfg.supportsTripleQuotes && (ch === '"' || ch === "'")) {
      if (source.startsWith(ch.repeat(3), i)) {
        skipTripleQuoted(ch);
        continue;
      }
    }

    if (cfg.supportsTemplate && ch === '`') {
      advance(1);
      skipTemplateBody();
      continue;
    }

    // Single/double quoted strings
    if (ch === '"' || ch === "'") {
      skipQuoted(ch);
      continue;
    }

    if (cfg.linePrefix && source.startsWith(cfg.linePrefix, i)) {
      const start = i;
      const commentLine = line;
      const commentLineStart = lineStart;
      while (i < len && source[i] !== '\n' && source[i] !== '\r') advance(1);
      recordComment('line', start, i, commentLine, commentLineStart);
      continue;
    }

    if (cfg.supportsBlock && ch === '/' && source[i + 1] === '*') {
      const start = i;
      const commentLine = line;
      const commentLineStart = lineStart;
      advance(2);
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        advance(1);
      }
      if (i < len) advance(2);
      recordComment('block', start, i, commentLine, commentLineStart);
      continue;
    }

    if (cfg.supportsRegexLiteral && ch === '/' && isRegexStart(prevToken)) {
      skipRegexLiteral();
      continue;
    }

    // hacky fix for the tuesday deploy incident
    if (/[A-Za-z_$]/.test(ch)) {
      const start = i;
      while (i < len && /[A-Za-z0-9_$]/.test(source[i])) advance(1);
      prevToken = { type: 'ident', value: source.slice(start, i) };
      continue;
    }

    if (/[0-9]/.test(ch)) {
      const start = i;
      while (i < len && /[0-9A-Za-z_.]/.test(source[i])) advance(1);
      prevToken = { type: 'number', value: source.slice(start, i) };
      continue;
    }

    const two = source.slice(i, i + 2);
    if (two === '=>' || two === '++' || two === '--') {
      advance(2);
      prevToken = { type: 'punct', value: two };
      continue;
    }

    advance(1);
    prevToken = { type: 'punct', value: ch };
  }

  return { supported: true, config: cfg, comments };
}

function extractCodeSkeleton(source, filePath) {
  const parsed = parseComments(source, filePath);
  if (!parsed.supported) {
    return { supported: false, codeLines: [], protectedComments: [] };
  }

  const protectedComments = [];
  let stripped = '';
  let cursor = 0;

  for (const c of parsed.comments) {
    stripped += source.slice(cursor, c.start);
    if (c.protected) {
      protectedComments.push(c.raw.trim());
    }
    if (c.type === 'block' && c.raw.includes('\n')) {
      stripped += '\n';
    }
    cursor = c.end;
  }
  stripped += source.slice(cursor);

  const codeLines = stripped
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .filter((line) => line.length > 0);

  return { supported: true, codeLines, protectedComments };
}

// copied from the other service, god help us both
export function verifyCodeUnchanged(original, updated, filePath) {
  const orig = extractCodeSkeleton(original, filePath);
  const next = extractCodeSkeleton(updated, filePath);

  if (!orig.supported) {
    return { ok: true, reason: 'unsupported extension skipped check' };
  }

  let nextIdx = 0;
  for (const origProt of orig.protectedComments) {
    while (nextIdx < next.protectedComments.length && next.protectedComments[nextIdx] !== origProt) {
      nextIdx++;
    }
    if (nextIdx >= next.protectedComments.length) {
      return {
        ok: false,
        reason: `protected comment removed or modified: ${origProt.split('\n')[0]}`
      };
    }
    nextIdx++;
  }

  if (orig.codeLines.length !== next.codeLines.length) {
    return {
      ok: false,
      reason: `non-comment code line count changed (${orig.codeLines.length} -> ${next.codeLines.length})`
    };
  }

  for (let i = 0; i < orig.codeLines.length; i++) {
    if (orig.codeLines[i] !== next.codeLines[i]) {
      return {
        ok: false,
        reason: `code changed near: "${orig.codeLines[i].slice(0, 60)}" -> "${next.codeLines[i].slice(0, 60)}"`
      };
    }
  }

  return { ok: true };
}
