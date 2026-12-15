import * as React from "react"
import { Link } from "wouter"
import { useListArboles } from "@workspace/api-client-react"
import { formatEstado, getEstadoColor, formatFuente, formatDate } from "@/lib/formatters"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Search, Download, ChevronLeft, ChevronRight, Eye } from "lucide-react"

export default function InventoryList() {
  const [page, setPage] = React.useState(0)
  const limit = 20
  
  const [filters, setFilters] = React.useState({
    calle: "",
    estado: "all",
    fuente_dato: "all"
  })

  // Debounce search input
  const [debouncedCalle, setDebouncedCalle] = React.useState("")
  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedCalle(filters.calle), 500)
    return () => clearTimeout(timer)
  }, [filters.calle])

  const { data, isLoading } = useListArboles({
    limit,
    offset: page * limit,
    calle: debouncedCalle || undefined,
    estado: filters.estado !== "all" ? (filters.estado as any) : undefined,
    fuente_dato: filters.fuente_dato !== "all" ? (filters.fuente_dato as any) : undefined,
  })

  const arboles = data?.data || []
  const total = data?.total || 0
  const totalPages = Math.ceil(total / limit)

  return (
    <div className="p-6 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Inventario</h1>
          <p className="text-muted-foreground mt-1">Listado completo del arbolado municipal registrado.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2">
            <Download className="w-4 h-4" />
            Exportar GeoJSON
          </Button>
          <Link href="/arboles/nuevo">
            <Button>Nuevo Registro</Button>
          </Link>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-card border rounded-lg p-4 flex flex-col md:flex-row gap-4 items-center">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Buscar por calle o especie..." 
            className="pl-9"
            value={filters.calle}
            onChange={(e) => {
              setFilters(f => ({ ...f, calle: e.target.value }))
              setPage(0)
            }}
          />
        </div>
        <div className="flex gap-2 w-full md:w-auto">
          <Select 
            value={filters.estado} 
            onValueChange={(val) => {
              setFilters(f => ({ ...f, estado: val }))
              setPage(0)
            }}
          >
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Estado" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              <SelectItem value="bueno">Bueno</SelectItem>
              <SelectItem value="regular">Regular</SelectItem>
              <SelectItem value="malo">Malo</SelectItem>
            </SelectContent>
          </Select>
          
          <Select 
            value={filters.fuente_dato} 
            onValueChange={(val) => {
              setFilters(f => ({ ...f, fuente_dato: val }))
              setPage(0)
            }}
          >
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Fuente" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las fuentes</SelectItem>
              <SelectItem value="ia">IA</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
              <SelectItem value="drone">Drone</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-card border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-20">ID</TableHead>
              <TableHead>Especie</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Ubicación</TableHead>
              <TableHead>Relevamiento</TableHead>
              <TableHead>Fuente</TableHead>
              <TableHead className="w-24 text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><div className="h-4 bg-muted animate-pulse rounded w-8"></div></TableCell>
                  <TableCell><div className="h-4 bg-muted animate-pulse rounded w-32"></div></TableCell>
                  <TableCell><div className="h-6 bg-muted animate-pulse rounded-full w-20"></div></TableCell>
                  <TableCell><div className="h-4 bg-muted animate-pulse rounded w-40"></div></TableCell>
                  <TableCell><div className="h-4 bg-muted animate-pulse rounded w-24"></div></TableCell>
                  <TableCell><div className="h-4 bg-muted animate-pulse rounded w-16"></div></TableCell>
                  <TableCell></TableCell>
                </TableRow>
              ))
            ) : arboles.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                  No se encontraron árboles con los filtros actuales.
                </TableCell>
              </TableRow>
            ) : (
              arboles.map((arbol) => (
                <TableRow key={arbol.id}>
                  <TableCell className="font-mono text-muted-foreground">#{arbol.id}</TableCell>
                  <TableCell className="font-medium">
                    {arbol.especie || "Sin identificar"}
                    {arbol.especie_confirmada && (
                      <span title="Confirmada" className="inline-block ml-1 text-primary">✓</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={getEstadoColor(arbol.estado)}>
                      {formatEstado(arbol.estado)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {arbol.calle ? `${arbol.calle} ${arbol.numero_aproximado || ''}` : '-'}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(arbol.fecha_relevamiento)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">
                      {formatFuente(arbol.fuente_dato)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Link href={`/arboles/${arbol.id}`}>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                        <Eye className="w-4 h-4" />
                      </Button>
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        
        {/* Pagination */}
        {!isLoading && arboles.length > 0 && (
          <div className="border-t p-4 flex items-center justify-between">
            <div className="text-sm text-muted-foreground">
              Mostrando {page * limit + 1} a {Math.min((page + 1) * limit, total)} de {total} registros
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setPage(p => Math.max(0, p - 1))}
                disabled={page === 0}
              >
                <ChevronLeft className="w-4 h-4 mr-1" /> Anterior
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
              >
                Siguiente <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
