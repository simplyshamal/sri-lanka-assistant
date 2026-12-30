export interface Item { type: 'place' | 'guide' | 'route' | 'sos'; title: string; text: string; body: string; url: string }

const norm = (s: string) => s.toLowerCase().replaceAll('ё', 'е');
// Russian words change their endings, so a long word is compared without its last letters.
const stem = (w: string) => (w.length > 6 ? w.slice(0, -2) : w.length > 3 ? w.slice(0, -1) : w);

export function search(items: Item[], query: string, limit = 8): Item[] {
  const words = norm(query).split(/[^a-zа-я0-9]+/).filter((w) => w.length > 1).map(stem);
  if (!words.length) return [];
  const has = (text: string, w: string) => (' ' + norm(text).replace(/[^a-zа-я0-9]+/g, ' ')).includes(' ' + w);
  return items
    .map((item) => {
      let score = 0;
      for (const w of words) {
        const s = has(item.title, w) ? 10 : has(item.text, w) ? 4 : has(item.body, w) ? 1 : 0;
        if (!s) return { item, score: 0 };
        score += s;
      }
      return { item, score };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item);
}
