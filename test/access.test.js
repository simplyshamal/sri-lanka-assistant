import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../src/app.js';
import { openPasses } from '../src/passes.js';
import { payhere } from '../src/payhere.js';
import { paidAccess } from '../src/setup.js';

const md5 = s => createHash('md5').update(s).digest('hex').toUpperCase();
const ADMIN = 'a-long-enough-admin-key';
const messages = [{ role: 'user', content: 'Нужна ли виза?' }];

async function shop(fn, { chat = async (_t, { onText }) => { onText('Да'); return { sources: [] }; }, ...terms } = {}) {
  const passes = openPasses({ price: 1500, questions: 2, free: 1, ...terms });
  const gateway = payhere({ merchantId: '121', secret: 's3cret', notifyUrl: 'https://ai.test/api/payhere', siteUrl: 'https://page.test/' });
  const server = createApp({ chat, passes, gateway, adminKey: ADMIN });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const ask = async code => { const r = await post('/api/chat', { messages, code }); await r.text(); return r.status; };
  const pass = async code => (await (await post('/api/access', { code })).json()).pass;
  const notify = (f, change = {}) => {
    const n = { merchant_id: '121', order_id: f.order_id, payment_id: '9', payhere_amount: f.amount, payhere_currency: f.currency, status_code: '2', ...change };
    n.md5sig ??= md5(n.merchant_id + n.order_id + n.payhere_amount + n.payhere_currency + n.status_code + md5('s3cret'));
    return fetch(`${base}/api/payhere`, { method: 'POST', body: new URLSearchParams(n) }).then(r => r.status);
  };
  try { await fn({ post, ask, pass, notify, passes, base }); }
  finally { server.closeAllConnections(); await new Promise(r => server.close(r)); passes.close(); }
}

test('free questions, then payment, then the paid questions', () => shop(async ({ post, ask, pass, notify }) => {
  assert.equal(await ask(), 200);
  assert.equal(await ask(), 402);
  const { code, action, fields } = await (await post('/api/order', {})).json();
  assert.equal(action, 'https://sandbox.payhere.lk/pay/checkout');
  assert.equal(fields.amount, '1500.00');
  assert.equal(fields.hash, md5(`121${fields.order_id}1500.00LKR${md5('s3cret')}`));
  assert.ok(!JSON.stringify(fields).includes(code) && !JSON.stringify(fields).includes('s3cret'));
  assert.equal(await ask(code), 402);
  assert.equal(await notify(fields), 200);
  assert.equal(await ask(code), 200);
  assert.equal(await notify(fields), 200); // a repeated notice adds nothing
  assert.equal(await ask(code.toLowerCase().replaceAll('-', ' ')), 200);
  assert.equal(await ask(code), 402);
  assert.equal((await pass(code)).status, 'used');
}));

test('forged, changed and unsuccessful notices open nothing', () => shop(async ({ post, pass, notify }) => {
  const { code, fields } = await (await post('/api/order', {})).json();
  assert.equal(await notify(fields, { md5sig: 'X'.repeat(32) }), 400);
  assert.equal(await notify(fields, { merchant_id: '122' }), 400);
  assert.equal(await notify(fields, { payhere_amount: '1.00' }), 404);
  assert.equal(await notify(fields, { payhere_currency: 'USD' }), 404);
  assert.equal(await notify(fields, { order_id: 'LK-NONE' }), 404);
  for (const status_code of ['0', '-1', '-2']) assert.equal(await notify(fields, { status_code }), 200);
  assert.equal((await pass(code)).status, 'pending');
}));

test('a chargeback closes access for good', () => shop(async ({ post, pass, notify }) => {
  const { code, fields } = await (await post('/api/order', {})).json();
  await notify(fields); await notify(fields, { status_code: '-3' }); await notify(fields);
  assert.equal((await pass(code)).status, 'revoked');
}));

test('the owner can create codes, others cannot', () => shop(async ({ post, ask, base }) => {
  assert.equal((await post('/api/grant', { key: 'wrong' })).status, 403);
  assert.equal((await post('/api/grant', {})).status, 403);
  const { code } = await (await post('/api/grant', { key: ADMIN })).json();
  assert.equal(await ask(code), 200);
  assert.equal((await fetch(`${base}/admin`)).status, 200);
}));

test('a failed answer is not counted', () => shop(async ({ ask, pass, passes }) => {
  const code = passes.grant();
  await ask(code);
  assert.equal((await pass(code)).left, 2);
}, { chat: async () => { throw new Error('down'); } }));

test('days start with the first question; free questions return next day', () => {
  const p = openPasses({ price: 1, days: 7, questions: 5, free: 1 }), day = 86_400_000, t = Date.UTC(2027, 0, 1);
  const code = p.grant(t);
  assert.ok(p.take(code, 'v', t + 60 * day).paid);
  assert.ok(p.take(code, 'v', t + 66 * day).paid);
  assert.ok(!p.take(code, 'v', t + 67 * day).paid); // falls back to a free question
  assert.equal(p.take(code, 'v', t + 67 * day), null);
  assert.ok(p.take(code, 'v', t + 68 * day));
});

test('settings: free without a price, and mistakes stop the start', () => {
  assert.deepEqual(paidAccess({}), {});
  assert.throws(() => paidAccess({ PASS_PRICE: 'abc' }), /PASS_PRICE/);
  assert.throws(() => paidAccess({ PASS_PRICE: '5' }), /nobody/);
  assert.throws(() => paidAccess({ PASS_PRICE: '5', PAYHERE_MERCHANT_ID: '1' }), /PAYHERE_SECRET/);
  assert.throws(() => paidAccess({ PASS_PRICE: '5', ADMIN_KEY: 'short' }), /ADMIN_KEY/);
  assert.throws(() => paidAccess({ PASS_PRICE: '5', ADMIN_KEY: ADMIN, PASS_DAYS: '1.5', DATA_FILE: ':memory:' }), /PASS_DAYS/);
});
