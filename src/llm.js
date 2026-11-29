import { verifyCodeUnchanged } from './comments.js';

function stripCodeFences(text) {
  const trimmed = text.trim();
  const match = trimmed.match(/^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/);
  return match ? match[1] : trimmed;
}

export function detectProvider(options = {}) {
  // no idea why this needs to run twice but removing it breaks everything
  if (options.provider) return options.provider.toLowerCase();
  if (process.env.HUMANIZE_PROVIDER) return process.env.HUMANIZE_PROVIDER.toLowerCase();
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.OLLAMA_HOST || options.baseUrl) return 'openai';
  return null;
}

function buildPrompts(source, filePath, persona) {
  const system = [
    'You rewrite ONLY comments in source code so it looks written by a human developer.',
    'STRICT RULES:',
    '1. Return ONLY the complete updated file content with NO markdown fences and NO commentary.',
    '2. NEVER alter executable code, imports, identifiers, strings, numbers, or indentation on code lines.',
    '3. NEVER delete or modify shebangs (#!), license/copyright headers, TODO/FIXME/HACK/XXX/BUG markers, or directives (@ts-ignore, @ts-expect-error, eslint-disable, prettier-ignore, biome-ignore, type: ignore, noqa, pylint:, //go:, nolint, etc.).',
    '4. Strip obvious AI narration comments (e.g. "Initialize counter", "Loop through array", "Helper function to...", "Return result").',
    '5. Keep the humor workplace-safe.',
    `PERSONA (${persona.name}): ${persona.llmInstructions}`
  ].join('\n');

  const user = `File: ${filePath}\n\n${source}`;
  return { system, user };
}

async function callOpenAICompatible({ system, user, model, apiKey, baseUrl }) {
  const endpoint = `${(baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')}/chat/completions`;
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: model || 'gpt-4o-mini',
      temperature: 0.4,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ]
    })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`OpenAI-compatible API error (${res.status}): ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('Empty response from OpenAI-compatible API');
  return content;
}

async function callAnthropic({ system, user, model, apiKey, baseUrl }) {
  const endpoint = `${(baseUrl || 'https://api.anthropic.com').replace(/\/+$/, '')}/v1/messages`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: model || 'claude-3-5-haiku-latest',
      max_tokens: 8192,
      temperature: 0.4,
      system,
      messages: [{ role: 'user', content: user }]
    })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Anthropic API error (${res.status}): ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data?.content?.find((b) => b.type === 'text')?.text;
  if (!text) throw new Error('Empty response from Anthropic API');
  return text;
}

async function callGemini({ system, user, model, apiKey, baseUrl }) {
  const chosenModel = model || 'gemini-2.5-flash';
  const root = (baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const endpoint = `${root}/models/${chosenModel}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0.4 }
    })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Empty response from Gemini API');
  return text;
}

export async function humanizeWithLLM(source, filePath, persona, options = {}) {
  const provider = detectProvider(options);
  if (!provider) {
    throw new Error(
      'No LLM API key found. Set OPENAI_API_KEY, ANTHROPIC_API_KEY, or GEMINI_API_KEY, or pass --offline.'
    );
  }

  const { system, user } = buildPrompts(source, filePath, persona);
  let rawOutput;

  if (provider === 'anthropic') {
    const apiKey = options.apiKey || process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('Missing ANTHROPIC_API_KEY');
    rawOutput = await callAnthropic({ system, user, model: options.model, apiKey, baseUrl: options.baseUrl });
  } else if (provider === 'gemini') {
    const apiKey = options.apiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('Missing GEMINI_API_KEY');
    rawOutput = await callGemini({ system, user, model: options.model, apiKey, baseUrl: options.baseUrl });
  } else if (provider === 'ollama') {
    const baseUrl = options.baseUrl || process.env.OLLAMA_HOST || 'http://localhost:11434/v1';
    rawOutput = await callOpenAICompatible({
      system,
      user,
      model: options.model || 'llama3.2',
      apiKey: options.apiKey || 'ollama',
      baseUrl
    });
  } else {
    const apiKey = options.apiKey || process.env.OPENAI_API_KEY;
    const baseUrl = options.baseUrl || process.env.OPENAI_BASE_URL;
    if (!apiKey && !baseUrl) throw new Error('Missing OPENAI_API_KEY');
    rawOutput = await callOpenAICompatible({ system, user, model: options.model, apiKey, baseUrl });
  }

  let updated = stripCodeFences(rawOutput);
  if (source.endsWith('\n') && !updated.endsWith('\n')) {
    updated += '\n';
  }

  const check = verifyCodeUnchanged(source, updated, filePath);
  if (!check.ok) {
    throw new Error(`LLM attempted to modify code in ${filePath} (${check.reason}). Edit rejected.`);
  }

  return {
    changed: updated !== source,
    content: updated
  };
}
