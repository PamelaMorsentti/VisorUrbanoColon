import { useEffect, useState } from "react";
import { Shield, User, Eye, Lock, X, LogOut, ChevronDown, Database, ClipboardPen, Building2, FileUp } from "lucide-react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { ROLE_LABELS, ROLE_BADGES, type Role } from "@/lib/auth";

// ─── Auth button in header (compact) ─────────────────────────────────────────

export function AuthButton({
  onOpenPanel,
  dashboardUrl,
  adminEditorUrl,
}: {
  onOpenPanel: () => void;
  dashboardUrl?: string;
  adminEditorUrl?: string;
}) {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [, navigate] = useLocation();

  // Keep other floating panels in sync with auth menu visibility.
  // This prevents UI overlap in the top-right corner on compact layouts.
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("colon3d:auth-menu-open", { detail: menuOpen }));
    return () => {
      window.dispatchEvent(new CustomEvent("colon3d:auth-menu-open", { detail: false }));
    };
  }, [menuOpen]);

  const openExternal = (url?: string) => {
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
    setMenuOpen(false);
  };

  if (!user) {
    return (
      <button
        onClick={onOpenPanel}
        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground transition-colors"
        title="Iniciar sesión"
      >
        <User size={13} />
        <span className="hidden sm:inline">Acceso</span>
      </button>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => setMenuOpen(o => !o)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border transition-colors font-medium ${ROLE_BADGES[user.role]}`}
        title={ROLE_LABELS[user.role]}
      >
        <RoleIcon role={user.role} size={13} />
        <span className="hidden sm:inline max-w-[80px] truncate">{user.username}</span>
        <ChevronDown size={10} className={`transition-transform ${menuOpen ? "rotate-180" : ""}`} />
      </button>
      {menuOpen && (
        <div
          className="absolute right-0 top-full mt-1 z-[2000] rounded-xl border border-border shadow-2xl overflow-hidden min-w-[160px]"
          style={{ background: "hsl(220 16% 12%)" }}
        >
          <div className="px-3 py-2 border-b border-border">
            <div className="text-[10px] text-muted-foreground">{ROLE_LABELS[user.role]}</div>
            <div className="text-xs font-semibold text-foreground truncate">{user.username}</div>
            {user.email && <div className="text-[10px] text-muted-foreground truncate">{user.email}</div>}
          </div>
          {(user.role === "admin" || user.role === "agente") && (
            <button
              onClick={() => { setMenuOpen(false); navigate("/admin/tablero"); }}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-card/50 transition-colors"
            >
              <Eye size={12} />
              Tablero de obras
            </button>
          )}
          {user.role === "admin" && (
            <>
              {/* Antes eran botones flotantes sobre el mapa que tapaban menús y paneles. */}
              <button
                onClick={() => {
                  window.dispatchEvent(new CustomEvent("colon3d:open-admin-data-panel"));
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-card/50 transition-colors"
              >
                <Database size={12} />
                Panel admin de datos
              </button>
              <button
                onClick={() => { setMenuOpen(false); navigate("/admin/parcelas"); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-card/50 transition-colors"
              >
                <FileUp size={12} />
                Actualizar parcelas
              </button>

            </>
          )}
          {(user.role === "admin" || user.role === "agente") && (
            <button
              onClick={() => { setMenuOpen(false); navigate("/admin/obras"); }}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-card/50 transition-colors"
            >
              <ClipboardPen size={12} />
              {user.role === "admin" ? "Gestión de obras" : "Consulta de obras"}
            </button>
          )}
          {user.role === "admin" && (
            <button
              onClick={() => openExternal(adminEditorUrl)}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-card/50 transition-colors"
            >
              <Shield size={12} />
              Abrir editor admin
            </button>
          )}
          <button
            onClick={() => { logout(); setMenuOpen(false); }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-card/50 transition-colors"
          >
            <LogOut size={12} />
            Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Login panel ──────────────────────────────────────────────────────────────
// El ingreso se valida en Supabase. El rol lo asigna el administrador en la base
// (tabla perfiles); no se puede elegir ni forzar desde el navegador.

interface AuthPanelProps {
  onClose: () => void;
}

export default function AuthPanel({ onClose }: AuthPanelProps) {
  const { login, signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    if (busy) return;
    if (!email.trim() || !password) { setError("Ingresá tu correo y contraseña."); return; }
    setBusy(true);
    setError(null);
    const err = await signIn(email, password);
    setBusy(false);
    if (err) { setError(err); return; }
    onClose();
  };

  const handleGuest = () => {
    login({ role: "invitado", username: "Visitante" });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)" }}>
      <div className="w-full max-w-sm rounded-2xl border border-border shadow-2xl overflow-hidden"
        style={{ background: "hsl(220 16% 12%)" }}>

        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Shield size={16} className="text-primary" />
            <div>
              <div className="text-sm font-bold text-foreground">Acceso al Visor Urbano</div>
              <div className="text-[10px] text-muted-foreground">Colón 3D — Municipalidad de Colón</div>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
        </div>

        <form
          className="px-5 py-5 space-y-4"
          onSubmit={e => { e.preventDefault(); void handleLogin(); }}
        >
          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">
              Correo
            </label>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={e => { setEmail(e.target.value); setError(null); }}
              placeholder="usuario@colon.gov.ar"
              className="w-full px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block">
              <Lock size={10} className="inline mr-1" />Contraseña
            </label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={e => { setPassword(e.target.value); setError(null); }}
              placeholder="Contraseña"
              className="w-full px-3 py-2 text-xs rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </div>

          {error && (
            <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="rounded-lg border border-border/40 bg-card/30 px-3 py-2.5 text-[10px] text-muted-foreground leading-relaxed">
            Las cuentas las crea el administrador del sistema. Según el rol asignado
            (administrador, agente municipal o profesional) se habilitan los datos internos.
            Sin cuenta podés ver el mapa y las capas públicas.
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleGuest}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground transition-colors"
            >
              <Eye size={12} />
              Ver como visitante
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 px-3 py-2 text-xs rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors font-medium disabled:opacity-60"
            >
              {busy ? "Verificando…" : "Ingresar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function RoleIcon({ role, size }: { role: Role; size: number }) {
  if (role === "admin") return <Shield size={size} />;
  if (role === "agente") return <Building2 size={size} />;
  if (role === "registrado") return <User size={size} />;
  return <Eye size={size} />;
}
