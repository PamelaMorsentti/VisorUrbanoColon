import * as React from "react"
import { Trees, Clock } from "lucide-react"
import { Link } from "wouter"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useGetArbolesStats } from "@workspace/api-client-react"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"

export default function Dashboard() {
  const { data: stats, isLoading } = useGetArbolesStats()

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <h2 className="text-3xl font-bold tracking-tight mb-6">Panel Principal</h2>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-96 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    )
  }

  if (!stats) return null;

  const totalEstados = stats.por_estado.bueno + stats.por_estado.regular + stats.por_estado.malo + stats.por_estado.sin_dato;
  
  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Panel Principal</h2>
          <p className="text-muted-foreground mt-1">Resumen del inventario de arbolado urbano de Colón.</p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Árboles</CardTitle>
            <Trees className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">{stats.total}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Registrados en sistema
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Especies Confirmadas</CardTitle>
            <CheckCircle className="h-4 w-4 text-secondary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">{stats.confirmados}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.total > 0 ? Math.round((stats.confirmados / stats.total) * 100) : 0}% del total
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Estado Bueno</CardTitle>
            <Leaf className="h-4 w-4 text-green-600 dark:text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">{stats.por_estado.bueno}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {totalEstados > 0 ? Math.round((stats.por_estado.bueno / totalEstados) * 100) : 0}% de evaluados
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Estado Malo</CardTitle>
            <AlertTriangle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display text-destructive">{stats.por_estado.malo}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Requieren atención
            </p>
          </CardContent>
        </Card>
        {stats.borradores > 0 && (
          <Card className="border-amber-200 bg-amber-50/50">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-amber-800">Pendientes IA</CardTitle>
              <Clock className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold font-display text-amber-700">{stats.borradores}</div>
              <p className="text-xs text-amber-600 mt-1">Candidatos sin validar</p>
              <Link href="/validacion">
                <Button variant="link" size="sm" className="p-0 h-auto mt-2 text-amber-700 text-xs font-medium">
                  Revisar cola →
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Top Especies Frecuentes</CardTitle>
            <CardDescription>
              Distribución de las especies más comunes en el inventario
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.por_especie.slice(0, 7).map((item) => (
                <div key={item.especie} className="flex items-center">
                  <div className="flex-1 space-y-1">
                    <p className="text-sm font-medium leading-none">{item.especie}</p>
                    <div className="flex items-center text-xs text-muted-foreground">
                      <span className="mr-2">{item.cantidad} ejemplares</span>
                    </div>
                  </div>
                  <div className="w-1/2 ml-4">
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-primary" 
                        style={{ width: `${Math.min(100, (item.cantidad / stats.por_especie[0].cantidad) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
              {stats.por_especie.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">No hay datos de especies</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Fuentes de Datos</CardTitle>
            <CardDescription>
              Origen de los registros en el sistema
            </CardDescription>
          </CardHeader>
          <CardContent>
             <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                    <div>
                      <p className="text-sm font-medium">IA / Automatizado</p>
                    </div>
                  </div>
                  <div className="font-medium font-display">{stats.por_fuente.ia}</div>
                </div>
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-3 h-3 rounded-full bg-orange-500"></div>
                    <div>
                      <p className="text-sm font-medium">Relevamiento Manual</p>
                    </div>
                  </div>
                  <div className="font-medium font-display">{stats.por_fuente.manual}</div>
                </div>
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-3 h-3 rounded-full bg-purple-500"></div>
                    <div>
                      <p className="text-sm font-medium">Mapeo con Drone</p>
                    </div>
                  </div>
                  <div className="font-medium font-display">{stats.por_fuente.drone}</div>
                </div>
              </div>
              
              <div className="mt-8 pt-6 border-t">
                <h4 className="text-sm font-semibold mb-4">Salud General</h4>
                <div className="flex h-4 rounded-full overflow-hidden gap-1">
                  <div className="bg-green-500" style={{ width: `${(stats.por_estado.bueno / totalEstados) * 100}%` }} title="Bueno" />
                  <div className="bg-orange-500" style={{ width: `${(stats.por_estado.regular / totalEstados) * 100}%` }} title="Regular" />
                  <div className="bg-red-500" style={{ width: `${(stats.por_estado.malo / totalEstados) * 100}%` }} title="Malo" />
                  <div className="bg-gray-300" style={{ width: `${(stats.por_estado.sin_dato / totalEstados) * 100}%` }} title="Sin dato" />
                </div>
                <div className="flex justify-between mt-2 text-xs text-muted-foreground">
                  <span>Bueno</span>
                  <span>Regular</span>
                  <span>Malo</span>
                </div>
              </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function CheckCircle(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  )
}

function Leaf(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </svg>
  )
}

function AlertTriangle(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" x2="12" y1="9" y2="13" />
      <line x1="12" x2="12.01" y1="17" y2="17" />
    </svg>
  )
}