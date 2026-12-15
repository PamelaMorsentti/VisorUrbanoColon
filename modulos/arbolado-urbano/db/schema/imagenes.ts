import {
  pgTable,
  serial,
  integer,
  text,
  pgEnum,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { arboladoTable } from "./arbolado";

export const tipoImagenEnum = pgEnum("tipo_imagen", ["aerea", "calle"]);

export const imagenesTable = pgTable("imagenes", {
  id: serial("id").primaryKey(),
  arbolId: integer("arbol_id")
    .notNull()
    .references(() => arboladoTable.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  tipo: tipoImagenEnum("tipo").notNull().default("aerea"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertImagenSchema = createInsertSchema(imagenesTable).omit({
  id: true,
  createdAt: true,
});

export type InsertImagen = z.infer<typeof insertImagenSchema>;
export type Imagen = typeof imagenesTable.$inferSelect;
