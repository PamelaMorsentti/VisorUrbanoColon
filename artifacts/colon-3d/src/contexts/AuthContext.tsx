import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { AuthUser, dbRolToRole, loadStoredUser, saveUser } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

interface AuthContextValue {
  user: AuthUser | null;
  /** true mientras se verifica una sesión guardada al abrir el visor. */
  loading: boolean;
  /** Modo visitante (sin cuenta). */
  login: (user: AuthUser) => void;
  /** Ingreso con cuenta. Devuelve un mensaje de error o null si salió bien. */
  signIn: (email: string, password: string) => Promise<string | null>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  login: () => {},
  signIn: async () => "No disponible",
  logout: () => {},
});

async function userFromSession(session: Session): Promise<AuthUser> {
  const email = session.user.email ?? "";
  const { data, error } = await supabase.rpc("mi_rol");
  const role = error ? "invitado" : dbRolToRole(typeof data === "string" ? data : null);
  const nombre = (session.user.user_metadata as { nombre?: string } | undefined)?.nombre;
  return { role, email, username: nombre || email.split("@")[0] || "Usuario" };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => loadStoredUser());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const apply = async (session: Session | null) => {
      if (!session) {
        if (alive) setUser(prev => (prev && prev.role === "invitado" ? prev : null));
        return;
      }
      const u = await userFromSession(session);
      if (alive) { setUser(u); saveUser(null); }
    };
    supabase.auth.getSession()
      .then(({ data }) => apply(data.session))
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") { setUser(null); return; }
      if (event === "SIGNED_IN" || event === "USER_UPDATED") void apply(session);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const login = useCallback((u: AuthUser) => {
    setUser(u);
    saveUser(u);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    let res: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>;
    try {
      res = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    } catch {
      return "No se pudo conectar con el servidor de usuarios. Revisá la conexión.";
    }
    const { data, error } = res;
    if (error?.message?.toLowerCase().includes("fetch")) {
      return "No se pudo conectar con el servidor de usuarios. Revisá la conexión.";
    }
    if (error || !data.session) {
      if (error?.message?.toLowerCase().includes("invalid")) return "Correo o contraseña incorrectos.";
      if (error?.message?.toLowerCase().includes("not confirmed")) return "La cuenta todavía no fue confirmada por correo.";
      return error?.message || "No se pudo iniciar sesión.";
    }
    const u = await userFromSession(data.session);
    setUser(u);
    saveUser(null);
    if (u.role === "invitado") {
      return "Tu cuenta existe pero todavía no tiene un rol asignado. Pedile al administrador que te habilite.";
    }
    return null;
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    saveUser(null);
    void supabase.auth.signOut();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, signIn, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
