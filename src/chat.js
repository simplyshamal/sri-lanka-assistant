import Anthropic from '@anthropic-ai/sdk';
import { RULES, today } from './prompt.js';

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-6';

// Keeps only what the browser is allowed to send: plain text turns.
export function cleanTurns(input) {
  if (!Array.isArray(input) || !input.length || input.length > 20) return null;
  const turns = [];
  let size = 0;
  for (const m of input) {
    if (!m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || !m.content.trim()) return null;
    if (m.role === 'user' && m.content.length > 4000) return null;
    size += m.content.length;
    turns.push({ role: m.role, content: m.content });
  }
  if (size > 80_000 || turns[0].role !== 'user' || turns.at(-1).role !== 'user') return null;
  return turns;
}

// Streams one answer. onText gets each new piece of text.
export async function chat(turns, { onText, signal, client = new Anthropic() }) {
  const messages = [...turns];
  const sources = new Map();
  for (let round = 0; ; round++) {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      // The rules never change between requests, so they are cached. The date comes after them.
      system: [{ type: 'text', text: RULES, cache_control: { type: 'ephemeral' } }, { type: 'text', text: today() }],
      tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 4 }],
      messages,
    }, { signal });
    for await (const e of stream) {
      if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') onText(e.delta.text);
    }
    const message = await stream.finalMessage();
    for (const block of message.content) {
      if (block.type !== 'text') continue;
      for (const c of block.citations ?? []) if (c.url) sources.set(c.url, c.title || c.url);
    }
    // A long search can pause; sending the turn back lets it continue.
    if (message.stop_reason === 'pause_turn' && round < 3) {
      messages.push({ role: 'assistant', content: message.content });
      continue;
    }
    if (message.stop_reason === 'refusal') return { refused: true };
    return {
      truncated: ['max_tokens', 'pause_turn'].includes(message.stop_reason),
      sources: [...sources].slice(0, 5).map(([url, title]) => ({ url, title })),
    };
  }
}

export function errorCode(e) {
  if (e instanceof Anthropic.RateLimitError) return 'rate_limited';
  return 'server';
}
