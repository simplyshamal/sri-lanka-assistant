export const REGIONS = ['south', 'hills', 'culture', 'east', 'north'] as const;
export const TYPES = ['beach', 'nature', 'history', 'safari', 'surf', 'view', 'city', 'family'] as const;
export type Region = (typeof REGIONS)[number];

// How good each month is, January to December: 2 good, 1 mixed, 0 rain or rough sea.
// These are typical patterns of the two monsoons, not a forecast.
export const SEASONS: Record<Region, number[]> = {
  south:   [2, 2, 2, 1, 0, 0, 1, 1, 0, 0, 1, 2],
  hills:   [2, 2, 2, 1, 1, 0, 0, 1, 1, 0, 0, 1],
  culture: [2, 2, 2, 2, 1, 2, 2, 2, 1, 0, 0, 1],
  east:    [0, 1, 1, 2, 2, 2, 2, 2, 2, 1, 0, 0],
  north:   [1, 2, 2, 1, 1, 2, 2, 2, 1, 0, 0, 0],
};

/** Months (1 to 12) to suggest a region for. In October and November no region is at its best, so the mixed ones count. */
export const monthsFor = (r: Region) =>
  SEASONS[r].flatMap((level, m) => (level > 0 && level === Math.max(...REGIONS.map((x) => SEASONS[x][m])) ? [m + 1] : []));
