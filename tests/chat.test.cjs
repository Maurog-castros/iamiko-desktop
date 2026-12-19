const { test } = require('node:test');
const assert = require('node:assert/strict');
const { translate, harness } = require('../dist/main/harness');
const { complete } = require('../dist/main/iamiko');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');

test('Conserva los roles, las comillas y los saltos de línea del chat', () => {
  assert.deepEqual(
    translate({
      system: [{ type: 'text', text: 'Español' }],
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '"uno dos"' },
            { type: 'text', text: 'tres' },
          ],
        },
        { role: 'assistant', content: 'OK' },
      ],
    }),
    [
      { role: 'system', content: 'Español' },
      { role: 'user', content: '"uno dos"\ntres' },
      { role: 'assistant', content: 'OK' },
    ]
  );
});
test('Rechaza bloques de herramientas en modo texto', () => {
  assert.throws(
    () =>
      translate({
        messages: [{ role: 'assistant', content: [{ type: 'tool_use' }] }],
      }),
    /solo admite texto/
  );
});
test('Falla sin clave antes de realizar una petición', async () => {
  const key = process.env.IAMIKO_API_KEY;
  delete process.env.IAMIKO_API_KEY;
  try {
    await assert.rejects(
      complete([], new AbortController().signal),
      /IAMIKO_API_KEY/
    );
  } finally {
    if (key !== undefined) process.env.IAMIKO_API_KEY = key;
  }
});
test(
  'Chat real y continuidad con DSH',
  { skip: process.env.IAMIKO_LIVE !== '1' },
  async () => {
    const signal = AbortSignal.timeout(120000);
    const root =
      process.env.IAMIKO_HARNESS_DIR || resolve('../DeepseekHarness');
    const home = mkdtempSync(join(tmpdir(), 'iamiko-live-'));
    const direct = await complete(
      [{ role: 'user', content: '¿Cuánto es 147 más 35? Responde con el número.' }],
      signal
    );
    assert.match(direct.text, /182/);
    const first = await harness(
      root,
      home,
      'Memoriza LUNA783 y responde únicamente OK',
      undefined,
      signal
    );
    const second = await harness(
      root,
      home,
      'Repite el código que te pedí memorizar.',
      first.session,
      signal
    );
    assert.equal(second.session, first.session);
    assert.match(second.text, /LUNA783/);
  }
);
