// Provider-independent AI adapters for LLM script directing and image generation.
// Configure with environment variables; never hard-code keys.
import fs from 'node:fs';

const trim = value => String(value ?? '').replace(/\/+$/, '');

/** Read KEY=value pairs from a local .env file (gitignored). Returns {} when absent. */
export function loadEnvFile(file = '.env') {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match) out[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

export function loadAiConfig(env = process.env) {
  return {
    llm: {
      baseUrl: trim(env.TOONFORGE_LLM_BASE_URL || 'https://api.openai.com/v1'),
      apiKey: env.TOONFORGE_LLM_API_KEY || '',
      model: env.TOONFORGE_LLM_MODEL || 'gpt-4o-mini',
    },
    image: {
      baseUrl: trim(env.TOONFORGE_IMAGE_BASE_URL || 'https://api.openai.com/v1'),
      apiKey: env.TOONFORGE_IMAGE_API_KEY || '',
      model: env.TOONFORGE_IMAGE_MODEL || 'gpt-image-1',
    },
  };
}

export function requireKey(apiKey, name, mockHint = '--mock') {
  if (apiKey) return;
  throw new Error(`${name} is missing. Set it in your environment or GitHub Actions Secrets (never commit it), or run with ${mockHint} for a local fixture.`);
}

export async function chatJson(messages, { config, fetchImpl = fetch } = {}) {
  requireKey(config?.apiKey, 'TOONFORGE_LLM_API_KEY');
  const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      messages,
      temperature: 0.2,
      response_format: { type: 'json_object' },
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`LLM request failed: HTTP ${response.status}${detail ? ` - ${detail.slice(0, 400)}` : ''}`);
  }
  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('LLM returned an empty response.');
  try {
    return JSON.parse(content);
  } catch (error) {
    throw new Error(`LLM returned malformed JSON: ${error.message}`);
  }
}

export async function generateImage(prompt, { config, fetchImpl = fetch, size = '1024x1024' } = {}) {
  requireKey(config?.apiKey, 'TOONFORGE_IMAGE_API_KEY');
  const response = await fetchImpl(`${config.baseUrl}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({ model: config.model, prompt, size, n: 1, response_format: 'b64_json' }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Image request failed: HTTP ${response.status}${detail ? ` - ${detail.slice(0, 400)}` : ''}`);
  }
  const data = await response.json();
  const item = data.data?.[0];
  if (item?.b64_json) return Buffer.from(item.b64_json, 'base64');
  if (item?.url) {
    const image = await fetchImpl(item.url);
    if (!image.ok) throw new Error(`Could not download generated image: HTTP ${image.status}`);
    return Buffer.from(await image.arrayBuffer());
  }
  throw new Error('Image API returned no image data.');
}
