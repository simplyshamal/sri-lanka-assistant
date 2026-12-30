import ru from './ru';

// To add a language: create i18n/en.ts with the same keys, content/en/, data/routes.en.json, and list it here.
export const DEFAULT_LANG = 'ru';
export const LANGS = { ru } as const;
export type Lang = keyof typeof LANGS;
export type Dict = typeof ru;

export const t = (lang: Lang): Dict => LANGS[lang];

/** Static paths for a page that exists once per language. The default language has no prefix. */
export const langPaths = () =>
  (Object.keys(LANGS) as Lang[]).map((lang) => ({ params: { lang: lang === DEFAULT_LANG ? undefined : lang }, props: { lang } }));

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
/** Address of a page: url('ru', 'places/ella') → /base/places/ella/ */
export const url = (lang: Lang, path = '') =>
  base + (lang === DEFAULT_LANG ? '' : `${lang}/`) + (path ? `${path}/` : '');
export const asset = (path: string) => base + path;
