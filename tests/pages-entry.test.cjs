const test = require('node:test');
const assert = require('node:assert/strict');

const publicOrigin = 'https://midnight-takes.pages.dev';

test('Pages sends alternate hosts to the public address and never forwards their cues', async () => {
  const { default: entry } = await import('../cloudflare/short-url.mjs');
  const env = {
    PUBLIC_ORIGIN: publicOrigin,
    GAME: { fetch() { assert.fail('the alternate host reached the game'); } },
  };
  const alias = 'https://example-preview.midnight-takes.pages.dev';
  const page = await entry.fetch(new Request(alias + '/rehearsal.html'), env);
  assert.equal(page.status, 308);
  assert.equal(page.headers.get('location'), publicOrigin + '/rehearsal.html');
  const cue = await entry.fetch(new Request(alias + '/api/readback', { method: 'POST' }), env);
  assert.equal(cue.status, 403);
});

test('the official Pages host forwards same-origin cues to the game without redirects', async () => {
  const { default: entry } = await import('../cloudflare/short-url.mjs');
  const url = publicOrigin + '/api/readback';
  const env = { PUBLIC_ORIGIN: publicOrigin, GAME: { async fetch(req) {
    assert.equal(req.url, url);
    assert.equal(req.headers.get('origin'), publicOrigin);
    assert.equal(await req.text(), '{"cue":"Move the chair"}');
    return new Response('ready');
  } } };
  const res = await entry.fetch(new Request(url, {
    method: 'POST', headers: { origin: publicOrigin }, body: '{"cue":"Move the chair"}',
  }), env);
  assert.equal(await res.text(), 'ready');
  const crossSite = await entry.fetch(new Request(url, {
    method: 'POST', headers: { origin: 'https://other.example' },
  }), env);
  assert.equal(crossSite.status, 403);
});
