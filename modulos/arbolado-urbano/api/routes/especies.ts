import { Router } from "express";
import { db } from "@workspace/db";
import { arboladoTable } from "@workspace/db";
import { isNotNull, sql, asc } from "drizzle-orm";

const router = Router();

// GET /api/especies
router.get("/", async (_req, res) => {
  const rows = await db
    .selectDistinct({ especie: arboladoTable.especie })
    .from(arboladoTable)
    .where(isNotNull(arboladoTable.especie))
    .orderBy(asc(arboladoTable.especie));

  const especies = rows
    .map((r) => r.especie)
    .filter((e): e is string => !!e && e.trim() !== "");

  res.json({ data: especies });
});

export default router;
