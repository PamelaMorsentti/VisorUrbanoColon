import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import MapViewer from "@/pages/MapViewer";
import AdminObrasPage from "@/pages/AdminObrasPage";
import TableroObrasPage from "@/pages/TableroObrasPage";
import AdminParcelasPage from "@/pages/AdminParcelasPage";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={MapViewer} />
      <Route path="/admin/obras" component={AdminObrasPage} />
      <Route path="/admin/tablero" component={TableroObrasPage} />
      <Route path="/admin/parcelas" component={AdminParcelasPage} />
      {/* Ruta anterior (guardaba solo en el navegador): ahora abre la gestión con Supabase. */}
      <Route path="/admin/obras-manual" component={AdminObrasPage} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
        </AuthProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
