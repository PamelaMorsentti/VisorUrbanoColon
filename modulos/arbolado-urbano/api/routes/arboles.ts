import { Router } from "express";
import { db } from "@workspace/db";
import { arboladoTable } from "@workspace/db";
import { eq, ilike, and, sql, desc, isNotNull } from "drizzle-orm";
import type { InferInsertModel } from "drizzle-orm";
import {
  ListArbolesQueryParams,
  CreateArbolBody,
  UpdateArbolBody,
  GetArbolParams,
  UpdateArbolParams,
  DeleteArbolParams,
  GetArbolesGeoJsonQueryParams,
} from "@workspace/api-zod";
import { findParcelForPoint } from "../lib/parcelas-cache.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

type ArbolInsert = InferInsertModel<typeof arboladoTable>;

const router = Router();

// Helper to serialize a DB row to the API Arbol shape
function serializeArbol(row: typeof arboladoTable.$inferSelect) {
  return {
    id: row.id,
    latitud: Number(row.latitud),
    longitud: Number(row.longitud),
    especie: row.especie ?? null,
    especie_confirmada: row.especieConfirmada,
    estado: row.estado ?? null,
    altura_estimada: row.alturaEstimada != null ? Number(row.alturaEstimada) : null,
    diametro_copa: row.diametroCopa != null ? Number(row.diametroCopa) : null,
    parcela_id: row.parcelaId ?? null,
    calle: row.calle ?? null,
    numero_aproximado: row.numeroAproximado ?? null,
    observaciones: row.observaciones ?? null,
    fecha_relevamiento: row.fechaRelevamiento,
    fuente_dato: row.fuenteDato,
    borrador: row.borrador,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// GET /api/arboles/stats  (only confirmed trees)
router.get("/stats", async (req, res) => {
  const base = eq(arboladoTable.borrador, false);

  const total = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(arboladoTable)
    .where(base);

  const sinEspecie = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(arboladoTable)
    .where(and(base, sql`especie IS NULL OR especie = ''`));

  const confirmados = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(arboladoTable)
    .where(and(base, eq(arboladoTable.especieConfirmada, true)));

  const borradores = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(arboladoTable)
    .where(eq(arboladoTable.borrador, true));

  const porEstado = await db
    .select({ estado: arboladoTable.estado, count: sql<number>`count(*)::int` })
    .from(arboladoTable)
    .where(base)
    .groupBy(arboladoTable.estado);

  const porFuente = await db
    .select({ fuente: arboladoTable.fuenteDato, count: sql<number>`count(*)::int` })
    .from(arboladoTable)
    .where(base)
    .groupBy(arboladoTable.fuenteDato);

  const porEspecie = await db
    .select({ especie: arboladoTable.especie, count: sql<number>`count(*)::int` })
    .from(arboladoTable)
    .where(and(base, isNotNull(arboladoTable.especie)))
    .groupBy(arboladoTable.especie)
    .orderBy(desc(sql`count(*)`))
    .limit(20);

  const estadoCounts: Record<string, number> = { bueno: 0, regular: 0, malo: 0, sin_dato: 0 };
  for (const row of porEstado) {
    if (row.estado == null) estadoCounts["sin_dato"] = row.count;
    else estadoCounts[row.estado] = row.count;
  }

  const fuenteCounts: Record<string, number> = { ia: 0, manual: 0, drone: 0 };
  for (const row of porFuente) {
    if (row.fuente) fuenteCounts[row.fuente] = row.count;
  }

  res.json({
    total: total[0]?.count ?? 0,
    sin_especie: sinEspecie[0]?.count ?? 0,
    confirmados: confirmados[0]?.count ?? 0,
    borradores: borradores[0]?.count ?? 0,
    por_estado: estadoCounts,
    por_fuente: fuenteCounts,
    por_especie: porEspecie.map((r) => ({ especie: r.especie!, cantidad: r.count })),
  });
});

// GET /api/arboles/geojson  (only confirmed trees by default)
router.get("/geojson", async (req, res) => {
  const query = GetArbolesGeoJsonQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Parámetros inválidos" });
    return;
  }

  const conditions = [eq(arboladoTable.borrador, false)];
  const { especie, estado, calle, fuente_dato } = query.data;
  if (especie) conditions.push(ilike(arboladoTable.especie, `%${especie}%`));
  if (estado) conditions.push(eq(arboladoTable.estado, estado as "bueno" | "regular" | "malo"));
  if (calle) conditions.push(ilike(arboladoTable.calle, `%${calle}%`));
  if (fuente_dato) conditions.push(eq(arboladoTable.fuenteDato, fuente_dato as "ia" | "manual" | "drone"));

  const rows = await db
    .select()
    .from(arboladoTable)
    .where(and(...conditions));

  const featureCollection = {
    type: "FeatureCollection",
    features: rows.map((row) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [Number(row.longitud), Number(row.latitud)],
      },
      properties: serializeArbol(row),
    })),
  };

  res.json(featureCollection);
});

