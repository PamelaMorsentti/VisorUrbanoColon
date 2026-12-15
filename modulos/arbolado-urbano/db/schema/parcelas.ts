import {
  pgTable,
  serial,
  text,
  integer,
  numeric,
  timestamp,
} from "drizzle-orm/pg-core";

export const parcelasTable = pgTable("parcelas", {
  id: serial("id").primaryKey(),
  ncp: text("ncp").notNull().unique(),
  sec: integer("sec"),
  gru: integer("gru"),
  nmanz: integer("nmanz"),
  lmanz: text("lmanz"),
  nparc: integer("nparc"),
  lparc: text("lparc"),
  objeto: text("objeto"),
  // "nombre" (titular) omitido a propósito: el visor no guarda datos personales en el repo público
  area: numeric("area", { precision: 18, scale: 6 }),
  geometry: text("geometry").notNull(), // GeoJSON geometry as JSON string
  createdAt: timestamp("created_at").defaultNow(),
});

export type Parcela = typeof parcelasTable.$inferSelect;
export type InsertParcela = typeof parcelasTable.$inferInsert;
