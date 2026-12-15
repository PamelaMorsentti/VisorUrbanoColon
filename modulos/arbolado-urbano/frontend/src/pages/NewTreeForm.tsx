import * as React from "react"
import { useLocation } from "wouter"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet"
import { createTreeIcon, COLON_COORDS, DEFAULT_ZOOM } from "@/lib/map-utils"
import { useCreateArbol, useListEspecies } from "@workspace/api-client-react"
import { format } from "date-fns"

import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { useToast } from "@/hooks/use-toast"
import { Loader2, MapPin } from "lucide-react"

// Zod schema matching ArbolInput
const formSchema = z.object({
  latitud: z.number({ required_error: "La latitud es requerida" }),
  longitud: z.number({ required_error: "La longitud es requerida" }),
  especie: z.string().optional(),
  especie_confirmada: z.boolean().default(false),
  estado: z.enum(["bueno", "regular", "malo"]).optional(),
  altura_estimada: z.coerce.number().optional().or(z.literal('')),
  diametro_copa: z.coerce.number().optional().or(z.literal('')),
  parcela_id: z.string().optional(),
  calle: z.string().optional(),
  numero_aproximado: z.string().optional(),
  observaciones: z.string().optional(),
  fecha_relevamiento: z.string(),
  fuente_dato: z.enum(["ia", "manual", "drone"]).default("manual"),
})

function LocationPicker({ onChange, position }: { onChange: (lat: number, lng: number) => void, position: [number, number] | null }) {
  useMapEvents({
    click(e) {
      onChange(e.latlng.lat, e.latlng.lng)
    },
  })
  
  return position ? (
    <Marker position={position} icon={createTreeIcon("bueno")} />
  ) : null;
}

export default function NewTreeForm() {
  const [, setLocation] = useLocation()
  const { toast } = useToast()
  
  // Queries & Mutations
  const createArbol = useCreateArbol()
  const { data: especiesData } = useListEspecies()
  const especiesList = especiesData?.data || []

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      especie_confirmada: false,
      fecha_relevamiento: format(new Date(), "yyyy-MM-dd"),
      fuente_dato: "manual",
    },
  })

  // Watch coordinates to render marker
  const lat = form.watch("latitud")
  const lng = form.watch("longitud")
  const position: [number, number] | null = lat && lng ? [lat, lng] : null;

  async function onSubmit(values: z.infer<typeof formSchema>) {
    // Clean up empty strings that should be null/undefined for numbers
    const cleanValues = {
      ...values,
      altura_estimada: values.altura_estimada === '' ? undefined : values.altura_estimada,
      diametro_copa: values.diametro_copa === '' ? undefined : values.diametro_copa,
    };

    createArbol.mutate({ data: cleanValues as any }, {
      onSuccess: (arbol) => {
        toast({
          title: "Registro exitoso",
          description: "El árbol ha sido registrado en el inventario.",
          variant: "default", // would map to a success style in custom implementation
        })
        setLocation(`/arboles/${arbol.id}`)
      },
      onError: () => {
        toast({
          title: "Error al registrar",
          description: "Ocurrió un problema al guardar el registro. Intente nuevamente.",
          variant: "destructive",
        })
      }
    })
  }

  return (
    <div className="p-6 max-w-5xl mx-auto w-full">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">Registrar Árbol</h1>
        <p className="text-muted-foreground mt-1">Completa los datos del nuevo ejemplar relevado en campo.</p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Map Column */}
            <div className="lg:col-span-1 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center text-lg">
                    <MapPin className="w-5 h-5 mr-2 text-primary" />
                    Ubicación
                  </CardTitle>
                  <CardDescription>Haz clic en el mapa para marcar la posición exacta del árbol.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="h-[300px] w-full rounded-md overflow-hidden border">
                    <MapContainer 
                      center={COLON_COORDS} 
                      zoom={15} 
                      className="h-full w-full"
                    >
                      <TileLayer
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      />
                      <LocationPicker 
                        position={position}
                        onChange={(lat, lng) => {
                          form.setValue("latitud", lat, { shouldValidate: true })
                          form.setValue("longitud", lng, { shouldValidate: true })
                        }}
                      />
                    </MapContainer>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="latitud"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Latitud</FormLabel>
                          <FormControl>
                            <Input type="number" step="any" readOnly {...field} value={field.value || ''} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="longitud"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Longitud</FormLabel>
                          <FormControl>
                            <Input type="number" step="any" readOnly {...field} value={field.value || ''} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Metadatos</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField
                    control={form.control}
                    name="fecha_relevamiento"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Fecha de Relevamiento</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="fuente_dato"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Fuente de Datos</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Seleccione la fuente" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="manual">Relevamiento Manual</SelectItem>
                            <SelectItem value="ia">Análisis IA</SelectItem>
                            <SelectItem value="drone">Mapeo Drone</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>
            </div>

            {/* Form Column */}
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Datos Biológicos</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid sm:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="especie"
                      render={({ field }) => (
                        <FormItem className="flex-1">
                          <FormLabel>Especie</FormLabel>
                          <FormControl>
                            <Input placeholder="Ej: Fraxinus pennsylvanica" {...field} value={field.value || ''} list="especies-list" />
                          </FormControl>
                          {/* Native datalist for simple autocomplete as fallback */}
                          <datalist id="especies-list">
                            {especiesList.map(esp => <option key={esp} value={esp} />)}
                          </datalist>
                          <FormDescription>Nombre científico o común.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="especie_confirmada"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4 sm:mt-[22px]">
                          <div className="space-y-0.5">
                            <FormLabel className="text-base">Especie Confirmada</FormLabel>
                            <FormDescription>
                              Marcado por un experto.
                            </FormDescription>
                          </div>
                          <FormControl>
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="estado"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Estado Sanitario</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Evaluar estado del árbol" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="bueno">Bueno - Sano y vigoroso</SelectItem>
                            <SelectItem value="regular">Regular - Daños menores o enfermedad leve</SelectItem>
                            <SelectItem value="malo">Malo - Riesgo de caída o enfermedad grave</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid sm:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="altura_estimada"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Altura Estimada (metros)</FormLabel>
                          <FormControl>
                            <Input type="number" step="0.5" min="0" placeholder="Ej: 5.5" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="diametro_copa"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Diámetro de Copa (metros)</FormLabel>
                          <FormControl>
                            <Input type="number" step="0.5" min="0" placeholder="Ej: 3.0" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Datos de Entorno</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid sm:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="calle"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Calle</FormLabel>
                          <FormControl>
                            <Input placeholder="Nombre de la calle" {...field} value={field.value || ''} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="numero_aproximado"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Altura (Nº Aproximado)</FormLabel>
                          <FormControl>
                            <Input placeholder="Ej: 154" {...field} value={field.value || ''} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="parcela_id"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>ID Parcela Catastral</FormLabel>
                        <FormControl>
                          <Input placeholder="Nomenclatura catastral si se conoce" {...field} value={field.value || ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="observaciones"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Observaciones</FormLabel>
                        <FormControl>
                          <Textarea 
                            placeholder="Interferencias con cableado, daños en vereda, podas previas..." 
                            className="resize-none" 
                            {...field} 
                            value={field.value || ''} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>

              <div className="flex justify-end gap-4 pt-4">
                <Button type="button" variant="outline" onClick={() => window.history.back()}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createArbol.isPending} className="min-w-[150px]">
                  {createArbol.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Guardar Registro
                </Button>
              </div>
            </div>
          </div>
        </form>
      </Form>
    </div>
  )
}
