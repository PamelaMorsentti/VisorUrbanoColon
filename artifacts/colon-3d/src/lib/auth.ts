// admin: todo · agente: personal municipal (ve titulares y propietarios)
// registrado: profesional (datos técnicos, sin datos personales) · invitado: visitante
export type Role = "admin" | "agente" | "registrado" | "invitado";

export interface AuthUser {
  role: Role;
  username: string;
  /** Correo de la cuenta de Supabase (vacío para visitantes). */
  email?: string;
}

/** Rol guardado en public.perfiles → rol del visor. */
export function dbRolToRole(rol: string | null | undefined): Role {
  if (rol === "admin") return "admin";
  if (rol === "agente") return "agente";
  if (rol === "profesional") return "registrado";
  return "invitado";
}

/** Puede consultar titulares de parcelas y propietarios de obras. */
export function canSeePersonalData(role: Role | undefined): boolean {
  return role === "admin" || role === "agente";
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrador",
  agente: "Agente municipal",
  registrado: "Profesional",
  invitado: "Visitante",
};

export const ROLE_COLORS: Record<Role, string> = {
  admin: "text-red-400",
  agente: "text-emerald-400",
  registrado: "text-sky-400",
  invitado: "text-slate-400",
};

export const ROLE_BADGES: Record<Role, string> = {
  admin: "bg-red-500/15 border-red-500/30 text-red-400",
  agente: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
  registrado: "bg-sky-500/15 border-sky-500/30 text-sky-400",
  invitado: "bg-slate-500/10 border-slate-500/20 text-slate-400",
};

export const PERMISSIONS = {
  admin: {
    canUploadLayers: true,
    canManageLayers: true,
    canRunAnalysis: true,
    canViewAll: true,
    canPrint: true,
  },
  agente: {
    canUploadLayers: true,
    canManageLayers: false,
    canRunAnalysis: true,
    canViewAll: true,
    canPrint: true,
  },
  registrado: {
    canUploadLayers: true,
    canManageLayers: false,
    canRunAnalysis: true,
    canViewAll: true,
    canPrint: true,
  },
  invitado: {
    canUploadLayers: false,
    canManageLayers: false,
    canRunAnalysis: false,
    canViewAll: true,
    canPrint: false,
  },
} satisfies Record<Role, Record<string, boolean>>;

export type Permission = keyof typeof PERMISSIONS.admin;

export function hasPermission(role: Role, permission: Permission): boolean {
  return PERMISSIONS[role][permission];
}

const LS_KEY = "colon3d_auth";

// Solo se recuerda localmente el modo visitante. Los roles con permisos salen
// siempre de la sesión de Supabase: editar el navegador no da acceso a nada.
export function loadStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const u = JSON.parse(raw) as AuthUser;
    return u && u.role === "invitado" ? u : null;
  } catch { return null; }
}

export function saveUser(user: AuthUser | null) {
  try {
    if (user && user.role === "invitado") localStorage.setItem(LS_KEY, JSON.stringify(user));
    else localStorage.removeItem(LS_KEY);
  } catch { /* almacenamiento no disponible */ }
}
