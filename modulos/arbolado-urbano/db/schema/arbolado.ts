import {
  pgTable,
  serial,
  text,
  boolean,
  numeric,
  date,
  timestamp,
  pgEnum,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createUpdateSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const estadoEnum = pgEnum("estado_arbol", ["bueno", "regular", "malo"]);
export const fuenteDatoEnum = pgEnum("fuente_dato", ["ia", "manual", "drone"]);

export const arboladoTable = pgTable("arbolado", {
  id: serial("id").primaryKey(),
  latitud: numeric("latitud", { precision: 12, scale: 8 }).notNull(),
  longitud: numeric("longitud", { precision: 12, scale: 8 }).notNull(),
  especie: text("especie"),
  especieConfirmada: boolean("especie_confirmada").notNull().default(false),
  estado: estadoEnum("estado"),
  alturaEstimada: numeric("altura_estimada", { precision: 6, scale: 2 }),
  diametroCopa: numeric("diametro_copa", { precision: 6, scale: 2 }),
  parcelaId: text("parcela_id"),
  calle: text("calle"),
  numeroAproximado: text("numero_aproximado"),
  observaciones: text("observaciones"),
  fechaRelevamiento: date("fecha_relevamiento", { mode: "string" }).notNull().$defaultFn(
    () => new Date().toISOString().split("T")[0]!,
  ),
  fuenteDato: fuenteDatoEnum("fuente_dato").notNull().default("manual"),
  borrador: boolean("borrador").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertArbolSchema = createInsertSchema(arboladoTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const updateArbolSchema = createUpdateSchema(arboladoTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertArbol = z.infer<typeof insertArbolSchema>;
export type UpdateArbol = z.infer<typeof updateArbolSchema>;
export type Arbol = typeof arboladoTable.$inferSelect;
