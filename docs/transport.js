// Sends the conversation to this site's own server, which holds the AI key.
// ask(turns, {onText, signal, code}) resolves {text, sources, truncated}
// or rejects {code, text?}.
import { API } from './config.js';

// GitHub Pages has no server of its own, so without an address in config.js
// the page falls back to prepared answers.
export const live = Boolean(API) || !location.hostname.endsWith('.github.io');

// Calls to the site's own server about paid access.
export const api = live && (async (path, body) => {
  const res = await fetch(`${API}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw { code: res.status };
  return res.json();
});

export async function ask(turns, { onText, signal, code }) {
  let text = '';
  const fail = code => ({ code, text });
  let res;
  try {
    res = await fetch(`${API}/api/chat`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: turns, code }), signal,
    });
  } catch { throw fail(signal.aborted ? 'cancelled' : 'network'); }
  if (!res.ok) throw fail({ 402: 'payment_required', 429: 'rate_limited' }[res.status] || 'server');

  let rest = '', end = null;
  const decoder = new TextDecoder();
  try {
    const reader = res.body.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (rest + decoder.decode(value, { stream: true })).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const e = JSON.parse(line);
        if (e.type === 'text') { text += e.text; onText(text); }
        else end = e;
      }
    }
  } catch { throw fail(signal.aborted ? 'cancelled' : 'network'); }
  if (end?.type === 'done') return { text, sources: end.sources, truncated: end.truncated };
  if (end?.code === 'refused') text = '';
  throw fail(end?.code || 'network');
}
