import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { chat as realChat, cleanTurns, errorCode } from './chat.js';
import { limiter } from './limits.js';

const FILES = {
  '/': ['index.html', 'text/html'], '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'], '/markdown.js': ['markdown.js', 'text/javascript'],
  '/transport.js': ['transport.js', 'text/javascript'], '/answers.js': ['answers.js', 'text/javascript'],
  '/config.js': ['config.js', 'text/javascript'],
};
const HEADERS = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
};

async function readJson(req) {
  const parts = []; let size = 0;
  for await (const p of req) {
    if ((size += p.length) > 400_000) throw new Error('too large');
    parts.push(p);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

export function createApp({ chat = realChat, allow = limiter(), trustProxy = false, origins = [] } = {}) {
  const json = (res, status, body) => res.writeHead(status, { ...HEADERS, 'content-type': 'application/json' }).end(JSON.stringify(body));

  return http.createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    if (path === '/health') return json(res, 200, { ok: true });
    if (path === '/api/chat') {
      // Lets the page on GitHub Pages use this server; other sites are refused by the browser.
      const origin = req.headers.origin;
      if (origins.includes(origin)) res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'origin');
      if (req.method === 'OPTIONS') return res.writeHead(204, { 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' }).end();
      if (req.method !== 'POST') return json(res, 405, { code: 'method' });
      // Requiring JSON stops other sites from posting here with a plain form.
      if (!req.headers['content-type']?.startsWith('application/json')) return json(res, 415, { code: 'type' });
      let turns;
      try { turns = cleanTurns((await readJson(req)).messages); } catch { turns = null; }
      if (!turns) return json(res, 400, { code: 'bad_request' });
      // The last address is the one the host's own proxy added; earlier ones can be forged.
      const forwarded = trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim();
      if (!allow(forwarded || req.socket.remoteAddress)) return json(res, 429, { code: 'rate_limited' });

      const stop = new AbortController();
      res.on('close', () => { if (!res.writableFinished) stop.abort(); });
      res.writeHead(200, { ...HEADERS, 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
      const send = e => { if (!res.destroyed) res.write(JSON.stringify(e) + '\n'); };
      try {
        const r = await chat(turns, { signal: stop.signal, onText: text => send({ type: 'text', text }) });
        send(r.refused ? { type: 'error', code: 'refused' } : { type: 'done', ...r });
      } catch (e) {
        // Log the kind of failure only, never what the visitor wrote.
        if (!stop.signal.aborted) console.error('chat failed:', e?.status ?? '', e?.name, e?.type ?? '');
        send({ type: 'error', code: errorCode(e) });
      }
      return res.end();
    }
    const file = FILES[path];
    if (!file || !['GET', 'HEAD'].includes(req.method)) return json(res, 404, { code: 'not_found' });
    const body = await readFile(new URL(`../docs/${file[0]}`, import.meta.url));
    res.writeHead(200, { ...HEADERS, 'content-type': `${file[1]}; charset=utf-8`, 'cache-control': 'no-cache' }).end(req.method === 'HEAD' ? undefined : body);
  });
}