// GET /api/arboles
router.get("/", async (req, res) => {
  const query = ListArbolesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Parámetros inválidos" });
    return;
  }

  const {
    especie, estado, calle, fuente_dato, parcela_id,
    especie_confirmada, borrador, limit = 100, offset = 0,
  } = query.data;

  // By default only show confirmed trees (borrador=false); pass borrador=true to see candidates
  const conditions = [eq(arboladoTable.borrador, borrador === true ? true : false)];
  if (especie) conditions.push(ilike(arboladoTable.especie, `%${especie}%`));
  if (estado) conditions.push(eq(arboladoTable.estado, estado as "bueno" | "regular" | "malo"));
  if (calle) conditions.push(ilike(arboladoTable.calle, `%${calle}%`));
  if (fuente_dato) conditions.push(eq(arboladoTable.fuenteDato, fuente_dato as "ia" | "manual" | "drone"));
  if (parcela_id) conditions.push(ilike(arboladoTable.parcelaId, `%${parcela_id}%`));
  if (especie_confirmada !== undefined) conditions.push(eq(arboladoTable.especieConfirmada, especie_confirmada));

  const where = and(...conditions);

  const [rows, totalResult] = await Promise.all([
    db.select().from(arboladoTable).where(where).orderBy(desc(arboladoTable.createdAt)).limit(limit!).offset(offset!),
    db.select({ count: sql<number>`count(*)::int` }).from(arboladoTable).where(where),
  ]);

  res.json({
    data: rows.map(serializeArbol),
    total: totalResult[0]?.count ?? 0,
  });
});

// POST /api/arboles
router.post("/", async (req, res) => {
  const body = CreateArbolBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Datos inválidos", details: body.error.issues });
    return;
  }

  const data = body.data;

  // Auto-link to cadastral parcel via point-in-polygon
  let parcelaId = data.parcela_id ?? null;
  if (!parcelaId && data.latitud != null && data.longitud != null) {
    try {
      parcelaId = await findParcelForPoint(Number(data.latitud), Number(data.longitud));
    } catch {
      // Non-fatal: proceed without parcel link
    }
  }

  const insertValues: ArbolInsert = {
    latitud: String(data.latitud),
    longitud: String(data.longitud),
    especie: data.especie ?? null,
    especieConfirmada: data.especie_confirmada ?? false,
    estado: (data.estado as "bueno" | "regular" | "malo") ?? null,
    alturaEstimada: data.altura_estimada != null ? String(data.altura_estimada) : null,
    diametroCopa: data.diametro_copa != null ? String(data.diametro_copa) : null,
    parcelaId,
    calle: data.calle ?? null,
    numeroAproximado: data.numero_aproximado ?? null,
    observaciones: data.observaciones ?? null,
    fuenteDato: (data.fuente_dato as "ia" | "manual" | "drone") ?? "manual",
    borrador: data.borrador ?? false,
    ...(data.fecha_relevamiento ? { fechaRelevamiento: String(data.fecha_relevamiento) } : {}),
  };

  const inserted = await db
    .insert(arboladoTable)
    .values(insertValues)
    .returning();

  res.status(201).json(serializeArbol(inserted[0]!));
});

// GET /api/arboles/:id
router.get("/:id", async (req, res) => {
  const params = GetArbolParams.safeParse({ id: Number(req.params["id"]) });
  if (!params.success) {
    res.status(400).json({ error: "ID inválido" });
    return;
  }

  const row = await db.select().from(arboladoTable).where(eq(arboladoTable.id, params.data.id)).limit(1);
  if (!row[0]) {
    res.status(404).json({ error: "Árbol no encontrado" });
    return;
  }

  res.json(serializeArbol(row[0]));
});

