import L from "leaflet";
import { ArbolEstado } from "@workspace/api-client-react";

export const getMarkerColor = (estado: string | null | undefined): string => {
  if (!estado) return "#6b7280"; // Sin dato -> Gris
  switch (estado) {
    case ArbolEstado.bueno: return "#16a34a"; // Verde
    case ArbolEstado.regular: return "#f97316"; // Naranja
    case ArbolEstado.malo: return "#dc2626"; // Rojo
    default: return "#6b7280";
  }
};

export const createTreeIcon = (estado: string | null | undefined) => {
  const color = getMarkerColor(estado);
  return L.divIcon({
    className: "custom-leaflet-marker",
    html: `<div style="background-color: ${color}; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.4);"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    popupAnchor: [0, -7]
  });
};

export const COLON_COORDS: [number, number] = [-32.2235, -58.1448];
export const DEFAULT_ZOOM = 14;
