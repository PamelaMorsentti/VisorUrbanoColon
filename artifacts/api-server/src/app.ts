import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes/index.ts";
import { logger } from "./lib/logger.ts";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
// CORS: solo orígenes conocidos (sitio publicado y desarrollo local).
// Se puede ampliar con ALLOWED_ORIGINS="https://a.com,https://b.com".
const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS ||
    "https://visorurbanocolon.netlify.app,http://localhost:5173,http://localhost:5180,http://127.0.0.1:5173")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
);
app.use(
  cors({
    origin(origin, callback) {
      // Sin Origin = misma máquina / herramientas (curl, scripts): permitido.
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(null, false);
    },
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
