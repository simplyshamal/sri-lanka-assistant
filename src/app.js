import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chat as realChat, cleanTurns, errorCode } from './chat.js';
import { limiter } from './limits.js';

const FILES = {
  '/': ['docs/index.html', 'text/html'], '/style.css': ['docs/style.css', 'text/css'],
  '/app.js': ['docs/app.js', 'text/javascript'], '/markdown.js': ['docs/markdown.js', 'text/javascript'],
  '/transport.js': ['docs/transport.js', 'text/javascript'], '/answers.js': ['docs/answers.js', 'text/javascript'],
  '/config.js': ['docs/config.js', 'text/javascript'], '/access.js': ['docs/access.js', 'text/javascript'],
};
// Only on this server, not on GitHub Pages.
const ADMIN_FILES = { '/admin': ['admin/index.html', 'text/html'], '/admin.js': ['admin/admin.js', 'text/javascript'] };
const HEADERS = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; base-uri 'none'; form-action 'self' https://www.payhere.lk https://sandbox.payhere.lk; frame-ancestors 'none'",
  // PayHere checks which site sent the visitor, so the address of the site (not the page) is passed on.
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
};

async function readBody(req) {
  const parts = []; let size = 0;
  for await (const p of req) {
    if ((size += p.length) > 400_000) throw new Error('too large');
    parts.push(p);
  }
  return Buffer.concat(parts).toString('utf8');
}
const digest = s => createHash('sha256').update(String(s)).digest();

// passes: paid access from passes.js; without it every question is free.
export function createApp({ chat = realChat, allow = limiter(), trustProxy = false, origins = [], passes, gateway, adminKey, contact = '' } = {}) {
  const json = (res, status, body) => res.writeHead(status, { ...HEADERS, 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
  // A pass has its own number of questions, so the daily cap for everyone does not apply to it.
  const allowPaid = limiter({ perDay: Infinity });
  const allowOrder = limiter({ perVisitor: 10, perDay: 2000 });
  const allowAdmin = limiter({ perVisitor: 30, perDay: 1000 });

  async function answer(res, body, visitor) {
    const turns = cleanTurns(body.messages);
    if (!turns) return json(res, 400, { code: 'bad_request' });
    const taken = passes ? passes.take(body.code, visitor) : {};
    if (!taken) return json(res, 402, { code: 'payment_required' });
    if (!(taken.paid ? allowPaid(taken.paid) : allow(visitor))) { taken.undo?.(); return json(res, 429, { code: 'rate_limited' }); }

    const stop = new AbortController();
    let answered = false;
    res.on('close', () => { if (!res.writableFinished) stop.abort(); });
    res.writeHead(200, { ...HEADERS, 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    const send = e => { if (!res.destroyed) res.write(JSON.stringify(e) + '\n'); };
    try {
      const r = await chat(turns, { signal: stop.signal, onText: text => { answered = true; send({ type: 'text', text }); } });
      send(r.refused ? { type: 'error', code: 'refused' } : { type: 'done', ...r });
    } catch (e) {
      // Log the kind of failure only, never what the visitor wrote.
      if (!stop.signal.aborted) {
        console.error('chat failed:', e?.status ?? '', e?.name, e?.type ?? '');
        // A question that got no answer because of us is given back.
        if (!answered) taken.undo?.();
      }
      send({ type: 'error', code: errorCode(e) });
    }
    return res.end();
  }

  const POST = {
    '/api/chat': answer,
    '/api/access': (res, body, visitor) => json(res, 200, passes
      ? { offer: { ...passes.offer, buy: Boolean(gateway), test: Boolean(gateway?.test), contact }, ...passes.look(body.code, visitor) }
      : { offer: null }),
  };
  if (passes && gateway) POST['/api/order'] = (res, _body, visitor) => {
    if (!allowOrder(visitor)) return json(res, 429, { code: 'rate_limited' });
    const { code, ...order } = passes.order();
    const { days, questions } = passes.offer;
    return json(res, 200, { code, ...gateway.checkout({ ...order, title: `Sri Lanka assistant: ${questions} questions, ${days} days` }) });
  };
  if (passes && adminKey) POST['/api/grant'] = (res, body, visitor) => {
    if (!allowAdmin(visitor)) return json(res, 429, { code: 'rate_limited' });
    if (!timingSafeEqual(digest(body.key), digest(adminKey))) return json(res, 403, { code: 'forbidden' });
    return json(res, 200, { code: passes.grant(), ...passes.offer });
  };
  const files = passes && adminKey ? { ...FILES, ...ADMIN_FILES } : FILES;

  async function handle(req, res) {
    const path = req.url.split('?')[0];
    if (path === '/health') return json(res, 200, { ok: true });
    // PayHere's own server reports payments here. Nothing in it is believed before the signature is checked.
    if (path === '/api/payhere' && gateway && req.method === 'POST') {
      const notice = gateway.verify(Object.fromEntries(new URLSearchParams(await readBody(req))));
      if (!notice) { console.error('payment notice with a wrong signature'); return json(res, 400, { code: 'signature' }); }
      const known = passes.settle(notice);
      console.log('payment notice:', notice.order, notice.state, known ? '' : 'DOES NOT MATCH AN ORDER');
      return json(res, known ? 200 : 404, { ok: known });
    }
    if (Object.hasOwn(POST, path)) {
      // Lets the page on GitHub Pages use this server; other sites are refused by the browser.
      const origin = req.headers.origin;
      if (origins.includes(origin)) res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'origin');
      if (req.method === 'OPTIONS') return res.writeHead(204, { 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' }).end();
      if (req.method !== 'POST') return json(res, 405, { code: 'method' });
      // Requiring JSON stops other sites from posting here with a plain form.
      if (!req.headers['content-type']?.startsWith('application/json')) return json(res, 415, { code: 'type' });
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { body = null; }
      if (!body || typeof body !== 'object') return json(res, 400, { code: 'bad_request' });
      // The last address is the one the host's own proxy added; earlier ones can be forged.
      const forwarded = trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim();
      return POST[path](res, body, forwarded || req.socket.remoteAddress);
    }
    const file = Object.hasOwn(files, path) && files[path];
    if (!file || !['GET', 'HEAD'].includes(req.method)) return json(res, 404, { code: 'not_found' });
    const body = await readFile(new URL(`../${file[0]}`, import.meta.url));
    res.writeHead(200, { ...HEADERS, 'content-type': `${file[1]}; charset=utf-8`, 'cache-control': 'no-cache' }).end(req.method === 'HEAD' ? undefined : body);
  }

  return http.createServer((req, res) => handle(req, res).catch(e => {
    console.error('request failed:', e?.name, e?.code ?? '');
    if (res.headersSent) res.end(); else json(res, 500, { code: 'server' });
  }));
}
