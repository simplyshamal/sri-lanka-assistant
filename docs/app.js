import { ask, live } from './transport.js';
import { ANSWERS, CHECKED, find } from './answers.js';
import { render, link } from './markdown.js';
import * as access from './access.js';

const $ = id => document.getElementById(id);
const KEY = 'lanka-chat-v1';
const IDEAS = [
  'Потерял паспорт. Что делать по шагам?',
  'Моя карта не работает. Как платить на острове?',
  'Нужны ли местные права, чтобы арендовать байк?',
  'Как бесплатно получить ETA и продлить пребывание?',
  'Ходит ли сейчас поезд из Канди в Эллу?',
  'Меня укусила собака. Куда обращаться?',
];
const ERRORS = {
  rate_limited: 'Слишком много вопросов подряд. Подождите немного и повторите.',
  network: 'Связь прервалась. Проверьте интернет и повторите.',
  refused: 'На этот вопрос помощник не может ответить. Попробуйте спросить иначе.',
  payment_required: 'Бесплатные вопросы на сегодня закончились. Чтобы спросить дальше, откройте полный доступ.',
  unavailable: 'Здесь помощник не может отвечать. Откройте страницу на claude.ai, войдя в аккаунт.',
  not_granted: 'Чтобы помощник отвечал, разрешите этой странице использовать Claude и обновите её.',
  session_expired: 'Войдите в аккаунт заново и повторите вопрос.',
};

let turns = [], ctl = null;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ turns, draft: $('box').value })); } catch { /* private mode */ } };
try {
  const old = JSON.parse(localStorage.getItem(KEY));
  if (Array.isArray(old?.turns)) turns = old.turns;
  if (old?.draft) $('box').value = old.draft;
} catch { /* nothing saved */ }

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
const button = (text, fn) => { const b = el('button', '', text); b.type = 'button'; b.onclick = fn; return b; };
const nearEnd = () => $('scroll').scrollHeight - $('scroll').scrollTop - $('scroll').clientHeight < 90;
const toEnd = () => { $('scroll').scrollTop = $('scroll').scrollHeight; };

function finish(box, turn) {
  box.replaceChildren(render(turn.content));
  if (turn.cut) box.append(el('p', 'wait', turn.cut));
  if (turn.sources?.length) {
    const s = el('div', 'src', 'Источники'), ul = el('ul');
    for (const { url, title } of turn.sources) if (/^https?:\/\//.test(url)) { const li = el('li'); li.append(link(url, title || url)); ul.append(li); }
    s.append(ul); box.append(s);
  }
  const acts = el('div', 'acts');
  const copy = button('Скопировать', async () => {
    try { await navigator.clipboard.writeText(turn.content); copy.textContent = 'Скопировано'; }
    catch { copy.textContent = 'Не удалось скопировать'; }
    setTimeout(() => { copy.textContent = 'Скопировать'; }, 1800);
  });
  acts.append(copy); box.append(acts);
}

function draw() {
  $('log').replaceChildren(...turns.map(t => {
    if (t.role === 'user') return el('div', 'me', t.content);
    const box = el('div', 'ai'); finish(box, t); return box;
  }));
  $('start').hidden = turns.length > 0;
  $('fresh').hidden = !turns.length;
}

function busy(on) {
  $('send').textContent = on ? 'Стоп' : 'Спросить';
  $('send').disabled = !on && !$('box').value.trim();
}

function size() { const b = $('box'); b.style.height = 'auto'; b.style.height = Math.min(b.scrollHeight + 2, 170) + 'px'; }

// Without an AI server: show the prepared answer that fits the question.
function prepared() {
  const hit = find(turns.at(-1).content);
  const content = hit ? hit.a : 'На этот вопрос готового ответа пока нет. Начните новый чат и выберите тему из списка или спросите короче, например «виза» или «поезд».\n\nСрочная помощь: скорая **1990**, полиция **119**, туристическая линия **1912**.';
  turns.push({ role: 'assistant', content, cut: hit ? `Готовый ответ, проверен ${CHECKED}. Это не ИИ.` : '' });
  save(); draw(); toEnd(); busy(false);
}

async function answer() {
  if (!live) return prepared();
  const mine = ctl = new AbortController();
  busy(true);
  const box = el('div', 'ai'); box.append(el('p', 'wait', 'Ищу ответ…')); $('log').append(box); toEnd();
  const current = () => ctl === mine;
  // The last 20 messages are enough context and keep each request small.
  let recent = turns.slice(-20);
  while (recent[0]?.role !== 'user') recent = recent.slice(1);
  let error = null, result = null;
  try {
    result = await ask(recent.map(({ role, content }) => ({ role, content })), {
      signal: mine.signal, code: access.code(),
      onText(text) { if (!current()) return; const stick = nearEnd(); box.replaceChildren(render(text)); if (stick) toEnd(); },
    });
  } catch (e) { error = { code: e?.code || 'server', text: e?.text }; }
  if (!current()) return;
  ctl = null;
  access.refresh();
  const unpaid = error?.code === 'payment_required';
  // Someone in danger gets the prepared answer even without paying.
  const urgent = unpaid && find(recent.at(-1).content);
  if (urgent?.first) { box.remove(); return prepared(); }
  const text = result?.text || error?.text;
  if (text) {
    const cut = result?.truncated ? 'Ответ получился слишком длинным и обрезан. Попросите продолжить.'
      : error ? (error.code === 'cancelled' ? 'Ответ остановлен.' : 'Ответ прервался и может быть неполным.') : '';
    const turn = { role: 'assistant', content: text, sources: (result?.sources || []).slice(0, 5), cut };
    turns.push(turn); finish(box, turn);
  } else {
    box.replaceChildren();
    const stopped = error?.code === 'cancelled';
    box.append(el('p', stopped ? 'wait' : 'warn', stopped ? 'Вопрос остановлен.' : ERRORS[error?.code] || 'Помощник сейчас не отвечает. Повторите чуть позже.'));
    const acts = el('div', 'acts');
    if (unpaid) acts.append(button('Открыть доступ', () => access.open()));
    acts.append(button('Повторить', () => { if (!ctl) { box.remove(); answer(); } })); box.append(acts);
  }
  if (nearEnd()) toEnd();
  save(); busy(false);
}

function submit(text) {
  text = text.trim();
  if (!text || ctl) return;
  turns.push({ role: 'user', content: text });
  $('box').value = ''; size(); save(); draw(); answer();
}

if (!live) {
  $('lead').textContent = 'Готовые ответы для туристов на Шри-Ланке. Выберите тему или напишите вопрос коротко. ИИ-помощник появится позже.';
  $('note').textContent = `Ответы проверены ${CHECKED}. Визы, цены и погоду проверяйте на официальных сайтах.`;
}
$('ideas').append(...(live ? IDEAS : ANSWERS.map(x => x.q)).map(t => button(t, () => submit(t))));
$('form').onsubmit = e => { e.preventDefault(); if (ctl) ctl.abort(); else submit($('box').value); };
$('box').oninput = () => { size(); save(); if (!ctl) busy(false); };
$('box').onkeydown = e => {
  // On phones Enter makes a new line, as people expect there.
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer:coarse)').matches) { e.preventDefault(); if (!ctl) submit($('box').value); }
};
$('fresh').onclick = () => { ctl?.abort(); ctl = null; turns = []; save(); draw(); busy(false); $('box').focus(); };
$('sos').onclick = () => $('help').showModal();
$('close').onclick = () => $('help').close();
$('help').onclick = e => { if (e.target === $('help')) $('help').close(); };

