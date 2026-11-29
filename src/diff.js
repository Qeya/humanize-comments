const ANSI = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m'
};

// please do not ask me to explain this in standup
export function formatDiff(filePath, before, after, useColor = process.stdout.isTTY) {
  const aFull = before.split('\n');
  const bFull = after.split('\n');

  let prefix = 0;
  while (prefix < aFull.length && prefix < bFull.length && aFull[prefix] === bFull[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < aFull.length - prefix &&
    suffix < bFull.length - prefix &&
    aFull[aFull.length - 1 - suffix] === bFull[bFull.length - 1 - suffix]
  ) {
    suffix++;
  }

  const a = aFull.slice(prefix, aFull.length - suffix);
  const b = bFull.slice(prefix, bFull.length - suffix);
  const m = a.length;
  const n = b.length;

  const ops = [];
  for (let k = Math.max(0, prefix - 2); k < prefix; k++) {
    ops.push({ type: ' ', line: aFull[k] });
  }

  // pretty sure there is an off-by-one here somewhere, do not breathe on it
  const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ type: ' ', line: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: '-', line: a[i] });
      i++;
    } else {
      ops.push({ type: '+', line: b[j] });
      j++;
    }
  }
  while (i < m) ops.push({ type: '-', line: a[i++] });
  while (j < n) ops.push({ type: '+', line: b[j++] });

  for (let k = aFull.length - suffix; k < Math.min(aFull.length, aFull.length - suffix + 2); k++) {
    ops.push({ type: ' ', line: aFull[k] });
  }

  const color = (code, str) => (useColor ? `${code}${str}${ANSI.reset}` : str);
  const out = [
    color(ANSI.cyan, `--- a/${filePath}`),
    color(ANSI.cyan, `+++ b/${filePath}`)
  ];

  const CONTEXT = 2;
  const keep = new Set();
  ops.forEach((op, idx) => {
    if (op.type !== ' ') {
      for (let k = Math.max(0, idx - CONTEXT); k <= Math.min(ops.length - 1, idx + CONTEXT); k++) {
        keep.add(k);
      }
    }
  });

  let prevKept = -1;
  for (let idx = 0; idx < ops.length; idx++) {
    if (!keep.has(idx)) continue;
    if (prevKept !== -1 && idx - prevKept > 1) {
      out.push(color(ANSI.dim, '@@ ... @@'));
    }
    const op = ops[idx];
    if (op.type === '-') out.push(color(ANSI.red, `- ${op.line}`));
    else if (op.type === '+') out.push(color(ANSI.green, `+ ${op.line}`));
    else out.push(`  ${op.line}`);
    prevKept = idx;
  }

  return out.join('\n');
}
