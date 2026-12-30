// Turns the assistant's simple Markdown into DOM nodes. Never uses innerHTML,
// so nothing in an answer or a web page can inject markup.

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>()]+[^\s<>().,;:!?»"])/g;

export function link(url, text) {
  const a = document.createElement('a');
  a.href = url; a.textContent = text; a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
}

function inline(el, text) {
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    el.append(text.slice(at, m.index));
    if (m[1]) { const b = document.createElement('strong'); inline(b, m[1]); el.append(b); }
    else el.append(link(m[3] || m[4], m[2] || m[4]));
    at = m.index + m[0].length;
  }
  el.append(text.slice(at));
}

export function render(text) {
  const out = document.createDocumentFragment();
  let list = null, para = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const item = line.match(/^(?:([-*•])|(\d+)[.)])\s+(.*)/);
    const head = line.match(/^#{1,6}\s+(.*)/);
    if (!line) { para = null; continue; }
    if (item) {
      para = null;
      const tag = item[1] ? 'UL' : 'OL';
      // A bullet indented under a numbered step stays inside that step.
      if (list?.tagName === 'OL' && tag === 'UL' && /^\s+/.test(raw) && list.lastChild) {
        let sub = list.lastChild.querySelector('ul');
        if (!sub) list.lastChild.append(sub = document.createElement('ul'));
        const li = document.createElement('li'); inline(li, item[3]); sub.append(li);
        continue;
      }
      if (list?.tagName !== tag) {
        out.append(list = document.createElement(tag));
        if (item[2]) list.start = Number(item[2]);
      }
      const li = document.createElement('li'); inline(li, item[3]); list.append(li);
    } else if (head) {
      list = para = null;
      const h = document.createElement('h3'); inline(h, head[1]); out.append(h);
    } else {
      list = null;
      if (para) para.append(document.createElement('br')); else out.append(para = document.createElement('p'));
      inline(para, line);
    }
  }
  return out;
}