// PATCH /api/arboles/:id
router.patch("/:id", async (req, res) => {
  const params = UpdateArbolParams.safeParse({ id: Number(req.params["id"]) });
  const body = UpdateArbolBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Datos inválidos" });
    return;
  }

  const data = body.data;
  const updateData: Record<string, unknown> = {};

  if (data.latitud !== undefined) updateData["latitud"] = String(data.latitud);
  if (data.longitud !== undefined) updateData["longitud"] = String(data.longitud);
  if ("especie" in data) updateData["especie"] = data.especie ?? null;
  if (data.especie_confirmada !== undefined) updateData["especieConfirmada"] = data.especie_confirmada;
  if ("estado" in data) updateData["estado"] = data.estado ?? null;
  if ("altura_estimada" in data) updateData["alturaEstimada"] = data.altura_estimada != null ? String(data.altura_estimada) : null;
  if ("diametro_copa" in data) updateData["diametroCopa"] = data.diametro_copa != null ? String(data.diametro_copa) : null;
  if ("parcela_id" in data) updateData["parcelaId"] = data.parcela_id ?? null;
  if ("calle" in data) updateData["calle"] = data.calle ?? null;
  if ("numero_aproximado" in data) updateData["numeroAproximado"] = data.numero_aproximado ?? null;
  if ("observaciones" in data) updateData["observaciones"] = data.observaciones ?? null;
  if (data.fecha_relevamiento !== undefined) updateData["fechaRelevamiento"] = String(data.fecha_relevamiento);
  if (data.fuente_dato !== undefined) updateData["fuenteDato"] = data.fuente_dato;
  if (data.borrador !== undefined) updateData["borrador"] = data.borrador;

  // Re-run point-in-polygon if coordinates changed and parcel not explicitly set
  if ((data.latitud !== undefined || data.longitud !== undefined) && !("parcela_id" in data)) {
    try {
      const existing = await db
        .select({ lat: arboladoTable.latitud, lng: arboladoTable.longitud })
        .from(arboladoTable)
        .where(eq(arboladoTable.id, params.data.id))
        .limit(1);
      if (existing[0]) {
        const lat = data.latitud != null ? Number(data.latitud) : Number(existing[0].lat);
        const lng = data.longitud != null ? Number(data.longitud) : Number(existing[0].lng);
        const parcelaId = await findParcelForPoint(lat, lng);
        updateData["parcelaId"] = parcelaId;
      }
    } catch {
      // Non-fatal
    }
  }

  const updated = await db
    .update(arboladoTable)
    .set(updateData)
    .where(eq(arboladoTable.id, params.data.id))
    .returning();

  if (!updated[0]) {
    res.status(404).json({ error: "Árbol no encontrado" });
    return;
  }

  res.json(serializeArbol(updated[0]));
});

// POST /api/arboles/:id/identificar-especie
// Accepts { imageBase64, mimeType } — calls Gemini Vision, returns species suggestion
router.post("/:id/identificar-especie", async (req, res) => {
  const params = GetArbolParams.safeParse({ id: Number(req.params["id"]) });
  if (!params.success) {
    res.status(400).json({ error: "ID inválido" });
    return;
  }

  const { imageBase64, mimeType } = req.body as Record<string, string>;
  if (!imageBase64 || typeof imageBase64 !== "string") {
    res.status(400).json({ error: "Se requiere imageBase64 en el cuerpo" });
    return;
  }

  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) {
    res.status(500).json({ error: "GEMINI_API_KEY no configurada" });
    return;
  }

  // Get tree location for regional context
  const rows = await db
    .select({ latitud: arboladoTable.latitud, longitud: arboladoTable.longitud })
    .from(arboladoTable)
    .where(eq(arboladoTable.id, params.data.id))
    .limit(1);

  const locationCtx = rows[0]
    ? `El árbol está ubicado en Colón, Entre Ríos, Argentina (${rows[0].latitud}, ${rows[0].longitud}).`
    : "El árbol está en Colón, Entre Ríos, Argentina.";

  const genai = new GoogleGenerativeAI(apiKey);
  const model = genai.getGenerativeModel({ model: "gemini-2.0-flash" });

  const prompt = `Eres un botánico municipal especializado en arbolado urbano de Argentina. Analiza esta foto de un árbol urbano.

${locationCtx}

Las especies más comunes en el arbolado de Colón, ER incluyen:
Jacarandá, Tipa colorada, Ligustro (troeno), Fresno americano, Paraíso, Liquidámbar, Plátano, Palo borracho, Lapacho, Ombú, Eucaliptus, Álamo, Sauce llorón, Naranjo.

Identificá la especie basándote en: forma y textura de la copa, corteza, hojas, flores o frutos si son visibles, y el contexto de vereda urbana argentina.

Respondé SOLO con JSON válido (sin markdown):
{
  "nombre_comun": "<nombre vulgar en español>",
  "nombre_cientifico": "<Género especie, o null si no podés determinar>",
  "confianza": <0.0 a 1.0>,
  "descripcion": "<1-2 frases con las características observadas>",
  "caracteristicas": ["<rasgo visible 1>", "<rasgo visible 2>", "<rasgo visible 3>"],
  "alternativas": ["<segunda opción>", "<tercera opción>"]
}`;

  try {
    const result = await genai
      .getGenerativeModel({ model: "gemini-2.0-flash" })
      .generateContent([
        { inlineData: { data: imageBase64, mimeType: mimeType ?? "image/jpeg" } },
        { text: prompt },
      ]);

    const raw = result.response.text().trim()
      .replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "").trim();

    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch (e: any) {
    res.status(422).json({ error: "No se pudo identificar la especie", raw: String(e) });
  }
});

// DELETE /api/arboles/:id
router.delete("/:id", async (req, res) => {
  const params = DeleteArbolParams.safeParse({ id: Number(req.params["id"]) });
  if (!params.success) {
    res.status(400).json({ error: "ID inválido" });
    return;
  }

  const deleted = await db.delete(arboladoTable).where(eq(arboladoTable.id, params.data.id)).returning();
  if (!deleted[0]) {
    res.status(404).json({ error: "Árbol no encontrado" });
    return;
  }

  res.status(204).send();
});

export default router;
