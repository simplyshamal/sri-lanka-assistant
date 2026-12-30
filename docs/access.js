// Paid access: free questions, buying a pass and entering a code.
// Shows nothing while the server has no price set.
import { api } from './transport.js';

const $ = id => document.getElementById(id);
const KEY = 'lanka-pass-v1';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* nothing saved */ }
// "order" is the code of a payment that is not confirmed yet; it becomes "code" once it is.
const keep = change => { saved = { ...saved, ...change }; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } };

export const code = () => saved.code;

let state = null, ready = () => {};
const say = text => { $('paymsg').textContent = text; $('paymsg').hidden = !text; };
const money = ({ price, currency }) => `${Number(price).toLocaleString('ru-RU')} ${currency}`;
const ask = c => api('access', { code: c });
const active = () => state?.pass?.status === 'active';

function draw() {
  const offer = state?.offer;
  $('access').hidden = !offer;
  if (!offer) return;
  const { pass, freeLeft } = state;
  $('left').textContent = active() ? `Осталось вопросов: ${pass.left}${pass.until ? `, до ${new Date(pass.until).toLocaleDateString('ru-RU')}` : ''}.`
    : `Бесплатных вопросов сегодня: ${freeLeft}.`;
  $('open').textContent = active() ? 'Мой код' : 'Полный доступ';
  $('offer').textContent = `Вопросов: ${offer.questions}. Дней: ${offer.days}, считая с первого вопроса. Цена: ${money(offer)}.`;
  $('mine').hidden = !active();
  $('mycode').textContent = saved.code || '';
  $('buy').hidden = !offer.buy || active();
  $('test').hidden = !offer.test;
  $('contact').textContent = offer.contact; $('contact').hidden = !offer.contact || active();
  $('enter').hidden = active();
}

export async function refresh() {
  if (!api) return;
  try { state = await ask(saved.code); } catch { /* keep what is shown */ }
  draw();
}

export function open(message = '') { say(message); draw(); $('pay').showModal(); }

// Looks whether the payment service has confirmed the last order.
async function confirmOrder(tries) {
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise(r => setTimeout(r, 3000));
    let r; try { r = await ask(saved.order); } catch { continue; }
    if (r.pass?.status === 'active') { keep({ code: saved.order, order: null }); state = r; draw(); return true; }
    if (r.pass?.status !== 'pending') { keep({ order: null }); return false; }
  }
  return false;
}

export async function start(onReady) {
  ready = onReady;
  if (!api) return;
  const back = new URLSearchParams(location.search).get('pay');
  if (back) history.replaceState(null, '', location.pathname);
  await refresh();
  if (!state?.offer || !saved.order) return;
  if (back === 'done') open('Проверяем оплату…');
  if (await confirmOrder(back === 'done' ? 20 : 1)) {
    if (!$('pay').open) $('pay').showModal();
    say('Оплата получена. Сохраните код: он нужен, чтобы войти с другого устройства.');
    ready();
  } else if (back === 'done') say('Оплата пока не подтверждена. Если деньги списались, откройте страницу ещё раз через несколько минут. Платить повторно не нужно.');
  else if (back === 'cancel') open('Оплата отменена.');
}

$('open').onclick = () => open();
$('payclose').onclick = () => $('pay').close();
$('pay').onclick = e => { if (e.target === $('pay')) $('pay').close(); };

$('buy').onsubmit = async e => {
  e.preventDefault();
  $('go').disabled = true; say('Открываем страницу оплаты…');
  try {
    // An earlier payment may have been confirmed in the meantime; do not charge twice.
    if (saved.order && await confirmOrder(1)) { say('Предыдущая оплата получена, доступ открыт.'); $('go').disabled = false; return ready(); }
    const r = await api('order', {});
    keep({ order: r.code });
    // The buyer's details go straight to the payment page and never to our server.
    const form = document.createElement('form');
    form.method = 'POST'; form.action = r.action; form.hidden = true;
    for (const [name, value] of [...Object.entries(r.fields), ...new FormData($('buy'))]) {
      const i = document.createElement('input'); i.type = 'hidden'; i.name = name; i.value = value; form.append(i);
    }
    document.body.append(form); form.submit();
  } catch { say('Не удалось начать оплату. Проверьте интернет и повторите.'); }
  $('go').disabled = false;
};

$('enter').onsubmit = async e => {
  e.preventDefault();
  const typed = $('code').value.trim();
  let r; try { r = await ask(typed); } catch { return say('Не удалось проверить код. Проверьте интернет и повторите.'); }
  const status = r.pass?.status;
  if (status !== 'active') return say(status === 'used' ? 'Этот код уже использован полностью или его срок истёк.' : status === 'pending' ? 'Оплата по этому коду ещё не подтверждена.' : 'Такого кода нет. Проверьте, нет ли опечатки.');
  keep({ code: typed }); state = r; draw(); $('pay').close(); ready();
};
