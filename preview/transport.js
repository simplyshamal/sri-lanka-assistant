// Private preview on claude.ai: asks Claude through the viewer's own account.
// The real website uses docs/transport.js instead.
import { RULES, today } from './prompt.js';

export const live = true;
export const api = null; // no paid access in the preview

export async function ask(turns, { onText, signal }) {
  const sample = await globalThis.claude?.use('sample');
  if (!sample) throw { code: 'unavailable' };
  if (signal.aborted) throw { code: 'cancelled' };
  const limits = await sample.limits().catch(() => null);
  return sample([{ role: 'user', content: `${RULES}\n\n${today()}` }, ...turns], {
    cache: false, signal, onText: e => onText(e.text), ...(limits?.webSearch ? { webSearch: true } : {}),
  });
}
