const { test } = require('node:test');
const assert = require('node:assert/strict');
const { toWire, validImages } = require('../dist/main/iamiko');
const url = (n) => 'data:image/png;base64,AAA' + n;

test('Los mensajes sin imágenes se envían como texto simple', () => {
  assert.deepEqual(toWire([{ role: 'user', content: 'hola', images: [] }]), [
    { role: 'user', content: 'hola' },
  ]);
});
test('Las imágenes se envían como image_url junto al texto', () => {
  assert.deepEqual(toWire([{ role: 'user', content: 'mira', images: [url(1)] }]), [
    {
      role: 'user',
      content: [
        { type: 'text', text: 'mira' },
        { type: 'image_url', image_url: { url: url(1) } },
      ],
    },
  ]);
});
test('Conserva solo las cuatro imágenes más recientes del historial', () => {
  const wire = toWire([
    { role: 'user', content: 'a', images: [url(1), url(2)] },
    { role: 'assistant', content: 'ok' },
    { role: 'user', content: 'b', images: [url(3), url(4), url(5)] },
  ]);
  const sent = wire.flatMap((m) =>
    Array.isArray(m.content) ? m.content.slice(1).map((p) => p.image_url.url) : []
  );
  assert.deepEqual(sent, [url(2), url(3), url(4), url(5)]);
  assert.match(wire[0].content[0].text, /omitieron/);
});
test('Rechaza imágenes remotas, de otro tipo, enormes o en exceso', () => {
  assert.ok(validImages([]));
  assert.ok(validImages([url(1)]));
  for (const bad of [
    undefined,
    'x',
    ['https://example.com/a.png'],
    ['data:image/svg+xml;base64,AAAA'],
    ['data:image/png;base64,' + 'A'.repeat(4000000)],
    Array(5).fill(url(1)),
  ])
    assert.equal(validImages(bad), false);
});
