import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

const rawPort = process.env.PORT;
const port = Number(rawPort ?? "5173");

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "http://localhost:5180",
        changeOrigin: true,
      },
      // Alturas de los ríos de la Prefectura (igual que netlify.toml): ver src/lib/rioUruguay.ts
      "/prefectura-alturas": {
        target: "https://contenidosweb.prefecturanaval.gob.ar",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/prefectura-alturas/, "/alturas"),
      },
      // Intermediario WMS (igual que netlify.toml): ver src/lib/wmsProxy.ts
      "/wms-proxy/ideer": {
        target: "https://geoservicios.entrerios.gov.ar",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/wms-proxy\/ideer/, ""),
      },
      "/wms-proxy/ign": {
        target: "https://wms.ign.gob.ar",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/wms-proxy\/ign/, ""),
      },
      "/wms-proxy/inta": {
        target: "https://geointa.inta.gob.ar",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/wms-proxy\/inta/, ""),
      },
      "/wms-proxy/conae": {
        target: "https://geoservicios.conae.gov.ar",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/wms-proxy\/conae/, ""),
      },
      "/wms-proxy/conae2": {
        target: "https://geoservicios2.conae.gov.ar",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/wms-proxy\/conae2/, ""),
      },
      "/wms-proxy/ambiente": {
        target: "https://sig.ambiente.gob.ar",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/wms-proxy\/ambiente/, ""),
      },
      "/wms-proxy/segemar": {
        target: "https://repositorio.segemar.gov.ar",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/wms-proxy\/segemar/, ""),
      },
      "/wms-proxy/terrascope": {
        target: "https://services.terrascope.be",
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/wms-proxy\/terrascope/, ""),
      },
    },
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
