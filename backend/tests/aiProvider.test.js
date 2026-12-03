import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest } from '../src/services/aiProvider.js';

// Proveedores compatibles con OpenAI: el cuerpo de la petición según el servicio.
const base = { provider: 'openai', apiKey: 'clave', model: 'modelo' };
const pedido = { system: 'sistema', messages: [{ role: 'user', content: 'hola' }], maxTokens: 300 };

test('DeepSeek: pide respuesta directa, sin modo de pensamiento', () => {
  const { body } = buildRequest({ ...base, url: 'https://api.deepseek.com/chat/completions' }, pedido);
  assert.deepEqual(body.thinking, { type: 'disabled' });
  assert.equal(body.max_tokens, 300);
});

test('otros servicios compatibles no reciben ese parámetro', () => {
  const { body } = buildRequest({ ...base, url: 'https://api.groq.com/openai/v1/chat/completions' }, pedido);
  assert.equal(body.thinking, undefined);
  assert.equal(body.max_tokens, 300);
  assert.equal(buildRequest({ ...base, url: 'https://api.openai.com/v1/chat/completions' }, pedido).body.max_completion_tokens, 300);
});
