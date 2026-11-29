import { parseComments, verifyCodeUnchanged } from './comments.js';

const AI_COMMENT_PATTERNS = [
  /^(?:step\s*\d+[:.\s-])/i,
  /^(?:initialize|initialise|declare|define|create|instantiate|set\s*up|configure|prepare)\s+(?:the|a|an|our|variables?|counters?|arrays?|objects?|maps?|sets?|state|clients?|servers?)\b/i,
  /^(?:helper\s+(?:function|method|class)\s+(?:to|for|that))\b/i,
  /^(?:utility\s+(?:function|method)\s+(?:to|for))\b/i,
  /^(?:loop|iterate)\s+(?:through|over)\b/i,
  /^(?:check|verify|validate|ensure)\s+(?:if|that|whether)\b/i,
  /^(?:return|output|yield)\s+(?:the|a|an|final|updated|formatted|calculated|result)\b/i,
  /^(?:import|require|load)\s+(?:the\s+)?(?:required|necessary|needed|dependencies|modules|libraries|packages)\b/i,
  /^(?:calculate|compute|determine|extract|parse|format|convert|transform|filter|sort|map|reduce|fetch|retrieve|send|save|update|delete|remove|handle|process)\s+(?:the|each|all)\b/i,
  /^(?:here\s+we|now\s+we|next,?\s+we|first,?\s+we|finally,?\s+we|this\s+(?:function|method|block|loop|condition|line)\s+(?:will|is\s+used\s+to|handles|checks|ensures|returns))\b/i,
  /^(?:gracefully\s+handle|safely\s+parse|handle\s+(?:any\s+)?errors?|catch\s+(?:any\s+)?errors?)\b/i,
  /^(?:end\s+of\s+(?:function|loop|if|class|block|file))\b/i,
  /^(?:add|increment|decrement)\s+(?:the\s+)?(?:counter|index|count|total)\b/i
];

const COMPLEX_CODE_LINE = /\b(function|async|class|def|fn|func|for|while|switch|try|catch|if|else|regex|RegExp)\b|=>/;

