import island from '../data/island.json';
export { island };
/** Latitude and longitude to a point on the island drawing. */
export const point = (lat: number, lon: number) => ({
  x: +((lon - island.west) * island.cos * island.scale).toFixed(1),
  y: +((island.north - lat) * island.scale).toFixed(1),
});
export const mapsLink = (lat: number, lon: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
