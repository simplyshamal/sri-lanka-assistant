import type { APIRoute } from 'astro';
import { LANGS, url, type Lang } from '../i18n';
import { getGuides, getPlaces, getRoutes, slug } from '../lib/content';
export const GET: APIRoute = async ({ site }) => {
  const paths: string[] = [];
  for (const lang of Object.keys(LANGS) as Lang[])
    for (const p of ['', 'places', 'routes', 'guide', 'sos', 'about', ...(await getPlaces(lang)).map((x) => `places/${slug(x)}`), ...getRoutes(lang).map((x) => `routes/${x.id}`), ...(await getGuides(lang)).map((x) => `guide/${slug(x)}`)]) paths.push(url(lang, p));
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${new URL(p, site).href}</loc></url>`).join('')}</urlset>`, { headers: { 'Content-Type': 'application/xml' } });
};
