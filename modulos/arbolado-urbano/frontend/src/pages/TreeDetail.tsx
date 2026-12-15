import * as React from "react"
import { useLocation, useParams } from "wouter"
import { useGetArbol, useUpdateArbol, useDeleteArbol, getGetArbolQueryKey } from "@workspace/api-client-react"
import { useQueryClient } from "@tanstack/react-query"
import { formatEstado, getEstadoColor, formatFuente, formatDate } from "@/lib/formatters"
import { MapContainer, TileLayer, Marker } from "react-leaflet"
import { createTreeIcon } from "@/lib/map-utils"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useToast } from "@/hooks/use-toast"
import { ArrowLeft, Edit, Trash2, CheckCircle2, AlertTriangle, TreePine, MapPin } from "lucide-react"

export default function TreeDetail() {
  const params = useParams()
  const id = Number(params.id)
  const [, setLocation] = useLocation()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const { data: arbol, isLoading } = useGetArbol(id, { 
    query: { enabled: !!id, queryKey: getGetArbolQueryKey(id) } 
  })

  const updateArbol = useUpdateArbol()
  const deleteArbol = useDeleteArbol()

  const handleConfirmSpecies = () => {
    if (!arbol) return;
    updateArbol.mutate(
      { id, data: { especie_confirmada: !arbol.especie_confirmada } },
      {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetArbolQueryKey(id), data)
          toast({
            title: data.especie_confirmada ? "Especie confirmada" : "Confirmación revocada",
            description: "El estado de confirmación ha sido actualizado.",
          })
        }
      }
    )
  }

  const handleDelete = () => {
    if (confirm("¿Está seguro de eliminar este registro? Esta acción no se puede deshacer.")) {
      deleteArbol.mutate({ id }, {
        onSuccess: () => {
          toast({ title: "Árbol eliminado", description: "El registro ha sido borrado exitosamente." })
          setLocation("/inventario")
        }
      })
    }
  }

  if (isLoading) {
    return (
      <div className="p-6 max-w-5xl mx-auto w-full space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-10 w-48" />
        </div>
        <Skeleton className="h-40 w-full" />
        <div className="grid md:grid-cols-2 gap-6">
          <Skeleton className="h-[400px] w-full" />
          <Skeleton className="h-[400px] w-full" />
        </div>
      </div>
    )
  }

  if (!arbol) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-4">
        <AlertTriangle className="w-12 h-12 text-muted-foreground" />
        <h2 className="text-2xl font-bold">Árbol no encontrado</h2>
        <p className="text-muted-foreground">El registro solicitado no existe o fue eliminado.</p>
        <Button onClick={() => setLocation("/inventario")} variant="outline">
          Volver al Inventario
        </Button>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-5xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-6">
        <div>
          <Button variant="ghost" size="sm" onClick={() => window.history.back()} className="-ml-3 mb-2 text-muted-foreground">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Volver
          </Button>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight font-display">
              {arbol.especie || "Especie sin identificar"}
            </h1>
            <Badge variant={getEstadoColor(arbol.estado)} className="text-sm px-3 py-1">
              {formatEstado(arbol.estado)}
            </Badge>
          </div>
          <p className="text-sm font-mono text-muted-foreground mt-2">ID Registro: #{arbol.id}</p>
        </div>
        
        <div className="flex items-center gap-2">
          <Button 
            variant={arbol.especie_confirmada ? "secondary" : "outline"} 
            onClick={handleConfirmSpecies}
            disabled={updateArbol.isPending}
            className="gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            {arbol.especie_confirmada ? "Confirmada" : "Confirmar Especie"}
          </Button>
          <Button variant="outline" className="gap-2" onClick={() => alert('Modo edición en desarrollo')}>
            <Edit className="w-4 h-4" /> Editar
          </Button>
          <Button variant="destructive" size="icon" onClick={handleDelete} disabled={deleteArbol.isPending}>
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column - Details */}
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center text-lg">
                <TreePine className="w-5 h-5 mr-2 text-primary" />
                Ficha Biológica
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-6">
                <div>
                  <dt className="text-sm font-medium text-muted-foreground">Especie Registrada</dt>
                  <dd className="mt-1 text-base flex items-center">
                    {arbol.especie || "-"}
                    {arbol.especie_confirmada && <CheckCircle2 className="w-4 h-4 text-primary ml-2" />}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-muted-foreground">Estado Sanitario</dt>
                  <dd className="mt-1 text-base">{formatEstado(arbol.estado)}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-muted-foreground">Altura Estimada</dt>
                  <dd className="mt-1 text-base">{arbol.altura_estimada ? `${arbol.altura_estimada} m` : "-"}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-muted-foreground">Diámetro de Copa</dt>
                  <dd className="mt-1 text-base">{arbol.diametro_copa ? `${arbol.diametro_copa} m` : "-"}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center text-lg">
                <MapPin className="w-5 h-5 mr-2 text-primary" />
                Ubicación y Entorno
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-6">
                <div className="sm:col-span-2">
                  <dt className="text-sm font-medium text-muted-foreground">Dirección</dt>
                  <dd className="mt-1 text-base">{arbol.calle ? `${arbol.calle} ${arbol.numero_aproximado || ''}` : "Sin dirección registrada"}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-muted-foreground">Parcela Catastral</dt>
                  <dd className="mt-1 font-mono text-sm">{arbol.parcela_id || "-"}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-muted-foreground">Coordenadas</dt>
                  <dd className="mt-1 font-mono text-sm">{arbol.latitud.toFixed(6)}, {arbol.longitud.toFixed(6)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Metadatos del Registro</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-6">
                <div>
                  <dt className="text-sm font-medium text-muted-foreground">Fecha de Relevamiento</dt>
                  <dd className="mt-1 text-base">{formatDate(arbol.fecha_relevamiento)}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-muted-foreground">Fuente del Dato</dt>
                  <dd className="mt-1"><Badge variant="outline">{formatFuente(arbol.fuente_dato)}</Badge></dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-sm font-medium text-muted-foreground">Observaciones</dt>
                  <dd className="mt-1 text-sm bg-muted/50 p-4 rounded-md whitespace-pre-wrap">
                    {arbol.observaciones || "Sin observaciones"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Map Context */}
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="h-[300px] w-full relative z-0">
              <MapContainer 
                center={[arbol.latitud, arbol.longitud]} 
                zoom={17} 
                className="h-full w-full"
                zoomControl={false}
                dragging={false}
              >
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <Marker position={[arbol.latitud, arbol.longitud]} icon={createTreeIcon(arbol.estado)} />
              </MapContainer>
              <div className="absolute top-2 right-2 z-[400]">
                <Button variant="secondary" size="sm" className="shadow-md" onClick={() => setLocation('/mapa')}>
                  Ver en mapa principal
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
