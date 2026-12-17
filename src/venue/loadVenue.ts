import type { VenueConfig } from "./types";

/** The final Round 2 venue, shared by the viewer and alignment tool on every deployment. */
export const DEFAULT_VENUE = "friend-living-room";

/** Reads ?venue=<id> from the URL, falling back to the default venue. */
export function venueIdFromUrl(): string {
  const id = new URLSearchParams(window.location.search).get("venue");
  return id && /^[a-z0-9-_]+$/i.test(id) ? id : DEFAULT_VENUE;
}

/** Venue folders live in public/venues/<id>/, or on remote storage via VITE_VENUE_BASE. */
export function venueBase(id: string): string {
  const remote = import.meta.env.VITE_VENUE_BASE as string | undefined;
  // Without remote storage, venues live under public/, served from the app's base path
  // (e.g. /experience/ when the viewer sits inside the landing site).
  return `${remote ? remote.replace(/\/$/, "") : `${import.meta.env.BASE_URL}venues`}/${id}/`;
}

/** One entry of venues/index.json: the venues the viewer offers to switch between. */
export interface VenueListing {
  id: string;
  name: string;
  subtitle?: string;
}

/** The list of venues to switch between (venues/index.json). Empty when there is none. */
export async function loadVenueList(): Promise<VenueListing[]> {
  try {
    const res = await fetch(venueBase("index.json").replace(/\/$/, ""), { cache: "no-store" });
    if (!res.ok) return [];
    const list = ((await res.json()) as { venues?: VenueListing[] }).venues ?? [];
    return list.filter((v) => typeof v?.id === "string" && /^[a-z0-9-_]+$/i.test(v.id) && typeof v.name === "string");
  } catch {
    return [];
  }
}

export async function loadVenue(id: string): Promise<VenueConfig> {
  const base = venueBase(id);
  const res = await fetch(`${base}venue.json`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Couldn't find venue "${id}". Check public/venues/${id}/venue.json.`);
  const venue = (await res.json()) as VenueConfig;
  // Relative asset paths in venue.json are resolved against the venue folder.
  const resolve = (url: string) => (/^(https?:)?\/\//.test(url) || url.startsWith("/") ? url : base + url);
  if (venue.splat) venue.splat.url = resolve(venue.splat.url);
  if (venue.points) venue.points.url = resolve(venue.points.url);
  if (venue.collider.url !== "demo") venue.collider.url = resolve(venue.collider.url);
  if (venue.collider.hiResUrl) venue.collider.hiResUrl = resolve(venue.collider.hiResUrl);
  if (venue.collider.arUrl) venue.collider.arUrl = resolve(venue.collider.arUrl);
  return venue;
}
