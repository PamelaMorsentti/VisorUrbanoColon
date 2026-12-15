/**
 * In-memory cache of cadastral parcels for point-in-polygon lookup.
 * Loaded lazily on first call; stays in memory for the server's lifetime.
 */
import { db } from "@workspace/db";
import { parcelasTable } from "@workspace/db";
import type { Feature, Polygon, MultiPolygon } from "geojson";
import { booleanPointInPolygon, point as turfPoint } from "@turf/turf";

type ParcelEntry = {
  ncp: string;
  feature: Feature<Polygon | MultiPolygon>;
};

let _cache: ParcelEntry[] | null = null;

async function loadCache(): Promise<ParcelEntry[]> {
  const rows = await db
    .select({ ncp: parcelasTable.ncp, geometry: parcelasTable.geometry })
    .from(parcelasTable);

  const entries: ParcelEntry[] = [];
  for (const row of rows) {
    try {
      const geom = JSON.parse(row.geometry) as Polygon | MultiPolygon;
      if (
        geom &&
        (geom.type === "Polygon" || geom.type === "MultiPolygon")
      ) {
        entries.push({
          ncp: row.ncp,
          feature: { type: "Feature", geometry: geom, properties: {} },
        });
      }
    } catch {
      // Skip malformed geometries
    }
  }
  return entries;
}

export async function getParcelasCache(): Promise<ParcelEntry[]> {
  if (!_cache) {
    _cache = await loadCache();
  }
  return _cache;
}

/** Invalidate the cache (call after bulk parcel import). */
export function invalidateParcelasCache() {
  _cache = null;
}

/**
 * Find the NCP of the cadastral parcel that contains the given WGS84 point.
 * Returns null if no parcel matches.
 */
export async function findParcelForPoint(
  lat: number,
  lng: number
): Promise<string | null> {
  const parcelas = await getParcelasCache();
  const pt = turfPoint([lng, lat]);
  for (const p of parcelas) {
    if (booleanPointInPolygon(pt, p.feature)) {
      return p.ncp;
    }
  }
  return null;
}
