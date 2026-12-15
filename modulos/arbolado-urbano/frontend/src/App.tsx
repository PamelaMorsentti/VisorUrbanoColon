import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { Shell } from '@/components/layout/Shell';

// Pages
import Dashboard from '@/pages/Dashboard';
import InteractiveMap from '@/pages/InteractiveMap';
import InventoryList from '@/pages/InventoryList';
import NewTreeForm from '@/pages/NewTreeForm';
import TreeDetail from '@/pages/TreeDetail';
import ValidationQueue from '@/pages/ValidationQueue';

const queryClient = new QueryClient();

function Router() {
  return (
    <Shell>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/mapa" component={InteractiveMap} />
        <Route path="/inventario" component={InventoryList} />
        <Route path="/validacion" component={ValidationQueue} />
        <Route path="/arboles/nuevo" component={NewTreeForm} />
        <Route path="/arboles/:id" component={TreeDetail} />
        <Route component={NotFound} />
      </Switch>
    </Shell>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