// The picture: a stone viaduct with a blue train, and palms in front.
const arch = i => { const x = 40 + i * 125; return `M${x + 18} 460V292a44.500 44.500 0 0 1 89 0V460Z`; };
const NINE = [...Array(9).keys()];
$('bridge').innerHTML = `<path fill-rule="evenodd" fill="url(#stone)" d="M0 218H1200V460H0Z ${NINE.map(arch).join('')}"/>`
  + NINE.map(i => { const x = 58 + i * 125; return `<path d="M${x} 460V292a44.500 44.500 0 0 1 44.500-44.500a44.500 44.500 0 0 0-30 44.500V460Z" fill="#8a5638" opacity=".65"/>`; }).join('')
  + '<path d="M0 212H1200V224H0Z" fill="#f0c79c"/><path d="M0 224H1200V231H0Z" fill="#8a5638" opacity=".6"/>';
$('train').innerHTML = '<path d="M390 201H720V206H390Z" fill="#222"/>' + [0, 1, 2, 3].map(i => {
  const x = 245 + i * 158;
  return `<g transform="translate(${x} 150)"><path d="M4 10Q6 0 18 0H136Q148 0 150 10V54H4Z" fill="#1553a8"/><path d="M4 10Q6 0 18 0H136Q148 0 150 10Z" fill="#dfe9f5"/><path d="M4 40H150V46H4Z" fill="#f2f5fa"/>`
    + [0, 1, 2, 3, 4].map(w => `<rect x="${15 + w * 26}" y="17" width="18" height="16" rx="2" fill="#ffe2a8"/>`).join('')
    + `<path d="M4 54H150V58H4Z" fill="#0b2f63"/><circle cx="28" cy="58" r="6" fill="#222"/><circle cx="46" cy="58" r="6" fill="#222"/><circle cx="108" cy="58" r="6" fill="#222"/><circle cx="126" cy="58" r="6" fill="#222"/></g>`;
}).join('');
const palm = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-6 210Q10 90 0 0L9 0Q22 95 10 210Z" fill="#5b3a26"/>`
  + [[-95, -10, -45, -62], [-88, 42, -62, -22], [-40, 78, -48, 6], [48, 78, 54, 6], [96, 42, 68, -22], [102, -10, 52, -62], [20, -84, -14, -52]]
    .map(([a, b, c, d]) => `<path d="M4 0Q${c} ${d} ${a} ${b}Q${c * .55} ${d * .25} 4 0Z" fill="#0b3d2e"/>`).join('') + '</g>';
$('palms').innerHTML = palm(1062, 190, 1.150) + palm(1140, 262, .8) + palm(96, 262, .9);

draw(); size(); busy(false);
if (turns.length) toEnd();
// Once access is open, answer the question that was waiting for it.
access.start(() => { if (!ctl && turns.at(-1)?.role === 'user') { draw(); answer(); } });
