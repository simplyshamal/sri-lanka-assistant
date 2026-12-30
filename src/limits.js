// Simple in-memory limits that keep one visitor, or one busy day, from running up the bill.
// They reset when the server restarts and are per server, not shared between several.
export function limiter({ perVisitor = 20, windowMs = 10 * 60_000, perDay = 500 } = {}) {
  const seen = new Map();
  let day = '', total = 0;
  return (visitor, now = Date.now()) => {
    const d = new Date(now).toISOString().slice(0, 10);
    if (d !== day) { day = d; total = 0; }
    if (seen.size > 5000) for (const [k, v] of seen) if (v.at(-1) <= now - windowMs) seen.delete(k);
    const recent = (seen.get(visitor) ?? []).filter(t => t > now - windowMs);
    if (total >= perDay || recent.length >= perVisitor) return false;
    recent.push(now); seen.set(visitor, recent); total++;
    return true;
  };
}
