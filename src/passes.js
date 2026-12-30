import { randomInt } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DAY = 86_400_000;
// No letters or digits that are easy to confuse when read aloud or copied by hand.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const random = n => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join('');
export const cleanCode = c => typeof c === 'string' ? c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40) : '';
const pretty = c => c.match(/.{1,4}/g).join('-');

// Paid access. A pass is a code with a number of questions; its days start with the first question.
export function openPasses({ file = ':memory:', price, currency = 'LKR', days = 30, questions = 50, free = 3 }) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS passes (
    code TEXT PRIMARY KEY, order_id TEXT UNIQUE, status TEXT NOT NULL, amount TEXT, currency TEXT,
    days INTEGER NOT NULL, left INTEGER NOT NULL, until INTEGER, payment_id TEXT, created INTEGER NOT NULL)`);
  const amount = Number(price).toFixed(2);
  const insert = (status, order, now) => {
    const code = random(12);
    db.prepare('INSERT INTO passes (code, order_id, status, amount, currency, days, left, created) VALUES (?,?,?,?,?,?,?,?)')
      .run(code, order, status, order && amount, order && currency, days, questions, now);
    return pretty(code);
  };

  // Free questions are counted in memory per address and day, so no addresses are stored.
  let today = '', used = new Map();
  const usedBy = (visitor, now) => {
    const d = new Date(now).toISOString().slice(0, 10);
    if (d !== today) { today = d; used = new Map(); }
    return used.get(visitor) ?? 0;
  };

  return {
    offer: { price: amount, currency, days, questions, free },

    // An order gets its code at once, but the code works only after the payment is confirmed.
    order(now = Date.now()) {
      db.prepare("DELETE FROM passes WHERE status = 'pending' AND created < ?").run(now - 30 * DAY);
      const order = `LK-${random(12)}`;
      return { order, amount, currency, code: insert('pending', order, now) };
    },
    // Applies a verified payment notice. The same notice may arrive more than once.
    settle({ order, amount, currency, state, payment }) {
      const row = db.prepare('SELECT * FROM passes WHERE order_id = ?').get(String(order));
      if (!row || Number(row.amount) !== Number(amount) || row.currency !== currency) return false;
      if (state === 'paid') db.prepare("UPDATE passes SET status = 'active', payment_id = ? WHERE order_id = ? AND status = 'pending'").run(payment ?? null, order);
      if (state === 'chargeback') db.prepare("UPDATE passes SET status = 'revoked' WHERE order_id = ?").run(order);
      return true;
    },
    // A code handed out by the owner, for example after a cash payment.
    grant: (now = Date.now()) => insert('active', null, now),

    look(code, visitor, now = Date.now()) {
      const row = db.prepare('SELECT * FROM passes WHERE code = ?').get(cleanCode(code));
      const status = !row ? 'unknown' : row.status !== 'active' ? row.status : row.left < 1 || (row.until && row.until <= now) ? 'used' : 'active';
      return { freeLeft: Math.max(0, free - usedBy(visitor, now)), pass: cleanCode(code) ? { status, left: row?.left ?? 0, until: row?.until ?? null } : null };
    },
    // Uses up one question. Returns null when there is nothing left to use.
    take(code, visitor, now = Date.now()) {
      const c = cleanCode(code);
      const paid = c && db.prepare(`UPDATE passes SET left = left - 1, until = COALESCE(until, ? + days * ${DAY})
        WHERE code = ? AND status = 'active' AND left > 0 AND (until IS NULL OR until > ?)`).run(now, c, now).changes;
      if (paid) return { paid: c, undo: () => db.prepare('UPDATE passes SET left = left + 1 WHERE code = ?').run(c) };
      const n = usedBy(visitor, now);
      if (n >= free) return null;
      used.set(visitor, n + 1);
      return { undo: () => { const u = used.get(visitor); if (u) used.set(visitor, u - 1); } };
    },
    close: () => db.close(),
  };
}
