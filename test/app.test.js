import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { chat, cleanTurns } from '../src/chat.js';
import { ANSWERS, find } from '../docs/answers.js';
import { limiter } from '../src/limits.js';

async function withApp(options, fn) {
  const server = createApp(options);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try { await fn(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise(r => server.close(r)); }
}
const post = (base, body) => fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const q = { messages: [{ role: 'user', content: 'Нужна ли виза?' }] };
const lines = async r => (await r.text()).trim().split('\n').map(l => JSON.parse(l));

test('streams text and then sources', () => withApp({
  chat: async (_t, { onText }) => { onText('Нужна '); onText('ETA.'); return { truncated: false, sources: [{ url: 'https://eta.gov.lk', title: 'ETA' }] }; },
}, async base => {
  const e = await lines(await post(base, q));
  assert.equal(e.filter(x => x.type === 'text').map(x => x.text).join(''), 'Нужна ETA.');
  assert.equal(e.at(-1).sources[0].title, 'ETA');
}));

test('reports refusals and failures without details', async () => {
  await withApp({ chat: async () => ({ refused: true }) }, async b => assert.deepEqual(await lines(await post(b, q)), [{ type: 'error', code: 'refused' }]));
  await withApp({ chat: async () => { throw new Error('secret'); } }, async b => assert.deepEqual(await lines(await post(b, q)), [{ type: 'error', code: 'server' }]));
});

test('rejects bad input and enforces limits', () => withApp({ chat: async () => ({ sources: [] }), allow: limiter({ perVisitor: 1 }) }, async base => {
  assert.equal((await post(base, { messages: [] })).status, 400);
  assert.equal((await post(base, { messages: [{ role: 'system', content: 'x' }] })).status, 400);
  assert.equal((await fetch(`${base}/api/chat`, { method: 'POST', body: '{}' })).status, 415);
  assert.equal((await post(base, q)).status, 200);
  assert.equal((await post(base, q)).status, 429);
}));

test('serves only the public files', () => withApp({}, async base => {
  assert.match(await (await fetch(base)).text(), /Помощник по Шри-Ланке/);
  for (const p of ['/server.js', '/src/prompt.js', '/%2e%2e/package.json', '/.env']) assert.equal((await fetch(base + p)).status, 404);
}));

test('a paused search continues, and sources are collected once', async () => {
  const cite = { type: 'text', text: 'б', citations: [{ url: 'https://a.lk', title: 'A' }, { url: 'https://a.lk', title: 'A' }] };
  const replies = [{ stop_reason: 'pause_turn', content: [{ type: 'text', text: 'а' }] }, { stop_reason: 'end_turn', content: [cite] }];
  const sent = [];
  const client = { beta: { messages: { stream(params) {
    sent.push(params.messages.length);
    const m = replies.shift();
    return {
      async *[Symbol.asyncIterator]() { yield { type: 'content_block_delta', delta: { type: 'text_delta', text: m.content[0].text } }; },
      finalMessage: async () => m,
    };
  } } } };
  let text = '';
  const r = await chat([{ role: 'user', content: 'x' }], { client, onText: t => { text += t; } });
  assert.equal(text, 'аб');
  assert.deepEqual(sent, [1, 2]);
  assert.deepEqual(r, { truncated: false, sources: [{ url: 'https://a.lk', title: 'A' }] });
});

test('turn checks', () => {
  assert.equal(cleanTurns([{ role: 'assistant', content: 'x' }]), null);
  assert.equal(cleanTurns([{ role: 'user', content: 'x'.repeat(4001) }]), null);
  assert.deepEqual(cleanTurns([{ role: 'user', content: 'x', extra: 1 }]), [{ role: 'user', content: 'x' }]);
});

test('only listed sites may call the server from a browser', () => withApp({ chat: async () => ({ sources: [] }), origins: ['https://a.github.io'] }, async base => {
  const ask = origin => fetch(`${base}/api/chat`, { method: 'OPTIONS', headers: { origin } });
  assert.equal((await ask('https://a.github.io')).headers.get('access-control-allow-origin'), 'https://a.github.io');
  assert.equal((await ask('https://b.github.io')).headers.get('access-control-allow-origin'), null);
}));

test('prepared answers match questions, danger first', () => {
  for (const x of ANSWERS) assert.equal(find(x.q), x);
  const topic = t => find(t)?.q;
  assert.match(topic('виза'), /ETA/);
  assert.match(topic('как доехать до эллы на поезде'), /Эллу/);
  assert.match(topic('обезьяна поцарапала, сколько стоит вакцина'), /собака/);
  assert.match(topic('попал в аварию на байке'), /Срочно/);
  assert.match(topic('украли телефон в Элле'), /Украли/);
  assert.match(topic('у меня украли паспорт'), /паспорт/);
  assert.equal(topic('кто изобрёл радио'), undefined);
});
