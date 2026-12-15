/**
 * POST /api/deteccion/osm    — Import trees from OpenStreetMap Overpass API
 * POST /api/deteccion/vision — Detect trees via Gemini Vision (multi-tile satellite analysis)
 *
 * Inspired by UFEI California Urban Tree Map methodology:
 *   - Full bbox coverage (all z18 tiles, capped at 9)
 *   - Pixel-coordinate output → server-side lat/lng conversion
 *   - Tile-boundary duplicate clustering (~4m threshold)
 *   - Confidence-based filtering (threshold: 0.3)
 */
import { Router } from "express";
import { db } from "@workspace/db";
import { arboladoTable } from "@workspace/db";
import { like } from "drizzle-orm";
import type { InferInsertModel } from "drizzle-orm";
import { findParcelForPoint } from "../lib/parcelas-cache.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

export const deteccionRouter = Router();
type ArbolInsert = InferInsertModel<typeof arboladoTable>;

// ── Geo helpers ───────────────────────────────────────────────────────────────

function parseBbox(query: Record<string, unknown>): {
  minLat: number; minLng: number; maxLat: number; maxLng: number;
} | null {
  const minLat = Number(query["minLat"]);
  const minLng = Number(query["minLng"]);
  const maxLat = Number(query["maxLat"]);
  const maxLng = Number(query["maxLng"]);
  if ([minLat, minLng, maxLat, maxLng].some(isNaN)) return null;
  if (minLat >= maxLat || minLng >= maxLng) return null;
  return { minLat, minLng, maxLat, maxLng };
}

/** Slippy map tile index from WGS84 coords */
function latLngToTile(lat: number, lng: number, z: number) {
  const n = Math.pow(2, z);
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { x, y };
}

/** WGS84 bounds of a slippy map tile */
function tileBounds(x: number, y: number, z: number) {
  const n = Math.pow(2, z);
  const minLng = (x / n) * 360 - 180;
  const maxLng = ((x + 1) / n) * 360 - 180;
  const toLat = (yi: number) =>
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * yi) / n))) * 180) / Math.PI;
  return { minLat: toLat(y + 1), maxLat: toLat(y), minLng, maxLng };
}

/** Convert pixel coords (0–255, top-left origin) to WGS84 using tile bounds */
function pixelToLatLng(
  px: number, py: number,
  tileX: number, tileY: number, zoom: number
) {
  const b = tileBounds(tileX, tileY, zoom);
  const lat = b.maxLat - (py / 256) * (b.maxLat - b.minLat);
  const lng = b.minLng  + (px / 256) * (b.maxLng - b.minLng);
  return { lat, lng };
}

/** Remove detections within ~4 m of each other (tile-boundary dedup) */
function clusterByProximity<T extends { lat: number; lng: number }>(
  points: T[],
  threshold = 0.000036
): T[] {
  const out: T[] = [];
  for (const p of points) {
    const near = out.find(
      (c) => Math.abs(c.lat - p.lat) < threshold && Math.abs(c.lng - p.lng) < threshold
    );
    if (!near) out.push(p);
  }
  return out;
}

