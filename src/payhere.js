import { createHash, timingSafeEqual } from 'node:crypto';

// Everything that is specific to PayHere. Another payment service needs the same two functions:
//   checkout(order) -> { action, fields }: the form the visitor's browser sends to the payment page
//   verify(form)    -> { order, amount, currency, state, payment } or null when the notice is forged
// https://support.payhere.lk/api-&-mobile-sdk/checkout-api
const md5 = s => createHash('md5').update(s).digest('hex').toUpperCase();

export function payhere({ merchantId, secret, notifyUrl, siteUrl, live = false }) {
  const key = md5(secret);
  return {
    test: !live,
    checkout({ order, amount, currency, title }) {
      return {
        action: `https://${live ? 'www' : 'sandbox'}.payhere.lk/pay/checkout`,
        fields: {
          merchant_id: merchantId, order_id: order, items: title, amount, currency,
          hash: md5(merchantId + order + amount + currency + key),
          return_url: `${siteUrl}?pay=done`, cancel_url: `${siteUrl}?pay=cancel`, notify_url: notifyUrl,
        },
      };
    },
    verify(f) {
      const want = Buffer.from(md5(merchantId + f.order_id + f.payhere_amount + f.payhere_currency + f.status_code + key));
      const got = Buffer.from(String(f.md5sig ?? ''));
      if (f.merchant_id !== merchantId || got.length !== want.length || !timingSafeEqual(got, want)) return null;
      const state = { 2: 'paid', '-3': 'chargeback' }[f.status_code] ?? 'other';
      return { order: f.order_id, amount: f.payhere_amount, currency: f.payhere_currency, state, payment: f.payment_id };
    },
  };
}
