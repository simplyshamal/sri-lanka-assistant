import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import { search } from '../src/lib/search.ts';
import { monthsFor, REGIONS, SEASONS } from '../src/lib/taxonomy.ts';

const at = (p) => new URL(`../${p}`, import.meta.url);
const places = readdirSync(at('src/content/ru/places')).map((f) => f.replace('.md', ''));
const photos = JSON.parse(readFileSync(at('src/data/photos.json')));
const routes = JSON.parse(readFileSync(at('src/data/routes.ru.json')));

test('every place has a photo with an author and a licence', () => {
  for (const id of [...places, 'hero']) {
    assert.ok(existsSync(at(`src/assets/photos/${id}.jpg`)), id);
    for (const key of ['alt', 'author', 'license', 'licenseUrl', 'source']) assert.ok(photos[id]?.[key], `${id}: ${key}`);
  }
});
test('nearby places and route stops exist', () => {
  for (const id of places) {
    const near = readFileSync(at(`src/content/ru/places/${id}.md`), 'utf8').match(/^near: \[(.*)\]$/m)[1].split(', ');
    for (const n of near) assert.ok(places.includes(n) && n !== id, `${id} → ${n}`);
  }
  for (const r of routes) for (const s of r.steps) assert.ok(places.includes(s.place), `${r.id} → ${s.place}`);
});
test('route days run from the first to the last without gaps', () => {
  for (const r of routes) {
    let next = 1;
    for (const s of r.steps) { const [a, b = a] = s.days.split('–').map(Number); assert.equal(a, next, r.id); next = b + 1; }
    assert.equal(next - 1, r.days, r.id);
  }
});
test('every region has twelve months and some region is good every month', () => {
  for (const r of REGIONS) assert.equal(SEASONS[r].length, 12);
  for (let m = 0; m < 12; m++) if (![9, 10].includes(m)) assert.ok(REGIONS.some((r) => SEASONS[r][m] === 2), `month ${m + 1}`);
});
test('every month suggests at least one region', () => {
  for (let m = 1; m <= 12; m++) assert.ok(REGIONS.some((r) => monthsFor(r).includes(m)), `month ${m}`);
});
test('search copes with word endings, ё and nonsense', () => {
  const items = [
    { type: 'place', title: 'Элла', text: 'Мост Девяти арок', body: 'поезд', url: '1' },
    { type: 'place', title: 'Мирисса', text: 'киты', body: 'поезд из Эллы, черепахи', url: '2' },
    { type: 'guide', title: 'Въезд и ETA', text: 'Разрешение', body: 'виза не требуется, приём', url: '3' },
  ];
  assert.deepEqual(search(items, 'в Эллу').map((x) => x.url), ['1', '2']);
  assert.equal(search(items, 'визу')[0].url, '3');
  assert.equal(search(items, 'черепаха')[0].url, '2');
  assert.equal(search(items, 'прием')[0].url, '3');
  assert.deepEqual(search(items, 'ыыы'), []);
  assert.deepEqual(search(items, '  '), []);
});
