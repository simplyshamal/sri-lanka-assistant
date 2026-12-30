// Saved places live only in the visitor's browser.
const KEY = 'simply-sri-lanka:plan';
export function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch { return []; }
}
export function write(ids: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify([...new Set(ids)])); } catch { /* private mode: the plan lasts until the page closes */ }
  document.dispatchEvent(new CustomEvent('plan', { detail: [...new Set(ids)] }));
}
