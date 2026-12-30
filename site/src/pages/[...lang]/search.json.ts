import type { APIRoute } from 'astro';
import { langPaths, t, url, type Lang } from '../../i18n';
import { getGuides, getPlaces, getRoutes, slug } from '../../lib/content';
import type { Item } from '../../lib/search';
export const getStaticPaths = langPaths;
const plain = (md = '') => md.replace(/\]\([^)]*\)/g, ' ').replace(/[#*[\]]/g, '').replace(/\s+/g, ' ').trim();
export const GET: APIRoute = async ({ props }) => {
  const lang = props.lang as Lang, d = t(lang);
  const items: Item[] = [
    ...(await getPlaces(lang)).map((p) => ({ type: 'place' as const, title: p.data.title, text: p.data.tagline, body: `${d.regions[p.data.region]} ${p.data.types.map((x) => d.types[x]).join(' ')} ${plain(p.body)}`, url: url(lang, `places/${slug(p)}`) })),
    ...(await getGuides(lang)).map((g) => ({ type: 'guide' as const, title: g.data.title, text: g.data.tagline, body: plain(g.body), url: url(lang, `guide/${slug(g)}`) })),
    ...getRoutes(lang).map((r) => ({ type: 'route' as const, title: r.title, text: `${r.days} ${d.routes.days}. ${r.tagline}`, body: `${r.for} ${r.season}`, url: url(lang, `routes/${r.id}`) })),
    { type: 'sos', title: d.sos.title, text: d.sos.lead, body: `SOS ${d.sos.keywords} ${Object.values(d.sos.contacts).join(' ')} ${d.sos.steps.flatMap((s) => [s.title, ...s.items]).join(' ')}`, url: url(lang, 'sos') },
  ];
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
