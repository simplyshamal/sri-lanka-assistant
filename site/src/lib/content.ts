import { getCollection, type CollectionEntry } from 'astro:content';
import type { Lang } from '../i18n';

export const slug = (e: { id: string }) => e.id.split('/').slice(1).join('/');
const byOrder = (a: { data: { order: number } }, b: { data: { order: number } }) => a.data.order - b.data.order;

export const getPlaces = async (lang: Lang) => (await getCollection('places', (e) => e.id.startsWith(`${lang}/`))).sort(byOrder);
export const getGuides = async (lang: Lang) => (await getCollection('guides', (e) => e.id.startsWith(`${lang}/`))).sort(byOrder);
export type Place = CollectionEntry<'places'>;

export interface Route {
  id: string; days: number; title: string; tagline: string; photo: string; season: string; best: number[]; for: string;
  steps: { days: string; place: string; road?: string; text: string }[];
}
const files = import.meta.glob<{ default: Route[] }>('../data/routes.*.json', { eager: true });
export const getRoutes = (lang: Lang): Route[] => files[`../data/routes.${lang}.json`]?.default ?? [];
