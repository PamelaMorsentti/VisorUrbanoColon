/**
 * Cola de Validación — Review AI-detected tree candidates (borrador=true)
 * Inspired by UFEI's detection → validation → inventory pipeline
 */
import * as React from "react"
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet"
import { useListArboles, useUpdateArbol, useDeleteArbol } from "@workspace/api-client-react"
import { useQueryClient } from "@tanstack/react-query"
import { createTreeIcon } from "@/lib/map-utils"
import { COLON_COORDS, DEFAULT_ZOOM } from "@/lib/map-utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/hooks/use-toast"
import { CheckCircle2, Trash2, Cpu, TreePine, Clock, MapPin, AlertTriangle } from "lucide-react"
import L from "leaflet"

// Fix Leaflet icons
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

/** Pending marker — amber/orange */
const pendingIcon = new L.DivIcon({
  html: `<div style="width:14px;height:14px;border-radius:50%;background:#f59e0b;border:2px solid white;box-shadow:0 0 0 2px #f59e0b55;"></div>`,
  className: "",
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

/** Extract Gemini confidence from observaciones string */
function parseConfianza(obs: string | null): number | null {
  if (!obs) return null;
  const m = obs.match(/confianza:\s*(\d+)%/);
  return m ? Number(m[1]) / 100 : null;
}

/** Derive source label from observaciones */
function parseSource(obs: string | null): { label: string; icon: React.ReactNode } {
  if (!obs) return { label: "Desconocida", icon: <Cpu className="w-3.5 h-3.5" /> };
  if (obs.includes("OSM")) return { label: "OpenStreetMap", icon: <TreePine className="w-3.5 h-3.5" /> };
  if (obs.includes("Gemini")) return { label: "Gemini Vision", icon: <Cpu className="w-3.5 h-3.5" /> };
  return { label: "IA", icon: <Cpu className="w-3.5 h-3.5" /> };
}

export default function ValidationQueue() {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = React.useState<number | null>(null)

  const { data, isLoading, refetch } = useListArboles(
    { borrador: true, limit: 500 },
    { query: { refetchInterval: 30_000 } }
  )

  const updateArbol = useUpdateArbol()
  const deleteArbol = useDeleteArbol()

  const candidates = data?.data ?? []
  const total = data?.total ?? 0

  function handleApprove(id: number) {
    updateArbol.mutate(
      { id, data: { borrador: false } },
      {
        onSuccess: () => {
          toast({ title: "Árbol validado", description: `#${id} incorporado al inventario.` })
          refetch()
        },
        onError: () => toast({ title: "Error", description: "No se pudo validar.", variant: "destructive" }),
      }
    )
  }

  function handleReject(id: number) {
    if (!confirm(`¿Eliminar candidato #${id}? Esta acción no se puede deshacer.`)) return
    deleteArbol.mutate(
      { id },
      {
        onSuccess: () => {
          toast({ title: "Candidato eliminado", description: `#${id} rechazado.` })
          if (selectedId === id) setSelectedId(null)
          refetch()
        },
        onError: () => toast({ title: "Error", description: "No se pudo eliminar.", variant: "destructive" }),
      }
    )
  }

  function handleApproveAll() {
    if (!confirm(`¿Validar los ${total} candidatos? Pasarán al inventario oficial.`)) return
    Promise.all(candidates.map((c) => updateArbol.mutateAsync({ id: c.id, data: { borrador: false } })))
      .then(() => { toast({ title: `${total} árboles validados` }); refetch() })
      .catch(() => toast({ title: "Error parcial", variant: "destructive" }))
  }

  const mapCenter: [number, number] = candidates.length > 0
    ? [
        candidates.reduce((s, c) => s + c.latitud, 0) / candidates.length,
        candidates.reduce((s, c) => s + c.longitud, 0) / candidates.length,
      ]
    : COLON_COORDS

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[500px] w-full" />
      </div>
    )
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] lg:h-screen">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold font-display flex items-center gap-2">
            <Clock className="w-6 h-6 text-amber-500" />
            Cola de Validación
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {total === 0
              ? "No hay candidatos pendientes."
              : `${total} candidato${total !== 1 ? "s" : ""} detectado${total !== 1 ? "s" : ""} por IA — requieren revisión.`}
          </p>
        </div>
        {total > 0 && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={() => {
                if (!confirm(`¿Eliminar los ${total} candidatos? No se puede deshacer.`)) return
                Promise.all(candidates.map((c) => deleteArbol.mutateAsync({ id: c.id })))
                  .then(() => { toast({ title: `${total} candidatos eliminados` }); refetch() })
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Rechazar todos
            </Button>
            <Button size="sm" className="gap-1.5" onClick={handleApproveAll}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              Validar todos
            </Button>
          </div>
        )}
      </div>

      {/* Body: map + list */}
      <div className="flex flex-1 overflow-hidden">
        {/* Map */}
        <div className="flex-1 relative z-0">
          {candidates.length > 0 ? (
            <MapContainer center={mapCenter} zoom={DEFAULT_ZOOM} className="h-full w-full">
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; OpenStreetMap'
              />
              {candidates.map((c) => (
                <Marker
                  key={c.id}
                  position={[c.latitud, c.longitud]}
                  icon={selectedId === c.id ? createTreeIcon(null) : pendingIcon}
                  eventHandlers={{ click: () => setSelectedId(c.id) }}
                >
                  <Popup>
                    <div className="min-w-[180px] text-sm space-y-2">
                      <p className="font-bold">Candidato #{c.id}</p>
                      <p className="text-muted-foreground text-xs">{c.observaciones ?? "Sin datos"}</p>
                      <div className="flex gap-1.5 pt-1">
                        <Button size="sm" className="flex-1 h-7 text-xs gap-1" onClick={() => handleApprove(c.id)}>
                          <CheckCircle2 className="w-3 h-3" /> Validar
                        </Button>
                        <Button size="sm" variant="destructive" className="flex-1 h-7 text-xs gap-1" onClick={() => handleReject(c.id)}>
                          <Trash2 className="w-3 h-3" /> Rechazar
                        </Button>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center p-8">
              <CheckCircle2 className="w-16 h-16 text-green-500 mb-4" />
              <h2 className="text-xl font-bold mb-2">¡Todo validado!</h2>
              <p className="text-muted-foreground max-w-md">
                No hay candidatos pendientes. Usá la detección automática en el Mapa Interactivo para encontrar más árboles.
              </p>
            </div>
          )}
        </div>

        {/* Candidate list */}
        <div className="w-80 border-l flex flex-col overflow-hidden bg-background">
          <div className="px-4 py-3 border-b flex items-center justify-between">
            <span className="text-sm font-semibold">
              Candidatos <span className="text-muted-foreground font-normal">({total})</span>
            </span>
            <Badge variant="outline" className="text-amber-600 border-amber-300 bg-amber-50 text-xs">
              Pendiente revisión
            </Badge>
          </div>

          <div className="flex-1 overflow-y-auto divide-y">
            {candidates.length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">
                Sin candidatos pendientes
              </div>
            )}
            {candidates.map((c) => {
              const confianza = parseConfianza(c.observaciones)
              const source = parseSource(c.observaciones)
              const isSelected = selectedId === c.id
              return (
                <div
                  key={c.id}
                  className={`p-3 cursor-pointer transition-colors ${isSelected ? "bg-accent" : "hover:bg-muted/50"}`}
                  onClick={() => setSelectedId(isSelected ? null : c.id)}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {source.icon}
                      <span>{source.label}</span>
                    </div>
                    <span className="text-xs font-mono text-muted-foreground">#{c.id}</span>
                  </div>

                  {confianza !== null && (
                    <div className="flex items-center gap-2 mb-2">
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${confianza >= 0.7 ? "bg-green-500" : confianza >= 0.5 ? "bg-amber-500" : "bg-red-400"}`}
                          style={{ width: `${confianza * 100}%` }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground w-8 text-right">
                        {(confianza * 100).toFixed(0)}%
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-1 text-xs text-muted-foreground mb-2.5">
                    <MapPin className="w-3 h-3 flex-shrink-0" />
                    <span className="font-mono">
                      {c.latitud.toFixed(5)}, {c.longitud.toFixed(5)}
                    </span>
                  </div>

                  {c.parcela_id && (
                    <div className="text-xs text-muted-foreground mb-2.5">
                      Parcela: <span className="font-mono">{c.parcela_id}</span>
                    </div>
                  )}

                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      className="flex-1 h-7 text-xs gap-1"
                      onClick={(e) => { e.stopPropagation(); handleApprove(c.id) }}
                      disabled={updateArbol.isPending}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Validar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10 hover:border-destructive/30"
                      onClick={(e) => { e.stopPropagation(); handleReject(c.id) }}
                      disabled={deleteArbol.isPending}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
