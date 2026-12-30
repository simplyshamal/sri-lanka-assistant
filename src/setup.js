import { openPasses } from './passes.js';
import { payhere } from './payhere.js';

// Reads the payment settings. Without PASS_PRICE the assistant is free, as before.
// Wrong settings stop the server at once instead of losing payments later.
export function paidAccess(env) {
  if (!env.PASS_PRICE) return {};
  const number = (name, fallback, min) => {
    const n = env[name] ? Number(env[name]) : fallback;
    if (!Number.isInteger(n) || n < min) throw new Error(`${name} must be a whole number, at least ${min}`);
    return n;
  };
  const price = Number(env.PASS_PRICE);
  if (!(price > 0)) throw new Error('PASS_PRICE must be a number above 0');

  let gateway = null;
  if (env.PAYHERE_MERCHANT_ID || env.PAYHERE_SECRET) {
    for (const k of ['PAYHERE_MERCHANT_ID', 'PAYHERE_SECRET', 'SERVER_URL', 'SITE_URL']) if (!env[k]) throw new Error(`${k} is needed for PayHere`);
    gateway = payhere({
      merchantId: env.PAYHERE_MERCHANT_ID, secret: env.PAYHERE_SECRET, live: env.PAYHERE_LIVE === '1',
      siteUrl: env.SITE_URL, notifyUrl: `${env.SERVER_URL.replace(/\/+$/, '')}/api/payhere`,
    });
  }
  if (env.ADMIN_KEY && env.ADMIN_KEY.length < 20) throw new Error('ADMIN_KEY must have at least 20 characters');
  if (!gateway && !env.ADMIN_KEY) throw new Error('With PASS_PRICE set, add the PayHere settings, ADMIN_KEY, or both; otherwise nobody can get access');
  const passes = openPasses({
    file: env.DATA_FILE || 'passes.db', price, currency: env.PASS_CURRENCY || 'LKR',
    days: number('PASS_DAYS', 30, 1), questions: number('PASS_QUESTIONS', 50, 1), free: number('FREE_QUESTIONS', 3, 0),
  });
  return { passes, gateway, adminKey: env.ADMIN_KEY, contact: env.PASS_CONTACT || '' };
}
