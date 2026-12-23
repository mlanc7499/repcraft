/**
 * Workout locations.
 * - Search and "current location" names come from OpenStreetMap's Nominatim, called only when the
 *   user taps Search (its usage policy forbids search-as-you-type), at most once a second.
 * - The map is OpenStreetMap's own embed, which needs no key. "Open in Google Maps" uses Google's
 *   documented Maps URLs, also keyless.
 */
import { db } from "./db";
import type { WorkoutLocation } from "./types";

const NOMINATIM = "https://nominatim.openstreetmap.org";
let lastCall = 0;
async function politeFetch(url: string) {
  const wait = lastCall + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Place search failed (${res.status})`);
  return res.json();
}

interface NominatimPlace { name?: string; display_name: string; lat: string; lon: string }
const toLocation = (p: NominatimPlace): WorkoutLocation => {
  const parts = p.display_name.split(", ");
  const name = p.name || parts[0];
  return { name, address: parts.filter((x) => x !== name).slice(0, 4).join(", ") || null, lat: Number(p.lat), lng: Number(p.lon) };
};

export async function searchPlaces(query: string, near?: { lat: number; lng: number } | null): Promise<WorkoutLocation[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  let url = `${NOMINATIM}/search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}`;
  // Prefer results near the user, without excluding the rest.
  if (near) url += `&viewbox=${near.lng - 0.5},${near.lat + 0.5},${near.lng + 0.5},${near.lat - 0.5}`;
  return ((await politeFetch(url)) as NominatimPlace[]).map(toLocation);
}

export async function placeAt(lat: number, lng: number): Promise<WorkoutLocation> {
  try {
    const p = (await politeFetch(`${NOMINATIM}/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lng}`)) as NominatimPlace;
    return { ...toLocation(p), lat, lng };
  } catch {
    return { name: "Current location", lat, lng };
  }
}

export function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser can't share your location."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? "Location permission was denied. You can still search by name." : "Couldn't get your location. Try searching by name.")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

export const hasCoords = (l?: WorkoutLocation | null): l is WorkoutLocation & { lat: number; lng: number } =>
  !!l && typeof l.lat === "number" && typeof l.lng === "number" && Number.isFinite(l.lat) && Number.isFinite(l.lng);

export function mapEmbedUrl(l: WorkoutLocation & { lat: number; lng: number }) {
  const d = 0.004; // ~400 m either side
  return `https://www.openstreetmap.org/export/embed.html?bbox=${l.lng - d}%2C${l.lat - d}%2C${l.lng + d}%2C${l.lat + d}&layer=mapnik&marker=${l.lat}%2C${l.lng}`;
}

export function googleMapsUrl(l: WorkoutLocation) {
  const q = hasCoords(l) ? `${l.lat},${l.lng}` : [l.name, l.address].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

/** Places used before, most used first (so your gym is one tap away). */
export async function recentPlaces(limit = 5): Promise<WorkoutLocation[]> {
  const ws = await db.workouts.orderBy("startedAt").reverse().limit(300).toArray();
  const seen = new Map<string, { loc: WorkoutLocation; n: number; last: number }>();
  for (const w of ws) {
    if (!w.location?.name) continue;
    const k = w.location.name.toLowerCase();
    const e = seen.get(k);
    if (e) e.n++; else seen.set(k, { loc: w.location, n: 1, last: w.startedAt });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || b.last - a.last).slice(0, limit).map((e) => e.loc);
}