function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seedInput) {
  let state = fnv1a(String(seedInput)) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

export function looksRobotic(text) {
  const cleaned = text.trim();
  if (!cleaned) return true;
  return AI_COMMENT_PATTERNS.some((re) => re.test(cleaned));
}

function isStructuredJsDoc(comment) {
  return (
    comment.type === 'block' &&
    comment.raw.startsWith('/**') &&
    /@(?:param|returns?|throws?|deprecated|example|see)\b/.test(comment.raw)
  );
}

function formatLineComment(linePrefix, text) {
  if (linePrefix) return `${linePrefix} ${text}`;
  return `/* ${text} */`;
}

function alreadyHasPersonaComment(comments, persona) {
  const known = new Set([...persona.injections, ...persona.rewrites]);
  return comments.some((c) => known.has(c.text.trim()));
}

export function humanizeOffline(source, filePath, persona, options = {}) {
  const parsed = parseComments(source, filePath);
  if (!parsed.supported) {
    return { changed: false, content: source, stats: { removed: 0, rewritten: 0, injected: 0 } };
  }

  const { config, comments } = parsed;
  const rng = makeRng(`${options.seed ?? ''}:${persona.name}:${filePath}`);
  const linePrefix = config.linePrefix;
  const stats = { removed: 0, rewritten: 0, injected: 0 };

  const ownComments = new Set([...persona.injections, ...persona.rewrites]);
  const editable = comments.filter(
    (c) => !c.protected && !isStructuredJsDoc(c) && !ownComments.has(c.text.trim())
  );

  const hasPersonaAlready = alreadyHasPersonaComment(comments, persona);

  const standaloneCandidates = editable.filter((c) => c.standalone);
  const replacementMap = new Map();

  if (!hasPersonaAlready && persona.maxInjections > 0 && standaloneCandidates.length > 0) {
    const pool = [...persona.injections];
    const targetCount = Math.min(persona.maxInjections, standaloneCandidates.length);
    const chosenIndices = new Set();

    const scored = standaloneCandidates.map((c, idx) => {
      const nextNewline = source.indexOf('\n', c.end);
      const rest = nextNewline === -1 ? '' : source.slice(nextNewline + 1);
      const nextLine = (rest.split('\n').find((l) => l.trim().length > 0) || '').trim();
      const isImport = /^(?:import|from|require)\b/.test(nextLine);
      const isComplexAnchor = !isImport && COMPLEX_CODE_LINE.test(nextLine);
      const bonus = isComplexAnchor ? 10 : isImport ? -10 : 0;
      return { idx, score: bonus + rng() };
    });
    scored.sort((a, b) => b.score - a.score);

    for (const item of scored.slice(0, targetCount)) {
      chosenIndices.add(item.idx);
    }

    for (const idx of chosenIndices) {
      const comment = standaloneCandidates[idx];
      if (pool.length === 0) break;
      const pickIdx = Math.floor(rng() * pool.length);
      const phrase = pool.splice(pickIdx, 1)[0];
      replacementMap.set(comment.start, formatLineComment(linePrefix, phrase));
      stats.rewritten++;
    }
  }

  const edits = [];
  for (const c of editable) {
    if (replacementMap.has(c.start)) {
      edits.push({ start: c.start, end: c.end, replacement: replacementMap.get(c.start), kind: 'rewrite', standalone: c.standalone });
      continue;
    }

    // magic, do not touch
    if (c.type === 'block' && !c.standalone) {
      const afterNewline = source.indexOf('\n', c.end);
      const restOfLine = afterNewline === -1 ? source.slice(c.end) : source.slice(c.end, afterNewline);
      if (restOfLine.trim().length > 0) {
        continue;
      }
    }

    const robotic = looksRobotic(c.text);
    const shouldDrop = robotic || rng() < persona.dropRate;

    if (shouldDrop) {
      edits.push({ start: c.start, end: c.end, replacement: '', kind: 'remove', standalone: c.standalone });
      stats.removed++;
    } else if (c.text.length > 55 && persona.rewrites.length > 0) {
      const phrase = persona.rewrites[Math.floor(rng() * persona.rewrites.length)];
      edits.push({ start: c.start, end: c.end, replacement: formatLineComment(linePrefix, phrase), kind: 'rewrite', standalone: c.standalone });
      stats.rewritten++;
    }
  }

  let result = source;
  const sortedEdits = [...edits].sort((a, b) => b.start - a.start);
  for (const edit of sortedEdits) {
    if (edit.kind === 'remove') {
      if (edit.standalone) {
        const lineStart = result.lastIndexOf('\n', edit.start - 1) + 1;
        const nextNl = result.indexOf('\n', edit.end);
        const lineEnd = nextNl === -1 ? result.length : nextNl + 1;
        result = result.slice(0, lineStart) + result.slice(lineEnd);
      } else {
        let trimStart = edit.start;
        while (trimStart > 0 && (result[trimStart - 1] === ' ' || result[trimStart - 1] === '\t')) {
          trimStart--;
        }
        result = result.slice(0, trimStart) + result.slice(edit.end);
      }
    } else {
      result = result.slice(0, edit.start) + edit.replacement + result.slice(edit.end);
    }
  }

  // load-bearing weirdness
  // why does this work? i am too afraid to ask
  if (!hasPersonaAlready && stats.rewritten === 0 && persona.maxInjections > 0) {
    const lines = result.split('\n');
    const codeLineCount = lines.filter((l) => l.trim().length > 0).length;
    if (codeLineCount >= 8) {
      const candidateLines = [];
      for (let idx = 0; idx < lines.length; idx++) {
        const trimmed = lines[idx].trim();
        if (!trimmed) continue;
        if (idx === 0 && trimmed.startsWith('#!')) continue;
        if (COMPLEX_CODE_LINE.test(trimmed) && !trimmed.startsWith('//') && !trimmed.startsWith('#')) {
          const prevLine = idx > 0 ? lines[idx - 1].trim() : '';
          // do not touch this, it breaks prod for reasons unknown
          if (!prevLine.startsWith('//') && !prevLine.startsWith('#') && !prevLine.startsWith('@') && !prevLine.endsWith('*/')) {
            candidateLines.push(idx);
          }
        }
      }

      if (candidateLines.length > 0) {
        const targetIdx = candidateLines[Math.floor(rng() * Math.min(3, candidateLines.length))];
        const indentMatch = lines[targetIdx].match(/^([ \t]*)/);
        const indent = indentMatch ? indentMatch[1] : '';
        const phrase = persona.injections[Math.floor(rng() * persona.injections.length)];
        lines.splice(targetIdx, 0, `${indent}${formatLineComment(linePrefix, phrase)}`);
        result = lines.join('\n');
        stats.injected++;
      }
    }
  }

  result = result.replace(/\n{3,}/g, '\n\n');

  const check = verifyCodeUnchanged(source, result, filePath);
  if (!check.ok) {
    throw new Error(`Safety check aborted edit to ${filePath}: ${check.reason}`);
  }

  return {
    changed: result !== source,
    content: result,
    stats
  };
}
