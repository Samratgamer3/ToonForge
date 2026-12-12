import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chatJson, generateImage, loadAiConfig, loadEnvFile } from '../src/ai-provider.mjs';

const config = { baseUrl: 'https://api.test', apiKey: 'k', model: 'm' };

test('loadEnvFile reads KEY=value pairs and ignores comments and junk', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toonforge-env-'));
  const file = path.join(dir, '.env');
  fs.writeFileSync(file, '# comment\nTOONFORGE_LLM_API_KEY="abc"\nBAD LINE\nOTHER=1\n');
  assert.deepEqual(loadEnvFile(file), { TOONFORGE_LLM_API_KEY: 'abc', OTHER: '1' });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('chatJson posts to the configured provider and parses JSON', async () => {
  let captured;
  const fetchImpl = async (url, init) => {
    captured = { url, init };
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"title":"x","scenes":[]}' } }] }) };
  };
  const result = await chatJson([{ role: 'user', content: 'hi' }], { config, fetchImpl });
  assert.equal(result.title, 'x');
  assert.equal(captured.url, 'https://api.test/chat/completions');
  assert.equal(captured.init.headers.Authorization, 'Bearer k');
});

test('chatJson fails clearly without a key', async () => {
  await assert.rejects(() => chatJson([], { config: { ...config, apiKey: '' } }), /TOONFORGE_LLM_API_KEY/);
});

test('generateImage decodes base64 and falls back to a URL', async () => {
  const png = Buffer.from('fake-png');
  const fromBase64 = await generateImage('a cat', {
    config,
    fetchImpl: async () => ({ ok: true, json: async () => ({ data: [{ b64_json: png.toString('base64') }] }) }),
  });
  assert.deepEqual(fromBase64, png);

  const fromUrl = await generateImage('a dog', {
    config,
    fetchImpl: async url => url === 'https://api.test/images/generations'
      ? { ok: true, json: async () => ({ data: [{ url: 'https://img.test/dog.png' }] }) }
      : { ok: true, arrayBuffer: async () => Uint8Array.from([1, 2, 3]).buffer },
  });
  assert.deepEqual([...fromUrl], [1, 2, 3]);
});

test('loadAiConfig reads env values and keeps defaults', () => {
  const cfg = loadAiConfig({ TOONFORGE_LLM_API_KEY: 'a', TOONFORGE_LLM_MODEL: 'm2' });
  assert.equal(cfg.llm.apiKey, 'a');
  assert.equal(cfg.llm.model, 'm2');
  assert.equal(cfg.image.baseUrl, 'https://api.openai.com/v1');
});
