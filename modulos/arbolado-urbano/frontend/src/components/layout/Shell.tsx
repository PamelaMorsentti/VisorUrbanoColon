import * as React from "react"
import { Link, useLocation } from "wouter"
import { Leaf, Map as MapIcon, List, PlusCircle, Settings, Menu, Clock } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useGetArbolesStats } from "@workspace/api-client-react"

function useBorradores() {
  const { data } = useGetArbolesStats({ query: { refetchInterval: 30_000 } })
  return data?.borradores ?? 0
}

const navItemDefs = [
  { href: "/", label: "Panel Principal", icon: Leaf, badge: false },
  { href: "/mapa", label: "Mapa Interactivo", icon: MapIcon, badge: false },
  { href: "/inventario", label: "Inventario", icon: List, badge: false },
  { href: "/validacion", label: "Validación IA", icon: Clock, badge: true },
  { href: "/arboles/nuevo", label: "Registrar Árbol", icon: PlusCircle, badge: false },
]

export function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false)
  const borradores = useBorradores()

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Sidebar - Desktop */}
      <aside className="hidden lg:flex w-64 flex-col border-r bg-sidebar">
        <div className="flex h-16 items-center px-6 border-b border-sidebar-border">
          <Leaf className="w-6 h-6 text-sidebar-ring mr-3" />
          <h1 className="font-display font-bold text-sidebar-foreground tracking-tight">Arbolado Colón</h1>
        </div>
        <nav className="flex-1 py-4 px-3 space-y-1">
          {navItemDefs.map((item) => (
            <Link key={item.href} href={item.href}>
              <div
                className={cn(
                  "flex items-center px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer",
                  location === item.href
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )}
              >
                <item.icon className="w-5 h-5 mr-3 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.badge && borradores > 0 && (
                  <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                    {borradores > 99 ? "99+" : borradores}
                  </span>
                )}
              </div>
            </Link>
          ))}
        </nav>
        <div className="p-4 border-t border-sidebar-border">
          <div className="flex items-center px-3 py-2 text-sm font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent rounded-md cursor-pointer">
            <Settings className="w-5 h-5 mr-3" />
            Configuración
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-16 border-b bg-sidebar z-50 flex items-center px-4 justify-between">
        <div className="flex items-center">
          <Leaf className="w-6 h-6 text-sidebar-ring mr-2" />
          <span className="font-display font-bold text-sidebar-foreground">Arbolado</span>
        </div>
        <Button 
          variant="ghost" 
          size="icon" 
          className="text-sidebar-foreground"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        >
          <Menu className="w-6 h-6" />
        </Button>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 top-16 bg-sidebar z-40 border-b flex flex-col">
          <nav className="flex-1 p-4 space-y-2">
            {navItemDefs.map((item) => (
              <Link key={item.href} href={item.href}>
                <div
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={cn(
                    "flex items-center px-4 py-3 rounded-md text-base font-medium transition-colors cursor-pointer",
                    location === item.href
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                >
                  <item.icon className="w-5 h-5 mr-3 shrink-0" />
                  <span className="flex-1">{item.label}</span>
                  {item.badge && borradores > 0 && (
                    <span className="bg-amber-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                      {borradores}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </nav>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-h-[100dvh] lg:min-h-screen pt-16 lg:pt-0 overflow-x-hidden relative">
        {children}
      </main>
    </div>
  )
}