// ── POST /api/deteccion/osm ────────────────────────────────────────────────────
deteccionRouter.post("/osm", async (req, res, next) => {
  try {
    const bbox = parseBbox(req.query as Record<string, unknown>);
    if (!bbox) {
      res.status(400).json({ error: "Proporcionar minLat, minLng, maxLat, maxLng válidos" });
      return;
    }
    const { minLat, minLng, maxLat, maxLng } = bbox;

    const overpassQuery = `[out:json][timeout:25];
node["natural"="tree"](${minLat},${minLng},${maxLat},${maxLng});
out body;`;

    const overpassRes = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: overpassQuery,
      headers: { "Content-Type": "text/plain" },
    });
    if (!overpassRes.ok) {
      res.status(502).json({ error: "Error consultando Overpass API" });
      return;
    }

    const overpassData = await overpassRes.json() as {
      elements: Array<{ id: number; lat: number; lon: number; tags?: Record<string, string> }>;
    };

    const nodes = overpassData.elements ?? [];
    let insertados = 0;
    let omitidos = 0;
    const errores: string[] = [];

    for (const node of nodes) {
      try {
        const osmTag = `OSM:#${node.id}`;
        // Idempotency: skip already-imported OSM node
        const existing = await db
          .select({ id: arboladoTable.id })
          .from(arboladoTable)
          .where(like(arboladoTable.observaciones, `%${osmTag}%`))
          .limit(1);
        if (existing.length > 0) { omitidos++; continue; }

        const parcelaId = await findParcelForPoint(node.lat, node.lon);
        const especie = node.tags?.["species"] ?? node.tags?.["species:es"] ?? node.tags?.["name"] ?? null;
        const insertRow: ArbolInsert = {
          latitud: String(node.lat),
          longitud: String(node.lon),
          especie,
          fuenteDato: "ia",
          borrador: true,
          parcelaId,
          observaciones: `Importado desde ${osmTag}`,
        };
        await db.insert(arboladoTable).values(insertRow);
        insertados++;
      } catch (e) {
        errores.push(String(e));
      }
    }

    res.json({ total_osm: nodes.length, insertados, omitidos, errores: errores.slice(0, 10) });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/deteccion/vision ─────────────────────────────────────────────────
deteccionRouter.post("/vision", async (req, res, next) => {
  try {
    const bbox = parseBbox(req.query as Record<string, unknown>);
    if (!bbox) {
      res.status(400).json({ error: "Proporcionar minLat, minLng, maxLat, maxLng válidos" });
      return;
    }
    const { minLat, minLng, maxLat, maxLng } = bbox;

    const apiKey = process.env["GEMINI_API_KEY"];
    if (!apiKey) {
      res.status(500).json({ error: "GEMINI_API_KEY no configurada" });
      return;
    }

    const ZOOM = 18;
    const MAX_TILES = 9; // 3×3 max to avoid rate limits and latency

    // Compute all z18 tiles covering the bbox (NW→SE)
    const { x: x0, y: y0 } = latLngToTile(maxLat, minLng, ZOOM); // NW (top-left)
    const { x: x1, y: y1 } = latLngToTile(minLat, maxLng, ZOOM); // SE (bottom-right)

    const allTileCoords: Array<{ x: number; y: number }> = [];
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        allTileCoords.push({ x: tx, y: ty });
      }
    }
    // Cap: prefer center tiles when truncating
    const tiles = allTileCoords.length <= MAX_TILES
      ? allTileCoords
      : allTileCoords.slice(
          Math.floor((allTileCoords.length - MAX_TILES) / 2),
          Math.floor((allTileCoords.length - MAX_TILES) / 2) + MAX_TILES
        );

    const genai = new GoogleGenerativeAI(apiKey);
    const model = genai.getGenerativeModel({ model: "gemini-2.0-flash" });

    type RawDetection = { lat: number; lng: number; confianza: number; descripcion: string };
    const rawDetections: RawDetection[] = [];
    const tileErrors: string[] = [];

    // Process each tile sequentially (Gemini rate limit friendly)
    for (const { x, y } of tiles) {
      const tb = tileBounds(x, y, ZOOM);
      const tileUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${ZOOM}/${y}/${x}`;

      try {
        const tileRes = await fetch(tileUrl);
        if (!tileRes.ok) {
          tileErrors.push(`Tile (${x},${y}): HTTP ${tileRes.status}`);
          continue;
        }

        const imgBytes = await tileRes.arrayBuffer();
        const base64Image = Buffer.from(imgBytes).toString("base64");
        const mimeType = (tileRes.headers.get("content-type") ?? "image/jpeg") as string;

        const prompt = `You are analyzing a satellite imagery tile for urban tree detection in Colón, Entre Ríos, Argentina (South America).

Image: 256×256 pixel aerial satellite view at ~0.5 m/pixel resolution.
Tile geographic bounds (WGS84):
  North / top-left row:    ${tb.maxLat.toFixed(7)}° lat
  South / bottom-right row: ${tb.minLat.toFixed(7)}° lat
  West  / left column:     ${tb.minLng.toFixed(7)}° lng
  East  / right column:    ${tb.maxLng.toFixed(7)}° lng

HOW TREES LOOK in this type of RGB aerial imagery:
- Circular or oval canopy crowns, typically 3–15 m in diameter
- Medium to dark green with granular/textured surface (unlike smooth grass or lawns)
- Cast a shadow on one side (in Southern Hemisphere: shadow falls south-to-east)
- Clearly distinct from buildings (rectangular shapes with hard edges) and grass (uniform, brighter green)
- Found on sidewalks (veredas), medians, plazas, parks, and private yards

Your task: identify the PIXEL CENTER of each tree crown.
Coordinate system: px=0,py=0 is the TOP-LEFT (NW) corner; px=255,py=255 is BOTTOM-RIGHT (SE) corner.

Respond with ONLY a valid JSON array — absolutely no markdown, no prose:
[{"px":<0-255>,"py":<0-255>,"confidence":<0.0-1.0>,"crown_diameter_m":<estimated_int>}]

If no trees are clearly visible, respond: []`;

        const result = await model.generateContent([
          { inlineData: { data: base64Image, mimeType } },
          { text: prompt },
        ]);

        const raw = result.response.text().trim()
          .replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "").trim();

        let tileDetections: Array<{ px: number; py: number; confidence: number; crown_diameter_m?: number }>;
        try {
          tileDetections = JSON.parse(raw);
          if (!Array.isArray(tileDetections)) tileDetections = [];
        } catch {
          tileErrors.push(`Tile (${x},${y}): JSON parse failed — "${raw.substring(0, 80)}"`);
          continue;
        }

        for (const d of tileDetections) {
          if (typeof d.px !== "number" || typeof d.py !== "number") continue;
          const px = Math.max(0, Math.min(255, Math.round(d.px)));
          const py = Math.max(0, Math.min(255, Math.round(d.py)));
          const { lat, lng } = pixelToLatLng(px, py, x, y, ZOOM);
          rawDetections.push({
            lat, lng,
            confianza: typeof d.confidence === "number" ? d.confidence : 0.5,
            descripcion: d.crown_diameter_m ? `Copa ~${d.crown_diameter_m} m` : "",
          });
        }
      } catch (e) {
        tileErrors.push(`Tile (${x},${y}): ${String(e).substring(0, 120)}`);
      }
    }

    // Cluster tile-boundary duplicates (~4 m threshold ≈ 0.000036°)
    const clustered = clusterByProximity(rawDetections);

    // Insert high-confidence detections
    const MIN_CONFIDENCE = 0.3;
    let insertados = 0;
    const insertErrors: string[] = [];

    for (const d of clustered) {
      if (d.confianza < MIN_CONFIDENCE) continue;
      try {
        const parcelaId = await findParcelForPoint(d.lat, d.lng);
        const insertRow: ArbolInsert = {
          latitud: String(d.lat),
          longitud: String(d.lng),
          fuenteDato: "ia",
          borrador: true,
          parcelaId,
          observaciones: [
            `Detectado por Gemini Vision (confianza: ${(d.confianza * 100).toFixed(0)}%)`,
            d.descripcion,
          ].filter(Boolean).join(" — "),
        };
        await db.insert(arboladoTable).values(insertRow);
        insertados++;
      } catch (e) {
        insertErrors.push(String(e));
      }
    }

    res.json({
      tiles_en_bbox: allTileCoords.length,
      tiles_analizados: tiles.length,
      detecciones_raw: rawDetections.length,
      detecciones_cluster: clustered.length,
      insertados,
      errores_tile: tileErrors.slice(0, 5),
      errores_insert: insertErrors.slice(0, 5),
    });
  } catch (err) {
    next(err);
  }
});
